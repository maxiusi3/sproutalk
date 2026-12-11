// 韵律唱段（Rhythmic Chant）与伙伴陪唱（Buddy Sing-Along）渐隐引擎：纯 TypeScript，不依赖浏览器。
// 核心原则：唱段用来帮沉默期玩家开口，空位前自然停拍，停拍后由玩家自由选词并交给理解引擎决定剧情结果。

import { createLexiconIndex, type LexiconIndex } from '../language/lexicon';
import { containsChinese } from '../language/normalize';
import type { GameType } from '../language/types';
import type { QuestConfig } from '../quests/types';
import { resolveBrowserStorage, type StorageLike } from '../storage/progress';
import { pluralizeConcept } from './grammar-format';

export type BuddySingAlongMode = 'full' | 'soft' | 'listen_only';

export interface BuddySingAlongConfig {
  mode: BuddySingAlongMode;
  /** 伙伴陪唱相对音量（0–1），随同类型练习次数逐步淡出。 */
  buddyVolume: number;
  /** 舞台上的纯英文状态标签。 */
  label: string;
}

export interface ChantLine {
  text: string;
  beats: number;
  isBlankPrompt?: boolean;
}

export interface RhythmicChant {
  chantId: string;
  gameType: GameType;
  bpm: number;
  lines: readonly ChantLine[];
  /** 停拍后展示在空位上的英文提示（引导玩家自由选词开口）。 */
  blankCue: string;
}

/**
 * 伙伴陪唱渐隐支架：
 * - 第 1–2 次（已玩 0–1 次）：全陪唱（full，音量 1.0）；
 * - 第 3–4 次（已玩 2–3 次）：轻声陪唱（soft，音量 0.55）；
 * - 第 5 次及以上（已玩 ≥ 4 次）：静静拍手倾听（listen_only，音量 0），把舞台交给玩家。
 */
export function computeBuddySingAlong(previousPlays: number): BuddySingAlongConfig {
  const count = Math.max(0, Math.floor(previousPlays));
  if (count < 2) {
    return {
      mode: 'full',
      buddyVolume: 1.0,
      label: 'Baby Buddy sings with you!',
    };
  }
  if (count < 4) {
    return {
      mode: 'soft',
      buddyVolume: 0.55,
      label: 'Baby Buddy hums softly...',
    };
  }
  return {
    mode: 'listen_only',
    buddyVolume: 0,
    label: 'Baby Buddy claps & listens to you!',
  };
}

/** 为具体委托生成带留空停拍的韵律唱段（严格零中文）。 */
export function getQuestChant(
  config: QuestConfig,
  index: LexiconIndex = createLexiconIndex(),
): RhythmicChant {
  if (config.gameType === 'magic_shop') {
    const firstItem = config.recipe[0]?.item;
    const concept = firstItem ? index.get(firstItem) : undefined;
    const itemWord = concept
      ? concept.uncountable
        ? concept.canonical
        : pluralizeConcept(concept)
      : 'magic treats';
    return {
      chantId: `chant_${config.questId}`,
      gameType: 'magic_shop',
      bpm: 96,
      lines: [
        { text: 'Stir, stir, stir the pot!', beats: 4 },
        { text: `Yummy ${itemWord}, nice and hot!`, beats: 4 },
        { text: 'What do you want? Tell me now...', beats: 4, isBlankPrompt: true },
      ],
      blankCue: '[ ? ] Say your order!',
    };
  }

  if (config.gameType === 'lost_and_found') {
    return {
      chantId: `chant_${config.questId}`,
      gameType: 'lost_and_found',
      bpm: 94,
      lines: [
        { text: 'Look, look, where is my pet?', beats: 4 },
        { text: 'Small or big? Color or hat?', beats: 4 },
        { text: 'Tell me what you see! Ready now...', beats: 4, isBlankPrompt: true },
      ],
      blankCue: '[ ? ] Describe the pet!',
    };
  }

  if (config.gameType === 'who_am_i') {
    return {
      chantId: `chant_${config.questId}`,
      gameType: 'who_am_i',
      bpm: 96,
      lines: [
        { text: 'Knock, knock, who is inside?', beats: 4 },
        { text: "Ask a question, don't be shy!", beats: 4 },
        { text: 'Can it? Is it? Ask me now...', beats: 4, isBlankPrompt: true },
      ],
      blankCue: '[ ? ] Ask Yes or No!',
    };
  }

  if (config.gameType === 'lend_a_hand') {
    return {
      chantId: `chant_${config.questId}`,
      gameType: 'lend_a_hand',
      bpm: 94,
      lines: [
        { text: 'Oh dear, oh dear, I need a friend!', beats: 4 },
        { text: 'Check your bag and lend a hand!', beats: 4 },
        { text: 'What can you give me? Tell me now...', beats: 4, isBlankPrompt: true },
      ],
      blankCue: '[ ? ] Offer something!',
    };
  }

  // grand_quest
  return {
    chantId: `chant_${config.questId}`,
    gameType: 'grand_quest',
    bpm: 98,
    lines: [
      { text: 'Stomp, stomp, dragon on the bridge!', beats: 4 },
      { text: 'Talk and help across the ridge!', beats: 4 },
      { text: 'What will you say? Ready now...', beats: 4, isBlankPrompt: true },
    ],
    blankCue: '[ ? ] Talk to the dragon!',
  };
}

/** 用玩家本局真实说出的英文短语合成专属庆祝唱段（最多取 3 句，严格过滤非英文）。 */
export function composeCelebrationChant(
  questId: string,
  gameType: GameType,
  spokenPhrases: readonly string[],
): RhythmicChant {
  const uniqueClean: string[] = [];
  const seen = new Set<string>();

  for (const raw of spokenPhrases) {
    const trimmed = raw.trim().replace(/\s+/g, ' ');
    if (!trimmed || containsChinese(trimmed)) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueClean.push(trimmed);
    if (uniqueClean.length >= 3) break;
  }

  const middleLines: ChantLine[] =
    uniqueClean.length > 0
      ? uniqueClean.map((phrase) => ({
          text: `You said "${phrase}" — hooray!`,
          beats: 4,
        }))
      : [{ text: 'You spoke in English — hooray!', beats: 4 }];

  return {
    chantId: `celebration_${questId}`,
    gameType,
    bpm: 102,
    lines: [
      { text: 'Clap, clap, sprouts are growing tall!', beats: 4 },
      ...middleLines,
      { text: 'Meadow Lane is blooming bright!', beats: 4 },
    ],
    blankCue: 'Sing along together!',
  };
}

export interface ChantUsageStore {
  getPlayCount(gameType: GameType): number;
  recordPlay(gameType: GameType): number;
  getTotalPlays(): number;
  clear(): void;
}

interface PersistedChantUsage {
  version: 1;
  byGameType: Partial<Record<GameType, number>>;
}

/** 仅在本机记录各玩法韵律唱段使用次数（纯数字，绝不存原话），用于伙伴陪唱自动渐隐。 */
export function createChantUsageStore(
  storage: StorageLike = resolveBrowserStorage(),
  storageKey = 'sproutalk_chant_usage_v1',
): ChantUsageStore {
  function read(): Partial<Record<GameType, number>> {
    try {
      const raw = storage.getItem(storageKey);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as Partial<PersistedChantUsage>;
      if (parsed && parsed.version === 1 && parsed.byGameType && typeof parsed.byGameType === 'object') {
        return { ...parsed.byGameType };
      }
    } catch {
      // 忽略损坏数据
    }
    return {};
  }

  function write(byGameType: Partial<Record<GameType, number>>): void {
    try {
      const payload: PersistedChantUsage = { version: 1, byGameType };
      storage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // 忽略受限存储
    }
  }

  return {
    getPlayCount(gameType: GameType): number {
      return read()[gameType] ?? 0;
    },
    recordPlay(gameType: GameType): number {
      const counts = read();
      const next = (counts[gameType] ?? 0) + 1;
      counts[gameType] = next;
      write(counts);
      return next;
    },
    getTotalPlays(): number {
      return Object.values(read()).reduce((sum, n) => sum + (typeof n === 'number' ? n : 0), 0);
    },
    clear(): void {
      try {
        storage.removeItem(storageKey);
      } catch {
        // 忽略受限存储
      }
    },
  };
}
