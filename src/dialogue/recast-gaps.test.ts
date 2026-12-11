import { describe, expect, it } from 'vitest';
import { CORPUS_SCENES } from '../language/corpus-scenes';
import { DEFAULT_LEXICON } from '../language/lexicon';
import { RuleBasedUnderstander } from '../language/understand';
import { DialogueMachine } from './dialogue-machine';
import { extractRecastGaps } from './recast-gaps';

const understander = new RuleBasedUnderstander(DEFAULT_LEXICON);

function analyze(sceneId: keyof typeof CORPUS_SCENES, text: string) {
  const scene = CORPUS_SCENES[sceneId];
  const understanding = understander.understand([{ transcript: text, confidence: 1 }], scene);
  const gaps = extractRecastGaps(understanding);
  return { understanding, gaps, kinds: gaps.map((g) => g.kind).sort() };
}

describe('extractRecastGaps', () => {
  it('detects missing plural in magic_shop requests and skips correct or uncountable phrases', () => {
    const missing = analyze('magic_shop_01', 'three apple');
    expect(missing.understanding.result).toBe('understood');
    expect(missing.kinds).toEqual(['plural']);
    expect(missing.gaps[0].target).toBe('three apples');

    expect(analyze('magic_shop_01', 'three apples').kinds).toEqual([]);
    expect(analyze('magic_shop_01', 'Three apples, please.').kinds).toEqual([]);
    expect(analyze('magic_shop_01', 'an apple').kinds).toEqual([]);
    expect(analyze('magic_shop_01', 'milk').kinds).toEqual([]);
  });

  it('detects article, word-order, and with-phrase gaps without false positives on valid sentences', () => {
    const bare = analyze('lost_and_found_01', 'red cat');
    expect(bare.kinds).toEqual(['article']);
    expect(bare.gaps[0].target).toBe('a red cat');

    const flipped = analyze('lost_and_found_01', 'cat red');
    expect(flipped.kinds).toEqual(['article', 'word-order']);

    expect(analyze('lost_and_found_01', "It's a cat. It's red.").kinds).toEqual([]);
    expect(analyze('lost_and_found_01', 'the cat is red').kinds).toEqual([]);
    expect(analyze('lost_and_found_01', 'a small red cat with a hat').kinds).toEqual([]);
    expect(analyze('lost_and_found_01', "It's a red cat").kinds).toEqual([]);

    const missingWith = analyze('lost_and_found_01', 'a red cat hat');
    expect(missingWith.understanding.result).toBe('understood');
    expect(missingWith.kinds).toEqual(['with-phrase']);
  });

  it('skips intents whose recast does not model noun phrase structure', () => {
    expect(analyze('who_am_i_01', 'Can it fly?').kinds).toEqual([]);
    expect(analyze('lend_a_hand_01', 'scarf').kinds).toEqual([]);
  });
});

describe('DialogueMachine recast gap and clarify metrics', () => {
  it('records recast gaps on single-turn resolved request', () => {
    const machine = new DialogueMachine(CORPUS_SCENES.magic_shop_01);
    const outcome = machine.processText('three apple');
    expect(outcome.kind).toBe('resolved');
    expect(outcome.gaps).toHaveLength(1);
    expect(outcome.gaps[0].kind).toBe('plural');
    expect(outcome.metrics.recastGapCount).toBe(1);
    expect(outcome.metrics.recastGapTurns).toBe(1);
  });

  it('records clarifyCount without gaps when input is partial', () => {
    const machine = new DialogueMachine(CORPUS_SCENES.lost_and_found_01);
    const outcome = machine.processText('red');
    expect(outcome.kind).toBe('clarify');
    expect(outcome.gaps).toEqual([]);
    expect(outcome.metrics.clarifyCount).toBe(1);
    expect(outcome.metrics.recastGapCount).toBe(0);
  });
});
