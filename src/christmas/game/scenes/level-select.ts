import Phaser from 'phaser';
import { LEVELS } from '../../content/levels';
import { loadStars } from '../progress';
import { unlockAll } from '../services';
import { button, label, starString, W } from '../ui';

export class LevelSelectScene extends Phaser.Scene {
  constructor() {
    super('levels');
  }

  create(): void {
    label(this, W / 2, 90, '选择关卡', 48, '#ffffff', true).setOrigin(0.5);
    const stars = loadStars();

    LEVELS.forEach((level, i) => {
      // 上一关拿到星星才解锁下一关。
      const unlocked = unlockAll || i === 0 || (stars[LEVELS[i - 1].id] ?? 0) > 0;
      const row = Math.floor(i / 3);
      const perRow = row === 0 ? Math.min(3, LEVELS.length) : LEVELS.length - 3;
      const x = W / 2 + ((i % 3) - (perRow - 1) / 2) * 300;
      const y = 260 + row * 200;
      const caption = `${level.id}  ${level.title}\n${unlocked ? starString(stars[level.id] ?? 0) : '🔒'}`;
      button(this, x, y, caption, () => this.scene.start('level', { levelId: level.id }), {
        width: 260,
        height: 150,
        size: 28,
        enabled: unlocked,
      });
    });

    button(this, 110, 50, '← 返回', () => this.scene.start('title'), { width: 160, height: 56, size: 22, color: 0x3a2a5c });
  }
}
