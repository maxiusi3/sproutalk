// 失物招领（描述类：describe / refine / exclude）意图评估器。

import { ACCESSORY_CATEGORIES, NEGATION_TRIGGERS } from '../constants';
import type { ClauseAnalysis } from '../tagging';
import type { CandidateResult, IntentContext } from './types';

export function evaluateDescribe(clauses: readonly ClauseAnalysis[], ctx: IntentContext): CandidateResult {
  const { scene, vocabSet } = ctx;
  const allTokens = clauses.flatMap((c) => c.tokens);
  const unknownTokens = clauses.flatMap((c) => c.unknownTokens);
  const joined = allTokens.join(' ');

  // 拦截纯喜好闲聊（如 "I like cats"）
  if ((joined.startsWith('i like ') || joined.startsWith('we like ')) && !clauses.some((c) => c.spans.some((s) => s.concept.category === 'color' || s.concept.category === 'size'))) {
    return {
      rankScore: 0.1,
      understanding: { result: 'unknown', heard: '', slots: {}, unknownReason: 'out_of_scope', unknownTokens },
    };
  }

  const positiveColors: string[] = [];
  const excludedColors: string[] = [];
  const positiveSizes: string[] = [];
  const excludedSizes: string[] = [];
  const positiveAccessories: string[] = [];
  const excludedAccessories: string[] = [];
  const positiveFeatures: string[] = [];
  const excludedFeatures: string[] = [];
  const entities: string[] = [];
  let comparativeSize: string | undefined;
  let shape: string | undefined;
  let quantity: number | undefined;

  for (const clause of clauses) {
    let negated = false;
    let inAccessoryPhrase = false;

    for (let idx = 0; idx < clause.tokens.length; idx++) {
      const tok = clause.tokens[idx];
      if (tok === 'but') {
        negated = false;
        inAccessoryPhrase = false;
      }
      if (NEGATION_TRIGGERS.has(tok) && idx === 0) {
        negated = true;
      }
    }

    let prevTokenEnd = 0;
    for (const span of clause.spans) {
      const gapTokens = clause.tokens.slice(prevTokenEnd, span.start);
      for (const gt of gapTokens) {
        if (gt === 'but') {
          negated = false;
          inAccessoryPhrase = false;
        } else if (NEGATION_TRIGGERS.has(gt)) {
          negated = true;
        } else if (gt === 'with' || gt === 'wearing' || gt === 'wear' || gt === 'wears' || gt === 'has' || gt === 'got') {
          inAccessoryPhrase = true;
        }
      }
      prevTokenEnd = span.end;

      const concept = span.concept;
      if (concept.id === 'prep:without' || concept.id === 'polite:no') {
        negated = true;
        if (concept.id === 'prep:without') inAccessoryPhrase = true;
        continue;
      }
      if (concept.id === 'prep:with') {
        inAccessoryPhrase = true;
        continue;
      }
      if (span.isPronounOne) continue;

      if (span.comparativeSize) {
        comparativeSize = span.comparativeSize;
      }

      if (concept.category === 'color') {
        if (negated) excludedColors.push(concept.id);
        else positiveColors.push(concept.id);
      } else if (concept.category === 'size') {
        if (negated) excludedSizes.push(concept.id);
        else positiveSizes.push(concept.id);
      } else if (concept.category === 'shape') {
        shape = concept.id;
      } else if (concept.category === 'number') {
        if (span.numericValue !== undefined && span.numericValue > 1) {
          quantity = span.numericValue;
        }
      } else if (concept.category === 'animal') {
        if (!negated && !inAccessoryPhrase) {
          entities.push(concept.id);
        }
      } else if (concept.category === 'feature' || concept.category === 'body') {
        if (negated) excludedFeatures.push(concept.id);
        else positiveFeatures.push(concept.id);
      } else if (ACCESSORY_CATEGORIES.has(concept.category)) {
        if (negated) {
          excludedAccessories.push(concept.id);
        } else if (inAccessoryPhrase || entities.length > 0 || concept.category === 'clothing') {
          positiveAccessories.push(concept.id);
        } else {
          entities.push(concept.id);
        }
      }
    }
  }

  // 若说话只是一串无连接词的颜色（如 "red blue green"）且无实体 -> 没听懂
  const hasAndOr = allTokens.includes('and') || allTokens.includes('or');
  if (positiveColors.length >= 3 && !hasAndOr && entities.length === 0) {
    return {
      rankScore: 0.2,
      understanding: { result: 'unknown', heard: '', slots: {}, unknownReason: 'out_of_scope', unknownTokens },
    };
  }

  // 若实体和属性完全不在当前场景白名单内（如 "hello banana airplane"），判为 out_of_scope
  if (vocabSet.size > 0) {
    const anyInVocab = clauses.some((c) => c.spans.some((s) => vocabSet.has(s.concept.id)));
    if (!anyInVocab && entities.length > 0 && positiveColors.length === 0 && positiveSizes.length === 0) {
      return {
        rankScore: 0.1,
        understanding: { result: 'unknown', heard: '', slots: {}, unknownReason: 'out_of_scope', unknownTokens },
      };
    }
  }

  const slots: Record<string, unknown> = {};
  if (entities.length > 0) slots.entity = entities[0];
  if (positiveColors.length === 1) slots.color = positiveColors[0];
  else if (positiveColors.length > 1) {
    slots.color = positiveColors[0];
    slots.colors = positiveColors;
  }
  if (positiveSizes.length > 0) slots.size = positiveSizes[0];
  if (comparativeSize) slots.comparativeSize = comparativeSize;
  if (shape) slots.shape = shape;
  if (positiveAccessories.length > 0) slots.accessories = positiveAccessories;
  if (positiveFeatures.length > 0) slots.features = positiveFeatures;
  if (quantity !== undefined) slots.quantity = quantity;
  if (excludedColors.length > 0) slots.excludedColors = excludedColors;
  if (excludedSizes.length > 0) slots.excludedSizes = excludedSizes;
  if (excludedAccessories.length > 0) slots.excludedAccessories = excludedAccessories;
  if (excludedFeatures.length > 0) slots.excludedFeatures = excludedFeatures;

  const hasPositiveAttr =
    positiveColors.length > 0 ||
    positiveSizes.length > 0 ||
    comparativeSize !== undefined ||
    shape !== undefined ||
    positiveAccessories.length > 0 ||
    positiveFeatures.length > 0 ||
    quantity !== undefined;

  const hasAnyExclusion =
    excludedColors.length > 0 ||
    excludedSizes.length > 0 ||
    excludedAccessories.length > 0 ||
    excludedFeatures.length > 0;

  if (entities.length === 0 && !hasPositiveAttr && !hasAnyExclusion) {
    return {
      rankScore: 0,
      understanding: { result: 'unknown', heard: '', slots: {}, unknownReason: 'out_of_scope', unknownTokens },
    };
  }

  if (hasAnyExclusion && entities.length === 0 && !hasPositiveAttr) {
    return {
      rankScore: 3.0,
      understanding: { result: 'understood', heard: '', intent: 'exclude', slots, unknownTokens },
    };
  }

  if (scene.expectedIntents[0] === 'refine') {
    return {
      rankScore: 3.4,
      understanding: { result: 'understood', heard: '', intent: 'refine', slots, unknownTokens },
    };
  }

  if (entities.length === 0) {
    return {
      rankScore: 2.0,
      understanding: {
        result: 'partial',
        heard: '',
        intent: 'describe',
        slots,
        missingSlots: ['entity'],
        unknownTokens,
      },
    };
  }

  const sameEntityCandidates = (scene.candidates ?? []).filter((c) => c.entity === entities[0]);
  if (!hasPositiveAttr && !hasAnyExclusion && sameEntityCandidates.length > 1) {
    return {
      rankScore: 2.2,
      understanding: {
        result: 'partial',
        heard: '',
        intent: 'describe',
        slots,
        missingSlots: ['attribute'],
        unknownTokens,
      },
    };
  }

  const slotCount = Object.keys(slots).length;
  return {
    rankScore: 3.5 + slotCount * 0.2 - unknownTokens.length * 0.15,
    understanding: { result: 'understood', heard: '', intent: 'describe', slots, unknownTokens },
  };
}
