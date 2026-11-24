import Phaser from 'phaser';
import type { PromptEvent, PromptItem } from '../../../xmas/prompt-sim';
import { gameAudio } from '../../audio';
import { label, W } from '../../ui';
import { xmasArtImage } from '../../xmas-art';
import { PromptScene } from './prompt-scene';
import { burstSparkles, flashVignette, flyWithTrail, hitStop } from './vfx';

const CRUISE_Y = 278;

interface ParallaxItem {
  obj: Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform;
  factor: number;
  wrapSpan: number;
}

export class XmasSleighScene extends PromptScene {
  private sleigh!: Phaser.GameObjects.Container;
  private parallax: ParallaxItem[] = [];
  private obstacle?: Phaser.GameObjects.Container;
  private obstacleWindow?: Phaser.GameObjects.Rectangle;
  private cueArrow?: Phaser.GameObjects.Text;
  private focusBorder?: Phaser.GameObjects.Rectangle;
  private obstacleIndex = -1;
  private worldScale = 1;
  private trailTimer = 0;

  constructor() {
    super('xmas-sleigh');
  }

  protected buildStage(): void {
    this.parallax = [];
    this.obstacle = undefined;
    this.obstacleWindow = undefined;
    this.cueArrow = undefined;
    this.obstacleIndex = -1;
    this.worldScale = 1;
    this.trailTimer = 0;

    // 远景雪山层
    for (let i = 0; i < 5; i++) {
      const mt = this.add.triangle(i * 280, 392, 0, 150, 170, 0, 340, 150, 0x163366, 0.85).setDepth(-9);
      this.parallax.push({ obj: mt, factor: 0.22, wrapSpan: 5 * 280 });
    }

    // 中景松林剪影与远景灯光
    for (let i = 0; i < 8; i++) {
      const tree = this.add.triangle(i * 170, 420, 0, 96, 36, 0, 72, 96, 0x14385c, 0.92).setDepth(-7);
      this.parallax.push({ obj: tree, factor: 0.52, wrapSpan: 8 * 170 });
    }

    // 近景积雪地面与滚动雪丘
    this.add.rectangle(W / 2, 464, W, 68, 0xd8ebff, 0.25).setDepth(-6);
    for (let i = 0; i < 6; i++) {
      const hill = this.add.circle(i * 220, 460, 82, 0xe8f4ff, 0.26).setDepth(-5);
      this.parallax.push({ obj: hill, factor: 1, wrapSpan: 6 * 220 });
    }

    // 子弹时间青蓝聚焦框（仅在听音慢放时亮起）
    this.focusBorder = this.add.rectangle(W / 2, 286, W - 16, 404)
      .setStrokeStyle(10, 0x63d6ff, 0.48)
      .setFillStyle(0x63d6ff, 0)
      .setDepth(8)
      .setVisible(false);

    // 绘本雪橇精灵（缺失时回退 emoji）
    const sleighImg = xmasArtImage(this, 'xmas-sleigh', 152);
    const bodyParts: Phaser.GameObjects.GameObject[] = sleighImg
      ? [sleighImg]
      : [label(this, -30, 0, '🛷', 56).setOrigin(0.5), label(this, 32, -4, '🦌', 54).setOrigin(0.5)];
    this.sleigh = this.add.container(210, CRUISE_Y, bodyParts).setDepth(5);

    this.spawnObstacle(0, this.sim.current);
  }

  update(_time: number, delta: number): void {
    if (this.finishing || this.paused || this.sim.phase === 'correcting') return;
    const rawDt = Math.min(delta / 1000, 0.1);
    const dt = rawDt * this.worldScale;

    for (const item of this.parallax) {
      item.obj.x -= 150 * item.factor * dt;
      if (item.obj.x < -180) item.obj.x += item.wrapSpan;
    }

    if (this.obstacle && this.obstacle.x > 555) {
      this.obstacle.x = Math.max(555, this.obstacle.x - 210 * dt);
    }

    // 雪橇尾部持续飘散金粉尾迹
    this.trailTimer += rawDt;
    if (this.trailTimer >= 0.085) {
      this.trailTimer = 0;
      const spark = this.add.circle(this.sleigh.x - 62, this.sleigh.y + 12, 3.5, 0xffd84a, 0.78).setDepth(4);
      this.tweens.add({
        targets: spark,
        x: spark.x - 42,
        alpha: 0,
        scale: 0.15,
        duration: 280,
        onComplete: () => spark.destroy(),
      });
    }
  }

  protected onState(state: 'cue' | 'demo' | 'listen' | 'feedback', item: PromptItem): void {
    if (this.obstacleIndex !== this.sim.index) {
      this.spawnObstacle(this.sim.index, item);
    }
    const bulletTime = state === 'listen' && !item.sung;
    this.worldScale = bulletTime ? 0.12 : 1;
    this.sky.setSnowSpeed(bulletTime ? 0.12 : 1);
    this.focusBorder?.setVisible(bulletTime);
    this.cueArrow?.setVisible(bulletTime || state === 'demo');
  }

  protected onEvent(event: PromptEvent): void {
    const activeObstacle = this.obstacle;
    const activeWindow = this.obstacleWindow;
    this.worldScale = 1;
    this.sky.setSnowSpeed(1);
    this.focusBorder?.setVisible(false);

    if (event.type === 'success') {
      hitStop(this, 85);
      if (event.item.sung) {
        gameAudio.playXmas('sleighBells');
        burstSparkles(this, this.sleigh.x, this.sleigh.y, 0xffd84a, 18, 92);
        this.tweens.add({ targets: this.sleigh, y: CRUISE_Y - 36, angle: -10, duration: 300, yoyo: true, ease: 'Sine.Out' });
        return;
      }
      const kind = event.item.obstacle;
      if (kind === 'high') {
        gameAudio.playXmas('whoosh');
        this.tweens.add({ targets: this.sleigh, y: 150, angle: -15, duration: 280, yoyo: true, ease: 'Sine.Out' });
      } else if (kind === 'low') {
        gameAudio.playXmas('whoosh');
        this.tweens.add({ targets: this.sleigh, y: 386, angle: 14, duration: 280, yoyo: true, ease: 'Sine.Out' });
      } else if (kind === 'house' && activeObstacle) {
        gameAudio.playXmas('sleighBells');
        const gift = label(this, this.sleigh.x, this.sleigh.y + 18, '🎁', 34).setOrigin(0.5).setDepth(6);
        const chimneyX = activeObstacle.x - 56;
        flyWithTrail(this, gift, chimneyX, 340, 360, 0xffd84a, () => {
          gift.destroy();
          activeWindow?.setFillStyle(0xffe97d, 1);
          burstSparkles(this, chimneyX, 340, 0xffd84a, 10, 48);
          const heart = label(this, activeObstacle.x, 315, '💛', 28).setOrigin(0.5).setDepth(8);
          this.tweens.add({ targets: heart, y: 270, alpha: 0, duration: 500, onComplete: () => heart.destroy() });
        });
      }
      this.flyPast(activeObstacle);
    } else if (event.type === 'fail') {
      flashVignette(this, 0xff4d6d, 0.3, 260);
      this.cameras.main.shake(175, 0.007);
      this.tweens.add({ targets: this.sleigh, angle: -18, duration: 120, yoyo: true, repeat: 1 });
      const dropped = label(this, this.sleigh.x - 30, this.sleigh.y, '🎁', 30).setOrigin(0.5).setDepth(6);
      this.tweens.add({
        targets: dropped,
        y: 448,
        angle: 90,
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
    if (this.obstacle === obstacle) {
      this.obstacle = undefined;
      this.obstacleWindow = undefined;
      this.cueArrow = undefined;
    }
    this.tweens.add({
      targets: obstacle,
      x: -160,
      duration: 460,
      ease: 'Cubic.In',
      onComplete: () => obstacle.destroy(),
    });
  }

  private spawnObstacle(index: number, item: PromptItem): void {
    this.obstacle?.destroy();
    this.obstacleIndex = index;
    this.obstacleWindow = undefined;
    this.cueArrow = undefined;
    if (item.sung) {
      this.obstacle = undefined;
      return;
    }

    const parts: Phaser.GameObjects.GameObject[] = [];
    let y = 370;

    if (item.obstacle === 'high') {
      // 实体化积雪参天高松树
      y = 356;
      parts.push(
        this.add.rectangle(0, 68, 28, 52, 0x6b4328),
        this.add.triangle(0, 26, 0, 92, 68, 0, 136, 92, 0x185c38),
        this.add.triangle(0, -24, 0, 82, 56, 0, 112, 82, 0x207547),
        this.add.triangle(0, -68, 0, 68, 42, 0, 84, 68, 0x2a8e57),
        this.add.triangle(0, -86, 0, 30, 18, 0, 36, 30, 0xf2f8ff),
      );
      this.cueArrow = label(this, 0, -142, '⬆️ Fly up!', 24, '#8ef2ff', true).setOrigin(0.5).setStroke('#07122b', 5);
    } else if (item.obstacle === 'low') {
      // 实体化雷雨云 + 闪烁闪电
      y = 178;
      parts.push(
        this.add.circle(-44, 6, 34, 0x3b4d78),
        this.add.circle(44, 8, 32, 0x3b4d78),
        this.add.circle(-14, -12, 42, 0x4c6294),
        this.add.circle(18, -8, 38, 0x425685),
        this.add.rectangle(0, 16, 108, 30, 0x34466e),
        label(this, 0, 44, '⚡', 44).setOrigin(0.5),
      );
      this.cueArrow = label(this, 0, 106, '⬇️ Go down!', 24, '#ffd84a', true).setOrigin(0.5).setStroke('#07122b', 5);
    } else {
      // 实体化积雪温馨木屋（可点亮窗户 + 冒烟烟囱）
      y = 382;
      const win = this.add.rectangle(10, 24, 42, 36, 0x4d5975).setStrokeStyle(3, 0x3e2416);
      this.obstacleWindow = win;
      parts.push(
        this.add.rectangle(-42, -32, 22, 36, 0x8f4e45), // 烟囱
        this.add.circle(-42, -62, 10, 0xe8f3ff, 0.55),
        this.add.rectangle(0, 24, 128, 86, 0x7c4e36).setStrokeStyle(3, 0x4a2c1d),
        this.add.triangle(0, -34, 0, 56, 78, 0, 156, 56, 0xdfeeff),
        win,
      );
      this.cueArrow = label(this, 0, -104, '🎁 送礼物!', 23, '#ffd84a', true).setOrigin(0.5).setStroke('#07122b', 5);
    }

    parts.push(this.cueArrow);
    this.obstacle = this.add.container(860, y, parts).setDepth(3);
  }
}
