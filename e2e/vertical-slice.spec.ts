import { expect, test } from '@playwright/test';

const HANZI_RE = /[\u4e00-\u9fff]/;

test.describe('Stage 4 Vertical Slice (Phaser 3 + Art + Progress)', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      if (!localStorage.getItem('sproutalk_consent_v1')) {
        localStorage.setItem(
          'sproutalk_consent_v1',
          JSON.stringify({ version: 1, mode: 'voice', consentedAt: '2026-11-26T00:00:00.000Z' }),
        );
      }
    });
  });

  test('mounts Phaser canvas, preserves zero-Chinese stage, and persists local progress', async ({ page }) => {
    await page.goto('/');

    // 1. Phaser CANVAS 正常挂载并渲染尺寸非零
    const canvas = page.locator('[data-testid="phaser-stage"] canvas');
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(200);
    expect(box?.height ?? 0).toBeGreaterThan(100);

    // 2. 小镇入口初始复苏进度 0 / 9，且舞台零中文
    await expect(page.getByTestId('revival-badge')).toContainText('0 / 9 Revived');
    expect(await page.locator('#game-stage').innerText()).not.toMatch(HANZI_RE);

    // 3. 验证底部音效开关与语音按钮
    await expect(page.getByTestId('woz-sfx-toggle')).toContainText('音效: 开');
    await page.getByTestId('woz-sfx-toggle').click();
    await expect(page.getByTestId('woz-sfx-toggle')).toContainText('音效: 关');

    // 4. 进入旗舰委托 1：失物招领并通关
    await page.getByTestId('quest-card-lost_and_found_01').click();
    await expect(page.getByTestId('mic-talk-btn')).toBeVisible();
    await expect(canvas).toBeVisible();
    expect(await page.locator('#game-stage').innerText()).not.toMatch(HANZI_RE);

    await page.getByTestId('woz-input').fill('a small red cat with a hat');
    await page.getByTestId('woz-send').click();
    await expect(page.getByTestId('completion-banner')).toBeVisible();

    // 5. 返回小镇后刷新页面，确认本地进度持久化生效
    await page.getByTestId('finish-back-btn').click();
    await expect(page.getByTestId('revival-badge')).toContainText('1 / 9 Revived');
    await page.reload();
    await expect(page.getByTestId('revival-badge')).toContainText('1 / 9 Revived');
    await expect(page.getByTestId('hub-total-sprouts')).not.toContainText('0 Sprouts');

    // 6. 在家长摘要弹窗重置本地进度
    await page.getByTestId('woz-parent-summary').click();
    await expect(page.getByTestId('parent-summary-modal')).toContainText('全区累计已复苏');
    await page.getByTestId('reset-progress-btn').click();
    await page.getByTestId('close-parent-summary').click();
    await expect(page.getByTestId('revival-badge')).toContainText('0 / 9 Revived');
    await expect(page.getByTestId('hub-total-sprouts')).toContainText('0 Sprouts');
  });

  test('renders Magic Shop and Lend a Hand flagship stages with zero Chinese', async ({ page }) => {
    await page.goto('/');

    // 魔法小卖部
    await page.getByTestId('quest-card-magic_shop_01').click();
    await expect(page.locator('[data-testid="phaser-stage"] canvas')).toBeVisible();
    await expect(page.getByTestId('mic-talk-btn')).toBeVisible();
    expect(await page.locator('#game-stage').innerText()).not.toMatch(HANZI_RE);
    await page.getByTestId('back-to-hub').click();

    // 帮帮忙
    await page.getByTestId('quest-card-lend_a_hand_01').click();
    await expect(page.locator('[data-testid="phaser-stage"] canvas')).toBeVisible();
    await expect(page.getByTestId('mic-talk-btn')).toBeVisible();
    expect(await page.locator('#game-stage').innerText()).not.toMatch(HANZI_RE);
  });
});
