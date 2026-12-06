// 委托舞台场景（QuestScene）：渲染绘本风背景、角色情绪动画、伙伴小芽提示光环、草地长出话芽与搞笑误会特效。

import Phaser from 'phaser';
import type { GameType } from '../../language/types';
import type { ReactionMood } from '../../quests/types';
import { THEME_COLORS } from '../theme';
import {
  STAGE_HEIGHT,
  STAGE_STATE_KEY,
  STAGE_WIDTH,
  type PhaserStageState,
  type QuestStageState,
  type StageApplier,
} from '../types';

function backdropKeyFor(gameType: GameType): string {
  switch (gameType) {
    case 'lost_and_found':
      return 'bg-lost-found';
    case 'magic_shop':
      return 'bg-magic-shop';
    case 'lend_a_hand':
      return 'bg-bakery';
    default:
      return 'town-meadow';
  }
}

export class QuestScene extends Phaser.Scene implements StageApplier {
  private backdropImage?: Phaser.GameObjects.Image;
  private mistOverlay?: Phaser.GameObjects.Rectangle;
  private warmSunGlow?: Phaser.GameObjects.Arc;
  private residentActor?: Phaser.GameObjects.Container;
  private partnerActor?: Phaser.GameObjects.Container;
  private partnerAura?: Phaser.GameObjects.Arc;
  private sproutStrip?: Phaser.GameObjects.Container;
  private weatherParticles: Phaser.GameObjects.Shape[] = [];
  private weatherMode: 'none' | 'snow' | 'rain' = 'none';
  private currentQuestKey = '';

  constructor() {
    super({ key: 'QuestScene' });
  }

  create(): void {
    this.weatherParticles = [];
    this.weatherMode = 'none';
    this.currentQuestKey = '';

    this.backdropImage = this.add.image(STAGE_WIDTH / 2, STAGE_HEIGHT / 2, 'town-meadow');
    this.mistOverlay = this.add.rectangle(
      STAGE_WIDTH / 2,
      STAGE_HEIGHT / 2,
      STAGE_WIDTH,
      STAGE_HEIGHT,
      THEME_COLORS.dormantMist,
      0.24,
    );
    this.warmSunGlow = this.add.circle(STAGE_WIDTH * 0.28, 60, 120, THEME_COLORS.honeyGold, 0);

    // 居民与伙伴演员占位容器
    this.residentActor = this.add.container(220, 175);
    this.partnerAura = this.add.circle(STAGE_WIDTH - 150, 165, 34, THEME_COLORS.honeyGold, 0);
    this.partnerActor = this.add.container(STAGE_WIDTH - 150, 165);
    this.buildPartnerActor();

    // 底部前景话芽生长带
    this.sproutStrip = this.add.container(0, STAGE_HEIGHT - 24);

    // 轻柔待机呼吸动画
    this.tweens.add({
      targets: this.partnerActor,
      y: 157,
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const initial = this.registry.get(STAGE_STATE_KEY) as PhaserStageState | undefined;
    if (initial && initial.mode === 'quest') {
      this.applyQuestState(initial);
    }
  }

  applyStageState(state: PhaserStageState): void {
    if (state.mode !== 'quest' || !this.sys.isActive()) return;
    this.applyQuestState(state);
  }

  private applyQuestState(state: QuestStageState): void {
    const texKey = backdropKeyFor(state.speakerType === 'magic_shop' && state.gameType === 'grand_quest' ? 'magic_shop' : state.gameType);
    if (this.backdropImage && this.textures.exists(texKey)) {
      this.backdropImage.setTexture(texKey);
      const scale = Math.max(STAGE_WIDTH / this.backdropImage.width, STAGE_HEIGHT / this.backdropImage.height);
      this.backdropImage.setScale(scale);
    }

    // 复苏程度越高，薄雾越浅；完成时彻底放晴
    if (this.mistOverlay) {
      const targetAlpha = state.completed ? 0 : Math.max(0.05, 0.26 - state.totalSprouts * 0.05);
      this.tweens.add({
        targets: this.mistOverlay,
        alpha: targetAlpha,
        duration: 420,
      });
    }

    // 帮帮忙寒冷/下雨 vs 暖阳切换（仅 feel:cold 飘雪、nature:rain 下雨）
    const desiredWeather: 'none' | 'snow' | 'rain' =
      state.viewState.gameType === 'lend_a_hand' && !state.completed
        ? state.viewState.need === 'nature:rain'
          ? 'rain'
          : state.viewState.need === 'feel:cold'
            ? 'snow'
            : 'none'
        : 'none';
    this.syncWeatherParticles(desiredWeather);

    if (this.warmSunGlow) {
      const targetGlow = state.completed && state.gameType === 'lend_a_hand' ? 0.36 : 0;
      this.tweens.add({ targets: this.warmSunGlow, alpha: targetGlow, duration: 500 });
    }

    // 绘制角色演员
    this.rebuildResidentActor(state.speakerType, state.mood);
    this.animateResidentMood(state.mood);

    // 伙伴小芽第 1+ 级提示光环
    if (this.partnerAura && this.partnerActor) {
      this.tweens.killTweensOf(this.partnerAura);
      if (state.hintLevel >= 1 && !state.completed) {
        this.partnerAura.setAlpha(0.5);
        this.tweens.add({
          targets: this.partnerAura,
          scale: 1.25,
          alpha: 0.25,
          duration: 600,
          yoyo: true,
          repeat: -1,
        });
      } else {
        this.partnerAura.setScale(1);
        this.partnerAura.setAlpha(0);
      }
    }

    // 渲染前景草地长出的话芽
    const isFreshQuest = this.currentQuestKey !== state.questId;
    this.currentQuestKey = state.questId;
    this.renderSprouts(state.totalSprouts, !isFreshQuest && state.lastSproutsDelta > 0);

    // 搞笑误会 / 魔法大锅 / 通关粒子演出
    if (!isFreshQuest) {
      if (state.viewState.gameType === 'magic_shop' && state.viewState.lastCauldronEffect) {
        this.emitCauldronParticles(state.viewState.lastCauldronEffect);
      } else if (state.misunderstanding) {
        this.emitMisunderstandingBurst(state.gameType);
      }
      if (state.completed) {
        this.emitVictoryBurst();
      }
    }
  }

  private buildPartnerActor(): void {
    if (!this.partnerActor) return;
    this.partnerActor.removeAll(true);
    const body = this.add.circle(0, 6, 18, 0x74c69d);
    body.setStrokeStyle(3, 0x1b4332);
    const eyeL = this.add.circle(-6, 4, 2.5, 0x1b4332);
    const eyeR = this.add.circle(6, 4, 2.5, 0x1b4332);
    const smile = this.add.arc(0, 8, 6, 20, 160, false, 0x1b4332);
    const stem = this.add.rectangle(0, -16, 3, 12, 0x2d6a4f);
    const leafL = this.add.ellipse(-8, -22, 13, 7, 0x95d5b2);
    leafL.setAngle(-28);
    const leafR = this.add.ellipse(8, -22, 13, 7, 0x52b788);
    leafR.setAngle(28);
    this.partnerActor.add([stem, leafL, leafR, body, eyeL, eyeR, smile]);
  }

  private rebuildResidentActor(speakerType: GameType, mood: ReactionMood): void {
    if (!this.residentActor) return;
    this.residentActor.removeAll(true);

    const bodyColor =
      speakerType === 'lost_and_found'
        ? 0xffd166
        : speakerType === 'magic_shop'
          ? 0xc77dff
          : speakerType === 'who_am_i'
            ? 0x72efdd
            : speakerType === 'grand_quest'
              ? mood === 'celebrate'
                ? 0x70c1b3
                : 0xe76f51
              : 0xffadad;

    const shadow = this.add.ellipse(0, 38, 64, 16, 0x1b4332, 0.22);
    const body = this.add.circle(0, 0, 32, bodyColor);
    body.setStrokeStyle(3, 0x2b2d42);
    const cheekL = this.add.circle(-16, 6, 5, 0xff758f, 0.45);
    const cheekR = this.add.circle(16, 6, 5, 0xff758f, 0.45);
    const eyeL = this.add.circle(-11, -5, 4, 0x2b2d42);
    const eyeR = this.add.circle(11, -5, 4, 0x2b2d42);

    this.residentActor.add([shadow, body, cheekL, cheekR, eyeL, eyeR]);

    if (speakerType === 'magic_shop') {
      const brim = this.add.rectangle(0, -28, 68, 8, 0x4ea8de);
      brim.setStrokeStyle(2, 0x2b2d42);
      const cone = this.add.triangle(0, -48, -22, 20, 22, 20, 0, -18, 0x5e60ce);
      cone.setStrokeStyle(2, 0x2b2d42);
      this.residentActor.add([cone, brim]);
    } else if (speakerType === 'lend_a_hand') {
      const hat = this.add.rectangle(0, -34, 42, 20, 0xffffff);
      hat.setStrokeStyle(2.5, 0x2b2d42);
      this.residentActor.add(hat);
    } else if (speakerType === 'grand_quest') {
      const hornL = this.add.triangle(-18, -32, -8, 12, 8, 12, 0, -12, 0xf4c95d);
      const hornR = this.add.triangle(18, -32, -8, 12, 8, 12, 0, -12, 0xf4c95d);
      hornL.setStrokeStyle(2, 0x2b2d42);
      hornR.setStrokeStyle(2, 0x2b2d42);
      this.residentActor.add([hornL, hornR]);
    }

    if (mood === 'celebrate' || mood === 'happy') {
      const mouth = this.add.arc(0, 10, 11, 20, 160, false, 0x2b2d42);
      mouth.setStrokeStyle(3, 0x2b2d42);
      this.residentActor.add(mouth);
    } else if (mood === 'funny_misunderstanding') {
      const mouth = this.add.ellipse(0, 13, 14, 10, 0x2b2d42);
      this.residentActor.add(mouth);
    } else {
      const mouth = this.add.rectangle(0, 13, 14, 3, 0x2b2d42);
      this.residentActor.add(mouth);
    }
  }

  private animateResidentMood(mood: ReactionMood): void {
    if (!this.residentActor) return;
    this.tweens.killTweensOf(this.residentActor);
    this.residentActor.setPosition(220, 175);
    this.residentActor.setAngle(0);
    this.residentActor.setScale(1);

    if (mood === 'funny_misunderstanding') {
      this.tweens.add({
        targets: this.residentActor,
        angle: { from: -9, to: 9 },
        duration: 90,
        yoyo: true,
        repeat: 4,
        onComplete: () => this.residentActor?.setAngle(0),
      });
    } else if (mood === 'celebrate' || mood === 'happy') {
      this.tweens.add({
        targets: this.residentActor,
        y: 152,
        duration: 180,
        yoyo: true,
        repeat: mood === 'celebrate' ? 2 : 1,
        ease: 'Quad.easeOut',
      });
    } else {
      this.tweens.add({
        targets: this.residentActor,
        scaleY: 1.03,
        duration: 1200,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  private renderSprouts(count: number, animateLatest: boolean): void {
    if (!this.sproutStrip) return;
    this.sproutStrip.removeAll(true);

    const visibleCount = Math.min(12, count);
    for (let i = 0; i < visibleCount; i += 1) {
      const x = 320 + i * 32;
      const sprout = this.add.container(x, 0);
      const stem = this.add.rectangle(0, -4, 3, 14, 0x2d6a4f);
      const leafL = this.add.ellipse(-6, -11, 10, 6, 0x74c69d);
      leafL.setAngle(-26);
      const leafR = this.add.ellipse(6, -12, 10, 6, 0x52b788);
      leafR.setAngle(26);
      sprout.add([stem, leafL, leafR]);
      this.sproutStrip.add(sprout);

      if (animateLatest && i === visibleCount - 1) {
        sprout.setScale(0.2);
        this.tweens.add({
          targets: sprout,
          scale: 1.15,
          duration: 320,
          ease: 'Back.easeOut',
          onComplete: () => {
            this.tweens.add({ targets: sprout, scale: 1, duration: 150 });
          },
        });
        this.emitSparklesAt(x, STAGE_HEIGHT - 40, 0xffd166, 8);
      }
    }
  }

  private syncWeatherParticles(mode: 'none' | 'snow' | 'rain'): void {
    if (this.weatherMode === mode && (mode === 'none' || this.weatherParticles.length > 0)) {
      return;
    }

    for (const particle of this.weatherParticles) {
      this.tweens.killTweensOf(particle);
      particle.destroy();
    }
    this.weatherParticles = [];
    this.weatherMode = mode;

    if (mode === 'none') return;

    const count = mode === 'rain' ? 22 : 18;
    for (let i = 0; i < count; i += 1) {
      const x = Phaser.Math.Between(20, STAGE_WIDTH - 20);
      const y = Phaser.Math.Between(-20, STAGE_HEIGHT - 20);
      const particle =
        mode === 'rain'
          ? this.add.rectangle(x, y, 2, 12, 0x60a5fa, 0.78)
          : this.add.circle(x, y, Phaser.Math.Between(2, 4), 0xffffff, 0.8);
      this.weatherParticles.push(particle);
      this.tweens.add({
        targets: particle,
        y: STAGE_HEIGHT + 14,
        x: x + (mode === 'rain' ? -14 : Phaser.Math.Between(-24, 24)),
        duration: mode === 'rain' ? Phaser.Math.Between(900, 1400) : Phaser.Math.Between(2200, 3800),
        repeat: -1,
        delay: i * 90,
        onRepeat: () => {
          particle.y = -10;
          particle.x = Phaser.Math.Between(20, STAGE_WIDTH - 20);
        },
      });
    }
  }

  private emitCauldronParticles(effect: string): void {
    const cx = STAGE_WIDTH * 0.52;
    const cy = 175;
    if (effect === 'too_many_splash') {
      this.emitSparklesAt(cx, cy, 0x4ea8de, 14);
    } else if (effect === 'wrong_ingredient_poof') {
      this.emitSparklesAt(cx, cy, 0xced4da, 12);
    } else if (effect === 'sparkle_success') {
      this.emitSparklesAt(cx, cy, 0xffd166, 18);
    } else {
      this.emitSparklesAt(cx, cy, 0x74c69d, 8);
    }
  }

  private emitMisunderstandingBurst(gameType: GameType): void {
    const color = gameType === 'lend_a_hand' ? 0xa8dadc : 0xf4a261;
    this.emitSparklesAt(240, 140, color, 12);
  }

  private emitVictoryBurst(): void {
    const colors = [0xffd166, 0x74c69d, 0xff758f, 0x4ea8de];
    for (let i = 0; i < 20; i += 1) {
      const px = Phaser.Math.Between(120, STAGE_WIDTH - 120);
      const py = Phaser.Math.Between(40, STAGE_HEIGHT - 60);
      const star = this.add.circle(px, py, Phaser.Math.Between(4, 7), colors[i % colors.length], 0.95);
      this.tweens.add({
        targets: star,
        y: py - Phaser.Math.Between(30, 70),
        x: px + Phaser.Math.Between(-35, 35),
        alpha: 0,
        duration: 1000,
        ease: 'Cubic.easeOut',
        onComplete: () => star.destroy(),
      });
    }
  }

  private emitSparklesAt(x: number, y: number, color: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const p = this.add.circle(x, y, Phaser.Math.Between(4, 8), color, 0.9);
      const angle = (Math.PI * 2 * i) / count;
      const dist = Phaser.Math.Between(28, 75);
      this.tweens.add({
        targets: p,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist - 14,
        alpha: 0,
        scale: 0.4,
        duration: 650,
        ease: 'Cubic.easeOut',
        onComplete: () => p.destroy(),
      });
    }
  }
}
