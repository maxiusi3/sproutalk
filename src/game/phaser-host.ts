// Phaser 3 宿主封装：管理 CANVAS 模式实例、场景切换与状态同步。

import Phaser from 'phaser';
import { QuestScene } from './scenes/quest-scene';
import { TownScene } from './scenes/town-scene';
import {
  STAGE_HEIGHT,
  STAGE_STATE_KEY,
  STAGE_WIDTH,
  type PhaserStageState,
  type StageApplier,
} from './types';

export interface PhaserStageHandle {
  updateState(state: PhaserStageState): void;
  destroy(): void;
}

export function createPhaserStage(container: HTMLElement): PhaserStageHandle {
  const game = new Phaser.Game({
    type: Phaser.CANVAS,
    width: STAGE_WIDTH,
    height: STAGE_HEIGHT,
    parent: container,
    backgroundColor: '#dcead2',
    banner: false,
    scale: {
      mode: Phaser.Scale.WIDTH_CONTROLS_HEIGHT,
      autoCenter: Phaser.Scale.CENTER_HORIZONTALLY,
    },
    scene: [TownScene, QuestScene],
  });

  let currentMode: PhaserStageState['mode'] = 'town';

  function updateState(state: PhaserStageState): void {
    game.registry.set(STAGE_STATE_KEY, state);
    const targetSceneKey = state.mode === 'town' ? 'TownScene' : 'QuestScene';

    if (state.mode !== currentMode) {
      currentMode = state.mode;
      const prevKey = state.mode === 'town' ? 'QuestScene' : 'TownScene';
      if (game.scene.isActive(prevKey)) {
        game.scene.stop(prevKey);
      }
      if (!game.scene.isActive(targetSceneKey)) {
        game.scene.start(targetSceneKey);
      }
      return;
    }

    const active = game.scene.getScene(targetSceneKey) as (Phaser.Scene & Partial<StageApplier>) | null;
    if (active && game.scene.isActive(targetSceneKey) && typeof active.applyStageState === 'function') {
      active.applyStageState(state);
    }
  }

  return {
    updateState,
    destroy: () => {
      game.destroy(true);
    },
  };
}
