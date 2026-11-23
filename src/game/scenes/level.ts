import Phaser from 'phaser';
import { hasSingingVoice, say, singXmasOrSay, speak, stopSpeaking } from '../../audio/tts';
import { CATALOG } from '../../content/catalog';
import { LEVELS } from '../../content/levels';
import { displayWords, type Verdict } from '../../judge/judge';
import { LevelSim, type CurrentLine, type SimEvent } from '../../level/sim';
import { KeyboardSpeechInput } from '../../speech/keyboard-input';
import type { Heard } from '../../speech/speech-input';
import { consent } from '../../privacy/consent';
import { LocalRecorder, recordingSupport, type RecordedClip, type RecordingFailure, type RecordingResult } from '../../recording/recorder';
import { XMAS_CATALOG, XMAS_TD_LEVELS } from '../../xmas/content';
import { drawSceneProp, drawTower, drawZombie, setZombieHp, towerColor } from '../looks';
import { openRecordingOptions, recordingButton, recordingFailureHint } from '../recording-ui';
import { saveStars } from '../progress';
import { metrics } from '../metrics';
import { gameAudio, soundControl } from '../audio';
import { inputMode, setVoiceInterimListener, speechErrorHint, speechInput } from '../services';
import { runTurns, waitForFeedback } from '../turn-loop';
import { ART } from '../../art/manifest';
import { preloadArt } from '../art';
import { button, label, W } from '../ui';
import { preloadXmasArt, xmasArtImage } from '../xmas-art';
import { addXmasSky } from './xmas/sky';
import { createXmasCompanion } from './xmas/ui-kit';
import { burstSparkles, flyWithTrail } from './xmas/vfx';

const FIELD_LEFT = 145;
const FIELD_WIDTH = 820;
const FIELD_TOP = 200;
const LANE_HEIGHT = 112;

export class LevelScene extends Phaser.Scene {
  private sim!: LevelSim;
  private session?: AbortController;
  private finishing = false;
  private paused = false;
  private zombies = new Map<number, Phaser.GameObjects.Container>();
  private zombieAuras = new Map<number, Phaser.GameObjects.Arc>();
  private zombieTraits = new Map<number, Phaser.GameObjects.Text>();
  private towers = new Map<number, Phaser.GameObjects.Container>();
  private fullSongAbort?: AbortController;
  private words: Phaser.GameObjects.Text[] = [];
  private status!: Phaser.GameObjects.Text;
  private lives!: Phaser.GameObjects.Text;
  private song!: Phaser.GameObjects.Text;
  private energy!: Phaser.GameObjects.Rectangle;
  private correction!: Phaser.GameObjects.Container;
  private recovery?: Phaser.GameObjects.Container;
  private readonly recorder = new LocalRecorder();
  private recordingLifetime!: AbortController;
  private recordingPending?: Promise<RecordingResult>;
  private recordingBusy = false;
  private recordingFailure?: RecordingFailure;
  private clip?: RecordedClip;
  private recordingControl?: HTMLButtonElement;
  private closeRecordingDialog?: () => void;

  constructor() { super('level'); }

  preload(): void {
    if (this.sim.level.theme === 'xmas') preloadXmasArt(this);
    else preloadArt(this);
  }

  init(data: { levelId: number }): void {
    const level = [...LEVELS, ...XMAS_TD_LEVELS].find((item) => item.id === data.levelId) ?? LEVELS[0];
    this.sim = new LevelSim(level, level.theme === 'xmas' ? XMAS_CATALOG : CATALOG);
    this.finishing = false;
    this.paused = false;
    this.zombies = new Map();
    this.zombieAuras = new Map();
    this.zombieTraits = new Map();
    this.towers = new Map();
    this.fullSongAbort?.abort();
    this.fullSongAbort = undefined;
    this.words = [];
    this.recovery = undefined;
    this.recordingLifetime = new AbortController();
    this.recordingPending = undefined;
    this.recordingBusy = false;
    this.recordingFailure = undefined;
    this.clip = undefined;
    this.closeRecordingDialog = undefined;
  }

  create(): void {
    const { level } = this.sim;
    const xmas = level.theme === 'xmas';
    if (!xmas) metrics.levelStarted(level.id);
    if (xmas) addXmasSky(this, { moon: false });
    soundControl(this.recordingLifetime.signal);
    button(this, 95, 42, xmas ? '← 小镇' : '← 选关', () => this.scene.start(xmas ? 'xmas-map' : 'levels'), { width: 150, height: 54, size: 22 });
    label(this, 205, 24, `${level.id}  ${level.title}`, 30, '#ffffff', true);
    this.lives = label(this, W - 30, 28, '', 25, '#ffaaaa').setOrigin(1, 0);
    this.song = label(this, 32, 94, '', 23, '#ffd84a');
    button(this, 578, 108, '♪ 整首示范', () => this.playFullSongDemo(), { width: 148, height: 40, size: 18 });
    label(this, 690, 96, '能量', 22);
    this.add.rectangle(756, 98, 236, 24, 0x443355).setOrigin(0);
    this.energy = this.add.rectangle(756, 98, 0, 24, 0xffd84a).setOrigin(0);

    const artLoaded = xmas
      ? this.textures.exists('xmas-bg-lanes')
      : this.textures.exists(ART.battlefield.key);
    for (let lane = 0; lane < level.lanes; lane++) {
      const y = this.laneY(lane);
      // 有素材时让背景自己呈现三路；没有素材时才用纯色路带。
      if (!artLoaded) {
        const laneColor = xmas ? (lane % 2 ? 0x264b78 : 0x2d588a) : (lane % 2 ? 0x315b49 : 0x396651);
        this.add.rectangle(FIELD_LEFT - 30, y, FIELD_WIDTH + 60, LANE_HEIGHT - 6, laneColor).setOrigin(0, 0.5);
      }
      for (let slot = 0; slot < level.slots; slot++) {
        const slotColor = xmas ? 0x173157 : 0x183d36;
        const fillAlpha = artLoaded ? (xmas ? 0.08 : 0.14) : 0.6;
        const strokeAlpha = artLoaded ? (xmas ? 0.28 : 0.2) : 0.25;
        this.add.rectangle(this.fieldX(slot + 0.5), y, 72, 76, slotColor, fillAlpha).setStrokeStyle(2, 0xffffff, strokeAlpha);
      }
    }
    if (xmas) {
      const lanesBg = xmasArtImage(this, 'xmas-bg-lanes', 880);
      if (lanesBg) {
        lanesBg.setPosition(W / 2, this.laneY((level.lanes - 1) / 2))
          .setDisplaySize(FIELD_WIDTH + 60, level.lanes * LANE_HEIGHT)
          .setDepth(-10);
      }
      this.add.circle(80, 320, 48, 0xffd84a, 0.18).setDepth(1);
      label(this, 78, 306, '🎄', 84).setOrigin(0.5).setDepth(2);
      label(this, 96, 362, '🎁', 40).setOrigin(0.5).setDepth(2);
      label(this, 64, 424, '圣诞树', 20, '#92f2a1', true).setOrigin(0.5).setStroke('#07122b', 4).setDepth(2);
    } else {
      this.drawBattlefield(level.lanes);
      drawSceneProp(this, 'crystal').setPosition(88, 322);
      label(this, 64, 424, '水晶', 20, '#b8f4ff').setOrigin(0.5);
    }
    this.add.rectangle(W / 2, 625, W - 32, 244, xmas ? 0x14254a : 0x302442)
      .setStrokeStyle(2, xmas ? 0x6ea0eb : 0x78628c);
    // 伙伴用素材本身表示，不再重复一个文字标签。
    if (xmas) createXmasCompanion(this, 60, 558, 86);
    else drawSceneProp(this, 'companion').setPosition(58, 554);
    this.status = label(this, 125, 520, '', 24, '#e8e0fa');
    label(this, W - 34, 565, xmas ? '圣诞歌旋律领唱示范' : '伙伴旋律领唱示范', 15, '#b4a8c8').setOrigin(1, 0);

    this.correction = this.add.container(0, 0, [
      this.add.rectangle(W / 2, 326, W, 348, 0x20182e, 0.8),
      label(this, W / 2, 300, xmas ? '雪怪暂停了，跟伙伴慢慢说' : '僵尸暂停了，跟伙伴慢慢说', 34, '#ffd84a', true).setOrigin(0.5),
      label(this, W / 2, 355, xmas ? '跟读命中后继续守护圣诞树' : '跟读命中后继续保护水晶', 24).setOrigin(0.5),
    ]).setDepth(20).setVisible(false);

    if (inputMode === 'keys') {
      const choices: [Verdict, string][] = [['hit', '1 命中'], ['partial', '2 部分命中'], ['miss', '3 说错'], ['silence', '4 沉默']];
      choices.forEach(([verdict, text], i) => button(this, 145 + i * 244, 700, text, () => {
        const input = speechInput();
        if (input instanceof KeyboardSpeechInput) input.press(verdict);
      }, { width: 220, height: 54, size: 23 }));
    }

    this.recordingControl = recordingButton(() => {
      if (this.recordingBusy) this.recorder.cancel();
      else this.openRecording();
    });
    const visibility = () => {
      if (!document.hidden || this.finishing) return;
      this.closeRecordingDialog?.();
      this.recorder.cancel();
      this.session?.abort();
      stopSpeaking();
      gameAudio.pause();
      this.paused = true;
      this.showRecovery('已暂停。准备好后继续跟读。', () => this.startTurns());
    };
    document.addEventListener('visibilitychange', visibility);
    const cleanup = () => {
      this.recordingLifetime.abort();
      this.recorder.cancel();
      this.recordingControl?.remove();
      this.recordingControl = undefined;
      this.closeRecordingDialog = undefined;
      this.recordingPending = undefined;
      this.clip = undefined;
      setVoiceInterimListener(undefined);
      this.fullSongAbort?.abort();
      this.fullSongAbort = undefined;
      this.session?.abort();
      stopSpeaking();
      gameAudio.pause();
      document.removeEventListener('visibilitychange', visibility);
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
      this.events.off(Phaser.Scenes.Events.DESTROY, cleanup);
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
    setVoiceInterimListener((heard) => {
      if (!this.paused && !this.finishing) {
        this.words.forEach((word, i) => word.setColor(heard.matched[i] ? '#92f2a1' : '#ffffff'));
      }
    });
    this.refresh();
    this.startTurns();
  }

  /** 战场背景覆盖三路；素材缺失时保留上面的纯色路带。 */
  private drawBattlefield(lanes: number): void {
    const height = lanes * LANE_HEIGHT;
    const y = this.laneY((lanes - 1) / 2);
    const art = ART.battlefield;
    if (!this.textures.exists(art.key)) return;
    // 背景垫在三路之下；上面的纯色路带只做轻微压暗，格子和单位仍然由规则状态决定。
    this.add.image(W / 2, y, art.key).setDisplaySize(FIELD_WIDTH + 60, height).setDepth(-10);
  }

  update(_time: number, delta: number): void {
    if (!this.sim || this.finishing || this.paused) return;
    // 不追赶后台或调试器暂停期间的时间；规则内部仍采用固定小步长。
    this.handle(this.sim.advance(Math.min(delta / 1000, 0.1)));
    this.refresh();
  }

  private startTurns(): void {
    this.recovery?.destroy();
    this.session?.abort();
    const session = new AbortController();
    this.session = session;
    this.paused = false;
    gameAudio.resume();
    const sim = this.sim;
    void runTurns(sim, {
      input: speechInput(),
      speak: (text, rate, signal) => {
        const onWord = (charIndex: number) => {
          if (!signal.aborted) {
            const index = displayWords(text.slice(0, charIndex)).length;
            this.words.forEach((word, i) => word.setColor(i === index ? '#ffd84a' : '#ffffff'));
          }
        };
        if (hasSingingVoice(text)) return speak(text, { rate, signal, onWord });
        if (sim.level.theme === 'xmas') return singXmasOrSay(text, { rate, signal, onWord });
        return say(text, { rate, signal, onWord });
      },
      wait: waitForFeedback,
      state: (state, line) => {
        gameAudio.setDucked(inputMode === 'voice' && state === 'listen');
        if (state === 'demo') this.showLine(line);
        else if (state === 'listen') this.words.forEach((word) => word.setColor('#ffffff'));
        this.status.setText(state === 'demo' ? (sim.phase === 'correcting' ? '伙伴慢速领唱中 ♪' : '伙伴领唱示范中，请听 ♪') : state === 'listen' ? '轮到你了，请跟唱' : '');
      },
      heard: (_line, heard) => this.showHeard(heard),
      events: (events) => { this.handle(events); this.refresh(); },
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
    }, session.signal).catch(() => {
      if (!session.signal.aborted) {
        this.paused = true;
        gameAudio.pause();
        this.showRecovery('跟读暂时中断，请重试。', () => this.startTurns());
      }
    });
  }

  private openRecording(): void {
    if (this.finishing || this.closeRecordingDialog) return;
    const lifetime = this.recordingLifetime;
    const wasPaused = this.paused;
    this.paused = true;
    gameAudio.pause();
    if (!wasPaused) {
      this.session?.abort();
      stopSpeaking();
    }
    const resume = () => {
      this.closeRecordingDialog = undefined;
      if (!wasPaused && !lifetime.signal.aborted && !document.hidden && !this.finishing) this.startTurns();
    };
    this.closeRecordingDialog = openRecordingOptions({
      experimental: !wasPaused && new URLSearchParams(location.search).get('record') === 'local',
      supported: recordingSupport(this.game.canvas).supported,
      microphoneAllowed: inputMode === 'voice' && consent.voiceAllowed,
      notice: this.recordingFailure ? recordingFailureHint(this.recordingFailure) : wasPaused ? '请先恢复跟读，再尝试本机录屏。' : undefined,
      signal: lifetime.signal,
      onClose: resume,
      onRecord: (microphone) => {
        if (lifetime.signal.aborted || wasPaused) return;
        this.clip = undefined;
        this.recordingFailure = undefined;
        this.recordingBusy = true;
        this.recordingControl!.textContent = '取消本次录屏';
        let resumed = false;
        const resumeOnce = () => { if (!resumed) { resumed = true; resume(); } };
        const pending = this.recorder.record(this.game.canvas, {
          consent: true, microphone, signal: lifetime.signal, onStarted: resumeOnce,
          captureAudio: (stream) => gameAudio.capture(stream),
        });
        this.recordingPending = pending;
        void pending.then((result) => {
          if (lifetime.signal.aborted) return;
          resumeOnce();
          this.recordingBusy = false;
          this.recordingPending = undefined;
          if (result.status === 'ready') {
            this.clip = result.clip;
            this.recordingControl!.textContent = '已录屏 · 查看说明';
          } else {
            this.recordingFailure = result.status === 'failed' ? result.reason : undefined;
            this.recordingControl!.textContent = this.recordingFailure ? '录屏未完成 · 查看说明' : '录屏与分享';
          }
        });
      },
    });
  }

  private showRecovery(message: string, retry: () => void): void {
    this.recovery?.destroy();
    this.recovery = this.add.container(0, 0, [
      this.add.rectangle(W / 2, 310, W - 30, 320, 0x20182e, 0.97),
      label(this, W / 2, 235, message, 25).setOrigin(0.5).setAlign('center').setWordWrapWidth(850),
      button(this, W / 2, 390, '继续跟读', () => { this.recovery?.destroy(); retry(); }),
    ]).setDepth(30);
  }

  private showLine(line: CurrentLine): void {
    this.words.forEach((word) => word.destroy());
    this.song.setText(`${line.song.title} · 第 ${line.index + 1}/${line.song.lines.length} 句`);
    const words = displayWords(line.text);
    const size = words.length > 8 ? 29 : 36;
    this.words = words.map((word) => label(this, 0, 602, word, size, '#ffffff', true));
    const width = this.words.reduce((sum, word) => sum + word.width, 0) + (words.length - 1) * 12;
    let x = (W - width) / 2;
    for (const word of this.words) { word.setPosition(x, 602); x += word.width + 12; }
  }

  private playFullSongDemo(): void {
    if (this.finishing) return;
    if (this.fullSongAbort) {
      this.fullSongAbort.abort();
      this.fullSongAbort = undefined;
      this.startTurns();
      return;
    }
    this.session?.abort();
    stopSpeaking();
    const abort = new AbortController();
    this.fullSongAbort = abort;
    this.paused = true;
    gameAudio.setDucked(false);
    gameAudio.resume();
    const song = this.sim.currentLine.song;
    void (async () => {
      for (let i = 0; i < song.lines.length; i++) {
        if (abort.signal.aborted || this.finishing) break;
        const text = song.lines[i];
        this.showLine({ song, index: i, text });
        this.status.setText(`整首连唱示范中（第 ${i + 1}/${song.lines.length} 句）♪`);
        const onWord = (charIndex: number) => {
          if (!abort.signal.aborted) {
            const index = displayWords(text.slice(0, charIndex)).length;
            this.words.forEach((word, idx) => word.setColor(idx === index ? '#ffd84a' : '#ffffff'));
          }
        };
        await (hasSingingVoice(text) ? speak : this.sim.level.theme === 'xmas' ? singXmasOrSay : say)(text, {
          rate: 0.85,
          signal: abort.signal,
          onWord,
        });
      }
      if (this.fullSongAbort === abort) {
        this.fullSongAbort = undefined;
        if (!this.finishing && !document.hidden) this.startTurns();
      }
    })();
  }

  private showHeard(heard: Heard): void {
    this.words.forEach((word, i) => word.setColor(heard.matched[i] ? '#92f2a1' : '#ffbb89'));
    const hints = { hit: '命中！能量充满', partial: '部分命中！试着把歌句说完整', miss: '再试一次，跟伙伴慢慢说', silence: 'Sing with me! 和伙伴再来一次' };
    this.status.setText(hints[heard.verdict]);
  }

  private handle(events: SimEvent[]): void {
    for (const event of events) {
      if (event.type === 'zombieSpawned') {
        const z = event.zombie;
        const view = drawZombie(this, z.kind);
        this.zombies.set(z.id, view);
        const auraColor = z.kind.ability === 'haste_aura' ? 0xc56bff
          : z.kind.ability === 'straw_shield' ? 0xffd84a
          : z.kind.ability === 'wave_surge' ? 0x52bde3
          : z.kind.ability === 'stone_skin' ? 0x9fb4c2
          : z.kind.ability === 'phase' ? 0xb8f4ff
          : z.kind.ability === 'sprint' ? 0xc4e86a
          : z.kind.ability === 'heavy' ? 0xd98a41
          : 0x8fd16a;
        const aura = this.add.circle(0, 0, z.kind.ability === 'haste_aura' ? 40 : 28, auraColor, z.kind.ability ? 0.16 : 0.0)
          .setStrokeStyle(z.kind.ability ? 2 : 0, auraColor, z.kind.ability ? 0.65 : 0)
          .setDepth(1);
        this.zombieAuras.set(z.id, aura);
        if (z.kind.trait) {
          const traitText = label(this, 0, 0, z.kind.trait, 13, '#ffe999', this.sim.level.theme === 'xmas').setOrigin(0.5, 0).setDepth(3);
          if (this.sim.level.theme === 'xmas') traitText.setStroke('#07122b', 4);
          this.zombieTraits.set(z.id, traitText);
        }
      } else if (event.type === 'towerBuilt') {
        if (this.sim.level.theme === 'xmas') gameAudio.playXmas('jingleChime', 1);
        else gameAudio.play('towerBuilt');
        const tower = event.tower;
        const view = drawTower(this, tower.kind).setPosition(this.fieldX(tower.x), this.laneY(tower.lane));
        this.towers.set(tower.id, view);
        this.tweens.add({ targets: view, scale: { from: 0.2, to: 1 }, duration: 250, ease: 'Back.Out' });
        if (this.sim.level.theme === 'xmas') burstSparkles(this, view.x, view.y, 0xffd84a, 10, 48);
      } else if (event.type === 'shot') {
        gameAudio.play('shot');
        const tx = this.fieldX(event.tower.x);
        const ty = this.laneY(event.tower.lane);
        const zx = this.fieldX(event.zombie.x);
        const zy = this.laneY(event.zombie.lane);
        if (this.sim.level.theme === 'xmas') {
          const glyph = event.tower.kind.id === 'bell' ? '🎵' : '🎁';
          const proj = label(this, tx, ty, glyph, 24).setOrigin(0.5).setDepth(6);
          flyWithTrail(this, proj, zx, zy, 180, towerColor(event.tower.kind), () => {
            proj.destroy();
            burstSparkles(this, zx, zy, 0x9cf0ff, 5, 24);
          });
        } else {
          const flash = this.add.line(0, 0, tx, ty, zx, zy, towerColor(event.tower.kind)).setOrigin(0).setLineWidth(4);
          this.tweens.add({ targets: flash, alpha: 0, duration: 160, onComplete: () => flash.destroy() });
        }
      } else if (event.type === 'zombieKilled' || event.type === 'crystalHit') {
        gameAudio.play(event.type);
        const view = this.zombies.get(event.zombie.id);
        if (this.sim.level.theme === 'xmas' && event.type === 'zombieKilled' && view) {
          burstSparkles(this, view.x, view.y, 0xffffff, 10, 44);
        }
        view?.destroy();
        this.zombies.delete(event.zombie.id);
        this.zombieAuras.get(event.zombie.id)?.destroy();
        this.zombieAuras.delete(event.zombie.id);
        this.zombieTraits.get(event.zombie.id)?.destroy();
        this.zombieTraits.delete(event.zombie.id);
        if (event.type === 'crystalHit') this.cameras.main.shake(150, 0.004);
      } else if (event.type === 'won' || event.type === 'lost') {
        this.finish();
      }
    }
  }

  private refresh(): void {
    this.lives.setText(`${this.sim.level.theme === 'xmas' ? '圣诞树生命' : '水晶生命'} ${this.sim.lives}`);
    this.energy.setSize(236 * Math.min(1, this.sim.energy / this.sim.rules.towerCost), 24);
    this.correction.setVisible(this.sim.phase === 'correcting');
    const t = this.sim.time;
    for (const zombie of this.sim.zombies) {
      const view = this.zombies.get(zombie.id);
      if (!view) continue;
      const baseX = this.fieldX(zombie.x);
      const baseY = this.laneY(zombie.lane);
      let offsetY = 0;
      let angle = 0;
      let alpha = 1;

      if (zombie.kind.ability === 'phase') {
        offsetY = Math.sin(t * 4 + zombie.id) * 6;
        alpha = zombie.phasing ? 0.52 : 0.94;
      } else if (zombie.kind.ability === 'flutter') {
        offsetY = -6 + Math.sin(t * 11 + zombie.id) * 7;
        angle = Math.sin(t * 11 + zombie.id) * 6;
      } else if (zombie.kind.ability === 'wave_surge') {
        offsetY = Math.sin(t * 4.8 + zombie.id) * 5;
        angle = zombie.surging ? -7 : 4;
      } else if (zombie.kind.ability === 'sprint') {
        offsetY = -Math.abs(Math.sin(t * 9 + zombie.id)) * 5;
        angle = zombie.sprinting ? -8 : -2;
      } else if (zombie.kind.ability === 'heavy' || zombie.kind.ability === 'stone_skin') {
        offsetY = Math.abs(Math.sin(t * 3.2 + zombie.id)) * 3;
        angle = Math.sin(t * 3.2 + zombie.id) * 3;
      }

      view.setPosition(baseX, baseY + offsetY);
      view.setAngle(angle);
      view.setAlpha(alpha);
      setZombieHp(view, zombie.hp / zombie.kind.hp);

      const aura = this.zombieAuras.get(zombie.id);
      if (aura) {
        aura.setPosition(baseX, baseY + offsetY + 4);
        if (zombie.kind.ability === 'straw_shield') {
          aura.setVisible((zombie.shield ?? 0) > 0);
        } else if (zombie.kind.ability === 'stone_skin') {
          aura.setFillStyle(0x9fb4c2, zombie.stoneForm ? 0.34 : 0.12);
        } else if (zombie.buffed) {
          aura.setStrokeStyle(2, 0xc56bff, 0.85);
          aura.setVisible(true);
        }
      }

      const traitLabel = this.zombieTraits.get(zombie.id);
      if (traitLabel) {
        const yOffset = zombie.kind.weakTo ? 46 : 30;
        traitLabel.setPosition(baseX, baseY + offsetY + yOffset);
        const statusSuffix = zombie.kind.ability === 'straw_shield' && (zombie.shield ?? 0) > 0 ? ' [草盾]'
          : zombie.kind.ability === 'stone_skin' && zombie.stoneForm ? ' [已石化]'
          : zombie.kind.ability === 'flutter' && zombie.dodged ? ' [已闪避]'
          : zombie.sprinting ? ' [冲刺!]'
          : zombie.surging ? ' [乘浪!]'
          : zombie.buffed ? ' [加速!]'
          : '';
        traitLabel.setText(`${zombie.kind.trait ?? ''}${statusSuffix}`);
      }
    }
  }

  private finish(): void {
    if (this.finishing) return;
    this.finishing = true;
    this.closeRecordingDialog?.();
    this.session?.abort();
    stopSpeaking();
    const won = this.sim.phase === 'won';
    gameAudio.setDucked(false);
    gameAudio.play(won ? 'won' : 'lost');
    const data = { levelId: this.sim.level.id, won, stars: this.sim.stars };
    if (won) {
      saveStars(data.levelId, data.stars);
      if (this.sim.level.theme !== 'xmas') metrics.levelCompleted(data.levelId);
    }
    const lifetime = this.recordingLifetime;
    const pending = this.recordingPending;
    this.recorder.stop();
    // 等待尾帧写入有上限；录屏出错不能阻止星级结算。
    void Promise.resolve(pending).then(() => {
      if (lifetime.signal.aborted) return;
      const clip = this.clip;
      this.clip = undefined;
      this.time.delayedCall(700, () => this.scene.start('result', { ...data, clip }));
    });
  }

  private fieldX(x: number): number { return FIELD_LEFT + x / this.sim.level.fieldLength * FIELD_WIDTH; }
  private laneY(lane: number): number { return FIELD_TOP + lane * LANE_HEIGHT; }
}
