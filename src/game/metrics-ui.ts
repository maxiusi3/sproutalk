import type { MetricsReport } from '../metrics/local-metrics';
import { validParentAnswer } from '../privacy/consent';
import { metrics, metricsExperiment } from './metrics';

function parentQuestion(id: string) {
  const a = 12 + Math.floor(Math.random() * 18);
  const b = 13 + Math.floor(Math.random() * 17);
  return {
    a, b,
    html: `<label data-testid="metrics-question" for="${id}">请家长计算 ${a} + ${b} = ?</label>
      <input id="${id}" type="text" inputmode="numeric" pattern="[0-9]+" autocomplete="off" required>
      <p class="small">算术题只防止误触，不用于身份核验。</p>`,
  };
}

export function appendMetricsConsent(parent: HTMLElement): void {
  if (!metricsExperiment) return;
  const question = parentQuestion('metrics-consent-answer');
  const panel = document.createElement('section');
  panel.id = 'metrics-consent-panel';
  panel.className = 'metrics-consent';
  panel.innerHTML = `<h2>可选：本次试玩统计</h2>
    <p>仅用于本机调试，不发送给项目服务器。只在本次页面内存中统计：同意后开始游戏、开始及完成第一个关卡、完成全部关卡、请求下载视频、交给系统分享。</p>
    <p>不记录识别文字、声音、姓名、网址、设备标识或事件时间。假输入及全部解锁会标为测试数据；计数不是独立玩家数，也不能证明视频已保存或发布。</p>
    <p>结算后家长可查看、导出或撤回。刷新、离开页面或进入家长设置会清空。统计同意与语音同意独立，拒绝不影响试玩。</p>
    <form>
      <label class="ack"><input type="checkbox" required>我同意本次仅在页面内存中统计</label>
      ${question.html}<button type="submit">同意本次本机统计</button>
    </form>
    <button data-revoke class="text-button" hidden>撤回统计同意并清空</button>
    <p role="status" aria-live="polite"></p>`;
  parent.append(panel);
  const form = panel.querySelector('form')!;
  const checkbox = panel.querySelector<HTMLInputElement>('input[type=checkbox]')!;
  const answer = panel.querySelector<HTMLInputElement>('#metrics-consent-answer')!;
  const status = panel.querySelector<HTMLElement>('[role=status]')!;
  const revoke = panel.querySelector<HTMLButtonElement>('[data-revoke]')!;
  form.onsubmit = (event) => {
    event.preventDefault();
    if (!checkbox.checked || !validParentAnswer(answer.value, question.a, question.b)) {
      status.textContent = '请家长确认统计说明并核对算式。';
      return;
    }
    metrics.grant();
    form.hidden = true;
    revoke.hidden = false;
    status.textContent = '已同意本次本机统计；开始游戏后才计数。';
  };
  revoke.onclick = () => {
    metrics.revoke();
    form.reset();
    form.hidden = false;
    revoke.hidden = true;
    status.textContent = '已撤回统计同意并清空。';
  };
}

const LABELS: Record<keyof MetricsReport['counts'], string> = {
  consented_game_opened: '同意后开始本次游戏',
  first_level_started: '开始第一个关卡',
  first_level_completed: '完成第一个关卡',
  all_levels_completed: '本次页面完成全部关卡',
  video_download_requested: '请求下载视频',
  video_share_handoff: '视频交给系统分享',
};

export function resultMetricsControl(signal: AbortSignal): HTMLButtonElement | undefined {
  if (!metrics.allowed || signal.aborted) return;
  const control = document.createElement('button');
  control.id = 'metrics-control';
  control.textContent = '本机统计';
  const remove = () => {
    control.remove();
    signal.removeEventListener('abort', remove);
    window.removeEventListener('pagehide', remove);
  };
  signal.addEventListener('abort', remove, { once: true });
  window.addEventListener('pagehide', remove, { once: true });
  control.onclick = () => openMetricsReport(signal, remove);
  document.body.append(control);
  return control;
}

function openMetricsReport(signal: AbortSignal, onRevoke: () => void): void {
  if (signal.aborted) return;
  const previousFocus = document.activeElement;
  const question = parentQuestion('metrics-view-answer');
  const element = document.createElement('dialog');
  element.className = 'recording-dialog family-panel';
  element.setAttribute('aria-labelledby', 'metrics-title');
  element.innerHTML = `<h2 id="metrics-title" tabindex="-1">本次试玩统计</h2>
    <p>只在本机页面内存中，不发送请求。请家长验证后查看；导出只生成本机 JSON 文件。</p>
    <form>${question.html}<button type="submit">查看本机统计</button></form>
    <div data-report></div>
    <button data-export disabled>导出本机统计</button>
    <button data-revoke class="text-button">撤回统计同意并清空</button>
    <p role="status" aria-live="polite"></p><button data-close class="secondary">返回结算</button>`;
  const status = element.querySelector<HTMLElement>('[role=status]')!;
  const form = element.querySelector('form')!;
  const reportElement = element.querySelector<HTMLElement>('[data-report]')!;
  const exportButton = element.querySelector<HTMLButtonElement>('[data-export]')!;
  let exportUrl: string | undefined;
  let closed = false;
  const release = () => { if (exportUrl) URL.revokeObjectURL(exportUrl); exportUrl = undefined; };
  const close = () => {
    if (closed) return;
    closed = true;
    signal.removeEventListener('abort', close);
    window.removeEventListener('pagehide', close);
    release();
    element.close();
    element.remove();
    if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
  };
  signal.addEventListener('abort', close, { once: true });
  window.addEventListener('pagehide', close, { once: true });
  element.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  element.querySelector<HTMLButtonElement>('[data-close]')!.onclick = close;
  form.onsubmit = (event) => {
    event.preventDefault();
    const answer = element.querySelector<HTMLInputElement>('#metrics-view-answer')!.value;
    if (!validParentAnswer(answer, question.a, question.b)) {
      status.textContent = '请家长核对算式后再继续。';
      return;
    }
    const report = metrics.snapshot();
    if (!report) { status.textContent = '本机统计未开启或已清空。'; return; }
    form.hidden = true;
    const notice = document.createElement('p');
    notice.className = 'notice';
    notice.textContent = report.testData ? '测试数据：使用假输入或全部解锁，不用于正式指标。' : '本机诊断：语音跟读数据也不是独立玩家数或正式指标。';
    const list = document.createElement('dl');
    list.className = 'metrics-counts';
    for (const [key, label] of Object.entries(LABELS)) {
      const term = document.createElement('dt');
      term.textContent = label;
      const value = document.createElement('dd');
      value.textContent = String(report.counts[key as keyof typeof LABELS]);
      list.append(term, value);
    }
    reportElement.replaceChildren(notice, list);
    const hint = document.createElement('p');
    hint.className = 'small';
    hint.textContent = `关卡计数在本次页面去重；不读取历史星级。导出类计数各最多 100。${report.truncated ? '计数已截断。' : ''}下载请求不代表已保存，系统分享交接不代表已发布。`;
    reportElement.append(hint);
    try {
      release();
      exportUrl = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
      exportButton.disabled = false;
      status.textContent = '已验证家长，可查看或导出本机计数。';
    } catch { status.textContent = '可查看本机计数，但当前浏览器不能生成导出文件。'; }
  };
  exportButton.onclick = () => {
    if (!exportUrl || !metrics.allowed) return;
    const anchor = document.createElement('a');
    anchor.href = exportUrl;
    anchor.download = 'sing-zombies-local-metrics.json';
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    status.textContent = '已请求下载本机统计，请检查浏览器下载列表。没有上传数据。';
  };
  element.querySelector<HTMLButtonElement>('[data-revoke]')!.onclick = () => {
    metrics.revoke();
    release();
    form.remove();
    reportElement.replaceChildren();
    exportButton.disabled = true;
    status.textContent = '已撤回统计同意并清空页面内计数，已经导出的文件不受影响。';
    onRevoke();
  };
  document.body.append(element);
  element.showModal();
  element.querySelector<HTMLElement>('h2')!.focus({ preventScroll: true });
  element.scrollTop = 0;
}
