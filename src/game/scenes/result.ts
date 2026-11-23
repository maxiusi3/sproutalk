import Phaser from 'phaser';
import { LEVELS } from '../../content/levels';
import type { RecordedClip } from '../../recording/recorder';
import { preloadArt } from '../art';
import { gameAudio } from '../audio';
import { metrics } from '../metrics';
import { resultMetricsControl } from '../metrics-ui';
import { openClipPreview, recordingButton } from '../recording-ui';
import { button, H, label, starString, W } from '../ui';
import { preloadXmasArt, xmasArtImage } from '../xmas-art';
import { isXmasLevel, nextXmasLevel, startXmasLevel } from '../xmas-routes';
import { addXmasSky } from './xmas/sky';
import { createXmasCompanion, xmasButton } from './xmas/ui-kit';
import { burstSparkles, launchConfetti } from './xmas/vfx';

export interface ResultData {
  levelId: number;
  won: boolean;
  stars: number;
  maxCombo?: number;
  accuracy?: number;
  clip?: RecordedClip;
}

export class ResultScene extends Phaser.Scene {
  private result!: ResultData;

  constructor() {
    super('result');
  }

  preload(): void {
    preloadArt(this);
    preloadXmasArt(this);
  }

  init(data: ResultData): void {
    this.result = data;
  }

  create(): void {
    const { levelId, won, stars, maxCombo, accuracy } = this.result;
    const xmas = isXmasLevel(levelId);

    if (xmas) {
      const town = xmasArtImage(this, 'xmas-bg-town', W);
      if (town) {
        town.setPosition(W / 2, H / 2).setDisplaySize(W, H).setDepth(-30);
        this.add.rectangle(W / 2, H / 2, W, H, 0x07122b, 0.54).setDepth(-26);
      }
      addXmasSky(this, { background: !town, moon: false, aurora: false });
      const companion = createXmasCompanion(this, 136, 596, 108);
      companion.setMood(won ? 'cheer' : 'encourage');
    }

    const title = xmas
      ? won ? '太棒啦！圣诞小镇又亮了一盏灯' : '差一点点，再试一次！'
      : won ? '水晶守住啦！' : '水晶被攻破了';
    label(this, W / 2, xmas ? 142 : 180, title, xmas ? 48 : 64, won ? '#ffd84a' : '#ff8a8a', true)
      .setOrigin(0.5)
      .setStroke('#07122b', 6);

    if (won && xmas) {
      // 逐颗弹射点亮三颗金星 + 全屏彩带烟花
      const xs = [W / 2 - 122, W / 2, W / 2 + 122];
      const ys = [252, 232, 252];
      for (let i = 0; i < 3; i++) {
        label(this, xs[i], ys[i], '☆', 84, '#4b6599').setOrigin(0.5);
      }
      for (let i = 0; i < stars; i++) {
        this.time.delayedCall(160 + i * 220, () => {
          const star = label(this, xs[i], ys[i], '★', 90, '#ffd84a').setOrigin(0.5).setScale(0.15);
          gameAudio.playXmas('starTick', i);
          burstSparkles(this, xs[i], ys[i], 0xffd84a, 14, 72);
          this.tweens.add({ targets: star, scale: 1, duration: 280, ease: 'Back.Out' });
        });
      }
      this.time.delayedCall(220, () => {
        launchConfetti(this, 48);
        gameAudio.playXmas('fanfare');
      });
    } else if (won) {
      label(this, W / 2, 290, starString(stars), 96, '#ffd84a').setOrigin(0.5);
    }

    if (xmas && (maxCombo !== undefined || accuracy !== undefined)) {
      const pill = this.add.graphics();
      pill.fillStyle(0x0b1736, 0.86);
      pill.fillRoundedRect(W / 2 - 220, 326, 440, 48, 16);
      pill.lineStyle(2, 0x6ea0eb, 0.8);
      pill.strokeRoundedRect(W / 2 - 220, 326, 440, 48, 16);
      const pct = Math.round((accuracy ?? 1) * 100);
      label(this, W / 2, 350, `🔥 最高连击 ×${maxCombo ?? 0}   ·   🎯 命中率 ${pct}%`, 22, '#eef6ff', true).setOrigin(0.5);
    }

    const buttons: [string, () => void][] = xmas
      ? (() => {
          const list: [string, () => void][] = [['再来一次', () => startXmasLevel(this, levelId)]];
          const nextId = nextXmasLevel(levelId);
          if (won && nextId !== undefined) list.push(['下个关卡', () => startXmasLevel(this, nextId)]);
          list.push(['圣诞小镇', () => this.scene.start('xmas-map')]);
          return list;
        })()
      : (() => {
          const next = LEVELS.find((l) => l.id === levelId + 1);
          const list: [string, () => void][] = [['再来一次', () => this.scene.start('level', { levelId })]];
          if (won && next) list.push(['下个关卡', () => this.scene.start('level', { levelId: next.id })]);
          list.push(['选择关卡', () => this.scene.start('levels')]);
          return list;
        })();

    buttons.forEach(([text, onClick], i) => {
      const x = W / 2 + (i - (buttons.length - 1) / 2) * 300;
      if (xmas) {
        const color = text === '下个关卡' ? 0xc93838 : 0x264b8a;
        xmasButton(this, x, 480, text, onClick, { width: 264, height: 74, color, size: 28 });
      } else {
        button(this, x, 480, text, onClick);
      }
    });

    const lifetime = new AbortController();
    const metricsControl = resultMetricsControl(lifetime.signal);
    const clipHint = label(this, W / 2, 610, this.result.clip ? '本机片段已就绪，请家长点击「录屏与分享」查看' : '想留下跟读片段？请家长查看左下角的录屏说明', 22, '#d8d0ff').setOrigin(0.5);
    const control = recordingButton(() => openClipPreview({
      clip: this.result.clip,
      levelId,
      signal: lifetime.signal,
      onExport: metrics.exportObserver(),
      onDelete: () => { this.result.clip = undefined; clipHint.setText('已删除本机片段'); },
    }));
    const cleanup = () => {
      lifetime.abort();
      control.remove();
      metricsControl?.remove();
      this.result.clip = undefined;
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }
}
