// 帮帮忙（回应类：offer / ask_need）意图评估器。

import { ITEM_CATEGORIES } from '../constants';
import type { ClauseAnalysis } from '../tagging';
import type { CandidateResult, IntentContext } from './types';

export function evaluateOffer(clauses: readonly ClauseAnalysis[], ctx: IntentContext): CandidateResult {
  const { scene } = ctx;
  const allTokens = clauses.flatMap((c) => c.tokens);
  const allSpans = clauses.flatMap((c) => c.spans);
  const unknownTokens = clauses.flatMap((c) => c.unknownTokens);
  const joined = allTokens.join(' ');

  const itemSpans = allSpans.filter((s) => ITEM_CATEGORIES.has(s.concept.category));
  const feelingSpans = allSpans.filter((s) => s.concept.category === 'feeling');
  const numberSpans = allSpans.filter((s) => s.concept.category === 'number' && !s.isPronounOne);
  const colorSpans = allSpans.filter((s) => s.concept.category === 'color');
  const sizeSpans = allSpans.filter((s) => s.concept.category === 'size');

  const hasGiveCue = allSpans.some((s) =>
    s.concept.id === 'polite:here_you_are' ||
    s.concept.id === 'polite:do_you_want' ||
    s.concept.id === 'polite:take_this',
  ) || /\b(give|for you|put on|drink|eat|have a|have some)\b/.test(joined);

  const hasWantSelfCue =
    (allSpans.some((s) => s.concept.id === 'polite:i_want') || /\bi want\b/.test(joined)) && !hasGiveCue;
  const hasLikePrefCue = /^(i like|i love|we like)\b/.test(joined) && !hasGiveCue;

  // 1. 明显第一人称索要或喜好陈述（如 "I want a scarf", "I like bananas"）：需确认是否是要递给居民
  if ((hasWantSelfCue || hasLikePrefCue) && itemSpans.length > 0) {
    return {
      rankScore: 2.2,
      understanding: {
        result: 'partial',
        heard: '',
        intent: 'offer',
        slots: { item: itemSpans[0].concept.id },
        missingSlots: ['confirm_offer'],
        unknownTokens,
      },
    };
  }

  // 1b. 明确问候或询问需求（"What is wrong?", "What's wrong?"）优先于弱别名物品误匹配
  const hasExplicitWhatsWrong = allSpans.some((s) => s.concept.id === 'polite:whats_wrong');
  if (hasExplicitWhatsWrong && !hasGiveCue) {
    const slots: Record<string, unknown> = {};
    if (feelingSpans[0]) slots.condition = feelingSpans[0].concept.id;
    return {
      rankScore: 3.9,
      understanding: { result: 'understood', heard: '', intent: 'ask_need', slots, unknownTokens },
    };
  }

  // 2. 提供了物品
  if (itemSpans.length > 0) {
    const slots: Record<string, unknown> = { item: itemSpans[0].concept.id };
    if (numberSpans[0]?.numericValue !== undefined) slots.quantity = numberSpans[0].numericValue;
    if (colorSpans[0]) slots.color = colorSpans[0].concept.id;
    if (sizeSpans[0]) slots.size = sizeSpans[0].concept.id;
    if (feelingSpans[0]) slots.condition = feelingSpans[0].concept.id;

    return {
      rankScore: 3.7 + (hasGiveCue ? 0.3 : 0) - unknownTokens.length * 0.1,
      understanding: { result: 'understood', heard: '', intent: 'offer', slots, unknownTokens },
    };
  }

  // 3. 第一人称重复状态（"I am cold"）→ 半懂，追问要给什么
  if (feelingSpans.length > 0 && /\b(i am|im)\b/.test(joined)) {
    return {
      rankScore: 2.1,
      understanding: {
        result: 'partial',
        heard: '',
        intent: 'offer',
        slots: { condition: feelingSpans[0].concept.id },
        missingSlots: ['item'],
        unknownTokens,
      },
    };
  }

  // 4. 关心询问需求（"What's wrong?", "Are you okay?", "Are you cold?"）
  const isAskNeed =
    allSpans.some((s) => s.concept.id === 'polite:whats_wrong') ||
    (/\b(are you|you)\b/.test(joined) && feelingSpans.length > 0);
  if (isAskNeed) {
    const slots: Record<string, unknown> = {};
    if (feelingSpans[0]) slots.condition = feelingSpans[0].concept.id;
    return {
      rankScore: 3.4,
      understanding: { result: 'understood', heard: '', intent: 'ask_need', slots, unknownTokens },
    };
  }

  // 5. 指示词递物（"Take this!", "Here you are."）结合 scene.selectedItem 兜底
  if (hasGiveCue) {
    if (scene.selectedItem) {
      return {
        rankScore: 3.3,
        understanding: {
          result: 'understood',
          heard: '',
          intent: 'offer',
          slots: { item: scene.selectedItem, viaSelection: true },
          unknownTokens,
        },
      };
    }
    return {
      rankScore: 2.2,
      understanding: {
        result: 'partial',
        heard: '',
        intent: 'offer',
        slots: {},
        missingSlots: ['item'],
        unknownTokens,
      },
    };
  }

  // 6. 裸数字（"Three"）
  if (numberSpans.length > 0) {
    return {
      rankScore: 1.9,
      understanding: {
        result: 'partial',
        heard: '',
        intent: 'offer',
        slots: { quantity: numberSpans[0].numericValue },
        missingSlots: ['item'],
        unknownTokens,
      },
    };
  }

  return {
    rankScore: 0,
    understanding: { result: 'unknown', heard: '', slots: {}, unknownReason: 'out_of_scope', unknownTokens },
  };
}
