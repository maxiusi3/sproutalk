import { describe, expect, it } from 'vitest';
import { CATALOG } from '../content/catalog';
import { LEVELS } from '../content/levels';
import { buildContentExpansion } from '../content/expansion';
import { SONG_SLOTS } from '../content/manual-song-pack';
import { testSongPack } from '../content/testing/song-pack';
import type { Verdict } from '../judge/judge';
import { LevelSim } from './sim';

const base = { catalog: CATALOG, levels: LEVELS };

function play(levelIndex: number, seconds: number, verdict: Verdict) {
  const content = buildContentExpansion(base, testSongPack());
  const sim = new LevelSim(content.levels[levelIndex], content.catalog);
  const heard = new Set<string>();
  const killed = new Set<string>();
  for (let turn = 0; turn < 1000 && !sim.ended; turn++) {
    for (const event of sim.advance(seconds)) {
      if (event.type === 'zombieKilled') killed.add(event.zombie.kind.id);
    }
    if (!sim.ended) { heard.add(sim.currentLine.song.id); sim.judge(verdict); }
  }
  return { sim, heard, killed };
}

describe('six-song expansion with test-only input', () => {
  it('builds all six counter pairs without mutating the current game content', () => {
    const snapshot = structuredClone(base);
    const content = buildContentExpansion(base, testSongPack());
    expect(Object.keys(content.catalog.songs)).toHaveLength(6);
    expect(Object.keys(content.catalog.towers)).toHaveLength(6);
    expect(Object.keys(content.catalog.zombies)).toHaveLength(9);
    expect(base).toEqual(snapshot);
    expect(content.levels.slice(0, 3)).toEqual(LEVELS.slice(0, 3));
    expect(content).not.toBe(base);
    for (const slot of SONG_SLOTS) {
      expect(content.catalog.songs[slot.id].tower).toBe(slot.tower);
      expect(content.catalog.zombies[slot.special].weakTo).toBe(slot.tower);
      for (const tower of Object.values(content.catalog.towers)) {
        expect(LevelSim.canHurt(tower, content.catalog.zombies[slot.special])).toBe(tower.id === slot.tower);
      }
    }
  });

  it('rejects missing manual text instead of silently activating placeholders', () => {
    expect(() => buildContentExpansion(base, { schemaVersion: 1, songs: [] })).toThrow(/songs/);
  });

  it('isolates returned unit and level data from the supplied base', () => {
    const original = structuredClone(base);
    const snapshot = structuredClone(original);
    const content = buildContentExpansion(original, testSongPack());
    content.catalog.towers.star.damage = 99;
    content.catalog.zombies.walker.hp = 99;
    content.levels[0].spawns[0].at = 999;
    expect(original).toEqual(snapshot);
  });

  it('keeps ordered spawns, valid lanes and an available counter in each level', () => {
    const { catalog, levels } = buildContentExpansion(base, testSongPack());
    expect(levels.map((level) => level.id)).toEqual([1, 2, 3, 4, 5]);
    for (const level of levels) {
      const towers = level.songs.map((id) => catalog.songs[id].tower);
      const times = level.spawns.map((spawn) => spawn.at);
      expect(times).toEqual([...times].sort((a, b) => a - b));
      for (const spawn of level.spawns) {
        expect(spawn.lane).toBeGreaterThanOrEqual(0);
        expect(spawn.lane).toBeLessThan(level.lanes);
        const special = catalog.zombies[spawn.zombie].weakTo;
        if (special) expect(towers).toContain(special);
      }
    }
  });

  for (const seconds of [6, 8, 10]) {
    it(`wins all five levels with hits at ${seconds} seconds and uses all six counters`, () => {
      const heard = new Set<string>();
      const killed = new Set<string>();
      for (let index = 0; index < LEVELS.length; index++) {
        const result = play(index, seconds, 'hit');
        expect(result.sim.phase, `level ${index + 1}`).toBe('won');
        expect(result.sim.stars).toBe(3);
        for (const id of result.heard) heard.add(id);
        for (const id of result.killed) killed.add(id);
      }
      expect(heard).toEqual(new Set(SONG_SLOTS.map((slot) => slot.id)));
      for (const slot of SONG_SLOTS) expect(killed, slot.special).toContain(slot.special);
    });
  }

  it('loses every level without singing', () => {
    for (let index = 0; index < LEVELS.length; index++) expect(play(index, 8, 'silence').sim.phase).toBe('lost');
  });
});
