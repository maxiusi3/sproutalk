// 韵律唱段播放器：用柔和的 WebAudio 五声音阶拍子 + speechSynthesis 逐句播放，
// 伙伴陪唱音量按支架等级自动渐隐；最后停拍留空，不干扰后续语音识别。

import type { BuddySingAlongConfig, RhythmicChant } from '../dialogue/chant';
import { isSfxEnabled } from './sfx';
import { speak, stopSpeaking } from './tts';

type AudioCtxCtor = typeof AudioContext;

function getAudioContextCtor(): AudioCtxCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as {
    AudioContext?: AudioCtxCtor;
    webkitAudioContext?: AudioCtxCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext;
}

const PENTATONIC_BAR = [523.25, 587.33, 659.25, 783.99] as const;

/** 播放一小节（4 拍）柔和的绘本木琴节拍，不依赖外部音频文件。 */
function playBeatBar(bpm: number, beats: number, soft = false): void {
  if (!isSfxEnabled()) return;
  const Ctor = getAudioContextCtor();
  if (!Ctor) return;
  try {
    const ctx = new Ctor();
    const beatSec = 60 / Math.max(60, bpm);
    const now = ctx.currentTime;
    const baseGain = soft ? 0.045 : 0.075;

    for (let i = 0; i < beats; i++) {
      const t = now + i * beatSec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(PENTATONIC_BAR[i % PENTATONIC_BAR.length], t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(i === 0 ? baseGain * 1.25 : baseGain, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + Math.min(0.18, beatSec * 0.45));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + Math.min(0.2, beatSec * 0.5));
    }

    setTimeout(() => void ctx.close(), Math.ceil((beats * beatSec + 0.25) * 1000));
  } catch {
    // 浏览器未解锁音频上下文或无声环境时静默忽略
  }
}

export interface PlayChantCallbacks {
  onLineStart?: (lineIndex: number, text: string) => void;
  onStopBeat?: (blankCue: string) => void;
}

/**
 * 逐句播放韵律唱段，播完停拍后触发 onStopBeat，方便舞台高亮空位或唤醒麦克风。
 * 若传入 AbortSignal 中断，立即停止朗读并静默退出。
 */
export async function playRhythmicChant(
  chant: RhythmicChant,
  singAlong: BuddySingAlongConfig,
  options: { ttsEnabled: boolean; signal?: AbortSignal } & PlayChantCallbacks,
): Promise<boolean> {
  const { ttsEnabled, signal, onLineStart, onStopBeat } = options;

  for (let i = 0; i < chant.lines.length; i++) {
    if (signal?.aborted) {
      stopSpeaking();
      return false;
    }

    const line = chant.lines[i];
    onLineStart?.(i, line.text);
    playBeatBar(chant.bpm, line.beats, singAlong.mode === 'listen_only');

    if (ttsEnabled) {
      // 伙伴陪唱模式决定语调与伴唱音量：全陪唱用清脆宝宝高音，渐隐后降低音量直至仅居民轻声带拍
      const pitch = singAlong.mode === 'full' ? 1.32 : singAlong.mode === 'soft' ? 1.15 : 1.0;
      const volume = singAlong.mode === 'listen_only' ? 0.72 : Math.max(0.65, singAlong.buddyVolume);
      await speak(line.text, { rate: 0.92, pitch, volume });
    } else {
      const waitMs = Math.round((60 / chant.bpm) * line.beats * 350);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, waitMs);
        signal?.addEventListener(
          'abort',
          () => {
            clearTimeout(timer);
            resolve();
          },
          { once: true },
        );
      });
    }

    if (signal?.aborted) {
      stopSpeaking();
      return false;
    }
  }

  // 干净停拍：把话筒与留空选择权交给玩家
  stopSpeaking();
  onStopBeat?.(chant.blankCue);
  return true;
}
