// 运行环境：用哪种语音输入、是否解锁全部关卡。可以用网址参数切换，方便测试。

import { BrowserSpeechInput } from '../speech/browser-input';
import { speechRecognitionSupport } from '../speech/browser-recognition';
import { KeyboardSpeechInput } from '../speech/keyboard-input';
import type { SpeechInput } from '../speech/speech-input';

const params = new URLSearchParams(window.location.search);

export const voiceSupported = speechRecognitionSupport() !== 'none';

/** ?input=keys 强制用键盘；浏览器不支持语音识别时也自动改用键盘。 */
export const inputMode: 'voice' | 'keys' = params.get('input') === 'keys' || !voiceSupported ? 'keys' : 'voice';

/** ?unlock=all 解锁全部关卡。 */
export const unlockAll = params.get('unlock') === 'all';

let input: SpeechInput | undefined;

export function speechInput(): SpeechInput {
  input ??= inputMode === 'voice' ? new BrowserSpeechInput() : new KeyboardSpeechInput();
  return input;
}

/** 语音识别报错时给家长看的说明。 */
export function speechErrorHint(error: string): string {
  if (error.startsWith('not-allowed'))
    return '没有拿到麦克风权限。\n请在弹窗里点「允许」，或到 设置 → Safari → 麦克风 里打开。';
  if (error.startsWith('service-not-allowed'))
    return '语音识别服务不可用。\n可以试试到 设置 → 通用 → 键盘，打开「启用听写」。';
  if (error.startsWith('network')) return '连不上语音识别服务，请检查网络。';
  if (error === 'unsupported') return '这个浏览器不支持语音识别。\n请用 iPad 上的 Safari 打开。';
  return `语音识别出错：${error}`;
}
