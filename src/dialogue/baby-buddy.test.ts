import { describe, expect, it } from 'vitest';
import { containsChinese } from '../language/normalize';
import type { HintLadder } from '../language/types';
import {
  extractBuddyMimicPhrase,
  generateBuddyHintLine,
  generateBuddyMimic,
  makePlayfulBabySlip,
} from './baby-buddy';

const SAMPLE_HINTS: HintLadder = {
  visualCueId: 'cue_three_apples',
  keywords: ['three', 'apples', 'please'],
  modelSentence: 'Can I have three apples, please?',
};

describe('baby buddy persona', () => {
  it('extracts natural mimic phrases for describe, request, offer, guess, and ask_yes_no', () => {
    expect(extractBuddyMimicPhrase('describe', { entity: 'animal:cat', color: 'color:red' })).toBe('a red cat');
    expect(
      extractBuddyMimicPhrase('request', { items: [{ item: 'food:apple', quantity: 3 }] }),
    ).toBe('three apples');
    expect(extractBuddyMimicPhrase('offer', { item: 'clothing:scarf' })).toBe('a scarf');
    expect(extractBuddyMimicPhrase('guess', { species: 'animal:frog' })).toBe('a frog');
    expect(
      extractBuddyMimicPhrase('ask_yes_no', { questionForm: 'can', abilities: ['ability:fly'] }),
    ).toBe('can it fly');
    expect(extractBuddyMimicPhrase('ask_need', {})).toBe("what's wrong");
    expect(extractBuddyMimicPhrase('ask_need', { condition: 'feel:hungry' })).toBe('are you hungry');
  });

  it('mimics warmly on regular turns and makes a cute self-corrected slip every 3rd turn', () => {
    const turn1 = generateBuddyMimic('request', { items: [{ item: 'food:apple', quantity: 3 }] }, 1);
    const turn2 = generateBuddyMimic('describe', { entity: 'animal:cat', color: 'color:red' }, 2);
    const turn3 = generateBuddyMimic('request', { items: [{ item: 'food:apple', quantity: 3 }] }, 3);

    expect(turn1).toContain('three apples');
    expect(turn2).toContain('a red cat');
    expect(turn3).toContain('Tee-hee!');
    expect(turn3).toContain('bapples');
    expect(turn3).toContain('three apples');

    for (const line of [turn1, turn2, turn3]) {
      expect(line).toBeTruthy();
      expect(containsChinese(line!)).toBe(false);
    }
  });

  it('produces playful baby slips even for words not in the slip map', () => {
    expect(makePlayfulBabySlip('a purple penguin')).toBe('a purple b-penguin');
  });

  it('generates English-only baby-voice hint lines across triggers and levels', () => {
    const triggers = ['silence', 'non_english', 'unknown', 'help'] as const;
    const levels = [1, 2, 3] as const;

    for (const trigger of triggers) {
      for (const level of levels) {
        const line = generateBuddyHintLine(trigger, level, SAMPLE_HINTS);
        expect(line.length).toBeGreaterThan(0);
        expect(containsChinese(line)).toBe(false);
        if (level === 3) {
          expect(line).toContain(SAMPLE_HINTS.modelSentence);
        }
      }
    }
  });
});
