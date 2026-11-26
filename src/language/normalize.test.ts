import { describe, expect, it } from 'vitest';
import { containsChinese, normalizeWord, numberToWords, splitClauses, tokenize, withinOneEdit } from './normalize';

describe('normalizeWord & numberToWords', () => {
  it('lowercases words and strips apostrophes consistently', () => {
    expect(normalizeWord("It's")).toBe('its');
    expect(normalizeWord("don’t")).toBe('dont');
    expect(normalizeWord("I'm")).toBe('im');
    expect(normalizeWord('Red')).toBe('red');
  });

  it('converts cardinal numbers from 0 to 100 and leaves larger numbers intact', () => {
    expect(normalizeWord('0')).toBe('zero');
    expect(normalizeWord('15')).toBe('fifteen');
    expect(normalizeWord('20')).toBe('twenty');
    expect(normalizeWord('21')).toBe('twenty one');
    expect(normalizeWord('70')).toBe('seventy');
    expect(normalizeWord('99')).toBe('ninety nine');
    expect(normalizeWord('100')).toBe('one hundred');
    expect(normalizeWord('101')).toBe('101');
    expect(numberToWords(-1)).toBeUndefined();
  });

  it('converts ordinals 1st through 10th and preserves out-of-range ordinals', () => {
    expect(normalizeWord('1st')).toBe('first');
    expect(normalizeWord('2nd')).toBe('second');
    expect(normalizeWord('3rd')).toBe('third');
    expect(normalizeWord('10th')).toBe('tenth');
    expect(normalizeWord('11th')).toBe('11th');
  });
});

describe('tokenize', () => {
  it('strips punctuation and keeps digits/hyphenated numbers aligned', () => {
    expect(tokenize('Can I have 3 apples, please?!')).toEqual(['can', 'i', 'have', 'three', 'apples', 'please']);
    expect(tokenize('21 cats')).toEqual(['twenty', 'one', 'cats']);
    expect(tokenize('twenty-one cats')).toEqual(['twenty', 'one', 'cats']);
    expect(tokenize('100 stars')).toEqual(['one', 'hundred', 'stars']);
  });

  it('handles apostrophes and returns empty array for punctuation-only input', () => {
    expect(tokenize("Oh, it's a small dog!")).toEqual(['oh', 'its', 'a', 'small', 'dog']);
    expect(tokenize('  ...?!  ')).toEqual([]);
  });
});

describe('withinOneEdit', () => {
  it('allows one insertion, deletion, or substitution when both words have length >= 4', () => {
    expect(withinOneEdit('apple', 'apples')).toBe(true);
    expect(withinOneEdit('apples', 'apple')).toBe(true);
    expect(withinOneEdit('blue', 'blud')).toBe(true);
    expect(withinOneEdit('star', 'star')).toBe(true);
  });

  it('rejects words shorter than 4 characters', () => {
    expect(withinOneEdit('cat', 'hat')).toBe(false);
    expect(withinOneEdit('cat', 'cats')).toBe(false);
    expect(withinOneEdit('big', 'pig')).toBe(false);
    expect(withinOneEdit('gate', 'ate')).toBe(false);
  });

  it('rejects words more than one edit apart', () => {
    expect(withinOneEdit('apple', 'apricot')).toBe(false);
    expect(withinOneEdit('blue', 'gluee')).toBe(false);
  });
});

describe('containsChinese', () => {
  it('detects Chinese characters in mixed or pure Chinese text', () => {
    expect(containsChinese('我不知道')).toBe(true);
    expect(containsChinese('hello 小猫')).toBe(true);
    expect(containsChinese('hello red cat!')).toBe(false);
    expect(containsChinese('')).toBe(false);
  });
});

describe('splitClauses', () => {
  it('splits on sentence and clause punctuation while keeping hyphenated words intact', () => {
    expect(splitClauses("It's a cat. It's red!")).toEqual([
      ['its', 'a', 'cat'],
      ['its', 'red'],
    ]);
    expect(splitClauses('One apple, twenty-one bananas; and a pear?')).toEqual([
      ['one', 'apple'],
      ['twenty', 'one', 'bananas'],
      ['and', 'a', 'pear'],
    ]);
    expect(splitClauses('a red— a blue cat')).toEqual([
      ['a', 'red'],
      ['a', 'blue', 'cat'],
    ]);
    expect(splitClauses('a red-- a blue cat')).toEqual([
      ['a', 'red'],
      ['a', 'blue', 'cat'],
    ]);
  });

  it('drops empty clauses from repeated or leading/trailing punctuation', () => {
    expect(splitClauses('... ?! , — ')).toEqual([]);
    expect(splitClauses(', hello , world ! ')).toEqual([['hello'], ['world']]);
  });
});
