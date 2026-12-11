import { describe, expect, it } from 'vitest';
import { validateSongPack } from './manual-song-pack';
import { testSongPack } from './testing/song-pack';

describe('manual song pack', () => {
  it('accepts a complete pack and copies normalized data without changing the input', () => {
    const input = testSongPack();
    input.songs[0].title = '  Fixture star  ';
    const snapshot = structuredClone(input);
    const checked = validateSongPack(input);
    expect(checked.ok).toBe(true);
    if (!checked.ok) throw new Error(checked.errors.join('\n'));
    expect(checked.pack).toMatchObject({ songs: [{ title: 'Fixture star' }, {}, {}, {}, {}, {}] });
    expect(input).toEqual(snapshot);
    expect(checked.pack).not.toBe(input);
  });

  it.each([null, [], 'text', 1, {}, { schemaVersion: 2, songs: [] }])('rejects invalid root data: %j', (value) => {
    expect(validateSongPack(value).ok).toBe(false);
  });

  it('requires six distinct known ids', () => {
    const missing = testSongPack();
    missing.songs.pop();
    expect(validateSongPack(missing).ok).toBe(false);
    const duplicate = testSongPack();
    duplicate.songs[5].id = 'boat';
    expect(validateSongPack(duplicate).ok).toBe(false);
    const unknown = testSongPack();
    unknown.songs[5].id = '__proto__';
    expect(validateSongPack(unknown).ok).toBe(false);
  });

  it.each(['title', 'version', 'source'] as const)('requires nonblank %s', (field) => {
    const input = testSongPack();
    input.songs[0][field] = '   ';
    expect(validateSongPack(input).ok).toBe(false);
  });

  it('requires an explicit usage confirmation', () => {
    const input = testSongPack();
    input.songs[0].usageConfirmed = false;
    expect(validateSongPack(input).ok).toBe(false);
  });

  it('rejects sparse arrays instead of accepting skipped entries', () => {
    expect(validateSongPack({ schemaVersion: 1, songs: Array(6) }).ok).toBe(false);
    const input = testSongPack();
    input.songs[0].lines = Array(4);
    expect(validateSongPack(input).ok).toBe(false);
  });

  it.each([
    [], [''], ['test'], ['test', 'test', 'test', 12],
    ['test', 'test', 'test', '......'],
    ['test', 'test', 'test', 'one two three four five six seven eight'],
    ['test', 'test', 'test', 'a'.repeat(121)],
    ['test', 'test', 'test', 'test\ninput'],
  ].map((lines) => ({ lines })))('rejects invalid player lines %j', ({ lines }) => {
    const input = { ...testSongPack(), songs: testSongPack().songs.map((song, index) => index ? song : { ...song, lines }) };
    expect(validateSongPack(input).ok).toBe(false);
  });

  it('reports field paths without echoing lyric content', () => {
    const input = testSongPack();
    input.songs[0].lines[0] = 'private '.repeat(8);
    const result = validateSongPack(input);
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected validation failure');
    expect(result.errors.join('\n')).toContain('songs[0].lines[0]');
    expect(result.errors.join('\n')).not.toContain('private');
  });
});
