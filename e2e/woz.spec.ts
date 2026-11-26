import { expect, test, type Page } from '@playwright/test';

const HANZI_RE = /[\u4e00-\u9fff]/;

async function assertNoChineseInStage(page: Page): Promise<void> {
  const stageText = await page.locator('#game-stage').innerText();
  expect(stageText).not.toMatch(HANZI_RE);
}

async function submitUtterance(page: Page, text: string): Promise<void> {
  const input = page.getByTestId('woz-input');
  await expect(input).toBeEnabled();
  await input.fill(text);
  await page.getByTestId('woz-send').click();
}

test.describe('Sproutalk WoZ Prototype', () => {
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

  test('renders hub with all 9 quests and zero Chinese in game stage', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('hub-view')).toBeVisible();
    await expect(page.locator('[data-testid^="quest-card-"]')).toHaveCount(9);
    await expect(page.getByTestId('hub-total-sprouts')).toContainText('0 Sprouts');
    await assertNoChineseInStage(page);
  });

  test('Lost & Found: misunderstanding, clarification, completion, and parent summary', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('quest-card-lost_and_found_01').click();
    await expect(page.getByTestId('quest-view')).toBeVisible();
    await assertNoChineseInStage(page);

    // 1. 误会分支：说错宠物触发搞笑反应但同样长话芽
    await submitUtterance(page, 'the big blue cat');
    await expect(page.getByTestId('resident-bubble')).toContainText('glasses');
    await expect(page.getByTestId('pet-card-pet_big_blue_cat')).toHaveClass(/funny-shake/);
    await expect(page.getByTestId('completion-banner')).toHaveCount(0);
    await expect(page.getByTestId('quest-sprouts')).toContainText('1 Sprout');
    await expect(page.getByTestId('quest-sprouts')).not.toContainText('1 Sprouts');

    // 2. 半懂追问分支
    await submitUtterance(page, 'a cat');
    await expect(page.getByTestId('completion-banner')).toHaveCount(0);

    // 3. 补全关键特征通关
    await submitUtterance(page, 'small red');
    await expect(page.getByTestId('completion-banner')).toBeVisible();
    await expect(page.getByTestId('completion-stars')).toContainText('★');
    await assertNoChineseInStage(page);

    // 4. 家长摘要弹窗展示“用会”指标（位于 #game-stage 之外）
    await page.getByTestId('woz-parent-summary').click();
    await expect(page.getByTestId('parent-summary-modal')).toBeVisible();
    await expect(page.getByTestId('parent-summary-modal')).toContainText('Find the Missing Pet');
    await expect(page.getByTestId('parent-summary-modal')).toContainText('非沉默回合被听懂率');
    await page.getByTestId('close-parent-summary').click();
    await expect(page.getByTestId('parent-summary-modal')).toBeHidden();

    // 5. 返回小镇，总话芽数更新
    await page.getByTestId('finish-back-btn').click();
    await expect(page.getByTestId('hub-view')).toBeVisible();
    await expect(page.getByTestId('hub-total-sprouts')).not.toContainText('0 Sprouts');
  });

  test('Magic Shop: funny splash on too many apples, then potion success', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('quest-card-magic_shop_01').click();
    await assertNoChineseInStage(page);

    await submitUtterance(page, 'five apples please');
    await expect(page.getByTestId('cauldron-effect')).toContainText('Splash! Way too many!');
    await expect(page.getByTestId('completion-banner')).toHaveCount(0);

    await submitUtterance(page, 'three apples please');
    await expect(page.getByTestId('cauldron-effect')).toContainText('Sparkle! Potion ready!');
    await expect(page.getByTestId('completion-banner')).toBeVisible();
    await assertNoChineseInStage(page);
  });

  test('Who Am I: yes/no narrowing and correct guess', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('quest-card-who_am_i_01').click();
    await assertNoChineseInStage(page);

    await submitUtterance(page, 'Is it green?');
    await expect(page.getByTestId('qa-history')).toContainText('Yes');
    await expect(page.getByTestId('creature-card-creature_parrot')).toHaveClass(/is-excluded/);
    await expect(page.getByTestId('creature-card-creature_rabbit')).toHaveClass(/is-excluded/);
    await expect(page.getByTestId('creature-card-creature_panda')).toHaveClass(/is-excluded/);
    await expect(page.getByTestId('creature-card-creature_frog')).not.toHaveClass(/is-excluded/);

    await submitUtterance(page, 'It is a frog!');
    await expect(page.getByTestId('mystery-box')).toContainText('It is a frog!');
    await expect(page.getByTestId('completion-banner')).toBeVisible();
    await assertNoChineseInStage(page);
  });

  test('Lend a Hand: funny ice cream reaction, then warm scarf solves quest', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('quest-card-lend_a_hand_01').click();
    await assertNoChineseInStage(page);

    await submitUtterance(page, 'Here is ice cream.');
    await expect(page.getByTestId('resident-bubble')).toContainText('Achoo');
    await expect(page.getByTestId('completion-banner')).toHaveCount(0);

    await submitUtterance(page, 'Here is a scarf.');
    await expect(page.getByTestId('completion-banner')).toBeVisible();
    await assertNoChineseInStage(page);
  });

  test('3-level hint ladder via silence button and recovery', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('quest-card-lost_and_found_01').click();

    await page.getByTestId('woz-silence').click();
    await expect(page.getByTestId('secret-clue')).toHaveClass(/hint-highlight/);

    await page.getByTestId('woz-silence').click();
    await expect(page.getByTestId('hint-keywords')).toContainText('small');
    await expect(page.getByTestId('hint-keywords')).toContainText('red');
    await expect(page.getByTestId('hint-keywords')).toContainText('cat');

    await page.getByTestId('woz-silence').click();
    await expect(page.getByTestId('hint-model')).toContainText('It is a small red cat with a hat.');
    await assertNoChineseInStage(page);

    await submitUtterance(page, 'It is a small red cat with a hat.');
    await expect(page.getByTestId('completion-banner')).toBeVisible();
  });

  test('Grand Quest: complete all 3 stages across dragon and magic shop', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('quest-card-grand_quest_01').click();
    await assertNoChineseInStage(page);
    await expect(page.getByTestId('basket-list')).toContainText('Basket is empty');

    await submitUtterance(page, 'What is wrong?');
    await expect(page.getByTestId('dragon-stage')).toContainText('hungry');

    await submitUtterance(page, 'Three apples please.');
    await expect(page.getByTestId('resident-avatar')).toHaveAttribute('data-speaker-type', 'magic_shop');
    await expect(page.getByTestId('basket-list')).toContainText('apple');

    await submitUtterance(page, 'Here are three apples.');
    await expect(page.getByTestId('resident-avatar')).toHaveAttribute('data-speaker-type', 'grand_quest');
    await expect(page.getByTestId('completion-banner')).toBeVisible();
    await assertNoChineseInStage(page);
  });
});
