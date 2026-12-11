// 浏览器自带语音识别（Web Speech API）的一次性封装：开麦、听一句、返回原始结果。
// 只负责拿到识别文字和时间点；判定交给 src/judge。

export interface Alternative {
  transcript: string;
  confidence: number;
}

/** 各事件相对 start() 的毫秒数；没发生的事件不出现。 */
export interface Timeline {
  audioStart?: number;
  speechStart?: number;
  firstResult?: number;
  speechEnd?: number;
  lastResult?: number;
  end?: number;
}

export interface Recognition {
  /** 识别器给出的候选，第一条最可信。没听到任何东西时为空数组。 */
  alternatives: Alternative[];
  /** 没收到最终结果，用的是最后一次中间结果。 */
  fromInterim: boolean;
  /** 识别器报的错（如 not-allowed、service-not-allowed、no-speech、network），或本封装发现的问题。 */
  error?: string;
  timeline: Timeline;
}

export interface RecognizeOptions {
  lang?: string;
  maxAlternatives?: number;
  /** 到时间就调用 stop() 收尾，再过 3 秒仍没结束就强制放弃。 */
  timeoutMs?: number;
  onInterim?: (text: string) => void;
  /** 当中间或阶段识别已满足命中条件时，允许提前优雅收尾，不必干等超时。 */
  shouldStop?: (text: string) => boolean;
  /** 中止时立刻停止识别，以已听到的内容结束。 */
  signal?: AbortSignal;
}

export function speechRecognitionSupport(): 'standard' | 'webkit' | 'none' {
  const w = window as unknown as Record<string, unknown>;
  if (typeof w.SpeechRecognition === 'function') return 'standard';
  if (typeof w.webkitSpeechRecognition === 'function') return 'webkit';
  return 'none';
}

export function recognizeOnce(options: RecognizeOptions = {}): Promise<Recognition> {
  const { lang = 'en-US', maxAlternatives = 3, timeoutMs = 8000, onInterim, shouldStop, signal } = options;
  const timeline: Timeline = {};
  const Ctor = recognitionConstructor();
  if (!Ctor) return Promise.resolve({ alternatives: [], fromInterim: false, error: 'unsupported', timeline });
  if (signal?.aborted) return Promise.resolve({ alternatives: [], fromInterim: false, error: 'aborted', timeline });

  return new Promise((resolve) => {
    const startedAt = performance.now();
    const since = () => Math.round(performance.now() - startedAt);
    const finals: Alternative[][] = [];
    let interim = '';
    let error: string | undefined;
    let stopTimer: ReturnType<typeof setTimeout> | undefined;
    let earlyStopTimer: ReturnType<typeof setTimeout> | undefined;
    let giveUpTimer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(stopTimer);
      clearTimeout(earlyStopTimer);
      clearTimeout(giveUpTimer);
      signal?.removeEventListener('abort', onAbort);
      rec.onaudiostart = rec.onspeechstart = rec.onspeechend = null;
      rec.onresult = rec.onerror = rec.onend = null;
      timeline.end = since();
      const alternatives = combine(finals.filter((f) => f.length > 0));
      const fromInterim = alternatives.length === 0 && interim.trim() !== '';
      resolve({
        alternatives: fromInterim ? [{ transcript: interim.trim(), confidence: 0 }] : alternatives,
        fromInterim,
        error,
        timeline,
      });
    };

    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = maxAlternatives;
    rec.onaudiostart = () => { if (!settled) timeline.audioStart ??= since(); };
    rec.onspeechstart = () => { if (!settled) timeline.speechStart ??= since(); };
    rec.onspeechend = () => { if (!settled) timeline.speechEnd ??= since(); };
    rec.onresult = (event) => {
      if (settled) return;
      const t = since();
      timeline.firstResult ??= t;
      timeline.lastResult = t;
      const texts: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          finals[i] = Array.from({ length: result.length }, (_, k) => ({
            transcript: result[k].transcript.trim(),
            confidence: result[k].confidence,
          }));
        }
        texts.push(result[0].transcript.trim());
      }
      interim = texts.join(' ');
      onInterim?.(interim);
      if (!earlyStopTimer && shouldStop?.(interim)) {
        earlyStopTimer = setTimeout(() => {
          if (!settled) {
            try { rec.stop(); }
            catch (e) { abortRecognition(`stop-threw: ${String(e)}`); }
          }
        }, 350);
      }
    };
    rec.onerror = (event) => {
      if (settled) return;
      error ??= event.message ? `${event.error}: ${event.message}` : event.error;
    };
    rec.onend = finish;

    const abortRecognition = (reason: string) => {
      if (settled) return;
      error ??= reason;
      // 先结束本次等待并拆掉回调，避免原生 abort 的异常或迟到事件继续影响画面。
      finish();
      try { rec.abort(); } catch { /* 浏览器未能中止，调用方仍收到本次故障并停止跟读。 */ }
    };
    const onAbort = () => abortRecognition('aborted');
    stopTimer = setTimeout(() => {
      try { rec.stop(); }
      catch (e) { abortRecognition(`stop-threw: ${String(e)}`); }
    }, timeoutMs);
    giveUpTimer = setTimeout(() => abortRecognition('no-end-event'), timeoutMs + 3000);
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      rec.start();
    } catch (e) {
      error = `start-threw: ${String(e)}`;
      finish();
    }
  });
}

/** 一句话可能被切成多段最终结果：按候选序号把各段拼起来。 */
function combine(segments: Alternative[][]): Alternative[] {
  if (segments.length === 0) return [];
  const count = Math.max(...segments.map((s) => s.length));
  return Array.from({ length: count }, (_, k) => {
    const parts = segments.map((s) => s[Math.min(k, s.length - 1)]);
    return {
      transcript: parts.map((p) => p.transcript).join(' '),
      confidence: Math.min(...parts.map((p) => p.confidence)),
    };
  });
}

// TypeScript 的 DOM 类型不含 Web Speech 识别接口，这里只声明用到的部分。
interface RecognitionResultLike {
  readonly length: number;
  readonly isFinal: boolean;
  readonly [index: number]: { transcript: string; confidence: number };
}

interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onaudiostart: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  onresult: ((event: { results: { readonly length: number; readonly [index: number]: RecognitionResultLike } }) => void) | null;
  onerror: ((event: { error: string; message?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

function recognitionConstructor(): (new () => RecognitionLike) | undefined {
  const w = window as unknown as Record<string, (new () => RecognitionLike) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}
