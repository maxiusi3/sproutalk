import { expect, test } from '@playwright/test';

test('consent precedes all microphone access and no-mic play remains available', async ({ page }) => {
  await page.addInitScript(() => {
    window.__micRequests = 0;
    navigator.mediaDevices.getUserMedia = async () => { window.__micRequests++; throw Error('must not open'); };
    window.webkitSpeechRecognition = class { start() { window.__micRequests++; } };
  });
  await page.goto('/?input=keys');
  await expect(page.getByRole('heading', { name: '家长须知与隐私同意' })).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
  expect(await page.evaluate(() => window.__micRequests)).toBe(0);
  await page.getByRole('button', { name: '不开麦，键盘 / 触屏试玩' }).click();
  await expect(page.locator('canvas')).toBeVisible();
  await page.mouse.click(512, 440);
  await page.mouse.click(212, 260);
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.__micRequests)).toBe(0);
  await page.getByRole('button', { name: '家长设置' }).click();
  await expect(page.getByRole('heading', { name: '家长须知与隐私同意' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('justalk-consent'))).toBeNull();
});

test('WeChat shows a selectable URL and never creates the game', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { value: 'iPad MicroMessenger/8.0 Safari/605' }));
  await page.goto('/?input=keys');
  await expect(page.getByRole('heading', { name: '请用 Safari 打开' })).toBeVisible();
  await expect(page.getByLabel('试玩链接')).toHaveValue(new URL('/', test.info().project.use.baseURL!).href);
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '同意并开始语音跟读' })).toHaveCount(0);
});

test('the parent answer and unchecked acknowledgement gate voice consent', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { value: 'iPad Version/17 Mobile Safari/605' });
    window.webkitSpeechRecognition = class {};
  });
  await page.goto('/');
  const checkbox = page.getByLabel('我已阅读，并同意上述语音处理说明');
  await expect(checkbox).not.toBeChecked();
  await checkbox.check();
  await page.getByLabel(/请家长计算/).fill('0');
  await page.getByRole('button', { name: '同意并开始语音跟读' }).click();
  await expect(page.getByRole('status')).toHaveText('请家长核对算式后再继续。');
  await expect(page.locator('canvas')).toHaveCount(0);
  const text = await page.getByTestId('parent-question').textContent();
  const [a, b] = text!.match(/\d+/g)!.map(Number);
  await page.getByLabel(/请家长计算/).fill(String(a + b));
  await page.getByRole('button', { name: '同意并开始语音跟读' }).click();
  await expect(page.locator('canvas')).toBeVisible();
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('justalk-consent')) ?? '{}').voice).toBe(true);
  await page.getByRole('button', { name: '家长设置' }).click();
  await expect(page.getByRole('heading', { name: '家长须知与隐私同意' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('justalk-consent'))).toBeNull();
});

test('family entry fits a narrow screen and allows local-data deletion', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?input=keys');
  await page.evaluate(() => localStorage.setItem('justalk-stars', '{"1":3}'));
  await page.getByRole('button', { name: '清除本机进度与同意记录' }).click();
  expect(await page.evaluate(() => localStorage.getItem('justalk-stars'))).toBeNull();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: 'test-results/family-mobile.png', fullPage: true });
});
