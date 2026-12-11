// 星级与话芽结算规则，以及委托会话非业务回合通用响应辅助。

import type { DialogueSummary, DialogueTurnOutcome } from '../dialogue/types';
import type { QuestTurnResult, QuestViewState, ReactionMood } from './types';

/**
 * 结算星级（1–3 颗星，绝不阻挡通关）：
 * 只依据提示阶梯的使用级数，误会不降星（误会说明玩家在大胆尝试）：
 * - 3 星：未使用第 3 级示范句且最高提示 ≤ 1 级；
 * - 2 星：未使用第 3 级示范句且最高提示为 2 级；
 * - 1 星：使用过第 3 级示范句或最高提示达到 3 级。
 */
export function computeStars(summary: DialogueSummary): 1 | 2 | 3 {
  if (summary.usedModelSentence || summary.maxHintLevel === 3) {
    return 1;
  }
  if (summary.maxHintLevel <= 1) {
    return 3;
  }
  return 2;
}

/**
 * 话芽奖励规则：
 * - 每次玩家真实开口被听懂（dialogue.kind === 'resolved'，即使触发搞笑误会）长出 1 颗话芽；
 * - 完成普通委托额外奖励 +2 话芽，完成区域大委托额外奖励 +3 话芽。
 */
export function sproutsForTurn(
  dialogueKind: DialogueTurnOutcome['kind'],
  completedNow: boolean,
  isGrandQuest = false,
): number {
  const base = dialogueKind === 'resolved' ? 1 : 0;
  const bonus = completedNow ? (isGrandQuest ? 3 : 2) : 0;
  return base + bonus;
}

export function moodForNonResolved(kind: DialogueTurnOutcome['kind']): ReactionMood {
  if (kind === 'clarify') return 'curious';
  if (kind === 'retry') return 'confused';
  return 'neutral';
}

export function buildNonResolvedTurnResult(
  dialogue: DialogueTurnOutcome,
  totalSprouts: number,
  viewState: QuestViewState,
): QuestTurnResult {
  return {
    status: 'active',
    dialogue,
    residentLine: dialogue.residentLine,
    partnerLine: dialogue.partnerLine,
    mood: moodForNonResolved(dialogue.kind),
    misunderstanding: false,
    sproutsEarned: 0,
    totalSprouts,
    viewState,
  };
}
