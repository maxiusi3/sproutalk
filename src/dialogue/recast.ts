// 复述（Recast）生成器：根据理解词槽生成自然、语法正确的居民英文复述与问答句。

import { createLexiconIndex, type LexiconIndex } from '../language/lexicon';
import type { Concept, IntentId } from '../language/types';
import {
  formatDescriptiveNoun,
  formatNumberWord,
  formatQuantityNoun,
  joinWithAnd,
  pluralizeConcept,
  withIndefiniteArticle,
} from './grammar-format';

function lookupConcepts(ids: unknown, index: LexiconIndex): Concept[] {
  if (!Array.isArray(ids)) return [];
  const out: Concept[] = [];
  for (const id of ids) {
    if (typeof id === 'string') {
      const c = index.get(id);
      if (c) out.push(c);
    }
  }
  return out;
}

function lookupSingle(id: unknown, index: LexiconIndex): Concept | undefined {
  return typeof id === 'string' ? index.get(id) : undefined;
}

function formatExcludedPhrase(slots: Readonly<Record<string, unknown>>, index: LexiconIndex): string | undefined {
  const exColors = lookupConcepts(slots.excludedColors, index).map((c) => c.canonical);
  const exSizes = lookupConcepts(slots.excludedSizes, index).map((c) => `the ${c.canonical} one`);
  const exAcc = lookupConcepts(slots.excludedAccessories, index).map((c) => c.canonical);
  const exFeat = lookupConcepts(slots.excludedFeatures, index).map((c) => c.canonical);

  const negatedItems = [...exSizes, ...exColors];
  const withoutItems = [...exAcc, ...exFeat];

  if (negatedItems.length > 0 && withoutItems.length === 0) {
    return `not ${joinWithAnd(negatedItems)}`;
  }
  if (withoutItems.length > 0 && negatedItems.length === 0) {
    return `without ${joinWithAnd(withoutItems)}`;
  }
  if (negatedItems.length > 0 && withoutItems.length > 0) {
    return `not ${joinWithAnd(negatedItems)} and without ${joinWithAnd(withoutItems)}`;
  }
  return undefined;
}

export function generateDescribeRecast(
  slots: Readonly<Record<string, unknown>>,
  index: LexiconIndex = createLexiconIndex(),
): string {
  const entity = lookupSingle(slots.entity, index);
  const colors = Array.isArray(slots.colors)
    ? lookupConcepts(slots.colors, index)
    : (() => {
        const single = lookupSingle(slots.color, index);
        return single ? [single] : [];
      })();
  const size = lookupSingle(slots.size, index);
  const shape = lookupSingle(slots.shape, index);
  const accessories = lookupConcepts(slots.accessories, index);
  const quantity = typeof slots.quantity === 'number' ? slots.quantity : undefined;

  const hasPositive = Boolean(entity || colors.length > 0 || size || shape || accessories.length > 0);
  const excluded = formatExcludedPhrase(slots, index);

  if (excluded && !hasPositive) {
    const capExcluded = excluded.charAt(0).toUpperCase() + excluded.slice(1);
    return `Got it! ${capExcluded}.`;
  }

  const positivePhrase = formatDescriptiveNoun({ entity, colors, size, shape, accessories, quantity });
  if (excluded) {
    return `Got it! ${excluded.charAt(0).toUpperCase() + excluded.slice(1)}, ${positivePhrase}!`;
  }

  return `Oh, ${positivePhrase}! Let me check!`;
}

export function generateRequestRecast(
  intent: IntentId,
  slots: Readonly<Record<string, unknown>>,
  index: LexiconIndex = createLexiconIndex(),
): string {
  if (intent === 'cancel_request') {
    return "No problem! I'll put it back.";
  }

  if (intent === 'modify_request') {
    const item = lookupSingle(slots.item, index);
    if (typeof slots.delta === 'number') {
      const absDelta = Math.abs(slots.delta);
      const countWord = formatNumberWord(absDelta);
      const capCount = countWord.charAt(0).toUpperCase() + countWord.slice(1);
      if (slots.delta > 0) {
        if (item) {
          const noun = absDelta === 1 ? item.canonical : pluralizeConcept(item);
          return `Sure! ${capCount} more ${noun} for you!`;
        }
        return `Sure! ${capCount} more for you!`;
      }
      return `Okay, ${countWord} less!`;
    }
    if (typeof slots.quantity === 'number') {
      if (item) {
        const phrase = formatQuantityNoun(item, { quantity: slots.quantity });
        return `Got it! Let's make it ${phrase}!`;
      }
      return `Got it! Let's make it ${formatNumberWord(slots.quantity)}!`;
    }
  }

  const rawItems = Array.isArray(slots.items) ? (slots.items as Readonly<Record<string, unknown>>[]) : [];
  if (rawItems.length === 0) {
    return 'Sure! What would you like?';
  }

  if (rawItems.length === 1) {
    const entry = rawItems[0];
    const itemConcept = lookupSingle(entry.item, index);
    if (!itemConcept) return 'Sure! Here you go!';

    const quantity = typeof entry.quantity === 'number' ? entry.quantity : undefined;
    const quantifier = typeof entry.quantifier === 'string' ? entry.quantifier : undefined;
    const color = lookupSingle(entry.color, index);
    const size = lookupSingle(entry.size, index);

    const phrase = formatQuantityNoun(itemConcept, {
      quantity,
      quantifier,
      color,
      size,
      useIndefiniteForOne: true,
    });

    const isPluralVerb =
      (!itemConcept.uncountable &&
        ((quantity !== undefined && quantity > 1) || quantifier === 'quant:many' || quantifier === 'quant:some')) ||
      (Boolean(itemConcept.uncountable) && quantity !== undefined && quantity > 1 && phrase.includes(' of '));
    const copula = isPluralVerb ? 'are' : 'is';
    return `Sure! Here ${copula} ${phrase} for you!`;
  }

  const formattedItems = rawItems
    .map((entry) => {
      const itemConcept = lookupSingle(entry.item, index);
      if (!itemConcept) return undefined;
      return formatQuantityNoun(itemConcept, {
        quantity: typeof entry.quantity === 'number' ? entry.quantity : undefined,
        quantifier: typeof entry.quantifier === 'string' ? entry.quantifier : undefined,
        color: lookupSingle(entry.color, index),
        size: lookupSingle(entry.size, index),
        useIndefiniteForOne: true,
      });
    })
    .filter((p): p is string => Boolean(p));

  const joined = joinWithAnd(formattedItems);
  const capJoined = joined.charAt(0).toUpperCase() + joined.slice(1);
  return `Okay! ${capJoined}, coming right up!`;
}

/** 为“猜猜我是谁”的是非提问生成对应答句与复述（供 quests 层结合隐藏生物真相调用）。 */
export function generateAskYesNoAnswer(
  slots: Readonly<Record<string, unknown>>,
  answer: boolean,
  index: LexiconIndex = createLexiconIndex(),
): string {
  const form = typeof slots.questionForm === 'string' ? slots.questionForm : 'be';

  if (form === 'can') {
    const abilities = lookupConcepts(slots.abilities, index).map((c) => c.canonical);
    const verb = abilities.length > 0 ? joinWithAnd(abilities) : 'do that';
    return answer ? `Yes, it can! It can ${verb}.` : `No, it can't. It cannot ${verb}.`;
  }

  if (form === 'do_have') {
    const features = lookupConcepts(slots.features, index).map((c) => c.canonical);
    const featPhrase = features.length > 0 ? joinWithAnd(features) : 'that';
    return answer ? `Yes, it does! It has ${featPhrase}.` : `No, it doesn't. It doesn't have ${featPhrase}.`;
  }

  if (form === 'do_like') {
    const diet = lookupSingle(slots.diet, index);
    const foodWord = diet ? (diet.uncountable ? diet.canonical : pluralizeConcept(diet)) : 'that';
    return answer ? `Yes, it does! It likes ${foodWord}.` : `No, it doesn't. It doesn't like ${foodWord}.`;
  }

  if (form === 'do_live') {
    const habitat = lookupSingle(slots.habitat, index);
    const placeWord = habitat ? habitat.canonical : 'there';
    return answer ? `Yes, it does! It lives in ${placeWord}.` : `No, it doesn't. It doesn't live in ${placeWord}.`;
  }

  // 'be' 形态（颜色 / 大小 / 形状 / 比较级）
  if (typeof slots.comparativeSize === 'string') {
    const target = lookupSingle(slots.compareTarget, index);
    const compPhrase = target
      ? `${slots.comparativeSize} than ${withIndefiniteArticle(target.canonical)}`
      : slots.comparativeSize;
    return answer ? `Yes, it is! It is ${compPhrase}.` : `No, it isn't. It's not ${compPhrase}.`;
  }

  const colors = Array.isArray(slots.colors)
    ? lookupConcepts(slots.colors, index).map((c) => c.canonical)
    : (() => {
        const single = lookupSingle(slots.color, index);
        return single ? [single.canonical] : [];
      })();
  const size = lookupSingle(slots.size, index)?.canonical;
  const shape = lookupSingle(slots.shape, index)?.canonical;

  const adj = colors.length > 0 ? joinWithAnd(colors) : (size ?? shape ?? 'that');
  return answer ? `Yes, it is! It is ${adj}.` : `No, it isn't. It's not ${adj}.`;
}

export function generateGuessAnswer(
  slots: Readonly<Record<string, unknown>>,
  correct: boolean,
  index: LexiconIndex = createLexiconIndex(),
): string {
  const species = lookupSingle(slots.species, index);
  const nounPhrase = species ? withIndefiniteArticle(species.canonical) : 'that animal';
  return correct
    ? `Yes! Good guess! It's ${nounPhrase}!`
    : `No, it's not ${nounPhrase}! Keep asking!`;
}

export interface OfferRecastOutcome {
  appropriate: boolean;
  funnyReaction?: string;
  neededHint?: string;
}

export function generateOfferRecast(
  slots: Readonly<Record<string, unknown>>,
  outcome: OfferRecastOutcome = { appropriate: true },
  index: LexiconIndex = createLexiconIndex(),
): string {
  const item = lookupSingle(slots.item, index);
  const quantity = typeof slots.quantity === 'number' ? slots.quantity : undefined;
  const color = lookupSingle(slots.color, index);
  const size = lookupSingle(slots.size, index);

  const phrase = item
    ? formatQuantityNoun(item, { quantity, color, size, useIndefiniteForOne: true })
    : 'this';

  if (outcome.appropriate) {
    const isPlural = item && !item.uncountable && quantity !== undefined && quantity > 1;
    const prefix = isPlural ? `Here are ${phrase}` : `Here's ${phrase}`;
    return `Thank you! ${prefix}! Just what I need!`;
  }

  const reaction = outcome.funnyReaction ? `${outcome.funnyReaction} ` : '';
  const hint = outcome.neededHint ?? 'something else';
  return `Whoa, ${phrase}?! ${reaction}Maybe I need ${hint}!`;
}

/** 统一复述生成入口，覆盖各业务意图。 */
export function generateRecast(
  intent: IntentId | undefined,
  slots: Readonly<Record<string, unknown>>,
  index: LexiconIndex = createLexiconIndex(),
): string | undefined {
  if (!intent) return undefined;
  switch (intent) {
    case 'describe':
    case 'refine':
    case 'exclude':
      return generateDescribeRecast(slots, index);
    case 'request':
    case 'modify_request':
    case 'cancel_request':
      return generateRequestRecast(intent, slots, index);
    case 'offer':
      return generateOfferRecast(slots, { appropriate: true }, index);
    case 'ask_need':
      return "Thanks for asking! Let me tell you what I need.";
    case 'ask_yes_no':
      return 'Good question! Let me check...';
    case 'guess': {
      const species = lookupSingle(slots.species, index);
      return species ? `Hmm, ${withIndefiniteArticle(species.canonical)}? Let me see!` : 'Let me see!';
    }
    default:
      return undefined;
  }
}
