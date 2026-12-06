// 小镇主图场景（TownScene）：呈现“沉寂薄雾 → 随委托复苏亮起话芽与花朵”的绘本视觉反馈。

import Phaser from 'phaser';
import { FIRST_DISTRICT_QUESTS } from '../../content/quests';
import { THEME_COLORS } from '../theme';
import {
  STAGE_HEIGHT,
  STAGE_STATE_KEY,
  STAGE_WIDTH,
  type PhaserStageState,
  type StageApplier,
  type TownStageState,
} from '../types';

const ART_ASSETS: readonly { key: string; url: string }[] = [
  { key: 'town-meadow', url: './assets/art/town-meadow.png' },
  { key: 'bg-lost-found', url: './assets/art/bg-lost-found.png' },
  { key: 'bg-magic-shop', url: './assets/art/bg-magic-shop.png' },
  { key: 'bg-bakery', url: './assets/art/bg-bakery.png' },
];

const LANDMARK_COORDS: readonly { x: number; y: number }[] = [
  { x: 115, y: 185 },
  { x: 205, y: 165 },
  { x: 315, y: 152 },
  { x: 420, y: 188 },
  { x: 525, y: 158 },
  { x: 630, y: 192 },
  { x: 735, y: 150 },
  { x: 820, y: 195 },
  { x: 895, y: 168 },
];

export class TownScene extends Phaser.Scene implements StageApplier {
  private mistVeil?: Phaser.GameObjects.Rectangle;
  private landmarkContainers: Phaser.GameObjects.Container[] = [];
  private previousRevival = 0;

  constructor() {
    super({ key: 'TownScene' });
  }

  preload(): void {
    for (const asset of ART_ASSETS) {
      if (!this.textures.exists(asset.key)) {
        this.load.image(asset.key, asset.url);
      }
    }
  }

  create(): void {
    this.landmarkContainers = [];

    if (this.textures.exists('town-meadow')) {
      const bg = this.add.image(STAGE_WIDTH / 2, STAGE_HEIGHT / 2, 'town-meadow');
      const scale = Math.max(STAGE_WIDTH / bg.width, STAGE_HEIGHT / bg.height);
      bg.setScale(scale);
    } else {
      this.add.rectangle(STAGE_WIDTH / 2, STAGE_HEIGHT / 2, STAGE_WIDTH, STAGE_HEIGHT, THEME_COLORS.meadowBg);
    }

    // 沉寂薄雾遮罩：0 复苏时呈柔和雾霭，随完成度平滑退散
    this.mistVeil = this.add.rectangle(
      STAGE_WIDTH / 2,
      STAGE_HEIGHT / 2,
      STAGE_WIDTH,
      STAGE_HEIGHT,
      THEME_COLORS.dormantMist,
      0.56,
    );

    // 在小镇 6 个地标位置预置芽苞容器
    for (let i = 0; i < FIRST_DISTRICT_QUESTS.length; i += 1) {
      const coord = LANDMARK_COORDS[i] ?? { x: 140 + i * 130, y: 185 };
      const container = this.add.container(coord.x, coord.y);
      this.landmarkContainers.push(container);
    }

    const initial = this.registry.get(STAGE_STATE_KEY) as PhaserStageState | undefined;
    if (initial && initial.mode === 'town') {
      this.applyTownState(initial);
    } else {
      this.applyTownState({
        mode: 'town',
        completedQuestIds: [],
        revivalRatio: 0,
        totalSprouts: 0,
      });
    }
  }

  applyStageState(state: PhaserStageState): void {
    if (state.mode !== 'town' || !this.sys.isActive()) return;
    this.applyTownState(state);
  }

  private applyTownState(state: TownStageState): void {
    const targetAlpha = Math.max(0, 0.56 * (1 - state.revivalRatio));
    if (this.mistVeil) {
      this.tweens.killTweensOf(this.mistVeil);
      this.tweens.add({
        targets: this.mistVeil,
        alpha: targetAlpha,
        duration: 500,
        ease: 'Sine.easeOut',
      });
    }

    const completedSet = new Set(state.completedQuestIds);
    for (let i = 0; i < FIRST_DISTRICT_QUESTS.length; i += 1) {
      const quest = FIRST_DISTRICT_QUESTS[i];
      const container = this.landmarkContainers[i];
      if (!container) continue;
      container.removeAll(true);
      this.tweens.killTweensOf(container);

      const revived = completedSet.has(quest.questId);
      if (revived) {
        const halo = this.add.circle(0, 0, 22, THEME_COLORS.honeyGold, 0.45);
        const pot = this.add.circle(0, 10, 9, THEME_COLORS.sproutPot);
        const stem = this.add.rectangle(0, -1, 4, 18, THEME_COLORS.sproutStem);
        const leafLeft = this.add.ellipse(-7, -9, 12, 7, 0x74c69d);
        leafLeft.setAngle(-28);
        const leafRight = this.add.ellipse(7, -11, 12, 7, 0x52b788);
        leafRight.setAngle(28);
        const blossom = this.add.circle(0, -15, 5, 0xffd166);
        container.add([halo, pot, stem, leafLeft, leafRight, blossom]);

        this.tweens.add({
          targets: container,
          y: container.y - 4,
          duration: 1300 + i * 110,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      } else {
        const bud = this.add.circle(0, 6, 8, 0x8c9689, 0.85);
        bud.setStrokeStyle(2, 0x626b60);
        const tinyTip = this.add.ellipse(0, -2, 6, 8, 0x9aa596, 0.85);
        container.add([bud, tinyTip]);
      }
    }

    if (state.revivalRatio > this.previousRevival) {
      this.emitRevivalPetals();
    }
    this.previousRevival = state.revivalRatio;
  }

  private emitRevivalPetals(): void {
    const colors = [0xffd166, 0x74c69d, 0xffafcc, 0xffffff];
    for (let i = 0; i < 14; i += 1) {
      const px = Phaser.Math.Between(80, STAGE_WIDTH - 80);
      const py = Phaser.Math.Between(60, STAGE_HEIGHT - 60);
      const petal = this.add.circle(px, py, Phaser.Math.Between(3, 6), colors[i % colors.length], 0.9);
      this.tweens.add({
        targets: petal,
        y: py - Phaser.Math.Between(25, 55),
        alpha: 0,
        duration: 950,
        ease: 'Cubic.easeOut',
        onComplete: () => petal.destroy(),
      });
    }
  }
}
