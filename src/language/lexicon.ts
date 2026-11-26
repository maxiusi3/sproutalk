// 标准词库与高性能短语/模糊索引，纯 TypeScript 实现。

import { ALL_CONCEPTS } from './lexicon-data';
import { tokenize, withinOneEdit } from './normalize';
import type { Concept, Lexicon } from './types';

export const DEFAULT_LEXICON: Lexicon = {
  version: '1.0.0',
  concepts: ALL_CONCEPTS,
};

export type MatchType = 'exact' | 'synonym' | 'alias' | 'fuzzy';

export interface ConceptMatch {
  concept: Concept;
  matchType: MatchType;
  score: number;
}

const MATCH_SCORE: Record<MatchType, number> = {
  exact: 1.0,
  synonym: 0.95,
  alias: 0.75,
  fuzzy: 0.7,
};

function normalizePhrase(phrase: string): string {
  return tokenize(phrase).join(' ');
}

function addToMap(map: Map<string, Concept[]>, key: string, concept: Concept): void {
  if (!key) return;
  const list = map.get(key);
  if (!list) {
    map.set(key, [concept]);
    return;
  }
  if (!list.some((existing) => existing.id === concept.id)) {
    list.push(concept);
  }
}

export class LexiconIndex {
  readonly byId: ReadonlyMap<string, Concept>;
  readonly maxPhraseLen: number;
  private readonly exactMap = new Map<string, Concept[]>();
  private readonly synonymMap = new Map<string, Concept[]>();
  private readonly aliasMap = new Map<string, Concept[]>();

  constructor(readonly lexicon: Lexicon = DEFAULT_LEXICON) {
    const idMap = new Map<string, Concept>();
    let maxLen = 1;

    const indexSurface = (map: Map<string, Concept[]>, raw: string, concept: Concept) => {
      const normalized = normalizePhrase(raw);
      if (!normalized) return;
      const wordCount = normalized.split(' ').length;
      if (wordCount > maxLen) maxLen = wordCount;
      addToMap(map, normalized, concept);
    };

    for (const concept of lexicon.concepts) {
      if (idMap.has(concept.id)) {
        throw new Error(`Duplicate concept id in lexicon: ${concept.id}`);
      }
      idMap.set(concept.id, concept);

      indexSurface(this.exactMap, concept.canonical, concept);
      if (concept.plural) {
        indexSurface(this.exactMap, concept.plural, concept);
      }
      for (const syn of concept.synonyms) {
        indexSurface(this.synonymMap, syn, concept);
      }
      for (const alias of concept.asrAliases) {
        indexSurface(this.aliasMap, alias, concept);
      }
    }

    this.byId = idMap;
    this.maxPhraseLen = maxLen;
  }

  get(id: string): Concept | undefined {
    return this.byId.get(id);
  }

  /** 按优先级返回某短语（已归一化、空格拼接）的全部可能概念匹配。 */
  lookupPhrase(phrase: string): ConceptMatch[] {
    const matches: ConceptMatch[] = [];
    const seen = new Set<string>();

    const pushAll = (list: readonly Concept[] | undefined, matchType: MatchType) => {
      if (!list) return;
      for (const concept of list) {
        if (seen.has(concept.id)) continue;
        seen.add(concept.id);
        matches.push({ concept, matchType, score: MATCH_SCORE[matchType] });
      }
    };

    pushAll(this.exactMap.get(phrase), 'exact');
    pushAll(this.synonymMap.get(phrase), 'synonym');
    pushAll(this.aliasMap.get(phrase), 'alias');
    return matches;
  }

  /**
   * 仅对长度 ≥ 4 的未命中单词在当前场景词库白名单内做 1 步编辑距离容错，
   * 避免短词或跨场景概念误吸。
   */
  lookupFuzzy(token: string, allowedIds: ReadonlySet<string>): ConceptMatch[] {
    if (token.length < 4 || allowedIds.size === 0) return [];
    const matches: ConceptMatch[] = [];
    const seen = new Set<string>();

    for (const id of allowedIds) {
      const concept = this.byId.get(id);
      if (!concept || seen.has(concept.id)) continue;

      const surfaces = [concept.canonical];
      if (concept.plural) surfaces.push(concept.plural);

      for (const surface of surfaces) {
        if (surface.includes(' ')) continue;
        if (withinOneEdit(token, surface)) {
          seen.add(concept.id);
          matches.push({ concept, matchType: 'fuzzy', score: MATCH_SCORE.fuzzy });
          break;
        }
      }
    }

    return matches;
  }
}

let cachedDefaultIndex: LexiconIndex | undefined;

export function createLexiconIndex(lexicon: Lexicon = DEFAULT_LEXICON): LexiconIndex {
  if (lexicon === DEFAULT_LEXICON) {
    cachedDefaultIndex ??= new LexiconIndex(DEFAULT_LEXICON);
    return cachedDefaultIndex;
  }
  return new LexiconIndex(lexicon);
}
