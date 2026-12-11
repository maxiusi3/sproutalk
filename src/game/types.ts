/**
 * [INPUT]: 依赖 src/dialogue/types 的 HintLevel、src/language/types 的 GameType 与 src/quests/types 的视图状态类型
 * [OUTPUT]: 导出 STAGE_WIDTH、STAGE_HEIGHT、TownStageState、QuestStageState、GalleryStageState、StageState、StageVisualMetrics 与 StageHandle
 * [POS]: src/game 的舞台契约定义，解耦主控编排器（app.ts）与 Canvas2D 绘本舞台实现（stage/canvas-stage.ts）
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import type { HintLevel } from '../dialogue/types';
import type { GameType } from '../language/types';
import type { QuestViewState, ReactionMood } from '../quests/types';

export const STAGE_WIDTH = 960;
export const STAGE_HEIGHT = 270;

export interface TownStageState {
  readonly mode: 'town';
  readonly completedQuestIds: readonly string[];
  readonly revivalRatio: number;
  readonly totalSprouts: number;
}

export interface QuestStageState {
  readonly mode: 'quest';
  readonly questId: string;
  readonly gameType: GameType;
  readonly viewState: QuestViewState;
  readonly mood: ReactionMood;
  readonly speakerType: GameType;
  readonly hintLevel: HintLevel;
  readonly totalSprouts: number;
  readonly lastSproutsDelta: number;
  readonly misunderstanding: boolean;
  readonly completed: boolean;
}

export interface GalleryStageState {
  readonly mode: 'gallery';
}

export type StageState = TownStageState | QuestStageState | GalleryStageState;

export interface StageVisualMetrics {
  readonly backend: 'canvas2d';
  readonly mode: StageState['mode'];
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  readonly depthLayers: number;
  readonly boundTextures: number;
  readonly heroScreenSizePx: number;
  readonly focalSubjectSizePx: number;
  readonly actorSubparts: number;
  readonly rawPrimitiveActors: number;
  readonly reducedMotion: boolean;
  readonly activeParticles: number;
  readonly frameTimeSec: number;
}

export interface StageHandle {
  updateState(state: StageState): void;
  step(dtSec: number): void;
  getVisualMetrics(): StageVisualMetrics;
  getCanvas(): HTMLCanvasElement;
  destroy(): void;
}
