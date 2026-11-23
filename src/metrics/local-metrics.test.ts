import { describe, expect, it } from 'vitest';
import { LocalMetrics, MAX_EXPORT_COUNT } from './local-metrics';

const context = { input: 'keys' as const, unlockAll: false };

function enabled() {
  const metrics = new LocalMetrics([1, 2, 3, 4, 5]);
  metrics.grant();
  metrics.begin(context);
  return metrics;
}

describe('local-only metrics', () => {
  it('does not collect before separate consent or before a game begins', () => {
    const metrics = new LocalMetrics([1]);
    metrics.begin(context);
    metrics.levelStarted(1);
    metrics.levelCompleted(1);
    metrics.exportObserver()('shared');
    expect(metrics.snapshot()).toBeUndefined();
    metrics.grant();
    metrics.levelStarted(1);
    expect(metrics.snapshot()).toBeUndefined();
  });

  it('records one consented game opening and exports only the explicit context fields', () => {
    const metrics = enabled();
    metrics.begin({ input: 'voice', unlockAll: true });
    expect(metrics.snapshot()).toEqual({
      schemaVersion: 1, scope: 'local-diagnostic', input: 'keys', testData: true, unlockAll: false,
      counts: { consented_game_opened: 1, first_level_started: 0, first_level_completed: 0,
        all_levels_completed: 0, video_download_requested: 0, video_share_handoff: 0 },
      truncated: false,
    });
  });

  it('never copies arbitrary attributes from the caller into a report', () => {
    const metrics = new LocalMetrics([1]);
    metrics.grant();
    const supplied = { input: 'voice' as const, unlockAll: false, transcript: 'private', url: 'private', name: 'private' };
    metrics.begin(supplied);
    expect(JSON.stringify(metrics.snapshot())).not.toContain('private');
    expect(metrics.snapshot()?.testData).toBe(false);
  });

  it('marks voice play with unlock bypass as test data and rejects unknown input categories', () => {
    const metrics = new LocalMetrics([1]);
    metrics.grant();
    // @ts-expect-error runtime boundary also rejects non-whitelisted input
    metrics.begin({ input: 'private transcript', unlockAll: false });
    expect(metrics.snapshot()).toBeUndefined();
    metrics.begin({ input: 'voice', unlockAll: true });
    expect(metrics.snapshot()?.testData).toBe(true);
  });

  it('deduplicates first-level observations and requires an actual start before a completion', () => {
    const metrics = enabled();
    metrics.levelCompleted(1);
    expect(metrics.snapshot()?.counts.first_level_completed).toBe(0);
    for (let i = 0; i < 3; i++) { metrics.levelStarted(1); metrics.levelCompleted(1); }
    expect(metrics.snapshot()?.counts.first_level_started).toBe(1);
    expect(metrics.snapshot()?.counts.first_level_completed).toBe(1);
    expect(metrics.snapshot()?.counts.all_levels_completed).toBe(0);
  });

  it('requires every configured level to be completed in this page, not just the last one', () => {
    const metrics = enabled();
    for (const id of [5, 4, 3, 2]) { metrics.levelStarted(id); metrics.levelCompleted(id); }
    expect(metrics.snapshot()?.counts.all_levels_completed).toBe(0);
    metrics.levelStarted(1);
    metrics.levelCompleted(1);
    metrics.levelCompleted(5);
    expect(metrics.snapshot()?.counts.all_levels_completed).toBe(1);
  });

  it('ignores unknown, non-integer and non-finite level IDs', () => {
    const metrics = enabled();
    for (const id of [0, -1, 99, 1.5, NaN, Infinity]) { metrics.levelStarted(id); metrics.levelCompleted(id); }
    expect(metrics.snapshot()?.counts.first_level_started).toBe(0);
    expect(metrics.snapshot()?.counts.all_levels_completed).toBe(0);
  });

  it('only counts observed download requests and successful system share handoffs', () => {
    const metrics = enabled();
    const report = metrics.exportObserver();
    for (const result of ['cancelled', 'unsupported', 'failed'] as const) report(result);
    expect(metrics.snapshot()?.counts.video_share_handoff).toBe(0);
    report('download-requested');
    report('shared');
    // @ts-expect-error arbitrary event names cannot expand the report schema
    report('video-published');
    expect(metrics.snapshot()?.counts.video_download_requested).toBe(1);
    expect(metrics.snapshot()?.counts.video_share_handoff).toBe(1);
  });

  it('revoke clears everything and stale async callbacks cannot populate a later consent', () => {
    const metrics = enabled();
    const previous = metrics.exportObserver();
    metrics.levelStarted(1);
    metrics.revoke();
    expect(metrics.allowed).toBe(false);
    expect(metrics.snapshot()).toBeUndefined();
    previous('shared');
    metrics.grant();
    metrics.begin(context);
    previous('shared');
    expect(metrics.snapshot()?.counts.video_share_handoff).toBe(0);
    expect(metrics.snapshot()?.counts.first_level_started).toBe(0);
  });

  it('a callback created without consent never becomes active retroactively', () => {
    const metrics = new LocalMetrics([1]);
    const report = metrics.exportObserver();
    metrics.grant();
    metrics.begin(context);
    report('shared');
    expect(metrics.snapshot()?.counts.video_share_handoff).toBe(0);
  });

  it('bounds the counters and discloses truncation instead of growing an event log', () => {
    const metrics = enabled();
    const report = metrics.exportObserver();
    for (let i = 0; i < MAX_EXPORT_COUNT + 5; i++) report('download-requested');
    expect(metrics.snapshot()?.counts.video_download_requested).toBe(MAX_EXPORT_COUNT);
    expect(metrics.snapshot()?.truncated).toBe(true);
  });

  it('snapshots are detached and repeated consent does not reset active counts', () => {
    const metrics = enabled();
    const snapshot = metrics.snapshot()!;
    snapshot.counts.video_share_handoff = 99;
    metrics.grant();
    expect(metrics.snapshot()?.counts.video_share_handoff).toBe(0);
    expect(metrics.snapshot()?.counts.consented_game_opened).toBe(1);
  });
});
