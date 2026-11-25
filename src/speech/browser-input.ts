// 浏览器语音识别：第一版的真实语音输入，返回多条候选文本供理解引擎使用。

import { recognizeOnce } from './browser-recognition';
import type { Heard, ListenHints, SpeechInput } from './speech-input';

export class BrowserSpeechInput implements SpeechInput {
  async listen(hints: ListenHints, signal?: AbortSignal): Promise<Heard> {
    const recognition = await recognizeOnce({
      signal,
      timeoutMs: hints.timeoutMs,
    });
    // no-speech 只是玩家没出声，按沉默处理即可，不算故障。
    const error = recognition.error?.startsWith('no-speech') ? undefined : recognition.error;
    return {
      alternatives: recognition.alternatives,
      error,
    };
  }
}
