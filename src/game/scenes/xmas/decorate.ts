import Phaser from 'phaser';
import type { PromptEvent, PromptItem } from '../../../xmas/prompt-sim';
import { label } from '../../ui';
import { PromptScene } from './prompt-scene';

const SLOTS: readonly { x: number; y: number }[] = [
  { x: 360, y: 368 },
  { x: 480, y: 368 },
  { x: 382, y: 294 },
  { x: 458, y: 294 },
  { x: 396, y: 222 },
  { x: 444, y: 222 },
  { x: 420, y: 126 },
];

export class XmasDecorateScene extends PromptScene {
  private slotRings: Phaser.GameObjects.Arc[] = [];
  private placedOrnaments: Phaser.GameObjects.Text[] = [];
  private showcaseEmoji!: Phaser.GameObjects.Text;
  private treeGlow!: Phaser.GameObjects.Arc;

  constructor() {
    super('xmas-decorate');
  }

  protected buildStage(): void {
    this.slotRings = [];
    this.placedOrnaments = [];

    // 树下雪丘与发光光环
    this.add.ellipse(420, 446, 330, 46, 0xe8f4ff, 0.35);
    this.treeGlow = this.add.circle(420, 275, 175, 0xffd84a, 0).setDepth(1);

    // 圣诞树树干与三层枝叶
    this.add.rectangle(420, 412, 46, 56, 0x7d4c29);
    this.add.triangle(420, 345, 0, 140, 145, 0, 290, 140, 0x1a6b41);
    this.add.triangle(420, 266, 0, 128, 115, 0, 230, 128, 0x228250);
    this.add.triangle(420, 192, 0, 114, 78, 0, 156, 114, 0x2a9c5f);

    for (let i = 0; i < SLOTS.length; i++) {
      const { x, y } = SLOTS[i];
      const ring = this.add.circle(x, y, i === SLOTS.length - 1 ? 26 : 18, 0xffffff, 0.08)
        .setStrokeStyle(2, 0xffd84a, i === SLOTS.length - 1 ? 0.75 : 0.35)
        .setDepth(2);
      this.slotRings.push(ring);
    }

    // 右侧挂饰展示卡
    this.add.rectangle(775, 275, 280, 240, 0x172b54, 0.88).setStrokeStyle(2, 0x6f9ae3);
    label(this, 775, 184, '下一个挂饰', 22, '#a8d4ff', true).setOrigin(0.5);
    this.showcaseEmoji = label(this, 775, 272, this.sim.current.emoji, 90).setOrigin(0.5).setDepth(3);
    label(this, 775, 362, '说出英文挂上圣诞树', 20, '#ffd84a').setOrigin(0.5);

    this.tweens.add({
      targets: this.showcaseEmoji,
      y: 262,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.InOut',
    });
  }

  protected onState(state: 'cue' | 'demo' | 'listen' | 'feedback', item: PromptItem): void {
    if (state !== 'feedback') {
      this.showcaseEmoji.setText(item.emoji);
    }
  }

  protected onEvent(event: PromptEvent): void {
    if (event.type === 'success') {
      const slot = SLOTS[event.index] ?? SLOTS[SLOTS.length - 1];
      this.slotRings[event.index]?.setStrokeStyle(2, 0xffd84a, 0.9);
      const ornament = label(this, 775, 272, event.item.emoji, event.index === SLOTS.length - 1 ? 56 : 40)
        .setOrigin(0.5)
        .setDepth(5);
      this.placedOrnaments.push(ornament);
      this.tweens.add({
        targets: ornament,
        x: slot.x,
        y: slot.y,
        duration: 480,
        ease: 'Back.Out',
        onComplete: () => {
          if (event.index === SLOTS.length - 1) this.lightUpTree();
        },
      });
    } else if (event.type === 'fail') {
      this.tweens.add({
        targets: this.showcaseEmoji,
        x: 785,
        duration: 60,
        yoyo: true,
        repeat: 3,
        onComplete: () => this.showcaseEmoji.setX(775),
      });
    }
  }

  private lightUpTree(): void {
    this.tweens.add({
      targets: this.treeGlow,
      alpha: 0.24,
      duration: 500,
      yoyo: true,
      repeat: -1,
    });
    for (const item of this.placedOrnaments) {
      this.tweens.add({
        targets: item,
        scale: 1.18,
        duration: 420,
        yoyo: true,
        repeat: -1,
      });
    }
  }
}
