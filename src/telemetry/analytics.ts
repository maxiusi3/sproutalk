// 隐私安全的匿名聚合统计（仅记录纯数字计数，严禁包含识别文本、录音或个人身份信息）。

import { resolveBrowserStorage, type StorageLike } from '../storage/progress';

export type TelemetryEventName =
  | 'app_open'
  | 'consent_voice'
  | 'consent_typing_only'
  | 'quest_start'
  | 'quest_complete'
  | 'turn_understood'
  | 'turn_total'
  | 'share_recorded'
  | 'share_triggered'
  | 'wechat_guide_shown';

export interface TelemetrySnapshot {
  schemaVersion: 1;
  counts: Record<TelemetryEventName, number>;
}

export interface TelemetryStore {
  track(event: TelemetryEventName): TelemetrySnapshot;
  getSnapshot(): TelemetrySnapshot;
  buildBeaconPayload(): string;
  flush(endpoint?: string): boolean;
  clear(): void;
}

const EMPTY_COUNTS = (): Record<TelemetryEventName, number> => ({
  app_open: 0,
  consent_voice: 0,
  consent_typing_only: 0,
  quest_start: 0,
  quest_complete: 0,
  turn_understood: 0,
  turn_total: 0,
  share_recorded: 0,
  share_triggered: 0,
  wechat_guide_shown: 0,
});

function readSnapshot(storage: StorageLike, key: string): TelemetrySnapshot {
  try {
    const raw = storage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TelemetrySnapshot>;
      if (parsed && parsed.schemaVersion === 1 && parsed.counts && typeof parsed.counts === 'object') {
        const base = EMPTY_COUNTS();
        for (const k of Object.keys(base) as TelemetryEventName[]) {
          const v = parsed.counts[k];
          if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
            base[k] = Math.floor(v);
          }
        }
        return { schemaVersion: 1, counts: base };
      }
    }
  } catch {
    // JSON 损坏时退回全 0 计数器
  }
  return { schemaVersion: 1, counts: EMPTY_COUNTS() };
}

function writeSnapshot(storage: StorageLike, key: string, snap: TelemetrySnapshot): void {
  try {
    storage.setItem(key, JSON.stringify(snap));
  } catch {
    // 存储受限时忽略
  }
}

export function createTelemetryStore(
  storage: StorageLike = resolveBrowserStorage(),
  storageKey = 'sproutalk_telemetry_v1',
): TelemetryStore {
  let snapshot = readSnapshot(storage, storageKey);

  return {
    track(event: TelemetryEventName): TelemetrySnapshot {
      snapshot = {
        schemaVersion: 1,
        counts: {
          ...snapshot.counts,
          [event]: (snapshot.counts[event] ?? 0) + 1,
        },
      };
      writeSnapshot(storage, storageKey, snapshot);
      return this.getSnapshot();
    },

    getSnapshot(): TelemetrySnapshot {
      return {
        schemaVersion: 1,
        counts: { ...snapshot.counts },
      };
    },

    buildBeaconPayload(): string {
      return JSON.stringify(this.getSnapshot());
    },

    flush(endpoint?: string): boolean {
      if (!endpoint || typeof navigator === 'undefined' || typeof navigator.sendBeacon !== 'function') {
        return false;
      }
      try {
        const blob = new Blob([this.buildBeaconPayload()], { type: 'application/json' });
        return navigator.sendBeacon(endpoint, blob);
      } catch {
        return false;
      }
    },

    clear(): void {
      snapshot = { schemaVersion: 1, counts: EMPTY_COUNTS() };
      try {
        storage.removeItem(storageKey);
      } catch {
        // 忽略清理异常
      }
    },
  };
}
