import { stopSpeaking } from '../audio/tts';
import { consent, isWechat, validParentAnswer } from '../privacy/consent';
import { setInputMode, unlockAll, voiceSupported } from './services';
import { metrics } from './metrics';
import { appendMetricsConsent } from './metrics-ui';
import { gameAudio } from './audio';
import './entry.css';

const entry = document.createElement('main');
entry.id = 'entry';
document.body.append(entry);
let started = false;

function heading(title: string, body: string): void {
  document.body.classList.add('entry-open');
  entry.hidden = false;
  const publicTest = import.meta.env.MODE === 'ipad-test';
  entry.innerHTML = `<section class="family-panel"><p class="eyebrow">唱儿歌打僵尸 · ${publicTest ? 'iPad 真机测试版' : '内部试玩'}</p><h1>${title}</h1>${publicTest ? '<p class="notice">这是公网可访问的测试链接，不是私密环境或正式发行版。请家长陪同测试，勿公开推广。网页由 GitHub Pages 托管，托管方可处理 IP 等访问日志；这与游戏未接入远程统计不同。</p>' : ''}${body}</section>`;
}

async function start(mode: 'voice' | 'keys'): Promise<void> {
  if (started) return;
  started = true;
  setInputMode(mode);
  entry.hidden = true;
  document.body.classList.remove('entry-open');
  try {
    const { game } = await import('./main');
    metrics.begin({ input: mode, unlockAll });
    const settings = document.createElement('button');
    settings.id = 'parent-settings';
    settings.textContent = '家长设置';
    settings.onclick = () => {
      consent.revoke();
      metrics.revoke();
      game.scene.getScenes(true).forEach((scene) => game.scene.stop(scene.scene.key));
      stopSpeaking();
      gameAudio.close();
      game.destroy(true);
      settings.remove();
      // 新页面重新创建游戏与输入实例，避免撤回后复用仍在运行的旧场景。
      const url = new URL(location.href);
      url.searchParams.set('parents', '1');
      location.replace(url);
    };
    document.body.append(settings);
  } catch {
    started = false;
    metrics.revoke();
    heading('游戏暂时没有加载成功', '<p>请检查网络后刷新页面。不会自动开启麦克风。</p><button id="reload">重新加载</button>');
    entry.querySelector<HTMLButtonElement>('#reload')!.onclick = () => location.reload();
  }
}

function familyEntry(): void {
  const canUseVoice = voiceSupported && window.isSecureContext;
  const a = 12 + Math.floor(Math.random() * 18);
  const b = 13 + Math.floor(Math.random() * 17);
  heading('家长须知与隐私同意', `
    <p class="intro">请家长陪同玩家试玩。开口跟读能积攒能量，生成防御塔，保护水晶。</p>
    <ul>
      <li><strong>麦克风与语音：</strong>语音跟读需要麦克风，语音判定不保存声音；Safari 识别由 Apple 系统提供，音频可能发送到 Apple 处理，不保证离线或仅在境内处理。实验录屏若单独同意收进声音，会在本机片段中包含麦克风声音。本项目不上传声音或视频。请家长同时查看设备上的听写与隐私设置。</li>
      <li><strong>本机数据：</strong>当前只持久保存关卡星级和此语音同意记录。没有接入远程统计或排行榜；可选的本机统计调试需家长另外同意，只留在当前页面内存。不收集姓名、电话、位置和广告标识。</li>
      <li><strong>录屏：</strong>默认提供 iPad 系统录屏引导；本机录屏实验入口需要额外开启，并由家长单独同意每次录制。可收进画面和游戏音效，TTS 朗读不能直接录入；麦克风声音仍需另外勾选。只保留当前关卡及其结算的一段 10 秒以内片段，不上传、不自动保存到文件；返回选关、离开结算或重玩后清除。请家长主动决定是否导出，已导出的副本不受页面清除影响。不开麦试玩不会通过本机录屏开启麦克风。</li>
      <li><strong>撤回：</strong>游戏里的「家长设置」会停止跟读、撤回语音及本机统计同意并回到此页；可清除本机进度。拒绝语音同意仍可不开麦试玩。</li>
    </ul>
    <p class="notice">这是公网测试版：伙伴提供旋律领唱示范，真机语音与内容版权尚待验收；不是发音评分。正式公开发布前还需补齐运营主体、隐私联系方式和发布条件。</p>
    <form id="parent-form">
      <label class="ack"><input id="ack" type="checkbox" required>我已阅读，并同意上述语音处理说明</label>
      <label data-testid="parent-question" for="answer">请家长计算 ${a} + ${b} = ?</label>
      <input id="answer" type="text" inputmode="numeric" pattern="[0-9]+" autocomplete="off" required>
      <p class="small">算术题仅用于防止误触，不用于身份核验。</p>
      <button type="submit" ${canUseVoice ? '' : 'disabled'}>同意并开始语音跟读</button>
      ${canUseVoice ? '' : '<p class="small">语音跟读需要支持语音识别的 iPad Safari 和 HTTPS；当前可不开麦试玩。</p>'}
    </form>
    <button id="keys" class="secondary">不开麦，键盘 / 触屏试玩</button>
    <button id="clear" class="text-button">清除本机进度与同意记录</button>
    <p role="status" aria-live="polite"></p>
  `);
  entry.querySelector<HTMLFormElement>('#parent-form')!.onsubmit = (event) => {
    event.preventDefault();
    if (!canUseVoice) return;
    const acknowledged = entry.querySelector<HTMLInputElement>('#ack')!.checked;
    const answer = entry.querySelector<HTMLInputElement>('#answer')!.value;
    if (!acknowledged || !validParentAnswer(answer, a, b)) {
      entry.querySelector('[role=status]')!.textContent = '请家长核对算式后再继续。';
      return;
    }
    consent.grant();
    void start('voice');
  };
  entry.querySelector<HTMLButtonElement>('#keys')!.onclick = () => { void start('keys'); };
  entry.querySelector<HTMLButtonElement>('#clear')!.onclick = () => {
    consent.revoke();
    metrics.revoke();
    familyEntry();
    try {
      localStorage.removeItem('justalk-stars');
      entry.querySelector('[role=status]')!.textContent = '已清除本机进度与同意记录。';
    } catch { entry.querySelector('[role=status]')!.textContent = '当前页面已撤回同意；浏览器存储不可用，请在 Safari 设置中清除网站数据。'; }
  };
  appendMetricsConsent(entry.querySelector<HTMLElement>('.family-panel')!);
}

function wechatEntry(): void {
  heading('请用 Safari 打开', `
    <p class="intro">微信内无法保证语音跟读正常工作。</p>
    <ol><li>点右上角菜单，选择在默认浏览器中打开。</li><li>如果没有该选项，复制下面的链接，再粘贴到 Safari 地址栏。</li><li>进入后请家长阅读隐私说明，或选择不开麦试玩。</li></ol>
    <label for="share-url">试玩链接</label><input id="share-url" readonly>
    <button id="copy">复制链接</button><p role="status" aria-live="polite"></p>
  `);
  const url = new URL(location.href);
  url.hash = '';
  url.search = '';
  const field = entry.querySelector<HTMLInputElement>('#share-url')!;
  field.value = url.href;
  entry.querySelector<HTMLButtonElement>('#copy')!.onclick = async () => {
    try {
      await navigator.clipboard.writeText(field.value);
      entry.querySelector('[role=status]')!.textContent = '已复制，请粘贴到 Safari。';
    } catch {
      field.focus(); field.select();
      entry.querySelector('[role=status]')!.textContent = '请长按链接，选择复制。';
    }
  };
}

if (isWechat(navigator.userAgent)) wechatEntry();
else familyEntry();

window.addEventListener('pageshow', (event) => {
  if (event.persisted && !started && !isWechat(navigator.userAgent)) familyEntry();
});
