import Phaser from 'phaser';
import type { PromptEvent, PromptItem } from '../../../xmas/prompt-sim';
import { gameAudio } from '../../audio';
import { label, W } from '../../ui';
import { xmasArtImage } from '../../xmas-art';
import { PromptScene } from './prompt-scene';
import { burstSparkles, flashVignette, flyWithTrail, hitStop, launchConfetti, showStageBanner } from './vfx';

const STAGE_NAMES = ['① 躲雪球', '② 唱圣诞歌', '③ 英文对决'] as const;

export class XmasBossScene extends PromptScene {
  private santa!: Phaser.GameObjects.Container;
  private boss!: Phaser.GameObjects.Container;
  private bossImg?: Phaser.GameObjects.Image;
  private bossBody?: Phaser.GameObjects.Text;
  private bossCrown?: Phaser.GameObjects.Text;
  private hpFill!: Phaser.GameObjects.Rectangle;
  private hpDelay!: Phaser.GameObjects.Rectangle;
  private hpLabel!: Phaser.GameObjects.Text;
  private stagePills: Phaser.GameObjects.Text[] = [];
  private centerOrb!: Phaser.GameObjects.Arc;
  private centerTitle!: Phaser.GameObjects.Text;
  private centerIcon!: Phaser.GameObjects.Text;

  constructor() {
    super('xmas-boss');
  }

  protected buildStage(): void {
    this.stagePills = [];

    // 顶部三段进度标签 + 格斗级三段 Boss 血条（带白条延迟扣血）
    STAGE_NAMES.forEach((name, idx) => {
      const pill = label(this, 100 + idx * 148, 114, name, 19, '#8aa8d8', true).setOrigin(0.5);
      this.stagePills.push(pill);
    });

    this.hpLabel = label(this, 610, 114, '', 20, '#ffd84a', true).setOrigin(1, 0.5);
    this.add.rectangle(625, 114, 342, 24, 0x1a1333).setOrigin(0, 0.5).setStrokeStyle(2, 0xffffff, 0.45);
    this.hpDelay = this.add.rectangle(625, 114, 342, 24, 0xffffff, 0.85).setOrigin(0, 0.5);
    this.hpFill = this.add.rectangle(625, 114, 342, 24, 0xff5268).setOrigin(0, 0.5);
    // 阶段刻度分隔线（共 13 点：第 1 段后剩 9/13，第 2 段后剩 5/13）
    const total = this.sim.level.prompts.length;
    const afterStage1 = Math.max(0, total - 4);
    const afterStage2 = Math.max(0, total - 8);
    this.add.rectangle(625 + 342 * (afterStage2 / total), 114, 3, 24, 0x091329, 0.9);
    this.add.rectangle(625 + 342 * (afterStage1 / total), 114, 3, 24, 0x091329, 0.9);

    // 雪夜战场地面
    this.add.ellipse(W / 2, 434, 920, 48, 0xd8ebff, 0.22).setDepth(-5);

    // 左侧绘本圣诞老人雪橇
    const sleighImg = xmasArtImage(this, 'xmas-sleigh', 165);
    const santaParts: Phaser.GameObjects.GameObject[] = sleighImg
      ? [sleighImg]
      : [label(this, 0, 0, '🎅🛷', 56).setOrigin(0.5)];
    this.santa = this.add.container(172, 310, santaParts).setDepth(4);
    this.tweens.add({ targets: this.santa, y: 298, duration: 950, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    // 右侧绘本雪怪王（开场从上方落地震屏）
    const bossImg = xmasArtImage(this, 'xmas-boss', 195);
    if (bossImg) {
      this.bossImg = bossImg;
      this.boss = this.add.container(832, 160, [bossImg]).setDepth(4);
    } else {
      this.bossBody = label(this, 0, 12, '⛄', 112).setOrigin(0.5);
      this.bossCrown = label(this, 0, -68, '👑', 52).setOrigin(0.5);
      this.boss = this.add.container(832, 160, [this.bossBody, this.bossCrown]).setDepth(4);
    }
    this.tweens.add({
      targets: this.boss,
      y: 296,
      duration: 380,
      ease: 'Bounce.Out',
      onComplete: () => {
        if (!this.boss.scene) return;
        this.tweens.add({ targets: this.boss, y: 284, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      },
    });

    // 中央战斗聚焦台（冰封记忆水晶球 / 音浪金铃 / 滚雪球）
    const cardBg = this.add.graphics();
    cardBg.fillStyle(0x13264d, 0.9);
    cardBg.fillRoundedRect(-162, -92, 324, 184, 22);
    cardBg.lineStyle(3, 0x7ea8eb, 0.9);
    cardBg.strokeRoundedRect(-162, -92, 324, 184, 22);

    this.centerOrb = this.add.circle(0, -24, 46, 0x72ddf5, 0.22).setStrokeStyle(3, 0x9cf0ff, 0.85);
    this.centerIcon = label(this, 0, -24, '', 54).setOrigin(0.5);
    this.centerTitle = label(this, 0, 48, '', 23, '#ffd84a', true)
      .setOrigin(0.5)
      .setWordWrapWidth(292)
      .setAlign('center');
    this.add.container(505, 294, [cardBg, this.centerOrb, this.centerIcon, this.centerTitle]).setDepth(3);

    this.refreshBossUi(this.sim.current, this.sim.bossHp);
  }

  protected onState(_state: 'cue' | 'demo' | 'listen' | 'feedback', item: PromptItem): void {
    this.refreshBossUi(item, this.sim.bossHp);
  }

  protected onEvent(event: PromptEvent): void {
    if (event.type === 'stageChanged') {
      gameAudio.playXmas('bossBoom');
      this.cameras.main.shake(200, 0.006);
      if (event.stage === 2) {
        showStageBanner(this, 'STAGE 2 · 共鸣神曲 ⚡', '唱响 Jingle Bells 击碎雪怪王冰盾！');
      } else if (event.stage === 3) {
        showStageBanner(this, 'FINAL STAGE · 记忆大对决 ❄️', '说出冰封水晶球里的英文！');
      }
      return;
    }

    if (event.type === 'success') {
      hitStop(this, 90);
      this.refreshBossUi(this.sim.current, event.bossHp);
      if (event.item.stage === 1) {
        const dodgeY = event.item.obstacle === 'high' ? 190 : 386;
        gameAudio.playXmas('whoosh');
        this.tweens.add({ targets: this.santa, y: dodgeY, angle: event.item.obstacle === 'high' ? -14 : 12, duration: 240, yoyo: true });
      } else if (event.item.stage === 2) {
        // 共鸣金色音浪冲击波
        const ring = this.add.circle(505, 270, 28, 0xffd84a, 0).setStrokeStyle(5, 0xffd84a, 0.95).setDepth(6);
        this.tweens.add({ targets: ring, scale: 4.5, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
      } else {
        // 第 3 段水晶球碎裂星光
        burstSparkles(this, 505, 270, 0x72ddf5, 16, 96);
      }

      const star = label(this, this.santa.x + 56, this.santa.y, '⭐', 42).setOrigin(0.5).setDepth(7);
      flyWithTrail(this, star, this.boss.x - 20, this.boss.y, 360, 0xffd84a, () => {
        star.destroy();
        burstSparkles(this, this.boss.x, this.boss.y, 0xffd84a, 14, 72);
        this.tweens.add({
          targets: this.boss,
          x: 848,
          duration: 60,
          yoyo: true,
          repeat: 2,
          onComplete: () => { if (this.boss.scene) this.boss.setX(832); },
        });
        if (event.bossHp === 0) this.defeatBoss();
      });
    } else if (event.type === 'fail') {
      flashVignette(this, 0xff4d6d, 0.3, 260);
      const snowball = label(this, this.boss.x - 60, this.boss.y, '❄️', 46).setOrigin(0.5).setDepth(7);
      flyWithTrail(this, snowball, this.santa.x, this.santa.y, 340, 0x9cf0ff, () => {
        snowball.destroy();
        burstSparkles(this, this.santa.x, this.santa.y, 0x9cf0ff, 10, 56);
        this.cameras.main.shake(175, 0.007);
      });
    }
  }

  private defeatBoss(): void {
    launchConfetti(this, 48);
    if (this.bossImg && this.textures.exists('xmas-boss-happy')) {
      this.bossImg.setTexture('xmas-boss-happy');
      this.boss.setScale(0.8);
      this.tweens.add({ targets: this.boss, scale: 1, duration: 350, ease: 'Back.Out' });
    } else if (this.bossCrown && this.bossBody) {
      this.tweens.add({ targets: this.bossCrown, y: -150, angle: 160, alpha: 0, duration: 500 });
      this.bossBody.setText('⛄✨');
    }
  }

  private refreshBossUi(item: PromptItem, bossHp: number): void {
    const total = this.sim.level.prompts.length;
    this.hpLabel.setText(`雪怪王 HP ${bossHp}/${total}`);
    const targetW = 342 * (bossHp / total);
    this.hpFill.setSize(targetW, 24);
    this.tweens.add({ targets: this.hpDelay, width: targetW, duration: 380, ease: 'Quad.Out' });

    const activeStage = item.stage ?? 1;
    this.stagePills.forEach((pill, i) => {
      const current = i + 1 === activeStage;
      pill.setColor(current ? '#ffd84a' : '#7b92bd').setScale(current ? 1.12 : 1);
    });

    if (activeStage === 1) {
      this.centerOrb.setFillStyle(0x9cf0ff, 0.18).setStrokeStyle(3, 0x9cf0ff, 0.85);
      this.centerIcon.setText('❄️');
      this.centerTitle.setText(item.obstacle === 'high' ? '巨型雪球滚来！向上飞' : '雪球飞来！向下躲');
    } else if (activeStage === 2) {
      this.centerOrb.setFillStyle(0xffd84a, 0.2).setStrokeStyle(3, 0xffd84a, 0.9);
      this.centerIcon.setText('🔔🎵');
      this.centerTitle.setText('唱响 Jingle Bells 充能！');
    } else {
      this.centerOrb.setFillStyle(0x72ddf5, 0.32).setStrokeStyle(3, 0xffffff, 0.95);
      this.centerIcon.setText(item.emoji);
      this.centerTitle.setText(`冰封水晶球：${item.cue?.text ?? ''}`);
    }
  }
}
