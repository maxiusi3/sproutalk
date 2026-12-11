import Phaser from 'phaser';
import { say } from '../../../audio/tts';
import { displayWords } from '../../../judge/judge';
import type { Heard } from '../../../speech/speech-input';
import type { PromptEvent, PromptItem, PromptOption } from '../../../xmas/prompt-sim';
import { gameAudio } from '../../audio';
import { label, W } from '../../ui';
import { xmasArtImage } from '../../xmas-art';
import { PromptScene } from './prompt-scene';
import { snowCard } from './ui-kit';
import { burstSparkles, flyWithTrail } from './vfx';

const OPTION_X = [568, 730, 892] as const;

export class XmasGiftsScene extends PromptScene {
  private kidContainer!: Phaser.GameObjects.Container;
  private kidFallback?: Phaser.GameObjects.Text;
  private bubbleText!: Phaser.GameObjects.Text;
  private optionCards: {
    target: string;
    highlight: Phaser.GameObjects.Rectangle;
    container: Phaser.GameObjects.Container;
  }[] = [];
  private renderedIndex = -1;

  constructor() {
    super('xmas-gifts');
  }

  protected buildStage(): void {
    this.optionCards = [];
    this.renderedIndex = -1;

    const bg = xmasArtImage(this, 'xmas-bg-cottage', W);
    if (bg) {
      bg.setPosition(W / 2, 282).setDisplaySize(1024, 450).setDepth(-25);
    } else {
      // 回退木屋与温暖窗户
      this.add.ellipse(233, 434, 300, 42, 0xe8f4ff, 0.28);
      this.add.rectangle(233, 355, 226, 175, 0x6f4332).setStrokeStyle(3, 0xa8765c);
      this.add.triangle(233, 232, 0, 100, 134, 0, 268, 100, 0xdff0ff).setStrokeStyle(3, 0xffffff, 0.7);
      this.add.rectangle(233, 368, 138, 110, 0xffeb9c).setStrokeStyle(4, 0x4b2b1f);
    }

    // 窗内放置绘本小朋友精灵（缺失时回退 emoji）
    const kidImg = xmasArtImage(this, 'xmas-kid', 98);
    if (kidImg) {
      this.kidContainer = this.add.container(234, 360, [kidImg]).setDepth(3);
    } else {
      this.kidFallback = label(this, 0, 0, '🧒', 62).setOrigin(0.5);
      this.kidContainer = this.add.container(234, 360, [this.kidFallback]).setDepth(3);
    }
    this.tweens.add({ targets: this.kidContainer, y: 355, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    // 小朋友对话气泡
    const bubbleBg = this.add.graphics().setDepth(4);
    bubbleBg.fillStyle(0xffffff, 0.96);
    bubbleBg.fillRoundedRect(298, 104, 276, 76, 18);
    bubbleBg.lineStyle(3, 0x5c84c7, 0.9);
    bubbleBg.strokeRoundedRect(298, 104, 276, 76, 18);

    this.bubbleText = label(this, 436, 142, '听听小朋友想要什么？', 21, '#1a2c54', true)
      .setOrigin(0.5)
      .setWordWrapWidth(252)
      .setAlign('center')
      .setDepth(5);

    this.renderOptions(this.sim.current.options ?? [], 0);
  }

  protected onState(state: 'cue' | 'demo' | 'listen' | 'feedback', item: PromptItem): void {
    if (this.renderedIndex !== this.sim.index) {
      this.renderOptions(item.options ?? [], this.sim.index);
    }
    if (item.sung) {
      this.kidFallback?.setText('😄');
      this.bubbleText.setText('Merry Christmas! 一起唱歌吧 ♪');
      return;
    }
    if (state === 'cue') {
      this.kidFallback?.setText('🧒');
      this.kidContainer.setAngle(0);
      this.bubbleText.setText('🔊 听听我想要什么！');
    } else if (state === 'listen') {
      this.bubbleText.setText('想要哪个礼物呢？');
      this.tweens.add({ targets: this.kidContainer, angle: -4, duration: 350, ease: 'Sine.Out' });
    }
  }

  protected override onInterimMatch(heard: Heard, _item: PromptItem): void {
    if (!heard.heard) return;
    const spoken = new Set(displayWords(heard.heard.toLowerCase()));
    for (const card of this.optionCards) {
      const hit = displayWords(card.target.toLowerCase()).some((w) => spoken.has(w));
      card.highlight.setVisible(hit);
      card.container.setScale(hit ? 1.07 : 1);
    }
  }

  protected onEvent(event: PromptEvent): void {
    if (event.type === 'success') {
      if (event.item.sung) {
        gameAudio.playXmas('sleighBells');
        burstSparkles(this, 234, 340, 0xffd84a, 18, 86);
        this.bubbleText.setText('We wish you a Merry Christmas! 🎄');
        return;
      }
      const match = this.optionCards.find((c) => c.target === event.item.target);
      match?.highlight.setVisible(true);
      this.kidFallback?.setText('😄');
      this.kidContainer.setAngle(0);
      this.bubbleText.setText('Thank you! Merry Christmas!');
      gameAudio.playXmas('giftPop');

      const startX = match ? match.container.x : 730;
      const flying = label(this, startX, 305, event.item.emoji, 58).setOrigin(0.5).setDepth(8);
      flyWithTrail(this, flying, 234, 376, 480, 0xffd84a, () => {
        flying.destroy();
        burstSparkles(this, 234, 376, 0xffd84a, 12, 68);
        const heart = label(this, 234, 326, '💛', 34).setOrigin(0.5).setDepth(9);
        this.tweens.add({ targets: heart, y: 270, alpha: 0, duration: 540, onComplete: () => heart.destroy() });
      });
    } else if (event.type === 'fail') {
      this.kidFallback?.setText('🤔');
      this.bubbleText.setText('不对哦，再听一次！');
      this.cameras.main.shake(130, 0.004);
    }
  }

  protected async afterSuccess(item: PromptItem, signal: AbortSignal): Promise<void> {
    if (item.sung) {
      this.setBubbleStatus('欢唱圣诞祝福中！ 🎶');
      return;
    }
    this.setBubbleStatus('小朋友开心收下礼物啦！ 💛');
    await say('Thank you! Merry Christmas!', { rate: 0.9, signal });
  }

  private renderOptions(options: readonly PromptOption[], index: number): void {
    this.renderedIndex = index;
    for (const card of this.optionCards) card.container.destroy();
    if (options.length === 0) {
      this.optionCards = [];
      return;
    }
    this.optionCards = options.map((opt, i) => {
      const x = OPTION_X[i] ?? 730;
      const card = snowCard(this, x, 315, 146, 190, { fill: 0x162c59, alpha: 0.94, stroke: 0x729ee3 });
      const highlight = this.add.rectangle(0, 0, 152, 196, 0xffd84a, 0.12)
        .setStrokeStyle(4, 0xffd84a, 1)
        .setVisible(false);
      const icon = label(this, 0, -22, opt.emoji, 64).setOrigin(0.5);
      const word = label(this, 0, 54, opt.target, 21, '#ffffff', true)
        .setOrigin(0.5)
        .setWordWrapWidth(130)
        .setAlign('center');
      card.add([highlight, icon, word]);
      card.setDepth(4);
      this.tweens.add({
        targets: card,
        y: 309,
        duration: 1100 + i * 180,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.InOut',
      });
      return { target: opt.target, highlight, container: card };
    });
  }
}
