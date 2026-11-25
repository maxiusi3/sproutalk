// 录屏：把 canvas 画面和一路混好的音频录成视频文件。

const TYPES = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'];

export function supportedRecordingTypes(): string[] {
  if (typeof MediaRecorder === 'undefined') return [];
  return TYPES.filter((t) => MediaRecorder.isTypeSupported(t));
}

export function canCaptureCanvas(): boolean {
  return typeof HTMLCanvasElement !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function';
}

export function recordClip(canvas: HTMLCanvasElement, audio: MediaStream, durationMs: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const video = canvas.captureStream(30);
    const stream = new MediaStream([...video.getVideoTracks(), ...audio.getAudioTracks()]);
    const mimeType = supportedRecordingTypes()[0];
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onerror = (e) => reject(new Error(`MediaRecorder error: ${String((e as unknown as { error?: unknown }).error)}`));
    recorder.onstop = () => {
      for (const track of video.getTracks()) track.stop();
      resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || 'video/mp4' }));
    };
    recorder.start(1000);
    setTimeout(() => {
      if (recorder.state !== 'inactive') recorder.stop();
    }, durationMs);
  });
}
