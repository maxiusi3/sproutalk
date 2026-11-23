import { expect, test, type Page } from '@playwright/test';
import { enableMetrics, metricsSnapshot } from './metrics-helpers';

const pageErrors = new WeakMap<Page, string[]>();

async function active(page: Page, key: string) {
  try {
    await expect.poll(() => page.evaluate(async (name) => (await import('/src/game/main.ts')).game.scene.isActive(name), key)).toBe(true);
  } catch (error) {
    console.log('scene diagnostics', await page.evaluate(async () => {
      const game = (await import('/src/game/main.ts')).game;
      return { booted: game.isBooted, running: game.isRunning, visible: document.visibilityState, renderer: game.renderer?.type, scenes: game.scene.scenes.map((scene) => ({ key: scene.scene.key, status: scene.sys.settings.status })) };
    }));
    throw error;
  }
}

async function startLevel(page: Page, query = '?input=keys&record=local') {
  await page.goto(`/${query}`);
  if (new URLSearchParams(query).get('metrics') === 'local') await enableMetrics(page);
  await page.getByRole('button', { name: '不开麦，键盘 / 触屏试玩' }).click();
  await active(page, 'title');
  await page.mouse.click(512, 440);
  await active(page, 'levels');
  await page.mouse.click(212, 260);
  await active(page, 'level');
}

async function parentAnswer(page: Page) {
  const question = await page.locator('dialog [data-testid=parent-question]').textContent();
  const [a, b] = question!.match(/\d+/g)!.map(Number);
  await page.locator('dialog').getByLabel(/请家长计算/).fill(String(a + b));
}

test.beforeEach(async ({ page }) => {
  pageErrors.set(page, []);
  page.on('pageerror', (error) => pageErrors.get(page)!.push(error.message));
  await page.addInitScript(() => {
    window.__micRequests = 0;
    window.__captures = [];
    window.speechSynthesis.speak = (utterance) => setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 10);
    navigator.mediaDevices.getUserMedia = async () => { window.__micRequests++; throw Error('no microphone in key input'); };
    const capture = HTMLCanvasElement.prototype.captureStream;
    HTMLCanvasElement.prototype.captureStream = function (fps) {
      const stream = capture.call(this, fps);
      window.__captures.push(stream);
      return stream;
    };
  });
});

test.afterEach(async ({ page }) => { expect(pageErrors.get(page)).toEqual([]); });

test('default entry only offers system recording guidance and never captures', async ({ page }) => {
  await startLevel(page, '?input=keys');
  const debugBottom = await page.evaluate(async () => {
    const game = (await import('/src/game/main.ts')).game;
    const scene = game.scene.getScene('level');
    const button = scene.children.list.find((item) => item.type === 'Container' && item.list.some((child) => child.type === 'Text' && child.text === '1 命中'));
    const canvas = game.canvas.getBoundingClientRect();
    return canvas.top + button.getBounds().bottom * canvas.height / 768;
  });
  const control = await page.getByRole('button', { name: '录屏与分享' }).boundingBox();
  expect(debugBottom).toBeLessThanOrEqual(control!.y);
  await page.getByRole('button', { name: '录屏与分享' }).click();
  await expect(page.getByRole('heading', { name: '家长录屏' })).toBeVisible();
  await expect(page.getByText('打开控制中心，长按屏幕录制按钮。')).toBeVisible();
  await expect(page.getByRole('button', { name: '同意并录制 10 秒' })).toHaveCount(0);
  expect(await page.evaluate(() => window.__captures.length)).toBe(0);
  await page.getByRole('button', { name: '返回游戏' }).click();
  await expect(page.locator('dialog')).toHaveCount(0);
});

test('experimental capture needs separate consent, can be cancelled, and releases tracks on exit', async ({ page }) => {
  await startLevel(page);
  await page.getByRole('button', { name: '录屏与分享' }).click();
  await expect(page.getByLabel('我同意本次在本机生成录屏')).not.toBeChecked();
  await expect(page.getByLabel('同时收进麦克风声音')).toHaveCount(0);
  expect(await page.evaluate(() => window.__captures.length)).toBe(0);
  await page.getByLabel('我同意本次在本机生成录屏').check();
  await parentAnswer(page);
  await page.getByRole('button', { name: '同意并录制 10 秒' }).click();
  await expect(page.getByRole('button', { name: '取消本次录屏' })).toBeVisible();
  await page.getByRole('button', { name: '取消本次录屏' }).click();
  await expect(page.getByRole('button', { name: '录屏与分享' })).toBeVisible();
  expect(await page.evaluate(() => window.__captures.every((stream) => stream.getTracks().every((track) => track.readyState === 'ended')))).toBe(true);
  expect(await page.evaluate(() => window.__micRequests)).toBe(0);

  await page.getByRole('button', { name: '录屏与分享' }).click();
  await page.getByLabel('我同意本次在本机生成录屏').check();
  await parentAnswer(page);
  await page.getByRole('button', { name: '同意并录制 10 秒' }).click();
  await page.mouse.click(95, 42);
  await active(page, 'levels');
  await expect(page.locator('#recording-control')).toHaveCount(0);
  expect(await page.evaluate(() => window.__captures.every((stream) => stream.getTracks().every((track) => track.readyState === 'ended')))).toBe(true);
});

test('real canvas recording reaches result preview and parent-gated export without upload', async ({ page }) => {
  const external: string[] = [];
  const localOrigin = new URL(test.info().project.use.baseURL!).origin;
  page.on('request', (request) => { if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== localOrigin) external.push(request.url()); });
  await page.addInitScript(() => {
    window.__shares = 0;
    window.__shareCancelled = true;
    Object.defineProperty(navigator, 'canShare', { value: () => true });
    Object.defineProperty(navigator, 'share', { value: async () => { window.__shares++; if (window.__shareCancelled) throw new DOMException('', 'AbortError'); } });
  });
  await startLevel(page, '?input=keys&record=local&metrics=local');
  await page.getByRole('button', { name: '录屏与分享' }).click();
  await page.getByLabel('我同意本次在本机生成录屏').check();
  await parentAnswer(page);
  await page.getByRole('button', { name: '同意并录制 10 秒' }).click();
  await expect.poll(() => page.evaluate(async () => (await import('/src/game/services.ts')).speechInput().listening)).toBe(true);
  await page.keyboard.press('1'); // 在真实录制期间生成防御塔音效。
  await expect(page.getByRole('button', { name: '已录屏 · 查看说明' })).toBeVisible({ timeout: 20_000 });
  // 通过真实假输入结束关卡，验证片段交接，而不是直接切换结算场景。
  for (const key of ['3', '3', '3', '1', '3', '3']) {
    await expect.poll(() => page.evaluate(async () => (await import('/src/game/services.ts')).speechInput().listening)).toBe(true);
    await page.keyboard.press(key);
  }
  await active(page, 'result');
  await page.getByRole('button', { name: '录屏与分享' }).click();
  const video = page.getByLabel('本机录屏预览');
  await expect(video).toBeVisible();
  await expect(page.getByText('本片段包含游戏音效音轨，没有麦克风声音；关闭音效期间静音。', { exact: false })).toBeVisible();
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.videoWidth)).toBe(1024);
  const litPixels = await video.evaluate(async (element: HTMLVideoElement) => {
    await new Promise<void>((resolve) => { element.addEventListener('seeked', () => resolve(), { once: true }); element.currentTime = 1; });
    const canvas = document.createElement('canvas');
    canvas.width = 32; canvas.height = 24;
    const context = canvas.getContext('2d')!;
    context.drawImage(element, 0, 0, 32, 24);
    const pixels = context.getImageData(0, 0, 32, 24).data;
    let lit = 0;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 80) lit++;
    return lit;
  });
  expect(litPixels).toBeGreaterThan(100);
  const audioTracks = await video.evaluate(async (element: HTMLVideoElement) => {
    await element.play();
    const stream = element.captureStream();
    const count = stream.getAudioTracks().length;
    element.pause();
    stream.getTracks().forEach((track) => track.stop());
    return count;
  });
  expect(audioTracks).toBe(1);
  const decoded = await page.evaluate(async () => {
    const scene = (await import('/src/game/main.ts')).game.scene.getScene('result');
    const context = new OfflineAudioContext(2, 1, 48000);
    const audio = await context.decodeAudioData(await scene.result.clip.blob.arrayBuffer());
    let peak = 0;
    for (let channel = 0; channel < audio.numberOfChannels; channel++) {
      for (const sample of audio.getChannelData(channel)) peak = Math.max(peak, Math.abs(sample));
    }
    return { peak, duration: audio.duration };
  });
  expect(decoded.peak).toBeGreaterThan(0.001);
  expect(decoded.duration).toBeGreaterThan(9);
  expect(decoded.duration).toBeLessThan(11);
  await expect(page.getByRole('button', { name: '分享视频' })).toBeDisabled();
  await parentAnswer(page);
  await page.getByRole('button', { name: '我是家长，允许导出' }).click();
  await page.getByRole('button', { name: '分享视频' }).click();
  await expect(page.locator('dialog [role=status]')).toHaveText('已取消分享，片段仍只在本机。');
  expect(await page.evaluate(() => window.__shares)).toBe(1);
  expect((await metricsSnapshot(page)).counts.video_share_handoff).toBe(0);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '下载视频' }).click();
  const downloaded = await download;
  expect(downloaded.suggestedFilename()).toMatch(/^sing-zombies-level-1\.(mp4|webm)$/);
  await downloaded.saveAs(`test-results/game-audio-clip.${downloaded.suggestedFilename().split('.').pop()}`);
  await expect(page.locator('dialog [role=status]')).toContainText('已请求下载');
  expect((await metricsSnapshot(page)).counts.video_download_requested).toBe(1);
  await page.evaluate(() => { window.__shareCancelled = false; });
  await page.getByRole('button', { name: '分享视频' }).click();
  await expect(page.locator('dialog [role=status]')).toContainText('已交给系统分享');
  expect((await metricsSnapshot(page)).counts.video_share_handoff).toBe(1);
  await page.locator('dialog').evaluate((element) => { element.scrollTop = 0; });
  await page.screenshot({ path: 'test-results/recording-preview.png' });
  await page.getByRole('button', { name: '删除本机片段' }).click();
  await expect(page.getByLabel('本机录屏预览')).toHaveCount(0);
  await page.getByRole('button', { name: '返回游戏' }).click();
  await page.getByRole('button', { name: '录屏与分享' }).click();
  await expect(page.getByText('没有保留当前关卡的本机片段。')).toBeVisible();
  expect(external).toEqual([]);
});

test('unsupported recording has a usable narrow-screen fallback', async ({ page }) => {
  await page.addInitScript(() => { window.MediaRecorder = undefined; });
  await startLevel(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '录屏与分享' }).click();
  await expect(page.getByText('本机录屏能力不可用，请使用系统录屏。')).toBeVisible();
  const bounds = await page.locator('dialog').boundingBox();
  expect(bounds!.width).toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: '返回游戏' }).click();
  await expect(page.locator('dialog')).toHaveCount(0);
});

test('waiting for separate mic permission pauses the field and refusal resumes play safely', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { value: 'iPad Version/17 Mobile Safari/605' });
    window.webkitSpeechRecognition = class {
      onend?: () => void;
      start() {}
      stop() { this.onend?.(); }
      abort() { this.onend?.(); }
    };
    window.SpeechRecognition = window.webkitSpeechRecognition;
    navigator.mediaDevices.getUserMedia = () => new Promise((_resolve, reject) => { window.__denyMic = () => reject(new DOMException('', 'NotAllowedError')); });
  });
  await page.goto('/?record=local');
  await page.getByLabel('我已阅读，并同意上述语音处理说明').check();
  const question = await page.getByTestId('parent-question').textContent();
  const [a, b] = question!.match(/\d+/g)!.map(Number);
  await page.getByLabel(/请家长计算/).fill(String(a + b));
  await page.getByRole('button', { name: '同意并开始语音跟读' }).click();
  await active(page, 'title');
  await page.mouse.click(512, 440);
  await active(page, 'levels');
  await page.mouse.click(212, 260);
  await active(page, 'level');
  await page.getByRole('button', { name: '录屏与分享' }).click();
  await expect(page.getByRole('heading', { name: '家长录屏' })).toBeVisible();
  await page.getByLabel('我同意本次在本机生成录屏').check();
  await page.getByLabel('同时收进麦克风声音').check();
  await parentAnswer(page);
  await page.getByRole('button', { name: '同意并录制 10 秒' }).click();
  const state = () => page.evaluate(async () => {
    const scene = (await import('/src/game/main.ts')).game.scene.getScene('level');
    return { time: scene.sim.time, paused: scene.paused, lives: scene.sim.lives };
  });
  const before = await state();
  expect(before.paused).toBe(true);
  await page.waitForTimeout(200);
  expect(await state()).toEqual(before);
  await page.evaluate(() => window.__denyMic());
  await expect(page.getByRole('button', { name: '录屏未完成 · 查看说明' })).toBeVisible();
  expect((await state()).paused).toBe(false);
  expect((await state()).lives).toBe(before.lives);
  expect(await page.evaluate(() => window.__captures.every((stream) => stream.getTracks().every((track) => track.readyState === 'ended')))).toBe(true);
  await page.getByRole('button', { name: '录屏未完成 · 查看说明' }).click();
  await expect(page.getByText('未获得麦克风权限，没有保留本次片段。')).toBeVisible();
});

test('recording help remains available while paused without resuming gameplay', async ({ page }) => {
  await startLevel(page);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  });
  await page.getByRole('button', { name: '录屏与分享' }).click();
  await expect(page.getByRole('heading', { name: '家长录屏' })).toBeVisible();
  await expect(page.getByRole('button', { name: '同意并录制 10 秒' })).toHaveCount(0);
  await page.getByRole('button', { name: '返回游戏' }).click();
  expect(await page.evaluate(async () => (await import('/src/game/main.ts')).game.scene.getScene('level').paused)).toBe(true);
  await page.mouse.click(512, 390);
  await expect.poll(() => page.evaluate(async () => (await import('/src/game/main.ts')).game.scene.getScene('level').paused)).toBe(false);
});
