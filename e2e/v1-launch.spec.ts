import { expect, test } from '@playwright/test';

const HANZI_RE = /[\u4e00-\u9fff]/;

async function solveParentalGate(page: import('@playwright/test').Page): Promise<void> {
  const prompt = await page.getByTestId('parental-gate-prompt').innerText();
  const match = prompt.match(/(\d+)\s*\+\s*(\d+)/);
  if (!match) throw new Error(`Unexpected parental gate prompt: ${prompt}`);
  const sum = Number(match[1]) + Number(match[2]);
  await page.getByTestId('parental-gate-input').fill(String(sum));
  await page.getByTestId('consent-voice-btn').click();
}

test.describe('Stage 5 V1 Launch Package', () => {
  test('enforces parental consent gate and no-mic typing_only fallback', async ({ page }) => {
    await page.goto('/');

    // 首次访问弹出家长同意弹窗（且 #game-stage 内部仍零中文）
    await expect(page.getByTestId('consent-modal')).toBeVisible();
    await expect(page.getByTestId('consent-modal')).toContainText('本机变声魔法说明');
    expect(await page.locator('#game-stage').innerText()).not.toMatch(HANZI_RE);

    // 算术验证错误时拒绝开启语音并提示错误
    await page.getByTestId('parental-gate-input').fill('999');
    await page.getByTestId('consent-voice-btn').click();
    await expect(page.getByTestId('consent-error')).toContainText('正确');
    await expect(page.getByTestId('consent-modal')).toBeVisible();

    // 选择“仅打字模式试玩（不开麦）”进入
    await page.getByTestId('consent-typing-btn').click();
    await expect(page.getByTestId('consent-modal')).toBeHidden();

    await page.getByTestId('quest-card-lost_and_found_01').click();
    await expect(page.getByTestId('mic-talk-btn')).toBeDisabled();
    await expect(page.getByTestId('mic-talk-btn')).toContainText('Typing Mode');
    await expect(page.getByTestId('voice-magic-echo-btn')).toBeDisabled();
    await expect(page.getByTestId('voice-magic-echo-btn')).toContainText('Mic Off');

    // 刷新页面后记住已选隐私模式，不再重复弹窗
    await page.reload();
    await expect(page.getByTestId('consent-modal')).toBeHidden();
  });

  test('unlocks voice via Parental Gate, plays new rainy quest, and opens share modal with iPad fallback', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('consent-modal')).toBeVisible();
    await solveParentalGate(page);
    await expect(page.getByTestId('consent-modal')).toBeHidden();

    // 验证 9 个委托齐全并游玩新增下雨邮递员委托（lend_a_hand_02）
    await expect(page.locator('[data-testid^="quest-card-"]')).toHaveCount(9);
    await page.getByTestId('quest-card-lend_a_hand_02').click();
    await expect(page.getByTestId('mic-talk-btn')).toBeEnabled();
    expect(await page.locator('#game-stage').innerText()).not.toMatch(HANZI_RE);

    // 搞笑误会：递冰激凌
    await page.getByTestId('woz-input').fill('Here is ice cream.');
    await page.getByTestId('woz-send').click();
    await expect(page.getByTestId('resident-bubble')).toContainText('melted');

    // 递雨伞通关
    await page.getByTestId('woz-input').fill('Here is an umbrella.');
    await page.getByTestId('woz-send').click();
    await expect(page.getByTestId('completion-banner')).toBeVisible();

    // 打开录屏分享弹窗并校验 iPad 系统录屏降级引导
    await page.getByTestId('open-share-btn').click();
    await expect(page.getByTestId('share-modal')).toBeVisible();
    await expect(page.getByTestId('ipad-recording-fallback')).toContainText('控制中心');
    await page.getByTestId('close-share-modal').click();
    await expect(page.getByTestId('share-modal')).toBeHidden();
  });

  test('shows WeChat Safari guidance and keeps aggregate telemetry free of spoken text', async ({ page }) => {
    await page.goto('/');
    await solveParentalGate(page);

    // 微信转 Safari 引导预览
    await page.getByTestId('preview-wechat-guide').click();
    await expect(page.getByTestId('wechat-safari-guide')).toBeVisible();
    await page.getByTestId('close-wechat-guide').click();
    await expect(page.getByTestId('wechat-safari-guide')).toBeHidden();

    // 玩一句英文并验证匿名聚合统计不包含任何原始英文句子
    await page.getByTestId('quest-card-who_am_i_02').click();
    await page.getByTestId('woz-input').fill('Can it fly?');
    await page.getByTestId('woz-send').click();
    await page.getByTestId('woz-input').fill('It is an owl!');
    await page.getByTestId('woz-send').click();
    await expect(page.getByTestId('completion-banner')).toBeVisible();

    await page.getByTestId('woz-parent-summary').click();
    const telemetryText = await page.getByTestId('telemetry-preview').innerText();
    expect(telemetryText).toContain('"quest_complete": 1');
    expect(telemetryText).not.toContain('owl');
    expect(telemetryText).not.toContain('fly');
  });

  test('supports rhythmic chant, baby buddy mimicry, voice magic presets, and celebration chant with zero Chinese', async ({ page }) => {
    await page.goto('/');
    await solveParentalGate(page);

    await page.getByTestId('quest-card-magic_shop_01').click();
    await expect(page.getByTestId('voice-magic-echo-btn')).toBeEnabled();

    // 切换变声魔法预设
    await page.getByTestId('voice-magic-preset-dragon').click();
    await expect(page.getByTestId('voice-magic-preset-dragon')).toHaveClass(/is-selected/);

    // 关闭朗读以便快速触发唱段停拍，再启动韵律唱段
    await page.getByTestId('woz-tts-toggle').click();
    await page.getByTestId('play-chant-btn').click();
    await expect(page.getByTestId('chant-panel')).toBeVisible();
    await expect(page.getByTestId('chant-buddy-badge')).toContainText('Baby Buddy');
    expect(await page.locator('#game-stage').innerText()).not.toMatch(HANZI_RE);

    // 说出目标订单，验证小宝宝伙伴学舌气泡与通关庆祝唱段
    await page.getByTestId('woz-input').fill('three apples please');
    await page.getByTestId('woz-send').click();
    await expect(page.getByTestId('partner-bubble')).toContainText('Baby Sprout');
    await expect(page.getByTestId('partner-bubble')).toContainText('three apples');
    await expect(page.getByTestId('completion-banner')).toBeVisible();

    await page.getByTestId('celebration-chant-btn').click();
    await expect(page.getByTestId('chant-panel')).toBeVisible();
    await expect(page.getByTestId('chant-panel')).toContainText('three apples');
    expect(await page.locator('#game-stage').innerText()).not.toMatch(HANZI_RE);
  });
});
