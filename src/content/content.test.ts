import { describe, expect, it } from 'vitest';
import { tokenize } from '../judge/judge';
import { CATALOG } from './catalog';
import { LEVELS } from './levels';

describe('catalog', () => {
  it('only references towers that exist', () => {
    for (const song of Object.values(CATALOG.songs)) expect(CATALOG.towers[song.tower], song.id).toBeDefined();
    for (const z of Object.values(CATALOG.zombies)) {
      if (z.weakTo) expect(CATALOG.towers[z.weakTo], z.id).toBeDefined();
    }
  });

  it('keys every entry by its own id', () => {
    for (const table of [CATALOG.towers, CATALOG.zombies, CATALOG.songs]) {
      for (const [key, value] of Object.entries(table)) expect(value.id).toBe(key);
    }
  });

  it('has singable lines', () => {
    for (const song of Object.values(CATALOG.songs)) {
      expect(song.lines.length, song.id).toBeGreaterThan(0);
      for (const line of song.lines) expect(tokenize(line).length, line).toBeGreaterThan(0);
    }
  });
});

describe('levels', () => {
  it('are numbered 1, 2, 3, …', () => {
    expect(LEVELS.map((l) => l.id)).toEqual(LEVELS.map((_, i) => i + 1));
  });

  for (const level of LEVELS) {
    describe(`level ${level.id}`, () => {
      it('uses songs and zombies that exist', () => {
        for (const id of level.songs) expect(CATALOG.songs[id], id).toBeDefined();
        for (const s of level.spawns) expect(CATALOG.zombies[s.zombie], s.zombie).toBeDefined();
      });

      it('spawns in order, on real lanes', () => {
        const times = level.spawns.map((s) => s.at);
        expect(times).toEqual([...times].sort((a, b) => a - b));
        for (const s of level.spawns) {
          expect(s.lane).toBeGreaterThanOrEqual(0);
          expect(s.lane).toBeLessThan(level.lanes);
        }
      });

      it('can counter every special zombie with one of its songs', () => {
        const towers = new Set(level.songs.map((id) => CATALOG.songs[id].tower));
        for (const s of level.spawns) {
          const weakTo = CATALOG.zombies[s.zombie].weakTo;
          if (weakTo) expect(towers.has(weakTo), `${s.zombie} needs ${weakTo}`).toBe(true);
        }
      });

      it('cannot be won without singing', () => {
        // 僵尸比生命多：一句不唱，水晶迟早被攻破。
        expect(level.spawns.length).toBeGreaterThan(level.lives);
      });
    });
  }
});
