import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

it('blocks voice input without current parent consent even when called directly', async () => {
  vi.resetModules();
  const created = vi.fn();
  vi.stubGlobal('window', { location: { search: '' }, SpeechRecognition: class { constructor() { created(); } } });
  vi.stubGlobal('localStorage', { getItem: () => null });
  const { speechInput } = await import('./services');
  const heard = await speechInput().listen('hello');
  expect(heard.error).toBe('consent-required');
  expect(created).not.toHaveBeenCalled();
});

it('allows no-mic input without consent and does not create a recognizer', async () => {
  vi.resetModules();
  const created = vi.fn();
  const window = Object.assign(new EventTarget(), { location: { search: '?input=keys' }, SpeechRecognition: class { constructor() { created(); } } });
  vi.stubGlobal('window', window);
  vi.stubGlobal('localStorage', { getItem: () => null });
  const { speechInput } = await import('./services');
  const controller = new AbortController();
  const heard = speechInput().listen('hello', controller.signal);
  controller.abort();
  expect((await heard).verdict).toBe('silence');
  expect(created).not.toHaveBeenCalled();
});
