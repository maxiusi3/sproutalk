// 阶段 4 绘本风柔和 WebAudio 合成音效：无外部音频资源依赖，零刺耳错误嗡鸣。

export const MAX_SFX_GAIN = 0.18;

let sfxEnabled = true;

type AudioCtxCtor = typeof AudioContext;

function getAudioContextCtor(): AudioCtxCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as {
    AudioContext?: AudioCtxCtor;
    webkitAudioContext?: AudioCtxCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext;
}

export function setSfxEnabled(enabled: boolean): void {
  sfxEnabled = enabled;
}

export function isSfxEnabled(): boolean {
  return sfxEnabled;
}

function playNotes(
  notes: readonly { freq: number; delay: number; duration: number; type?: OscillatorType; gain?: number }[],
): void {
  if (!sfxEnabled) return;
  const Ctor = getAudioContextCtor();
  if (!Ctor) return;
  try {
    const ctx = new Ctor();
    const now = ctx.currentTime;
    let maxEnd = 0;

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const peak = Math.min(MAX_SFX_GAIN, Math.max(0.001, n.gain ?? 0.12));
      osc.type = n.type ?? 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.delay);
      gain.gain.setValueAtTime(0.001, now + n.delay);
      gain.gain.linearRampToValueAtTime(peak, now + n.delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.delay + n.duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.delay);
      osc.stop(now + n.delay + n.duration + 0.02);
      maxEnd = Math.max(maxEnd, n.delay + n.duration);
    }

    setTimeout(() => void ctx.close(), Math.ceil((maxEnd + 0.15) * 1000));
  } catch {
    // 浏览器未解锁音频上下文或无声环境时静默忽略。
  }
}

/** 话芽长出时的温暖五声音阶上行铃音（C5 -> E5 -> G5）。 */
export function playSproutBloom(): void {
  playNotes([
    { freq: 523.25, delay: 0, duration: 0.14 },
    { freq: 659.25, delay: 0.08, duration: 0.14 },
    { freq: 783.99, delay: 0.16, duration: 0.22 },
  ]);
}

/** 搞笑误会时的俏皮弹簧音，温和有趣，不用刺耳红叉音。 */
export function playFunnyBoing(): void {
  if (!sfxEnabled) return;
  const Ctor = getAudioContextCtor();
  if (!Ctor) return;
  try {
    const ctx = new Ctor();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(390, now + 0.28);
    gain.gain.setValueAtTime(Math.min(MAX_SFX_GAIN, 0.11), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.31);
    setTimeout(() => void ctx.close(), 420);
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
      playNotes([
        { freq: 440, delay: 0, duration: 0.09, type: 'sine' },
        { freq: 587.33, delay: 0.06, duration: 0.1, type: 'sine' },
        { freq: 392, delay: 0.12, duration: 0.15, type: 'sine' },
      ]);
      break;
    case 'wrong_ingredient_poof':
      playFunnyBoing();
      break;
    default:
      playNotes([
        { freq: 440, delay: 0, duration: 0.11, type: 'sine' },
        { freq: 523.25, delay: 0.09, duration: 0.14, type: 'sine' },
      ]);
      break;
  }
}

/** 伙伴小芽提示阶梯唤醒时的轻木琴音。 */
export function playHintChime(): void {
  playNotes([
    { freq: 659.25, delay: 0, duration: 0.12, type: 'sine', gain: 0.09 },
    { freq: 783.99, delay: 0.09, duration: 0.16, type: 'sine', gain: 0.09 },
  ]);
}

/** 委托完成时的欢快庆祝和弦。 */
export function playQuestFanfare(): void {
  playNotes([
    { freq: 523.25, delay: 0, duration: 0.13 },
    { freq: 659.25, delay: 0.09, duration: 0.13 },
    { freq: 783.99, delay: 0.18, duration: 0.14 },
    { freq: 1046.5, delay: 0.27, duration: 0.35, gain: 0.14 },
  ]);
}

/** 点击麦克风开始说话时的轻柔提示音。 */
export function playMicStart(): void {
  playNotes([{ freq: 587.33, delay: 0, duration: 0.09, type: 'sine', gain: 0.08 }]);
}
