import Phaser from 'phaser';
import type { PromptEvent, PromptItem } from '../../../xmas/prompt-sim';
import { label, W } from '../../ui';
import { PromptScene } from './prompt-scene';

const STAGE_NAMES = ['① 躲雪球', '② 唱圣诞歌', '③ 英文对决'] as const;

export class XmasBossScene extends PromptScene {
  private santa!: Phaser.GameObjects.Container;
  private boss!: Phaser.GameObjects.Container;
  private bossBody!: Phaser.GameObjects.Text;
  private bossCrown!: Phaser.GameObjects.Text;
  private hpFill!: Phaser.GameObjects.Rectangle;
  private hpLabel!: Phaser.GameObjects.Text;
  private stagePills: Phaser.GameObjects.Text[] = [];
  private centerTitle!: Phaser.GameObjects.Text;
  private centerIcon!: Phaser.GameObjects.Text;

  constructor() {
    super('xmas-boss');
  }

  protected buildStage(): void {
    this.stagePills = [];

    // 顶部三段进度标签 + Boss 血条
    STAGE_NAMES.forEach((name, idx) => {
      const pill = label(this, 100 + idx * 148, 114, name, 19, '#8aa8d8', true).setOrigin(0.5);
      this.stagePills.push(pill);
    });

    this.hpLabel = label(this, 610, 114, '', 20, '#ffd84a', true).setOrigin(1, 0.5);
    this.add.rectangle(625, 114, 340, 22, 0x261a3d).setOrigin(0, 0.5).setStrokeStyle(2, 0xffffff, 0.35);
    this.hpFill = this.add.rectangle(625, 114, 340, 22, 0xff5a6e).setOrigin(0, 0.5);

    // 地面雪线
    this.add.ellipse(W / 2, 434, 900, 44, 0xd8ebff, 0.2).setDepth(-5);

    // 左侧圣诞老人雪橇
    this.santa = this.add.container(170, 305, [
      label(this, 0, 0, '🎅🛷', 56).setOrigin(0.5),
    ]).setDepth(4);
    this.tweens.add({ targets: this.santa, y: 295, duration: 950, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    // 右侧雪怪王（雪人 + 皇冠，保持 Q 版友好）
    this.bossBody = label(this, 0, 12, '⛄', 112).setOrigin(0.5);
    this.bossCrown = label(this, 0, -68, '👑', 52).setOrigin(0.5);
    this.boss = this.add.container(840, 295, [this.bossBody, this.bossCrown]).setDepth(4);
    this.tweens.add({ targets: this.boss, y: 284, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    // 中央挑战提示区
    const cardBg = this.add.rectangle(0, 0, 310, 165, 0x162b54, 0.9).setStrokeStyle(3, 0x7ea8eb);
    this.centerIcon = label(this, 0, -24, '', 58).setOrigin(0.5);
    this.centerTitle = label(this, 0, 42, '', 24, '#ffd84a', true)
      .setOrigin(0.5)
      .setWordWrapWidth(280)
      .setAlign('center');
    this.add.container(505, 290, [cardBg, this.centerIcon, this.centerTitle]).setDepth(3);

    this.refreshBossUi(this.sim.current, this.sim.bossHp);
  }

  protected onState(_state: 'cue' | 'demo' | 'listen' | 'feedback', item: PromptItem): void {
    this.refreshBossUi(item, this.sim.bossHp);
  }

  protected onEvent(event: PromptEvent): void {
    if (event.type === 'success') {
      this.refreshBossUi(this.sim.current, event.bossHp);
      if (event.item.stage === 1) {
        const dodgeY = event.item.obstacle === 'high' ? 190 : 385;
        this.tweens.add({ targets: this.santa, y: dodgeY, duration: 240, yoyo: true });
      }
      // 发射金色星星能量打击雪怪王
      const star = label(this, this.santa.x + 50, this.santa.y, '⭐', 42).setOrigin(0.5).setDepth(7);
      this.tweens.add({
        targets: star,
        x: this.boss.x - 20,
        y: this.boss.y,
        duration: 360,
        ease: 'Quad.Out',
        onComplete: () => {
          star.destroy();
          this.tweens.add({ targets: this.boss, x: 856, duration: 60, yoyo: true, repeat: 2, onComplete: () => this.boss.setX(840) });
          if (event.bossHp === 0) {
            this.tweens.add({ targets: this.bossCrown, y: -150, angle: 160, alpha: 0, duration: 500 });
            this.bossBody.setText('⛄✨');
          }
        },
      });
    } else if (event.type === 'fail') {
      // 雪怪王扔出雪球
      const snowball = label(this, this.boss.x - 60, this.boss.y, '❄️', 42).setOrigin(0.5).setDepth(7);
      this.tweens.add({
        targets: snowball,
        x: this.santa.x,
        y: this.santa.y,
        duration: 340,
        onComplete: () => {
          snowball.destroy();
          this.cameras.main.shake(170, 0.007);
        },
      });
    }
  }

  private refreshBossUi(item: PromptItem, bossHp: number): void {
    const total = this.sim.level.prompts.length;
    this.hpLabel.setText(`雪怪王 HP ${bossHp}/${total}`);
    this.hpFill.setSize(340 * (bossHp / total), 22);

    const activeStage = item.stage ?? 1;
    this.stagePills.forEach((pill, i) => {
      const current = i + 1 === activeStage;
      pill.setColor(current ? '#ffd84a' : '#7b92bd').setScale(current ? 1.12 : 1);
    });

    if (activeStage === 1) {
      this.centerIcon.setText('❄️');
      this.centerTitle.setText(item.obstacle === 'high' ? '大雪球滚来！向上飞' : '雪球飞来！向下躲');
    } else if (activeStage === 2) {
      this.centerIcon.setText('🔔🎵');
      this.centerTitle.setText('唱响 Jingle Bells 充能！');
    } else {
      this.centerIcon.setText(item.emoji);
      this.centerTitle.setText(`雪怪王出题：${item.cue?.text ?? ''}`);
    }
  }
}
