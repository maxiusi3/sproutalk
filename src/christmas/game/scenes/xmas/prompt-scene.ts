import Phaser from 'phaser';
import { hasSingingVoice, say, singXmasOrSay, speak, stopSpeaking } from '../../../audio/tts';
import { displayWords, type Verdict } from '../../../judge/judge';
import { KeyboardSpeechInput } from '../../../speech/keyboard-input';
import type { Heard } from '../../../speech/speech-input';
import { findPromptLevel } from '../../../xmas/content';
import { PromptSim, type PromptEvent, type PromptItem } from '../../../xmas/prompt-sim';
import { gameAudio, soundControl } from '../../audio';
import { runPromptTurns } from '../../prompt-loop';
import { saveStars } from '../../progress';
import { inputMode, setVoiceInterimListener, speechErrorHint, speechInput } from '../../services';
import { waitForFeedback } from '../../turn-loop';
import { label, W } from '../../ui';
import { preloadXmasArt } from '../../xmas-art';
import { addXmasSky, type XmasSkyControl } from './sky';
import {
  createVoiceMeter,
  createXmasCompanion,
  snowCard,
  xmasButton,
  type VoiceMeterControl,
  type XmasCompanionControl,
} from './ui-kit';
import { burstSparkles, flashVignette, floatPraise, showStageBanner } from './vfx';

interface WordPill {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
  baseY: number;
}

/** 圣诞提示类关卡（寻宝、跑酷、NPC 解谜、Boss 战）的共享画面框架。 */
export abstract class PromptScene extends Phaser.Scene {
  sim!: PromptSim;
  protected lifetime!: AbortController;
  protected session?: AbortController;
  protected finishing = false;
  protected paused = false;
  protected sky!: XmasSkyControl;

  private wordPills: WordPill[] = [];
  private hintTextObj?: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private promptLabel!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private progressText!: Phaser.GameObjects.Text;
  private progressDots: Phaser.GameObjects.Arc[] = [];
  private comboContainer!: Phaser.GameObjects.Container;
  private comboText!: Phaser.GameObjects.Text;
  private companion!: XmasCompanionControl;
  private voiceMeter!: VoiceMeterControl;
  private correctionOverlay!: Phaser.GameObjects.Container;
  private recoveryOverlay?: Phaser.GameObjects.Container;
  private targetRevealed = true;
  private currentItemKey = '';
  private finaleBannerShown = false;

  preload(): void {
    preloadXmasArt(this);
  }

  init(data: { levelId?: number } = {}): void {
    const level = findPromptLevel(data.levelId ?? 0);
    if (!level) throw new Error(`unknown xmas prompt level: ${data.levelId}`);
    this.sim = new PromptSim(level);
    this.lifetime = new AbortController();
    this.session = undefined;
    this.finishing = false;
    this.paused = false;
    this.wordPills = [];
    this.hintTextObj = undefined;
    this.progressDots = [];
    this.recoveryOverlay = undefined;
    this.targetRevealed = true;
    this.currentItemKey = '';
    this.finaleBannerShown = false;
  }

  create(): void {
    this.sky = addXmasSky(this, { moon: false });
    soundControl(this.lifetime.signal);

    // 顶部状态栏
    this.add.rectangle(W / 2, 40, W, 80, 0x091329, 0.72).setDepth(10);
    xmasButton(this, 95, 42, '← 小镇', () => this.scene.start('xmas-map'), {
      width: 150, height: 50, size: 21, color: 0x264b8a,
    }).setDepth(11);
    label(this, 192, 24, `${this.sim.level.id}  ${this.sim.level.title}`, 27, '#ffffff', true)
      .setDepth(11)
      .setStroke('#07122b', 4);

    // 圆点进度条 + 轮次数字
    const total = this.sim.level.prompts.length;
    const dotSpacing = total > 8 ? 15 : 18;
    const startDotX = W - 210 - (total - 1) * dotSpacing;
    for (let i = 0; i < total; i++) {
      const dot = this.add.circle(startDotX + i * dotSpacing, 38, 5, 0x3b5487, 0.9).setDepth(11);
      this.progressDots.push(dot);
    }
    this.progressText = label(this, W - 210 - total * dotSpacing - 14, 27, '', 19, '#a8d4ff', true)
      .setOrigin(1, 0)
      .setDepth(11);
    this.livesText = label(this, W - 26, 24, '', 23, '#ffaaaa', true).setOrigin(1, 0).setDepth(11);

    // 右上角连击徽章
    const comboBg = this.add.rectangle(0, 0, 140, 32, 0xb83333, 0.95).setStrokeStyle(2, 0xffd84a);
    this.comboText = label(this, 0, 0, '', 17, '#ffd84a', true).setOrigin(0.5);
    this.comboContainer = this.add.container(W - 96, 68, [comboBg, this.comboText]).setDepth(12).setVisible(false);

    // 舞台区域由各小游戏子类构建
    this.buildStage();

    // 纠正提示横幅
    this.correctionOverlay = this.add.container(0, 0, [
      this.add.rectangle(W / 2, 285, W - 140, 118, 0x0e1d42, 0.93).setStrokeStyle(3, 0xffd84a, 0.85),
      label(this, W / 2, 262, '别着急，跟伙伴慢慢说 💡', 32, '#ffd84a', true).setOrigin(0.5),
      label(this, W / 2, 310, '跟读命中后就继续前进', 22, '#e3eeff').setOrigin(0.5),
    ]).setDepth(20).setVisible(false);

    // 底部雪顶跟读交互卡
    snowCard(this, W / 2, 622, W - 32, 250, { fill: 0x122349, alpha: 0.95, stroke: 0x6ea0eb }).setDepth(10);
    this.companion = createXmasCompanion(this, 82, 578, 86);
    this.companion.container.setDepth(11);
    this.voiceMeter = createVoiceMeter(this, 168, 526);
    this.voiceMeter.container.setDepth(11);

    this.statusText = label(this, 206, 513, '', 23, '#a8d4ff', true).setDepth(11);
    this.promptLabel = label(this, 206, 547, '', 22, '#ffd84a', true).setDepth(11);

    if (inputMode === 'keys') {
      const choices: [Verdict, string][] = [
        ['hit', '1 命中'],
        ['partial', '2 部分命中'],
        ['miss', '3 说错'],
        ['silence', '4 沉默'],
      ];
      choices.forEach(([verdict, text], i) => xmasButton(this, 145 + i * 244, 700, text, () => {
        const input = speechInput();
        if (input instanceof KeyboardSpeechInput) input.press(verdict);
      }, { width: 220, height: 52, size: 22, color: 0x2d4f92 }).setDepth(11));
    }

    const visibility = () => {
      if (!document.hidden || this.finishing) return;
      this.session?.abort();
      stopSpeaking();
      gameAudio.pause();
      this.paused = true;
      this.voiceMeter.setMode('idle');
      this.companion.setMood('idle');
      this.showRecovery('已暂停。准备好后继续。', () => this.startTurns());
    };
    document.addEventListener('visibilitychange', visibility);

    const cleanup = () => {
      this.lifetime.abort();
      this.session?.abort();
      stopSpeaking();
      setVoiceInterimListener(undefined);
      gameAudio.setDucked(false);
      gameAudio.pause();
      document.removeEventListener('visibilitychange', visibility);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);

    setVoiceInterimListener((heard) => {
      if (!this.paused && !this.finishing) {
        if (this.targetRevealed) {
          this.wordPills.forEach((pill, i) => {
            const matched = heard.matched[i];
            pill.bg.setFillStyle(matched ? 0x227a4d : 0x1f3a70, 0.96);
            pill.bg.setStrokeStyle(2, matched ? 0x92f2a1 : 0x6ea0eb, 0.9);
            pill.text.setColor(matched ? '#92f2a1' : '#ffffff');
          });
        }
        this.onInterimMatch?.(heard, this.sim.current);
      }
    });

    this.refreshHeader();
    this.showPrompt(this.sim.current, this.sim.current.demo !== 'never');
    this.startTurns();
  }

  protected abstract buildStage(): void;
  protected abstract onState(state: 'cue' | 'demo' | 'listen' | 'feedback', item: PromptItem): void;
  protected abstract onEvent(event: PromptEvent): void;
  protected onInterimMatch?(_heard: Heard, _item: PromptItem): void;

  protected afterSuccess(_item: PromptItem, _signal: AbortSignal): Promise<void> {
    return Promise.resolve();
  }

  protected setBubbleStatus(text: string): void {
    this.statusText.setText(text);
  }

  private startTurns(): void {
    this.recoveryOverlay?.destroy();
    this.session?.abort();
    const session = new AbortController();
    this.session = session;
    this.paused = false;
    gameAudio.resume();

    void runPromptTurns(this.sim, {
      input: speechInput(),
      say: (text, lang, signal) => say(text, { lang, rate: 0.9, signal }),
      demo: (text, rate, sung, signal) => {
        const currentItem = this.sim.current;
        const onWord = (charIndex: number) => {
          if (signal.aborted || !this.targetRevealed) return;
          const idx = displayWords(text.slice(0, charIndex)).length;
          this.wordPills.forEach((pill, i) => {
            const active = i === idx;
            pill.bg.setFillStyle(active ? 0xffd84a : 0x1f3a70, 0.96);
            pill.bg.setStrokeStyle(2, active ? 0xffffff : 0x6ea0eb, 0.9);
            pill.text.setColor(active ? '#091329' : '#ffffff');
            pill.container.setY(active ? pill.baseY - 6 : pill.baseY);
          });
        };
        if (sung && hasSingingVoice(text)) return speak(text, { rate, signal, onWord });
        if (sung) return singXmasOrSay(text, { trackKey: currentItem.trackKey, rate, signal, onWord });
        return say(text, { rate, signal, onWord });
      },
      wait: waitForFeedback,
      state: (state, item) => {
        if (state === 'demo' && item.sung && this.sim.level.kind !== 'boss' && !this.finaleBannerShown) {
          this.finaleBannerShown = true;
          showStageBanner(this, '🎶 圣诞大合唱时间！', '跟着真人旋律齐声唱完这首圣诞歌 ✨');
        }
        gameAudio.setDucked(inputMode === 'voice' && state === 'listen');
        const reveal = state === 'demo' || this.sim.phase === 'correcting' || item.demo !== 'never';
        this.showPrompt(item, reveal);
        if (state === 'listen' && this.targetRevealed) {
          this.resetWordPills();
        }
        this.statusText.setText(this.statusMessage(state, item));
        this.correctionOverlay.setVisible(this.sim.phase === 'correcting');
        this.voiceMeter.setMode(state === 'demo' ? 'demo' : state === 'listen' ? 'listen' : 'idle');
        if (state === 'cue') this.companion.setMood('idle');
        else if (state === 'demo') this.companion.setMood('demo');
        else if (state === 'listen') this.companion.setMood('listen');
        this.onState(state, item);
      },
      heard: (item, heard) => this.showHeard(item, heard),
      events: (events) => {
        for (const event of events) {
          this.handleEventFeedback(event);
          this.onEvent(event);
        }
        this.refreshHeader();
        this.correctionOverlay.setVisible(this.sim.phase === 'correcting');
      },
      recover: (error, signal) => new Promise<void>((resolve) => {
        this.paused = true;
        gameAudio.pause();
        this.voiceMeter.setMode('idle');
        this.companion.setMood('idle');
        const done = () => { signal.removeEventListener('abort', done); resolve(); };
        signal.addEventListener('abort', done, { once: true });
        this.showRecovery(speechErrorHint(error), () => {
          this.paused = false;
          gameAudio.resume();
          done();
        });
      }),
      afterSuccess: (item, signal) => this.afterSuccess(item, signal),
    }, session.signal).then(() => {
      if (!session.signal.aborted && !this.lifetime.signal.aborted && this.sim.ended) {
        this.finish();
      }
    }).catch(() => {
      if (!session.signal.aborted && !this.lifetime.signal.aborted) {
        this.paused = true;
        gameAudio.pause();
        this.showRecovery('跟读暂时中断，请重试。', () => this.startTurns());
      }
    });
  }

  private statusMessage(state: 'cue' | 'demo' | 'listen' | 'feedback', item: PromptItem): string {
    if (state === 'cue') {
      if (this.sim.level.kind === 'gifts') return '小朋友在说话… 👂';
      if (this.sim.level.kind === 'boss') return '雪怪王在喊… ❄️';
      return '请听提示 👂';
    }
    if (state === 'demo') {
      if (item.sung) return this.sim.phase === 'correcting' ? '慢速合唱纠正中 🎶' : '伙伴真人领唱中 🎶';
      return this.sim.phase === 'correcting' ? '慢速纠正中 💡' : '伙伴示范中 👂';
    }
    if (state === 'listen') {
      if (item.sung) return this.sim.phase === 'correcting' ? '慢速纠正 · 轮到你唱啦 🎤' : '轮到你唱啦 🎤';
      return this.sim.phase === 'correcting' ? '慢速纠正中 · 轮到你说啦 🎤' : '轮到你说啦 🎤';
    }
    return '';
  }

  private showPrompt(item: PromptItem, revealTarget: boolean): void {
    const key = `${this.sim.index}:${item.target}`;
    if (key !== this.currentItemKey) {
      this.currentItemKey = key;
      this.targetRevealed = revealTarget;
    } else if (revealTarget) {
      this.targetRevealed = true;
    }

    const hideGiftHint = this.sim.level.kind === 'gifts' && !this.targetRevealed;
    this.promptLabel.setText(hideGiftHint ? '🎁 听一听小朋友想要什么礼物？' : `${item.emoji}  ${item.label ?? ''}`);

    this.clearWordPills();
    if (!this.targetRevealed) {
      const hint = this.sim.level.kind === 'gifts' ? '说出正确的礼物英文名字' : '说出对应的英文单词或短语';
      this.hintTextObj = label(this, W / 2 + 30, 614, hint, 29, '#cfe4ff', true).setOrigin(0.5).setDepth(11);
      return;
    }

    const parts = displayWords(item.target);
    const fontSize = parts.length > 5 ? 25 : 31;
    const baseY = 615;
    const padX = 16;
    const pillH = parts.length > 5 ? 44 : 50;
    const gap = 10;

    const specs = parts.map((word) => {
      const txt = label(this, 0, 0, word, fontSize, '#ffffff', true).setOrigin(0.5);
      const pw = Math.max(54, txt.width + padX * 2);
      const bg = this.add.rectangle(0, 0, pw, pillH, 0x1f3a70, 0.96)
        .setStrokeStyle(2, 0x6ea0eb, 0.9);
      const container = this.add.container(0, baseY, [bg, txt]).setDepth(11);
      return { container, bg, text: txt, width: pw, baseY };
    });

    const totalW = specs.reduce((s, p) => s + p.width, 0) + (specs.length - 1) * gap;
    let cursorX = Math.max(175, (W - totalW) / 2);
    for (const s of specs) {
      s.container.setX(cursorX + s.width / 2);
      this.wordPills.push({ container: s.container, bg: s.bg, text: s.text, baseY: s.baseY });
      cursorX += s.width + gap;
    }
  }

  private clearWordPills(): void {
    this.hintTextObj?.destroy();
    this.hintTextObj = undefined;
    for (const pill of this.wordPills) pill.container.destroy();
    this.wordPills = [];
  }

  private resetWordPills(): void {
    for (const pill of this.wordPills) {
      pill.container.setY(pill.baseY);
      pill.bg.setFillStyle(0x1f3a70, 0.96).setStrokeStyle(2, 0x6ea0eb, 0.9);
      pill.text.setColor('#ffffff');
    }
  }

  private showHeard(item: PromptItem, heard: Heard): void {
    this.showPrompt(item, true);
    this.wordPills.forEach((pill, i) => {
      pill.container.setY(pill.baseY);
      const matched = heard.matched[i];
      pill.bg.setFillStyle(matched ? 0x227a4d : 0x5c2b3c, 0.96);
      pill.bg.setStrokeStyle(2, matched ? 0x92f2a1 : 0xff9b7a, 0.95);
      pill.text.setColor(matched ? '#92f2a1' : '#ffd5bd');
      if (matched) burstSparkles(this, pill.container.x, pill.baseY - 12, 0x92f2a1, 4, 28);
    });
    const hints: Record<Verdict, string> = {
      hit: '太棒了！命中！✨',
      partial: '很接近啦！试着说得更完整',
      miss: this.sim.level.missCostsLife ? '差一点点，加油！' : '没关系，再跟伙伴说一次！',
      silence: 'Sing with me! 大声说出来吧！',
    };
    this.statusText.setText(hints[heard.verdict]);
  }

  private handleEventFeedback(event: PromptEvent): void {
    if (event.type === 'success') {
      this.companion.setMood('cheer');
      gameAudio.playXmas('jingleChime', event.combo);
      const praise = event.combo >= 2
        ? `COMBO ×${event.combo} 🔥`
        : event.verdict === 'hit' ? 'PERFECT! ✨' : 'GOOD! 👍';
      floatPraise(this, W / 2, 430, praise, event.verdict === 'hit' ? '#ffd84a' : '#92f2a1');
    } else if (event.type === 'fail') {
      this.companion.setMood('encourage');
      gameAudio.playXmas('softBonk');
      if (event.lifeLost) {
        flashVignette(this, 0xff4d6d, 0.3, 280);
        this.tweens.add({ targets: this.livesText, scale: 1.24, duration: 90, yoyo: true });
      }
    }
  }

  private refreshHeader(): void {
    const total = this.sim.level.prompts.length;
    const step = Math.min(this.sim.index + 1, total);
    this.progressText.setText(`${step}/${total}`);
    this.livesText.setText(`❤️ ×${this.sim.lives}`);

    this.progressDots.forEach((dot, i) => {
      if (i < this.sim.index) {
        dot.setFillStyle(0xffd84a, 1).setScale(1);
      } else if (i === this.sim.index && !this.sim.ended) {
        dot.setFillStyle(0x8ef2ff, 1).setScale(1.3);
      } else {
        dot.setFillStyle(0x3b5487, 0.75).setScale(0.95);
      }
    });

    if (this.sim.combo >= 2 && !this.sim.ended) {
      this.comboContainer.setVisible(true);
      this.comboText.setText(`🔥 COMBO ×${this.sim.combo}`);
      this.comboContainer.setScale(0.75);
      this.tweens.add({ targets: this.comboContainer, scale: 1, duration: 180, ease: 'Back.Out' });
    } else {
      this.comboContainer.setVisible(false);
    }
  }

  private showRecovery(message: string, retry: () => void): void {
    this.recoveryOverlay?.destroy();
    this.recoveryOverlay = this.add.container(0, 0, [
      this.add.rectangle(W / 2, 310, W - 30, 320, 0x0d1a3a, 0.97).setStrokeStyle(3, 0x6ea0eb),
      label(this, W / 2, 235, message, 25).setOrigin(0.5).setAlign('center').setWordWrapWidth(850),
      xmasButton(this, W / 2, 390, '继续', () => { this.recoveryOverlay?.destroy(); retry(); }, { color: 0x2a54a1 }),
    ]).setDepth(30);
  }

  private finish(): void {
    if (this.finishing) return;
    this.finishing = true;
    this.session?.abort();
    stopSpeaking();
    this.voiceMeter.setMode('idle');
    const won = this.sim.phase === 'won';
    gameAudio.setDucked(false);
    gameAudio.playXmas(won ? 'fanfare' : 'softBonk');
    if (won) saveStars(this.sim.level.id, this.sim.stars);
    this.time.delayedCall(900, () => {
      if (this.lifetime.signal.aborted) return;
      this.scene.start('result', {
        levelId: this.sim.level.id,
        won,
        stars: this.sim.stars,
        maxCombo: this.sim.maxCombo,
        accuracy: this.sim.accuracy,
      });
    });
  }
}
