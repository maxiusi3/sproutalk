import type { AudioCapture } from '../audio/audio-capture';

export const RECORDING_LIMITS = {
  durationMs: 10_000,
  maxBytes: 16 * 1024 * 1024,
  startTimeoutMs: 15_000,
  stopTimeoutMs: 3_000,
} as const;

const MIME_TYPES = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'];

export interface RecordedClip {
  blob: Blob;
  audio: 'none' | 'game' | 'microphone' | 'game-and-microphone';
}

export type RecordingFailure = 'consent-required' | 'unsupported' | 'busy' | 'permission-denied' |
  'device-unavailable' | 'timeout' | 'too-large' | 'empty' | 'recorder-error';

export type RecordingResult =
  | { status: 'ready'; clip: RecordedClip }
  | { status: 'cancelled' }
  | { status: 'failed'; reason: RecordingFailure };

export interface RecordingOptions {
  consent: boolean;
  microphone: boolean;
  signal?: AbortSignal;
  onStarted?(): void;
  captureAudio?(microphone?: MediaStream): AudioCapture | undefined;
}

export function recordingSupport(canvas: HTMLCanvasElement): { supported: true; mimeType: string } | { supported: false } {
  if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined' || typeof MediaStream === 'undefined') return { supported: false };
  for (const mimeType of MIME_TYPES) {
    try { if (MediaRecorder.isTypeSupported(mimeType)) return { supported: true, mimeType }; }
    catch { /* 某种编码不可查询时，继续检查其他格式。 */ }
  }
  return { supported: false };
}

/** 只拥有本次创建的媒体轨道；不接触语音判定或持久存储。 */
export class LocalRecorder {
  private active?: { stop(): void; cancel(): void };

  record(canvas: HTMLCanvasElement, options: RecordingOptions): Promise<RecordingResult> {
    if (!options.consent) return Promise.resolve({ status: 'failed', reason: 'consent-required' });
    if (this.active) return Promise.resolve({ status: 'failed', reason: 'busy' });
    if (options.signal?.aborted) return Promise.resolve({ status: 'cancelled' });
    const support = recordingSupport(canvas);
    if (!support.supported) return Promise.resolve({ status: 'failed', reason: 'unsupported' });

    return new Promise((resolve) => {
      let settled = false;
      let stopping = false;
      let recorder: MediaRecorder | undefined;
      let capture: AudioCapture | undefined;
      let audioKind: RecordedClip['audio'] = 'none';
      const tracks: MediaStreamTrack[] = [];
      const chunks: Blob[] = [];
      let bytes = 0;
      const timers: ReturnType<typeof setTimeout>[] = [];

      const finish = (result: RecordingResult) => {
        if (settled) return;
        settled = true;
        timers.forEach(clearTimeout);
        options.signal?.removeEventListener('abort', operation.cancel);
        if (recorder) {
          recorder.ondataavailable = null;
          recorder.onerror = null;
          recorder.onstop = null;
          try { if (recorder.state !== 'inactive') recorder.stop(); } catch { /* 仍释放底层轨道。 */ }
        }
        stopTracks(tracks);
        try { capture?.dispose(); } catch { /* 输出故障仍需结束本次录屏。 */ }
        chunks.length = 0;
        if (this.active === operation) this.active = undefined;
        resolve(result);
      };

      const finalize = () => {
        if (bytes === 0) return finish({ status: 'failed', reason: 'empty' });
        const blob = new Blob(chunks, { type: recorder?.mimeType || support.mimeType });
        finish({ status: 'ready', clip: { blob, audio: audioKind } });
      };

      const operation = {
        cancel: () => finish({ status: 'cancelled' }),
        stop: () => {
          if (settled || stopping) return;
          if (!recorder) return finish({ status: 'cancelled' });
          stopping = true;
          timers.push(setTimeout(() => finish({ status: 'failed', reason: 'timeout' }), RECORDING_LIMITS.stopTimeoutMs));
          try { if (recorder.state !== 'inactive') recorder.stop(); else finalize(); }
          catch { finish({ status: 'failed', reason: 'recorder-error' }); }
        },
      };
      this.active = operation;
      options.signal?.addEventListener('abort', operation.cancel, { once: true });
      const startupTimer = setTimeout(() => finish({ status: 'failed', reason: 'timeout' }), RECORDING_LIMITS.startTimeoutMs);
      timers.push(startupTimer);

      const begin = async () => {
        try {
          const video = canvas.captureStream(30);
          tracks.push(...video.getTracks());
          if (video.getVideoTracks().length === 0) return finish({ status: 'failed', reason: 'device-unavailable' });
          let audio: MediaStreamTrack[] = [];
          let microphone: MediaStream | undefined;
          if (options.microphone) {
            if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return finish({ status: 'failed', reason: 'unsupported' });
            microphone = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
            // 授权弹窗无法主动取消，迟到的授权不能重新开启已退出的录屏。
            if (settled) { stopTracks(microphone.getTracks()); return; }
            tracks.push(...microphone.getTracks());
            audio = microphone.getAudioTracks();
            if (audio.length === 0) return finish({ status: 'failed', reason: 'device-unavailable' });
            audioKind = 'microphone';
          }
          if (settled) return;
          capture = options.captureAudio?.(microphone);
          if (capture) {
            // MediaRecorder 对多条音轨的支持不一致，混音必须只输出一条。
            audio = capture.stream.getAudioTracks();
            if (audio.length !== 1) return finish({ status: 'failed', reason: 'device-unavailable' });
            audioKind = microphone ? 'game-and-microphone' : 'game';
          }
          recorder = new MediaRecorder(new MediaStream([...video.getVideoTracks(), ...audio]), { mimeType: support.mimeType });
          recorder.ondataavailable = (event) => {
            if (settled || event.data.size === 0) return;
            bytes += event.data.size;
            if (bytes > RECORDING_LIMITS.maxBytes) return finish({ status: 'failed', reason: 'too-large' });
            chunks.push(event.data);
          };
          recorder.onerror = () => finish({ status: 'failed', reason: 'recorder-error' });
          recorder.onstop = finalize;
          recorder.start(250);
          if (settled) return;
          clearTimeout(startupTimer);
          timers.push(setTimeout(operation.stop, RECORDING_LIMITS.durationMs));
          options.onStarted?.();
        } catch (error) {
          const denied = error instanceof Error && error.name === 'NotAllowedError';
          finish({ status: 'failed', reason: denied ? 'permission-denied' : 'recorder-error' });
        }
      };
      void begin();
    });
  }

  stop(): void { this.active?.stop(); }
  cancel(): void { this.active?.cancel(); }
}

function stopTracks(tracks: MediaStreamTrack[]): void {
  for (const track of new Set(tracks)) {
    try { track.stop(); } catch { /* 一路轨道的异常不能阻止其余轨道释放。 */ }
  }
}
