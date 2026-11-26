// 猜猜我是谁（提问类：ask_yes_no / guess）意图评估器。

import { GENERIC_QUESTION_TOKENS, WH_START_WORDS } from '../constants';
import type { ClauseAnalysis } from '../tagging';
import type { CandidateResult, IntentContext } from './types';

export function evaluateQuestion(clauses: readonly ClauseAnalysis[], _ctx: IntentContext): CandidateResult {
  const allTokens = clauses.flatMap((c) => c.tokens);
  const allSpans = clauses.flatMap((c) => c.spans);
  const unknownTokens = clauses.flatMap((c) => c.unknownTokens);
  const joined = allTokens.join(' ');

  // 1. 拦截 Wh- 疑问句与直接索要答案
  if (WH_START_WORDS.has(allTokens[0]) || joined.startsWith('tell me')) {
    return {
      rankScore: 0.5,
      understanding: {
        result: 'unknown',
        heard: '',
        slots: { whQuestion: true },
        unknownReason: 'out_of_scope',
        unknownTokens,
      },
    };
  }

  // 2. 拦截非询问类的喜好陈述（"I like frogs"）
  if ((joined.startsWith('i like ') || joined.startsWith('we like ')) && !allSpans.some((s) => s.concept.id === 'polite:i_think')) {
    return {
      rankScore: 0.2,
      understanding: {
        result: 'unknown',
        heard: '',
        slots: {},
        unknownReason: 'out_of_scope',
        unknownTokens,
      },
    };
  }

  // 3. 检测是否猜测具体物种
  const thanIndex = allTokens.indexOf('than');
  const hasLikeOrEat =
    allSpans.some((s) => s.concept.id === 'polite:does_it_like') ||
    allTokens.includes('like') ||
    allTokens.includes('eat');

  const guessAnimals = allSpans.filter((s) => {
    if (s.concept.category !== 'animal') return false;
    if (thanIndex !== -1 && s.start > thanIndex) return false;
    if (hasLikeOrEat && s.concept.id === 'animal:fish') return false;
    return true;
  });

  if (guessAnimals.length > 0 && !allTokens.includes('can') && !allTokens.includes('live')) {
    const accessories = allSpans
      .filter((s) => s.concept.category === 'clothing')
      .map((s) => s.concept.id);
    const slots: Record<string, unknown> = { species: guessAnimals[0].concept.id };
    if (accessories.length > 0) slots.accessories = accessories;
    return {
      rankScore: 3.8,
      understanding: { result: 'understood', heard: '', intent: 'guess', slots, unknownTokens },
    };
  }

  // 4. 提取是非提问维度与 questionForm
  let questionForm: 'be' | 'can' | 'do_have' | 'do_like' | 'do_live' = 'be';
  const abilities: string[] = [];
  const colors: string[] = [];
  const features: string[] = [];
  let size: string | undefined;
  let comparativeSize: string | undefined;
  let compareTarget: string | undefined;
  let shape: string | undefined;
  let diet: string | undefined;
  let habitat: string | undefined;
  let legCount: number | undefined;

  if (allSpans.some((s) => s.concept.id === 'polite:can_it') || allTokens.includes('can') || allTokens.includes('cant')) {
    questionForm = 'can';
  } else if (
    allSpans.some((s) => s.concept.id === 'polite:does_it_have') ||
    allTokens.includes('have') ||
    allTokens.includes('has') ||
    allTokens.includes('got')
  ) {
    questionForm = 'do_have';
  } else if (hasLikeOrEat) {
    questionForm = 'do_like';
  } else if (
    allSpans.some((s) => s.concept.id === 'polite:does_it_live') ||
    allTokens.includes('live') ||
    allTokens.includes('lives')
  ) {
    questionForm = 'do_live';
  }

  for (const span of allSpans) {
    if (span.isPronounOne) continue;
    const concept = span.concept;
    if (span.comparativeSize) comparativeSize = span.comparativeSize;

    if (thanIndex !== -1 && span.start > thanIndex && concept.category === 'animal') {
      compareTarget = concept.id;
      continue;
    }

    if (concept.category === 'ability') {
      abilities.push(concept.id);
      if (questionForm === 'be' && abilities.length > 0) {
        questionForm = 'can';
      }
    } else if (concept.category === 'color') {
      colors.push(concept.id);
    } else if (concept.category === 'size') {
      size = concept.id;
    } else if (concept.category === 'shape') {
      shape = concept.id;
    } else if (concept.category === 'feature' || concept.category === 'body') {
      features.push(concept.id);
    } else if (concept.category === 'number' && span.numericValue !== undefined) {
      legCount = span.numericValue;
    } else if (concept.category === 'food' || (hasLikeOrEat && concept.id === 'animal:fish')) {
      diet = concept.id;
    } else if (concept.category === 'weather_nature') {
      habitat = concept.id;
    }
  }

  if (habitat && (allTokens.includes('in') || allTokens.includes('on'))) {
    questionForm = 'do_live';
  }

  const slots: Record<string, unknown> = { questionForm };
  if (abilities.length > 0) slots.abilities = abilities;
  if (colors.length === 1) slots.color = colors[0];
  else if (colors.length > 1) {
    slots.color = colors[0];
    slots.colors = colors;
  }
  if (size) slots.size = size;
  if (comparativeSize) slots.comparativeSize = comparativeSize;
  if (compareTarget) slots.compareTarget = compareTarget;
  if (shape) slots.shape = shape;
  if (features.length > 0) slots.features = features;
  if (legCount !== undefined) slots.quantity = legCount;
  if (diet) slots.diet = diet;
  if (habitat) slots.habitat = habitat;

  const hasAskDimension =
    abilities.length > 0 ||
    colors.length > 0 ||
    size !== undefined ||
    comparativeSize !== undefined ||
    shape !== undefined ||
    features.length > 0 ||
    diet !== undefined ||
    habitat !== undefined;

  if (hasAskDimension) {
    return {
      rankScore: 3.6 + Object.keys(slots).length * 0.15 - unknownTokens.length * 0.1,
      understanding: { result: 'understood', heard: '', intent: 'ask_yes_no', slots, unknownTokens },
    };
  }

  const hasQuestionFrame =
    allSpans.some((s) =>
      s.concept.id === 'polite:is_it' ||
      s.concept.id === 'polite:can_it' ||
      s.concept.id === 'polite:does_it_have' ||
      s.concept.id === 'polite:does_it_like' ||
      s.concept.id === 'polite:does_it_live',
    ) ||
    allTokens.some((t) => GENERIC_QUESTION_TOKENS.has(t));

  if (hasQuestionFrame) {
    return {
      rankScore: 2.0,
      understanding: {
        result: 'partial',
        heard: '',
        intent: 'ask_yes_no',
        slots,
        missingSlots: ['attribute'],
        unknownTokens,
      },
    };
  }

  return {
    rankScore: 0,
    understanding: { result: 'unknown', heard: '', slots: {}, unknownReason: 'out_of_scope', unknownTokens },
  };
}
