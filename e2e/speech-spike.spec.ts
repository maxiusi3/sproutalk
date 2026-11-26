import { expect, test } from '@playwright/test';

test.describe('iPad Speech & Recording Spike Page', () => {
  test('renders diagnostic cards, previews WeChat Safari guidance, and evaluates 4 game types', async ({ page }) => {
    await page.goto('/speech-spike.html');

    await expect(page.getByTestId('env-card')).toBeVisible();
    await expect(page.getByTestId('speech-bench')).toBeVisible();
    await expect(page.getByTestId('audio-card')).toBeVisible();
    await expect(page.getByTestId('recorder-card')).toBeVisible();
    await expect(page.getByTestId('report-card')).toBeVisible();
    await expect(page.getByTestId('spike-canvas')).toBeVisible();

    // 微信转 Safari 引导预览
    await expect(page.getByTestId('wechat-guide')).toBeHidden();
    await page.getByTestId('preview-wechat-btn').click();
    await expect(page.getByTestId('wechat-guide')).toBeVisible();
    await page.getByRole('button', { name: /我知道了/ }).click();
    await expect(page.getByTestId('wechat-guide')).toBeHidden();

    // 对四种玩法代表语料执行模拟识别并验证端到端理解率与报告生成
    for (const id of ['laf_1', 'shop_1', 'wai_1', 'lah_1']) {
      await page.getByTestId(`sim-run-${id}`).click();
    }

    await expect(page.getByTestId('spike-stats')).toContainText('4 / 16');
    await expect(page.getByTestId('spike-stats')).toContainText('100%');

    const reportText = await page.getByTestId('report-preview').innerText();
    expect(reportText).toContain('# iPad Safari 语音识别与录屏实测报告');
    expect(reportText).toContain('端到端理解通过率：100%（4/4');
    expect(reportText).toContain('| laf_1 |');
    expect(reportText).toContain('| shop_1 |');
    expect(reportText).toContain('| wai_1 |');
    expect(reportText).toContain('| lah_1 |');
  });
});
