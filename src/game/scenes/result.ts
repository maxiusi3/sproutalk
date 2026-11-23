import Phaser from 'phaser';
import { LEVELS } from '../../content/levels';
import type { RecordedClip } from '../../recording/recorder';
import { openClipPreview, recordingButton } from '../recording-ui';
import { resultMetricsControl } from '../metrics-ui';
import { metrics } from '../metrics';
import { button, label, starString, W } from '../ui';
import { isXmasLevel, nextXmasLevel, startXmasLevel } from '../xmas-routes';
import { addXmasSky } from './xmas/sky';

export interface ResultData {
  levelId: number;
  won: boolean;
  stars: number;
  clip?: RecordedClip;
}

export class ResultScene extends Phaser.Scene {
  private result!: ResultData;

  constructor() {
    super('result');
  }

  init(data: ResultData): void {
    this.result = data;
  }

  create(): void {
    const { levelId, won, stars } = this.result;
    const xmas = isXmasLevel(levelId);
    if (xmas) addXmasSky(this);

    const title = xmas
      ? won ? '太棒啦！圣诞小镇又亮了一盏灯' : '差一点点，再试一次！'
      : won ? '水晶守住啦！' : '水晶被攻破了';
    label(this, W / 2, 180, title, xmas ? 50 : 64, won ? '#ffd84a' : '#ff8a8a', true).setOrigin(0.5);
    if (won) label(this, W / 2, 290, starString(stars), 96, '#ffd84a').setOrigin(0.5);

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
      button(this, x, 480, text, onClick);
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
