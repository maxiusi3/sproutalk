import Phaser from 'phaser';
import type { PromptEvent, PromptItem } from '../../../xmas/prompt-sim';
import { label, W } from '../../ui';
import { PromptScene } from './prompt-scene';

const CRUISE_Y = 285;

export class XmasSleighScene extends PromptScene {
  private sleigh!: Phaser.GameObjects.Container;
  private hills: Phaser.GameObjects.Arc[] = [];
  private obstacle?: Phaser.GameObjects.Container;
  private obstacleIndex = -1;
  private worldScale = 1;

  constructor() {
    super('xmas-sleigh');
  }

  protected buildStage(): void {
    this.hills = [];
    this.obstacle = undefined;
    this.obstacleIndex = -1;
    this.worldScale = 1;

    // 雪地地面与滚动雪山
    this.add.rectangle(W / 2, 456, W, 64, 0xd8ebff, 0.24).setDepth(-5);
    for (let i = 0; i < 6; i++) {
      const hill = this.add.circle(i * 220, 448, 86, 0xbfe0ff, 0.2).setDepth(-6);
      this.hills.push(hill);
    }

    // 圣诞雪橇（驯鹿 + 雪橇）
    this.sleigh = this.add.container(215, CRUISE_Y, [
      label(this, -34, 0, '🛷', 56).setOrigin(0.5),
      label(this, 32, -4, '🦌', 54).setOrigin(0.5),
      label(this, -48, -26, '🎁', 28).setOrigin(0.5),
    ]).setDepth(4);

    this.spawnObstacle(0, this.sim.current);
  }

  update(_time: number, delta: number): void {
    if (this.finishing || this.paused || this.sim.phase === 'correcting') return;
    const dt = Math.min(delta / 1000, 0.1) * this.worldScale;
    for (const hill of this.hills) {
      hill.x -= 110 * dt;
      if (hill.x < -120) hill.x += 6 * 220;
    }
    if (this.obstacle && this.obstacle.x > 520) {
      this.obstacle.x = Math.max(520, this.obstacle.x - 190 * dt);
    }
  }

  protected onState(state: 'cue' | 'demo' | 'listen' | 'feedback', item: PromptItem): void {
    if (this.obstacleIndex !== this.sim.index) {
      this.spawnObstacle(this.sim.index, item);
    }
    this.worldScale = state === 'listen' ? 0.15 : 1;
  }

  protected onEvent(event: PromptEvent): void {
    const activeObstacle = this.obstacle;
    if (event.type === 'success') {
      const kind = event.item.obstacle;
      if (kind === 'high') {
        this.tweens.add({ targets: this.sleigh, y: 155, duration: 280, yoyo: true, ease: 'Sine.Out' });
      } else if (kind === 'low') {
        this.tweens.add({ targets: this.sleigh, y: 382, duration: 280, yoyo: true, ease: 'Sine.Out' });
      } else if (kind === 'house' && activeObstacle) {
        const gift = label(this, this.sleigh.x, this.sleigh.y + 12, '🎁', 34).setOrigin(0.5).setDepth(5);
        this.tweens.add({
          targets: gift,
          x: activeObstacle.x - 60,
          y: 355,
          duration: 380,
          ease: 'Quad.In',
          onComplete: () => gift.destroy(),
        });
      }
      this.flyPast(activeObstacle);
    } else if (event.type === 'fail') {
      this.cameras.main.shake(170, 0.007);
      const dropped = label(this, this.sleigh.x - 30, this.sleigh.y, '🎁', 30).setOrigin(0.5).setDepth(5);
      this.tweens.add({
        targets: dropped,
        y: 440,
        alpha: 0,
        duration: 420,
        onComplete: () => dropped.destroy(),
      });
      if (this.sim.index !== this.obstacleIndex) {
        this.flyPast(activeObstacle);
      }
    } else if (event.type === 'correctionEnded' && !event.passed && this.sim.index !== this.obstacleIndex) {
      this.flyPast(activeObstacle);
    }
  }

  private flyPast(obstacle: Phaser.GameObjects.Container | undefined): void {
    if (!obstacle) return;
    if (this.obstacle === obstacle) this.obstacle = undefined;
    this.tweens.add({
      targets: obstacle,
      x: -140,
      duration: 450,
      ease: 'Cubic.In',
      onComplete: () => obstacle.destroy(),
    });
  }

  private spawnObstacle(index: number, item: PromptItem): void {
    this.obstacle?.destroy();
    this.obstacleIndex = index;
    const y = item.obstacle === 'low' ? 186 : item.obstacle === 'high' ? 356 : 374;
    const hint = item.obstacle === 'low' ? '⛈️ 雷雨云' : item.obstacle === 'high' ? '🌲 高松树' : '🏠 送礼小屋';
    const card = this.add.rectangle(0, 0, 148, 124, 0x172b54, 0.85).setStrokeStyle(2, 0x7aa8eb);
    const icon = label(this, 0, -14, item.emoji, 64).setOrigin(0.5);
    const caption = label(this, 0, 42, hint, 18, '#ffd84a', true).setOrigin(0.5);
    this.obstacle = this.add.container(860, y, [card, icon, caption]).setDepth(3);
  }
}
