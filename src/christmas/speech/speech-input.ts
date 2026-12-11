// 语音输入：游戏拿判定结果的唯一入口。见 docs/adr/0002-browser-speech-first-behind-seam.md。

import type { Judgement } from '../judge/judge';

export interface Heard extends Judgement {
  /** 识别器报的错，例如 not-allowed（没有麦克风权限）。游戏据此提示家长。 */
  error?: string;
}

export interface SpeechInput {
  /** 听玩家唱（说）一遍目标，返回判定。signal 中止时尽快以沉默结束。 */
  listen(target: string, signal?: AbortSignal): Promise<Heard>;
}
