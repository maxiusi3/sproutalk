// 阶段 5 本机精彩片段录屏与分享助手（完全在浏览器本地混流，不上传服务器）。

import { canCaptureCanvas, recordClip, supportedRecordingTypes } from './recorder';

export interface HighlightClipResult {
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
}

export async function captureStageHighlightClip(
  canvas: HTMLCanvasElement,
  durationMs = 5000,
): Promise<HighlightClipResult> {
  if (!canCaptureCanvas() || supportedRecordingTypes().length === 0) {
    throw new Error('当前浏览器不支持网页内 Canvas 录屏，请使用下方 iPad 系统录屏引导。');
  }

  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;

  let mixedStream = new MediaStream();
  let audioCtx: AudioContext | undefined;
  let micStream: MediaStream | undefined;

  try {
    if (Ctor) {
      audioCtx = new Ctor();
      const dest = audioCtx.createMediaStreamDestination();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = 523.25;
      gain.gain.value = 0.04;
      osc.connect(gain);
      gain.connect(dest);
      osc.start();
      setTimeout(() => osc.stop(), Math.max(300, durationMs - 150));

      if (navigator.mediaDevices?.getUserMedia) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          audioCtx.createMediaStreamSource(micStream).connect(dest);
        } catch {
          // 未授麦或测试环境无麦克风时退回纯合成伴音
        }
      }
      mixedStream = dest.stream;
    }

    const blob = await recordClip(canvas, mixedStream, durationMs);
    return {
      blob,
      mimeType: blob.type || supportedRecordingTypes()[0] || 'video/mp4',
      sizeBytes: blob.size,
    };
  } finally {
    micStream?.getTracks().forEach((t) => t.stop());
    if (audioCtx) void audioCtx.close();
  }
}

export async function shareHighlightClip(blob: Blob): Promise<'shared' | 'unsupported' | 'cancelled'> {
  const nav = navigator as Navigator & { share?: (data: ShareData) => Promise<void> };
  if (typeof nav.share !== 'function') {
    return 'unsupported';
  }
  try {
    const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
    const file = new File([blob], `sproutalk-highlight.${ext}`, {
      type: blob.type || 'video/mp4',
    });
    await nav.share({
      title: 'Sproutalk Highlight',
      files: [file],
    });
    return 'shared';
  } catch {
    return 'cancelled';
  }
}
