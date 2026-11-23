import { expect, test, type Page } from '@playwright/test';
import { enableMetrics, metricsSnapshot } from './metrics-helpers';

async function active(page: Page, key: string) {
  await expect.poll(() => page.evaluate(async (name) => (await import('/src/game/main.ts')).game.scene.isActive(name), key)).toBe(true);
}

async function loseFirstLevel(page: Page) {
  await page.getByRole('button', { name: '不开麦，键盘 / 触屏试玩' }).click();
  await active(page, 'title');
  await page.mouse.click(512, 440);
  await active(page, 'levels');
  await page.mouse.click(212, 260);
  await active(page, 'level');
  for (const key of ['3', '3', '3', '1', '3', '3']) {
    await expect.poll(() => page.evaluate(async () => (await import('/src/game/services.ts')).speechInput().listening)).toBe(true);
    await page.keyboard.press(key);
  }
  await active(page, 'result');
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.__micRequests = 0;
    navigator.mediaDevices.getUserMedia = async () => { window.__micRequests++; throw Error('must stay off'); };
    window.speechSynthesis.speak = (utterance) => setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 10);
  });
});

test('local metrics require their own unchecked consent and correct parent answer', async ({ page }) => {
  await page.goto('/?input=keys&metrics=local');
  const panel = page.locator('#metrics-consent-panel');
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('checkbox')).not.toBeChecked();
  expect(await metricsSnapshot(page)).toBeUndefined();
  await panel.getByRole('checkbox').check();
  await panel.getByLabel(/请家长计算/).fill('0');
  await panel.getByRole('button', { name: '同意本次本机统计' }).click();
  await expect(panel.getByRole('status')).toContainText('核对算式');
  expect(await metricsSnapshot(page)).toBeUndefined();
  await enableMetrics(page);
  // 同意统计既不开始游戏，也不授予语音权限。
  await expect(page.locator('canvas')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('justalk-consent'))).toBeNull();
  expect(await metricsSnapshot(page)).toBeUndefined();
  await page.getByRole('button', { name: '不开麦，键盘 / 触屏试玩' }).click();
  await active(page, 'title');
  expect((await metricsSnapshot(page)).counts.consented_game_opened).toBe(1);
  expect(await page.evaluate(() => window.__micRequests)).toBe(0);
  await page.getByRole('button', { name: '家长设置' }).click();
  await expect(page.getByRole('heading', { name: '家长须知与隐私同意' })).toBeVisible();
  expect(await metricsSnapshot(page)).toBeUndefined();
  await expect(page.locator('#metrics-consent-panel').getByRole('checkbox')).not.toBeChecked();
});

test('default and declined diagnostics collect nothing and do not block play', async ({ page }) => {
  await page.goto('/?input=keys');
  await expect(page.locator('#metrics-consent-panel')).toHaveCount(0);
  await page.goto('/?input=keys&metrics=local');
  await loseFirstLevel(page);
  expect(await metricsSnapshot(page)).toBeUndefined();
  await expect(page.locator('#metrics-control')).toHaveCount(0);
});

test('clearing local data and reloading both require fresh metrics consent', async ({ page }) => {
  await page.goto('/?input=keys&metrics=local');
  await enableMetrics(page);
  await page.getByRole('button', { name: '清除本机进度与同意记录' }).click();
  await expect(page.locator('#metrics-consent-panel').getByRole('checkbox')).not.toBeChecked();
  expect(await page.evaluate(async () => (await import('/src/game/metrics.ts')).metrics.allowed)).toBe(false);
  await enableMetrics(page);
  await page.reload();
  await expect(page.locator('#metrics-consent-panel').getByRole('checkbox')).not.toBeChecked();
  expect(await page.evaluate(async () => (await import('/src/game/metrics.ts')).metrics.allowed)).toBe(false);
  await enableMetrics(page);
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  });
  await expect(page.locator('#metrics-consent-panel').getByRole('checkbox')).not.toBeChecked();
});

test('pagehide clears consent and closes exported report assets even when the page may be cached', async ({ page }) => {
  await page.addInitScript(() => {
    window.__reportUrls = [];
    const create = URL.createObjectURL;
    const revoke = URL.revokeObjectURL;
    URL.createObjectURL = (blob) => { const url = create(blob); window.__reportUrls.push(url); return url; };
    URL.revokeObjectURL = (url) => { window.__reportUrls = window.__reportUrls.filter((item) => item !== url); revoke(url); };
  });
  await page.goto('/?input=keys&metrics=local');
  await enableMetrics(page);
  await loseFirstLevel(page);
  await page.getByRole('button', { name: '本机统计', exact: true }).click();
  const dialog = page.locator('dialog');
  const question = await dialog.getByTestId('metrics-question').textContent();
  const [a, b] = question!.match(/\d+/g)!.map(Number);
  await dialog.getByLabel(/请家长计算/).fill(String(a + b));
  await dialog.getByRole('button', { name: '查看本机统计' }).click();
  expect(await page.evaluate(() => window.__reportUrls.length)).toBe(1);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
  expect(await metricsSnapshot(page)).toBeUndefined();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('#metrics-control')).toHaveCount(0);
  expect(await page.evaluate(() => window.__reportUrls)).toEqual([]);
});

test('result diagnostics are parent gated, export only local counters, and revoke immediately', async ({ page }) => {
  const external: string[] = [];
  const errors: string[] = [];
  const localOrigin = new URL(test.info().project.use.baseURL!).origin;
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => { if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== localOrigin) external.push(request.url()); });
  await page.goto('/?input=keys&metrics=local&unlock=all');
  await enableMetrics(page);
  await loseFirstLevel(page);
  const report = await metricsSnapshot(page);
  expect(report.testData).toBe(true);
  expect(report.unlockAll).toBe(true);
  expect(report.counts.first_level_started).toBe(1);
  expect(report.counts.first_level_completed).toBe(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '本机统计', exact: true }).click();
  const dialog = page.locator('dialog');
  await expect(dialog.getByRole('heading', { name: '本次试玩统计' })).toBeVisible();
  await expect(dialog.locator('dl')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: '导出本机统计' })).toBeDisabled();
  await dialog.getByLabel(/请家长计算/).fill('0');
  await dialog.getByRole('button', { name: '查看本机统计' }).click();
  await expect(dialog.getByRole('status')).toContainText('核对算式');
  const question = await dialog.getByTestId('metrics-question').textContent();
  const [a, b] = question!.match(/\d+/g)!.map(Number);
  await dialog.getByLabel(/请家长计算/).fill(String(a + b));
  await dialog.getByRole('button', { name: '查看本机统计' }).click();
  await expect(dialog.locator('dl')).toContainText('开始第一个关卡');
  await expect(dialog.getByText(/测试数据/)).toBeVisible();
  expect((await dialog.boundingBox())!.width).toBeLessThanOrEqual(390);
  const downloaded = page.waitForEvent('download');
  await dialog.getByRole('button', { name: '导出本机统计' }).click();
  const download = await downloaded;
  expect(download.suggestedFilename()).toBe('sing-zombies-local-metrics.json');
  const stream = await download.createReadStream();
  let json = '';
  for await (const chunk of stream) json += chunk.toString();
  expect(JSON.parse(json)).toEqual(report);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes('metric')))).toEqual([]);
  await dialog.evaluate((element) => { element.scrollTop = 0; });
  await page.screenshot({ path: 'test-results/metrics-mobile.png' });
  await dialog.getByRole('button', { name: '撤回统计同意并清空' }).click();
  await expect(dialog.getByRole('status')).toContainText('已撤回');
  await expect(dialog.locator('dl')).toHaveCount(0);
  expect(await metricsSnapshot(page)).toBeUndefined();
  await expect(page.locator('#metrics-control')).toHaveCount(0);
  await dialog.getByRole('button', { name: '返回结算' }).click();
  await active(page, 'result');
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});
