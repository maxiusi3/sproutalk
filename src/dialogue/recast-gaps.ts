// 复述差异提取：比较玩家原话与居民复述，找出引擎有把握的具体语言差别。
// 只记录居民复述确实示范了正确形式的差异（复数、冠词、语序、with 短语），
// 拿不准（同义词、误识别别名、模糊匹配、多词短语）一律不记，避免把语音识别误差当成玩家的语言差异。

import { createLexiconIndex, type LexiconIndex } from '../language/lexicon';
import { splitClauses } from '../language/normalize';
import type { Concept, Understanding } from '../language/types';
import { formatDescriptiveNoun, formatQuantityNoun, pluralizeConcept, withIndefiniteArticle } from './grammar-format';
import type { RecastGap } from './types';

const DETERMINERS = new Set([
  'a', 'an', 'the', 'one', 'my', 'your', 'his', 'her', 'this', 'that', 'these', 'those', 'some', 'any',
]);

const WITH_MARKERS = new Set(['with', 'has', 'have', 'having', 'wearing', 'wears', 'wear', 'got', 'in']);

function lookupSingle(id: unknown, index: LexiconIndex): Concept | undefined {
  return typeof id === 'string' ? index.get(id) : undefined;
}

function lookupMany(ids: unknown, index: LexiconIndex): Concept[] {
  if (!Array.isArray(ids)) return [];
  return ids.map((id) => lookupSingle(id, index)).filter((c): c is Concept => Boolean(c));
}

/** 该词是否是概念的标准单数原形（不含同义词、别名与模糊匹配）。 */
function isCanonicalToken(tok: string, concept: Concept): boolean {
  return !concept.canonical.includes(' ') && tok === concept.canonical;
}

/** 该词是否是概念的单词形式（原形、复数或单词同义词），用于定位语序。 */
function isConceptToken(tok: string, concept: Concept, index: LexiconIndex): boolean {
  return index
    .lookupPhrase(tok)
    .some((m) => m.concept.id === concept.id && (m.matchType === 'exact' || m.matchType === 'synonym'));
}

function hasPluralDistinctForm(concept: Concept): boolean {
  if (concept.uncountable) return false;
  const plural = pluralizeConcept(concept);
  return plural !== concept.canonical && !plural.includes(' ') && !concept.canonical.includes(' ');
}

/** 玩家只说了单数原形、没说复数形式，而数量大于 1。 */
function detectPlural(tokens: readonly string[], item: Concept, quantity: unknown): boolean {
  if (typeof quantity !== 'number' || quantity <= 1) return false;
  if (!hasPluralDistinctForm(item)) return false;
  const plural = pluralizeConcept(item);
  return tokens.some((t) => isCanonicalToken(t, item)) && !tokens.includes(plural);
}

function extractDescribeGaps(
  clauses: readonly (readonly string[])[],
  tokens: readonly string[],
  slots: Readonly<Record<string, unknown>>,
  index: LexiconIndex,
): RecastGap[] {
  const entity = lookupSingle(slots.entity, index);
  if (!entity) return [];

  const colors = Array.isArray(slots.colors)
    ? lookupMany(slots.colors, index)
    : (() => {
        const single = lookupSingle(slots.color, index);
        return single ? [single] : [];
      })();
  const size = lookupSingle(slots.size, index);
  const shape = lookupSingle(slots.shape, index);
  const accessories = lookupMany(slots.accessories, index);
  const quantity = typeof slots.quantity === 'number' ? slots.quantity : undefined;
  const adjectives = [size, shape, ...colors].filter((c): c is Concept => Boolean(c));
  const fullPhrase = formatDescriptiveNoun({ entity, colors, size, shape, accessories, quantity });
  const corePhrase = formatDescriptiveNoun({ entity, colors, size, shape, quantity });

  const gaps: RecastGap[] = [];

  // 复数：two cat → two cats
  if (detectPlural(tokens, entity, quantity)) {
    gaps.push({ kind: 'plural', conceptIds: [entity.id], target: corePhrase });
  }

  // 定位实体所在子句（只看单词形式，多词短语不判）
  const entityClause = clauses.find((c) => c.some((t) => isConceptToken(t, entity, index)));
  if (!entityClause) return gaps;
  const entityPos = entityClause.findIndex((t) => isConceptToken(t, entity, index));

  // 语序：形容词紧跟在实体后面（cat red）。"It's a cat. It's red." 与 "the cat is red" 都是正确英文，不记。
  const next = entityClause[entityPos + 1];
  const misplaced = next !== undefined ? adjectives.find((adj) => isConceptToken(next, adj, index)) : undefined;
  if (misplaced) {
    gaps.push({
      kind: 'word-order',
      conceptIds: [misplaced.id, entity.id],
      target: [...adjectives.map((a) => a.canonical), entity.canonical].join(' '),
    });
  }

  // 冠词：单个可数实体前面没有任何限定词（red cat → a red cat）
  const isSingleCountable = !entity.uncountable && (quantity === undefined || quantity === 1);
  if (isSingleCountable) {
    const before = entityClause.slice(0, entityPos);
    if (!before.some((t) => DETERMINERS.has(t))) {
      gaps.push({
        kind: 'article',
        conceptIds: [entity.id],
        target: withIndefiniteArticle([...adjectives.map((a) => a.canonical), entity.canonical].join(' ')),
      });
    }
  }

  // with 短语：说了配饰却没有任何连接词（cat hat → a cat with a hat）
  if (accessories.length > 0 && !tokens.some((t) => WITH_MARKERS.has(t))) {
    gaps.push({ kind: 'with-phrase', conceptIds: [entity.id, ...accessories.map((a) => a.id)], target: fullPhrase });
  }

  return gaps;
}

function extractRequestGaps(
  tokens: readonly string[],
  slots: Readonly<Record<string, unknown>>,
  index: LexiconIndex,
): RecastGap[] {
  const items = Array.isArray(slots.items) ? (slots.items as Readonly<Record<string, unknown>>[]) : [];
  const gaps: RecastGap[] = [];
  for (const entry of items) {
    const item = lookupSingle(entry.item, index);
    if (!item) continue;
    if (detectPlural(tokens, item, entry.quantity)) {
      gaps.push({
        kind: 'plural',
        conceptIds: [item.id],
        target: formatQuantityNoun(item, {
          quantity: entry.quantity as number,
          color: lookupSingle(entry.color, index),
          size: lookupSingle(entry.size, index),
        }),
      });
    }
  }
  return gaps;
}

/**
 * 从一句被单句听懂的话里提取复述差异。
 * 只处理 describe 与 request：这两类居民复述会完整示范名词短语（见 recast.ts）。
 * offer / ask_yes_no / guess 的居民回应由委托规则重写，不一定示范正确形式，暂不提取。
 */
export function extractRecastGaps(
  understanding: Understanding,
  index: LexiconIndex = createLexiconIndex(),
): RecastGap[] {
  if (understanding.result !== 'understood' || !understanding.intent) return [];
  const clauses = splitClauses(understanding.heard);
  const tokens = clauses.flat();
  if (tokens.length === 0) return [];

  switch (understanding.intent) {
    case 'describe':
      return extractDescribeGaps(clauses, tokens, understanding.slots, index);
    case 'request':
      return extractRequestGaps(tokens, understanding.slots, index);
    default:
      return [];
  }
}
