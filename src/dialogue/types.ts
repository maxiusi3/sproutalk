// 对话状态机、追问上下文、提示阶梯与“用会”学习指标类型定义。

import type { IntentId, Understanding } from '../language/types';

export type HintLevel = 0 | 1 | 2 | 3;

export interface HintState {
  level: HintLevel;
  visualCueId?: string;
  keywords?: readonly string[];
  modelSentence?: string;
  usedModelSentence: boolean;
}

export interface PendingClarification {
  intent: IntentId;
  accumulatedSlots: Readonly<Record<string, unknown>>;
  missingSlots: readonly string[];
}

export interface TurnMetrics {
  totalTurns: number;
  understoodTurns: number;
  partialTurns: number;
  unknownTurns: number;
  silenceTurns: number;
  /** 每次有效表达（understood 或 partial）的英文词数。 */
  validWordCounts: readonly number[];
  maxHintLevel: HintLevel;
  usedModelSentence: boolean;
  novelCombinationCount: number;
}

export interface DialogueSummary {
  /** 非沉默回合中被听懂（或经追问解决）的比例，无非沉默回合时为 0。 */
  understandingRate: number;
  /** 有效表达的平均英文词数。 */
  averageWordCount: number;
  maxHintLevel: HintLevel;
  usedModelSentence: boolean;
  novelCombinationCount: number;
}

export type DialogueOutcomeKind = 'resolved' | 'clarify' | 'universal' | 'retry';

export interface DialogueTurnOutcome {
  kind: DialogueOutcomeKind;
  understanding: Understanding;
  intent?: IntentId;
  mergedSlots: Readonly<Record<string, unknown>>;
  recast?: string;
  /** 居民英文台词（严格零中文）。 */
  residentLine: string;
  /** 伙伴英文引导台词（如非英语引导或第 3 级示范句，严格零中文）。 */
  partnerLine?: string;
  hint: HintState;
  isNovelCombination: boolean;
  metrics: TurnMetrics;
}
