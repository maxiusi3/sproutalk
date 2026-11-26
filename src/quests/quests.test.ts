import { describe, expect, it } from 'vitest';
import {
  QUEST_APPLE_POTION,
  QUEST_BRIDGE_DRAGON,
  QUEST_FEAST_POTION,
  QUEST_LOST_PET,
  QUEST_MYSTERY_BOX,
  QUEST_SHIVERING_BAKER,
} from '../content/quests';
import { containsChinese } from '../language/normalize';
import { createQuestSession } from './index';
import type { QuestTurnResult } from './types';

function assertEnglishOnly(res: QuestTurnResult): void {
  expect(containsChinese(res.residentLine)).toBe(false);
  if (res.partnerLine) expect(containsChinese(res.partnerLine)).toBe(false);
}

describe('LostAndFoundQuest', () => {
  it('completes with 3 stars via multi-turn clarification without penalties', () => {
    const q = createQuestSession(QUEST_LOST_PET);
    const t1 = q.submitText('A cat.');
    assertEnglishOnly(t1);
    expect(t1.status).toBe('active');
    expect(t1.mood).toBe('curious');

    const t2 = q.submitText('red');
    assertEnglishOnly(t2);
    expect(t2.status).toBe('completed');
    expect(t2.mood).toBe('celebrate');
    expect(t2.sproutsEarned).toBe(3);
    expect(t2.completion?.stars).toBe(3);
  });

  it('triggers funny misunderstanding when describing the wrong pet and still earns 1 sprout', () => {
    const q = createQuestSession(QUEST_LOST_PET);
    const wrong = q.submitText('a big blue cat with glasses');
    assertEnglishOnly(wrong);
    expect(wrong.status).toBe('active');
    expect(wrong.misunderstanding).toBe(true);
    expect(wrong.mood).toBe('funny_misunderstanding');
    expect(wrong.sproutsEarned).toBe(1);

    const win = q.submitText('a small red cat with a hat');
    expect(win.status).toBe('completed');
    expect(win.totalSprouts).toBe(4);
    expect(win.completion?.misunderstandings).toBe(1);
    expect(win.completion?.stars).toBe(3);
  });

  it('narrows candidates across exclusion and follow-up turns', () => {
    const q = createQuestSession(QUEST_LOST_PET);
    const ex = q.submitText('Not the big one.');
    assertEnglishOnly(ex);
    expect(ex.status).toBe('active');
    expect(ex.viewState.gameType).toBe('lost_and_found');
    if (ex.viewState.gameType === 'lost_and_found') {
      expect(ex.viewState.remainingIds).toEqual(['pet_small_red_cat', 'pet_small_yellow_dog']);
    }

    const win = q.submitText('a cat');
    expect(win.status).toBe('completed');
  });
});

describe('MagicShopQuest', () => {
  it('completes multi-item recipe across turns and reacts humorously to wrong quantities or items', () => {
    const q = createQuestSession(QUEST_FEAST_POTION);

    const wrongQty = q.submitText('Five apples, please.');
    assertEnglishOnly(wrongQty);
    expect(wrongQty.misunderstanding).toBe(true);
    expect(wrongQty.mood).toBe('funny_misunderstanding');
    expect(wrongQty.sproutsEarned).toBe(1);
    if (wrongQty.viewState.gameType === 'magic_shop') {
      expect(wrongQty.viewState.lastCauldronEffect).toBe('too_many_splash');
    }

    const wrongItem = q.submitText('Two bananas, please.');
    assertEnglishOnly(wrongItem);
    expect(wrongItem.misunderstanding).toBe(true);
    if (wrongItem.viewState.gameType === 'magic_shop') {
      expect(wrongItem.viewState.lastCauldronEffect).toBe('wrong_ingredient_poof');
    }

    // 分两步凑齐配方：先 2 个苹果，再 1 条鱼
    const part1 = q.submitText('Two apples, please.');
    assertEnglishOnly(part1);
    expect(part1.status).toBe('active');
    expect(part1.mood).toBe('happy');

    const win = q.submitText('One fish, please.');
    assertEnglishOnly(win);
    expect(win.status).toBe('completed');
    expect(win.mood).toBe('celebrate');
    expect(win.completion?.stars).toBe(2); // 2 次误会 → 2 星
  });

  it('gives 1 star when player relies on level 3 model sentence', () => {
    const q = createQuestSession(QUEST_APPLE_POTION);
    expect(q.submitText('').dialogue.hint.level).toBe(1);
    expect(q.submitText('').dialogue.hint.level).toBe(2);
    expect(q.submitText('').dialogue.hint.level).toBe(3);

    const win = q.submitText('Can I have three apples, please?');
    expect(win.status).toBe('completed');
    expect(win.completion?.stars).toBe(1);
  });
});

describe('WhoAmIQuest', () => {
  it('answers yes/no questions accurately, eliminates impossible creatures, and verifies guess', () => {
    const q = createQuestSession(QUEST_MYSTERY_BOX);

    const q1 = q.submitText('Can it fly?');
    assertEnglishOnly(q1);
    expect(q1.residentLine).toBe("No, it can't. It cannot fly.");
    if (q1.viewState.gameType === 'who_am_i') {
      expect(q1.viewState.remainingIds).not.toContain('creature_parrot');
    }

    const q2 = q.submitText('Is it green?');
    assertEnglishOnly(q2);
    expect(q2.residentLine).toBe('Yes, it is! It is green.');
    if (q2.viewState.gameType === 'who_am_i') {
      expect(q2.viewState.remainingIds).toEqual(['creature_frog']);
    }

    const wrongGuess = q.submitText('Is it a rabbit?');
    assertEnglishOnly(wrongGuess);
    expect(wrongGuess.misunderstanding).toBe(true);
    expect(wrongGuess.status).toBe('active');

    const win = q.submitText('Is it a frog?');
    assertEnglishOnly(win);
    expect(win.status).toBe('completed');
    expect(win.mood).toBe('celebrate');
  });
});

describe('LendAHandQuest', () => {
  it('handles ask_need, funny misunderstanding on ice cream, and completes with scarf', () => {
    const q = createQuestSession(QUEST_SHIVERING_BAKER);

    const ask = q.submitText('Are you cold?');
    assertEnglishOnly(ask);
    expect(ask.status).toBe('active');
    expect(ask.residentLine).toContain('Yes!');

    const funny = q.submitText("Here's ice cream.");
    assertEnglishOnly(funny);
    expect(funny.status).toBe('active');
    expect(funny.misunderstanding).toBe(true);
    expect(funny.mood).toBe('funny_misunderstanding');
    expect(funny.residentLine).toContain('Achoo');
    expect(funny.sproutsEarned).toBe(1);

    const win = q.submitText("Here's a scarf.");
    assertEnglishOnly(win);
    expect(win.status).toBe('completed');
    expect(win.mood).toBe('celebrate');
    expect(win.sproutsEarned).toBe(3);
  });
});

describe('GrandQuest (Bridge Dragon)', () => {
  it('links ask_dragon → shop_apples → deliver_apples and awards grand bonus sprouts', () => {
    const q = createQuestSession(QUEST_BRIDGE_DRAGON);

    // 阶段 0：问错冷暖会喷火星误会；问饿了进入买苹果阶段
    const wrongAsk = q.submitText('Are you cold?');
    assertEnglishOnly(wrongAsk);
    expect(wrongAsk.misunderstanding).toBe(true);

    const s0 = q.submitText("What's wrong?");
    assertEnglishOnly(s0);
    expect(s0.status).toBe('active');
    if (s0.viewState.gameType === 'grand_quest') {
      expect(s0.viewState.stage).toBe(1);
      expect(s0.viewState.dragonMood).toBe('hungry');
    }

    // 阶段 1：小卖部买错数量会误会，买 3 个红苹果过关
    const wrongShop = q.submitText('Two apples, please.');
    expect(wrongShop.misunderstanding).toBe(true);

    const s1 = q.submitText('Can I have three red apples, please?');
    assertEnglishOnly(s1);
    if (s1.viewState.gameType === 'grand_quest') {
      expect(s1.viewState.stage).toBe(2);
    }

    // 阶段 2：递交错误物品误会，递交苹果通关
    const wrongDeliver = q.submitText('Here is ice cream!');
    expect(wrongDeliver.misunderstanding).toBe(true);

    const win = q.submitText('Here are three red apples!');
    assertEnglishOnly(win);
    expect(win.status).toBe('completed');
    expect(win.mood).toBe('celebrate');
    expect(win.sproutsEarned).toBe(4); // 1 + 3 (grand quest bonus)
    expect(win.completion?.totalSprouts).toBe(9);
  });
});
