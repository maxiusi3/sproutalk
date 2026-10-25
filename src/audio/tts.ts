// 浏览器朗读（speechSynthesis）：示范演唱的占位，正式音频做好后替换。

export interface SpeakOptions {
  rate?: number;
  lang?: string;
}

/** 朗读一段英文，读完后 resolve；出错时 resolve 错误描述，不会 reject。 */
export function speak(text: string, options: SpeakOptions = {}): Promise<string | undefined> {
  if (!('speechSynthesis' in window)) return Promise.resolve('tts-unsupported');
  const { rate = 0.85, lang = 'en-US' } = options;
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = rate;
    // iOS 上 onend 偶尔不触发，按文字长度兜底。
    const fallback = setTimeout(() => resolve('tts-no-end-event'), (2000 + text.length * 150) / rate);
    utterance.onend = () => {
      clearTimeout(fallback);
      resolve(undefined);
    };
    utterance.onerror = (e) => {
      clearTimeout(fallback);
      resolve(`tts-${e.error}`);
    };
    speechSynthesis.cancel();
    speechSynthesis.speak(utterance);
  });
}

export function stopSpeaking(): void {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}
