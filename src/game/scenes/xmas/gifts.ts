import Phaser from 'phaser';
import { say } from '../../../audio/tts';
import type { PromptEvent, PromptItem, PromptOption } from '../../../xmas/prompt-sim';
import { label } from '../../ui';
import { PromptScene } from './prompt-scene';

const OPTION_X = [565, 730, 895] as const;

export class XmasGiftsScene extends PromptScene {
  private kid!: Phaser.GameObjects.Text;
  private bubbleText!: Phaser.GameObjects.Text;
  private optionCards: { target: string; bg: Phaser.GameObjects.Rectangle; container: Phaser.GameObjects.Container }[] = [];
  private renderedIndex = -1;

  constructor() {
    super('xmas-gifts');
  }

  protected buildStage(): void {
    this.optionCards = [];
    this.renderedIndex = -1;

    // 左侧温暖小屋与窗户
    this.add.ellipse(235, 426, 300, 42, 0xe8f4ff, 0.28);
    this.add.rectangle(235, 305, 226, 195, 0x6f4332).setStrokeStyle(3, 0xa8765c);
    this.add.triangle(235, 175, 0, 110, 134, 0, 268, 110, 0xdff0ff).setStrokeStyle(3, 0xffffff, 0.7);
    this.add.rectangle(235, 295, 116, 98, 0xffeb9c).setStrokeStyle(4, 0x4b2b1f);
    this.kid = label(this, 235, 296, '🧒', 62).setOrigin(0.5);

    // 小朋友对话气泡
    this.add.rectangle(365, 138, 280, 74, 0xffffff, 0.96).setStrokeStyle(3, 0x5c84c7).setDepth(4);
    this.bubbleText = label(this, 365, 138, '听听小朋友想要什么？', 21, '#1a2c54', true)
      .setOrigin(0.5)
      .setWordWrapWidth(256)
      .setAlign('center')
      .setDepth(5);

    this.renderOptions(this.sim.current.options ?? [], 0);
  }

  protected onState(state: 'cue' | 'demo' | 'listen' | 'feedback', item: PromptItem): void {
    if (this.renderedIndex !== this.sim.index) {
      this.renderOptions(item.options ?? [], this.sim.index);
    }
    if (state === 'cue') {
      this.kid.setText('🧒');
      this.bubbleText.setText('🔊 听听我想要什么！');
    } else if (state === 'listen') {
      this.bubbleText.setText('想要哪个礼物呢？');
    }
  }

  protected onEvent(event: PromptEvent): void {
    if (event.type === 'success') {
      const match = this.optionCards.find((c) => c.target === event.item.target);
      match?.bg.setFillStyle(0x226646, 0.95).setStrokeStyle(4, 0xffd84a);
      this.kid.setText('😄');
      this.bubbleText.setText('Thank you! Merry Christmas!');
      const startX = match ? match.container.x : 730;
      const flying = label(this, startX, 290, event.item.emoji, 56).setOrigin(0.5).setDepth(8);
      this.tweens.add({
        targets: flying,
        x: 235,
        y: 295,
        scale: 0.7,
        duration: 460,
        ease: 'Back.InOut',
        onComplete: () => flying.destroy(),
      });
    } else if (event.type === 'fail') {
      this.kid.setText('🤔');
      this.bubbleText.setText('不对哦，再听一次！');
      this.cameras.main.shake(130, 0.004);
    }
  }

  protected async afterSuccess(_item: PromptItem, signal: AbortSignal): Promise<void> {
    this.setBubbleStatus('小朋友开心收下礼物啦！ 💛');
    await say('Thank you! Merry Christmas!', { rate: 0.9, signal });
  }

  private renderOptions(options: readonly PromptOption[], index: number): void {
    this.renderedIndex = index;
    for (const card of this.optionCards) card.container.destroy();
    this.optionCards = options.map((opt, i) => {
      const x = OPTION_X[i] ?? 730;
      const bg = this.add.rectangle(0, 0, 146, 186, 0x1a315e, 0.92).setStrokeStyle(3, 0x729ee3);
      const icon = label(this, 0, -24, opt.emoji, 64).setOrigin(0.5);
      const word = label(this, 0, 50, opt.target, 21, '#ffffff', true)
        .setOrigin(0.5)
        .setWordWrapWidth(130)
        .setAlign('center');
      const container = this.add.container(x, 295, [bg, icon, word]).setDepth(3);
      return { target: opt.target, bg, container };
    });
  }
}
