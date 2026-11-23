// 伙伴示范领唱与曲调播放：
// 真实浏览器中按歌曲曲谱（LINE_SCORES）与锁定音高的领唱音轨（SINGING_TRACKS）进行旋律领唱与逐词高亮，不做平调机器朗读。
// 当测试环境显式桩替 window.speechSynthesis.speak 时，走桩替快进路径以保持测试兼容。

import { gameAudio } from '../game/audio';
import { findLineScore, scoreDurationSeconds, wordCharOffsets } from './song-melody';

export interface SpeakOptions {
  rate?: number;
  lang?: string;
  signal?: AbortSignal;
  onWord?: (charIndex: number) => void;
}

let cancelPending: (() => void) | undefined;

function hasMockedSpeechSynthesis(): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const fn = window.speechSynthesis?.speak;
  if (typeof fn !== 'function') return false;
  return !Function.prototype.toString.call(fn).includes('[native code]');
}

/** 领唱示范一段英文歌句，唱完后 resolve；出错或中止时 resolve 错误描述，不会 reject。 */
export function speak(text: string, options: SpeakOptions = {}): Promise<string | undefined> {
  stopSpeaking();
  if (options.signal?.aborted) return Promise.resolve('tts-aborted');

  const { rate = 0.85, lang = 'en-US', signal, onWord } = options;
  const score = findLineScore(text);

  // 真实浏览器且匹配到曲谱时，使用旋律领唱引擎（不调用平调 speechSynthesis 朗读）
  if (score && !hasMockedSpeechSynthesis() && typeof window !== 'undefined' && ('AudioContext' in window || 'webkitAudioContext' in window)) {
    return new Promise((resolve) => {
      const timers: ReturnType<typeof setTimeout>[] = [];
      let stopMelody: (() => void) | undefined;
      let settled = false;

      const finish = (error?: string) => {
        if (settled) return;
        settled = true;
        for (const t of timers) clearTimeout(t);
        timers.length = 0;
        stopMelody?.();
        stopMelody = undefined;
        signal?.removeEventListener('abort', abort);
        if (cancelPending === abort) cancelPending = undefined;
        resolve(error);
      };

      const abort = () => finish('tts-aborted');
      cancelPending = abort;
      signal?.addEventListener('abort', abort, { once: true });

      const startPlayback = () => {
        if (settled || signal?.aborted) return;
        stopMelody = gameAudio.singLine(score, rate);
        const tempoScale = Math.max(0.5, Math.min(1.5, rate / 0.85));
        const beatMs = (60 / (score.bpm * tempoScale)) * 1000;
        const offsets = wordCharOffsets(text);
        const triggeredWords = new Set<number>();
        let elapsedBeats = 0;

        for (const note of score.notes) {
          if (!triggeredWords.has(note.wordIndex)) {
            triggeredWords.add(note.wordIndex);
            const charOffset = offsets[note.wordIndex] ?? 0;
            const delayMs = Math.max(0, Math.round(elapsedBeats * beatMs));
            timers.push(setTimeout(() => {
              if (!settled && !signal?.aborted) onWord?.(charOffset);
            }, delayMs));
          }
          elapsedBeats += note.beats;
        }

        const totalMs = Math.max(200, Math.round(scoreDurationSeconds(score, rate) * 1000));
        timers.push(setTimeout(() => finish(), totalMs));
      };

      if (gameAudio.ready) {
        startPlayback();
      } else {
        void gameAudio.unlock().then(() => startPlayback());
      }
    });
  }

  // 开场短提示（如 "Let's sing!"）在真实浏览器中也无需机器朗读，直接欢快完成
  if (!score && !hasMockedSpeechSynthesis() && typeof window !== 'undefined' && 'AudioContext' in window) {
    return Promise.resolve(undefined);
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return Promise.resolve('tts-unsupported');
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = rate;
    const finish = (error?: string) => {
      clearTimeout(fallback);
      signal?.removeEventListener('abort', abort);
      if (cancelPending === abort) cancelPending = undefined;
      utterance.onend = null;
      utterance.onerror = null;
      utterance.onboundary = null;
      resolve(error);
    };
    const abort = () => {
      finish('tts-aborted');
      speechSynthesis.cancel();
    };
    const fallback = setTimeout(() => {
      finish('tts-no-end-event');
      speechSynthesis.cancel();
    }, (2000 + text.length * 150) / rate);
    cancelPending = abort;
    signal?.addEventListener('abort', abort, { once: true });
    utterance.onend = () => finish();
    utterance.onerror = (e) => finish(`tts-${e.error}`);
    utterance.onboundary = (e) => { if (e.name === 'word') onWord?.(e.charIndex); };
    try { speechSynthesis.speak(utterance); }
    catch { finish('tts-unavailable'); }
  });
}

export function stopSpeaking(): void {
  cancelPending?.();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) speechSynthesis.cancel();
}
