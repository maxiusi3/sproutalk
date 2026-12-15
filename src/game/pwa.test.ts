import { describe, expect, it } from 'vitest';
import { shouldRegisterServiceWorker } from './pwa';

describe('PWA Service Worker guard', () => {
  it('registers only in production when ServiceWorker API is available', () => {
    expect(shouldRegisterServiceWorker({ isProd: true, search: '', hasServiceWorker: true })).toBe(true);
    expect(shouldRegisterServiceWorker({ isProd: false, search: '', hasServiceWorker: true })).toBe(false);
    expect(shouldRegisterServiceWorker({ isProd: true, search: '', hasServiceWorker: false })).toBe(false);
  });

  it('honors ?nosw=1 and ?nosw=true opt-out flags', () => {
    expect(shouldRegisterServiceWorker({ isProd: true, search: '?nosw=1', hasServiceWorker: true })).toBe(false);
    expect(shouldRegisterServiceWorker({ isProd: true, search: '?nosw=true', hasServiceWorker: true })).toBe(false);
    expect(shouldRegisterServiceWorker({ isProd: true, search: '?scene=gallery', hasServiceWorker: true })).toBe(true);
  });
});
