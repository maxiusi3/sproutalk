// 口语清理、自我纠正截断、词库概念标注与非英语检测。

import {
  CLAUSE_INITIAL_FILLERS,
  COUNTABLE_NOUN_CATEGORIES,
  FILLERS,
  KEEP_ADJACENT_REPEAT,
  KEEP_LIKE_PREV,
  MULTI_SYLLABLE_PINYIN,
  NEGATION_TRIGGERS,
  POSITIONAL_NUMBER_TOKENS,
  REPAIR_CATEGORIES,
  REPAIR_MARKERS,
  SINGLE_SYLLABLE_PINYIN,
  STOPWORDS,
  COMPARATIVE_SIZE_TOKENS,
} from './constants';
import type { ConceptMatch, LexiconIndex } from './lexicon';
import { containsChinese } from './normalize';
import type { Concept, SceneGrammar } from './types';

export interface TaggedSpan {
  start: number;
  end: number;
  tokens: string[];
  concept: Concept;
  matchType: ConceptMatch['matchType'];
  score: number;
  comparativeSize?: string;
  numericValue?: number;
  isPronounOne?: boolean;
}

export interface ClauseAnalysis {
  tokens: string[];
  spans: TaggedSpan[];
  unknownTokens: string[];
}

export function cleanClauseTokens(rawTokens: string[]): string[] {
  const withoutFillers: string[] = [];
  for (let i = 0; i < rawTokens.length; i++) {
    const tok = rawTokens[i];
    if (FILLERS.has(tok) && rawTokens.length > 1) continue;
    if (tok === 'like' && rawTokens.length > 1) {
      const prev = i > 0 ? rawTokens[i - 1] : '';
      if (!KEEP_LIKE_PREV.has(prev)) {
        continue;
      }
    }
    withoutFillers.push(tok);
  }

  // 移除前置填充词后，再移除句首单独出现的 well / so（如 "um well a red cat"）
  while (withoutFillers.length > 1 && CLAUSE_INITIAL_FILLERS.has(withoutFillers[0])) {
    withoutFillers.shift();
  }

  const collapsed: string[] = [];
  for (const tok of withoutFillers) {
    if (collapsed.length > 0 && collapsed[collapsed.length - 1] === tok && !KEEP_ADJACENT_REPEAT.has(tok)) {
      continue;
    }
    collapsed.push(tok);
  }
  return collapsed;
}

function hasAnyCategory(
  index: LexiconIndex,
  tokens: string[],
  categories: ReadonlySet<string>,
): Set<string> {
  const found = new Set<string>();
  for (const t of tokens) {
    for (const m of index.lookupPhrase(t)) {
      if (categories.has(m.concept.category)) {
        found.add(m.concept.category);
      }
    }
  }
  return found;
}

/** 处理句内起头改口与跨破折号/wait 子句的自我修正截断。 */
export function applySelfRepairTruncation(
  rawClauses: string[][],
  rawText: string,
  index: LexiconIndex,
): string[][] {
  const hasDash = /—|--/.test(rawText);

  // 1. 跨子句破折号或独立 wait/sorry 子句截断（如 "a red— a blue cat" 或 "a red, wait, a blue cat"）
  const keptClauses: string[][] = [];
  for (let i = 0; i < rawClauses.length; i++) {
    const cur = rawClauses[i];
    if (cur.length === 1 && (cur[0] === 'wait' || cur[0] === 'sorry') && keptClauses.length > 0 && i + 1 < rawClauses.length) {
      const prev = keptClauses[keptClauses.length - 1];
      const next = rawClauses[i + 1];
      const prevCats = hasAnyCategory(index, prev, REPAIR_CATEGORIES);
      const nextCats = hasAnyCategory(index, next, REPAIR_CATEGORIES);
      const overlaps = [...prevCats].some((c) => nextCats.has(c));
      if (overlaps) {
        keptClauses.pop();
        continue;
      }
    }
    if (
      hasDash &&
      keptClauses.length > 0 &&
      keptClauses[keptClauses.length - 1].length <= 3 &&
      !NEGATION_TRIGGERS.has(keptClauses[keptClauses.length - 1][0])
    ) {
      const prev = keptClauses[keptClauses.length - 1];
      const prevCats = hasAnyCategory(index, prev, REPAIR_CATEGORIES);
      const curCats = hasAnyCategory(index, cur, REPAIR_CATEGORIES);
      const overlaps = [...prevCats].some((c) => curCats.has(c));
      if (overlaps) {
        keptClauses.pop();
      }
    }
    keptClauses.push(cur);
  }

  // 2. 子句内改口截断（如 "a red wait a blue cat"、"two sorry three apples"）
  return keptClauses.map((tokens) => {
    for (let i = 1; i < tokens.length - 1; i++) {
      const isIMean = tokens[i] === 'i' && tokens[i + 1] === 'mean';
      const markerLen = isIMean ? 2 : REPAIR_MARKERS.has(tokens[i]) ? 1 : 0;
      if (markerLen === 0) continue;
      const before = tokens.slice(0, i);
      const after = tokens.slice(i + markerLen);
      if (after.length === 0) continue;
      const beforeCats = hasAnyCategory(index, before, REPAIR_CATEGORIES);
      const afterCats = hasAnyCategory(index, after, REPAIR_CATEGORIES);
      const overlaps = [...beforeCats].some((c) => afterCats.has(c));
      if (overlaps) {
        return after;
      }
    }
    return tokens;
  });
}

export function isPronounOne(tokens: string[], pos: number, index: LexiconIndex): boolean {
  if (tokens[pos] !== 'one') return false;
  const next = tokens[pos + 1];
  if (next === 'more' || next === 'less') return false;
  if (next) {
    const nextMatches = index.lookupPhrase(next);
    if (nextMatches.some((m) => COUNTABLE_NOUN_CATEGORIES.has(m.concept.category))) {
      return false;
    }
  }
  if (pos > 0) {
    const prev = tokens[pos - 1];
    if (prev === 'the' || prev === 'that' || prev === 'this' || prev === 'another') return true;
    const prevMatches = index.lookupPhrase(prev);
    if (prevMatches.some((m) => m.concept.category === 'color' || m.concept.category === 'size' || m.concept.category === 'shape')) {
      return true;
    }
  }
  return false;
}

export function scoreMatchInContext(
  match: ConceptMatch,
  tokens: string[],
  start: number,
  end: number,
  scene: SceneGrammar,
  vocabSet: ReadonlySet<string>,
  index: LexiconIndex,
): number {
  let score = match.score;
  const concept = match.concept;

  if (vocabSet.has(concept.id)) {
    score += 0.2;
  }

  const prev = start > 0 ? tokens[start - 1] : '';
  const prev2 = start > 1 ? tokens[start - 2] : '';
  const next = end < tokens.length ? tokens[end] : '';
  const nextMatches = next ? index.lookupPhrase(next) : [];
  const nextHasCountableNoun = nextMatches.some((m) => COUNTABLE_NOUN_CATEGORIES.has(m.concept.category));

  if (concept.id === 'color:orange' && nextHasCountableNoun) {
    score += 0.35;
  }
  if (concept.id === 'food:orange_fruit' && !nextHasCountableNoun) {
    score += vocabSet.has('food:orange_fruit') || scene.gameType === 'magic_shop' ? 0.35 : 0.1;
  }

  if (concept.id === 'nature:water_place' && (prev === 'in' || prev2 === 'live' || scene.gameType === 'who_am_i')) {
    score += 0.4;
  }
  if (concept.id === 'food:water' && (scene.gameType === 'magic_shop' || scene.gameType === 'lend_a_hand')) {
    score += 0.35;
  }

  if ((concept.id === 'color:light' || concept.id === 'color:dark') && nextMatches.some((m) => m.concept.category === 'color')) {
    score += 0.45;
  }
  if (concept.id === 'feel:dark_need' && (prev === 'im' || prev === 'is' || prev === 'are' || prev === 'so')) {
    score += 0.35;
  }
  if (concept.id === 'item:lamp' && scene.gameType === 'lend_a_hand' && (prev === 'a' || prev === 'the' || prev === 'need')) {
    score += 0.35;
  }

  if (concept.id === 'shape:star_shape' && (scene.gameType === 'lost_and_found' || nextHasCountableNoun)) {
    score += 0.2;
  }

  if (concept.category === 'number' && end - start === 1 && POSITIONAL_NUMBER_TOKENS.has(tokens[start])) {
    if (nextHasCountableNoun && !['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'].includes(prev)) {
      score += scene.gameType === 'magic_shop' || vocabSet.has(concept.id) ? 0.65 : 0.35;
    }
  }

  if (concept.id === 'feel:cold' && ['im', 'am', 'are', 'is', 'youre', 'feel', 'so', 'very', 'too'].includes(prev)) {
    score += 0.5;
  }
  if (
    concept.id === 'clothing:coat' &&
    ['a', 'an', 'the', 'this', 'heres', 'take', 'have', 'wear', 'wearing', 'on', 'give', 'want'].includes(prev)
  ) {
    score += 0.5;
  }

  if (concept.id === 'food:soup' || concept.id === 'item:soap') {
    const needs = new Set((scene.appropriateness ?? []).map((r) => r.need));
    if (concept.id === 'food:soup' && (needs.has('hungry') || needs.has('cold') || scene.gameType === 'magic_shop')) {
      score += 0.5;
    }
    if (concept.id === 'item:soap' && needs.has('dirty')) {
      score += 0.5;
    }
  }

  if (concept.id === 'clothing:hat' && ['a', 'the', 'with', 'no', 'without', 'red', 'blue', 'yellow', 'green', 'big', 'small'].includes(prev)) {
    score += 0.45;
  }
  if (concept.id === 'feel:hot' && ['im', 'am', 'are', 'is', 'youre', 'feel', 'so', 'very'].includes(prev)) {
    score += 0.45;
  }

  if (concept.id === 'food:pear' && (scene.gameType === 'magic_shop' || vocabSet.has('food:pear'))) {
    score += 0.35;
  }
  if (concept.id === 'animal:bear' && (scene.gameType === 'lost_and_found' || scene.gameType === 'who_am_i' || vocabSet.has('animal:bear'))) {
    score += 0.35;
  }

  if (concept.id === 'animal:fish' && (prev === 'like' || prev === 'eat') && scene.gameType === 'who_am_i') {
    score -= 0.1;
  }

  if (concept.id === 'size:big' && (nextHasCountableNoun || next === 'one' || next === 'ears')) {
    score += 0.55;
  }

  if (concept.id === 'number:1' && isPronounOne(tokens, start, index)) {
    score -= 1.0;
  }

  if (concept.category === 'food' && (prev === 'like' || prev === 'eat')) {
    score += 0.35;
  }

  // "Help!" 单独求助时优先 polite:help；"Can it help?" 提问能力时优先 ability:help
  if (concept.id === 'polite:help' && !tokens.includes('can') && prev !== 'it' && prev !== 'to') {
    score += 0.25;
  }
  if (concept.id === 'ability:help' && (tokens.includes('can') || prev === 'it' || prev === 'to')) {
    score += 0.35;
  }

  return score;
}

const MODIFIER_CATEGORIES = new Set(['color', 'size', 'shape', 'number', 'quantifier']);
const NOUN_SLOT_PREV = new Set(['a', 'an', 'the', 'this', 'that', 'some', 'my', 'your', 'heres']);
const NOUN_SLOT_PRIMARY_CATS = new Set(['feeling', 'polite', 'preposition', 'ability', 'shape']);
const NOUN_SLOT_ALIAS_CATS = new Set(['food', 'clothing', 'toy_school', 'home_item', 'animal']);
const MOD_SLOT_ALIAS_CATS = new Set(['number', 'size']);
const MOD_SLOT_PRIMARY_NOUN_CATS = new Set([
  'food', 'clothing', 'toy_school', 'home_item', 'animal', 'weather_nature', 'body', 'feature',
]);
const NOUN_OR_ADJ_CATEGORIES = new Set([
  'food', 'clothing', 'toy_school', 'home_item', 'animal', 'weather_nature', 'body', 'feature',
  'color', 'size', 'shape',
]);

function canAliasOverridePrimary(
  primary: ConceptMatch,
  alias: ConceptMatch,
  tokens: string[],
  start: number,
  end: number,
  vocabSet: ReadonlySet<string>,
  index: LexiconIndex,
): boolean {
  const prev = start > 0 ? tokens[start - 1] : '';
  const next = end < tokens.length ? tokens[end] : '';
  const nextMatches = next ? index.lookupPhrase(next) : [];
  const nextPrimaryMatches = nextMatches.filter((m) => m.matchType === 'exact' || m.matchType === 'synonym');
  const nextHasNounOrAdj = nextPrimaryMatches.some((m) => NOUN_OR_ADJ_CATEGORIES.has(m.concept.category));
  const nextHasCountableNoun = nextPrimaryMatches.some((m) => COUNTABLE_NOUN_CATEGORIES.has(m.concept.category));
  const nextHasColorOrSize = nextPrimaryMatches.some(
    (m) => m.concept.category === 'color' || m.concept.category === 'size',
  );

  // (A) 场景白名单：primary 不在场景词汇中而 alias 在，但保护“修饰词 + 名词/形容词”以免把 "red apples" 的 red 改成 bread
  const condA =
    !vocabSet.has(primary.concept.id) &&
    vocabSet.has(alias.concept.id) &&
    !(MODIFIER_CATEGORIES.has(primary.concept.category) && nextHasNounOrAdj);

  if (condA) return true;

  // (B1) 名词槽：冠词/指示词后、无后续名词或形容词、非名词 primary 被名词类 alias 替换（如 "Here is a cold" → coat）
  const condBNoun =
    NOUN_SLOT_PREV.has(prev) &&
    !nextHasNounOrAdj &&
    NOUN_SLOT_PRIMARY_CATS.has(primary.concept.category) &&
    NOUN_SLOT_ALIAS_CATS.has(alias.concept.category);

  if (condBNoun) return true;

  // (B2) 修饰槽：后接可数名词或颜色/大小形容词时，名词/介词 primary 可被数词/大小 alias 替换（如 "for apples", "tree apple", "pig yellow duck"）
  const condBMod =
    (nextHasCountableNoun || nextHasColorOrSize) &&
    MOD_SLOT_ALIAS_CATS.has(alias.concept.category) &&
    (MOD_SLOT_PRIMARY_NOUN_CATS.has(primary.concept.category) || primary.concept.category === 'preposition');

  return condBMod;
}

export function tagClause(
  tokens: string[],
  scene: SceneGrammar,
  vocabSet: ReadonlySet<string>,
  index: LexiconIndex,
): ClauseAnalysis {
  const spans: TaggedSpan[] = [];
  const unknownTokens: string[] = [];

  let i = 0;
  while (i < tokens.length) {
    if (tokens[i] === 'one' && isPronounOne(tokens, i, index)) {
      spans.push({
        start: i,
        end: i + 1,
        tokens: ['one'],
        concept: index.get('number:1')!,
        matchType: 'exact',
        score: 0.5,
        isPronounOne: true,
      });
      i += 1;
      continue;
    }

    let matchedSpan: TaggedSpan | undefined;
    const maxLen = Math.min(index.maxPhraseLen, tokens.length - i);

    for (let len = maxLen; len >= 1; len--) {
      const subTokens = tokens.slice(i, i + len);
      const phrase = subTokens.join(' ');
      const candidates = index
        .lookupPhrase(phrase)
        .filter((cand) => {
          if (len === 1 && STOPWORDS.has(phrase) && cand.matchType === 'alias') {
            return POSITIONAL_NUMBER_TOKENS.has(phrase) && cand.concept.category === 'number';
          }
          return true;
        });
      if (candidates.length === 0) continue;

      const primaryCandidates = candidates.filter((c) => c.matchType === 'exact' || c.matchType === 'synonym');
      const aliasCandidates = candidates.filter((c) => c.matchType === 'alias');

      const pickBest = (list: ConceptMatch[]) => {
        let best: ConceptMatch | undefined;
        let score = -Infinity;
        for (const cand of list) {
          const s = scoreMatchInContext(cand, tokens, i, i + len, scene, vocabSet, index);
          if (s > score) {
            score = s;
            best = cand;
          }
        }
        return best ? { match: best, score } : undefined;
      };

      const bestPrimary = pickBest(primaryCandidates);
      const bestAlias = pickBest(aliasCandidates);

      let chosen = bestPrimary ?? bestAlias;
      if (
        bestPrimary &&
        bestAlias &&
        bestAlias.score > bestPrimary.score &&
        canAliasOverridePrimary(bestPrimary.match, bestAlias.match, tokens, i, i + len, vocabSet, index)
      ) {
        chosen = bestAlias;
      }

      if (chosen) {
        const comp = len === 1 ? COMPARATIVE_SIZE_TOKENS[phrase] : undefined;
        matchedSpan = {
          start: i,
          end: i + len,
          tokens: subTokens,
          concept: chosen.match.concept,
          matchType: chosen.match.matchType,
          score: chosen.score,
          ...(comp ? { comparativeSize: comp.comparative } : {}),
          ...(chosen.match.concept.numericValue !== undefined ? { numericValue: chosen.match.concept.numericValue } : {}),
        };
        break;
      }
    }

    if (!matchedSpan && !STOPWORDS.has(tokens[i])) {
      const fuzzyMatches = index.lookupFuzzy(tokens[i], vocabSet);
      if (fuzzyMatches.length > 0) {
        const bestFuzzy = fuzzyMatches[0];
        matchedSpan = {
          start: i,
          end: i + 1,
          tokens: [tokens[i]],
          concept: bestFuzzy.concept,
          matchType: 'fuzzy',
          score: bestFuzzy.score + 0.35,
          ...(bestFuzzy.concept.numericValue !== undefined ? { numericValue: bestFuzzy.concept.numericValue } : {}),
        };
      }
    }

    if (matchedSpan) {
      spans.push(matchedSpan);
      i = matchedSpan.end;
    } else {
      if (!STOPWORDS.has(tokens[i])) {
        unknownTokens.push(tokens[i]);
      }
      i += 1;
    }
  }

  // 合并复合数词（如 twenty + one → 21；one + hundred → 100）
  const mergedSpans: TaggedSpan[] = [];
  for (let s = 0; s < spans.length; s++) {
    const cur = spans[s];
    const next = spans[s + 1];
    if (
      cur.concept.category === 'number' &&
      next &&
      next.concept.category === 'number' &&
      !cur.isPronounOne &&
      !next.isPronounOne &&
      cur.end === next.start
    ) {
      const v1 = cur.numericValue ?? 0;
      const v2 = next.numericValue ?? 0;
      if (v1 >= 20 && v1 <= 90 && v1 % 10 === 0 && v2 >= 1 && v2 <= 9) {
        mergedSpans.push({
          ...cur,
          end: next.end,
          tokens: [...cur.tokens, ...next.tokens],
          numericValue: v1 + v2,
        });
        s += 1;
        continue;
      }
      if (v1 === 1 && v2 === 100) {
        mergedSpans.push({
          ...next,
          start: cur.start,
          tokens: [...cur.tokens, ...next.tokens],
          numericValue: 100,
        });
        s += 1;
        continue;
      }
    }
    mergedSpans.push(cur);
  }

  return { tokens, spans: mergedSpans, unknownTokens };
}

export function detectNonEnglish(transcript: string, clauses: ClauseAnalysis[]): boolean {
  const allTokens = clauses.flatMap((c) => c.tokens);
  if (containsChinese(transcript)) {
    const hasBusinessConcept = clauses.some((c) =>
      c.spans.some((s) => s.concept.category !== 'polite' && s.matchType === 'exact'),
    );
    return !hasBusinessConcept;
  }

  if (allTokens.length === 0) return false;

  const hasExactEnglish = clauses.some((c) =>
    c.spans.some((s) => s.matchType === 'exact' || s.matchType === 'synonym'),
  );
  if (hasExactEnglish) return false;

  let multiHits = 0;
  let singleHits = 0;
  for (const t of allTokens) {
    if (MULTI_SYLLABLE_PINYIN.has(t)) multiHits++;
    else if (SINGLE_SYLLABLE_PINYIN.has(t)) singleHits++;
  }
  return multiHits >= 1 || singleHits >= 2;
}

export function hasBusinessConcept(spans: readonly TaggedSpan[]): boolean {
  return spans.some(
    (s) =>
      !s.isPronounOne &&
      s.concept.category !== 'polite' &&
      s.concept.category !== 'preposition',
  );
}
