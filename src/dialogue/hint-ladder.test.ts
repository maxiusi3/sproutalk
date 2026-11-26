import { describe, expect, it } from 'vitest';
import type { HintLadder } from '../language/types';
import { HintLadderTracker } from './hint-ladder';

const SAMPLE_HINTS: HintLadder = {
  visualCueId: 'cue_cat',
  keywords: ['small', 'red', 'cat'],
  modelSentence: 'It is a small red cat.',
};

describe('HintLadderTracker', () => {
  it('advances 0 → 1 → 2 → 3 on silence and caps at 3', () => {
    const tracker = new HintLadderTracker();
    expect(tracker.snapshot(SAMPLE_HINTS)).toEqual({ level: 0, usedModelSentence: false });

    tracker.onSilence();
    expect(tracker.snapshot(SAMPLE_HINTS)).toEqual({
      level: 1,
      visualCueId: 'cue_cat',
      usedModelSentence: false,
    });

    tracker.onSilence();
    expect(tracker.snapshot(SAMPLE_HINTS)).toEqual({
      level: 2,
      visualCueId: 'cue_cat',
      keywords: ['small', 'red', 'cat'],
      usedModelSentence: false,
    });

    tracker.onSilence();
    tracker.onSilence();
    expect(tracker.snapshot(SAMPLE_HINTS)).toEqual({
      level: 3,
      visualCueId: 'cue_cat',
      keywords: ['small', 'red', 'cat'],
      modelSentence: 'It is a small red cat.',
      usedModelSentence: false,
    });
  });

  it('advances after 2 consecutive unknowns, resets counter on progress, and guides immediately on non_english', () => {
    const tracker = new HintLadderTracker();
    expect(tracker.onUnknown('out_of_scope')).toBe(0);
    // 半懂或听懂后清零连续没听懂计数
    tracker.onProgress(false);
    expect(tracker.onUnknown('out_of_scope')).toBe(0);
    expect(tracker.onUnknown('out_of_scope')).toBe(1);

    // 中文/拼音在 level 0 时立即升到 1
    const nonEng = new HintLadderTracker();
    expect(nonEng.onUnknown('non_english')).toBe(1);
  });

  it('advances on help and preserves maxLevelUsed & usedModelSentence across resetTurn', () => {
    const tracker = new HintLadderTracker();
    tracker.onHelp();
    tracker.onHelp();
    tracker.onHelp();
    expect(tracker.level).toBe(3);

    tracker.onProgress(true);
    expect(tracker.usedModelSentence).toBe(true);
    expect(tracker.maxLevelUsed).toBe(3);

    tracker.resetTurn();
    expect(tracker.level).toBe(0);
    expect(tracker.maxLevelUsed).toBe(3);
    expect(tracker.usedModelSentence).toBe(true);
  });
});
