import { describe, expect, it } from 'vitest';
import { displayWords } from '../judge/judge';
import { XMAS_CATALOG, XMAS_PROMPT_LEVELS } from '../xmas/content';
import { findXmasLineScore, xmasScoreDurationSeconds } from './xmas-melody';

describe('xmas melody scores', () => {
  it('provides valid musical scores for every song line in 103 and Boss stage 2', () => {
    for (const song of Object.values(XMAS_CATALOG.songs)) {
      for (const line of song.lines) {
        const score = findXmasLineScore(line);
        expect(score, line).toBeDefined();
        const words = displayWords(line);
        for (const note of score!.notes) {
          expect(note.midi).toBeGreaterThanOrEqual(48);
          expect(note.midi).toBeLessThanOrEqual(84);
          expect(note.wordIndex).toBeGreaterThanOrEqual(0);
          expect(note.wordIndex).toBeLessThan(words.length);
        }
        expect(xmasScoreDurationSeconds(score!)).toBeGreaterThan(1.5);
      }
    }

    const boss = XMAS_PROMPT_LEVELS.find((l) => l.id === 105)!;
    for (const item of boss.prompts.filter((p) => p.sung)) {
      expect(findXmasLineScore(item.target), item.target).toBeDefined();
    }
  });
});
