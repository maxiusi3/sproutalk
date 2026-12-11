/**
 * [INPUT]: 依赖浏览器 WebAudio API（AudioContext / DynamicsCompressorNode）与 URL 查询参数（?mute=1）
 * [OUTPUT]: 导出 MAX_SFX_GAIN、setSfxEnabled、isSfxEnabled、unlockSfxAudio、disposeSfxAudio、getSfxState 及 6 个绘本柔音 SFX 函数
 * [POS]: src/audio 的唯一非语音音效总线，供 src/game/app.ts 调用；单例复用 AudioContext 防止 iPad Safari 池耗尽与爆音
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export const MAX_SFX_GAIN = 0.18;
export const MAX_ACTIVE_VOICES = 16;
const DEFAULT_RATE_LIMIT_MS = 65;

interface NoteSpec {
  readonly freq: number;
  readonly delay: number;
  readonly duration: number;
  readonly type?: OscillatorType;
  readonly gain?: number;
}

type AudioCtxCtor = typeof AudioContext;

interface SfxBusState {
  ctx: AudioContext | null;
  masterGain: GainNode | null;
  compressor: DynamicsCompressorNode | null;
  activeVoices: number;
  unlockBound: boolean;
}

const bus: SfxBusState = {
  ctx: null,
  masterGain: null,
  compressor: null,
  activeVoices: 0,
  unlockBound: false,
};

let sfxEnabled = true;
const lastCueTimes = new Map<string, number>();

function getAudioContextCtor(): AudioCtxCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as {
    AudioContext?: AudioCtxCtor;
    webkitAudioContext?: AudioCtxCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext;
}

function isUrlMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('mute') ?? params.get('muted');
    return raw === '1' || raw === 'true';
  } catch {
    return false;
  }
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function onFirstGesture(): void {
  unlockSfxAudio();
  unbindUnlockListeners();
}

function bindUnlockListeners(): void {
  if (bus.unlockBound || typeof window === 'undefined') return;
  bus.unlockBound = true;
  window.addEventListener('pointerdown', onFirstGesture, { passive: true, once: true });
  window.addEventListener('touchstart', onFirstGesture, { passive: true, once: true });
  window.addEventListener('keydown', onFirstGesture, { passive: true, once: true });
}

function unbindUnlockListeners(): void {
  if (!bus.unlockBound || typeof window === 'undefined') return;
  bus.unlockBound = false;
  window.removeEventListener('pointerdown', onFirstGesture);
  window.removeEventListener('touchstart', onFirstGesture);
  window.removeEventListener('keydown', onFirstGesture);
}

function syncMasterGain(): void {
  if (!bus.ctx || !bus.masterGain) return;
  const muted = !sfxEnabled || isUrlMuted();
  const target = muted ? 0 : 1;
  if (typeof bus.masterGain.gain.setTargetAtTime === 'function') {
    bus.masterGain.gain.setTargetAtTime(target, bus.ctx.currentTime, 0.012);
  } else {
    bus.masterGain.gain.value = target;
  }
}

function ensureBus(): { ctx: AudioContext; destination: AudioNode } | null {
  if (bus.ctx && bus.masterGain) {
    if (bus.ctx.state === 'suspended' && typeof bus.ctx.resume === 'function') {
      void bus.ctx.resume().catch(() => {});
    }
    return { ctx: bus.ctx, destination: bus.masterGain };
  }

  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;

  try {
    const ctx = new Ctor();
    const masterGain = ctx.createGain();
    masterGain.gain.value = sfxEnabled && !isUrlMuted() ? 1 : 0;

    if (typeof ctx.createDynamicsCompressor === 'function') {
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 12;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.16;
      masterGain.connect(compressor);
      compressor.connect(ctx.destination);
      bus.compressor = compressor;
    } else {
      masterGain.connect(ctx.destination);
      bus.compressor = null;
    }

    bus.ctx = ctx;
    bus.masterGain = masterGain;
    bindUnlockListeners();
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      void ctx.resume().catch(() => {});
    }
    return { ctx, destination: masterGain };
  } catch {
    return null;
  }
}

function shouldThrottle(cueId: string, rateLimitMs: number): boolean {
  const now = nowMs();
  const prev = lastCueTimes.get(cueId);
  if (prev !== undefined && now - prev < rateLimitMs) {
    return true;
  }
  lastCueTimes.set(cueId, now);
  return false;
}

export function setSfxEnabled(enabled: boolean): void {
  sfxEnabled = enabled;
  syncMasterGain();
}

export function isSfxEnabled(): boolean {
  return sfxEnabled && !isUrlMuted();
}

export function unlockSfxAudio(): void {
  const ready = ensureBus();
  if (ready && ready.ctx.state === 'suspended' && typeof ready.ctx.resume === 'function') {
    void ready.ctx.resume().catch(() => {});
  }
}

export function disposeSfxAudio(): void {
  unbindUnlockListeners();
  lastCueTimes.clear();
  bus.activeVoices = 0;
  const ctx = bus.ctx;
  bus.ctx = null;
  bus.masterGain = null;
  bus.compressor = null;
  if (ctx && typeof ctx.close === 'function') {
    void ctx.close().catch(() => {});
  }
}

export function getSfxState(): {
  readonly enabled: boolean;
  readonly hasContext: boolean;
  readonly activeVoices: number;
} {
  return {
    enabled: isSfxEnabled(),
    hasContext: bus.ctx !== null,
    activeVoices: bus.activeVoices,
  };
}

function playNotes(
  cueId: string,
  notes: readonly NoteSpec[],
  rateLimitMs = DEFAULT_RATE_LIMIT_MS,
): void {
  if (!isSfxEnabled()) return;
  if (shouldThrottle(cueId, rateLimitMs)) return;

  const ready = ensureBus();
  if (!ready) return;

  const { ctx, destination } = ready;
  const now = ctx.currentTime;

  try {
    for (const n of notes) {
      if (bus.activeVoices >= MAX_ACTIVE_VOICES) break;
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      const peak = Math.min(MAX_SFX_GAIN, Math.max(0.001, n.gain ?? 0.12));

      osc.type = n.type ?? 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.delay);
      gainNode.gain.setValueAtTime(0.001, now + n.delay);
      gainNode.gain.linearRampToValueAtTime(peak, now + n.delay + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + n.delay + n.duration);

      osc.connect(gainNode);
      gainNode.connect(destination);

      bus.activeVoices += 1;
      osc.onended = () => {
        bus.activeVoices = Math.max(0, bus.activeVoices - 1);
        osc.disconnect();
        gainNode.disconnect();
      };

      osc.start(now + n.delay);
      osc.stop(now + n.delay + n.duration + 0.02);
    }
  } catch {
    // 浏览器未解锁音频上下文或无声环境时静默忽略。
  }
}

/** 话芽长出时的温暖五声音阶上行铃音（C5 -> E5 -> G5）。 */
export function playSproutBloom(): void {
  playNotes('sprout_bloom', [
    { freq: 523.25, delay: 0, duration: 0.14 },
    { freq: 659.25, delay: 0.08, duration: 0.14 },
    { freq: 783.99, delay: 0.16, duration: 0.22 },
  ]);
}

/** 搞笑误会时的俏皮弹簧音，温和有趣，不用刺耳红叉音。 */
export function playFunnyBoing(): void {
  if (!isSfxEnabled()) return;
  if (shouldThrottle('funny_boing', DEFAULT_RATE_LIMIT_MS)) return;

  const ready = ensureBus();
  if (!ready || bus.activeVoices >= MAX_ACTIVE_VOICES) return;

  const { ctx, destination } = ready;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(390, now + 0.28);
    gainNode.gain.setValueAtTime(Math.min(MAX_SFX_GAIN, 0.11), now);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gainNode);
    gainNode.connect(destination);

    bus.activeVoices += 1;
    osc.onended = () => {
      bus.activeVoices = Math.max(0, bus.activeVoices - 1);
      osc.disconnect();
      gainNode.disconnect();
    };

    osc.start(now);
    osc.stop(now + 0.31);
  } catch {
    // 忽略浏览器音频锁定。
  }
}

/** 魔法大锅特效音效（飞溅 / 冒泡 / 烟雾 / 成药星光）。 */
export function playCauldronEffect(effect?: string): void {
  switch (effect) {
    case 'sparkle_success':
      playQuestFanfare();
      break;
    case 'too_many_splash':
      playNotes('cauldron_splash', [
        { freq: 440, delay: 0, duration: 0.09, type: 'sine' },
        { freq: 587.33, delay: 0.06, duration: 0.1, type: 'sine' },
        { freq: 392, delay: 0.12, duration: 0.15, type: 'sine' },
      ]);
      break;
    case 'wrong_ingredient_poof':
      playFunnyBoing();
      break;
    default:
      playNotes('cauldron_bubble', [
        { freq: 440, delay: 0, duration: 0.11, type: 'sine' },
        { freq: 523.25, delay: 0.09, duration: 0.14, type: 'sine' },
      ]);
      break;
  }
}

/** 伙伴小芽提示阶梯唤醒时的轻木琴音。 */
export function playHintChime(): void {
  playNotes('hint_chime', [
    { freq: 659.25, delay: 0, duration: 0.12, type: 'sine', gain: 0.09 },
    { freq: 783.99, delay: 0.09, duration: 0.16, type: 'sine', gain: 0.09 },
  ]);
}

/** 委托完成时的欢快庆祝和弦。 */
export function playQuestFanfare(): void {
  playNotes(
    'quest_fanfare',
    [
      { freq: 523.25, delay: 0, duration: 0.13 },
      { freq: 659.25, delay: 0.09, duration: 0.13 },
      { freq: 783.99, delay: 0.18, duration: 0.14 },
      { freq: 1046.5, delay: 0.27, duration: 0.35, gain: 0.14 },
    ],
    120,
  );
}

/** 点击麦克风开始说话时的轻柔提示音。 */
export function playMicStart(): void {
  playNotes('mic_start', [{ freq: 587.33, delay: 0, duration: 0.09, type: 'sine', gain: 0.08 }]);
}
