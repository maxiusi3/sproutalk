import Phaser from 'phaser';
import { say, speak } from '../../audio/tts';
import { preloadArt } from '../art';
import { gameAudio, soundControl } from '../audio';
import { inputMode, voiceSupported } from '../services';
import { H, label, W } from '../ui';
import { preloadXmasArt, xmasArtImage } from '../xmas-art';
import { addXmasSky } from './xmas/sky';
import { createXmasCompanion, xmasButton } from './xmas/ui-kit';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('title');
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
      this.add.rectangle(W / 2, H / 2, W, H, 0x07122b, 0.44).setDepth(-26);
    }
    addXmasSky(this, { background: !town, moon: !town, aurora: !town });

    // 标题迎宾伙伴与雪橇装饰
    createXmasCompanion(this, 130, 565, 108);
    const sleigh = xmasArtImage(this, 'xmas-sleigh', 142);
    if (sleigh) {
      sleigh.setPosition(885, 558).setDepth(-2);
      this.tweens.add({ targets: sleigh, y: 544, angle: -2, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }

    label(this, W / 2, 145, '圣诞小镇大救援', 66, '#ffd84a', true)
      .setOrigin(0.5)
      .setStroke('#07122b', 8)
      .setShadow(0, 4, '#050a18', 8);
    label(this, W / 2, 224, '开口说英语，帮圣诞老人救回圣诞夜', 29, '#eef6ff', true)
      .setOrigin(0.5)
      .setStroke('#07122b', 5);

    xmasButton(this, W / 2, 330, '🎄 圣诞小镇大救援', () => {
      void gameAudio.unlock();
      // 在点击里直接调用 say，确保 iOS 解锁后续朗读。
      void say('Merry Christmas!');
      this.scene.start('xmas-map');
    }, { width: 348, height: 78, color: 0xc93838, size: 28 });

    // 保留 (W/2, 440) 坐标，兼容既有万圣节流程与 E2E 测试。
    xmasButton(this, W / 2, 440, '🎃 唱儿歌打僵尸', () => {
      void gameAudio.unlock();
      // 在点击里先朗读一句，iOS 才允许之后自动朗读。
      void speak("Let's sing!");
      this.scene.start('levels');
    }, { width: 280, height: 76, color: 0x5b3fd1, size: 25 });

    const mode =
      inputMode === 'voice'
        ? '语音跟读：对着 iPad 唱'
        : voiceSupported
          ? '键盘假输入：按 1 到 4 或点击判定按钮'
          : '这个浏览器不支持语音识别，请按 1 到 4 或点击判定按钮';
    label(this, W / 2, 560, mode, 24, '#eef6ff', true).setOrigin(0.5).setStroke('#07122b', 4);
    label(this, W / 2, H - 50, '测试用：网址加 ?input=keys 用键盘玩，加 ?unlock=all 解锁全部关卡', 18, '#c9d8f5')
      .setOrigin(0.5)
      .setStroke('#07122b', 3);
  }
}
