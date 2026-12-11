import { afterEach, describe, expect, it, vi } from 'vitest';
import { recognizeOnce } from './browser-recognition';

interface Result {
  isFinal: boolean;
  length: number;
  [index: number]: { transcript: string; confidence: number };
}

function recognizer() {
  vi.useFakeTimers();
  const rec = {
    lang: '', continuous: true, interimResults: false, maxAlternatives: 0,
    start: vi.fn(), stop: vi.fn(), abort: vi.fn(),
    onaudiostart: null as (() => void) | null,
    onspeechstart: null as (() => void) | null,
    onspeechend: null as (() => void) | null,
    onresult: null as ((event: { results: Result[] }) => void) | null,
    onerror: null as ((event: { error: string; message?: string }) => void) | null,
    onend: null as (() => void) | null,
  };
  const created = vi.fn();
  vi.stubGlobal('window', { SpeechRecognition: class { constructor() { created(); return rec; } } });
  return { rec, created };
}

function result(text: string, isFinal = false): { results: Result[] } {
  return { results: [{ isFinal, length: 1, 0: { transcript: text, confidence: 0.9 } }] };
}

afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('browser recognition lifecycle', () => {
  it('settles the hard timeout even if the browser abort throws', async () => {
    const { rec } = recognizer();
    rec.abort.mockImplementation(() => { throw new Error('abort failed'); });
    const pending = recognizeOnce({ timeoutMs: 100 });
    expect(() => vi.advanceTimersByTime(3100)).not.toThrow();
    await expect(pending).resolves.toMatchObject({ error: 'no-end-event', alternatives: [] });
    expect(rec.stop).toHaveBeenCalledOnce();
    expect(rec.abort).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('settles and attempts abort if stopping the browser throws', async () => {
    const { rec } = recognizer();
    rec.stop.mockImplementation(() => { throw new Error('stop failed'); });
    const pending = recognizeOnce({ timeoutMs: 100 });
    expect(() => vi.advanceTimersByTime(100)).not.toThrow();
    await expect(pending).resolves.toMatchObject({ error: expect.stringContaining('stop-threw') });
    expect(rec.abort).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('settles an exit even if abort throws and removes its signal subscription', async () => {
    const { rec } = recognizer();
    rec.abort.mockImplementation(() => { throw new Error('abort failed'); });
    const { signal } = new AbortController();
    // Capture the signal boundary so an uncaught listener error becomes a test assertion.
    const subscribed = vi.spyOn(signal, 'addEventListener').mockImplementation(() => {});
    const removed = vi.spyOn(signal, 'removeEventListener');
    const pending = recognizeOnce({ signal });
    const listener = subscribed.mock.calls[0][1] as EventListener;
    expect(() => listener(new Event('abort'))).not.toThrow();
    await expect(pending).resolves.toMatchObject({ error: 'aborted' });
    expect(removed).toHaveBeenCalledWith('abort', listener);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ignores queued callbacks and detaches handlers after normal completion', async () => {
    const { rec } = recognizer();
    const onInterim = vi.fn();
    const pending = recognizeOnce({ onInterim });
    const queuedResult = rec.onresult!;
    const queuedAudioStart = rec.onaudiostart!;
    queuedResult(result('red blue'));
    rec.onend!();
    const completed = await pending;
    const snapshot = structuredClone(completed);
    queuedResult(result('late words'));
    queuedAudioStart();
    expect(onInterim).toHaveBeenCalledTimes(1);
    expect(completed).toEqual(snapshot);
    for (const handler of ['onaudiostart', 'onspeechstart', 'onspeechend', 'onresult', 'onerror', 'onend'] as const) {
      expect(rec[handler], handler).toBeNull();
    }
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps final alternatives and clears timers on a normal end', async () => {
    const { rec } = recognizer();
    const pending = recognizeOnce();
    rec.onresult!(result(' red blue ', true));
    rec.onend!();
    await expect(pending).resolves.toMatchObject({
      alternatives: [{ transcript: 'red blue', confidence: 0.9 }], fromInterim: false, error: undefined,
    });
    expect(rec).toMatchObject({ lang: 'en-US', continuous: false, interimResults: true, maxAlternatives: 3 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not construct a recognizer for an already aborted request', async () => {
    const { created } = recognizer();
    const controller = new AbortController();
    controller.abort();
    await expect(recognizeOnce({ signal: controller.signal })).resolves.toMatchObject({ error: 'aborted' });
    expect(created).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('lets stop deliver a final result instead of aborting a normal timeout', async () => {
    const { rec } = recognizer();
    rec.stop.mockImplementation(() => {
      rec.onresult!(result('red blue', true));
      rec.onend!();
    });
    const pending = recognizeOnce({ timeoutMs: 100 });
    vi.advanceTimersByTime(100);
    await expect(pending).resolves.toMatchObject({ fromInterim: false, error: undefined });
    expect(rec.abort).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('preserves the first service error through timeout cleanup', async () => {
    const { rec } = recognizer();
    const pending = recognizeOnce({ timeoutMs: 100 });
    rec.onerror!({ error: 'network', message: 'offline' });
    vi.advanceTimersByTime(3100);
    await expect(pending).resolves.toMatchObject({ error: 'network: offline' });
    expect(rec.abort).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});
