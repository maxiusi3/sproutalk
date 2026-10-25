import { describe, expect, it } from 'vitest';
import { displayWords, judge } from './judge';

const TWINKLE = 'Twinkle, twinkle, little star';

describe('judge', () => {
  it('counts a full match as a hit, ignoring case and punctuation', () => {
    const j = judge(TWINKLE, 'twinkle twinkle little star');
    expect(j.verdict).toBe('hit');
    expect(j.coverage).toBe(1);
    expect(j.matched).toEqual([true, true, true, true]);
  });

  it('accepts digits and ordinals for number words', () => {
    expect(judge('Five little pumpkins sitting on a gate', '5 little pumpkins sitting on a gate').verdict).toBe('hit');
    expect(judge('The first one said', 'the 1st one said').verdict).toBe('hit');
  });

  it('gives a partial when only some words come through', () => {
    const j = judge('How I wonder what you are', 'wonder what you');
    expect(j.verdict).toBe('partial');
    expect(j.coverage).toBe(0.5);
    expect(j.matched).toEqual([false, false, true, true, true, false]);
  });

  it('calls unrelated speech a miss', () => {
    expect(judge(TWINKLE, 'banana apple').verdict).toBe('miss');
  });

  it('treats nothing heard as silence', () => {
    for (const heard of [null, undefined, '', '   ', '?!', [], ['', ' ']]) {
      const j = judge(TWINKLE, heard);
      expect(j.verdict).toBe('silence');
      expect(j.heard).toBe('');
    }
  });

  it('credits each heard word to at most one target word', () => {
    const j = judge(TWINKLE, 'twinkle');
    expect(j.coverage).toBe(0.25);
    expect(j.verdict).toBe('miss');
  });

  it('only credits words in order', () => {
    expect(judge('little star', 'star little').coverage).toBe(0.5);
  });

  it('tolerates one letter off on longer words but not short ones', () => {
    expect(judge('pumpkins', 'pumpkin').verdict).toBe('hit');
    expect(judge('sitting on a gate', 'sitting in a gate').matched).toEqual([true, false, true, true]);
    expect(judge('pumpkins', 'pumpkin', { fuzzy: false }).verdict).toBe('miss');
  });

  it('uses aliases for known misrecognitions', () => {
    expect(judge(TWINKLE, 'twinkle twinkle little stuck', { fuzzy: false }).verdict).toBe('partial');
    expect(judge(TWINKLE, 'twinkle twinkle little stuck', { fuzzy: false, aliases: { star: ['stuck'] } }).verdict).toBe(
      'hit',
    );
  });

  it('picks the best of several alternatives', () => {
    const j = judge(TWINKLE, ['banana', 'twinkle twinkle little star', 'twinkle']);
    expect(j.verdict).toBe('hit');
    expect(j.heard).toBe('twinkle twinkle little star');
  });

  it('respects custom thresholds', () => {
    expect(judge('How I wonder what you are', 'wonder what you', { partial: 0.6 }).verdict).toBe('miss');
    expect(judge('How I wonder what you are', 'wonder what you', { hit: 0.5 }).verdict).toBe('hit');
  });

  it('rejects a target with no words', () => {
    expect(() => judge(' , ', 'hello')).toThrow();
  });
});

describe('displayWords', () => {
  it('keeps display casing and inner apostrophes, aligned with judge.matched', () => {
    const line = 'The first one said, "Oh my, it\'s getting late"';
    const words = displayWords(line);
    expect(words).toEqual(['The', 'first', 'one', 'said', 'Oh', 'my', "it's", 'getting', 'late']);
    expect(judge(line, 'the first one said oh my its getting late').matched).toHaveLength(words.length);
  });
});
