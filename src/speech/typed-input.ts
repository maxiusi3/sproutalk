// 打字输入：用于自动化测试和阶段 1 真人扮演原型（大人代为输入玩家说的话），不依赖 window。

import type { Heard, ListenHints, SpeechInput } from './speech-input';

const silence = (): Heard => ({ alternatives: [] });

export class TypedSpeechInput implements SpeechInput {
  private pending: ((heard: Heard) => void) | undefined;

  get listening(): boolean {
    return this.pending !== undefined;
  }

  submit(text: string): void {
    const resolve = this.pending;
    this.pending = undefined;
    if (!resolve) return;
    const trimmed = text.trim();
    resolve(trimmed === '' ? silence() : { alternatives: [{ transcript: trimmed, confidence: 1 }] });
  }

  listen(_hints: ListenHints = {}, signal?: AbortSignal): Promise<Heard> {
    this.submit('');
    return new Promise((resolve) => {
      if (signal?.aborted) {
        resolve(silence());
        return;
      }
      const onAbort = () => this.submit('');
      signal?.addEventListener('abort', onAbort, { once: true });
      this.pending = (heard) => {
        signal?.removeEventListener('abort', onAbort);
        resolve(heard);
      };
    });
  }
}
