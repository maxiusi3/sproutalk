// 本机变声魔法（Voice Magic）：纯设备内存 WebAudio 瞬时变调回放。
// 严格遵守 docs/compliance.md 4.2 & 4.3：
// 1. 不写入 localStorage / IndexedDB，不上传服务器；
// 2. 捕获结束或中止时立即停止全部麦克风音轨（track.stop()），播完立即清空内存缓冲；
// 3. 家长选择“仅打字模式（typing_only）”时严禁调用 getUserMedia。

import type { ConsentMode } from '../compliance/consent';
import { speak } from './tts';

export type VoiceMagicPreset = 'off' | 'baby_sprout' | 'squirrel' | 'dragon';

export interface VoiceMagicPresetSpec {
  id: VoiceMagicPreset;
  /** 舞台按钮上的纯英文标签。 */
  label: string;
  /** WebAudio 播放倍速（决定变调高低）。 */
  playbackRate: number;
  /** 滤波类型与截止频率，用于塑造童声 / 小松鼠 / 小火龙音色。 */
  filterType: 'none' | 'highpass' | 'lowpass';
  filterFreq?: number;
  /** 无麦或并发受限时的 TTS 变声回响参数。 */
  ttsPitch: number;
  ttsRate: number;
}

export const VOICE_MAGIC_PRESETS: readonly VoiceMagicPresetSpec[] = [
  {
    id: 'off',
    label: 'Off',
    playbackRate: 1.0,
    filterType: 'none',
    ttsPitch: 1.0,
    ttsRate: 0.88,
  },
  {
    id: 'baby_sprout',
    label: 'Baby',
    playbackRate: 1.42,
    filterType: 'highpass',
    filterFreq: 300,
    ttsPitch: 1.65,
    ttsRate: 0.96,
  },
  {
    id: 'squirrel',
    label: 'Squirrel',
    playbackRate: 1.68,
    filterType: 'highpass',
    filterFreq: 460,
    ttsPitch: 1.92,
    ttsRate: 1.06,
  },
  {
    id: 'dragon',
    label: 'Dragon',
    playbackRate: 0.74,
    filterType: 'lowpass',
    filterFreq: 950,
    ttsPitch: 0.52,
    ttsRate: 0.82,
  },
];

export const MAX_VOICE_MAGIC_MS = 5000;
export const DEFAULT_VOICE_MAGIC_MS = 3200;

export function getVoiceMagicPreset(preset: VoiceMagicPreset): VoiceMagicPresetSpec {
  return VOICE_MAGIC_PRESETS.find((p) => p.id === preset) ?? VOICE_MAGIC_PRESETS[0];
}

export type VoiceMagicOutcome =
  | { ok: true; preset: VoiceMagicPreset; durationMs: number }
  | {
      ok: false;
      reason:
        | 'preset_off'
        | 'consent_typing_only'
        | 'unsupported'
        | 'aborted'
        | 'empty_audio'
        | 'capture_failed';
      detail?: string;
    };

export interface VoiceMagicDeps {
  getUserMedia?: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  createRecorder?: (stream: MediaStream, mimeType?: string) => MediaRecorder;
  isTypeSupported?: (mimeType: string) => boolean;
  createAudioContext?: () => AudioContext;
  speakFn?: typeof speak;
}

function pickAudioMimeType(isSupported?: (mime: string) => boolean): string | undefined {
  if (!isSupported) return undefined;
  const candidates = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  return candidates.find((m) => isSupported(m));
}

function stopStreamTracks(stream: MediaStream | undefined): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // 忽略单轨停止异常
    }
  }
}

/**
 * 本机变声魔法控制器：全程只在 RAM 中短暂处理单次语音片段，播完或 dispose 立刻释放。
 */
export class VoiceMagicController {
  private readonly deps: VoiceMagicDeps;
  private activeStream: MediaStream | undefined;
  private activeRecorder: MediaRecorder | undefined;
  private activeAudioCtx: AudioContext | undefined;
  private ephemeralBuffer: AudioBuffer | undefined;

  constructor(deps: VoiceMagicDeps = {}) {
    this.deps = deps;
  }

  /** 是否仍持有内存音频缓冲（用于单测验证播完/释放后归零）。 */
  hasEphemeralBuffer(): boolean {
    return this.ephemeralBuffer !== undefined;
  }

  /** 立即停止麦克风、中止播放并清空所有内存音频引用。 */
  dispose(): void {
    if (this.activeRecorder && this.activeRecorder.state !== 'inactive') {
      try {
        this.activeRecorder.stop();
      } catch {
        // ignore
      }
    }
    this.activeRecorder = undefined;
    stopStreamTracks(this.activeStream);
    this.activeStream = undefined;
    this.ephemeralBuffer = undefined;
    if (this.activeAudioCtx) {
      const ctx = this.activeAudioCtx;
      this.activeAudioCtx = undefined;
      try {
        void ctx.close();
      } catch {
        // ignore
      }
    }
  }

  /**
   * 仅在家长同意语音模式（consentMode === 'voice'）下，短暂录制玩家声音并在本机内存即时变调播放。
   */
  async captureAndPlay(options: {
    preset: VoiceMagicPreset;
    consentMode: ConsentMode | undefined;
    durationMs?: number;
    signal?: AbortSignal;
    onPhaseChange?: (phase: 'recording' | 'playing' | 'idle') => void;
  }): Promise<VoiceMagicOutcome> {
    const { preset, consentMode, signal, onPhaseChange } = options;
    if (preset === 'off') {
      return { ok: false, reason: 'preset_off' };
    }
    if (consentMode !== 'voice') {
      return { ok: false, reason: 'consent_typing_only' };
    }

    const getUserMedia =
      this.deps.getUserMedia ??
      (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia
        ? (c: MediaStreamConstraints) => navigator.mediaDevices.getUserMedia(c)
        : undefined);
    const AudioCtxCtor =
      this.deps.createAudioContext ??
      (() => {
        const w = typeof window !== 'undefined' ? (window as unknown as {
          AudioContext?: typeof AudioContext;
          webkitAudioContext?: typeof AudioContext;
        }) : undefined;
        const Ctor = w?.AudioContext ?? w?.webkitAudioContext;
        if (!Ctor) throw new Error('AudioContext unavailable');
        return new Ctor();
      });

    if (!getUserMedia || (typeof MediaRecorder === 'undefined' && !this.deps.createRecorder)) {
      return { ok: false, reason: 'unsupported' };
    }

    // 清理上一次残留引用
    this.dispose();

    const durationMs = Math.max(800, Math.min(MAX_VOICE_MAGIC_MS, options.durationMs ?? DEFAULT_VOICE_MAGIC_MS));
    let stream: MediaStream | undefined;

    try {
      if (signal?.aborted) return { ok: false, reason: 'aborted' };

      stream = await getUserMedia({ audio: true });
      this.activeStream = stream;

      if (signal?.aborted) {
        this.dispose();
        return { ok: false, reason: 'aborted' };
      }

      const isSupported =
        this.deps.isTypeSupported ??
        (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
          ? (m: string) => MediaRecorder.isTypeSupported(m)
          : undefined);
      const mimeType = pickAudioMimeType(isSupported);
      const recorder = this.deps.createRecorder
        ? this.deps.createRecorder(stream, mimeType)
        : new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      this.activeRecorder = recorder;

      onPhaseChange?.('recording');

      const blob = await new Promise<Blob>((resolve, reject) => {
        const chunks: Blob[] = [];
        let settled = false;
        let stopTimer: ReturnType<typeof setTimeout> | undefined;

        const finish = (cb: () => void) => {
          if (settled) return;
          settled = true;
          if (stopTimer) clearTimeout(stopTimer);
          cb();
        };

        const onAbort = () => {
          if (recorder.state !== 'inactive') {
            try {
              recorder.stop();
            } catch {
              // ignore
            }
          }
          finish(() => reject(new Error('aborted')));
        };

        signal?.addEventListener('abort', onAbort, { once: true });

        recorder.ondataavailable = (ev: BlobEvent) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onerror = () => {
          signal?.removeEventListener('abort', onAbort);
          finish(() => reject(new Error('recorder-error')));
        };
        recorder.onstop = () => {
          signal?.removeEventListener('abort', onAbort);
          finish(() => resolve(new Blob(chunks, { type: mimeType || 'audio/webm' })));
        };

        recorder.start();
        stopTimer = setTimeout(() => {
          if (recorder.state !== 'inactive') {
            try {
              recorder.stop();
            } catch {
              // ignore
            }
          }
        }, durationMs);
      });

      // 捕获完毕立刻释放麦克风权限
      stopStreamTracks(stream);
      this.activeStream = undefined;
      this.activeRecorder = undefined;

      if (signal?.aborted) {
        this.dispose();
        onPhaseChange?.('idle');
        return { ok: false, reason: 'aborted' };
      }

      if (blob.size === 0) {
        onPhaseChange?.('idle');
        return { ok: false, reason: 'empty_audio' };
      }

      const arrayBuffer = await blob.arrayBuffer();
      const ctx = AudioCtxCtor();
      this.activeAudioCtx = ctx;
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      this.ephemeralBuffer = decoded;

      const spec = getVoiceMagicPreset(preset);
      onPhaseChange?.('playing');

      await new Promise<void>((resolve) => {
        const source = ctx.createBufferSource();
        source.buffer = decoded;
        source.playbackRate.value = spec.playbackRate;

        if (spec.filterType !== 'none' && spec.filterFreq) {
          const filter = ctx.createBiquadFilter();
          filter.type = spec.filterType;
          filter.frequency.value = spec.filterFreq;
          source.connect(filter);
          filter.connect(ctx.destination);
        } else {
          source.connect(ctx.destination);
        }

        const expectedMs = Math.ceil(((decoded.duration || 1.5) / spec.playbackRate) * 1000) + 250;
        let done = false;
        const cleanup = () => {
          if (done) return;
          done = true;
          clearTimeout(fallbackTimer);
          resolve();
        };

        const fallbackTimer = setTimeout(cleanup, expectedMs);
        source.onended = cleanup;
        signal?.addEventListener(
          'abort',
          () => {
            try {
              source.stop();
            } catch {
              // ignore
            }
            cleanup();
          },
          { once: true },
        );

        source.start(0);
      });

      this.dispose();
      onPhaseChange?.('idle');
      return { ok: true, preset, durationMs };
    } catch (err) {
      this.dispose();
      onPhaseChange?.('idle');
      const message = err instanceof Error ? err.message : String(err);
      if (message === 'aborted') {
        return { ok: false, reason: 'aborted' };
      }
      return { ok: false, reason: 'capture_failed', detail: message };
    }
  }

  /**
   * 无需开麦的变声回响兜底（用于打字模式或 iPad Safari 与语音识别并发受限时），
   * 用对应角色的 pitch/rate 念出孩子刚表达的英文短语。
   */
  async playTtsEcho(text: string, preset: VoiceMagicPreset): Promise<void> {
    if (preset === 'off' || !text.trim()) return;
    const spec = getVoiceMagicPreset(preset);
    const fn = this.deps.speakFn ?? speak;
    await fn(text, { pitch: spec.ttsPitch, rate: spec.ttsRate });
  }
}
