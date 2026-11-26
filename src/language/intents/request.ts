// 魔法小卖部（请求类：request / modify_request / cancel_request）意图评估器。

import { ITEM_CATEGORIES } from '../constants';
import type { ClauseAnalysis, TaggedSpan } from '../tagging';
import type { CandidateResult, IntentContext } from './types';

export function evaluateRequest(clauses: readonly ClauseAnalysis[], ctx: IntentContext): CandidateResult {
  const { scene, vocabSet } = ctx;
  const allTokens = clauses.flatMap((c) => c.tokens);
  const allSpans = clauses.flatMap((c) => c.spans);
  const unknownTokens = clauses.flatMap((c) => c.unknownTokens);
  const joined = allTokens.join(' ');

  // 1. 取消请求
  if (allSpans.some((s) => s.concept.id === 'polite:cancel') && !allSpans.some((s) => ITEM_CATEGORIES.has(s.concept.category))) {
    return {
      rankScore: 4.0,
      understanding: { result: 'understood', heard: '', intent: 'cancel_request', slots: {}, unknownTokens },
    };
  }

  // 2. 修改请求
  const hasMore = allSpans.some((s) => s.concept.id === 'quant:more');
  const hasLess = allSpans.some((s) => s.concept.id === 'quant:less');
  const hasAnother = allSpans.some((s) => s.concept.id === 'quant:another');
  const numberSpans = allSpans.filter((s) => s.concept.category === 'number' && !s.isPronounOne);
  const itemSpans = allSpans.filter((s) => ITEM_CATEGORIES.has(s.concept.category));

  if (hasMore || hasAnother || hasLess) {
    const qty = numberSpans[0]?.numericValue ?? 1;
    const delta = hasLess ? -qty : qty;
    const slots: Record<string, unknown> = { delta };
    if (itemSpans[0]) slots.item = itemSpans[0].concept.id;
    return {
      rankScore: 3.8,
      understanding: { result: 'understood', heard: '', intent: 'modify_request', slots, unknownTokens },
    };
  }

  const isExplicitModify =
    /^(no|sorry|wait|make it|change to|just|only)\b/.test(joined) &&
    (numberSpans.length > 0 || allSpans.some((s) => s.concept.id === 'quant:only')) &&
    itemSpans.length <= 1;

  if (isExplicitModify && numberSpans.length > 0) {
    const qty = numberSpans[0].numericValue ?? 1;
    const slots: Record<string, unknown> = { quantity: qty };
    if (itemSpans[0]) slots.item = itemSpans[0].concept.id;
    return {
      rankScore: 3.8,
      understanding: { result: 'understood', heard: '', intent: 'modify_request', slots, unknownTokens },
    };
  }

  // 3. 常规多项请求解析：按 clause 和 "and" 切分
  const chunks: TaggedSpan[][] = [];
  const chunkTokensList: string[][] = [];
  for (const clause of clauses) {
    let startTok = 0;
    const andPositions: number[] = [];
    for (let i = 0; i < clause.tokens.length; i++) {
      if (clause.tokens[i] === 'and') andPositions.push(i);
    }
    const boundaries = [...andPositions, clause.tokens.length];
    for (const endTok of boundaries) {
      const subToks = clause.tokens.slice(startTok, endTok);
      const subSpans = clause.spans.filter((s) => s.start >= startTok && s.end <= endTok);
      if (subToks.length > 0) {
        chunks.push(subSpans);
        chunkTokensList.push(subToks);
      }
      startTok = endTok + 1;
    }
  }

  const items: Record<string, unknown>[] = [];
  let missingQuantityItem: string | undefined;
  let orphanQuantity: number | undefined;
  let orphanColor: string | undefined;
  let hasZeroQuantity = false;

  for (let c = 0; c < chunks.length; c++) {
    const cSpans = chunks[c];
    const cToks = chunkTokensList[c];

    const chunkNumbers = cSpans.filter((s) => s.concept.category === 'number' && !s.isPronounOne);
    const chunkQuantifiers = cSpans.filter((s) => s.concept.category === 'quantifier');
    const chunkItems = cSpans.filter(
      (s) =>
        ITEM_CATEGORIES.has(s.concept.category) ||
        (s.concept.category === 'animal' && vocabSet.has(s.concept.id)),
    );
    const chunkColors = cSpans.filter((s) => s.concept.category === 'color');
    const chunkSizes = cSpans.filter((s) => s.concept.category === 'size');
    const hasIndefiniteArticle = cToks.includes('a') || cToks.includes('an');

    if (chunkNumbers.some((n) => n.numericValue === 0)) {
      hasZeroQuantity = true;
    }

    if (chunkItems.length === 0) {
      if (chunkNumbers.length > 0) {
        orphanQuantity = chunkNumbers[0].numericValue;
      }
      if (chunkColors.length > 0) {
        orphanColor = chunkColors[0].concept.id;
      }
      continue;
    }

    for (let itemIdx = 0; itemIdx < chunkItems.length; itemIdx++) {
      const itemConcept = chunkItems[itemIdx].concept;
      const numSpan = chunkNumbers[itemIdx] ?? (chunkItems.length === 1 ? chunkNumbers[0] : undefined);
      const quantSpan = chunkQuantifiers[0];

      if (numSpan?.numericValue === 0) {
        hasZeroQuantity = true;
        continue;
      }

      const entry: Record<string, unknown> = { item: itemConcept.id };
      if (chunkColors[0]) entry.color = chunkColors[0].concept.id;
      if (chunkSizes[0]) entry.size = chunkSizes[0].concept.id;

      if (numSpan && numSpan.numericValue !== undefined) {
        entry.quantity = numSpan.numericValue;
        items.push(entry);
      } else if (quantSpan) {
        entry.quantifier = quantSpan.concept.id;
        items.push(entry);
      } else if (hasIndefiniteArticle && chunkItems.length === 1) {
        entry.quantity = 1;
        items.push(entry);
      } else if (itemConcept.uncountable) {
        entry.quantifier = 'quant:some';
        items.push(entry);
      } else {
        missingQuantityItem = itemConcept.id;
        entry.itemMissingQuantity = true;
        items.push(entry);
      }
    }
  }

  if (hasZeroQuantity) {
    return {
      rankScore: 0.3,
      understanding: { result: 'unknown', heard: '', slots: { quantity: 0 }, unknownReason: 'out_of_scope', unknownTokens },
    };
  }

  const hasSomeQuant = allSpans.some((s) => s.concept.category === 'quantifier');
  if (items.length === 0 && (orphanQuantity !== undefined || hasSomeQuant)) {
    const slots: Record<string, unknown> = {};
    if (orphanQuantity !== undefined) slots.quantity = orphanQuantity;
    if (hasSomeQuant) slots.quantifier = allSpans.find((s) => s.concept.category === 'quantifier')!.concept.id;
    if (orphanColor) slots.color = orphanColor;

    if (scene.expectedIntents[0] === 'refine') {
      return {
        rankScore: 3.5,
        understanding: { result: 'understood', heard: '', intent: 'refine', slots, unknownTokens },
      };
    }
    return {
      rankScore: 2.1,
      understanding: {
        result: 'partial',
        heard: '',
        intent: 'request',
        slots,
        missingSlots: ['item'],
        unknownTokens,
      },
    };
  }

  if (items.length === 0 && allSpans.some((s) => s.concept.category === 'feeling')) {
    return {
      rankScore: 1.8,
      understanding: {
        result: 'partial',
        heard: '',
        intent: 'request',
        slots: { condition: allSpans.find((s) => s.concept.category === 'feeling')!.concept.id },
        missingSlots: ['item'],
        unknownTokens,
      },
    };
  }

  if (items.length === 0) {
    return {
      rankScore: 0,
      understanding: { result: 'unknown', heard: '', slots: {}, unknownReason: 'out_of_scope', unknownTokens },
    };
  }

  if (missingQuantityItem) {
    const cleanItems = items.map(({ itemMissingQuantity: _, ...rest }) => rest);
    return {
      rankScore: 2.3,
      understanding: {
        result: 'partial',
        heard: '',
        intent: 'request',
        slots: { items: cleanItems },
        missingSlots: ['quantity'],
        unknownTokens,
      },
    };
  }

  return {
    rankScore: 3.6 + items.length * 0.3 - unknownTokens.length * 0.15,
    understanding: {
      result: 'understood',
      heard: '',
      intent: 'request',
      slots: { items },
      unknownTokens,
    },
  };
}
