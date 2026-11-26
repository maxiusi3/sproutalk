// 英文语法格式化工具：a/an 冠词、复数变形、不可数量词容器与名词短语拼接。

import { numberToWords } from '../language/normalize';
import type { Concept } from '../language/types';

const CONSONANT_SOUND_PREFIXES = ['unicorn', 'uniform', 'use', 'used', 'user', 'one', 'once'];
const VOWEL_SILENT_H_WORDS = new Set(['hour', 'hours', 'honest', 'honor']);

const UNCOUNTABLE_CONTAINERS: Readonly<Record<string, { singular: string; plural: string }>> = {
  water: { singular: 'cup', plural: 'cups' },
  tea: { singular: 'cup', plural: 'cups' },
  juice: { singular: 'cup', plural: 'cups' },
  lemonade: { singular: 'cup', plural: 'cups' },
  milk: { singular: 'bottle', plural: 'bottles' },
  soup: { singular: 'bowl', plural: 'bowls' },
  rice: { singular: 'bowl', plural: 'bowls' },
  bread: { singular: 'loaf', plural: 'loaves' },
  honey: { singular: 'jar', plural: 'jars' },
  jam: { singular: 'jar', plural: 'jars' },
};

/** 按英语发音判断短语前应使用 "a" 还是 "an"。 */
export function indefiniteArticle(phrase: string): 'a' | 'an' {
  const firstWord = phrase.trim().toLowerCase().split(/\s+/)[0] ?? '';
  if (!firstWord) return 'a';
  if (VOWEL_SILENT_H_WORDS.has(firstWord)) return 'an';
  if (CONSONANT_SOUND_PREFIXES.some((prefix) => firstWord.startsWith(prefix))) return 'a';
  return /^[aeiou]/.test(firstWord) ? 'an' : 'a';
}

export function withIndefiniteArticle(phrase: string): string {
  const clean = phrase.trim();
  return `${indefiniteArticle(clean)} ${clean}`;
}

export function pluralizeConcept(concept: Concept): string {
  if (concept.plural) return concept.plural;
  if (concept.uncountable) return concept.canonical;
  const w = concept.canonical;
  if (/(?:s|sh|ch|x|z)$/i.test(w)) return `${w}es`;
  if (/[^aeiou]y$/i.test(w)) return `${w.slice(0, -1)}ies`;
  return `${w}s`;
}

export function joinWithAnd(parts: readonly string[]): string {
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}`;
}

export function formatNumberWord(n: number): string {
  return numberToWords(n) ?? String(n);
}

export interface QuantityNounOptions {
  quantity?: number;
  quantifier?: string;
  color?: Concept;
  size?: Concept;
  useIndefiniteForOne?: boolean;
}

/** 将“数量/量词 + 修饰语 + 物品概念”格式化为自然正确的英文名词短语。 */
export function formatQuantityNoun(concept: Concept, opts: QuantityNounOptions = {}): string {
  const mods: string[] = [];
  if (opts.size) mods.push(opts.size.canonical);
  if (opts.color) mods.push(opts.color.canonical);

  const baseSingular = [...mods, concept.canonical].join(' ');
  const basePlural = [...mods, pluralizeConcept(concept)].join(' ');

  if (opts.quantifier === 'quant:many') {
    return `a lot of ${concept.uncountable ? baseSingular : basePlural}`;
  }
  if (opts.quantifier === 'quant:some') {
    return `some ${concept.uncountable ? baseSingular : basePlural}`;
  }

  const qty = opts.quantity;
  if (qty === undefined) {
    if (concept.uncountable) return `some ${baseSingular}`;
    return withIndefiniteArticle(baseSingular);
  }

  if (concept.uncountable) {
    const container = UNCOUNTABLE_CONTAINERS[concept.canonical];
    if (container) {
      const unit = qty === 1 ? container.singular : container.plural;
      const qtyWord = qty === 1 && opts.useIndefiniteForOne ? indefiniteArticle(unit) : formatNumberWord(qty);
      return `${qtyWord} ${unit} of ${baseSingular}`;
    }
    return `some ${baseSingular}`;
  }

  if (qty === 1) {
    return opts.useIndefiniteForOne ? withIndefiniteArticle(baseSingular) : `one ${baseSingular}`;
  }

  return `${formatNumberWord(qty)} ${basePlural}`;
}

export interface DescriptiveNounOptions {
  entity?: Concept;
  colors?: readonly Concept[];
  size?: Concept;
  shape?: Concept;
  accessories?: readonly Concept[];
  quantity?: number;
}

/** 按英文修饰语序生成描述短语（如 "a small red cat with a hat"、"an orange fox"）。 */
export function formatDescriptiveNoun(opts: DescriptiveNounOptions): string {
  const adjParts: string[] = [];
  if (opts.size) adjParts.push(opts.size.canonical);
  if (opts.shape) adjParts.push(opts.shape.canonical);
  if (opts.colors && opts.colors.length > 0) {
    adjParts.push(joinWithAnd(opts.colors.map((c) => c.canonical)));
  }

  const head = opts.entity
    ? opts.quantity !== undefined && opts.quantity > 1
      ? pluralizeConcept(opts.entity)
      : opts.entity.canonical
    : 'one';

  const core = [...adjParts, head].join(' ');
  const prefixed =
    opts.quantity !== undefined && opts.quantity > 1
      ? `${formatNumberWord(opts.quantity)} ${core}`
      : withIndefiniteArticle(core);

  if (opts.accessories && opts.accessories.length > 0) {
    const accPhrases = opts.accessories.map((acc) =>
      acc.plural === acc.canonical || acc.uncountable ? acc.canonical : withIndefiniteArticle(acc.canonical),
    );
    return `${prefixed} with ${joinWithAnd(accPhrases)}`;
  }

  return prefixed;
}
