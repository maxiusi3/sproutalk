// 第一版家长须知同意、开麦兜底与家长算术验证门槛（Parental Gate），遵守 docs/compliance.md 4.3。

import { resolveBrowserStorage, type StorageLike } from '../storage/progress';

export type ConsentMode = 'voice' | 'typing_only';

export interface ConsentRecord {
  version: 1;
  mode: ConsentMode;
  consentedAt: string;
}

export interface ParentalGateChallenge {
  a: number;
  b: number;
  answer: number;
  promptText: string;
}

export interface ConsentStore {
  get(): ConsentRecord | undefined;
  save(mode: ConsentMode): ConsentRecord;
  clear(): void;
}

/** 生成 11–29 的两位数加法验证题，防止低龄儿童误点开启麦克风。 */
export function generateParentalGate(seed = Math.random()): ParentalGateChallenge {
  const s1 = Math.abs(Math.sin(seed * 997 + 1.3));
  const s2 = Math.abs(Math.cos(seed * 733 + 2.7));
  const a = 11 + (Math.floor(s1 * 1000) % 19);
  const b = 12 + (Math.floor(s2 * 1000) % 18);
  return {
    a,
    b,
    answer: a + b,
    promptText: `请家长计算：${a} + ${b} = ?`,
  };
}

export function verifyParentalGate(challenge: ParentalGateChallenge, input: string): boolean {
  const trimmed = input.trim();
  if (!/^\d+$/.test(trimmed)) return false;
  return Number.parseInt(trimmed, 10) === challenge.answer;
}

export function createConsentStore(
  storage: StorageLike = resolveBrowserStorage(),
  storageKey = 'sproutalk_consent_v1',
): ConsentStore {
  function read(): ConsentRecord | undefined {
    try {
      const raw = storage.getItem(storageKey);
      if (!raw) return undefined;
      const parsed = JSON.parse(raw) as Partial<ConsentRecord>;
      if (
        parsed &&
        parsed.version === 1 &&
        (parsed.mode === 'voice' || parsed.mode === 'typing_only') &&
        typeof parsed.consentedAt === 'string'
      ) {
        return parsed as ConsentRecord;
      }
    } catch {
      // JSON 损坏时视为尚未同意
    }
    return undefined;
  }

  return {
    get: read,
    save(mode: ConsentMode): ConsentRecord {
      const next: ConsentRecord = {
        version: 1,
        mode,
        consentedAt: new Date().toISOString(),
      };
      try {
        storage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // 忽略受限存储异常
      }
      return next;
    },
    clear(): void {
      try {
        storage.removeItem(storageKey);
      } catch {
        // 忽略受限存储异常
      }
    },
  };
}
