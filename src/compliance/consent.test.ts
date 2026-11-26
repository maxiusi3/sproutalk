import { describe, expect, it } from 'vitest';
import type { StorageLike } from '../storage/progress';
import { createConsentStore, generateParentalGate, verifyParentalGate } from './consent';

function memoryStorage(initial: Record<string, string> = {}): StorageLike {
  const data = new Map<string, string>(Object.entries(initial));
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

describe('compliance consent & parental gate', () => {
  it('generates and verifies two-digit arithmetic parental gate challenges', () => {
    const gate = generateParentalGate(0.42);
    expect(gate.a).toBeGreaterThanOrEqual(11);
    expect(gate.b).toBeGreaterThanOrEqual(12);
    expect(gate.answer).toBe(gate.a + gate.b);

    expect(verifyParentalGate(gate, String(gate.answer))).toBe(true);
    expect(verifyParentalGate(gate, `  ${gate.answer}  `)).toBe(true);
    expect(verifyParentalGate(gate, String(gate.answer + 1))).toBe(false);
    expect(verifyParentalGate(gate, 'abc')).toBe(false);
    expect(verifyParentalGate(gate, '')).toBe(false);
  });

  it('persists voice or typing_only consent mode and handles corrupted JSON', () => {
    const backing = memoryStorage({ sproutalk_consent_v1: '{invalid' });
    const store = createConsentStore(backing);
    expect(store.get()).toBeUndefined();

    const saved = store.save('typing_only');
    expect(saved.mode).toBe('typing_only');
    expect(createConsentStore(backing).get()?.mode).toBe('typing_only');

    store.save('voice');
    expect(createConsentStore(backing).get()?.mode).toBe('voice');

    store.clear();
    expect(store.get()).toBeUndefined();
  });
});
