// Phaser 舞台桥接状态类型：只表达视觉渲染所需状态，不包含语言理解或委托业务规则。

import type { HintLevel } from '../dialogue/types';
import type { GameType } from '../language/types';
import type { QuestViewState, ReactionMood } from '../quests/types';

export const STAGE_STATE_KEY = 'stageState';
export const STAGE_WIDTH = 960;
export const STAGE_HEIGHT = 270;

export interface TownStageState {
  mode: 'town';
  completedQuestIds: readonly string[];
  revivalRatio: number;
  totalSprouts: number;
}

export interface QuestStageState {
  mode: 'quest';
  questId: string;
  gameType: GameType;
  viewState: QuestViewState;
  mood: ReactionMood;
  speakerType: GameType;
  hintLevel: HintLevel;
  totalSprouts: number;
  lastSproutsDelta: number;
  misunderstanding: boolean;
  completed: boolean;
}

export type PhaserStageState = TownStageState | QuestStageState;

export interface StageApplier {
  applyStageState(state: PhaserStageState): void;
}
