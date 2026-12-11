// 键盘假输入：开发和自动化测试用，不开口也能把关卡玩完。
// 按 1 / 2 / 3 / 4 分别代表命中 / 部分命中 / 说错 / 沉默；触屏上用 press() 接按钮。

import { displayWords, type Verdict } from '../judge/judge';
import type { Heard, SpeechInput } from './speech-input';

export const KEY_VERDICTS: Readonly<Record<string, Verdict>> = { '1': 'hit', '2': 'partial', '3': 'miss', '4': 'silence' };

export class KeyboardSpeechInput implements SpeechInput {
  private pending: ((verdict: Verdict) => void) | undefined;

  constructor(keys: EventTarget = window) {
    keys.addEventListener('keydown', (e) => {
      const verdict = KEY_VERDICTS[(e as KeyboardEvent).key];
      if (verdict) this.press(verdict);
    });
  }

  get listening(): boolean {
    return this.pending !== undefined;
  }

  press(verdict: Verdict): void {
    const resolve = this.pending;
    this.pending = undefined;
    resolve?.(verdict);
  }

  listen(target: string, signal?: AbortSignal): Promise<Heard> {
    this.press('silence');
    return new Promise((resolve) => {
      if (signal?.aborted) return resolve(fakeJudgement(target, 'silence'));
      const onAbort = () => this.press('silence');
      signal?.addEventListener('abort', onAbort, { once: true });
      this.pending = (verdict) => {
        signal?.removeEventListener('abort', onAbort);
        resolve(fakeJudgement(target, verdict));
      };
    });
  }
}

/** 造一个和判定模块阈值一致的结果：命中唱全，部分命中唱前一半，说错一个词都没对上。 */
export function fakeJudgement(target: string, verdict: Verdict): Heard {
  const words = displayWords(target);
  const covered = verdict === 'hit' ? words.length : verdict === 'partial' ? Math.ceil(words.length / 2) : 0;
  const matched = words.map((_, i) => i < covered);
  const heard = verdict === 'silence' ? '' : verdict === 'miss' ? 'la la la' : words.slice(0, covered).join(' ');
  return { verdict, matched, coverage: words.length ? covered / words.length : 0, heard };
}
