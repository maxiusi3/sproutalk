import Phaser from 'phaser';
import { LEVELS } from '../../content/levels';
import { button, label, starString, W } from '../ui';

export interface ResultData {
  levelId: number;
  won: boolean;
  stars: number;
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
    label(this, W / 2, 180, won ? '过关啦！' : '水晶被攻破了', 64, won ? '#ffd84a' : '#ff8a8a', true).setOrigin(0.5);
    if (won) label(this, W / 2, 290, starString(stars), 96, '#ffd84a').setOrigin(0.5);

    const next = LEVELS.find((l) => l.id === levelId + 1);
    const buttons: [string, () => void][] = [['再来一次', () => this.scene.start('level', { levelId })]];
    if (won && next) buttons.push(['下一关', () => this.scene.start('level', { levelId: next.id })]);
    buttons.push(['选关', () => this.scene.start('levels')]);

    buttons.forEach(([text, onClick], i) => {
      const x = W / 2 + (i - (buttons.length - 1) / 2) * 300;
      button(this, x, 480, text, onClick);
    });
  }
}
