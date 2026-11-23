import Phaser from 'phaser';
import { hasSingingVoice, say, speak, stopSpeaking } from '../../../audio/tts';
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
import { button, label, W } from '../../ui';
import { addXmasSky } from './sky';

/** 圣诞提示类关卡（寻宝、跑酷、NPC 解谜、Boss 战）的共享画面框架。 */
export abstract class PromptScene extends Phaser.Scene {
  sim!: PromptSim;
  protected lifetime!: AbortController;
  protected session?: AbortController;
  protected finishing = false;
  protected paused = false;

  private words: Phaser.GameObjects.Text[] = [];
  private statusText!: Phaser.GameObjects.Text;
  private promptEmoji!: Phaser.GameObjects.Text;
  private promptLabel!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private progressText!: Phaser.GameObjects.Text;
  private correctionOverlay!: Phaser.GameObjects.Container;
  private recoveryOverlay?: Phaser.GameObjects.Container;
  private targetRevealed = true;
  private currentItemKey = '';

  init(data: { levelId?: number } = {}): void {
    const level = findPromptLevel(data.levelId ?? 0);
    if (!level) throw new Error(`unknown xmas prompt level: ${data.levelId}`);
    this.sim = new PromptSim(level);
    this.lifetime = new AbortController();
    this.session = undefined;
    this.finishing = false;
    this.paused = false;
    this.words = [];
    this.recoveryOverlay = undefined;
    this.targetRevealed = true;
    this.currentItemKey = '';
  }

  create(): void {
    addXmasSky(this, { moon: false });
    soundControl(this.lifetime.signal);

    // 顶部状态栏
    this.add.rectangle(W / 2, 40, W, 80, 0x091329, 0.58).setDepth(10);
    button(this, 95, 42, '← 小镇', () => this.scene.start('xmas-map'), {
      width: 150, height: 54, size: 22, color: 0x264b8a,
    }).setDepth(11);
    label(this, 195, 24, `${this.sim.level.id}  ${this.sim.level.title}`, 28, '#ffffff', true).setDepth(11);
    this.progressText = label(this, W - 185, 27, '', 22, '#a8d4ff', true).setOrigin(1, 0).setDepth(11);
    this.livesText = label(this, W - 28, 26, '', 24, '#ffaaaa', true).setOrigin(1, 0).setDepth(11);

    // 舞台区域由各小游戏子类构建
    this.buildStage();

    // 纠正提示横幅
    this.correctionOverlay = this.add.container(0, 0, [
      this.add.rectangle(W / 2, 285, W - 120, 120, 0x101c3a, 0.9),
      label(this, W / 2, 262, '别着急，跟伙伴慢慢说 💡', 32, '#ffd84a', true).setOrigin(0.5),
      label(this, W / 2, 310, '跟读命中后就继续前进', 22, '#e3eeff').setOrigin(0.5),
    ]).setDepth(20).setVisible(false);

    // 底部跟读提示卡
    this.add.rectangle(W / 2, 622, W - 32, 252, 0x162547, 0.94)
      .setStrokeStyle(2, 0x5c84c7)
      .setDepth(10);
    this.promptEmoji = label(this, 92, 578, '', 64).setOrigin(0.5).setDepth(11);
    this.statusText = label(this, 165, 514, '', 23, '#a8d4ff', true).setDepth(11);
    this.promptLabel = label(this, 165, 548, '', 22, '#ffd84a').setDepth(11);

    if (inputMode === 'keys') {
      const choices: [Verdict, string][] = [
        ['hit', '1 命中'],
        ['partial', '2 部分命中'],
        ['miss', '3 说错'],
        ['silence', '4 沉默'],
      ];
      choices.forEach(([verdict, text], i) => button(this, 145 + i * 244, 700, text, () => {
        const input = speechInput();
        if (input instanceof KeyboardSpeechInput) input.press(verdict);
      }, { width: 220, height: 54, size: 23, color: 0x2d4f92 }).setDepth(11));
    }

    const visibility = () => {
      if (!document.hidden || this.finishing) return;
      this.session?.abort();
      stopSpeaking();
      gameAudio.pause();
      this.paused = true;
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
      if (!this.paused && !this.finishing && this.targetRevealed) {
        this.words.forEach((word, i) => word.setColor(heard.matched[i] ? '#92f2a1' : '#ffffff'));
      }
    });

    this.refreshHeader();
    this.showPrompt(this.sim.current, this.sim.current.demo !== 'never');
    this.startTurns();
  }

  protected abstract buildStage(): void;
  protected abstract onState(state: 'cue' | 'demo' | 'listen' | 'feedback', item: PromptItem): void;
  protected abstract onEvent(event: PromptEvent): void;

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
        const fn = sung && hasSingingVoice(text) ? speak : say;
        return fn(text, {
          rate,
          signal,
          onWord: (charIndex) => {
            if (!signal.aborted && this.targetRevealed) {
              const idx = displayWords(text.slice(0, charIndex)).length;
              this.words.forEach((word, i) => word.setColor(i === idx ? '#ffd84a' : '#ffffff'));
            }
          },
        });
      },
      wait: waitForFeedback,
      state: (state, item) => {
        gameAudio.setDucked(inputMode === 'voice' && state === 'listen');
        const reveal = state === 'demo' || this.sim.phase === 'correcting' || item.demo !== 'never';
        this.showPrompt(item, reveal);
        if (state === 'listen' && this.targetRevealed) {
          this.words.forEach((word) => word.setColor('#ffffff'));
        }
        this.statusText.setText(this.statusMessage(state));
        this.correctionOverlay.setVisible(this.sim.phase === 'correcting');
        this.onState(state, item);
      },
      heard: (item, heard) => this.showHeard(item, heard),
      events: (events) => {
        for (const event of events) {
          this.handleEventAudio(event);
          this.onEvent(event);
        }
        this.refreshHeader();
        this.correctionOverlay.setVisible(this.sim.phase === 'correcting');
      },
      recover: (error, signal) => new Promise<void>((resolve) => {
        this.paused = true;
        gameAudio.pause();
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

  private statusMessage(state: 'cue' | 'demo' | 'listen' | 'feedback'): string {
    if (state === 'cue') {
      if (this.sim.level.kind === 'gifts') return '小朋友在说话… 👂';
      if (this.sim.level.kind === 'boss') return '雪怪王在喊… ❄️';
      return '请听提示 👂';
    }
    if (state === 'demo') {
      return this.sim.phase === 'correcting' ? '慢速纠正中 💡' : '伙伴示范中 👂';
    }
    if (state === 'listen') {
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
    this.promptEmoji.setText(hideGiftHint ? '🎁' : item.emoji);
    this.promptLabel.setText(hideGiftHint ? '听一听小朋友想要什么礼物？' : (item.label ?? ''));

    this.words.forEach((word) => word.destroy());
    if (!this.targetRevealed) {
      const hintText = this.sim.level.kind === 'gifts' ? '说出正确的礼物英文名字' : '说出对应的英文单词或短语';
      this.words = [label(this, W / 2, 608, hintText, 30, '#cfe4ff').setOrigin(0.5, 0).setDepth(11)];
      return;
    }

    const parts = displayWords(item.target);
    const size = parts.length > 5 ? 30 : 38;
    this.words = parts.map((word) => label(this, 0, 602, word, size, '#ffffff', true).setDepth(11));
    const width = this.words.reduce((sum, word) => sum + word.width, 0) + (parts.length - 1) * 14;
    let x = Math.max(165, (W - width) / 2);
    for (const word of this.words) {
      word.setPosition(x, 602);
      x += word.width + 14;
    }
  }

  private showHeard(item: PromptItem, heard: Heard): void {
    this.showPrompt(item, true);
    this.words.forEach((word, i) => word.setColor(heard.matched[i] ? '#92f2a1' : '#ffbb89'));
    const hints: Record<Verdict, string> = {
      hit: '太棒了！命中！✨',
      partial: '很接近啦！试着说得更完整',
      miss: this.sim.level.missCostsLife ? '差一点点，加油！' : '没关系，再跟伙伴说一次！',
      silence: 'Sing with me! 大声说出来吧！',
    };
    this.statusText.setText(hints[heard.verdict]);
  }

  private handleEventAudio(event: PromptEvent): void {
    if (event.type === 'success') {
      gameAudio.play(this.sim.level.kind === 'boss' ? 'shot' : 'towerBuilt');
    } else if (event.type === 'fail' && event.lifeLost) {
      gameAudio.play('crystalHit');
    }
  }

  private refreshHeader(): void {
    const total = this.sim.level.prompts.length;
    const step = Math.min(this.sim.index + 1, total);
    this.progressText.setText(`第 ${step} / ${total} 轮`);
    this.livesText.setText(`❤️ ×${this.sim.lives}`);
  }

  private showRecovery(message: string, retry: () => void): void {
    this.recoveryOverlay?.destroy();
    this.recoveryOverlay = this.add.container(0, 0, [
      this.add.rectangle(W / 2, 310, W - 30, 320, 0x101c3a, 0.97),
      label(this, W / 2, 235, message, 25).setOrigin(0.5).setAlign('center').setWordWrapWidth(850),
      button(this, W / 2, 390, '继续', () => { this.recoveryOverlay?.destroy(); retry(); }),
    ]).setDepth(30);
  }

  private finish(): void {
    if (this.finishing) return;
    this.finishing = true;
    this.session?.abort();
    stopSpeaking();
    const won = this.sim.phase === 'won';
    gameAudio.setDucked(false);
    gameAudio.play(won ? 'won' : 'lost');
    if (won) saveStars(this.sim.level.id, this.sim.stars);
    this.time.delayedCall(900, () => {
      if (this.lifetime.signal.aborted) return;
      this.scene.start('result', {
        levelId: this.sim.level.id,
        won,
        stars: this.sim.stars,
      });
    });
  }
}
