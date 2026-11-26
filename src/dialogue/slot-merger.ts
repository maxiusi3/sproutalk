// 多轮词槽合并与跨轮修改/自我纠正处理。

import type { IntentId, SceneGrammar, Understanding } from '../language/types';
import type { PendingClarification } from './types';

function mergeStringArrays(existing: unknown, incoming: unknown): string[] | undefined {
  const a = Array.isArray(existing) ? existing.filter((x): x is string => typeof x === 'string') : [];
  const b = Array.isArray(incoming) ? incoming.filter((x): x is string => typeof x === 'string') : [];
  const merged = [...new Set([...a, ...b])];
  return merged.length > 0 ? merged : undefined;
}

export interface MergeResult {
  resolved: boolean;
  intent: IntentId;
  slots: Record<string, unknown>;
  missingSlots: string[];
}

function mergeDescribeSlots(
  accumulated: Readonly<Record<string, unknown>>,
  incoming: Understanding,
  scene: SceneGrammar,
): MergeResult {
  const next: Record<string, unknown> = { ...accumulated };
  const inc = incoming.slots;

  if (typeof inc.entity === 'string') next.entity = inc.entity;
  if (typeof inc.color === 'string') {
    next.color = inc.color;
    if (incoming.intent === 'self_correct') {
      delete next.colors;
    }
  }
  if (Array.isArray(inc.colors)) {
    next.colors = inc.colors;
  }
  if (typeof inc.size === 'string') next.size = inc.size;
  if (typeof inc.comparativeSize === 'string') next.comparativeSize = inc.comparativeSize;
  if (typeof inc.shape === 'string') next.shape = inc.shape;
  if (typeof inc.quantity === 'number') next.quantity = inc.quantity;

  const acc = mergeStringArrays(next.accessories, inc.accessories);
  if (acc) next.accessories = acc;
  const feat = mergeStringArrays(next.features, inc.features);
  if (feat) next.features = feat;
  const exColors = mergeStringArrays(next.excludedColors, inc.excludedColors);
  if (exColors) next.excludedColors = exColors;
  const exSizes = mergeStringArrays(next.excludedSizes, inc.excludedSizes);
  if (exSizes) next.excludedSizes = exSizes;
  const exAcc = mergeStringArrays(next.excludedAccessories, inc.excludedAccessories);
  if (exAcc) next.excludedAccessories = exAcc;

  if (typeof next.entity !== 'string') {
    return { resolved: false, intent: 'describe', slots: next, missingSlots: ['entity'] };
  }

  const hasAttr =
    typeof next.color === 'string' ||
    Array.isArray(next.colors) ||
    typeof next.size === 'string' ||
    typeof next.comparativeSize === 'string' ||
    typeof next.shape === 'string' ||
    Array.isArray(next.accessories) ||
    Array.isArray(next.features);

  const sameEntityCount = (scene.candidates ?? []).filter((c) => c.entity === next.entity).length;
  if (!hasAttr && sameEntityCount > 1) {
    return { resolved: false, intent: 'describe', slots: next, missingSlots: ['attribute'] };
  }

  return { resolved: true, intent: 'describe', slots: next, missingSlots: [] };
}

function mergeRequestSlots(
  pending: PendingClarification,
  incoming: Understanding,
): MergeResult {
  const inc = incoming.slots;
  const accItems = Array.isArray(pending.accumulatedSlots.items)
    ? (pending.accumulatedSlots.items as Readonly<Record<string, unknown>>[]).map((item) => ({ ...item }))
    : [];

  // 情况 1：上一轮有物品缺数量（"Apples, please." → 本轮 "three" / "some"）
  if (pending.missingSlots.includes('quantity') && accItems.length > 0) {
    if (typeof inc.quantity === 'number') {
      accItems[0].quantity = inc.quantity;
      return { resolved: true, intent: 'request', slots: { items: accItems }, missingSlots: [] };
    }
    if (typeof inc.quantifier === 'string') {
      accItems[0].quantifier = inc.quantifier;
      return { resolved: true, intent: 'request', slots: { items: accItems }, missingSlots: [] };
    }
    if (Array.isArray(inc.items) && inc.items.length > 0) {
      return { resolved: incoming.result === 'understood', intent: 'request', slots: { ...inc }, missingSlots: incoming.missingSlots ? [...incoming.missingSlots] : [] };
    }
  }

  // 情况 2：上一轮有数量缺物品（"Three, please." → 本轮 "apples"）
  if (pending.missingSlots.includes('item')) {
    const incItems = Array.isArray(inc.items)
      ? (inc.items as Readonly<Record<string, unknown>>[]).map((item) => ({ ...item }))
      : [];

    if (incItems.length > 0) {
      const target = incItems[0];
      if (target.quantity === undefined && typeof pending.accumulatedSlots.quantity === 'number') {
        target.quantity = pending.accumulatedSlots.quantity;
      }
      if (target.quantifier === undefined && typeof pending.accumulatedSlots.quantifier === 'string') {
        target.quantifier = pending.accumulatedSlots.quantifier;
      }
      if (target.color === undefined && typeof pending.accumulatedSlots.color === 'string') {
        target.color = pending.accumulatedSlots.color;
      }
      if (target.quantity !== undefined || target.quantifier !== undefined) {
        return { resolved: true, intent: 'request', slots: { items: incItems }, missingSlots: [] };
      }
      return { resolved: false, intent: 'request', slots: { items: incItems }, missingSlots: ['quantity'] };
    }
  }

  return {
    resolved: false,
    intent: 'request',
    slots: { ...pending.accumulatedSlots },
    missingSlots: [...pending.missingSlots],
  };
}

function mergeOfferSlots(
  pending: PendingClarification,
  incoming: Understanding,
): MergeResult {
  const inc = incoming.slots;
  const next: Record<string, unknown> = { ...pending.accumulatedSlots };

  // 1. 确认 "I want a scarf" → "Yes"
  if (pending.missingSlots.includes('confirm_offer')) {
    if (incoming.intent === 'affirm') {
      return { resolved: true, intent: 'offer', slots: next, missingSlots: [] };
    }
    if (typeof inc.item === 'string') {
      return { resolved: true, intent: 'offer', slots: { ...inc }, missingSlots: [] };
    }
    return { resolved: false, intent: 'offer', slots: next, missingSlots: [...pending.missingSlots] };
  }

  // 2. 缺 item，新回合给出了物品
  if (typeof inc.item === 'string') {
    const merged: Record<string, unknown> = { ...next, ...inc };
    return { resolved: true, intent: 'offer', slots: merged, missingSlots: [] };
  }

  return { resolved: false, intent: 'offer', slots: next, missingSlots: [...pending.missingSlots] };
}

/** 将追问中的已有词槽与新一轮理解结果合并，返回是否已补全。 */
export function mergePendingSlots(
  pending: PendingClarification,
  incoming: Understanding,
  scene: SceneGrammar,
): MergeResult {
  if (pending.intent === 'describe' || pending.intent === 'refine') {
    return mergeDescribeSlots(pending.accumulatedSlots, incoming, scene);
  }
  if (pending.intent === 'request') {
    return mergeRequestSlots(pending, incoming);
  }
  if (pending.intent === 'offer') {
    return mergeOfferSlots(pending, incoming);
  }
  return {
    resolved: incoming.result === 'understood',
    intent: incoming.intent ?? pending.intent,
    slots: { ...pending.accumulatedSlots, ...incoming.slots },
    missingSlots: incoming.missingSlots ? [...incoming.missingSlots] : [],
  };
}

/**
 * 当刚完成一轮业务回合，玩家接着说出跨轮修改（"one more", "make it five"）
 * 或自我纠正（"No, I mean blue"）时，基于上轮已提交词槽生成更新后的完整词槽。
 */
export function applyModification(
  lastIntent: IntentId,
  lastSlots: Readonly<Record<string, unknown>>,
  incoming: Understanding,
): { intent: IntentId; slots: Record<string, unknown> } | undefined {
  if (incoming.intent === 'modify_request' && lastIntent === 'request') {
    const rawItems = Array.isArray(lastSlots.items)
      ? (lastSlots.items as Readonly<Record<string, unknown>>[]).map((item) => ({ ...item }))
      : [];
    if (rawItems.length === 0) return undefined;

    const targetItemId = typeof incoming.slots.item === 'string' ? incoming.slots.item : undefined;
    const target = (targetItemId ? rawItems.find((i) => i.item === targetItemId) : undefined) ?? rawItems[0];

    if (typeof incoming.slots.delta === 'number') {
      const baseQty = typeof target.quantity === 'number' ? target.quantity : 1;
      target.quantity = Math.max(1, baseQty + incoming.slots.delta);
      return { intent: 'request', slots: { items: rawItems } };
    }
    if (typeof incoming.slots.quantity === 'number') {
      target.quantity = Math.max(1, incoming.slots.quantity);
      return { intent: 'request', slots: { items: rawItems } };
    }
  }

  if (incoming.intent === 'self_correct' && (lastIntent === 'describe' || lastIntent === 'offer')) {
    const next: Record<string, unknown> = { ...lastSlots };
    if (typeof incoming.slots.color === 'string') {
      next.color = incoming.slots.color;
      delete next.colors;
    }
    if (typeof incoming.slots.size === 'string') next.size = incoming.slots.size;
    if (typeof incoming.slots.entity === 'string') next.entity = incoming.slots.entity;
    if (typeof incoming.slots.quantity === 'number') next.quantity = incoming.slots.quantity;
    return { intent: lastIntent, slots: next };
  }

  return undefined;
}
