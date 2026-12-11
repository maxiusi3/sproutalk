import { afterEach, expect, it, vi } from 'vitest';
import { loadStars, saveStars } from './progress';

afterEach(() => vi.unstubAllGlobals());

it('ignores malformed local progress and only returns valid star ratings', () => {
  const getItem = vi.fn();
  vi.stubGlobal('localStorage', { getItem });
  for (const raw of ['null', '[]', 'true', '{']) {
    getItem.mockReturnValue(raw);
    expect(loadStars()).toEqual({});
  }
  getItem.mockReturnValue('{"1":3,"2":"2","3":99,"4":-1,"5":2.5,"x":3}');
  expect(loadStars()).toEqual({ 1: 3 });
});

it('preserves the highest valid star rating and rejects invalid writes', () => {
  let value = '{"1":3}';
  vi.stubGlobal('localStorage', {
    getItem: () => value,
    setItem: (_key: string, next: string) => { value = next; },
  });
  saveStars(1, 1);
  saveStars(2, 2);
  saveStars(3, Infinity);
  saveStars(-1, 3);
  expect(JSON.parse(value)).toEqual({ 1: 3, 2: 2 });
});
