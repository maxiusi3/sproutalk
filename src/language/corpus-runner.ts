// 语料回归测试运行器：解析 corpus/*.jsonl 并校验场景语法理解引擎输出。

import { createLexiconIndex, DEFAULT_LEXICON, type LexiconIndex } from './lexicon';
import type { IntentId, Lexicon, SceneGrammar, Understander, Understanding, UnderstandingResult } from './types';
import { RuleBasedUnderstander } from './understand';

export interface CorpusExpect {
  result: UnderstandingResult;
  intent?: IntentId;
  slots?: Readonly<Record<string, unknown>>;
  missingSlots?: readonly string[];
  unknownReason?: 'non_english' | 'out_of_scope' | 'low_confidence';
  novelCombination?: boolean;
}

export interface CorpusEntry {
  scene: string;
  heard: readonly string[];
  expect: CorpusExpect;
}

export interface CorpusFailure {
  index: number;
  entry: CorpusEntry;
  actual: Understanding;
  reasons: string[];
}

export interface CorpusReport {
  total: number;
  passed: number;
  failures: CorpusFailure[];
}

export function parseCorpusJsonl(raw: string): CorpusEntry[] {
  const entries: CorpusEntry[] = [];
  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const parsed = JSON.parse(trimmed) as CorpusEntry;
    if (!parsed.scene || !Array.isArray(parsed.heard) || !parsed.expect) {
      throw new Error(`Invalid corpus entry at line ${i + 1}: ${trimmed}`);
    }
    entries.push(parsed);
  }
  return entries;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function matchValue(actual: unknown, expected: unknown, path: string, diffs: string[]): void {
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) {
      diffs.push(`${path}: expected array ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
      return;
    }
    if (actual.length < expected.length) {
      diffs.push(`${path}: expected at least ${expected.length} item(s), got ${JSON.stringify(actual)}`);
      return;
    }
    for (let i = 0; i < expected.length; i++) {
      matchValue(actual[i], expected[i], `${path}[${i}]`, diffs);
    }
    return;
  }

  if (isPlainObject(expected)) {
    if (!isPlainObject(actual)) {
      diffs.push(`${path}: expected object ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
      return;
    }
    for (const [k, v] of Object.entries(expected)) {
      matchValue(actual[k], v, `${path}.${k}`, diffs);
    }
    return;
  }

  if (actual !== expected) {
    diffs.push(`${path}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

export function matchExpectedSlots(
  actual: Readonly<Record<string, unknown>>,
  expected: Readonly<Record<string, unknown>>,
): string[] {
  const diffs: string[] = [];
  matchValue(actual, expected, 'slots', diffs);
  return diffs;
}

export function runCorpusSuite(
  entries: readonly CorpusEntry[],
  scenes: Readonly<Record<string, SceneGrammar>>,
  understander: Understander = new RuleBasedUnderstander(DEFAULT_LEXICON as Lexicon),
): CorpusReport {
  const failures: CorpusFailure[] = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const scene = scenes[entry.scene];
    if (!scene) {
      throw new Error(`Unknown scene "${entry.scene}" in corpus entry #${i}`);
    }

    const alternatives = entry.heard.map((transcript, idx) => ({
      transcript,
      confidence: Math.max(0.5, 1 - idx * 0.1),
    }));
    const actual = understander.understand(alternatives, scene);
    const reasons: string[] = [];

    if (actual.result !== entry.expect.result) {
      reasons.push(`result: expected ${entry.expect.result}, got ${actual.result}`);
    }
    if (entry.expect.intent !== undefined && actual.intent !== entry.expect.intent) {
      reasons.push(`intent: expected ${entry.expect.intent}, got ${actual.intent ?? 'undefined'}`);
    }
    if (entry.expect.unknownReason !== undefined && actual.unknownReason !== entry.expect.unknownReason) {
      reasons.push(`unknownReason: expected ${entry.expect.unknownReason}, got ${actual.unknownReason ?? 'undefined'}`);
    }
    if (entry.expect.missingSlots !== undefined) {
      matchValue(actual.missingSlots, entry.expect.missingSlots, 'missingSlots', reasons);
    }
    if (entry.expect.novelCombination !== undefined && actual.novelCombination !== entry.expect.novelCombination) {
      reasons.push(`novelCombination: expected ${String(entry.expect.novelCombination)}, got ${String(actual.novelCombination)}`);
    }
    if (entry.expect.slots !== undefined) {
      reasons.push(...matchExpectedSlots(actual.slots, entry.expect.slots));
    }

    if (reasons.length > 0) {
      failures.push({ index: i, entry, actual, reasons });
    }
  }

  return {
    total: entries.length,
    passed: entries.length - failures.length,
    failures,
  };
}

function collectConceptStrings(value: unknown, out: string[]): void {
  if (typeof value === 'string') {
    if (/^[a-z_]+:[a-z0-9_]+$/.test(value)) {
      out.push(value);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectConceptStrings(item, out);
    return;
  }
  if (value && typeof value === 'object') {
    for (const v of Object.values(value as Record<string, unknown>)) {
      collectConceptStrings(v, out);
    }
  }
}

/** 收集场景定义（vocabulary、selectedItem、candidates）及语料期望词槽中引用的全部概念 ID，校验其在词库中是否存在。 */
export function findUnknownLexiconIds(
  scenes: Readonly<Record<string, SceneGrammar>> | readonly SceneGrammar[],
  entries: readonly CorpusEntry[] = [],
  index: LexiconIndex = createLexiconIndex(DEFAULT_LEXICON),
): string[] {
  const ids: string[] = [];
  const sceneList = Array.isArray(scenes) ? scenes : Object.values(scenes);

  for (const scene of sceneList) {
    ids.push(...scene.vocabulary);
    if (scene.selectedItem) ids.push(scene.selectedItem);
    for (const cand of scene.candidates ?? []) {
      collectConceptStrings(cand, ids);
    }
  }
  for (const entry of entries) {
    if (entry.expect.slots) {
      collectConceptStrings(entry.expect.slots, ids);
    }
  }

  return [...new Set(ids)].filter((id) => !index.get(id));
}
