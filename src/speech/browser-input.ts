// 浏览器语音识别 + 判定：第一版的真实语音输入。

import { judge, type JudgeOptions } from '../judge/judge';
import { recognizeOnce } from './browser-recognition';
import type { Heard, SpeechInput } from './speech-input';

export class BrowserSpeechInput implements SpeechInput {
  constructor(
    private readonly options: Partial<JudgeOptions> = {},
    private readonly onInterim?: (heard: Heard) => void,
  ) {}

  async listen(target: string, signal?: AbortSignal): Promise<Heard> {
    const recognition = await recognizeOnce({
      signal,
      onInterim: (text) => this.onInterim?.(judge(target, [text], this.options)),
      shouldStop: (text) => judge(target, [text], this.options).verdict === 'hit',
    });
    const judgement = judge(
      target,
      recognition.alternatives.map((a) => a.transcript),
      this.options,
    );
    // no-speech 只是孩子没出声，按沉默处理即可，不算故障。
    const error = recognition.error?.startsWith('no-speech') ? undefined : recognition.error;
    return { ...judgement, error };
  }
}
