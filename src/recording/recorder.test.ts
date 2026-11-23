import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalRecorder, RECORDING_LIMITS, recordingSupport } from './recorder';

class Track {
  stop = vi.fn();
  constructor(readonly kind: 'audio' | 'video') {}
}
class Stream {
  constructor(private tracks: Track[] = []) {}
  getTracks() { return this.tracks; }
  getAudioTracks() { return this.tracks.filter((track) => track.kind === 'audio'); }
  getVideoTracks() { return this.tracks.filter((track) => track.kind === 'video'); }
}
class Recorder {
  static isTypeSupported = (type: string) => type === 'video/webm';
  static latest: Recorder;
  state = 'inactive';
  mimeType = 'video/webm';
  ondataavailable?: (event: { data: Blob }) => void;
  onerror?: () => void;
  onstop?: () => void;
  start = vi.fn(() => { this.state = 'recording'; });
  stop = vi.fn(() => {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['video'], { type: this.mimeType }) });
    this.onstop?.();
  });
  constructor(readonly stream: Stream) { Recorder.latest = this; }
}

function fixture() {
  const video = new Track('video');
  const mic = new Track('audio');
  const captureStream = vi.fn(() => new Stream([video]));
  const canvas = { captureStream } as unknown as HTMLCanvasElement;
  const getUserMedia = vi.fn(async () => new Stream([mic]));
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  return { canvas, video, mic, captureStream, getUserMedia, recorder: new LocalRecorder() };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('MediaRecorder', Recorder);
  vi.stubGlobal('MediaStream', Stream);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('bounded local recording', () => {
  it('does not create a game audio output without recording consent', async () => {
    const f = fixture();
    const captureAudio = vi.fn();
    await f.recorder.record(f.canvas, { consent: false, microphone: false, captureAudio });
    expect(captureAudio).not.toHaveBeenCalled();
  });

  it('records game audio without requesting the microphone and releases the output once', async () => {
    const f = fixture();
    const mixed = new Track('audio');
    const output = { stream: new Stream([mixed]) as unknown as MediaStream, dispose: vi.fn(() => mixed.stop()) };
    const result = f.recorder.record(f.canvas, { consent: true, microphone: false, captureAudio: () => output });
    expect(Recorder.latest.stream.getAudioTracks()).toEqual([mixed]);
    f.recorder.stop();
    expect(await result).toMatchObject({ status: 'ready', clip: { audio: 'game' } });
    expect(output.dispose).toHaveBeenCalledOnce();
    expect(f.getUserMedia).not.toHaveBeenCalled();
  });

  it('passes the authorized microphone into a single mixed audio track', async () => {
    const f = fixture();
    const mixed = new Track('audio');
    const output = { stream: new Stream([mixed]) as unknown as MediaStream, dispose: vi.fn(() => mixed.stop()) };
    const captureAudio = vi.fn((_microphone?: MediaStream) => output);
    const result = f.recorder.record(f.canvas, { consent: true, microphone: true, captureAudio });
    await Promise.resolve();
    expect(captureAudio.mock.calls[0]?.[0]).toBeDefined();
    expect(Recorder.latest.stream.getAudioTracks()).toEqual([mixed]);
    f.recorder.stop();
    expect(await result).toMatchObject({ status: 'ready', clip: { audio: 'game-and-microphone' } });
    expect(f.mic.stop).toHaveBeenCalledOnce();
    expect(output.dispose).toHaveBeenCalledOnce();
  });

  it('disposes a mixed output on cancellation without double-stopping its owned track', async () => {
    const f = fixture();
    const mixed = new Track('audio');
    const output = { stream: new Stream([mixed]) as unknown as MediaStream, dispose: vi.fn(() => mixed.stop()) };
    const result = f.recorder.record(f.canvas, { consent: true, microphone: false, captureAudio: () => output });
    f.recorder.cancel();
    f.recorder.cancel();
    expect(await result).toEqual({ status: 'cancelled' });
    expect(mixed.stop).toHaveBeenCalledOnce();
    expect(f.video.stop).toHaveBeenCalledOnce();
  });

  it('keeps microphone-only fallback when the game audio bus is unavailable', async () => {
    const f = fixture();
    const result = f.recorder.record(f.canvas, { consent: true, microphone: true, captureAudio: () => undefined });
    await Promise.resolve();
    expect(Recorder.latest.stream.getAudioTracks()).toEqual([f.mic]);
    f.recorder.stop();
    expect(await result).toMatchObject({ status: 'ready', clip: { audio: 'microphone' } });
  });

  it('rejects unusable mixed outputs and releases every acquired resource', async () => {
    const f = fixture();
    const output = { stream: new Stream() as unknown as MediaStream, dispose: vi.fn() };
    expect(await f.recorder.record(f.canvas, { consent: true, microphone: true, captureAudio: () => output })).toEqual({ status: 'failed', reason: 'device-unavailable' });
    expect(output.dispose).toHaveBeenCalledOnce();
    expect(f.video.stop).toHaveBeenCalledOnce();
    expect(f.mic.stop).toHaveBeenCalledOnce();
  });

  it('never creates mixed output after permission is cancelled and then granted late', async () => {
    const f = fixture();
    const captureAudio = vi.fn();
    let allow!: (stream: Stream) => void;
    f.getUserMedia.mockImplementation(() => new Promise((resolve) => { allow = resolve; }));
    const result = f.recorder.record(f.canvas, { consent: true, microphone: true, captureAudio });
    f.recorder.cancel();
    allow(new Stream([f.mic]));
    await result;
    expect(captureAudio).not.toHaveBeenCalled();
    expect(f.mic.stop).toHaveBeenCalledOnce();
  });

  it('requires explicit consent before capturing canvas or requesting a microphone', async () => {
    const f = fixture();
    expect(await f.recorder.record(f.canvas, { consent: false, microphone: true })).toEqual({ status: 'failed', reason: 'consent-required' });
    expect(f.captureStream).not.toHaveBeenCalled();
    expect(f.getUserMedia).not.toHaveBeenCalled();
  });

  it('reports unsupported capabilities without starting capture', async () => {
    const f = fixture();
    vi.stubGlobal('MediaRecorder', undefined);
    expect(recordingSupport(f.canvas).supported).toBe(false);
    expect(await f.recorder.record(f.canvas, { consent: true, microphone: false })).toEqual({ status: 'failed', reason: 'unsupported' });
    expect(f.captureStream).not.toHaveBeenCalled();
  });

  it('records video without opening the microphone and stops automatically', async () => {
    const f = fixture();
    const result = f.recorder.record(f.canvas, { consent: true, microphone: false });
    await vi.advanceTimersByTimeAsync(RECORDING_LIMITS.durationMs);
    expect(await result).toMatchObject({ status: 'ready', clip: { audio: 'none', blob: { type: 'video/webm' } } });
    expect(f.getUserMedia).not.toHaveBeenCalled();
    expect(f.video.stop).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('includes mic audio only when separately requested and releases both tracks', async () => {
    const f = fixture();
    const result = f.recorder.record(f.canvas, { consent: true, microphone: true });
    await vi.advanceTimersByTimeAsync(1);
    f.recorder.stop();
    expect(await result).toMatchObject({ status: 'ready', clip: { audio: 'microphone' } });
    expect(f.getUserMedia).toHaveBeenCalledWith({ audio: true, video: false });
    expect(f.video.stop).toHaveBeenCalledOnce();
    expect(f.mic.stop).toHaveBeenCalledOnce();
  });

  it('discards the recording on abort rather than publishing a partial clip', async () => {
    const f = fixture();
    const controller = new AbortController();
    const result = f.recorder.record(f.canvas, { consent: true, microphone: true, signal: controller.signal });
    await vi.advanceTimersByTimeAsync(1);
    controller.abort();
    expect(await result).toEqual({ status: 'cancelled' });
    expect(f.video.stop).toHaveBeenCalledOnce();
    expect(f.mic.stop).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('releases a late microphone grant after cancellation without starting a recorder', async () => {
    const f = fixture();
    let allow!: (stream: Stream) => void;
    f.getUserMedia.mockImplementation(() => new Promise((resolve) => { allow = resolve; }));
    const result = f.recorder.record(f.canvas, { consent: true, microphone: true });
    f.recorder.cancel();
    expect(await result).toEqual({ status: 'cancelled' });
    allow(new Stream([f.mic]));
    await Promise.resolve();
    expect(f.mic.stop).toHaveBeenCalledOnce();
    expect(f.video.stop).toHaveBeenCalledOnce();
  });

  it('cleans up when microphone permission is refused', async () => {
    const f = fixture();
    f.getUserMedia.mockRejectedValue(new DOMException('denied', 'NotAllowedError'));
    expect(await f.recorder.record(f.canvas, { consent: true, microphone: true })).toEqual({ status: 'failed', reason: 'permission-denied' });
    expect(f.video.stop).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('bounds permission waits and releases a grant that arrives after timeout', async () => {
    const f = fixture();
    let allow!: (stream: Stream) => void;
    f.getUserMedia.mockImplementation(() => new Promise((resolve) => { allow = resolve; }));
    const result = f.recorder.record(f.canvas, { consent: true, microphone: true });
    await vi.advanceTimersByTimeAsync(RECORDING_LIMITS.startTimeoutMs);
    expect(await result).toEqual({ status: 'failed', reason: 'timeout' });
    allow(new Stream([f.mic]));
    await Promise.resolve();
    expect(f.mic.stop).toHaveBeenCalledOnce();
  });

  it('bounds finalization when MediaRecorder never emits stop', async () => {
    const f = fixture();
    const result = f.recorder.record(f.canvas, { consent: true, microphone: false });
    await vi.advanceTimersByTimeAsync(1);
    Recorder.latest.stop.mockImplementation(() => { Recorder.latest.state = 'inactive'; });
    f.recorder.stop();
    await vi.advanceTimersByTimeAsync(RECORDING_LIMITS.stopTimeoutMs);
    expect(await result).toEqual({ status: 'failed', reason: 'timeout' });
    expect(f.video.stop).toHaveBeenCalledOnce();
  });

  it('discards oversized buffers and handles recorder errors', async () => {
    const f = fixture();
    const first = f.recorder.record(f.canvas, { consent: true, microphone: false });
    await vi.advanceTimersByTimeAsync(1);
    Recorder.latest.ondataavailable?.({ data: new Blob([new Uint8Array(RECORDING_LIMITS.maxBytes + 1)]) });
    expect(await first).toEqual({ status: 'failed', reason: 'too-large' });
    const second = f.recorder.record(f.canvas, { consent: true, microphone: false });
    await vi.advanceTimersByTimeAsync(1);
    Recorder.latest.onerror?.();
    expect(await second).toEqual({ status: 'failed', reason: 'recorder-error' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects overlapping recordings without cancelling the first', async () => {
    const f = fixture();
    const first = f.recorder.record(f.canvas, { consent: true, microphone: false });
    expect(await f.recorder.record(f.canvas, { consent: true, microphone: false })).toEqual({ status: 'failed', reason: 'busy' });
    f.recorder.cancel();
    expect(await first).toEqual({ status: 'cancelled' });
  });

  it('does not leave a timer if start immediately reports an error', async () => {
    const f = fixture();
    vi.stubGlobal('MediaRecorder', class extends Recorder {
      override start = vi.fn(() => { this.onerror?.(); });
    });
    expect(await f.recorder.record(f.canvas, { consent: true, microphone: false })).toEqual({ status: 'failed', reason: 'recorder-error' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects empty output instead of offering an unusable file', async () => {
    const f = fixture();
    const result = f.recorder.record(f.canvas, { consent: true, microphone: false });
    Recorder.latest.stop.mockImplementation(() => { Recorder.latest.state = 'inactive'; Recorder.latest.onstop?.(); });
    f.recorder.stop();
    expect(await result).toEqual({ status: 'failed', reason: 'empty' });
    expect(f.video.stop).toHaveBeenCalledOnce();
  });

  it('does not open any track for an already aborted scene', async () => {
    const f = fixture();
    const controller = new AbortController();
    controller.abort();
    expect(await f.recorder.record(f.canvas, { consent: true, microphone: true, signal: controller.signal })).toEqual({ status: 'cancelled' });
    expect(f.captureStream).not.toHaveBeenCalled();
    expect(f.getUserMedia).not.toHaveBeenCalled();
  });

  it('announces capture only after microphone permission so the scene can wait safely', async () => {
    const f = fixture();
    let allow!: (stream: Stream) => void;
    f.getUserMedia.mockImplementation(() => new Promise((resolve) => { allow = resolve; }));
    const onStarted = vi.fn();
    const result = f.recorder.record(f.canvas, { consent: true, microphone: true, onStarted });
    expect(onStarted).not.toHaveBeenCalled();
    allow(new Stream([f.mic]));
    await Promise.resolve();
    expect(onStarted).toHaveBeenCalledOnce();
    f.recorder.cancel();
    await result;
  });
});
