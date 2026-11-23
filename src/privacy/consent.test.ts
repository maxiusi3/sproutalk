import { describe, expect, it } from 'vitest';
import { ConsentStore, CONSENT_KEY, CONSENT_VERSION, isWechat, isIpadSafari, validParentAnswer } from './consent';

function storage() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); }, removeItem: (key: string) => { data.delete(key); } };
}

describe('parent consent', () => {
  it('defaults to no consent and persists only a versioned consent flag', () => {
    const disk = storage();
    const store = new ConsentStore(disk);
    expect(store.voiceAllowed).toBe(false);
    store.grant();
    expect(new ConsentStore(disk).voiceAllowed).toBe(true);
    expect(JSON.parse(disk.getItem(CONSENT_KEY)!)).toEqual({ version: CONSENT_VERSION, voice: true });
  });
  it('does not trust malformed, outdated or non-boolean flags', () => {
    const disk = storage();
    for (const value of ['null', '[]', '{', '{"version":0,"voice":true}', `{"version":${CONSENT_VERSION},"voice":"true"}`]) {
      disk.setItem(CONSENT_KEY, value);
      expect(new ConsentStore(disk).voiceAllowed).toBe(false);
    }
  });
  it('revokes consent immediately and for subsequent sessions', () => {
    const disk = storage();
    const store = new ConsentStore(disk);
    store.grant(); store.revoke();
    expect(store.voiceAllowed).toBe(false);
    expect(new ConsentStore(disk).voiceAllowed).toBe(false);
  });
  it('works for this session when browser storage is unavailable', () => {
    const store = new ConsentStore({ getItem() { throw Error(); }, setItem() { throw Error(); }, removeItem() { throw Error(); } });
    store.grant(); expect(store.voiceAllowed).toBe(true);
    store.revoke(); expect(store.voiceAllowed).toBe(false);
  });
  it('requires an exact numeric answer rather than a partial parse', () => {
    expect(validParentAnswer('42', 17, 25)).toBe(true);
    for (const answer of ['', '42abc', '4.2e1', 'forty two', '43']) expect(validParentAnswer(answer, 17, 25)).toBe(false);
  });
});

describe('browser entry routing', () => {
  it('detects WeChat regardless of casing', () => {
    expect(isWechat('iPad MicroMessenger/8.0')).toBe(true);
    expect(isWechat('micromessenger')).toBe(true);
    expect(isWechat('Version/17 Safari/605')).toBe(false);
  });
  it('recognizes desktop-UA iPad Safari but not iOS Chrome or desktop Safari', () => {
    const safari = 'Version/17.0 Mobile/15E148 Safari/604.1';
    expect(isIpadSafari(`iPad ${safari}`, 'iPad', 5)).toBe(true);
    expect(isIpadSafari(`Macintosh ${safari}`, 'MacIntel', 5)).toBe(true);
    expect(isIpadSafari(`Macintosh ${safari}`, 'MacIntel', 0)).toBe(false);
    expect(isIpadSafari(`iPad CriOS/130 ${safari}`, 'iPad', 5)).toBe(false);
    expect(isIpadSafari(`iPad MicroMessenger ${safari}`, 'iPad', 5)).toBe(false);
  });
});
