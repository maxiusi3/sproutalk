// 用 Web Audio 现场合成的伴奏：和弦琶音 + 鼓点，不需要音频文件。
// 三档音量对应技术验证里"跟读时的背景音乐"：照常 / 只留轻节拍 / 静音。

export type MusicLevel = 'full' | 'beat' | 'mute';

const LEVELS: Record<MusicLevel, { pad: number; beat: number }> = {
  full: { pad: 0.22, beat: 0.5 },
  beat: { pad: 0, beat: 0.3 },
  mute: { pad: 0, beat: 0 },
};

const BPM = 96;
const STEP = 60 / BPM / 2; // 八分音符
// C - F - G - C，MIDI 音高
const CHORDS = [
  [60, 64, 67],
  [65, 69, 72],
  [67, 71, 74],
  [60, 64, 67],
];
const ARPEGGIO = [0, 1, 2, 1];

export class Backing {
  private readonly pad: GainNode;
  private readonly beat: GainNode;
  private readonly noise: AudioBuffer;
  private timer: ReturnType<typeof setInterval> | undefined;
  private nextTime = 0;
  private step = 0;

  /** outputs：伴奏要送到的节点，通常是扬声器和录屏用的混音节点。 */
  constructor(
    private readonly ctx: AudioContext,
    outputs: AudioNode[],
  ) {
    const master = ctx.createGain();
    master.gain.value = 0.8;
    for (const out of outputs) master.connect(out);
    this.pad = ctx.createGain();
    this.beat = ctx.createGain();
    this.pad.connect(master);
    this.beat.connect(master);
    this.noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.2), ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.setLevel('full', true);
  }

  start(): void {
    if (this.timer !== undefined) return;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.05;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  setLevel(level: MusicLevel, immediately = false): void {
    const { pad, beat } = LEVELS[level];
    const now = this.ctx.currentTime;
    for (const [gain, value] of [
      [this.pad.gain, pad],
      [this.beat.gain, beat],
    ] as const) {
      gain.cancelScheduledValues(now);
      if (immediately) gain.setValueAtTime(value, now);
      else gain.setTargetAtTime(value, now, 0.05);
    }
  }

  private schedule(): void {
    while (this.nextTime < this.ctx.currentTime + 0.1) {
      this.playStep(this.step, this.nextTime);
      this.nextTime += STEP;
      this.step++;
    }
  }

  private playStep(step: number, t: number): void {
    const chord = CHORDS[Math.floor(step / 8) % CHORDS.length];
    this.tone(chord[ARPEGGIO[step % ARPEGGIO.length]], t);
    if (step % 4 === 0) this.kick(t);
    this.hat(t, step % 8 === 4 ? 0.12 : 0.03);
  }

  private tone(midi: number, t: number): void {
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.6, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + STEP * 1.8);
    osc.connect(env).connect(this.pad);
    osc.start(t);
    osc.stop(t + STEP * 2);
  }

  private kick(t: number): void {
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    env.gain.setValueAtTime(1, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(env).connect(this.beat);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  private hat(t: number, length: number): void {
    const src = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();
    src.buffer = this.noise;
    filter.type = 'highpass';
    filter.frequency.value = 6000;
    env.gain.setValueAtTime(0.25, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + length);
    src.connect(filter).connect(env).connect(this.beat);
    src.start(t);
    src.stop(t + length + 0.02);
  }
}
