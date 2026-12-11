import Phaser from 'phaser';
import { TitleScene } from './scenes/title';
import { LevelSelectScene } from './scenes/level-select';
import { LevelScene } from './scenes/level';
import { ResultScene } from './scenes/result';
import { XmasMapScene } from './scenes/xmas/map';
import { XmasDecorateScene } from './scenes/xmas/decorate';
import { XmasSleighScene } from './scenes/xmas/sleigh';
import { XmasDefenseScene } from './scenes/xmas/defense';
import { XmasGiftsScene } from './scenes/xmas/gifts';
import { XmasBossScene } from './scenes/xmas/boss';
import { H, W } from './ui';

export const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#1e1633',
  audio: { noAudio: true }, // 游戏声音统一走独立音频模块，避免 Phaser 创建第二个 AudioContext。
  // 素材加载有界：单张最长 7.5 秒、一次重试；失败后场景继续用几何图形回退。
  loader: { timeout: 7500, maxRetries: 1 },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [
    TitleScene,
    LevelSelectScene,
    LevelScene,
    ResultScene,
    XmasMapScene,
    XmasDecorateScene,
    XmasSleighScene,
    XmasDefenseScene,
    XmasGiftsScene,
    XmasBossScene,
  ],
});
