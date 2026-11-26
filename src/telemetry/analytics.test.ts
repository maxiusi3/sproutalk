import { describe, expect, it } from 'vitest';
import type { StorageLike } from '../storage/progress';
import { createTelemetryStore } from './analytics';

function memoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

describe('privacy-safe aggregate telemetry', () => {
  it('tracks strictly numeric event counters without storing any text or PII', () => {
    const backing = memoryStorage();
    const store = createTelemetryStore(backing);

    store.track('app_open');
    store.track('quest_start');
    store.track('turn_total');
    store.track('turn_understood');
    store.track('quest_complete');

    const snap = store.getSnapshot();
    expect(snap.schemaVersion).toBe(1);
    expect(snap.counts.app_open).toBe(1);
    expect(snap.counts.quest_start).toBe(1);
    expect(snap.counts.turn_total).toBe(1);
    expect(snap.counts.turn_understood).toBe(1);
    expect(snap.counts.quest_complete).toBe(1);
    expect(Object.keys(snap)).toEqual(['schemaVersion', 'counts']);

    const payload = JSON.parse(store.buildBeaconPayload()) as typeof snap;
    expect(payload.counts.quest_complete).toBe(1);
    expect(store.flush()).toBe(false);

    const reloaded = createTelemetryStore(backing);
    expect(reloaded.getSnapshot().counts.quest_complete).toBe(1);

    reloaded.clear();
    expect(reloaded.getSnapshot().counts.quest_complete).toBe(0);
  });
});
