import Phaser from 'phaser';
import { speak } from '../../audio/tts';
import { inputMode, voiceSupported } from '../services';
import { button, H, label, W } from '../ui';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('title');
  }

  create(): void {
    label(this, W / 2, 210, 'Justalk', 88, '#ffd84a', true).setOrigin(0.5);
    label(this, W / 2, 305, '唱儿歌，打僵尸', 40).setOrigin(0.5);
    button(this, W / 2, 440, '开始', () => {
      // 在点击里先朗读一句，iOS 才允许之后自动朗读。
      void speak("Let's sing!");
      this.scene.start('levels');
    });

    const mode =
      inputMode === 'voice'
        ? '语音模式：对着 iPad 唱'
        : voiceSupported
          ? '键盘模式：按 1 到 4 代替唱歌'
          : '这个浏览器不支持语音识别，已改用键盘模式：按 1 到 4 代替唱歌';
    label(this, W / 2, 560, mode, 24, '#d8d0ff').setOrigin(0.5);
    label(this, W / 2, H - 50, '测试用：网址加 ?input=keys 用键盘玩，加 ?unlock=all 解锁全部关卡', 18, '#8f86a8').setOrigin(0.5);
  }
}
