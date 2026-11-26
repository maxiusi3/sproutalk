import { describe, expect, it } from 'vitest';
import { findUnknownLexiconIds } from './corpus-runner';
import type { SceneGrammar } from './types';
import { understand } from './understand';

const LOST_AND_FOUND_SCENE: SceneGrammar = {
  sceneId: 'lost_and_found_01',
  gameType: 'lost_and_found',
  expectedIntents: ['describe', 'refine', 'exclude'],
  vocabulary: [
    'animal:cat', 'animal:dog', 'animal:frog', 'animal:duck', 'animal:bear',
    'color:red', 'color:blue', 'color:yellow', 'color:green', 'color:black', 'color:white',
    'size:big', 'size:small', 'clothing:hat', 'clothing:glasses', 'clothing:scarf', 'clothing:crown',
  ],
  candidates: [
    { id: 'c1', entity: 'animal:cat', color: 'color:red', size: 'size:small', accessories: ['clothing:hat'] },
    { id: 'c2', entity: 'animal:cat', color: 'color:blue', size: 'size:big', accessories: ['clothing:glasses'] },
    { id: 'c3', entity: 'animal:dog', color: 'color:yellow', size: 'size:small', accessories: ['clothing:glasses'] },
  ],
  hints: {
    visualCueId: 'cue_small_red_cat_hat',
    keywords: ['small', 'red', 'cat'],
    modelSentence: 'It is a small red cat with a hat.',
  },
};

const MAGIC_SHOP_SCENE: SceneGrammar = {
  sceneId: 'magic_shop_01',
  gameType: 'magic_shop',
  expectedIntents: ['request', 'modify_request', 'cancel_request'],
  vocabulary: [
    'food:apple', 'food:banana', 'food:pear', 'food:egg', 'food:milk', 'food:water', 'food:carrot',
    'number:1', 'number:2', 'number:3', 'number:4', 'number:5', 'number:20',
  ],
  hints: {
    visualCueId: 'cue_three_apples',
    keywords: ['three', 'apples', 'please'],
    modelSentence: 'Can I have three apples, please?',
  },
};

const WHO_AM_I_SCENE: SceneGrammar = {
  sceneId: 'who_am_i_01',
  gameType: 'who_am_i',
  expectedIntents: ['ask_yes_no', 'guess'],
  vocabulary: [
    'animal:frog', 'animal:parrot', 'animal:rabbit', 'animal:fish', 'animal:bear',
    'color:green', 'color:red', 'size:small', 'size:big',
    'ability:fly', 'ability:swim', 'ability:jump',
    'feat:wings', 'feat:tail', 'feat:spots', 'nature:tree', 'nature:water_place', 'food:carrot',
  ],
  hints: {
    visualCueId: 'cue_can_fly',
    keywords: ['can', 'fly'],
    modelSentence: 'Can it fly?',
  },
};

const LEND_A_HAND_SCENE: SceneGrammar = {
  sceneId: 'lend_a_hand_01',
  gameType: 'lend_a_hand',
  expectedIntents: ['offer', 'ask_need'],
  vocabulary: [
    'feel:cold', 'feel:hungry', 'feel:dirty',
    'clothing:scarf', 'clothing:coat', 'food:soup', 'food:ice_cream', 'item:soap', 'clothing:umbrella',
  ],
  appropriateness: [{ need: 'cold', requiredTrait: 'warmth' }],
  hints: {
    visualCueId: 'cue_scarf',
    keywords: ['heres', 'scarf'],
    modelSentence: "Here's a scarf.",
  },
};

describe('understand pipeline mechanics', () => {
  it('references only valid lexicon IDs in test scenes', () => {
    expect(
      findUnknownLexiconIds([LOST_AND_FOUND_SCENE, MAGIC_SHOP_SCENE, WHO_AM_I_SCENE, LEND_A_HAND_SCENE]),
    ).toEqual([]);
  });

  it('handles silence across empty, whitespace, or punctuation-only alternatives', () => {
    expect(understand([], LOST_AND_FOUND_SCENE).result).toBe('silence');
    expect(understand([{ transcript: '  ?! ', confidence: 0.9 }], LOST_AND_FOUND_SCENE).result).toBe('silence');
  });

  it('strips fillers (while keeping verb "like") and collapses stutters', () => {
    const res = understand(
      [{ transcript: 'um well a a like red red cat uh please', confidence: 0.9 }],
      LOST_AND_FOUND_SCENE,
    );
    expect(res.result).toBe('understood');
    expect(res.intent).toBe('describe');
    expect(res.slots).toMatchObject({ color: 'color:red', entity: 'animal:cat' });

    const likeQuestion = understand([{ transcript: 'Does it like carrots?', confidence: 0.9 }], WHO_AM_I_SCENE);
    expect(likeQuestion.result).toBe('understood');
    expect(likeQuestion.intent).toBe('ask_yes_no');
    expect(likeQuestion.slots).toMatchObject({ questionForm: 'do_like', diet: 'food:carrot' });
  });

  it('truncates self-repairs across wait/dash markers without breaking negations', () => {
    const dashRepair = understand([{ transcript: 'a red— a blue cat', confidence: 0.9 }], LOST_AND_FOUND_SCENE);
    expect(dashRepair.result).toBe('understood');
    expect(dashRepair.slots).toMatchObject({ color: 'color:blue', entity: 'animal:cat' });
    expect(dashRepair.slots.excludedColors).toBeUndefined();

    const waitRepair = understand([{ transcript: 'a red wait a blue cat', confidence: 0.9 }], LOST_AND_FOUND_SCENE);
    expect(waitRepair.slots).toMatchObject({ color: 'color:blue', entity: 'animal:cat' });

    const negationContrast = understand([{ transcript: 'Not red, yellow cat', confidence: 0.9 }], LOST_AND_FOUND_SCENE);
    expect(negationContrast.result).toBe('understood');
    expect(negationContrast.slots).toMatchObject({
      excludedColors: ['color:red'],
      color: 'color:yellow',
      entity: 'animal:cat',
    });
  });

  it('combines compound numbers (21, 100) and supports Chinese word order', () => {
    const res21 = understand([{ transcript: '21 apples please', confidence: 1 }], MAGIC_SHOP_SCENE);
    expect(res21.result).toBe('understood');
    expect(res21.slots).toMatchObject({ items: [{ item: 'food:apple', quantity: 21 }] });

    const res100 = understand([{ transcript: 'one hundred eggs', confidence: 1 }], MAGIC_SHOP_SCENE);
    expect(res100.result).toBe('understood');
    expect(res100.slots).toMatchObject({ items: [{ item: 'food:egg', quantity: 100 }] });

    const chineseOrder = understand([{ transcript: 'I want apple three', confidence: 1 }], MAGIC_SHOP_SCENE);
    expect(chineseOrder.result).toBe('understood');
    expect(chineseOrder.slots).toMatchObject({ items: [{ item: 'food:apple', quantity: 3 }] });
  });

  it('disambiguates ASR aliases and homographs by scene vocabulary and syntax', () => {
    // "tree" 在小卖部消歧为 3，在猜动物里保留为树
    const shopTree = understand([{ transcript: 'tree apple please', confidence: 0.8 }], MAGIC_SHOP_SCENE);
    expect(shopTree.result).toBe('understood');
    expect(shopTree.slots).toMatchObject({ items: [{ item: 'food:apple', quantity: 3 }] });

    const whoTree = understand([{ transcript: 'Does it live in a tree?', confidence: 0.9 }], WHO_AM_I_SCENE);
    expect(whoTree.result).toBe('understood');
    expect(whoTree.slots).toMatchObject({ questionForm: 'do_live', habitat: 'nature:tree' });

    // "cold" vs "coat" 根据句法上下文消歧
    const offerCoat = understand([{ transcript: 'Here is a cold', confidence: 0.7 }], LEND_A_HAND_SCENE);
    expect(offerCoat.result).toBe('understood');
    expect(offerCoat.slots).toMatchObject({ item: 'clothing:coat' });

    // "soup" vs "soap" 根据需求消歧：冷场景中背包里有肥皂时保留真实词 item:soap（触发误会）；脏场景里没有汤时才把误听 soup 消歧为 soap
    const keepSoap = understand([{ transcript: 'Here is some soap', confidence: 0.9 }], LEND_A_HAND_SCENE);
    expect(keepSoap.slots).toMatchObject({ item: 'item:soap' });

    const dirtyScene: SceneGrammar = {
      ...LEND_A_HAND_SCENE,
      vocabulary: ['item:soap', 'feel:dirty'],
      appropriateness: [{ need: 'dirty', requiredTrait: 'cleaning' }],
    };
    const dirtyOffer = understand([{ transcript: 'Have some soup', confidence: 0.7 }], dirtyScene);
    expect(dirtyOffer.slots).toMatchObject({ item: 'item:soap' });
  });

  it('picks the best N-best alternative over a higher-confidence noisy one', () => {
    const res = understand(
      [
        { transcript: 'I want tree ables', confidence: 0.9 },
        { transcript: 'I want three apples', confidence: 0.6 },
      ],
      MAGIC_SHOP_SCENE,
    );
    expect(res.result).toBe('understood');
    expect(res.heard).toBe('I want three apples');
    expect(res.slots).toMatchObject({ items: [{ item: 'food:apple', quantity: 3 }] });
  });

  it('computes novelCombination against scene.hints.modelSentence', () => {
    const copied = understand(
      [{ transcript: 'It is a small red cat with a hat.', confidence: 1 }],
      LOST_AND_FOUND_SCENE,
    );
    expect(copied.result).toBe('understood');
    expect(copied.novelCombination).toBe(false);

    const novel = understand(
      [{ transcript: 'a big blue dog with glasses', confidence: 1 }],
      LOST_AND_FOUND_SCENE,
    );
    expect(novel.result).toBe('understood');
    expect(novel.novelCombination).toBe(true);

    // 单个概念不算“自创组合”
    const refineScene: SceneGrammar = {
      ...LOST_AND_FOUND_SCENE,
      expectedIntents: ['refine'],
      hints: { visualCueId: 'cue_color', keywords: ['red'], modelSentence: 'It is red.' },
    };
    const singleWord = understand([{ transcript: 'blue', confidence: 1 }], refineScene);
    expect(singleWord.result).toBe('understood');
    expect(singleWord.novelCombination).toBe(false);
  });

  it('detects Chinese and pinyin input as non_english without penalizing', () => {
    const cn = understand([{ transcript: '我想要三个苹果', confidence: 1 }], MAGIC_SHOP_SCENE);
    expect(cn.result).toBe('unknown');
    expect(cn.unknownReason).toBe('non_english');

    const py = understand([{ transcript: 'wo bu zhidao', confidence: 1 }], LOST_AND_FOUND_SCENE);
    expect(py.result).toBe('unknown');
    expect(py.unknownReason).toBe('non_english');
  });
});
