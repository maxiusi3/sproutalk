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

/**
 * 复述差异类型（见 GLOSSARY）。第一批只包含居民复述确实会示范正确形式的四种；
 * request-frame / question-frame / offer-frame / politeness 需要先让复述示范对应句式再加入。
 */
export type RecastGapKind = 'plural' | 'article' | 'word-order' | 'with-phrase';

export interface RecastGap {
  kind: RecastGapKind;
  /** 相关概念 ID（供差异账本建键），不含玩家原话。 */
  conceptIds: readonly string[];
  /** 居民复述里示范的正确形式，例如 "three apples"。 */
  target: string;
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
  /** 追问次数（反馈回合之一）。 */
  clarifyCount: number;
  /** 带复述差异的复述回合数（反馈回合之一）。 */
  recastGapTurns: number;
  /** 累计复述差异条数。 */
  recastGapCount: number;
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
  /** 本回合的复述差异；只在单句直接听懂的 describe / request 回合提取，其他回合为空。 */
  gaps: readonly RecastGap[];
  metrics: TurnMetrics;
}
