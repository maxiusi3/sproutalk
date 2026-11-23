import Phaser from 'phaser';
import { say } from '../../../audio/tts';
import { XMAS_NODES } from '../../../xmas/content';
import { preloadArt } from '../../art';
import { gameAudio, soundControl } from '../../audio';
import { loadStars } from '../../progress';
import { H, label, starString, W } from '../../ui';
import { preloadXmasArt, xmasArtImage } from '../../xmas-art';
import { startXmasLevel, xmasUnlocked } from '../../xmas-routes';
import { addXmasSky } from './sky';
import { xmasButton } from './ui-kit';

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

  preload(): void {
    preloadArt(this);
    preloadXmasArt(this);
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

    const town = xmasArtImage(this, 'xmas-bg-town', W);
    if (town) {
      town.setPosition(W / 2, H / 2).setDisplaySize(W, H).setDepth(-30);
      this.add.rectangle(W / 2, H / 2, W, H, 0x07122b, 0.34).setDepth(-26);
    }
    addXmasSky(this, { background: !town, moon: false, aurora: false });

    xmasButton(this, 95, 42, '← 返回', () => this.scene.start('title'), {
      width: 150, height: 52, size: 22, color: 0x264b8a,
    });

    const stars = loadStars();
    const totalStars = XMAS_NODES.reduce((sum, node) => sum + (stars[node.id] ?? 0), 0);
    const clearedCount = XMAS_NODES.filter((node) => (stars[node.id] ?? 0) > 0).length;
    const recommendedId = XMAS_NODES.find((node) => xmasUnlocked(node.id, stars) && !(stars[node.id] > 0))?.id;

    // 右上角总星级收集徽章
    const badge = this.add.graphics();
    badge.fillStyle(0x0b1736, 0.86);
    badge.fillRoundedRect(W - 210, 18, 186, 48, 16);
    badge.lineStyle(2, 0xffd84a, 0.85);
    badge.strokeRoundedRect(W - 210, 18, 186, 48, 16);
    label(this, W - 117, 42, `⭐ ${totalStars} / ${XMAS_NODES.length * 3}`, 24, '#ffd84a', true).setOrigin(0.5);

    label(this, W / 2, 68, '圣诞小镇大救援', 46, '#ffd84a', true)
      .setOrigin(0.5)
      .setStroke('#07122b', 7);
    const sub = clearedCount === XMAS_NODES.length
      ? '圣诞夜被你救回来啦！再挑一关冲满星吧 🎉'
      : '沿着发光的雪地小路，开口说英语点亮 5 座圣诞灯塔 ✨';
    label(this, W / 2, 122, sub, 22, '#eef6ff', true)
      .setOrigin(0.5)
      .setStroke('#07122b', 4);

    // 发光雪地蜿蜒虚线路径
    const pathGfx = this.add.graphics().setDepth(-5);
    for (let i = 0; i < XMAS_MAP_COORDS.length - 1; i++) {
      const from = XMAS_MAP_COORDS[i];
      const to = XMAS_MAP_COORDS[i + 1];
      const lit = (stars[XMAS_NODES[i].id] ?? 0) > 0;
      pathGfx.lineStyle(6, lit ? 0xffd84a : 0x9ec5ff, lit ? 0.72 : 0.42);
      const steps = 10;
      for (let s = 0; s < steps; s += 2) {
        pathGfx.lineBetween(
          Phaser.Math.Linear(from.x, to.x, s / steps),
          Phaser.Math.Linear(from.y, to.y, s / steps),
          Phaser.Math.Linear(from.x, to.x, (s + 1) / steps),
          Phaser.Math.Linear(from.y, to.y, (s + 1) / steps),
        );
      }
    }

    XMAS_NODES.forEach((node, idx) => {
      const { x, y } = XMAS_MAP_COORDS[idx];
      const unlocked = xmasUnlocked(node.id, stars);
      const earned = stars[node.id] ?? 0;
      const isNext = node.id === recommendedId;

      const parts: Phaser.GameObjects.GameObject[] = [];
      if (earned > 0) {
        parts.push(this.add.circle(0, 0, 62, 0xffd84a, 0.22));
      }
      if (isNext) {
        const pulse = this.add.circle(0, 0, 56, 0xffd84a, 0).setStrokeStyle(4, 0xffd84a, 0.85);
        parts.push(pulse);
        this.tweens.add({ targets: pulse, scale: 1.24, alpha: 0.1, duration: 950, repeat: -1 });
        const arrow = label(this, 0, -92, '▼ 当前目标', 17, '#ffd84a', true).setOrigin(0.5).setStroke('#07122b', 4);
        parts.push(arrow);
        this.tweens.add({ targets: arrow, y: -86, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      }

      const badgeColor = !unlocked ? 0x26314a : earned > 0 ? 0x1d684c : 0x275196;
      const borderColor = !unlocked ? 0x62708f : earned > 0 ? 0x92f2a1 : 0xffd84a;

      const circle = this.add.circle(0, 0, 50, badgeColor)
        .setStrokeStyle(4, borderColor, unlocked ? 0.96 : 0.45);
      const emojiSize = node.emoji.length > 2 ? 32 : 42;
      const icon = label(this, 0, 0, unlocked ? node.emoji : '🔒', emojiSize).setOrigin(0.5);

      // 名称与状态底衬，确保背景雪景上依旧清晰可读
      const pillBg = this.add.graphics();
      pillBg.fillStyle(0x091329, 0.84);
      pillBg.fillRoundedRect(-84, 54, 168, 56, 12);
      pillBg.lineStyle(1.5, borderColor, unlocked ? 0.65 : 0.28);
      pillBg.strokeRoundedRect(-84, 54, 168, 56, 12);

      const modePill = label(this, 0, -68, node.modeLabel, 16, unlocked ? '#bce0ff' : '#8996b0', true)
        .setOrigin(0.5)
        .setStroke('#07122b', 4);
      const titleText = label(this, 0, 70, node.title, 18, unlocked ? '#ffffff' : '#95a2ba', true).setOrigin(0.5);
      const starText = label(
        this,
        0,
        96,
        earned > 0 ? starString(earned) : unlocked ? '点击出发' : '通关前一关解锁',
        17,
        earned > 0 ? '#ffd84a' : unlocked ? '#92f2a1' : '#8592aa',
        true,
      ).setOrigin(0.5);

      parts.push(circle, icon, pillBg, modePill, titleText, starText);
      const container = this.add.container(x, y, parts);
      if (unlocked) {
        circle.setInteractive({ useHandCursor: true })
          .on('pointerover', () => { this.tweens.add({ targets: container, scale: 1.06, duration: 90 }); })
          .on('pointerout', () => { this.tweens.add({ targets: container, scale: 1, duration: 90 }); })
          .on('pointerdown', () => {
            this.tweens.add({ targets: container, scale: 0.94, duration: 70, yoyo: true });
            void gameAudio.unlock();
            void say("Let's go!");
            startXmasLevel(this, node.id);
          });
      }
    });
  }
}
