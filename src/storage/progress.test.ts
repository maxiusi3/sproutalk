import { describe, expect, it } from 'vitest';
import type { QuestCompletion } from '../quests/types';
import { createProgressStore, type StorageLike } from './progress';

function mockStorage(initial: Record<string, string> = {}): StorageLike {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

function makeCompletion(
  questId: string,
  stars: 1 | 2 | 3,
  totalSprouts: number,
  options: { usedModelSentence?: boolean; novel?: number; rate?: number; words?: number } = {},
): QuestCompletion {
  return {
    questId,
    stars,
    totalSprouts,
    misunderstandings: 0,
    turns: 2,
    summary: {
      understandingRate: options.rate ?? 1,
      averageWordCount: options.words ?? 3.5,
      maxHintLevel: options.usedModelSentence ? 3 : 0,
      usedModelSentence: options.usedModelSentence ?? false,
      novelCombinationCount: options.novel ?? 1,
    },
  };
}

describe('ProgressStore', () => {
  it('records completions, keeps best stars/sprouts, and computes revival & metrics', () => {
    const backing = mockStorage();
    const store = createProgressStore(backing);

    expect(store.getTotalSprouts()).toBe(0);
    expect(store.getRevivalRatio(6)).toBe(0);

    store.recordCompletion(makeCompletion('lost_and_found_01', 2, 4, { usedModelSentence: true, novel: 0, rate: 0.75, words: 2.5 }));
    store.recordCompletion(makeCompletion('lost_and_found_01', 3, 3, { usedModelSentence: false, novel: 2, rate: 1, words: 4 }));
    store.recordCompletion(makeCompletion('magic_shop_01', 3, 5, { usedModelSentence: false, novel: 1, rate: 0.8, words: 3 }));

    const rec1 = store.getRecord('lost_and_found_01');
    expect(rec1?.stars).toBe(3);
    expect(rec1?.bestSprouts).toBe(4);
    expect(rec1?.completions).toBe(2);

    expect(store.getTotalSprouts()).toBe(9);
    expect(store.getRevivalRatio(6)).toBeCloseTo(2 / 6);

    const agg = store.getAggregateMetrics();
    expect(agg.completedCount).toBe(2);
    expect(agg.totalCompletions).toBe(3);
    expect(agg.independentCompletionRate).toBe(1);
    expect(agg.totalNovelCombinations).toBe(3);
    expect(agg.averageUnderstandingRate).toBeCloseTo(0.9);
    expect(agg.averageWordCount).toBeCloseTo(3.5);

    // 新实例可从同一个 storage 恢复数据
    const reloaded = createProgressStore(backing);
    expect(reloaded.getTotalSprouts()).toBe(9);
    expect(reloaded.getRecord('magic_shop_01')?.stars).toBe(3);
  });

  it('recovers gracefully from corrupted JSON and supports clear()', () => {
    const backing = mockStorage({ sproutalk_progress_v1: '{broken-json' });
    const store = createProgressStore(backing);
    expect(store.getAllRecords()).toEqual([]);

    store.recordCompletion(makeCompletion('who_am_i_01', 3, 4));
    expect(store.getTotalSprouts()).toBe(4);

    store.clear();
    expect(store.getAllRecords()).toEqual([]);
    expect(store.getTotalSprouts()).toBe(0);
  });
});
