// 规则式场景语法理解引擎，严格遵循 docs/scene-grammar.md 第二至八章。
// 纯 TypeScript，确定性输出，不依赖浏览器与大模型。

import { createLexiconIndex, DEFAULT_LEXICON, type ConceptMatch, type LexiconIndex } from './lexicon';
import { containsChinese, splitClauses, tokenize } from './normalize';
import type {
  Alternative,
  Concept,
  IntentId,
  Lexicon,
  SceneGrammar,
  Understander,
  Understanding,
} from './types';

const FILLERS = new Set(['um', 'uh', 'er', 'ah', 'eh', 'hmm', 'mm', 'erm', 'oh']);
const CLAUSE_INITIAL_FILLERS = new Set(['well', 'so']);
const KEEP_LIKE_PREV = new Set([
  'i', 'you', 'we', 'they', 'it', 'he', 'she',
  'would', 'id', 'dont', 'doesnt', 'didnt', 'do', 'does', 'did', 'not', 'to',
]);
const KEEP_ADJACENT_REPEAT = new Set(['very', 'bye']);

const REPAIR_MARKERS = new Set(['wait', 'actually', 'sorry', 'no']);

const MULTI_SYLLABLE_PINYIN = new Set([
  'zhidao', 'buzhidao', 'pingguo', 'xiexie', 'meiyou', 'shenme', 'yige', 'liangge',
  'sange', 'xiangjiao', 'xigua', 'putao', 'caomei', 'dongwu', 'yanse', 'duibuqi',
  'meiguanxi', 'zenmeban', 'nihao', 'zaijian', 'duoshao', 'weishenme', 'zenmeyang',
]);
const SINGLE_SYLLABLE_PINYIN = new Set([
  'wo', 'ni', 'ta', 'shi', 'bu', 'de', 'le', 'ma', 'zhe', 'hong', 'lan', 'lv',
  'huang', 'bai', 'hei', 'se', 'mao', 'gou', 'niao', 'ge', 'yi', 'san', 'si', 'wu',
  'liu', 'qi', 'ba', 'jiu', 'yao', 'gei', 'xie', 'nide', 'wode',
]);

const STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'am', 'are', 'was', 'were', 'be', 'been',
  'it', 'its', 'he', 'she', 'they', 'them', 'i', 'you', 'we', 'me', 'us', 'him', 'her',
  'my', 'your', 'his', 'our', 'their', 'this', 'that', 'these', 'those', 'one', 'ones',
  'do', 'does', 'did', 'has', 'have', 'had', 'got', 'can', 'could', 'may', 'might', 'would', 'will',
  'there', 'here', 'very', 'really', 'so', 'too', 'just', 'only', 'even',
  'look', 'see', 'at', 'of', 'to', 'than', 'because', 'if', 'about',
  'wearing', 'wear', 'wears', 'put', 'give', 'take', 'try', 'use', 'make', 'change',
  'something', 'thing', 'things', 'get', 'want', 'need', 'like', 'think', 'guess', 'mean',
  'im', 'id', 'youre', 'hes', 'shes', 'thats', 'heres', 'whats', 'whos',
  'dont', 'doesnt', 'isnt', 'arent', 'cant', 'didnt', 'not', 'no', 'yes', 'ok', 'okay', 'please',
  'wait', 'sorry', 'actually', 'well', 'uh', 'um', 'oh', 'and', 'or', 'but', 'with', 'without',
]);

const COMPARATIVE_SIZE_TOKENS: Readonly<Record<string, { conceptId: string; comparative: string }>> = {
  bigger: { conceptId: 'size:big', comparative: 'bigger' },
  smaller: { conceptId: 'size:small', comparative: 'smaller' },
  taller: { conceptId: 'size:tall', comparative: 'taller' },
  shorter: { conceptId: 'size:short', comparative: 'shorter' },
  longer: { conceptId: 'size:long', comparative: 'longer' },
};

const POSITIONAL_NUMBER_TOKENS = new Set(['for', 'to', 'too', 'tree', 'ate', 'fine', 'won']);
const COUNTABLE_NOUN_CATEGORIES = new Set(['food', 'animal', 'clothing', 'toy_school', 'home_item', 'body', 'feature']);
const ITEM_CATEGORIES = new Set(['food', 'clothing', 'toy_school', 'home_item']);
const DESCRIBE_ENTITY_CATEGORIES = new Set(['animal', 'toy_school', 'home_item', 'food', 'clothing']);
const ACCESSORY_CATEGORIES = new Set(['clothing', 'toy_school', 'home_item']);

const NEGATION_TRIGGERS = new Set(['not', 'no', 'isnt', 'doesnt', 'dont', 'cant', 'without']);
const REPAIR_START_TRIGGERS = new Set(['i mean', 'no i mean', 'sorry i mean', 'sorry', 'wait', 'actually', 'change to']);
const WH_START_WORDS = new Set(['what', 'who', 'where', 'which']);
const GENERIC_QUESTION_TOKENS = new Set(['color', 'colour', 'size', 'animal', 'food', 'thing', 'item']);

interface TaggedSpan {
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

interface ClauseAnalysis {
  tokens: string[];
  spans: TaggedSpan[];
  unknownTokens: string[];
  hasDashRepairBefore?: boolean;
}

interface CandidateResult {
  understanding: Understanding;
  rankScore: number;
}

function cleanClauseTokens(rawTokens: string[]): string[] {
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
function applySelfRepairTruncation(
  rawClauses: string[][],
  rawText: string,
  index: LexiconIndex,
): string[][] {
  const repairCats = new Set(['color', 'number', 'size', 'animal', 'food', 'clothing']);
  const hasDash = /—|--/.test(rawText);

  // 1. 跨子句破折号或独立 wait/sorry 子句截断（如 "a red— a blue cat" 或 "a red, wait, a blue cat"）
  const keptClauses: string[][] = [];
  for (let i = 0; i < rawClauses.length; i++) {
    const cur = rawClauses[i];
    if (cur.length === 1 && (cur[0] === 'wait' || cur[0] === 'sorry') && keptClauses.length > 0 && i + 1 < rawClauses.length) {
      const prev = keptClauses[keptClauses.length - 1];
      const next = rawClauses[i + 1];
      const prevCats = hasAnyCategory(index, prev, repairCats);
      const nextCats = hasAnyCategory(index, next, repairCats);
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
      const prevCats = hasAnyCategory(index, prev, repairCats);
      const curCats = hasAnyCategory(index, cur, repairCats);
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
      // "no" 在句首通常是否定/拒绝，不在句中这里触发，除非前面已经有同类别实词
      const before = tokens.slice(0, i);
      const after = tokens.slice(i + markerLen);
      if (after.length === 0) continue;
      const beforeCats = hasAnyCategory(index, before, repairCats);
      const afterCats = hasAnyCategory(index, after, repairCats);
      const overlaps = [...beforeCats].some((c) => afterCats.has(c));
      if (overlaps) {
        return after;
      }
    }
    return tokens;
  });
}

function isPronounOne(tokens: string[], pos: number, index: LexiconIndex): boolean {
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

function scoreMatchInContext(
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

  // 场景白名单加权控制在 0.20，避免普通 ASR alias（0.75 + 0.20 = 0.95）压过精确匹配词（1.0）
  if (vocabSet.has(concept.id)) {
    score += 0.2;
  }

  const prev = start > 0 ? tokens[start - 1] : '';
  const prev2 = start > 1 ? tokens[start - 2] : '';
  const next = end < tokens.length ? tokens[end] : '';
  const nextMatches = next ? index.lookupPhrase(next) : [];
  const nextHasCountableNoun = nextMatches.some((m) => COUNTABLE_NOUN_CATEGORIES.has(m.concept.category));

  // orange：后接名词倾向颜色，前面有数字/冠词且无后续名词倾向水果
  if (concept.id === 'color:orange' && nextHasCountableNoun) {
    score += 0.35;
  }
  if (concept.id === 'food:orange_fruit' && !nextHasCountableNoun) {
    score += vocabSet.has('food:orange_fruit') || scene.gameType === 'magic_shop' ? 0.35 : 0.1;
  }

  // water：猜猜我是谁里 live in water 倾向地点，小卖部/帮帮忙倾向饮品
  if (concept.id === 'nature:water_place' && (prev === 'in' || prev2 === 'live' || scene.gameType === 'who_am_i')) {
    score += 0.4;
  }
  if (concept.id === 'food:water' && (scene.gameType === 'magic_shop' || scene.gameType === 'lend_a_hand')) {
    score += 0.35;
  }

  // light / dark
  if ((concept.id === 'color:light' || concept.id === 'color:dark') && nextMatches.some((m) => m.concept.category === 'color')) {
    score += 0.45;
  }
  if (concept.id === 'feel:dark_need' && (prev === 'im' || prev === 'is' || prev === 'are' || prev === 'so')) {
    score += 0.35;
  }
  if (concept.id === 'item:lamp' && scene.gameType === 'lend_a_hand' && (prev === 'a' || prev === 'the' || prev === 'need')) {
    score += 0.35;
  }

  // star
  if (concept.id === 'shape:star_shape' && (scene.gameType === 'lost_and_found' || nextHasCountableNoun)) {
    score += 0.2;
  }

  // 位置数词消歧：for / to / too / tree / ate / fine / won 在可数名词前且无前置数词时倾向数词
  if (concept.category === 'number' && end - start === 1 && POSITIONAL_NUMBER_TOKENS.has(tokens[start])) {
    if (nextHasCountableNoun && !['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'].includes(prev)) {
      score += scene.gameType === 'magic_shop' || vocabSet.has(concept.id) ? 0.65 : 0.35;
    }
  }

  // coat vs cold（仅对 cold/code 等典型混淆加权，不干扰 "a cute ..." 形容词）
  if (concept.id === 'feel:cold' && ['im', 'am', 'are', 'is', 'youre', 'feel', 'so', 'very', 'too'].includes(prev)) {
    score += 0.5;
  }
  if (
    concept.id === 'clothing:coat' &&
    tokens[start] !== 'cute' &&
    ['a', 'an', 'the', 'this', 'heres', 'take', 'have', 'wear', 'wearing', 'on', 'give', 'want'].includes(prev)
  ) {
    score += 0.5;
  }

  // soup vs soap（依据帮帮忙场景需求加权）
  if (concept.id === 'food:soup' || concept.id === 'item:soap') {
    const needs = new Set((scene.appropriateness ?? []).map((r) => r.need));
    if (concept.id === 'food:soup' && (needs.has('hungry') || needs.has('cold') || scene.gameType === 'magic_shop')) {
      score += 0.5;
    }
    if (concept.id === 'item:soap' && needs.has('dirty')) {
      score += 0.5;
    }
  }

  // hat vs hot
  if (concept.id === 'clothing:hat' && ['a', 'the', 'with', 'no', 'without', 'red', 'blue', 'yellow', 'green', 'big', 'small'].includes(prev)) {
    score += 0.45;
  }
  if (concept.id === 'feel:hot' && ['im', 'am', 'are', 'is', 'youre', 'feel', 'so', 'very'].includes(prev)) {
    score += 0.45;
  }

  // bear vs pear
  if (concept.id === 'food:pear' && (scene.gameType === 'magic_shop' || vocabSet.has('food:pear'))) {
    score += 0.35;
  }
  if (concept.id === 'animal:bear' && (scene.gameType === 'lost_and_found' || scene.gameType === 'who_am_i' || vocabSet.has('animal:bear'))) {
    score += 0.35;
  }

  // fish（在 guess/describe 中优先 animal:fish，除非在 like/eat 后问食物偏好）
  if (concept.id === 'animal:fish' && (prev === 'like' || prev === 'eat') && scene.gameType === 'who_am_i') {
    score -= 0.1;
  }

  // big vs pig：作为修饰词在名词/one 前时倾向 size:big
  if (concept.id === 'size:big' && (nextHasCountableNoun || next === 'one' || next === 'ears')) {
    score += 0.55;
  }

  // "the" + 形容词 + "one"
  if (concept.id === 'number:1' && isPronounOne(tokens, start, index)) {
    score -= 1.0;
  }

  // 猜猜我是谁问食物偏好时的胡萝卜/香蕉
  if (concept.category === 'food' && (prev === 'like' || prev === 'eat')) {
    score += 0.35;
  }

  return score;
}

function tagClause(
  tokens: string[],
  scene: SceneGrammar,
  vocabSet: ReadonlySet<string>,
  index: LexiconIndex,
): ClauseAnalysis {
  const spans: TaggedSpan[] = [];
  const unknownTokens: string[] = [];

  let i = 0;
  while (i < tokens.length) {
    // 若 "one" 在当前位置作指代词（"the red one"），跳过不标作数词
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
          // 停用词（如 look / it / give / like）禁止匹配为普通 ASR 别名，仅允许显式位置数词消歧（for / to / too）
          if (len === 1 && STOPWORDS.has(phrase) && cand.matchType === 'alias') {
            return POSITIONAL_NUMBER_TOKENS.has(phrase) && cand.concept.category === 'number';
          }
          return true;
        });
      if (candidates.length === 0) continue;

      // 多词短语优先选最高分；单词允许精确匹配同时考虑上下文消歧
      let bestMatch: ConceptMatch | undefined;
      let bestScore = -Infinity;

      for (const cand of candidates) {
        // 如果有精确/同义匹配且别名词在当前场景里完全不期望出现，仍参与上下文评分比较
        const s = scoreMatchInContext(cand, tokens, i, i + len, scene, vocabSet, index);
        if (s > bestScore) {
          bestScore = s;
          bestMatch = cand;
        }
      }

      if (bestMatch) {
        // 对于 2-gram 及以上的 polite cue，只有在其确实完整时采用，否则若仅含 alias 低分多词也允许
        const comp = len === 1 ? COMPARATIVE_SIZE_TOKENS[phrase] : undefined;
        matchedSpan = {
          start: i,
          end: i + len,
          tokens: subTokens,
          concept: bestMatch.concept,
          matchType: bestMatch.matchType,
          score: bestScore,
          ...(comp ? { comparativeSize: comp.comparative } : {}),
          ...(bestMatch.concept.numericValue !== undefined ? { numericValue: bestMatch.concept.numericValue } : {}),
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

function detectNonEnglish(transcript: string, clauses: ClauseAnalysis[]): boolean {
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

function hasBusinessConcept(spans: readonly TaggedSpan[]): boolean {
  return spans.some(
    (s) =>
      !s.isPronounOne &&
      s.concept.category !== 'polite' &&
      s.concept.category !== 'preposition',
  );
}

function tryUniversalIntent(
  clauses: readonly ClauseAnalysis[],
  scene: SceneGrammar,
): Understanding | undefined {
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
      // 在首轮必须给出描述时，单独说 "Yes"/"OK" 按 spec 判为半懂，追问描述内容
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

function evaluateDescribe(clauses: readonly ClauseAnalysis[], scene: SceneGrammar): CandidateResult {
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

    // 逐 span 遍历并精确跟踪 token 范围内的否定与 with/wearing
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
        // 如果还没有主实体且前面没有 with，而后面也没出现动物，先暂存：既可能是独立找物品，也可能是配件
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
  const vocabSet = new Set(scene.vocabulary);
  if (vocabSet.size > 0) {
    const anyInVocab = clauses.some((c) => c.spans.some((s) => vocabSet.has(s.concept.id)));
    if (!anyInVocab && entities.length > 0 && positiveColors.length === 0 && positiveSizes.length === 0) {
      return {
        rankScore: 0.1,
        understanding: { result: 'unknown', heard: '', slots: {}, unknownReason: 'out_of_scope', unknownTokens },
      };
    }
  }

  // 把 "red" + "cat" 的多个正颜色整理好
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

  // 纯排除句（如 "Not the big one", "No hat", "Without glasses", "It doesn't have a hat"）
  if (hasAnyExclusion && entities.length === 0 && !hasPositiveAttr) {
    return {
      rankScore: 3.0,
      understanding: { result: 'understood', heard: '', intent: 'exclude', slots, unknownTokens },
    };
  }

  // 追问回合（refine）：任何新属性或实体即算听懂
  if (scene.expectedIntents[0] === 'refine') {
    return {
      rankScore: 3.4,
      understanding: { result: 'understood', heard: '', intent: 'refine', slots, unknownTokens },
    };
  }

  // 正常首轮描述：必须有实体，且当候选集里有同种多只动物时需有区分属性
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

function evaluateRequest(clauses: readonly ClauseAnalysis[], scene: SceneGrammar): CandidateResult {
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

  // 2. 修改请求（"one more", "two more apples", "another one", "one less", "no, three apples", "make it five", "change to two", "just two"）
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
    const vocabSet = new Set(scene.vocabulary);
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

  // 若用户在追问数量回合只报了数量（如 "three" / "three please" / "some"）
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

  // 在小卖部只说 "I'm hungry" 等感受词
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

function evaluateQuestion(clauses: readonly ClauseAnalysis[]): CandidateResult {
  const allTokens = clauses.flatMap((c) => c.tokens);
  const allSpans = clauses.flatMap((c) => c.spans);
  const unknownTokens = clauses.flatMap((c) => c.unknownTokens);
  const joined = allTokens.join(' ');

  // 1. 拦截 Wh- 疑问句与直接索要答案（"What is it?", "What color is it?", "Who are you?", "Tell me!"）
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

  // 3. 检测是否猜测具体物种（"Is it a frog?", "Frog!", "I think it's a rabbit"）
  //    注意排除比较级参照（"bigger than a cat"）以及饮食提问（"Does it like fish?"）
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
        // 兼容儿童误用 "Is it fly?"，仍识别能力提问，questionForm 标为 can 便于复述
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
      diet = concept.id === 'animal:fish' ? 'food:fish' : concept.id;
    } else if (concept.category === 'weather_nature') {
      habitat = concept.id;
    }
  }

  // 若出现 "is it in the water" 这类介词地点提问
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

  // 空疑问框（"Is it?", "Can it?", "Does it have?"）或裸大类词（"Color?", "Animal?"）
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

function evaluateOffer(clauses: readonly ClauseAnalysis[], scene: SceneGrammar): CandidateResult {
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

  // 1. 明显第一人称索要物品（如 "I want a scarf"）：需确认是否是要递给居民
  if (hasWantSelfCue && itemSpans.length > 0) {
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

function collectConceptIdsFromSlots(value: unknown, out: Set<string>): void {
  if (typeof value === 'string') {
    if (/^[a-z_]+:[a-z0-9_]+$/.test(value)) {
      out.add(value);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectConceptIdsFromSlots(item, out);
    return;
  }
  if (value && typeof value === 'object') {
    for (const v of Object.values(value as Record<string, unknown>)) {
      collectConceptIdsFromSlots(v, out);
    }
  }
}

function extractModelConceptIds(modelSentence: string, index: LexiconIndex): Set<string> {
  const ids = new Set<string>();
  const tokens = tokenize(modelSentence);
  let i = 0;
  while (i < tokens.length) {
    let matched = false;
    const maxLen = Math.min(index.maxPhraseLen, tokens.length - i);
    for (let len = maxLen; len >= 1; len--) {
      const phrase = tokens.slice(i, i + len).join(' ');
      const matches = index.lookupPhrase(phrase).filter((m) => m.matchType === 'exact' || m.matchType === 'synonym');
      if (matches.length > 0) {
        for (const m of matches) {
          if (m.concept.category !== 'polite' && m.concept.category !== 'preposition') {
            ids.add(m.concept.id);
          }
        }
        i += len;
        matched = true;
        break;
      }
    }
    if (!matched) i += 1;
  }
  return ids;
}

const BUSINESS_INTENTS = new Set<IntentId>([
  'describe',
  'refine',
  'exclude',
  'request',
  'modify_request',
  'cancel_request',
  'ask_yes_no',
  'guess',
  'offer',
  'ask_need',
]);

function evaluateSingleTranscript(
  transcript: string,
  confidence: number,
  scene: SceneGrammar,
  vocabSet: ReadonlySet<string>,
  index: LexiconIndex,
): CandidateResult {
  const rawClauses = splitClauses(transcript);
  if (rawClauses.length === 0 && !containsChinese(transcript)) {
    return {
      rankScore: -1,
      understanding: { result: 'silence', heard: '', slots: {}, unknownTokens: [] },
    };
  }

  const cleanedClauses = rawClauses.map(cleanClauseTokens).filter((c) => c.length > 0);
  const repairedClauses = applySelfRepairTruncation(cleanedClauses, transcript, index);
  const analyzedClauses = repairedClauses.map((tokens) => tagClause(tokens, scene, vocabSet, index));

  if (detectNonEnglish(transcript, analyzedClauses)) {
    const unknownTokens = analyzedClauses.flatMap((c) => c.unknownTokens);
    return {
      rankScore: 0.5,
      understanding: {
        result: 'unknown',
        heard: transcript,
        slots: {},
        unknownReason: 'non_english',
        unknownTokens,
      },
    };
  }

  // 如果全部都是填充词且清理后为空
  if (analyzedClauses.every((c) => c.tokens.length === 0)) {
    return {
      rankScore: 0.1,
      understanding: {
        result: 'unknown',
        heard: transcript,
        slots: {},
        unknownReason: 'low_confidence',
        unknownTokens: [],
      },
    };
  }

  // 通用意图优先判断
  const universal = tryUniversalIntent(analyzedClauses, scene);
  if (universal) {
    return {
      rankScore: (universal.result === 'understood' ? 3.2 : 2.0) + confidence * 0.2,
      understanding: { ...universal, heard: transcript },
    };
  }

  // 按场景选择主评估器（大委托 grand_quest 按 expectedIntents 决定）
  const expected = scene.expectedIntents;
  const evaluators: CandidateResult[] = [];

  const wantsDescribe =
    scene.gameType === 'lost_and_found' ||
    expected.some((id) => id === 'describe' || id === 'exclude');
  const wantsRequest =
    scene.gameType === 'magic_shop' ||
    expected.some((id) => id === 'request' || id === 'modify_request' || id === 'cancel_request');
  const wantsQuestion =
    scene.gameType === 'who_am_i' ||
    expected.some((id) => id === 'ask_yes_no' || id === 'guess');
  const wantsOffer =
    scene.gameType === 'lend_a_hand' ||
    expected.some((id) => id === 'offer' || id === 'ask_need');

  if (wantsDescribe) evaluators.push(evaluateDescribe(analyzedClauses, scene));
  if (wantsRequest) evaluators.push(evaluateRequest(analyzedClauses, scene));
  if (wantsQuestion) evaluators.push(evaluateQuestion(analyzedClauses));
  if (wantsOffer) evaluators.push(evaluateOffer(analyzedClauses, scene));

  const best =
    evaluators.sort((a, b) => b.rankScore - a.rankScore)[0] ?? {
      rankScore: 0,
      understanding: {
        result: 'unknown' as const,
        heard: transcript,
        slots: {},
        unknownReason: 'out_of_scope' as const,
        unknownTokens: analyzedClauses.flatMap((c) => c.unknownTokens),
      },
    };

  const resultPriority =
    best.understanding.result === 'understood'
      ? 100
      : best.understanding.result === 'partial'
        ? 50
        : best.understanding.result === 'unknown'
          ? 10
          : 0;

  return {
    rankScore: resultPriority + best.rankScore + confidence * 0.2,
    understanding: {
      ...best.understanding,
      heard: transcript,
    },
  };
}

export class RuleBasedUnderstander implements Understander {
  private readonly index: LexiconIndex;

  constructor(lexicon: Lexicon = DEFAULT_LEXICON) {
    this.index = createLexiconIndex(lexicon);
  }

  understand(alternatives: readonly Alternative[], scene: SceneGrammar): Understanding {
    const nonEmpty = alternatives.filter((a) => a.transcript.trim().length > 0);
    if (nonEmpty.length === 0) {
      return { result: 'silence', heard: '', slots: {}, unknownTokens: [] };
    }

    const vocabSet = new Set(scene.vocabulary);
    const evaluated = nonEmpty.map((alt) =>
      evaluateSingleTranscript(alt.transcript, alt.confidence, scene, vocabSet, this.index),
    );

    const allSilence = evaluated.every((e) => e.understanding.result === 'silence');
    if (allSilence) {
      return { result: 'silence', heard: '', slots: {}, unknownTokens: [] };
    }

    evaluated.sort((a, b) => b.rankScore - a.rankScore);
    const chosen = evaluated[0].understanding;

    if (chosen.result === 'understood' && chosen.intent && BUSINESS_INTENTS.has(chosen.intent)) {
      const modelConcepts = extractModelConceptIds(scene.hints.modelSentence, this.index);
      const usedConcepts = new Set<string>();
      collectConceptIdsFromSlots(chosen.slots, usedConcepts);
      const novelCombination = [...usedConcepts].some((id) => !modelConcepts.has(id));
      return { ...chosen, novelCombination };
    }

    return chosen;
  }
}

const defaultUnderstander = new RuleBasedUnderstander();

export function understand(
  alternatives: readonly Alternative[],
  scene: SceneGrammar,
  lexicon?: Lexicon,
): Understanding {
  if (!lexicon || lexicon === DEFAULT_LEXICON) {
    return defaultUnderstander.understand(alternatives, scene);
  }
  return new RuleBasedUnderstander(lexicon).understand(alternatives, scene);
}
