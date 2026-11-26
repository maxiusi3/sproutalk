import { describe, expect, it } from 'vitest';
import grandQuestRaw from '../../corpus/grand_quest.jsonl?raw';
import lendAHandRaw from '../../corpus/lend_a_hand.jsonl?raw';
import lostAndFoundRaw from '../../corpus/lost_and_found.jsonl?raw';
import magicShopRaw from '../../corpus/magic_shop.jsonl?raw';
import universalRaw from '../../corpus/universal.jsonl?raw';
import whoAmIRaw from '../../corpus/who_am_i.jsonl?raw';
import { findUnknownLexiconIds, parseCorpusJsonl, runCorpusSuite } from './corpus-runner';
import type { SceneGrammar } from './types';

const SCENES: Record<string, SceneGrammar> = {
  lost_and_found_01: {
    sceneId: 'lost_and_found_01',
    gameType: 'lost_and_found',
    expectedIntents: ['describe', 'refine', 'exclude'],
    vocabulary: [
      'animal:cat', 'animal:dog', 'animal:fox', 'animal:rabbit', 'animal:duck',
      'animal:cow', 'animal:frog', 'animal:pig', 'animal:bear',
      'color:red', 'color:blue', 'color:orange', 'color:white', 'color:yellow',
      'color:black', 'color:pink', 'color:green', 'color:brown',
      'size:small', 'size:big', 'shape:fluffy', 'shape:cute',
      'clothing:hat', 'clothing:glasses', 'clothing:scarf', 'clothing:crown',
      'feat:big_ears', 'feat:spots',
    ],
    candidates: [
      { id: 'c1', entity: 'animal:cat', color: 'color:red', size: 'size:small', accessories: ['clothing:hat'] },
      { id: 'c2', entity: 'animal:cat', color: 'color:blue', size: 'size:big', accessories: ['clothing:glasses'] },
      { id: 'c3', entity: 'animal:dog', color: 'color:yellow', size: 'size:small', accessories: ['clothing:hat'] },
    ],
    hints: {
      visualCueId: 'cue_red_cat',
      keywords: ['small', 'red', 'cat'],
      modelSentence: 'It is a small red cat with a hat.',
    },
  },
  lost_and_found_refine: {
    sceneId: 'lost_and_found_refine',
    gameType: 'lost_and_found',
    expectedIntents: ['refine', 'describe', 'exclude'],
    vocabulary: ['color:red', 'color:blue', 'size:small', 'size:big', 'clothing:hat', 'clothing:glasses'],
    hints: {
      visualCueId: 'cue_refine',
      keywords: ['small', 'red'],
      modelSentence: 'It is small and red.',
    },
  },
  magic_shop_01: {
    sceneId: 'magic_shop_01',
    gameType: 'magic_shop',
    expectedIntents: ['request', 'modify_request', 'cancel_request'],
    vocabulary: [
      'food:apple', 'food:banana', 'food:pear', 'food:carrot', 'food:egg', 'food:milk',
      'food:water', 'food:strawberry', 'food:mushroom', 'food:cake', 'food:bread',
      'food:pumpkin', 'animal:fish',
      'number:1', 'number:2', 'number:3', 'number:4', 'number:5', 'number:20',
    ],
    hints: {
      visualCueId: 'cue_three_apples',
      keywords: ['three', 'apples', 'please'],
      modelSentence: 'Can I have three apples, please?',
    },
  },
  magic_shop_refine: {
    sceneId: 'magic_shop_refine',
    gameType: 'magic_shop',
    expectedIntents: ['refine', 'request'],
    vocabulary: ['number:1', 'number:2', 'number:3', 'number:4', 'number:5'],
    hints: {
      visualCueId: 'cue_how_many',
      keywords: ['three', 'please'],
      modelSentence: 'Three, please.',
    },
  },
  who_am_i_01: {
    sceneId: 'who_am_i_01',
    gameType: 'who_am_i',
    expectedIntents: ['ask_yes_no', 'guess'],
    vocabulary: [
      'animal:frog', 'animal:rabbit', 'animal:monkey', 'animal:cat',
      'color:green', 'color:black', 'color:white', 'color:yellow', 'size:big',
      'ability:fly', 'ability:swim', 'ability:climb', 'ability:sing',
      'feat:wings', 'feat:big_ears', 'feat:four_legs', 'feat:spots', 'feat:tail',
      'food:carrot', 'food:banana', 'animal:fish', 'nature:water_place', 'nature:tree',
      'clothing:hat',
    ],
    hints: {
      visualCueId: 'cue_can_fly',
      keywords: ['can', 'fly'],
      modelSentence: 'Can it fly?',
    },
  },
  lend_a_hand_01: {
    sceneId: 'lend_a_hand_01',
    gameType: 'lend_a_hand',
    expectedIntents: ['offer', 'ask_need'],
    vocabulary: [
      'feel:cold', 'feel:thirsty', 'feel:hungry',
      'clothing:scarf', 'clothing:coat', 'clothing:sweater', 'clothing:umbrella',
      'item:blanket', 'item:key', 'item:flashlight', 'item:soap',
      'food:cookie', 'food:water', 'food:tea', 'food:juice', 'food:banana', 'food:ice_cream', 'food:soup',
    ],
    appropriateness: [{ need: 'cold', requiredTrait: 'warmth' }],
    hints: {
      visualCueId: 'cue_scarf',
      keywords: ['heres', 'scarf'],
      modelSentence: "Here's a scarf.",
    },
  },
  lend_a_hand_dirty: {
    sceneId: 'lend_a_hand_dirty',
    gameType: 'lend_a_hand',
    expectedIntents: ['offer', 'ask_need'],
    vocabulary: ['feel:dirty', 'item:soap', 'item:towel', 'food:water'],
    appropriateness: [{ need: 'dirty', requiredTrait: 'cleaning' }],
    hints: {
      visualCueId: 'cue_soap',
      keywords: ['soap'],
      modelSentence: 'Here is some soap.',
    },
  },
  lend_a_hand_selected: {
    sceneId: 'lend_a_hand_selected',
    gameType: 'lend_a_hand',
    expectedIntents: ['offer', 'ask_need'],
    vocabulary: ['feel:cold', 'clothing:scarf'],
    selectedItem: 'clothing:scarf',
    hints: {
      visualCueId: 'cue_scarf',
      keywords: ['scarf'],
      modelSentence: "Here's a scarf.",
    },
  },
  grand_quest_ask: {
    sceneId: 'grand_quest_ask',
    gameType: 'grand_quest',
    expectedIntents: ['ask_need', 'ask_yes_no'],
    vocabulary: ['feel:hungry', 'feel:cold', 'feel:angry', 'food:apple', 'food:cake', 'color:red', 'number:3'],
    hints: {
      visualCueId: 'cue_dragon_grumpy',
      keywords: ['whats', 'wrong', 'hungry'],
      modelSentence: "What's wrong? Are you hungry?",
    },
  },
  grand_quest_shop: {
    sceneId: 'grand_quest_shop',
    gameType: 'magic_shop',
    expectedIntents: ['request', 'modify_request', 'cancel_request'],
    vocabulary: ['food:apple', 'color:red', 'number:3'],
    hints: {
      visualCueId: 'cue_shop_three_apples',
      keywords: ['three', 'red', 'apples'],
      modelSentence: 'Can I have three red apples, please?',
    },
  },
  grand_quest_deliver: {
    sceneId: 'grand_quest_deliver',
    gameType: 'grand_quest',
    expectedIntents: ['offer', 'describe'],
    vocabulary: ['food:apple', 'color:red', 'number:3', 'food:ice_cream'],
    hints: {
      visualCueId: 'cue_give_dragon_apples',
      keywords: ['here', 'three', 'apples'],
      modelSentence: 'Here are three red apples!',
    },
  },
};

const UNIVERSAL_AND_REPAIR_INTENTS = new Set([
  'greet', 'bye', 'thank', 'affirm', 'deny', 'repeat', 'help', 'self_correct',
]);

const SUITES = [
  { name: 'lost_and_found', raw: lostAndFoundRaw, minEntries: 40, checkQuota: true },
  { name: 'magic_shop', raw: magicShopRaw, minEntries: 40, checkQuota: true },
  { name: 'who_am_i', raw: whoAmIRaw, minEntries: 40, checkQuota: true },
  { name: 'lend_a_hand', raw: lendAHandRaw, minEntries: 40, checkQuota: true },
  { name: 'grand_quest', raw: grandQuestRaw, minEntries: 15, checkQuota: false },
  { name: 'universal', raw: universalRaw, minEntries: 16, checkQuota: false },
] as const;

describe('corpus regression suite', () => {
  it('all scene vocabularies and corpus slot IDs exist in DEFAULT_LEXICON', () => {
    const allEntries = SUITES.flatMap((suite) => parseCorpusJsonl(suite.raw));
    expect(findUnknownLexiconIds(SCENES, allEntries)).toEqual([]);
  });

  for (const suite of SUITES) {
    it(`passes 100% of ${suite.name}.jsonl (>= ${suite.minEntries} entries)`, () => {
      const entries = parseCorpusJsonl(suite.raw);
      expect(entries.length).toBeGreaterThanOrEqual(suite.minEntries);

      if (suite.checkQuota) {
        const pos = entries.filter(
          (e) => e.expect.result === 'understood' && !UNIVERSAL_AND_REPAIR_INTENTS.has(e.expect.intent ?? ''),
        ).length;
        const neg = entries.filter((e) => e.expect.result === 'partial' || e.expect.result === 'unknown').length;
        const uni = entries.filter(
          (e) => UNIVERSAL_AND_REPAIR_INTENTS.has(e.expect.intent ?? '') || e.expect.result === 'silence',
        ).length;
        expect(pos).toBeGreaterThanOrEqual(25);
        expect(neg).toBeGreaterThanOrEqual(10);
        expect(uni).toBeGreaterThanOrEqual(5);
      }

      const report = runCorpusSuite(entries, SCENES);
      if (report.failures.length > 0) {
        const formatted = report.failures
          .map(
            (f) =>
              `#${f.index} (${f.entry.scene}) heard=${JSON.stringify(f.entry.heard)}\n  ` +
              f.reasons.join('\n  '),
          )
          .join('\n');
        expect.fail(`${suite.name} failed ${report.failures.length}/${report.total}:\n${formatted}`);
      }
      expect(report.passed).toBe(report.total);
    });
  }
});
