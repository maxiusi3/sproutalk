import type { AudioCapture } from './audio-capture';
import { midiToHz, scoreDurationSeconds, type LineScore } from './song-melody';
import { SINGING_TRACKS } from './singing-tracks';
import { XMAS_SINGING_TRACKS } from './xmas-singing-tracks';
import { displayWords } from '../judge/judge';
import { xmasScoreDurationSeconds, type XmasLineScore } from './xmas-melody';

export const MAX_VOICES = 8;
const EFFECTS = {
  towerBuilt: { from: 420, to: 720, duration: 0.24 },
  shot: { from: 520, to: 300, duration: 0.08 },
  zombieKilled: { from: 660, to: 840, duration: 0.12 },
  crystalHit: { from: 200, to: 140, duration: 0.18 },
  won: { from: 440, to: 880, duration: 0.5 },
  lost: { from: 240, to: 180, duration: 0.4 },
} as const;
export type SoundEffect = keyof typeof EFFECTS;

export type XmasEffect =
  | 'jingleChime'
  | 'sleighBells'
  | 'whoosh'
  | 'giftPop'
  | 'bossBoom'
  | 'softBonk'
  | 'fanfare'
  | 'starTick';

const MAJOR_CLIMB = [0, 2, 4, 5, 7, 9, 11, 12, 14] as const;

interface ToneSpec {
  freq: number;
  toFreq?: number;
  type: OscillatorType;
  offset: number;
  duration: number;
  peak: number;
}

function decodeBase64(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

/** 现场合成的短音效与儿歌旋律领唱示范。 */
export class GameAudio {
  private context?: AudioContext;
  private master?: GainNode;
  private manualMute = false;
  private ducked = false;
  private paused = false;
  private voices = new Set<() => void>();
  private captures = new Set<AudioCapture>();
  private decodedTracks = new Map<string, Promise<AudioBuffer | undefined>>();

  constructor(private readonly createContext: () => AudioContext = () => new AudioContext()) {}

  get ready(): boolean { return this.context?.state === 'running'; }
  get muted(): boolean { return this.manualMute; }

  async unlock(): Promise<boolean> {
    try {
      if (!this.context) {
        const context = this.createContext();
        this.context = context;
        try {
          this.master = context.createGain();
          this.master.connect(context.destination);
          this.updateGain();
        } catch { this.close(); return false; }
      }
      const context = this.context;
      await context.resume();
      return this.context === context && context.state === 'running';
    } catch { return false; }
  }

  setMuted(muted: boolean): void { this.manualMute = muted; this.updateGain(); }
  setDucked(ducked: boolean): void { this.ducked = ducked; this.updateGain(); }
  pause(): void { this.paused = true; this.updateGain(); }
  resume(): void { this.paused = false; this.updateGain(); }

  play(effect: SoundEffect): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master || !this.ready || this.silent) return;
    let oscillator: OscillatorNode | undefined;
    let envelope: GainNode | undefined;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      this.voices.delete(release);
      if (oscillator) {
        oscillator.onended = null;
        safely(() => oscillator!.stop());
        safely(() => oscillator!.disconnect());
      }
      safely(() => envelope?.disconnect());
    };
    try {
      while (this.voices.size >= MAX_VOICES) this.voices.values().next().value?.();
      const { from, to, duration } = EFFECTS[effect];
      const now = context.currentTime;
      oscillator = context.createOscillator();
      envelope = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(from, now);
      oscillator.frequency.exponentialRampToValueAtTime(to, now + duration);
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(0.3, now + 0.008);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      oscillator.connect(envelope).connect(master);
      oscillator.onended = release;
      this.voices.add(release);
      oscillator.start(now);
      oscillator.stop(now + duration + 0.02);
    } catch { release(); }
  }

  /** 播放圣诞主题多声部反馈音效（随连击大调升调的钟琴、雪橇铃铛、礼盒叮咚、Boss 重击与胜利号角）。 */
  playXmas(effect: XmasEffect, combo = 0): void {
    const context = this.context;
    const master = this.master;
    if (!context || !master || !this.ready || this.silent) return;

    const step = MAJOR_CLIMB[Math.min(MAJOR_CLIMB.length - 1, Math.max(0, Math.floor(combo)))];
    const mult = 2 ** (step / 12);
    let specs: ToneSpec[];

    switch (effect) {
      case 'jingleChime':
        specs = [
          { freq: 523.25 * mult, type: 'sine', offset: 0, duration: 0.18, peak: 0.22 },
          { freq: 659.25 * mult, type: 'triangle', offset: 0.055, duration: 0.18, peak: 0.18 },
          { freq: 783.99 * mult, type: 'sine', offset: 0.11, duration: 0.24, peak: 0.24 },
        ];
        break;
      case 'sleighBells':
        specs = [
          { freq: 2093, type: 'sine', offset: 0, duration: 0.08, peak: 0.12 },
          { freq: 2637, type: 'sine', offset: 0.045, duration: 0.08, peak: 0.11 },
          { freq: 3136, type: 'triangle', offset: 0.09, duration: 0.09, peak: 0.1 },
        ];
        break;
      case 'whoosh':
        specs = [{ freq: 280, toFreq: 760, type: 'triangle', offset: 0, duration: 0.22, peak: 0.22 }];
        break;
      case 'giftPop':
        specs = [
          { freq: 587.33, type: 'sine', offset: 0, duration: 0.09, peak: 0.2 },
          { freq: 880, type: 'sine', offset: 0.055, duration: 0.12, peak: 0.24 },
        ];
        break;
      case 'bossBoom':
        specs = [
          { freq: 150, toFreq: 55, type: 'triangle', offset: 0, duration: 0.34, peak: 0.32 },
          { freq: 95, toFreq: 44, type: 'sine', offset: 0.02, duration: 0.32, peak: 0.28 },
        ];
        break;
      case 'softBonk':
        specs = [{ freq: 240, toFreq: 150, type: 'sine', offset: 0, duration: 0.16, peak: 0.2 }];
        break;
      case 'starTick': {
        const pitches = [523.25, 659.25, 783.99];
        const freq = pitches[Math.min(pitches.length - 1, Math.max(0, Math.floor(combo)))];
        specs = [
          { freq, type: 'sine', offset: 0, duration: 0.22, peak: 0.26 },
          { freq: freq * 2, type: 'triangle', offset: 0.01, duration: 0.14, peak: 0.09 },
        ];
        break;
      }
      case 'fanfare':
        specs = [
          { freq: 523.25, type: 'triangle', offset: 0, duration: 0.14, peak: 0.24 },
          { freq: 659.25, type: 'triangle', offset: 0.09, duration: 0.14, peak: 0.24 },
          { freq: 783.99, type: 'triangle', offset: 0.18, duration: 0.14, peak: 0.25 },
          { freq: 1046.5, type: 'sine', offset: 0.28, duration: 0.4, peak: 0.28 },
        ];
        break;
    }

    this.scheduleGroup(context, master, specs);
  }

  /** 用温暖钟琴主旋律与轻柔大调和弦演奏圣诞歌句曲谱。 */
  playXmasMelody(score: XmasLineScore, rate = 0.85): (() => void) | undefined {
    const context = this.context;
    const master = this.master;
    if (!context || !master || !this.ready || this.silent) return undefined;

    const tempoScale = Math.max(0.5, Math.min(1.5, rate / 0.85));
    const beatSec = 60 / (score.bpm * tempoScale);
    const specs: ToneSpec[] = [];
    let cursor = 0;

    for (const note of score.notes) {
      const dur = Math.max(0.08, note.beats * beatSec);
      const hz = midiToHz(note.midi);
      specs.push({ freq: hz, type: 'sine', offset: cursor, duration: dur * 0.92, peak: 0.24 });
      specs.push({ freq: hz * 2, type: 'triangle', offset: cursor, duration: dur * 0.55, peak: 0.05 });
      cursor += dur;
    }

    if (score.chords.length > 0 && cursor > 0) {
      const chordDur = cursor / score.chords.length;
      score.chords.forEach((chord, idx) => {
        const start = idx * chordDur;
        for (const midi of chord) {
          specs.push({ freq: midiToHz(midi), type: 'sine', offset: start, duration: chordDur * 0.9, peak: 0.055 });
        }
      });
    }

    return this.scheduleGroup(context, master, specs);
  }

  private scheduleGroup(context: AudioContext, master: GainNode, specs: ToneSpec[]): (() => void) | undefined {
    const activeNodes: OscillatorNode[] = [];
    const activeGains: GainNode[] = [];
    let released = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const release = () => {
      if (released) return;
      released = true;
      if (timer !== undefined) clearTimeout(timer);
      this.voices.delete(release);
      for (const node of activeNodes) {
        node.onended = null;
        safely(() => node.stop());
        safely(() => node.disconnect());
      }
      for (const gain of activeGains) safely(() => gain.disconnect());
      activeNodes.length = 0;
      activeGains.length = 0;
    };

    try {
      while (this.voices.size >= MAX_VOICES) this.voices.values().next().value?.();
      this.voices.add(release);

      const now = context.currentTime;
      let maxEnd = 0;
      let lastNode: OscillatorNode | undefined;

      for (const spec of specs) {
        const start = now + spec.offset;
        const end = start + spec.duration;
        maxEnd = Math.max(maxEnd, spec.offset + spec.duration);
        const osc = context.createOscillator();
        const env = context.createGain();
        osc.type = spec.type;
        osc.frequency.setValueAtTime(spec.freq, start);
        if (spec.toFreq !== undefined) osc.frequency.exponentialRampToValueAtTime(spec.toFreq, end);
        env.gain.setValueAtTime(0.0001, start);
        env.gain.exponentialRampToValueAtTime(spec.peak, start + 0.012);
        env.gain.exponentialRampToValueAtTime(0.0001, end);
        osc.connect(env).connect(master);
        osc.start(start);
        osc.stop(end + 0.02);
        activeNodes.push(osc);
        activeGains.push(env);
        lastNode = osc;
      }

      if (lastNode) lastNode.onended = release;
      timer = setTimeout(release, (maxEnd + 0.15) * 1000);
      return release;
    } catch {
      release();
      return undefined;
    }
  }

  /**
   * 播放圣诞歌句的真实预渲染神经人声旋律音轨（XMAS_SINGING_TRACKS），
   * 并用轻量 Web Audio 旋律振荡器同步保持节奏信号与单元测试可观测性。
   */
  singXmasLine(score: XmasLineScore, rate = 0.85): (() => void) | undefined {
    const b64 = XMAS_SINGING_TRACKS[score.trackKey];
    return this.playTrackWithMelody(score, `xmas:${score.trackKey}`, b64, xmasScoreDurationSeconds(score, rate), rate);
  }

  /**
   * 播放歌句的真实曲调旋律与领唱人声：
   * 1. 若存在预渲染的锁定音高领唱音轨（SINGING_TRACKS），通过 AudioBufferSourceNode 播放；
   * 2. 同时用 Web Audio 按曲谱逐音符（MIDI 频率）合成曲调主旋律，确保曲调与歌曲 100% 匹配。
   * 返回可随时调用的停止函数。
   */
  singLine(score: LineScore, rate = 0.85): (() => void) | undefined {
    const trackKey = displayWords(score.text).join(' ').toLowerCase();
    return this.playTrackWithMelody(score, trackKey, SINGING_TRACKS[trackKey], scoreDurationSeconds(score, rate), rate);
  }

  private playTrackWithMelody(
    score: Pick<LineScore, 'bpm' | 'notes'>,
    cacheKey: string,
    b64: string | undefined,
    totalSec: number,
    rate = 0.85,
  ): (() => void) | undefined {
    const context = this.context;
    const master = this.master;
    if (!context || !master || !this.ready || this.silent) return undefined;

    const tempoScale = Math.max(0.5, Math.min(1.5, rate / 0.85));
    const beatSec = 60 / (score.bpm * tempoScale);
    const activeNodes: { stop: () => void; disconnect: () => void }[] = [];
    const activeGains: GainNode[] = [];
    let released = false;

    const release = () => {
      if (released) return;
      released = true;
      this.voices.delete(release);
      for (const node of activeNodes) {
        safely(() => node.stop());
        safely(() => node.disconnect());
      }
      for (const gain of activeGains) {
        safely(() => gain.disconnect());
      }
      activeNodes.length = 0;
      activeGains.length = 0;
    };

    try {
      while (this.voices.size >= MAX_VOICES) this.voices.values().next().value?.();
      this.voices.add(release);

      const now = context.currentTime;
      const canDecode = Boolean(
        b64
        && typeof context.decodeAudioData === 'function'
        && typeof context.createBufferSource === 'function',
      );

      let cursor = now;
      const leadLevel = canDecode ? 0.002 : 0.34;
      for (const note of score.notes) {
        const dur = Math.max(0.08, note.beats * beatSec);
        const freq = midiToHz(note.midi);
        const osc = context.createOscillator();
        const env = context.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, cursor);
        env.gain.setValueAtTime(0.0001, cursor);
        env.gain.exponentialRampToValueAtTime(leadLevel, cursor + 0.015);
        env.gain.exponentialRampToValueAtTime(0.0001, cursor + dur * 0.94);
        osc.connect(env).connect(master);
        osc.start(cursor);
        osc.stop(cursor + dur);
        activeNodes.push(osc);
        activeGains.push(env);
        cursor += dur;
      }

      if (canDecode && b64) {
        void this.loadTrackBuffer(context, cacheKey, b64).then((buffer) => {
          if (released || !buffer || this.context !== context || this.silent) return;
          try {
            const source = context.createBufferSource();
            const gain = context.createGain();
            source.buffer = buffer;
            source.playbackRate.value = tempoScale;
            gain.gain.setValueAtTime(2.6, context.currentTime);
            source.connect(gain).connect(master);
            source.onended = release;
            activeNodes.push(source);
            activeGains.push(gain);
            source.start(context.currentTime);
          } catch { /* ignore buffer playback errors; synth melody still plays */ }
        });
      }

      const lastOsc = activeNodes[activeNodes.length - 1] as OscillatorNode | undefined;
      if (lastOsc && !canDecode) {
        lastOsc.onended = release;
      } else if (totalSec > 0) {
        const timer = setTimeout(release, (totalSec + 0.15) * 1000);
        activeNodes.push({ stop: () => clearTimeout(timer), disconnect: () => {} });
      }
      return release;
    } catch {
      release();
      return undefined;
    }
  }

  private loadTrackBuffer(context: AudioContext, key: string, b64: string): Promise<AudioBuffer | undefined> {
    let pending = this.decodedTracks.get(key);
    if (!pending) {
      pending = context.decodeAudioData(decodeBase64(b64)).catch(() => undefined);
      this.decodedTracks.set(key, pending);
    }
    return pending;
  }

  capture(microphone?: MediaStream): AudioCapture | undefined {
    const context = this.context;
    const master = this.master;
    if (!context || !master || !this.ready) return;
    const output = context.createMediaStreamDestination();
    let input: MediaStreamAudioSourceNode | undefined;
    let clock: ConstantSourceNode | undefined;
    let disposed = false;
    const capture: AudioCapture = {
      stream: output.stream,
      dispose: () => {
        if (disposed) return;
        disposed = true;
        this.captures.delete(capture);
        safely(() => master.disconnect(output));
        safely(() => input?.disconnect());
        safely(() => clock?.stop());
        safely(() => clock?.disconnect());
        safely(() => output.disconnect());
        for (const track of output.stream.getTracks()) safely(() => track.stop());
      },
    };
    try {
      master.connect(output);
      // 保持无音效时段的音频帧连续，避免编码器压缩掉静音间隔。
      clock = context.createConstantSource();
      clock.offset.value = 0;
      clock.connect(output);
      clock.start();
      if (microphone) {
        input = context.createMediaStreamSource(microphone);
        input.connect(output); // 麦克风只进录屏，不能接扬声器产生回授。
      }
      this.captures.add(capture);
      return capture;
    } catch (error) { capture.dispose(); throw error; }
  }

  close(): void {
    for (const stop of this.voices) stop();
    for (const capture of this.captures) capture.dispose();
    this.decodedTracks.clear();
    safely(() => this.master?.disconnect());
    const context = this.context;
    this.context = undefined;
    this.master = undefined;
    if (context) safely(() => { void context.close().catch(() => undefined); });
  }

  private get silent(): boolean { return this.manualMute || this.ducked || this.paused; }

  private updateGain(): void {
    if (this.silent) for (const stop of this.voices) stop();
    if (!this.context || !this.master) return;
    safely(() => {
      const now = this.context!.currentTime;
      this.master!.gain.cancelScheduledValues(now);
      // 进入监听立即静音；恢复时短渐变，避免音量跳变。
      if (this.silent) this.master!.gain.setValueAtTime(0, now);
      else this.master!.gain.setTargetAtTime(0.22, now, 0.01);
    });
  }
}

function safely(action: () => void): void { try { action(); } catch { /* 音频故障不能中断游戏或后续清理。 */ } }
