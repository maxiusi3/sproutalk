// iPad Safari 语音实测的 16 条代表性 1–8 词英文测试语料与自动评估逻辑（复用 src/language/understand.ts）。

import {
  QUEST_APPLE_POTION,
  QUEST_LOST_PET,
  QUEST_MYSTERY_BOX,
  QUEST_SHIVERING_BAKER,
} from '../content/quests';
import { understand } from '../language/understand';
import type { Alternative, GameType, IntentId, SceneGrammar, Understanding } from '../language/types';
import { createQuestSession } from '../quests';
import type { Timeline } from '../speech/browser-recognition';

export interface SpikePrompt {
  id: string;
  questId: string;
  gameType: GameType;
  promptText: string;
  expectedIntent: IntentId;
  expectedSlots: Readonly<Record<string, unknown>>;
  note: string;
}

export interface SpikeAttemptResult {
  prompt: SpikePrompt;
  alternatives: readonly Alternative[];
  bestTranscript: string;
  understanding: Understanding;
  intentMatched: boolean;
  expectedSlotCount: number;
  matchedSlotCount: number;
  passed: boolean;
  fromInterim: boolean;
  error?: string;
  firstResultMs?: number;
  endMs?: number;
  testedAt: string;
}

const SCENE_CACHE: Readonly<Record<string, SceneGrammar>> = {
  [QUEST_LOST_PET.questId]: createQuestSession(QUEST_LOST_PET).scene,
  [QUEST_APPLE_POTION.questId]: createQuestSession(QUEST_APPLE_POTION).scene,
  [QUEST_MYSTERY_BOX.questId]: createQuestSession(QUEST_MYSTERY_BOX).scene,
  [QUEST_SHIVERING_BAKER.questId]: createQuestSession(QUEST_SHIVERING_BAKER).scene,
};

export function sceneForQuest(questId: string): SceneGrammar {
  const scene = SCENE_CACHE[questId];
  if (!scene) throw new Error(`Unknown spike questId: ${questId}`);
  return scene;
}

export const SPIKE_PROMPTS: readonly SpikePrompt[] = [
  // 失物招领（describe）
  {
    id: 'laf_1',
    questId: QUEST_LOST_PET.questId,
    gameType: 'lost_and_found',
    promptText: 'a small red cat',
    expectedIntent: 'describe',
    expectedSlots: { size: 'size:small', color: 'color:red', entity: 'animal:cat' },
    note: '基础形容词 + 宠物短语',
  },
  {
    id: 'laf_2',
    questId: QUEST_LOST_PET.questId,
    gameType: 'lost_and_found',
    promptText: 'It is a red cat with a hat.',
    expectedIntent: 'describe',
    expectedSlots: { color: 'color:red', entity: 'animal:cat', accessories: ['clothing:hat'] },
    note: '完整句 + 配饰介词短语（7 词）',
  },
  {
    id: 'laf_3',
    questId: QUEST_LOST_PET.questId,
    gameType: 'lost_and_found',
    promptText: 'small yellow dog',
    expectedIntent: 'describe',
    expectedSlots: { size: 'size:small', color: 'color:yellow', entity: 'animal:dog' },
    note: '省略冠词 3 词描述',
  },
  {
    id: 'laf_4',
    questId: QUEST_LOST_PET.questId,
    gameType: 'lost_and_found',
    promptText: 'big green frog',
    expectedIntent: 'describe',
    expectedSlots: { size: 'size:big', color: 'color:green', entity: 'animal:frog' },
    note: '爆破音与短元音动物词（frog）',
  },

  // 魔法小卖部（request）
  {
    id: 'shop_1',
    questId: QUEST_APPLE_POTION.questId,
    gameType: 'magic_shop',
    promptText: 'three apples',
    expectedIntent: 'request',
    expectedSlots: { items: [{ item: 'food:apple', quantity: 3 }] },
    note: '核心数词 + 复数物品（测 th 发音与 three/tree 消歧）',
  },
  {
    id: 'shop_2',
    questId: QUEST_APPLE_POTION.questId,
    gameType: 'magic_shop',
    promptText: 'Can I have three apples, please?',
    expectedIntent: 'request',
    expectedSlots: { items: [{ item: 'food:apple', quantity: 3 }] },
    note: '礼貌请求句式（6 词）',
  },
  {
    id: 'shop_3',
    questId: QUEST_APPLE_POTION.questId,
    gameType: 'magic_shop',
    promptText: 'two bananas please',
    expectedIntent: 'request',
    expectedSlots: { items: [{ item: 'food:banana', quantity: 2 }] },
    note: '测 two 与 to/too 同音消歧',
  },
  {
    id: 'shop_4',
    questId: QUEST_APPLE_POTION.questId,
    gameType: 'magic_shop',
    promptText: 'some milk',
    expectedIntent: 'request',
    expectedSlots: { items: [{ item: 'food:milk', quantifier: 'quant:some' }] },
    note: '不可数名词 + 模糊量词',
  },

  // 猜猜我是谁（ask_yes_no / guess）
  {
    id: 'wai_1',
    questId: QUEST_MYSTERY_BOX.questId,
    gameType: 'who_am_i',
    promptText: 'Is it green?',
    expectedIntent: 'ask_yes_no',
    expectedSlots: { color: 'color:green' },
    note: 'Be 一般疑问句',
  },
  {
    id: 'wai_2',
    questId: QUEST_MYSTERY_BOX.questId,
    gameType: 'who_am_i',
    promptText: 'Can it swim?',
    expectedIntent: 'ask_yes_no',
    expectedSlots: { abilities: ['ability:swim'] },
    note: 'Can 能力一般疑问句',
  },
  {
    id: 'wai_3',
    questId: QUEST_MYSTERY_BOX.questId,
    gameType: 'who_am_i',
    promptText: 'Does it have big ears?',
    expectedIntent: 'ask_yes_no',
    expectedSlots: { features: ['feat:big_ears'] },
    note: 'Does it have 特征短语（5 词）',
  },
  {
    id: 'wai_4',
    questId: QUEST_MYSTERY_BOX.questId,
    gameType: 'who_am_i',
    promptText: 'It is a frog!',
    expectedIntent: 'guess',
    expectedSlots: { species: 'animal:frog' },
    note: '最终猜测（区别于一般疑问句）',
  },

  // 帮帮忙（offer）
  {
    id: 'lah_1',
    questId: QUEST_SHIVERING_BAKER.questId,
    gameType: 'lend_a_hand',
    promptText: 'a scarf',
    expectedIntent: 'offer',
    expectedSlots: { item: 'clothing:scarf' },
    note: '单词级递送（测 scarf 识别）',
  },
  {
    id: 'lah_2',
    questId: QUEST_SHIVERING_BAKER.questId,
    gameType: 'lend_a_hand',
    promptText: 'Here is a coat.',
    expectedIntent: 'offer',
    expectedSlots: { item: 'clothing:coat' },
    note: 'Here is 递送（测 coat 与 cute 误识别区分）',
  },
  {
    id: 'lah_3',
    questId: QUEST_SHIVERING_BAKER.questId,
    gameType: 'lend_a_hand',
    promptText: 'Have some soup!',
    expectedIntent: 'offer',
    expectedSlots: { item: 'food:soup' },
    note: '测 soup 与 soap 近音区分',
  },
  {
    id: 'lah_4',
    questId: QUEST_SHIVERING_BAKER.questId,
    gameType: 'lend_a_hand',
    promptText: 'Here is ice cream.',
    expectedIntent: 'offer',
    expectedSlots: { item: 'food:ice_cream' },
    note: '双词复合名词（搞笑误会触发句）',
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function itemEntryMatches(expected: Record<string, unknown>, actual: unknown): boolean {
  if (!isRecord(actual)) return false;
  return Object.entries(expected).every(([k, v]) => actual[k] === v);
}

function slotMatches(expected: unknown, actual: unknown): boolean {
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) return false;
    return expected.every((expItem) =>
      isRecord(expItem)
        ? actual.some((actItem) => itemEntryMatches(expItem, actItem))
        : actual.includes(expItem),
    );
  }
  if (isRecord(expected)) {
    return itemEntryMatches(expected, actual);
  }
  return expected === actual;
}

/** 统计预期词槽的逐项召回情况，并在理解引擎理解基础上评估是否达标。 */
export function evaluateSpikeAttempt(
  prompt: SpikePrompt,
  alternatives: readonly Alternative[],
  timeline: Timeline = {},
  options: { fromInterim?: boolean; error?: string; testedAt?: string } = {},
): SpikeAttemptResult {
  const scene = sceneForQuest(prompt.questId);
  const understanding = understand(alternatives, scene);
  const actualSlots = understanding.slots ?? {};
  const entries = Object.entries(prompt.expectedSlots);
  const expectedSlotCount = entries.length;
  const matchedSlotCount = entries.filter(([key, val]) => slotMatches(val, actualSlots[key])).length;
  const intentMatched = understanding.intent === prompt.expectedIntent;
  const passed =
    understanding.result === 'understood' &&
    intentMatched &&
    matchedSlotCount === expectedSlotCount;

  return {
    prompt,
    alternatives: alternatives.map((a) => ({ ...a })),
    bestTranscript: alternatives[0]?.transcript ?? '',
    understanding,
    intentMatched,
    expectedSlotCount,
    matchedSlotCount,
    passed,
    fromInterim: options.fromInterim ?? false,
    error: options.error,
    firstResultMs: timeline.firstResult,
    endMs: timeline.end,
    testedAt: options.testedAt ?? new Date().toISOString(),
  };
}
