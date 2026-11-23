import { describe, expect, it } from 'vitest';
import { displayWords, judge } from '../judge/judge';
import { XMAS_ALIASES } from './aliases';
import { XMAS_CATALOG, XMAS_LEVEL_ORDER, XMAS_NODES, XMAS_PROMPT_LEVELS, XMAS_TD_LEVELS, xmasKind } from './content';

describe('xmas content', () => {
  it('has unique level ids across 101-105 and matching node metadata', () => {
    const allIds = [...XMAS_PROMPT_LEVELS.map((l) => l.id), ...XMAS_TD_LEVELS.map((l) => l.id)];
    expect(new Set(allIds).size).toBe(allIds.length);
    expect([...allIds].sort((a, b) => a - b)).toEqual([...XMAS_LEVEL_ORDER]);
    expect(XMAS_NODES.map((n) => n.id)).toEqual([...XMAS_LEVEL_ORDER]);
    expect(XMAS_LEVEL_ORDER.map((id) => xmasKind(id))).toEqual(['decorate', 'sleigh', 'td', 'gifts', 'boss']);
  });

  it('gives every prompt a speakable target and non-empty emoji', () => {
    for (const level of XMAS_PROMPT_LEVELS) {
      expect(level.prompts.length).toBeGreaterThan(0);
      for (const item of level.prompts) {
        expect(displayWords(item.target).length, `${level.id}:${item.target}`).toBeGreaterThan(0);
        expect(item.emoji.trim().length, `${level.id}:${item.target}`).toBeGreaterThan(0);
      }
    }
  });

  it('includes the target inside options for every gifts round', () => {
    const gifts = XMAS_PROMPT_LEVELS.find((l) => l.kind === 'gifts')!;
    expect(gifts.prompts).toHaveLength(6);
    for (const item of gifts.prompts) {
      expect(item.options).toHaveLength(3);
      expect(item.options!.some((o) => o.target === item.target && o.emoji === item.emoji)).toBe(true);
    }
  });

  it('keeps 103 TD level songs, towers, snow monsters and frost counter intact', () => {
    const level = XMAS_TD_LEVELS[0];
    expect(level.theme).toBe('xmas');
    for (const songId of level.songs) {
      const song = XMAS_CATALOG.songs[songId];
      expect(song, songId).toBeDefined();
      expect(XMAS_CATALOG.towers[song.tower], song.tower).toBeDefined();
      for (const line of song.lines) expect(displayWords(line).length).toBeGreaterThan(0);
    }
    const levelTowers = new Set(level.songs.map((id) => XMAS_CATALOG.songs[id].tower));
    for (const spawn of level.spawns) {
      const monster = XMAS_CATALOG.zombies[spawn.zombie];
      expect(monster, spawn.zombie).toBeDefined();
      if (monster.weakTo) expect(levelTowers.has(monster.weakTo)).toBe(true);
    }
  });

  it('matches known Christmas misrecognitions via XMAS_ALIASES', () => {
    expect(judge('gold bell', 'goal belle', { aliases: XMAS_ALIASES }).verdict).toBe('hit');
    expect(judge('Merry Christmas', 'mary crisis', { aliases: XMAS_ALIASES }).verdict).toBe('hit');
    expect(judge('teddy bear', 'eddie bear', { aliases: XMAS_ALIASES }).verdict).toBe('hit');
  });
});
