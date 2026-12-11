import { validParentAnswer } from '../privacy/consent';
import { ClipAsset, shareClip } from '../recording/clip';
import type { RecordedClip, RecordingFailure } from '../recording/recorder';

const SYSTEM_GUIDE = `
  <h3>iPad 系统录屏</h3>
  <ol>
    <li>打开控制中心，长按屏幕录制按钮。</li>
    <li>如需收进玩家声音，请家长选择开启麦克风，再开始录制。</li>
    <li>回到游戏，结束后在控制中心停止录制。</li>
    <li>请家长到「照片」检查视频和声音，再自行决定保存或分享。</li>
  </ol>
  <p class="small">系统录屏可能收进通知等屏幕内容，建议先开启专注模式。本游戏无法确认系统录屏是否启动、保存或分享。</p>`;

interface DialogOptions {
  signal: AbortSignal;
  onClose?(): void;
  onDispose?(): void;
}

function dialog(title: string, content: string, options: DialogOptions) {
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
  const element = document.createElement('dialog');
  element.className = 'recording-dialog family-panel';
  element.setAttribute('aria-labelledby', 'recording-title');
  element.innerHTML = `<h2 id="recording-title" tabindex="-1">${title}</h2>${content}<p role="status" aria-live="polite"></p><button data-close class="secondary">返回游戏</button>`;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    options.signal.removeEventListener('abort', close);
    options.onDispose?.();
    element.close();
    element.remove();
    previousFocus?.focus();
    options.onClose?.();
  };
  element.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  element.querySelector<HTMLButtonElement>('[data-close]')!.onclick = close;
  options.signal.addEventListener('abort', close, { once: true });
  document.body.append(element);
  element.showModal();
  element.querySelector<HTMLElement>('h2')!.focus({ preventScroll: true });
  element.scrollTop = 0;
  if (options.signal.aborted) close();
  return { element, close, status: element.querySelector<HTMLElement>('[role=status]')! };
}

function parentQuestion(): { a: number; b: number; html: string } {
  const a = 12 + Math.floor(Math.random() * 18);
  const b = 13 + Math.floor(Math.random() * 17);
  return {
    a, b,
    html: `<label data-testid="parent-question" for="recording-answer">请家长计算 ${a} + ${b} = ?</label>
      <input id="recording-answer" type="text" inputmode="numeric" pattern="[0-9]+" autocomplete="off" required>
      <p class="small">算术题只防止误触，不用于身份核验。</p>`,
  };
}

export function recordingButton(onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.id = 'recording-control';
  button.textContent = '录屏与分享';
  button.onclick = onClick;
  document.body.append(button);
  return button;
}

interface RecordDialogOptions extends DialogOptions {
  experimental: boolean;
  supported: boolean;
  microphoneAllowed: boolean;
  notice?: string;
  onRecord(microphone: boolean): void;
}

export function openRecordingOptions(options: RecordDialogOptions): () => void {
  if (options.signal.aborted) return () => undefined;
  const question = parentQuestion();
  const available = options.experimental && options.supported;
  const form = available ? `
    <h3>本机录屏实验</h3>
    <p>只录接下来的 10 秒，最多 16 MiB，只保留当前片段。新录屏会替换旧片段；返回选关、离开结算或重玩后清除。不会自动上传或保存到文件。</p>
    <p class="notice">可用的游戏音效会录入视频，关闭音效时该音轨静音；当前 TTS 朗读不能直接混入。边语音识别边录屏尚未通过 iPad 真机验证；请先检查片段，再决定是否导出。</p>
    <form data-record-form>
      <label class="ack"><input data-consent type="checkbox" required>我同意本次在本机生成录屏</label>
      ${options.microphoneAllowed ? '<label class="ack"><input data-microphone type="checkbox">同时收进麦克风声音</label>' : '<p>键盘假输入可录画面和游戏音效，不开启麦克风。</p>'}
      ${question.html}
      <button type="submit">同意并录制 10 秒</button>
    </form>` : options.experimental ? '<p class="notice">本机录屏能力不可用，请使用系统录屏。</p>' : '<p>本机录屏仍在实验验证阶段，当前使用系统录屏。</p>';
  let starting = false;
  const view = dialog('家长录屏', `<p data-record-notice class="notice" hidden></p>${form}${SYSTEM_GUIDE}`, {
    ...options,
    onClose: () => { if (!starting) options.onClose?.(); },
  });
  if (options.notice) {
    const notice = view.element.querySelector<HTMLElement>('[data-record-notice]')!;
    notice.textContent = options.notice;
    notice.hidden = false;
  }
  if (available) {
    view.element.querySelector<HTMLFormElement>('[data-record-form]')!.onsubmit = (event) => {
      event.preventDefault();
      if (options.signal.aborted || starting) return;
      const acknowledged = view.element.querySelector<HTMLInputElement>('[data-consent]')!.checked;
      const answer = view.element.querySelector<HTMLInputElement>('#recording-answer')!.value;
      if (!acknowledged || !validParentAnswer(answer, question.a, question.b)) {
        view.status.textContent = '请家长确认录屏说明并核对算式。';
        return;
      }
      const microphone = options.microphoneAllowed && (view.element.querySelector<HTMLInputElement>('[data-microphone]')?.checked ?? false);
      starting = true;
      view.close();
      options.onRecord(microphone);
    };
  }
  return view.close;
}

interface ClipDialogOptions extends DialogOptions {
  clip?: RecordedClip;
  levelId: number;
  onDelete(): void;
  onExport?(outcome: 'download-requested' | Awaited<ReturnType<typeof shareClip>>): void;
}

export function openClipPreview(options: ClipDialogOptions): () => void {
  if (options.signal.aborted) return () => undefined;
  let asset: ClipAsset | undefined;
  try { if (options.clip) asset = new ClipAsset(options.clip, options.levelId); } catch { /* 显示系统录屏回退。 */ }
  options.clip = undefined;
  const question = parentQuestion();
  const audioHints: Record<RecordedClip['audio'], string> = {
    none: '本片段只有画面，没有声音。',
    game: '本片段包含游戏音效音轨，没有麦克风声音；关闭音效期间静音。',
    microphone: '本片段包含麦克风声音，没有游戏音效音轨。',
    'game-and-microphone': '本片段包含游戏音效和麦克风的混合音轨。',
  };
  const content = asset ? `
    <div data-preview>
      <video aria-label="本机录屏预览" controls playsinline preload="metadata"></video>
      <p>${audioHints[asset.clip.audio]}当前 TTS 朗读不会被直接混入。</p>
      <p>片段目前只在此页面内存中。导出后会交给浏览器或您选择的应用，本机删除不影响已经导出的副本。</p>
      <form data-export-gate>${question.html}<button type="submit">我是家长，允许导出</button></form>
      <div class="recording-actions"><button data-share disabled>分享视频</button><button data-download disabled>下载视频</button></div>
      <button data-delete class="text-button">删除本机片段</button>
    </div>` : '<p>没有保留当前关卡的本机片段。</p>';
  const view = dialog('本机录屏与分享', `${content}${SYSTEM_GUIDE}`, {
    ...options,
    onDispose: () => {
      const video = view.element.querySelector('video');
      video?.pause();
      video?.removeAttribute('src');
      video?.load();
      asset?.dispose();
      asset = undefined;
      options.onDispose?.();
    },
  });
  if (!asset) return view.close;
  const video = view.element.querySelector('video')!;
  video.src = asset.url;
  const share = view.element.querySelector<HTMLButtonElement>('[data-share]')!;
  const download = view.element.querySelector<HTMLButtonElement>('[data-download]')!;
  const remove = view.element.querySelector<HTMLButtonElement>('[data-delete]')!;
  let authorized = false;
  let busy = false;
  view.element.querySelector<HTMLFormElement>('[data-export-gate]')!.onsubmit = (event) => {
    event.preventDefault();
    if (!validParentAnswer(view.element.querySelector<HTMLInputElement>('#recording-answer')!.value, question.a, question.b)) {
      view.status.textContent = '请家长核对算式后再继续。';
      return;
    }
    authorized = true;
    share.disabled = false;
    download.disabled = false;
    view.status.textContent = '请家长再点一次分享或下载。';
  };
  share.onclick = async () => {
    if (!authorized || !asset || busy) return;
    busy = true;
    video.pause();
    share.disabled = download.disabled = remove.disabled = true;
    const outcome = await shareClip(asset.file);
    if (options.signal.aborted || !view.element.isConnected) return;
    options.onExport?.(outcome);
    busy = false;
    share.disabled = download.disabled = remove.disabled = false;
    const hints = {
      shared: '已交给系统分享。是否发布由您选择的应用决定。',
      cancelled: '已取消分享，片段仍只在本机。',
      unsupported: '当前浏览器不能直接分享此文件，请尝试下载视频或系统录屏。',
      failed: '分享未完成，片段仍只在本机。可以重试或下载。',
    };
    view.status.textContent = hints[outcome];
  };
  download.onclick = () => {
    if (!authorized || !asset || busy) return;
    const anchor = document.createElement('a');
    anchor.href = asset.url;
    anchor.download = asset.file.name;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    options.onExport?.('download-requested');
    view.status.textContent = '已请求下载，请检查浏览器的下载列表；本页面无法确认文件已保存。';
  };
  remove.onclick = () => {
    if (busy) return;
    video.pause();
    video.removeAttribute('src');
    video.load();
    asset?.dispose();
    asset = undefined;
    options.onDelete();
    view.element.querySelector('[data-preview]')?.remove();
    view.status.textContent = '已删除页面内的本机片段，已导出的副本不受影响。';
  };
  return view.close;
}

export function recordingFailureHint(reason: RecordingFailure): string {
  const hints: Record<RecordingFailure, string> = {
    'consent-required': '需要家长单独同意本次录屏。',
    unsupported: '本机录屏能力不可用，请使用系统录屏。',
    busy: '已有一次本机录屏正在进行。',
    'permission-denied': '未获得麦克风权限，没有保留本次片段。',
    'device-unavailable': '无法取得录屏所需的媒体轨道。',
    timeout: '录屏未及时完成，已停止并释放媒体轨道。',
    'too-large': '片段超过本机大小上限，已丢弃。',
    empty: '没有生成可用视频，请尝试系统录屏。',
    'recorder-error': '本机录屏未完成，请尝试系统录屏。',
  };
  return hints[reason];
}
