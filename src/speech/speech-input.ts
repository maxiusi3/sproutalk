// 语音输入：游戏获取识别候选文本的唯一接口。见 docs/adr/0002-browser-speech-first-behind-seam.md。

export interface ListenHints {
  /** 当前场景可能出现的词，供识别器偏置（浏览器实现可忽略）。 */
  vocabulary?: readonly string[];
  /** 最长等待时间（毫秒）。 */
  timeoutMs?: number;
}

export interface Heard {
  /** 识别器给出的候选文本，按置信度排序；沉默时为空数组。 */
  alternatives: { transcript: string; confidence: number }[];
  /** 识别器报的错，例如 not-allowed（没有麦克风权限）。游戏据此提示家长。 */
  error?: string;
}

export interface SpeechInput {
  /** 听玩家说一句话，返回候选识别文本。signal 中止时尽快以沉默结束。 */
  listen(hints: ListenHints, signal?: AbortSignal): Promise<Heard>;
}
