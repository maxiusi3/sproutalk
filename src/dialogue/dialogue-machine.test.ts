import { describe, expect, it } from 'vitest';
import { containsChinese } from '../language/normalize';
import type { SceneGrammar } from '../language/types';
import { DialogueMachine } from './dialogue-machine';
import type { DialogueTurnOutcome } from './types';

const LOST_AND_FOUND_SCENE: SceneGrammar = {
  sceneId: 'lost_and_found_01',
  gameType: 'lost_and_found',
  expectedIntents: ['describe', 'refine', 'exclude'],
  vocabulary: [
    'animal:cat', 'animal:dog',
    'color:red', 'color:blue', 'color:yellow',
    'size:small', 'size:big',
    'clothing:hat', 'clothing:glasses',
  ],
  candidates: [
    { id: 'c1', entity: 'animal:cat', color: 'color:red', size: 'size:small', accessories: ['clothing:hat'] },
    { id: 'c2', entity: 'animal:cat', color: 'color:blue', size: 'size:big', accessories: ['clothing:glasses'] },
    { id: 'c3', entity: 'animal:dog', color: 'color:yellow', size: 'size:small', accessories: ['clothing:glasses'] },
  ],
  hints: {
    visualCueId: 'cue_red_cat',
    keywords: ['small', 'red', 'cat'],
    modelSentence: 'It is a small red cat with a hat.',
  },
};

const MAGIC_SHOP_SCENE: SceneGrammar = {
  sceneId: 'magic_shop_01',
  gameType: 'magic_shop',
  expectedIntents: ['request', 'modify_request', 'cancel_request'],
  vocabulary: ['food:apple', 'food:banana', 'number:1', 'number:2', 'number:3', 'number:4', 'number:5'],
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
  vocabulary: ['animal:frog', 'color:green', 'ability:fly', 'ability:jump'],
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
  vocabulary: ['feel:cold', 'clothing:scarf', 'clothing:coat'],
  appropriateness: [{ need: 'cold', requiredTrait: 'warmth' }],
  hints: {
    visualCueId: 'cue_scarf',
    keywords: ['heres', 'scarf'],
    modelSentence: "Here's a scarf.",
  },
};

function assertNoChineseInLines(outcome: DialogueTurnOutcome): void {
  expect(containsChinese(outcome.residentLine)).toBe(false);
  if (outcome.partnerLine) {
    expect(containsChinese(outcome.partnerLine)).toBe(false);
  }
  if (outcome.recast) {
    expect(containsChinese(outcome.recast)).toBe(false);
  }
}

describe('DialogueMachine', () => {
  it('merges multi-turn clarification slots in lost_and_found and supports self_correct', () => {
    const dm = new DialogueMachine(LOST_AND_FOUND_SCENE);

    // 1. "A cat." → 半懂追问颜色
    const t1 = dm.processText('A cat.');
    assertNoChineseInLines(t1);
    expect(t1.kind).toBe('clarify');
    expect(t1.residentLine).toBe('I see a few cats here! Is it red or blue?');

    // 2. "red" → 合并成完整 describe + 复述
    const t2 = dm.processText('red');
    assertNoChineseInLines(t2);
    expect(t2.kind).toBe('resolved');
    expect(t2.intent).toBe('describe');
    expect(t2.mergedSlots).toMatchObject({ entity: 'animal:cat', color: 'color:red' });
    expect(t2.recast).toBe('Oh, a red cat! Let me check!');

    // 3. 跨轮自我纠正 "No, I mean blue" 覆盖颜色
    const t3 = dm.processText('No, I mean blue.');
    assertNoChineseInLines(t3);
    expect(t3.kind).toBe('resolved');
    expect(t3.intent).toBe('describe');
    expect(t3.mergedSlots).toMatchObject({ entity: 'animal:cat', color: 'color:blue' });
    expect(t3.recast).toBe('Oh, a blue cat! Let me check!');

    // 4. 先说颜色后补实体："It is red." → "a cat"
    const dm2 = new DialogueMachine(LOST_AND_FOUND_SCENE);
    const s1 = dm2.processText('It is red.');
    assertNoChineseInLines(s1);
    expect(s1.kind).toBe('clarify');
    expect(s1.residentLine).toBe("It's red, got it! What animal is it?");

    const s2 = dm2.processText('a cat');
    assertNoChineseInLines(s2);
    expect(s2.kind).toBe('resolved');
    expect(s2.mergedSlots).toMatchObject({ color: 'color:red', entity: 'animal:cat' });
  });

  it('merges partial requests in magic_shop and handles cross-turn modify_request with floor 1', () => {
    const dm = new DialogueMachine(MAGIC_SHOP_SCENE);

    // 1. "Apples, please." → 追问数量
    const t1 = dm.processText('Apples, please.');
    assertNoChineseInLines(t1);
    expect(t1.kind).toBe('clarify');
    expect(t1.residentLine).toBe('Sure, apples! How many do you want?');

    // 2. "three" → 补全数量
    const t2 = dm.processText('three');
    assertNoChineseInLines(t2);
    expect(t2.kind).toBe('resolved');
    expect(t2.intent).toBe('request');
    expect(t2.mergedSlots).toMatchObject({ items: [{ item: 'food:apple', quantity: 3 }] });
    expect(t2.recast).toBe('Sure! Here are three apples for you!');

    // 3. "One more, please." → 跨轮递增到 4
    const t3 = dm.processText('One more, please.');
    assertNoChineseInLines(t3);
    expect(t3.kind).toBe('resolved');
    expect(t3.mergedSlots).toMatchObject({ items: [{ item: 'food:apple', quantity: 4 }] });

    // 4. 先报数量再补物品："Three, please." → "apples"
    const dm2 = new DialogueMachine(MAGIC_SHOP_SCENE);
    const p1 = dm2.processText('Three, please.');
    assertNoChineseInLines(p1);
    expect(p1.kind).toBe('clarify');
    expect(p1.residentLine).toBe('Three of what? Look at the shelf!');

    const p2 = dm2.processText('apples');
    assertNoChineseInLines(p2);
    expect(p2.kind).toBe('resolved');
    expect(p2.mergedSlots).toMatchObject({ items: [{ item: 'food:apple', quantity: 3 }] });

    // 5. "One less" 不低于 1
    const dm3 = new DialogueMachine(MAGIC_SHOP_SCENE);
    dm3.processText('One apple, please.');
    const less = dm3.processText('One less.');
    expect(less.mergedSlots).toMatchObject({ items: [{ item: 'food:apple', quantity: 1 }] });
  });

  it('handles lend_a_hand confirm_offer affirm and deny cleanly', () => {
    const dmYes = new DialogueMachine(LEND_A_HAND_SCENE);
    const ask = dmYes.processText('I want a scarf.');
    assertNoChineseInLines(ask);
    expect(ask.kind).toBe('clarify');
    expect(ask.residentLine).toBe('Wait, do you want to give me a scarf?');

    const confirm = dmYes.processText('Yes');
    assertNoChineseInLines(confirm);
    expect(confirm.kind).toBe('resolved');
    expect(confirm.intent).toBe('offer');
    expect(confirm.mergedSlots).toMatchObject({ item: 'clothing:scarf' });

    const dmNo = new DialogueMachine(LEND_A_HAND_SCENE);
    dmNo.processText('I want a scarf.');
    const deny = dmNo.processText('No');
    assertNoChineseInLines(deny);
    expect(deny.kind).toBe('universal');
    expect(dmNo.pendingClarification).toBeUndefined();
  });

  it('blocks wh-questions in who_am_i and guides non_english immediately', () => {
    const dm = new DialogueMachine(WHO_AM_I_SCENE);

    const wh = dm.processText('What is it?');
    assertNoChineseInLines(wh);
    expect(wh.kind).toBe('retry');
    expect(wh.residentLine).toContain('yes-or-no');

    const cn = dm.processText('我不知道');
    assertNoChineseInLines(cn);
    expect(cn.kind).toBe('retry');
    expect(cn.hint.level).toBe(1);
    expect(cn.partnerLine).toBe('Ooh, English please! Look at the picture with me!');
  });

  it('handles universal intents (greet, thank, repeat, help) and tracks learning metrics accurately', () => {
    const dm = new DialogueMachine(LOST_AND_FOUND_SCENE, {
      initialResidentLine: 'Oh no! My pet is lost!',
    });

    const greet = dm.processText('Hello!');
    assertNoChineseInLines(greet);
    expect(greet.kind).toBe('universal');
    expect(greet.intent).toBe('greet');

    const thank = dm.processText('Thank you!');
    assertNoChineseInLines(thank);
    expect(thank.kind).toBe('universal');

    // repeat 应复读上一句居民台词
    const rep = dm.processText('Pardon?');
    assertNoChineseInLines(rep);
    expect(rep.kind).toBe('universal');
    expect(rep.residentLine).toBe('Oh no! My pet is lost!');

    // help 逐级升至第 3 级示范句，随后说出并记录 usedModelSentence & metrics
    expect(dm.processText('Help!').hint.level).toBe(1);
    expect(dm.processText('Help me!').hint.level).toBe(2);
    const h3 = dm.processText("I don't know.");
    assertNoChineseInLines(h3);
    expect(h3.hint.level).toBe(3);
    expect(h3.hint.modelSentence).toBe('It is a small red cat with a hat.');

    const resolved = dm.processText('a small blue dog with glasses');
    assertNoChineseInLines(resolved);
    expect(resolved.kind).toBe('resolved');
    expect(resolved.isNovelCombination).toBe(true);
    expect(resolved.hint.usedModelSentence).toBe(true);

    const summary = dm.getSummary();
    expect(summary.maxHintLevel).toBe(3);
    expect(summary.usedModelSentence).toBe(true);
    expect(summary.novelCombinationCount).toBe(1);
    expect(summary.understandingRate).toBe(1);
    expect(summary.averageWordCount).toBeGreaterThan(0);
  });

  it('preserves cumulative metrics across setScene transitions', () => {
    const dm = new DialogueMachine(WHO_AM_I_SCENE);
    dm.processText('Can it fly?');
    dm.setScene(MAGIC_SHOP_SCENE);
    dm.processText('Four red apples, please.');

    const summary = dm.getSummary();
    expect(summary.understandingRate).toBe(1);
    expect(summary.averageWordCount).toBe(3.5);
  });
});
