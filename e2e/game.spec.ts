import { expect, test, type Page } from '@playwright/test';
import { enableMetrics, metricsSnapshot } from './metrics-helpers';

async function active(page: Page, key: string) {
  await expect.poll(() => page.evaluate(async (name) => {
    const { game } = await import('/src/game/main.ts');
    return game.scene.isActive(name);
  }, key)).toBe(true);
}

async function ready(page: Page) {
  await expect.poll(() => page.evaluate(async () => {
    const { speechInput } = await import('/src/game/services.ts');
    return speechInput().listening;
  })).toBe(true);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.speechSynthesis.speak = (utterance) => {
      setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 10);
    };
  });
});

test('all five levels accept keyboard and touch verdicts, persist stars and restart cleanly', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?input=keys&metrics=local');
  await enableMetrics(page);
  await page.getByRole('button', { name: '不开麦，键盘 / 触屏试玩' }).click();
  await active(page, 'title');
  await page.mouse.click(512, 440);
  await active(page, 'levels');
  for (let levelId = 1; levelId <= 5; levelId++) {
    if (levelId === 1) await page.mouse.click(212, 260);
    await active(page, 'level');
    // 加快动画时钟；仍走真实场景 update、输入接口和结算，不直接写模拟状态。
    await page.evaluate(async () => {
      const { game } = await import('/src/game/main.ts');
      const scene = game.scene.getScene('level');
      const update = Object.getPrototypeOf(scene).update;
      scene.sys.sceneUpdate = (time: number, delta: number) => update.call(scene, time, delta * 6);
    });
    for (let turn = 0; turn < 90; turn++) {
      const ended = await page.evaluate(async () => (await import('/src/game/main.ts')).game.scene.isActive('result'));
      if (ended) break;
      const listening = await page.evaluate(async () => (await import('/src/game/services.ts')).speechInput().listening);
      if (listening) {
        if (turn % 2) await page.keyboard.press('1');
        else await page.mouse.click(145, 716);
      }
      await page.waitForTimeout(550);
    }
    await active(page, 'result');
    expect(await page.evaluate((id) => JSON.parse(localStorage.getItem('justalk-stars') ?? '{}')[id], levelId)).toBe(3);
    const report = await metricsSnapshot(page);
    expect(report.counts.first_level_started).toBe(1);
    expect(report.counts.first_level_completed).toBe(1);
    expect(report.counts.all_levels_completed).toBe(levelId === 5 ? 1 : 0);
    if (levelId < 5) await page.mouse.click(512, 480);
  }
  await page.screenshot({ path: 'test-results/result.png' });
  await page.mouse.click(362, 480);
  await active(page, 'level');
  await ready(page);
  await page.mouse.click(95, 42);
  await active(page, 'levels');
  expect(await page.evaluate(async () => (await import('/src/game/services.ts')).speechInput().listening)).toBe(false);
  expect((await metricsSnapshot(page)).counts.all_levels_completed).toBe(1);
  expect(errors).toEqual([]);
});

test('partial, silence, correction and loss use the same input seam', async ({ page }) => {
  await page.goto('/?input=keys');
  await page.getByRole('button', { name: '不开麦，键盘 / 触屏试玩' }).click();
  await active(page, 'title');
  await page.mouse.click(512, 440);
  await active(page, 'levels');
  await page.mouse.click(212, 260);
  await active(page, 'level');
  expect(await page.evaluate(async () => {
    const scene = (await import('/src/game/main.ts')).game.scene.getScene('level');
    const crystal = scene.children.list.find((child) => child.type === 'Container'
      && child.list.some((part) => part.texture?.key === 'crystal' || part.type === 'Polygon'));
    return crystal.getBounds().left;
  })).toBeGreaterThanOrEqual(20);
  for (const key of ['2', '4', '3', '3', '3']) {
    await ready(page);
    await page.keyboard.press(key);
    if (key === '2') {
      await expect.poll(() => page.evaluate(async () => {
        const scene = (await import('/src/game/main.ts')).game.scene.getScene('level');
        return scene.energy.geom.width;
      })).toBeCloseTo(236 * 0.7);
      await page.screenshot({ path: 'test-results/level.png' });
    }
  }
  await page.waitForTimeout(100);
  expect(await page.evaluate(async () => (await import('/src/game/main.ts')).game.scene.getScene('level').sim.phase)).toBe('correcting');
  await page.screenshot({ path: 'test-results/correction.png' });
  for (const key of ['1', '3', '3']) {
    await ready(page);
    await page.keyboard.press(key);
  }
  await active(page, 'result');
  expect(await page.evaluate(() => localStorage.getItem('justalk-stars'))).toBeNull();
});

test('portrait viewport fits the canvas without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/?input=keys');
  await page.getByRole('button', { name: '不开麦，键盘 / 触屏试玩' }).click();
  await active(page, 'title');
  const bounds = await page.locator('canvas').boundingBox();
  expect(bounds!.width).toBeLessThanOrEqual(768);
  expect(bounds!.height).toBeLessThanOrEqual(1024);
});
