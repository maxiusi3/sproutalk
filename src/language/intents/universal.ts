// 通用意图识别（问候、告别、感谢、肯定、否定、请重复、求助、自我纠正）。

import { DESCRIBE_ENTITY_CATEGORIES, REPAIR_START_TRIGGERS } from '../constants';
import { hasBusinessConcept, type ClauseAnalysis } from '../tagging';
import type { Understanding } from '../types';
import type { IntentContext } from './types';

export function tryUniversalIntent(
  clauses: readonly ClauseAnalysis[],
  ctx: IntentContext,
): Understanding | undefined {
  const { scene } = ctx;
  const allTokens = clauses.flatMap((c) => c.tokens);
  const allSpans = clauses.flatMap((c) => c.spans);
  const unknownTokens = clauses.flatMap((c) => c.unknownTokens);
  const joined = allTokens.join(' ');
  const anyBusiness = hasBusinessConcept(allSpans);

  // 1. 求助 help
  if (allSpans.some((s) => s.concept.id === 'polite:help') && !anyBusiness) {
    return { result: 'understood', heard: '', intent: 'help', slots: {}, unknownTokens };
  }

  // 2. 自我纠正 self_correct（非小卖部，携带了新属性或实体；且不是 "not X" 排除句）
  if (scene.gameType !== 'magic_shop' && clauses.length > 0) {
    const firstClauseText = clauses[0].tokens.join(' ');
    const startsWithRepair =
      [...REPAIR_START_TRIGGERS].some((p) => joined.startsWith(p) || firstClauseText.startsWith(p)) ||
      (clauses.length >= 2 && (firstClauseText === 'no' || firstClauseText === 'sorry' || firstClauseText === 'wait') &&
        allSpans.some((s) => s.concept.id === 'polite:i_mean' || s.concept.id === 'polite:wait' || s.concept.id === 'polite:sorry'));

    const explicitlySelfCorrect =
      allSpans.some((s) => s.concept.id === 'polite:i_mean') ||
      (startsWithRepair && anyBusiness && !joined.startsWith('not '));

    if (explicitlySelfCorrect && anyBusiness) {
      const slots: Record<string, unknown> = {};
      for (const s of allSpans) {
        if (s.concept.category === 'color') slots.color = s.concept.id;
        else if (s.concept.category === 'size') slots.size = s.concept.id;
        else if (s.concept.category === 'number' && !s.isPronounOne) slots.quantity = s.numericValue ?? s.concept.numericValue;
        else if (DESCRIBE_ENTITY_CATEGORIES.has(s.concept.category)) slots.entity = s.concept.id;
      }
      return { result: 'understood', heard: '', intent: 'self_correct', slots, unknownTokens };
    }
  }

  // 3. 请居民重复 repeat
  const isRepeatPhrase =
    allSpans.some((s) => s.concept.id === 'polite:again') ||
    (!anyBusiness &&
      (joined === 'pardon' ||
        joined === 'sorry' ||
        joined === 'what' ||
        joined === 'excuse me' ||
        joined === 'i didnt hear'));
  if (isRepeatPhrase && !anyBusiness) {
    return { result: 'understood', heard: '', intent: 'repeat', slots: {}, unknownTokens };
  }

  // 4. 问候 / 告别 / 感谢（仅当没有实质业务词槽时命中）
  if (!anyBusiness) {
    if (allSpans.some((s) => s.concept.id === 'polite:goodbye')) {
      return { result: 'understood', heard: '', intent: 'bye', slots: {}, unknownTokens };
    }
    if (allSpans.some((s) => s.concept.id === 'polite:thank_you')) {
      return { result: 'understood', heard: '', intent: 'thank', slots: {}, unknownTokens };
    }
    if (allSpans.some((s) => s.concept.id === 'polite:hello')) {
      return { result: 'understood', heard: '', intent: 'greet', slots: {}, unknownTokens };
    }
  }

  // 5. affirm / deny（仅当没有实质业务词槽且当前场景允许或没有冲突）
  if (!anyBusiness && unknownTokens.length === 0) {
    const hasYes = allSpans.some((s) => s.concept.id === 'polite:yes');
    const hasNo = allSpans.some((s) => s.concept.id === 'polite:no');
    if (hasYes && !hasNo) {
      if (scene.gameType === 'lost_and_found' && scene.expectedIntents[0] === 'describe' && !scene.expectedIntents.includes('affirm')) {
        return { result: 'partial', heard: '', intent: 'describe', slots: {}, missingSlots: ['entity'], unknownTokens };
      }
      return { result: 'understood', heard: '', intent: 'affirm', slots: {}, unknownTokens };
    }
    if (hasNo && !hasYes) {
      return { result: 'understood', heard: '', intent: 'deny', slots: {}, unknownTokens };
    }
  }

  return undefined;
}
