// 纯本地学习进度与“用会”指标持久化（遵守 docs/compliance.md：不存储原音或 PII）。

import type { QuestCompletion } from '../quests/types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface QuestRecord {
  questId: string;
  stars: 1 | 2 | 3;
  bestSprouts: number;
  completions: number;
  lastCompletion: QuestCompletion;
}

export interface AggregateMetrics {
  completedCount: number;
  totalCompletions: number;
  averageUnderstandingRate: number;
  averageWordCount: number;
  independentCompletionRate: number;
  totalNovelCombinations: number;
}

export interface ProgressStore {
  getRecord(questId: string): QuestRecord | undefined;
  getAllRecords(): readonly QuestRecord[];
  recordCompletion(completion: QuestCompletion): QuestRecord;
  getTotalSprouts(): number;
  getRevivalRatio(totalQuests: number): number;
  getAggregateMetrics(): AggregateMetrics;
  clear(): void;
}

interface PersistedShape {
  version: 1;
  records: Record<string, QuestRecord>;
}

function defaultMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, val) => {
      map.set(key, val);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

export function resolveBrowserStorage(): StorageLike {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // 隐私模式可能禁用了 localStorage
  }
  return defaultMemoryStorage();
}

function readRecords(storage: StorageLike, key: string): Record<string, QuestRecord> {
  try {
    const raw = storage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<PersistedShape>;
    if (parsed && parsed.version === 1 && parsed.records && typeof parsed.records === 'object') {
      return { ...parsed.records };
    }
  } catch {
    // JSON 损坏时安全退回空记录
  }
  return {};
}

function writeRecords(storage: StorageLike, key: string, records: Record<string, QuestRecord>): void {
  try {
    const payload: PersistedShape = { version: 1, records };
    storage.setItem(key, JSON.stringify(payload));
  } catch {
    // 存储空间已满或被浏览器限制时静默降级
  }
}

export function createProgressStore(
  storage: StorageLike = resolveBrowserStorage(),
  storageKey = 'sproutalk_progress_v1',
): ProgressStore {
  let records = readRecords(storage, storageKey);

  return {
    getRecord(questId: string): QuestRecord | undefined {
      return records[questId];
    },

    getAllRecords(): readonly QuestRecord[] {
      return Object.values(records);
    },

    recordCompletion(completion: QuestCompletion): QuestRecord {
      const prev = records[completion.questId];
      const next: QuestRecord = {
        questId: completion.questId,
        stars: prev && prev.stars > completion.stars ? prev.stars : completion.stars,
        bestSprouts: Math.max(prev?.bestSprouts ?? 0, completion.totalSprouts),
        completions: (prev?.completions ?? 0) + 1,
        lastCompletion: completion,
      };
      records[completion.questId] = next;
      writeRecords(storage, storageKey, records);
      return next;
    },

    getTotalSprouts(): number {
      return Object.values(records).reduce((sum, r) => sum + r.bestSprouts, 0);
    },

    getRevivalRatio(totalQuests: number): number {
      if (totalQuests <= 0) return 0;
      const done = Object.keys(records).length;
      return Math.min(1, done / totalQuests);
    },

    getAggregateMetrics(): AggregateMetrics {
      const all = Object.values(records);
      if (all.length === 0) {
        return {
          completedCount: 0,
          totalCompletions: 0,
          averageUnderstandingRate: 0,
          averageWordCount: 0,
          independentCompletionRate: 0,
          totalNovelCombinations: 0,
        };
      }
      const totalCompletions = all.reduce((s, r) => s + r.completions, 0);
      const averageUnderstandingRate =
        all.reduce((s, r) => s + r.lastCompletion.summary.understandingRate, 0) / all.length;
      const averageWordCount =
        all.reduce((s, r) => s + r.lastCompletion.summary.averageWordCount, 0) / all.length;
      const independent = all.filter((r) => !r.lastCompletion.summary.usedModelSentence).length;
      const totalNovelCombinations = all.reduce(
        (s, r) => s + r.lastCompletion.summary.novelCombinationCount,
        0,
      );
      return {
        completedCount: all.length,
        totalCompletions,
        averageUnderstandingRate,
        averageWordCount,
        independentCompletionRate: independent / all.length,
        totalNovelCombinations,
      };
    },

    clear(): void {
      records = {};
      try {
        storage.removeItem(storageKey);
      } catch {
        // 忽略清理异常
      }
    },
  };
}
