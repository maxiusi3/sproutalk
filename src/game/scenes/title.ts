import Phaser from 'phaser';
import { say, speak } from '../../audio/tts';
import { inputMode, voiceSupported } from '../services';
import { gameAudio, soundControl } from '../audio';
import { button, H, label, W } from '../ui';
import { addXmasSky } from './xmas/sky';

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

    addXmasSky(this);
    label(this, W / 2, 145, '圣诞小镇大救援', 66, '#ffd84a', true).setOrigin(0.5);
    label(this, W / 2, 224, '开口说英语，帮圣诞老人救回圣诞夜', 30, '#e3eeff').setOrigin(0.5);

    button(this, W / 2, 330, '🎄 圣诞小镇大救援', () => {
      void gameAudio.unlock();
      // 在点击里直接调用 say，确保 iOS 解锁后续朗读。
      void say('Merry Christmas!');
      this.scene.start('xmas-map');
    }, { width: 340, height: 76, color: 0xb83333, size: 28 });

    // 保留 (W/2, 440) 坐标，兼容既有万圣节流程与 E2E 测试。
    button(this, W / 2, 440, '🎃 唱儿歌打僵尸', () => {
      void gameAudio.unlock();
      // 在点击里先朗读一句，iOS 才允许之后自动朗读。
      void speak("Let's sing!");
      this.scene.start('levels');
    }, { width: 280, height: 76, size: 26 });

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
