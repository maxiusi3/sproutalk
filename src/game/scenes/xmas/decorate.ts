import Phaser from 'phaser';
import type { PromptEvent, PromptItem } from '../../../xmas/prompt-sim';
import { gameAudio } from '../../audio';
import { label, W } from '../../ui';
import { xmasArtImage } from '../../xmas-art';
import { PromptScene } from './prompt-scene';
import { burstSparkles, flyWithTrail, launchConfetti } from './vfx';

const HIDE_SPOTS: readonly { x: number; y: number }[] = [
  { x: 136, y: 308 },
  { x: 795, y: 225 },
  { x: 242, y: 435 },
  { x: 638, y: 255 },
  { x: 102, y: 418 },
  { x: 930, y: 392 },
  { x: 665, y: 422 },
];

const TREE_SLOTS: readonly { x: number; y: number }[] = [
  { x: 322, y: 344 },
  { x: 442, y: 344 },
  { x: 340, y: 272 },
  { x: 424, y: 272 },
  { x: 358, y: 202 },
  { x: 408, y: 202 },
  { x: 383, y: 102 },
];

const LIGHT_COLORS = [0xffd84a, 0xff5a6e, 0x63e2ff, 0x92f2a1] as const;

const FAIRY_LIGHTS: readonly { x: number; y: number }[] = [
  { x: 368, y: 155 }, { x: 398, y: 162 },
  { x: 348, y: 190 }, { x: 383, y: 196 }, { x: 416, y: 192 },
  { x: 325, y: 235 }, { x: 362, y: 242 }, { x: 402, y: 242 }, { x: 436, y: 234 },
  { x: 305, y: 292 }, { x: 346, y: 302 }, { x: 390, y: 304 }, { x: 432, y: 298 }, { x: 462, y: 288 },
  { x: 286, y: 362 }, { x: 336, y: 372 }, { x: 426, y: 372 }, { x: 472, y: 360 },
];

export class XmasDecorateScene extends PromptScene {
  private slotRings: Phaser.GameObjects.Arc[] = [];
  private hiddenOrnaments: Phaser.GameObjects.Text[] = [];
  private placedOrnaments: Phaser.GameObjects.Text[] = [];
  private fairyBulbs: Phaser.GameObjects.Arc[] = [];
  private litBulbs = 0;
  private spotlight!: Phaser.GameObjects.Container;
  private spotPulse?: Phaser.Tweens.Tween;
  private treeGlow!: Phaser.GameObjects.Arc;

  constructor() {
    super('xmas-decorate');
  }

  protected buildStage(): void {
    this.slotRings = [];
    this.hiddenOrnaments = [];
    this.placedOrnaments = [];
    this.fairyBulbs = [];
    this.litBulbs = 0;

    const bg = xmasArtImage(this, 'xmas-bg-tree', W);
    if (bg) {
      bg.setPosition(W / 2, 298).setDisplaySize(1024, 430).setDepth(-25);
    } else {
      // 回退手绘雪松广场
      this.add.ellipse(383, 446, 330, 46, 0xe8f4ff, 0.35);
      this.add.rectangle(383, 412, 46, 56, 0x7d4c29);
      this.add.triangle(383, 345, 0, 140, 145, 0, 290, 140, 0x1a6b41);
      this.add.triangle(383, 266, 0, 128, 115, 0, 230, 128, 0x228250);
      this.add.triangle(383, 192, 0, 114, 78, 0, 156, 114, 0x2a9c5f);
    }

    this.treeGlow = this.add.circle(383, 268, 185, 0xffd84a, 0).setDepth(1);

    // 树枝上的可点亮彩灯串
    FAIRY_LIGHTS.forEach((pt) => {
      const bulb = this.add.circle(pt.x, pt.y, 4.5, 0x2e456e, 0.45).setDepth(3);
      this.fairyBulbs.push(bulb);
    });

    // 树上 7 个挂饰空位光环
    for (let i = 0; i < TREE_SLOTS.length; i++) {
      const { x, y } = TREE_SLOTS[i];
      const ring = this.add.circle(x, y, i === TREE_SLOTS.length - 1 ? 24 : 16, 0xfff8d6, 0.08)
        .setStrokeStyle(2, 0xffd84a, i === TREE_SLOTS.length - 1 ? 0.8 : 0.38)
        .setDepth(2);
      this.slotRings.push(ring);
    }

    // 在广场 7 个角落摆放待寻找的圣诞挂饰
    this.sim.level.prompts.forEach((item, i) => {
      if (i >= HIDE_SPOTS.length) return;
      const spot = HIDE_SPOTS[i];
      const orn = label(this, spot.x, spot.y, item.emoji, i === 6 ? 48 : 38)
        .setOrigin(0.5)
        .setAlpha(0.84)
        .setScale(0.82)
        .setDepth(5);
      this.hiddenOrnaments.push(orn);
    });

    // 星光探照聚光圈
    const halo = this.add.circle(0, 0, 38, 0xffd84a, 0.22).setStrokeStyle(3, 0xffd84a, 0.92);
    const hint = label(this, 0, -48, '🔍 找到了！', 16, '#ffd84a', true).setOrigin(0.5).setStroke('#07122b', 4);
    this.spotlight = this.add.container(HIDE_SPOTS[0].x, HIDE_SPOTS[0].y, [halo, hint]).setDepth(4);
    this.focusOrnament(0);
  }

  protected onState(state: 'cue' | 'demo' | 'listen' | 'feedback', _item: PromptItem): void {
    if (state !== 'feedback') {
      this.focusOrnament(this.sim.index);
    }
  }

  protected onEvent(event: PromptEvent): void {
    if (event.type === 'success') {
      const idx = event.index;
      if (idx < HIDE_SPOTS.length) {
        const slot = TREE_SLOTS[idx] ?? TREE_SLOTS[TREE_SLOTS.length - 1];
        const orn = this.hiddenOrnaments[idx];
        this.slotRings[idx]?.setStrokeStyle(2, 0xffd84a, 0.95);
        gameAudio.playXmas('giftPop');

        if (orn) {
          orn.setAlpha(1).setScale(idx === TREE_SLOTS.length - 1 ? 1.15 : 1.02).setDepth(7);
          this.placedOrnaments.push(orn);
          flyWithTrail(this, orn, slot.x, slot.y, 520, 0xffd84a, () => {
            burstSparkles(this, slot.x, slot.y, 0xffd84a, 14, 64);
            this.igniteLights(idx === TREE_SLOTS.length - 1 ? FAIRY_LIGHTS.length : Math.min(FAIRY_LIGHTS.length, this.litBulbs + 3));
            if (idx === TREE_SLOTS.length - 1) this.lightUpTree();
          });
        }
        if (idx + 1 < HIDE_SPOTS.length) {
          this.focusOrnament(idx + 1);
        } else {
          this.spotlight.setVisible(false);
        }
      } else {
        // 圣诞大合唱终章：全树彩灯金色烟花齐放
        gameAudio.playXmas('sleighBells');
        burstSparkles(this, 383, 210, 0xffd84a, 20, 140);
        launchConfetti(this, 24);
      }
    } else if (event.type === 'fail') {
      const cur = this.hiddenOrnaments[this.sim.index];
      const base = HIDE_SPOTS[this.sim.index];
      if (cur && base) {
        this.tweens.add({
          targets: cur,
          x: base.x + 8,
          duration: 60,
          yoyo: true,
          repeat: 3,
          onComplete: () => { if (cur.scene) cur.setX(base.x); },
        });
      }
    }
  }

  private focusOrnament(index: number): void {
    if (index >= HIDE_SPOTS.length) {
      this.spotlight.setVisible(false);
      this.spotPulse?.stop();
      return;
    }
    const spot = HIDE_SPOTS[index];
    this.tweens.add({ targets: this.spotlight, x: spot.x, y: spot.y, duration: 280, ease: 'Sine.Out' });
    this.spotPulse?.stop();
    const target = this.hiddenOrnaments[index];
    if (target) {
      target.setAlpha(1).setScale(1.08);
      this.spotPulse = this.tweens.add({
        targets: target,
        y: spot.y - 8,
        scale: 1.18,
        duration: 620,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.InOut',
      });
    }
  }

  private igniteLights(upTo: number): void {
    while (this.litBulbs < upTo && this.litBulbs < this.fairyBulbs.length) {
      const bulb = this.fairyBulbs[this.litBulbs];
      const color = LIGHT_COLORS[this.litBulbs % LIGHT_COLORS.length];
      bulb.setFillStyle(color, 1).setRadius(5.5);
      this.tweens.add({
        targets: bulb,
        alpha: 0.45,
        scale: 1.25,
        duration: 480 + (this.litBulbs % 4) * 140,
        yoyo: true,
        repeat: -1,
      });
      this.litBulbs++;
    }
  }

  private lightUpTree(): void {
    launchConfetti(this, 42);
    this.tweens.add({
      targets: this.treeGlow,
      alpha: 0.28,
      duration: 500,
      yoyo: true,
      repeat: -1,
    });
    for (const item of this.placedOrnaments) {
      this.tweens.add({
        targets: item,
        scale: 1.18,
        duration: 440,
        yoyo: true,
        repeat: -1,
      });
    }
  }
}
