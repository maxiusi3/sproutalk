import Phaser from 'phaser';
import { singXmasOrSay, stopSpeaking } from '../../../audio/tts';
import { getXmasSongScores } from '../../../audio/xmas-melody';
import { displayWords, type Verdict } from '../../../judge/judge';
import { KeyboardSpeechInput } from '../../../speech/keyboard-input';
import type { Heard } from '../../../speech/speech-input';
import {
  DEFENSE_ENEMIES,
  DEFENSE_SONG_PLAYLIST,
  DEFENSE_TOWERS,
  SANCTUARY_POS,
  XMAS_DEFENSE_WAYPOINTS,
  XMAS_PEDESTALS,
  XmasDefenseSim,
  sampleDefensePath,
  type DefenseEnemy,
  type DefenseEvent,
  type DefenseSongLine,
  type DefenseTower,
} from '../../../xmas/defense-sim';
import { gameAudio, soundControl } from '../../audio';
import { saveStars } from '../../progress';
import { inputMode, setVoiceInterimListener, speechErrorHint, speechInput } from '../../services';
import { waitForFeedback } from '../../turn-loop';
import { label, W } from '../../ui';
import { preloadXmasArt, xmasArtImage } from '../../xmas-art';
import { addXmasSky } from './sky';
import {
  createVoiceMeter,
  createXmasCompanion,
  snowCard,
  xmasButton,
  type VoiceMeterControl,
  type XmasCompanionControl,
} from './ui-kit';
import {
  burstSparkles,
  flashVignette,
  floatPraise,
  flyWithTrail,
  hitStop,
  launchConfetti,
  showStageBanner,
} from './vfx';

interface WordPill {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
  baseY: number;
}

interface PedestalView {
  id: number;
  ring: Phaser.GameObjects.Arc;
  plusText: Phaser.GameObjects.Text;
  selectHalo: Phaser.GameObjects.Arc;
  rangeCircle: Phaser.GameObjects.Arc;
  container: Phaser.GameObjects.Container;
}

interface TowerView {
  container: Phaser.GameObjects.Container;
  frenzyHalo: Phaser.GameObjects.Arc;
  starsText: Phaser.GameObjects.Text;
  lastLevel: number;
}

interface EnemyView {
  container: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Text;
  hpFill: Phaser.GameObjects.Rectangle;
  shieldRing?: Phaser.GameObjects.Arc;
  chillBadge: Phaser.GameObjects.Text;
  traitText?: Phaser.GameObjects.Text;
}

const ENEMY_ART: Readonly<Record<string, { key: string; size: number }>> = {
  snowimp: { key: 'xmas-zombie-snowimp', size: 54 },
  icecube: { key: 'xmas-zombie-icecube', size: 54 },
  frost: { key: 'xmas-zombie-frost', size: 56 },
  badsnowman: { key: 'xmas-zombie-badsnowman', size: 70 },
  snowcaptain: { key: 'xmas-boss', size: 84 },
};

const ENEMY_EMOJI: Readonly<Record<string, string>> = {
  snowimp: '🥶',
  icecube: '🧊',
  frost: '🌬️',
  badsnowman: '⛄',
  snowcaptain: '⛄👑',
};

/**
 * 第 103 关：圣诞蜿蜒石径音乐塔防（完全独立于万圣节三路僵尸关卡）。
 * - 真正使用两首完整 8 句圣诞歌曲（共 16 句）预渲染人声领唱；
 * - 唱完全部 16 句前绝不提前判胜；
 * - 支持石基点选建塔与 1→2→3 级升级、声波直击、狂热攻速与每 4 句大合唱清屏波。
 */
export class XmasDefenseScene extends Phaser.Scene {
  sim!: XmasDefenseSim;
  private lifetime!: AbortController;
  private session?: AbortController;
  private fullSongAbort?: AbortController;
  private finishing = false;
  private paused = false;

  private headerMeta!: Phaser.GameObjects.Text;
  private lineProgressText!: Phaser.GameObjects.Text;
  private progressDots: Phaser.GameObjects.Arc[] = [];
  private livesText!: Phaser.GameObjects.Text;
  private comboContainer!: Phaser.GameObjects.Container;
  private comboText!: Phaser.GameObjects.Text;
  private frenzyBadge!: Phaser.GameObjects.Text;

  private pedestals: PedestalView[] = [];
  private towers = new Map<number, TowerView>();
  private enemies = new Map<number, EnemyView>();
  private breadcrumbs: { dot: Phaser.GameObjects.Arc; phase: number }[] = [];
  private sanctuaryGlow!: Phaser.GameObjects.Arc;

  private companion!: XmasCompanionControl;
  private voiceMeter!: VoiceMeterControl;
  private statusText!: Phaser.GameObjects.Text;
  private songSubText!: Phaser.GameObjects.Text;
  private wordPills: WordPill[] = [];
  private currentLineKey = '';
  private correctionOverlay!: Phaser.GameObjects.Container;
  private recoveryOverlay?: Phaser.GameObjects.Container;

  constructor() {
    super('xmas-defense');
  }

  preload(): void {
    preloadXmasArt(this);
  }

  init(): void {
    this.sim = new XmasDefenseSim();
    this.lifetime = new AbortController();
    this.session = undefined;
    this.fullSongAbort = undefined;
    this.finishing = false;
    this.paused = false;
    this.progressDots = [];
    this.pedestals = [];
    this.towers = new Map();
    this.enemies = new Map();
    this.breadcrumbs = [];
    this.wordPills = [];
    this.currentLineKey = '';
    this.recoveryOverlay = undefined;
  }

  create(): void {
    addXmasSky(this, { background: true, moon: false, aurora: false });
    soundControl(this.lifetime.signal);

    // 顶部战斗信息栏
    this.add.rectangle(W / 2, 38, W, 76, 0x091329, 0.92).setDepth(14);
    xmasButton(this, 90, 38, '← 小镇', () => this.scene.start('xmas-map'), {
      width: 142, height: 48, size: 20, color: 0x264b8a,
    }).setDepth(15);

    label(this, 178, 12, '103  唱圣诞歌守护礼物', 24, '#ffffff', true)
      .setDepth(15)
      .setStroke('#07122b', 4);
    this.headerMeta = label(this, 178, 43, '', 16, '#ffd84a', true).setDepth(15);

    const total = this.sim.totalLines;
    const dotSpan = 13;
    const startDotX = W - 220 - (total - 1) * dotSpan;
    for (let i = 0; i < total; i++) {
      const dot = this.add.circle(startDotX + i * dotSpan, 22, 4.5, 0x3b5487, 0.9).setDepth(15);
      this.progressDots.push(dot);
    }
    this.lineProgressText = label(this, startDotX - 10, 22, '', 15, '#a8d4ff', true)
      .setOrigin(1, 0.5)
      .setDepth(15);

    xmasButton(this, 770, 52, '♪ 示范整首', () => this.playFullSongDemo(), {
      width: 128, height: 34, size: 15, color: 0x2b5096,
    }).setDepth(15);

    this.livesText = label(this, W - 26, 22, '', 23, '#ff9aa8', true)
      .setOrigin(1, 0.5)
      .setDepth(15);

    const comboBg = this.add.rectangle(0, 0, 146, 28, 0x7a1c2a, 0.94).setStrokeStyle(2, 0xffd84a, 0.95);
    this.comboText = label(this, 0, 0, '', 15, '#ffd84a', true).setOrigin(0.5);
    this.comboContainer = this.add.container(W - 98, 53, [comboBg, this.comboText]).setDepth(15).setVisible(false);

    this.frenzyBadge = label(this, W - 34, 526, '⚡ 声浪狂热!', 17, '#8ef2ff', true)
      .setOrigin(1, 0.5)
      .setStroke('#07122b', 4)
      .setDepth(12)
      .setVisible(false);

    // S 形蜿蜒石径战场背景（缺失时绘制手绘风雪地弯道）
    const pathBg = xmasArtImage(this, 'xmas-bg-defense', 1024);
    if (pathBg) {
      pathBg.setPosition(W / 2, 289).setDisplaySize(1024, 426).setDepth(-20);
    } else {
      this.drawFallbackWindingRoad();
    }

    // 路径流光粒子面包屑，指引雪怪行进方向
    for (let i = 0; i < 14; i++) {
      const phase = i / 14;
      const pt = sampleDefensePath(phase);
      const dot = this.add.circle(pt.x, pt.y, 3.2, 0xfff3c4, 0.5).setDepth(-14);
      this.breadcrumbs.push({ dot, phase });
    }

    // 左下圣诞树守护圣殿光环
    this.sanctuaryGlow = this.add.circle(SANCTUARY_POS.x, SANCTUARY_POS.y, 44, 0xffd84a, 0.14)
      .setStrokeStyle(2.5, 0xffd84a, 0.65)
      .setDepth(-10);
    label(this, SANCTUARY_POS.x, SANCTUARY_POS.y + 42, '圣诞树圣殿', 14, '#ffe999', true)
      .setOrigin(0.5)
      .setStroke('#07122b', 4)
      .setDepth(-9);

    // 6 个可点击石基建造点
    for (const slot of XMAS_PEDESTALS) {
      const rangeCircle = this.add.circle(0, 0, 185, 0x8ef2ff, 0.08)
        .setStrokeStyle(2, 0x8ef2ff, 0.55)
        .setVisible(false);
      const selectHalo = this.add.circle(0, 0, 33, 0x8ef2ff, 0.14)
        .setStrokeStyle(3, 0x8ef2ff, 0.95)
        .setVisible(false);
      const ring = this.add.circle(0, 0, 26, 0x0b1736, 0.34)
        .setStrokeStyle(2.5, 0xffd84a, 0.65);
      const plusText = label(this, 0, 0, '＋', 22, '#ffd84a', true).setOrigin(0.5);
      const container = this.add.container(slot.x, slot.y, [rangeCircle, selectHalo, ring, plusText]).setDepth(-8);

      const hitZone = this.add.circle(slot.x, slot.y, 38, 0xffffff, 0.001)
        .setDepth(2)
        .setInteractive({ useHandCursor: true });
      hitZone.on('pointerdown', () => {
        if (this.finishing || this.paused) return;
        const next = this.sim.selectedPedestal === slot.id ? undefined : slot.id;
        this.sim.selectPedestal(next);
        this.refreshPedestals();
        gameAudio.playXmas('starTick', 0);
      });

      this.pedestals.push({ id: slot.id, ring, plusText, selectHalo, rangeCircle, container });
    }

    // 底部歌唱与卡拉 OK 交互雪地卡片
    snowCard(this, W / 2, 628, W - 24, 260).setDepth(10);
    this.companion = createXmasCompanion(this, 76, 566, 94);
    this.companion.container.setDepth(12);
    this.voiceMeter = createVoiceMeter(this, 152, 526);
    this.voiceMeter.container.setDepth(12);
    this.statusText = label(this, 186, 526, '', 24, '#ffffff', true).setOrigin(0, 0.5).setDepth(12);
    this.songSubText = label(this, 152, 558, '', 18, '#ffd84a', true).setOrigin(0, 0.5).setDepth(12);

    if (inputMode === 'keys') {
      const choices: [Verdict, string][] = [
        ['hit', '1 命中'],
        ['partial', '2 部分命中'],
        ['miss', '3 说错'],
        ['silence', '4 沉默'],
      ];
      choices.forEach(([verdict, text], i) => {
        xmasButton(this, 145 + i * 244, 710, text, () => {
          const input = speechInput();
          if (input instanceof KeyboardSpeechInput) input.press(verdict);
        }, { width: 214, height: 48, size: 21, color: 0x264b8a }).setDepth(13);
      });
    } else {
      label(this, W / 2, 712, '🎵 跟唱圣诞歌即可建塔 / 升级 · 点击地图圆环可指定建造位置', 19, '#b5d6ff')
        .setOrigin(0.5)
        .setDepth(13);
    }

    this.correctionOverlay = this.add.container(0, 0, [
      this.add.rectangle(W / 2, 286, W, 412, 0x091329, 0.8),
      label(this, W / 2, 248, '雪怪暂停了，跟伙伴慢速唱一遍 ♪', 34, '#ffd84a', true).setOrigin(0.5),
      label(this, W / 2, 304, '唱准就能召唤音浪继续守护圣诞树', 23, '#e2efff').setOrigin(0.5),
    ]).setDepth(22).setVisible(false);

    const visibility = () => {
      if (!document.hidden || this.finishing) return;
      this.fullSongAbort?.abort();
      this.fullSongAbort = undefined;
      this.session?.abort();
      stopSpeaking();
      gameAudio.pause();
      this.paused = true;
      this.voiceMeter.setMode('idle');
      this.companion.setMood('idle');
      this.showRecovery('已暂停，准备好后继续欢唱！', () => this.startTurns());
    };
    document.addEventListener('visibilitychange', visibility);

    const cleanup = () => {
      this.lifetime.abort();
      this.fullSongAbort?.abort();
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
      if (this.paused || this.finishing) return;
      this.wordPills.forEach((pill, i) => {
        const matched = heard.matched[i];
        pill.bg.setFillStyle(matched ? 0x227a4d : 0x1f3a70, 0.96);
        pill.bg.setStrokeStyle(2, matched ? 0x92f2a1 : 0x6ea0eb, 0.9);
        pill.text.setColor(matched ? '#92f2a1' : '#ffffff');
      });
    });

    this.refreshUi();
    this.startTurns();
  }

  update(time: number, delta: number): void {
    if (!this.sim || this.finishing || this.paused) return;
    const dt = Math.min(delta / 1000, 0.1);
    const events = this.sim.advance(dt);
    this.handleEvents(events);
    this.refreshBattlefield(time, dt);
    this.refreshUi();
  }

  private drawFallbackWindingRoad(): void {
    const g = this.add.graphics().setDepth(-20);
    g.lineStyle(52, 0x243f6b, 0.85);
    g.beginPath();
    XMAS_DEFENSE_WAYPOINTS.forEach((pt, i) => {
      if (i === 0) g.moveTo(pt.x, pt.y);
      else g.lineTo(pt.x, pt.y);
    });
    g.strokePath();

    g.lineStyle(38, 0xd8cdb4, 0.9);
    g.beginPath();
    XMAS_DEFENSE_WAYPOINTS.forEach((pt, i) => {
      if (i === 0) g.moveTo(pt.x, pt.y);
      else g.lineTo(pt.x, pt.y);
    });
    g.strokePath();
  }

  private startTurns(): void {
    this.recoveryOverlay?.destroy();
    this.recoveryOverlay = undefined;
    this.fullSongAbort?.abort();
    this.fullSongAbort = undefined;
    this.session?.abort();
    const session = new AbortController();
    this.session = session;
    this.paused = false;
    gameAudio.resume();

    const loop = async () => {
      while (!session.signal.aborted && !this.lifetime.signal.aborted && !this.sim.ended) {
        const line = this.sim.currentLine;
        const slow = this.sim.phase === 'correcting';
        const rate = slow ? 0.65 : 0.85;

        this.showSongLine(line);
        this.statusText.setText(slow ? '慢速纠正中 · 请听领唱 ♪' : '伙伴真人旋律领唱中 ♪');
        this.voiceMeter.setMode('demo');
        this.companion.setMood('demo');
        gameAudio.setDucked(false);

        await singXmasOrSay(line.text, {
          trackKey: line.trackKey,
          rate,
          signal: session.signal,
          onWord: (charIndex) => {
            if (!session.signal.aborted) this.highlightDemoWord(line.text, charIndex);
          },
        });
        if (session.signal.aborted || this.sim.ended) break;

        this.resetWordPills();
        this.statusText.setText(slow ? '慢速纠正中 · 请大声唱出 ♪' : '轮到你唱啦 🎤');
        this.voiceMeter.setMode('listen');
        this.companion.setMood('listen');
        gameAudio.setDucked(inputMode === 'voice');

        const heard = await speechInput().listen(line.text, session.signal);
        if (session.signal.aborted || this.sim.ended) break;

        const err = heard.error;
        if (err) {
          this.paused = true;
          gameAudio.pause();
          this.voiceMeter.setMode('idle');
          this.companion.setMood('idle');
          await new Promise<void>((resolve) => {
            const done = () => { session.signal.removeEventListener('abort', done); resolve(); };
            session.signal.addEventListener('abort', done, { once: true });
            this.showRecovery(speechErrorHint(err), () => {
              this.paused = false;
              gameAudio.resume();
              done();
            });
          });
          continue;
        }

        gameAudio.setDucked(false);
        this.voiceMeter.setMode('idle');
        this.showHeard(heard);
        const events = this.sim.judge(heard.verdict);
        this.handleEvents(events);
        this.refreshUi();

        if (!session.signal.aborted && !this.sim.ended) {
          await waitForFeedback(session.signal);
        }
      }

      if (!session.signal.aborted && !this.lifetime.signal.aborted && this.sim.ended) {
        this.finish();
      }
    };

    void loop().catch(() => {
      if (!session.signal.aborted && !this.lifetime.signal.aborted) {
        this.paused = true;
        gameAudio.pause();
        this.showRecovery('演唱暂时中断，点击继续！', () => this.startTurns());
      }
    });
  }

  private playFullSongDemo(): void {
    if (this.finishing) return;
    this.session?.abort();
    this.session = undefined;
    this.fullSongAbort?.abort();
    const abort = new AbortController();
    this.fullSongAbort = abort;
    this.paused = false;
    gameAudio.setDucked(false);
    gameAudio.resume();

    const songId = this.sim.currentLine.songId;
    const scores = getXmasSongScores(songId);
    const songTitle = this.sim.currentLine.songTitle;

    void (async () => {
      for (let i = 0; i < scores.length; i++) {
        if (abort.signal.aborted || this.finishing) break;
        const sc = scores[i];
        const previewLine: DefenseSongLine = DEFENSE_SONG_PLAYLIST.find((l) => l.trackKey === sc.trackKey) ?? {
          songId,
          songTitle,
          tower: songId === 'jingle' ? 'bell' : 'gift',
          lineIndex: i,
          lineCount: scores.length,
          text: sc.text,
          trackKey: sc.trackKey,
        };
        this.showSongLine(previewLine);
        this.statusText.setText(`整首示范中 (${i + 1}/${scores.length}) ♪`);
        this.voiceMeter.setMode('demo');
        this.companion.setMood('demo');
        await singXmasOrSay(sc.text, {
          trackKey: sc.trackKey,
          rate: 0.85,
          signal: abort.signal,
          onWord: (charIndex) => {
            if (!abort.signal.aborted) this.highlightDemoWord(sc.text, charIndex);
          },
        });
      }
      if (this.fullSongAbort === abort) {
        this.fullSongAbort = undefined;
        if (!this.finishing && !document.hidden) this.startTurns();
      }
    })();
  }

  private handleEvents(events: DefenseEvent[]): void {
    for (const event of events) {
      if (event.type === 'enemySpawned') {
        this.spawnEnemyView(event.enemy);
      } else if (event.type === 'towerBuilt') {
        gameAudio.playXmas('jingleChime', this.sim.combo);
        this.createTowerView(event.tower);
        this.refreshPedestals();
      } else if (event.type === 'towerUpgraded') {
        gameAudio.playXmas('starTick', event.tower.level - 1);
        const view = this.towers.get(event.tower.id);
        if (view) {
          view.lastLevel = event.tower.level;
          view.starsText.setText('★'.repeat(event.tower.level));
          view.container.setScale(0.7);
          this.tweens.add({ targets: view.container, scale: 1, duration: 280, ease: 'Back.Out' });
          burstSparkles(this, event.tower.x, event.tower.y, 0xffd84a, 14, 56);
        }
        this.refreshPedestals();
      } else if (event.type === 'shot') {
        this.animateTowerShot(event.tower, event.target, event.shieldBroken);
      } else if (event.type === 'voiceStrike') {
        const beam = this.add.line(0, 0, 120, 520, event.target.x, event.target.y, 0xffd84a, 0.92)
          .setOrigin(0)
          .setLineWidth(5)
          .setDepth(8);
        this.tweens.add({ targets: beam, alpha: 0, duration: 220, onComplete: () => beam.destroy() });
        burstSparkles(this, event.target.x, event.target.y, event.pushed ? 0x63d6ff : 0xffd84a, 10, 44);
      } else if (event.type === 'chorusWave') {
        hitStop(this, 100);
        gameAudio.playXmas('fanfare');
        flashVignette(this, 0xffd84a, 0.34, 340);
        const wave = this.add.circle(SANCTUARY_POS.x, SANCTUARY_POS.y, 32, 0xffd84a, 0)
          .setStrokeStyle(6, 0xffd84a, 0.95)
          .setDepth(9);
        this.tweens.add({ targets: wave, scale: 26, alpha: 0, duration: 750, ease: 'Cubic.Out', onComplete: () => wave.destroy() });
        showStageBanner(
          this,
          event.grand ? '🎄 终曲大合唱净化！' : '🔔 乐章共振 · 全场冰霜震荡！',
          event.grand ? '全曲唱完，所有残余雪怪被温暖金光驱散！' : `对场上 ${event.hitCount} 只雪怪造成 ${event.damage} 伤害并减速！`,
        );
      } else if (event.type === 'enemyDefeated') {
        const view = this.enemies.get(event.enemy.id);
        if (view) {
          burstSparkles(this, view.container.x, view.container.y, 0x9cf0ff, 12, 46);
          view.container.destroy();
          this.enemies.delete(event.enemy.id);
        }
      } else if (event.type === 'sanctuaryHit') {
        gameAudio.playXmas('bossBoom');
        flashVignette(this, 0xff4d6d, 0.36, 300);
        this.cameras.main.shake(190, 0.008);
        const view = this.enemies.get(event.enemy.id);
        view?.container.destroy();
        this.enemies.delete(event.enemy.id);
      } else if (event.type === 'judged') {
        if (event.verdict === 'hit' || event.verdict === 'partial') {
          this.companion.setMood('cheer');
          gameAudio.playXmas('jingleChime', event.combo);
          const praise = event.combo >= 2
            ? `COMBO ×${event.combo} 🔥`
            : event.verdict === 'hit' ? 'PERFECT! 🎵' : 'GOOD! 👍';
          floatPraise(this, W / 2, 422, praise, event.verdict === 'hit' ? '#ffd84a' : '#92f2a1');
        } else if (event.verdict === 'miss') {
          this.companion.setMood('encourage');
          gameAudio.playXmas('softBonk');
        }
      } else if (event.type === 'songChanged') {
        gameAudio.playXmas('fanfare');
        launchConfetti(this, 36);
        showStageBanner(
          this,
          `🎶 乐章切换 · ${event.songTitle}`,
          `解锁 ${DEFENSE_TOWERS[event.tower].name}：减速冰冻与重甲穿透！`,
        );
      } else if (event.type === 'won' || event.type === 'lost') {
        this.finish();
      }
    }
  }

  private spawnEnemyView(enemy: DefenseEnemy): void {
    const art = ENEMY_ART[enemy.def.kind];
    const img = art ? xmasArtImage(this, art.key, art.size) : undefined;
    const sprite = img ?? label(this, 0, 0, ENEMY_EMOJI[enemy.def.kind] ?? '⛄', 40).setOrigin(0.5);

    const hpBg = this.add.rectangle(0, -34, 52, 7, 0x091329, 0.85).setStrokeStyle(1, 0xffffff, 0.45);
    const hpFill = this.add.rectangle(-26, -34, 52, 7, 0xff5a6e).setOrigin(0, 0.5);
    const shieldRing = enemy.mistShield
      ? this.add.circle(0, 0, 34, 0x9cf0ff, 0.16).setStrokeStyle(2.5, 0x9cf0ff, 0.9)
      : undefined;
    const chillBadge = label(this, 24, -20, '❄️', 16).setOrigin(0.5).setVisible(false);
    const traitText = (enemy.def.weakTo || enemy.def.kind === 'snowcaptain')
      ? label(this, 0, 32, enemy.def.trait, 13, '#ffe999', true).setOrigin(0.5, 0).setStroke('#07122b', 4)
      : undefined;

    const parts: Phaser.GameObjects.GameObject[] = [];
    if (shieldRing) parts.push(shieldRing);
    parts.push(sprite, hpBg, hpFill, chillBadge);
    if (traitText) parts.push(traitText);

    const container = this.add.container(enemy.x, enemy.y, parts).setDepth(5);
    this.enemies.set(enemy.id, { container, sprite, hpFill, shieldRing, chillBadge, traitText });
  }

  private createTowerView(tower: DefenseTower): void {
    const artKey = tower.kind === 'bell' ? 'xmas-tower-bell' : 'xmas-tower-gift';
    const sprite = xmasArtImage(this, artKey, 66) ?? label(this, 0, 0, tower.kind === 'bell' ? '🔔' : '🎁', 44).setOrigin(0.5);
    const frenzyHalo = this.add.circle(0, 4, 34, 0xffd84a, 0.2)
      .setStrokeStyle(2.5, 0xffd84a, 0.85)
      .setVisible(this.sim.frenzyTimer > 0);
    const starsText = label(this, 0, 26, '★'.repeat(tower.level), 15, '#ffd84a', true)
      .setOrigin(0.5)
      .setStroke('#07122b', 4);
    const container = this.add.container(tower.x, tower.y - 4, [frenzyHalo, sprite, starsText]).setDepth(4);
    container.setScale(0.2);
    this.tweens.add({ targets: container, scale: 1, duration: 300, ease: 'Back.Out' });
    burstSparkles(this, tower.x, tower.y, 0xffd84a, 14, 54);
    this.towers.set(tower.id, { container, frenzyHalo, starsText, lastLevel: tower.level });
  }

  private animateTowerShot(tower: DefenseTower, target: DefenseEnemy, shieldBroken: boolean): void {
    gameAudio.playXmas(tower.kind === 'bell' ? 'sleighBells' : 'giftPop');
    const color = tower.kind === 'bell' ? 0xffd84a : 0xff5a6e;
    const glyph = tower.kind === 'bell' ? '🎵' : '🎁';
    const proj = label(this, tower.x, tower.y - 16, glyph, 22).setOrigin(0.5).setDepth(7);
    flyWithTrail(this, proj, target.x, target.y, 190, color, () => {
      proj.destroy();
      if (tower.kind === 'bell') {
        const ring = this.add.circle(target.x, target.y, 16, 0xffd84a, 0.14).setStrokeStyle(2.5, 0xffd84a, 0.85).setDepth(6);
        this.tweens.add({ targets: ring, scale: 4.2, alpha: 0, duration: 240, onComplete: () => ring.destroy() });
      }
      burstSparkles(this, target.x, target.y, shieldBroken ? 0x9cf0ff : color, shieldBroken ? 14 : 6, 36);
    });
  }

  private refreshBattlefield(timeMs: number, dt: number): void {
    // 流动的指引小金点
    for (const b of this.breadcrumbs) {
      b.phase = (b.phase + dt * 0.035) % 1;
      const pt = sampleDefensePath(b.phase);
      b.dot.setPosition(pt.x, pt.y);
      b.dot.setAlpha(0.32 + Math.sin(timeMs * 0.004 + b.phase * 10) * 0.18);
    }

    const sanctuaryPulse = 1 + Math.sin(timeMs * 0.003) * 0.07;
    this.sanctuaryGlow.setScale(sanctuaryPulse);

    const frenzy = this.sim.frenzyTimer > 0 || this.sim.allSongsCompleted;
    for (const view of this.towers.values()) {
      view.frenzyHalo.setVisible(frenzy);
      if (frenzy) view.frenzyHalo.setScale(1 + Math.sin(timeMs * 0.01) * 0.08);
    }

    for (const enemy of this.sim.enemies) {
      const view = this.enemies.get(enemy.id);
      if (!view) continue;
      const bob = Math.abs(Math.sin(timeMs * 0.008 + enemy.id)) * 4;
      view.container.setPosition(enemy.x, enemy.y - bob);
      view.container.setDepth(4 + Math.round(enemy.y * 0.02));
      if (view.sprite instanceof Phaser.GameObjects.Image) {
        view.sprite.setFlipX(enemy.dx > 0);
        if (enemy.chillTimer > 0) view.sprite.setTint(0x9cf0ff);
        else view.sprite.clearTint();
      }
      view.hpFill.setDisplaySize(52 * Math.max(0, enemy.hp / enemy.maxHp), 7);
      view.shieldRing?.setVisible(enemy.mistShield);
      view.chillBadge.setVisible(enemy.chillTimer > 0);
    }
  }

  private refreshPedestals(): void {
    for (const p of this.pedestals) {
      const tower = this.sim.towers.find((t) => t.pedestalId === p.id);
      const selected = this.sim.selectedPedestal === p.id;
      p.plusText.setVisible(!tower);
      p.selectHalo.setVisible(selected);
      if (tower) {
        const range = DEFENSE_TOWERS[tower.kind].ranges[tower.level - 1];
        p.rangeCircle.setRadius(range).setVisible(selected);
      } else {
        const activeRange = DEFENSE_TOWERS[this.sim.currentLine.tower].ranges[0];
        p.rangeCircle.setRadius(activeRange).setVisible(selected);
      }
      p.ring.setStrokeStyle(2.5, selected ? 0x8ef2ff : tower ? 0x5be38c : 0xffd84a, selected ? 1 : 0.72);
    }
  }

  private refreshUi(): void {
    const line = this.sim.currentLine;
    const activeTower = DEFENSE_TOWERS[line.tower];
    this.headerMeta.setText(`♪ ${line.songTitle} · ${line.lineIndex + 1}/${line.lineCount} · 「${activeTower.name}」`);
    const completedDisplay = Math.min(this.sim.completedLines + 1, this.sim.totalLines);
    this.lineProgressText.setText(`${completedDisplay}/${this.sim.totalLines}`);

    this.progressDots.forEach((dot, i) => {
      if (i < this.sim.completedLines) {
        dot.setFillStyle(0xffd84a, 1).setScale(1);
      } else if (i === this.sim.completedLines && !this.sim.ended) {
        dot.setFillStyle(0x8ef2ff, 1).setScale(1.3);
      } else {
        dot.setFillStyle(0x3b5487, 0.75).setScale(0.95);
      }
    });

    this.livesText.setText(`❤️ ×${this.sim.lives}`);
    if (this.sim.combo >= 2 && !this.sim.ended) {
      this.comboContainer.setVisible(true);
      this.comboText.setText(`🔥 COMBO ×${this.sim.combo}`);
    } else {
      this.comboContainer.setVisible(false);
    }
    this.frenzyBadge.setVisible((this.sim.frenzyTimer > 0 || this.sim.allSongsCompleted) && !this.sim.ended);
    this.correctionOverlay.setVisible(this.sim.phase === 'correcting');
    const towerIcon = line.tower === 'bell' ? '🔔' : '🎁';
    this.songSubText.setText(
      this.sim.allSongsCompleted
        ? '✨ 两首歌已唱完！防御塔正在全力清理最后雪怪…'
        : `${towerIcon} 《${line.songTitle}》 · 唱准直接轰击最前雪怪并建塔/升级`,
    );
    this.refreshPedestals();
  }

  private showSongLine(line: DefenseSongLine): void {
    const key = `${line.trackKey}:${line.lineIndex}`;
    if (key === this.currentLineKey && this.wordPills.length > 0) return;
    this.currentLineKey = key;

    for (const pill of this.wordPills) pill.container.destroy();
    this.wordPills = [];

    const parts = displayWords(line.text);
    const fontSize = parts.length > 5 ? 25 : 30;
    const baseY = 616;
    const padX = 15;
    const pillH = parts.length > 5 ? 44 : 50;
    const gap = 9;

    const specs = parts.map((word) => {
      const txt = label(this, 0, 0, word, fontSize, '#ffffff', true).setOrigin(0.5);
      const pw = Math.max(50, txt.width + padX * 2);
      const bg = this.add.rectangle(0, 0, pw, pillH, 0x1f3a70, 0.96).setStrokeStyle(2, 0x6ea0eb, 0.9);
      const container = this.add.container(0, baseY, [bg, txt]).setDepth(12);
      return { container, bg, text: txt, width: pw, baseY };
    });

    const totalW = specs.reduce((s, p) => s + p.width, 0) + (specs.length - 1) * gap;
    let cursorX = Math.max(166, (W - totalW) / 2);
    for (const s of specs) {
      s.container.setX(cursorX + s.width / 2);
      this.wordPills.push({ container: s.container, bg: s.bg, text: s.text, baseY: s.baseY });
      cursorX += s.width + gap;
    }
  }

  private highlightDemoWord(text: string, charIndex: number): void {
    const idx = displayWords(text.slice(0, charIndex)).length;
    this.wordPills.forEach((pill, i) => {
      const active = i === idx;
      pill.bg.setFillStyle(active ? 0xffd84a : 0x1f3a70, 0.96);
      pill.bg.setStrokeStyle(2, active ? 0xffffff : 0x6ea0eb, 0.9);
      pill.text.setColor(active ? '#091329' : '#ffffff');
      pill.container.setY(active ? pill.baseY - 6 : pill.baseY);
    });
  }

  private resetWordPills(): void {
    for (const pill of this.wordPills) {
      pill.container.setY(pill.baseY);
      pill.bg.setFillStyle(0x1f3a70, 0.96).setStrokeStyle(2, 0x6ea0eb, 0.9);
      pill.text.setColor('#ffffff');
    }
  }

  private showHeard(heard: Heard): void {
    this.wordPills.forEach((pill, i) => {
      pill.container.setY(pill.baseY);
      const matched = heard.matched[i];
      pill.bg.setFillStyle(matched ? 0x227a4d : 0x5c2b3c, 0.96);
      pill.bg.setStrokeStyle(2, matched ? 0x92f2a1 : 0xff9b7a, 0.95);
      pill.text.setColor(matched ? '#92f2a1' : '#ffd5bd');
      if (matched) burstSparkles(this, pill.container.x, pill.baseY - 12, 0x92f2a1, 4, 26);
    });
    const hints: Record<Verdict, string> = {
      hit: '唱得太棒啦！能量满格 ✨',
      partial: '很不错！试着唱得更完整 ♪',
      miss: '没关系，再跟伙伴唱一次！',
      silence: 'Sing with me! 大声唱出来吧！',
    };
    this.statusText.setText(hints[heard.verdict]);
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
    this.fullSongAbort?.abort();
    this.session?.abort();
    stopSpeaking();
    this.voiceMeter.setMode('idle');
    const won = this.sim.phase === 'won';
    gameAudio.setDucked(false);
    gameAudio.playXmas(won ? 'fanfare' : 'softBonk');
    if (won) saveStars(103, this.sim.stars);
    this.time.delayedCall(900, () => {
      if (this.lifetime.signal.aborted) return;
      this.scene.start('result', {
        levelId: 103,
        won,
        stars: this.sim.stars,
        maxCombo: this.sim.maxCombo,
        accuracy: this.sim.accuracy,
      });
    });
  }
}

export { DEFENSE_ENEMIES };
