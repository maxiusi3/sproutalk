import Phaser from 'phaser';
import { say } from '../../../audio/tts';
import { XMAS_NODES } from '../../../xmas/content';
import { gameAudio, soundControl } from '../../audio';
import { loadStars } from '../../progress';
import { button, H, label, starString, W } from '../../ui';
import { startXmasLevel, xmasUnlocked } from '../../xmas-routes';
import { addXmasSky } from './sky';

export const XMAS_MAP_COORDS: readonly { x: number; y: number }[] = [
  { x: 145, y: 440 },
  { x: 328, y: 295 },
  { x: 512, y: 440 },
  { x: 696, y: 295 },
  { x: 879, y: 440 },
];

export class XmasMapScene extends Phaser.Scene {
  constructor() {
    super('xmas-map');
  }

  create(): void {
    const lifetime = new AbortController();
    soundControl(lifetime.signal);
    const cleanup = () => {
      lifetime.abort();
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);

    addXmasSky(this);

    // 底部柔和雪丘
    this.add.ellipse(W * 0.28, H - 10, 740, 210, 0xdfeeff, 0.22).setDepth(-20);
    this.add.ellipse(W * 0.76, H + 10, 720, 230, 0xeef6ff, 0.28).setDepth(-20);

    button(this, 95, 42, '← 返回', () => this.scene.start('title'), {
      width: 150, height: 54, size: 22, color: 0x264b8a,
    });
    label(this, W / 2, 72, '圣诞小镇大救援', 46, '#ffd84a', true).setOrigin(0.5);
    label(this, W / 2, 126, '开口说英语，帮圣诞老人救回圣诞夜', 22, '#cfe4ff').setOrigin(0.5);

    const stars = loadStars();

    // 雪地蜿蜒虚线路径
    const pathGfx = this.add.graphics().setDepth(-5);
    pathGfx.lineStyle(5, 0xffd84a, 0.45);
    for (let i = 0; i < XMAS_MAP_COORDS.length - 1; i++) {
      const from = XMAS_MAP_COORDS[i];
      const to = XMAS_MAP_COORDS[i + 1];
      const steps = 10;
      for (let s = 0; s < steps; s += 2) {
        const x1 = Phaser.Math.Linear(from.x, to.x, s / steps);
        const y1 = Phaser.Math.Linear(from.y, to.y, s / steps);
        const x2 = Phaser.Math.Linear(from.x, to.x, (s + 1) / steps);
        const y2 = Phaser.Math.Linear(from.y, to.y, (s + 1) / steps);
        pathGfx.lineBetween(x1, y1, x2, y2);
      }
    }

    XMAS_NODES.forEach((node, idx) => {
      const { x, y } = XMAS_MAP_COORDS[idx];
      const unlocked = xmasUnlocked(node.id, stars);
      const earned = stars[node.id] ?? 0;

      const badgeColor = !unlocked ? 0x2a344c : earned > 0 ? 0x215c45 : 0x274d8c;
      const borderColor = !unlocked ? 0x62708f : earned > 0 ? 0x8df0a4 : 0xffd84a;

      const circle = this.add.circle(0, 0, 50, badgeColor)
        .setStrokeStyle(4, borderColor, unlocked ? 0.95 : 0.45);
      const emojiSize = node.emoji.length > 2 ? 32 : 42;
      const icon = label(this, 0, 0, unlocked ? node.emoji : '🔒', emojiSize).setOrigin(0.5);
      const modePill = label(this, 0, -68, node.modeLabel, 16, unlocked ? '#a8d4ff' : '#7b87a0', true).setOrigin(0.5);
      const titleText = label(this, 0, 68, node.title, 18, unlocked ? '#ffffff' : '#8d97ad', true).setOrigin(0.5);
      const starText = label(
        this,
        0,
        96,
        earned > 0 ? starString(earned) : unlocked ? '点击出发' : '通关前一关解锁',
        18,
        earned > 0 ? '#ffd84a' : unlocked ? '#92f2a1' : '#7b87a0',
      ).setOrigin(0.5);

      const container = this.add.container(x, y, [circle, icon, modePill, titleText, starText]);
      if (unlocked) {
        circle.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
          this.tweens.add({ targets: container, scale: 0.94, duration: 70, yoyo: true });
          void gameAudio.unlock();
          void say("Let's go!");
          startXmasLevel(this, node.id);
        });
      }
    });
  }
}
