// 技术验证页：在 iPad Safari 上实测语音判定、背景音乐的影响和录屏。
// 要回答的问题见 .scratch/tech-spike/issue.md。

import { speak as speakText } from '../src/audio/tts';
import { displayWords, judge, type Judgement, type Verdict } from '../src/judge/judge';
import { recognizeOnce, speechRecognitionSupport, type Recognition } from '../src/speech/browser-recognition';
import { Backing, type MusicLevel } from './backing';
import { LINES } from './lines';
import { canCaptureCanvas, recordClip, supportedRecordingTypes } from './recorder';
import { startStage } from './stage';

interface SingTrial {
  kind: 'sing';
  at: string;
  tester: string;
  line: string;
  music: MusicLevel;
  demo: boolean;
  ttsError?: string;
  recognition: Recognition;
  judgement: Judgement;
  /** 测试者听到的实际情况，用来校准判定阈值。 */
  human?: Verdict;
  note?: string;
}

interface RecordTrial {
  kind: 'record';
  at: string;
  tester: string;
  ok: boolean;
  mimeType?: string;
  bytes?: number;
  micError?: string;
  error?: string;
  recognition?: Recognition;
  note?: string;
}

type Trial = SingTrial | RecordTrial;

const STORAGE_KEY = 'justalk-spike-trials';
const MUSIC_LEVELS: MusicLevel[] = ['full', 'beat', 'mute'];
const MUSIC_NAMES: Record<MusicLevel, string> = { full: '照常', beat: '轻节拍', mute: '静音' };
const VERDICTS: Verdict[] = ['hit', 'partial', 'miss', 'silence'];
const VERDICT_NAMES: Record<Verdict, string> = { hit: '命中', partial: '部分命中', miss: '说错', silence: '沉默' };
const HUMAN_NAMES: Record<Verdict, string> = { hit: '唱对了', partial: '唱了一部分', miss: '没唱对', silence: '没出声' };

const trials: Trial[] = load();
let busy = false;
let audio: { ctx: AudioContext; recordDest: MediaStreamAudioDestinationNode; backing: Backing } | undefined;
let clip: { file: File; url: string } | undefined;

const ua = navigator.userAgent;
const inWeChat = /MicroMessenger/i.test(ua);
const env = [
  `浏览器：${ua}`,
  `在微信里：${inWeChat ? '是' : '否'}`,
  `HTTPS（安全上下文）：${window.isSecureContext ? '是' : '否'}`,
  `语音识别接口：${{ standard: 'SpeechRecognition', webkit: 'webkitSpeechRecognition', none: '无' }[speechRecognitionSupport()]}`,
  `语音合成：${'speechSynthesis' in window ? '有' : '无'}`,
  `getUserMedia：${typeof navigator.mediaDevices?.getUserMedia === 'function' ? '有' : '无'}`,
  `canvas.captureStream：${canCaptureCanvas() ? '有' : '无'}`,
  `MediaRecorder 格式：${supportedRecordingTypes().join(', ') || '无'}`,
  `分享文件：${canShareFiles() ? '可以' : '不行'}`,
];

// ---- 初始化 ----

const lineSelect = $<HTMLSelectElement>('line');
LINES.forEach((l, i) => lineSelect.add(new Option(`${l.song}：${l.text}`, String(i))));
lineSelect.onchange = () => renderWords(currentLine().text);
renderWords(currentLine().text);

$('wechat-banner').hidden = !inWeChat;
$('env').replaceChildren(...env.map((text) => Object.assign(document.createElement('li'), { textContent: text })));
startStage($<HTMLCanvasElement>('stage'), () => currentLine().text);

$('sing').onclick = () => void sing();
$('record').onclick = () => void record();
$('share').onclick = () => void share();
$('copy-md').onclick = () => void copy(summaryMarkdown());
$('copy-json').onclick = () => void copy(JSON.stringify({ env, trials }, null, 2));
$('clear').onclick = () => {
  if (!confirm('清空全部记录？')) return;
  trials.length = 0;
  save();
  render();
};
for (const button of document.querySelectorAll<HTMLButtonElement>('#label-row button')) {
  button.onclick = () => labelLast(button.dataset.label as Verdict);
}
render();

// ---- 唱一句 ----

async function sing(): Promise<void> {
  if (busy) return;
  setBusy(true);
  // 在点击的同一个调用栈里解锁音频，iOS 要求这样。
  const { ctx, backing } = getAudio();
  void ctx.resume();
  const line = currentLine();
  const music = musicLevel();
  const demo = $<HTMLInputElement>('demo').checked;
  renderWords(line.text);
  $('heard').textContent = '';
  $('verdict').textContent = '';
  $('label-row').hidden = true;
  for (const button of document.querySelectorAll('#label-row button')) button.classList.remove('chosen');

  try {
    backing.setLevel('full', true);
    backing.start();
    let ttsError: string | undefined;
    if (demo) {
      status('示范中…');
      ttsError = await speak(line.text);
    }
    backing.setLevel(music);
    status('请唱！');
    const recognition = await recognizeOnce({ onInterim: (text) => ($('heard').textContent = text) });
    backing.stop();

    const judgement = judge(line.text, recognition.alternatives.map((a) => a.transcript));
    renderWords(line.text, judgement.matched);
    $('heard').textContent = judgement.heard ? `听到：${judgement.heard}` : '没听到内容';
    const delay = resultDelay(recognition);
    $('verdict').textContent =
      `${VERDICT_NAMES[judgement.verdict]}（${Math.round(judgement.coverage * 100)}%）` +
      (delay === undefined ? '' : ` · 唱完后 ${delay} ms 出结果`);
    $('verdict').className = judgement.verdict;
    trials.push({
      kind: 'sing',
      at: new Date().toISOString(),
      tester: tester(),
      line: line.text,
      music,
      demo,
      ttsError,
      recognition,
      judgement,
      note: note(),
    });
    save();
    render();
    $('label-row').hidden = false;
    status(hint(recognition, demo));
  } catch (e) {
    status(`出错了：${String(e)}`);
  } finally {
    backing.stop();
    setBusy(false);
  }
}

function labelLast(human: Verdict): void {
  const last = [...trials].reverse().find((t): t is SingTrial => t.kind === 'sing');
  if (!last) return;
  last.human = human;
  last.note = note();
  save();
  render();
  for (const button of document.querySelectorAll<HTMLButtonElement>('#label-row button')) {
    button.classList.toggle('chosen', button.dataset.label === human);
  }
}

function hint(r: Recognition, demo: boolean): string {
  const error = r.error ?? '';
  if (error.startsWith('not-allowed'))
    return demo
      ? '权限被拒绝。可能是没允许麦克风，也可能是 Safari 要求点击后立刻开始识别：试试取消「先播放示范」再测一次。'
      : '权限被拒绝：检查是否允许了麦克风和语音识别。';
  if (error.startsWith('service-not-allowed')) return '识别服务不可用：检查 设置 → 通用 → 键盘 →「启用听写」是否打开。';
  if (error.startsWith('network')) return '网络错误：连不上识别服务。';
  if (error === 'unsupported') return '这个浏览器不支持语音识别。';
  if (error.startsWith('no-speech')) return '没检测到声音。';
  if (error) return `识别报错：${error}`;
  return '请在下面选择你听到的实际情况。';
}

// ---- 录屏 ----

async function record(): Promise<void> {
  if (busy) return;
  setBusy(true);
  const { ctx, recordDest, backing } = getAudio();
  void ctx.resume();
  const trial: RecordTrial = { kind: 'record', at: new Date().toISOString(), tester: tester(), ok: false, note: note() };
  let mic: MediaStream | undefined;
  let micSource: MediaStreamAudioSourceNode | undefined;

  try {
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      // 麦克风只进录像，不进扬声器，避免啸叫。
      micSource = ctx.createMediaStreamSource(mic);
      micSource.connect(recordDest);
    } catch (e) {
      trial.micError = String(e);
    }
    backing.setLevel(musicLevel(), true);
    backing.start();
    rec('录制中，请对着 iPad 唱…');
    const recognition = $<HTMLInputElement>('rec-recognize').checked ? recognizeOnce({ timeoutMs: 9000 }) : undefined;
    const blob = await recordClip($<HTMLCanvasElement>('stage'), recordDest.stream, 10_000);
    trial.recognition = await recognition;
    trial.ok = blob.size > 0;
    trial.mimeType = blob.type;
    trial.bytes = blob.size;
    showClip(blob);
    const heard = trial.recognition?.alternatives[0]?.transcript;
    rec(
      `录好了：${(blob.size / 1024).toFixed(0)} KB，${blob.type}` +
        (trial.micError ? `；麦克风没录上（${trial.micError}）` : '') +
        (trial.recognition ? `；同时识别：${heard ?? '没听到'}${trial.recognition.error ? `（${trial.recognition.error}）` : ''}` : ''),
    );
  } catch (e) {
    trial.error = String(e);
    rec(`录屏失败：${trial.error}`);
  } finally {
    backing.stop();
    micSource?.disconnect();
    mic?.getTracks().forEach((t) => t.stop());
    trials.push(trial);
    save();
    render();
    setBusy(false);
  }
}

function showClip(blob: Blob): void {
  if (clip) URL.revokeObjectURL(clip.url);
  const ext = blob.type.includes('webm') ? 'webm' : 'mp4';
  const file = new File([blob], `justalk-${Date.now()}.${ext}`, { type: blob.type });
  clip = { file, url: URL.createObjectURL(blob) };
  const video = $<HTMLVideoElement>('playback');
  video.src = clip.url;
  video.hidden = false;
  $('share').hidden = !canShareFiles(file);
  const link = $<HTMLAnchorElement>('download');
  link.href = clip.url;
  link.download = file.name;
  link.hidden = false;
}

async function share(): Promise<void> {
  if (!clip) return;
  try {
    await navigator.share({ files: [clip.file], title: 'Justalk' });
    rec('分享面板已打开');
  } catch (e) {
    rec(`分享失败：${String(e)}`);
  }
}

// ---- 结果 ----

function render(): void {
  const sings = singTrials();
  const lines = MUSIC_LEVELS.map((level) => {
    const s = levelStats(sings.filter((t) => t.music === level));
    if (s.n === 0) return `${MUSIC_NAMES[level]}：还没测`;
    return (
      `${MUSIC_NAMES[level]}：${s.n} 次 · ` +
      VERDICTS.map((v) => `${VERDICT_NAMES[v]} ${s.counts[v]}`).join(' / ') +
      (s.medianDelay === undefined ? '' : ` · 唱完后约 ${s.medianDelay} ms 出结果`) +
      (s.labeled ? ` · 与人工一致 ${s.agree}/${s.labeled}` : '')
    );
  });
  $('summary').replaceChildren(...lines.map((text) => Object.assign(document.createElement('p'), { textContent: text })));

  const head = ['时间', '测试者', '内容', '音乐', '判定', '识别文字', '人工', '出结果', '错误 / 备注'];
  const rows = [...trials].reverse().map((t) =>
    t.kind === 'sing'
      ? [
          time(t.at),
          t.tester,
          t.line,
          MUSIC_NAMES[t.music],
          `${VERDICT_NAMES[t.judgement.verdict]} ${Math.round(t.judgement.coverage * 100)}%`,
          t.judgement.heard,
          t.human ? HUMAN_NAMES[t.human] : '',
          ms(resultDelay(t.recognition)),
          [t.recognition.error, t.ttsError, t.note].filter(Boolean).join('；'),
        ]
      : [
          time(t.at),
          t.tester,
          '录屏',
          '',
          t.ok ? '成功' : '失败',
          t.recognition?.alternatives[0]?.transcript ?? '',
          '',
          '',
          [t.error, t.micError, t.recognition?.error, t.mimeType, t.note].filter(Boolean).join('；'),
        ],
  );
  const table = $<HTMLTableElement>('log');
  table.replaceChildren();
  const headRow = table.createTHead().insertRow();
  for (const h of head) headRow.append(Object.assign(document.createElement('th'), { textContent: h }));
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    row.forEach((cell, i) => {
      const td = tr.insertCell();
      td.textContent = cell;
      if (i === 2 || i === 5 || i === 8) td.className = 'wrap';
    });
  }
}

function summaryMarkdown(): string {
  const sings = singTrials();
  const records = trials.filter((t): t is RecordTrial => t.kind === 'record');
  const out: string[] = [`# 技术验证结果`, '', `导出时间：${new Date().toLocaleString()}`, '', '## 环境', '', ...env.map((e) => `- ${e}`)];

  out.push('', '## 识别（按跟读时的背景音乐分组）', '');
  out.push('| 背景音乐 | 次数 | 命中 | 部分命中 | 说错 | 沉默 | 有报错 | 唱完到出结果（中位数） | 与人工一致 |');
  out.push('|---|---|---|---|---|---|---|---|---|');
  for (const level of MUSIC_LEVELS) {
    const s = levelStats(sings.filter((t) => t.music === level));
    out.push(
      `| ${MUSIC_NAMES[level]} | ${s.n} | ${VERDICTS.map((v) => s.counts[v]).join(' | ')} | ${s.errors} | ${ms(s.medianDelay)} | ${s.agree}/${s.labeled} |`,
    );
  }

  out.push('', '## 人工判断与覆盖率（用来校准判定阈值）', '');
  out.push('当前阈值：覆盖率 ≥ 80% 为命中，≥ 40% 为部分命中。', '');
  out.push('| 人工判断 | 次数 | 各次覆盖率 |', '|---|---|---|');
  for (const v of VERDICTS) {
    const coverages = sings
      .filter((t) => t.human === v)
      .map((t) => Math.round(t.judgement.coverage * 100))
      .sort((a, b) => a - b);
    out.push(`| ${HUMAN_NAMES[v]} | ${coverages.length} | ${coverages.map((c) => `${c}%`).join(', ')} |`);
  }

  out.push('', '## 录屏', '');
  if (records.length === 0) out.push('还没测。');
  for (const r of records) {
    out.push(
      `- ${time(r.at)} ${r.ok ? '成功' : '失败'}` +
        (r.mimeType ? `，${r.mimeType}` : '') +
        (r.bytes ? `，${(r.bytes / 1024).toFixed(0)} KB` : '') +
        (r.micError ? `，麦克风：${r.micError}` : '') +
        (r.error ? `，错误：${r.error}` : '') +
        (r.recognition ? `，同时识别：${r.recognition.alternatives[0]?.transcript ?? '没听到'}${r.recognition.error ? `（${r.recognition.error}）` : ''}` : '') +
        (r.note ? `，备注：${r.note}` : ''),
    );
  }

  out.push('', '## 逐条记录', '');
  out.push('| 时间 | 测试者 | 歌句 | 音乐 | 示范 | 判定 | 覆盖率 | 识别文字 | 人工 | 出结果 | 错误 | 备注 |');
  out.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const t of sings) {
    out.push(
      '| ' +
        [
          time(t.at),
          t.tester,
          t.line,
          MUSIC_NAMES[t.music],
          t.demo ? '有' : '无',
          VERDICT_NAMES[t.judgement.verdict],
          `${Math.round(t.judgement.coverage * 100)}%`,
          t.judgement.heard,
          t.human ? HUMAN_NAMES[t.human] : '',
          ms(resultDelay(t.recognition)),
          [t.recognition.error, t.ttsError].filter(Boolean).join('；'),
          t.note ?? '',
        ]
          .map((c) => c.replace(/\|/g, '\\|'))
          .join(' | ') +
        ' |',
    );
  }
  return out.join('\n') + '\n';
}

function levelStats(list: SingTrial[]) {
  const counts = Object.fromEntries(VERDICTS.map((v) => [v, 0])) as Record<Verdict, number>;
  for (const t of list) counts[t.judgement.verdict]++;
  const labeled = list.filter((t) => t.human);
  return {
    n: list.length,
    counts,
    errors: list.filter((t) => t.recognition.error && !t.recognition.error.startsWith('no-speech')).length,
    medianDelay: median(list.map((t) => resultDelay(t.recognition)).filter((d): d is number => d !== undefined)),
    labeled: labeled.length,
    agree: labeled.filter((t) => t.human === t.judgement.verdict).length,
  };
}

async function copy(text: string): Promise<void> {
  const box = $<HTMLTextAreaElement>('export');
  try {
    await navigator.clipboard.writeText(text);
    box.hidden = true;
    $('copy-status').textContent = '已复制';
  } catch {
    box.hidden = false;
    box.value = text;
    box.select();
    $('copy-status').textContent = '自动复制失败，请在下面全选后手动复制';
  }
}

// ---- 工具 ----

function getAudio() {
  if (!audio) {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const recordDest = ctx.createMediaStreamDestination();
    audio = { ctx, recordDest, backing: new Backing(ctx, [ctx.destination, recordDest]) };
  }
  return audio;
}

function speak(text: string): Promise<string | undefined> {
  return speakText(text, { rate: 0.85 });
}

/** 从检测到"唱完"（或最后一次出字）到识别结束的毫秒数。 */
function resultDelay(r: Recognition): number | undefined {
  const { speechEnd, lastResult, end } = r.timeline;
  const from = speechEnd ?? lastResult;
  return from === undefined || end === undefined ? undefined : Math.max(0, end - from);
}

function canShareFiles(file = new File(['x'], 'x.mp4', { type: 'video/mp4' })): boolean {
  try {
    return navigator.canShare?.({ files: [file] }) ?? false;
  } catch {
    return false;
  }
}

function renderWords(text: string, matched?: boolean[]): void {
  const box = $('words');
  box.replaceChildren();
  displayWords(text).forEach((word, i) => {
    const span = document.createElement('span');
    span.textContent = word;
    if (matched) span.className = matched[i] ? 'hit' : 'missed';
    box.append(span, ' ');
  });
}

function singTrials(): SingTrial[] {
  return trials.filter((t): t is SingTrial => t.kind === 'sing');
}

function currentLine() {
  return LINES[Number(lineSelect.value)] ?? LINES[0];
}

function musicLevel(): MusicLevel {
  return (document.querySelector<HTMLInputElement>('input[name="music"]:checked')?.value ?? 'full') as MusicLevel;
}

function tester(): string {
  return $<HTMLInputElement>('tester').value.trim();
}

function note(): string | undefined {
  return $<HTMLInputElement>('note').value.trim() || undefined;
}

function setBusy(value: boolean): void {
  busy = value;
  $<HTMLButtonElement>('sing').disabled = value;
  $<HTMLButtonElement>('record').disabled = value;
}

function status(text: string): void {
  $('status').textContent = text;
}

function rec(text: string): void {
  $('rec-status').textContent = text;
}

function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return Math.round(sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2);
}

function ms(value: number | undefined): string {
  return value === undefined ? '' : `${value} ms`;
}

function time(iso: string): string {
  return new Date(iso).toLocaleTimeString();
}

function load(): Trial[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as Trial[];
  } catch {
    return [];
  }
}

function save(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trials));
  } catch {
    // 隐私模式下存不了，只影响刷新后恢复记录。
  }
}

function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} not found`);
  return el as T;
}
