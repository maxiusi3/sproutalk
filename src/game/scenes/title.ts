import Phaser from 'phaser';
import { speak } from '../../audio/tts';
import { inputMode, voiceSupported } from '../services';
import { gameAudio, soundControl } from '../audio';
import { button, H, label, W } from '../ui';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('title');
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
    label(this, W / 2, 210, '唱儿歌打僵尸', 72, '#ffd84a', true).setOrigin(0.5);
    label(this, W / 2, 305, '开口，让防御塔亮起来', 36).setOrigin(0.5);
    button(this, W / 2, 440, '开始', () => {
      void gameAudio.unlock();
      // 在点击里先朗读一句，iOS 才允许之后自动朗读。
      void speak("Let's sing!");
      this.scene.start('levels');
    });

    const mode =
      inputMode === 'voice'
        ? '语音跟读：对着 iPad 唱'
        : voiceSupported
          ? '键盘假输入：按 1 到 4 或点击判定按钮'
          : '这个浏览器不支持语音识别，请按 1 到 4 或点击判定按钮';
    label(this, W / 2, 560, mode, 24, '#d8d0ff').setOrigin(0.5);
    label(this, W / 2, H - 50, '测试用：网址加 ?input=keys 用键盘玩，加 ?unlock=all 解锁全部关卡', 18, '#8f86a8').setOrigin(0.5);
  }
}
