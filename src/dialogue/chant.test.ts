import { describe, expect, it } from 'vitest';
import { FIRST_DISTRICT_QUESTS, QUEST_APPLE_POTION } from '../content/quests';
import { containsChinese } from '../language/normalize';
import type { StorageLike } from '../storage/progress';
import {
  composeCelebrationChant,
  computeBuddySingAlong,
  createChantUsageStore,
  getQuestChant,
} from './chant';

function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('rhythmic chant & buddy sing-along', () => {
  it('fades buddy sing-along volume from full -> soft -> listen_only as plays increase', () => {
    expect(computeBuddySingAlong(0).mode).toBe('full');
    expect(computeBuddySingAlong(0).buddyVolume).toBe(1);
    expect(computeBuddySingAlong(1).mode).toBe('full');

    expect(computeBuddySingAlong(2).mode).toBe('soft');
    expect(computeBuddySingAlong(2).buddyVolume).toBeGreaterThan(0);
    expect(computeBuddySingAlong(2).buddyVolume).toBeLessThan(1);
    expect(computeBuddySingAlong(3).mode).toBe('soft');

    expect(computeBuddySingAlong(4).mode).toBe('listen_only');
    expect(computeBuddySingAlong(4).buddyVolume).toBe(0);
    expect(containsChinese(computeBuddySingAlong(4).label)).toBe(false);
  });

  it('generates English-only rhythmic chants with a blank prompt for all 9 first-district quests', () => {
    for (const quest of FIRST_DISTRICT_QUESTS) {
      const chant = getQuestChant(quest);
      expect(chant.lines.length).toBeGreaterThanOrEqual(3);
      expect(chant.lines.some((l) => l.isBlankPrompt)).toBe(true);
      expect(containsChinese(chant.blankCue)).toBe(false);
      for (const line of chant.lines) {
        expect(containsChinese(line.text)).toBe(false);
      }
    }

    const appleChant = getQuestChant(QUEST_APPLE_POTION);
    expect(appleChant.lines[1].text).toContain('apples');
  });

  it('composes a celebration chant from the child’s real English phrases and strips Chinese', () => {
    const chant = composeCelebrationChant('lost_and_found_01', 'lost_and_found', [
      'a small red cat',
      'a small red cat',
      '中文不要进去',
      'with a hat',
    ]);
    const joined = chant.lines.map((l) => l.text).join(' ');
    expect(joined).toContain('a small red cat');
    expect(joined).toContain('with a hat');
    expect(containsChinese(joined)).toBe(false);
    // 去重后应有 2 句中间词 + 首尾 2 句 = 4 句
    expect(chant.lines).toHaveLength(4);
  });

  it('persists numeric-only chant usage counts locally', () => {
    const store = createChantUsageStore(memoryStorage());
    expect(store.getPlayCount('magic_shop')).toBe(0);
    expect(store.recordPlay('magic_shop')).toBe(1);
    expect(store.recordPlay('magic_shop')).toBe(2);
    expect(store.recordPlay('lost_and_found')).toBe(1);
    expect(store.getTotalPlays()).toBe(3);

    store.clear();
    expect(store.getTotalPlays()).toBe(0);
  });
});
