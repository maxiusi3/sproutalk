import { describe, expect, it } from 'vitest';
import { displayWords } from '../judge/judge';
import { DEFENSE_SONG_PLAYLIST } from '../xmas/defense-sim';
import { XMAS_PROMPT_LEVELS } from '../xmas/content';
import { midiToHz } from './song-melody';
import { findXmasLineScore, getXmasSongScores, XMAS_LINE_SCORES, xmasScoreDurationSeconds } from './xmas-melody';
import { XMAS_SINGING_TRACKS } from './xmas-singing-tracks';

describe('xmas melody scores & real neural singing tracks', () => {
  it('provides valid musical scores and pitched neural M4A tracks for all 16 lines across both Christmas songs', () => {
    expect(XMAS_LINE_SCORES).toHaveLength(16);
    expect(getXmasSongScores('jingle')).toHaveLength(8);
    expect(getXmasSongScores('wish')).toHaveLength(8);

    for (const line of DEFENSE_SONG_PLAYLIST) {
      const score = findXmasLineScore(line.text, line.trackKey);
      expect(score, line.trackKey).toBeDefined();
      expect(score!.trackKey).toBe(line.trackKey);
      const words = displayWords(line.text);
      for (const note of score!.notes) {
        expect(midiToHz(note.midi)).toBeGreaterThan(180);
        expect(midiToHz(note.midi)).toBeLessThan(450);
        expect(note.wordIndex).toBeGreaterThanOrEqual(0);
        expect(note.wordIndex).toBeLessThan(words.length);
      }
      expect(xmasScoreDurationSeconds(score!)).toBeGreaterThan(2.0);
      expect(XMAS_SINGING_TRACKS[score!.trackKey]?.length ?? 0, score!.trackKey).toBeGreaterThan(10000);
    }

    for (const level of XMAS_PROMPT_LEVELS) {
      for (const item of level.prompts.filter((p) => p.sung)) {
        const score = findXmasLineScore(item.target, item.trackKey);
        expect(score, item.target).toBeDefined();
        expect(XMAS_SINGING_TRACKS[score!.trackKey]?.length ?? 0, item.target).toBeGreaterThan(10000);
      }
    }
  });
});
