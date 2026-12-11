import { describe, expect, it } from 'vitest';
import { displayWords, judge } from '../judge/judge';
import { XMAS_ALIASES } from './aliases';
import { XMAS_DEFENSE_UNITS, XMAS_LEVEL_ORDER, XMAS_NODES, XMAS_PROMPT_LEVELS, XMAS_SONGS, xmasKind } from './content';
import { DEFENSE_SONG_PLAYLIST, DEFENSE_WAVES } from './defense-sim';

describe('xmas content', () => {
  it('has unique level ids across 101-105 and matching node metadata', () => {
    const allIds = [...XMAS_PROMPT_LEVELS.map((l) => l.id), 103];
    expect(new Set(allIds).size).toBe(allIds.length);
    expect([...allIds].sort((a, b) => a - b)).toEqual([...XMAS_LEVEL_ORDER]);
    expect(XMAS_NODES.map((n) => n.id)).toEqual([...XMAS_LEVEL_ORDER]);
    expect(XMAS_LEVEL_ORDER.map((id) => xmasKind(id))).toEqual(['decorate', 'sleigh', 'defense', 'gifts', 'boss']);
  });

  it('gives every prompt a speakable target, non-empty emoji, and complete chorus finale', () => {
    for (const level of XMAS_PROMPT_LEVELS) {
      expect(level.prompts.length).toBeGreaterThanOrEqual(11);
      expect(level.prompts.some((p) => p.sung)).toBe(true);
      for (const item of level.prompts) {
        expect(displayWords(item.target).length, `${level.id}:${item.target}`).toBeGreaterThan(0);
        expect(item.emoji.trim().length, `${level.id}:${item.target}`).toBeGreaterThan(0);
      }
    }
  });

  it('includes the target inside options for every riddle round in level 104', () => {
    const gifts = XMAS_PROMPT_LEVELS.find((l) => l.kind === 'gifts')!;
    const riddles = gifts.prompts.filter((p) => !p.sung);
    expect(riddles).toHaveLength(8);
    for (const item of riddles) {
      expect(item.options).toHaveLength(3);
      expect(item.options!.some((o) => o.target === item.target && o.emoji === item.emoji)).toBe(true);
    }
  });

  it('keeps 103 winding-path defense songs (2 full 8-line carols), towers, and waves intact', () => {
    expect(DEFENSE_SONG_PLAYLIST).toHaveLength(16);
    expect(DEFENSE_WAVES).toHaveLength(16);
    for (const song of Object.values(XMAS_SONGS)) {
      expect(song.lines).toHaveLength(8);
      expect(XMAS_DEFENSE_UNITS.towers[song.tower], song.tower).toBeDefined();
      for (const line of song.lines) expect(displayWords(line).length).toBeGreaterThan(0);
    }
    const levelTowers = new Set(Object.values(XMAS_SONGS).map((s) => s.tower));
    for (const wave of DEFENSE_WAVES) {
      for (const spec of wave.enemies) {
        const enemy = XMAS_DEFENSE_UNITS.enemies[spec.kind];
        expect(enemy, spec.kind).toBeDefined();
        if (enemy.weakTo) expect(levelTowers.has(enemy.weakTo)).toBe(true);
      }
    }
  });

  it('matches known Christmas misrecognitions via XMAS_ALIASES', () => {
    expect(judge('gold bell', 'goal belle', { aliases: XMAS_ALIASES }).verdict).toBe('hit');
    expect(judge('Merry Christmas', 'mary crisis', { aliases: XMAS_ALIASES }).verdict).toBe('hit');
    expect(judge('teddy bear', 'eddie bear', { aliases: XMAS_ALIASES }).verdict).toBe('hit');
    expect(judge('Dashing through the snow', 'fashion through the snow', { aliases: XMAS_ALIASES }).verdict).toBe('hit');
  });
});
