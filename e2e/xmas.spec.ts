import { expect, test, type Page } from '@playwright/test';

const SCENE_FOR_ID: Readonly<Record<number, string>> = {
  101: 'xmas-decorate',
  102: 'xmas-sleigh',
  103: 'level',
  104: 'xmas-gifts',
  105: 'xmas-boss',
};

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

test('all five Christmas levels accept keyboard verdicts, persist 3 stars, and return to xmas-map', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/?input=keys&unlock=all');
  await page.getByRole('button', { name: '不开麦，键盘 / 触屏试玩' }).click();
  await active(page, 'title');
  await page.mouse.click(512, 330);
  await active(page, 'xmas-map');

  for (const levelId of [101, 102, 103, 104, 105]) {
    if (levelId === 101) await page.mouse.click(145, 440);
    const sceneKey = SCENE_FOR_ID[levelId];
    await active(page, sceneKey);

    if (levelId === 103) {
      await expect.poll(() => page.evaluate(async () => {
        const { game } = await import('/src/game/main.ts');
        const scene = game.scene.getScene('level');
        return scene.textures.exists('xmas-bg-lanes')
          && scene.textures.exists('xmas-tower-bell')
          && scene.textures.exists('xmas-zombie-snowimp');
      })).toBe(true);
      await page.evaluate(async () => {
        const { game } = await import('/src/game/main.ts');
        const scene = game.scene.getScene('level');
        const update = Object.getPrototypeOf(scene).update;
        scene.sys.sceneUpdate = (time: number, delta: number) => update.call(scene, time, delta * 6);
      });
    }

    for (let turn = 0; turn < 90; turn++) {
      const ended = await page.evaluate(async () => (await import('/src/game/main.ts')).game.scene.isActive('result'));
      if (ended) break;
      const listening = await page.evaluate(async () => (await import('/src/game/services.ts')).speechInput().listening);
      if (listening) {
        if (turn % 2) await page.keyboard.press('1');
        else await page.mouse.click(145, 700);
      }
      await page.waitForTimeout(300);
    }

    await active(page, 'result');
    expect(await page.evaluate((id) => JSON.parse(localStorage.getItem('justalk-stars') ?? '{}')[id], levelId)).toBe(3);
    if (levelId === 101) {
      expect(await page.evaluate(async () => {
        const scene = (await import('/src/game/main.ts')).game.scene.getScene('result') as {
          result: { maxCombo?: number; accuracy?: number };
        };
        return scene.result;
      })).toMatchObject({ maxCombo: 7, accuracy: 1 });
    }

    if (levelId < 105) {
      await page.mouse.click(512, 480);
    }
  }

  // 第 105 关结算页只有两个按钮：「再来一次」(362, 480) 与「圣诞小镇」(662, 480)
  await page.mouse.click(662, 480);
  await active(page, 'xmas-map');
  expect(errors).toEqual([]);
});

test('level 101 enters slow correction after 3 misses without losing lives', async ({ page }) => {
  await page.goto('/?input=keys');
  await page.getByRole('button', { name: '不开麦，键盘 / 触屏试玩' }).click();
  await active(page, 'title');
  await page.mouse.click(512, 330);
  await active(page, 'xmas-map');
  await page.mouse.click(145, 440);
  await active(page, 'xmas-decorate');

  for (let i = 0; i < 3; i++) {
    await ready(page);
    await page.keyboard.press('3');
  }

  await expect.poll(() => page.evaluate(async () => {
    const scene = (await import('/src/game/main.ts')).game.scene.getScene('xmas-decorate') as {
      sim: { phase: string; lives: number };
      statusText: { text: string };
    };
    return { phase: scene.sim.phase, lives: scene.sim.lives, status: scene.statusText.text };
  })).toMatchObject({ phase: 'correcting', lives: 5 });

  await ready(page);
  const status = await page.evaluate(async () => {
    const scene = (await import('/src/game/main.ts')).game.scene.getScene('xmas-decorate') as { statusText: { text: string } };
    return scene.statusText.text;
  });
  expect(status).toContain('慢速纠正');

  await page.keyboard.press('1');
  await expect.poll(() => page.evaluate(async () => {
    const scene = (await import('/src/game/main.ts')).game.scene.getScene('xmas-decorate') as {
      sim: { phase: string; index: number };
    };
    return { phase: scene.sim.phase, index: scene.sim.index };
  })).toEqual({ phase: 'playing', index: 1 });
});
