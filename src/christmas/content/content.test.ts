import { describe, expect, it } from 'vitest';
import { tokenize } from '../judge/judge';
import { CATALOG } from './catalog';
import { LEVELS } from './levels';

describe('catalog', () => {
  it('contains six distinct songs, towers and special counters used in the five levels', () => {
    expect(Object.values(CATALOG.songs)).toHaveLength(6);
    expect(Object.values(CATALOG.towers)).toHaveLength(6);
    expect(new Set(Object.values(CATALOG.songs).map((song) => song.tower)).size).toBe(6);
    expect(new Set(LEVELS.flatMap((level) => level.songs))).toEqual(new Set(Object.keys(CATALOG.songs)));
    for (const song of Object.values(CATALOG.songs)) {
      const special = Object.values(CATALOG.zombies).find((zombie) => zombie.weakTo === song.tower);
      expect(special, song.id).toBeDefined();
      expect(LEVELS.some((level) => level.spawns.some((spawn) => spawn.zombie === special?.id))).toBe(true);
    }
  });

  it('keeps player lines short and excludes uncleared lyric versions', () => {
    for (const song of Object.values(CATALOG.songs)) {
      expect(song.title).not.toMatch(/Wheels on the Bus|Five Little Pumpkins/);
      for (const line of song.lines) expect(tokenize(line).length, line).toBeLessThanOrEqual(7);
    }
  });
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

  it('has complete 6-line singable verses and distinct traits for all zombies', () => {
    for (const song of Object.values(CATALOG.songs)) {
      expect(song.lines.length, song.id).toBe(6);
      for (const line of song.lines) expect(tokenize(line).length, line).toBeGreaterThan(0);
    }
    const traits = new Set<string>();
    const abilities = new Set<string>();
    for (const z of Object.values(CATALOG.zombies)) {
      expect(z.trait, z.id).toBeTruthy();
      traits.add(z.trait!);
      if (z.id !== 'walker') {
        expect(z.ability, z.id).toBeTruthy();
        abilities.add(z.ability!);
      }
    }
    expect(traits.size).toBe(9);
    expect(abilities.size).toBe(8);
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
