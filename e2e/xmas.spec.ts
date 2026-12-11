import { expect, test, type Page } from '@playwright/test';

const SCENE_FOR_ID: Readonly<Record<number, string>> = {
  101: 'xmas-decorate',
  102: 'xmas-sleigh',
  103: 'xmas-defense',
  104: 'xmas-gifts',
  105: 'xmas-boss',
};

async function active(page: Page, key: string) {
  await expect.poll(() => page.evaluate(async (name) => {
    const { game } = await import('/src/christmas/game/main.ts');
    return game.scene.isActive(name);
  }, key)).toBe(true);
}

async function ready(page: Page) {
  await expect.poll(() => page.evaluate(async () => {
    const { speechInput } = await import('/src/christmas/game/services.ts');
    return speechInput().listening;
  })).toBe(true);
}

test.describe('Christmas gameplay & rebuilt winding-path defense (keyboard seam)', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.speechSynthesis.speak = (utterance) => {
        setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 10);
      };
    });
  });

  test('all five expanded Christmas levels complete full songs, persist 3 stars, and return to xmas-map', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto('/christmas.html?input=keys&unlock=all');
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
          const { game } = await import('/src/christmas/game/main.ts');
          const scene = game.scene.getScene('xmas-defense');
          return scene.textures.exists('xmas-bg-defense')
            && scene.textures.exists('xmas-tower-bell')
            && scene.textures.exists('xmas-tower-gift')
            && scene.textures.exists('xmas-zombie-snowimp');
        })).toBe(true);
        await page.evaluate(async () => {
          const { game } = await import('/src/christmas/game/main.ts');
          const scene = game.scene.getScene('xmas-defense');
          const update = Object.getPrototypeOf(scene).update;
          scene.sys.sceneUpdate = (time: number, delta: number) => update.call(scene, time, delta * 5);
        });
      }

      for (let turn = 0; turn < 120; turn++) {
        const state = await page.evaluate(async () => {
          const { game } = await import('/src/christmas/game/main.ts');
          const { speechInput } = await import('/src/christmas/game/services.ts');
          return { ended: game.scene.isActive('result'), listening: speechInput().listening };
        });
        if (state.ended) break;
        if (state.listening) {
          if (turn % 2) await page.keyboard.press('1');
          else await page.mouse.click(145, 700);
          await page.waitForTimeout(160);
        } else {
          await page.waitForTimeout(120);
        }
      }

      await active(page, 'result');
      expect(await page.evaluate((id) => JSON.parse(localStorage.getItem('justalk-stars') ?? '{}')[id], levelId)).toBe(3);
      if (levelId === 101) {
        expect(await page.evaluate(async () => {
          const scene = (await import('/src/christmas/game/main.ts')).game.scene.getScene('result') as {
            result: { maxCombo?: number; accuracy?: number };
          };
          return scene.result;
        })).toMatchObject({ maxCombo: 11, accuracy: 1 });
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

  test('level 103 rebuilt winding-path defense supports pedestal click, Lv.2 upgrade, song switch, and blocks early win before 16 lines finish', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto('/christmas.html?input=keys&unlock=all');
    await page.getByRole('button', { name: '不开麦，键盘 / 触屏试玩' }).click();
    await active(page, 'title');
    await page.mouse.click(512, 330);
    await active(page, 'xmas-map');
    await page.mouse.click(512, 440);
    await active(page, 'xmas-defense');
    await ready(page);

    // 点击选定第 2 号石基（562, 390），连续命中 2 句建造并升级至 Lv.2
    await page.mouse.click(562, 390);
    await expect.poll(() => page.evaluate(async () => {
      const s = (await import('/src/christmas/game/main.ts')).game.scene.getScene('xmas-defense') as { sim: { selectedPedestal?: number } };
      return s.sim.selectedPedestal;
    })).toBe(2);

    for (let i = 0; i < 8; i++) {
      await ready(page);
      await page.keyboard.press('1');
    }

    await expect.poll(() => page.evaluate(async () => {
      const s = (await import('/src/christmas/game/main.ts')).game.scene.getScene('xmas-defense') as {
        sim: {
          completedLines: number;
          phase: string;
          towers: { pedestalId: number; level: number; kind: string }[];
          currentLine: { songId: string; tower: string };
        };
      };
      return {
        completedLines: s.sim.completedLines,
        phase: s.sim.phase,
        p2Level: s.sim.towers.find((t) => t.pedestalId === 2)?.level,
        songId: s.sim.currentLine.songId,
      };
    })).toMatchObject({
      completedLines: 8,
      phase: 'playing',
      p2Level: 3,
      songId: 'wish',
    });

    // 唱完前半首时绝对不会提前判胜
    expect(await page.evaluate(async () => (await import('/src/christmas/game/main.ts')).game.scene.isActive('result'))).toBe(false);

    // 加快时间流速完成剩余第 9~16 句并顺利通关
    await page.evaluate(async () => {
      const { game } = await import('/src/christmas/game/main.ts');
      const scene = game.scene.getScene('xmas-defense');
      const update = Object.getPrototypeOf(scene).update;
      scene.sys.sceneUpdate = (time: number, delta: number) => update.call(scene, time, delta * 6);
    });
    for (let i = 0; i < 8; i++) {
      await ready(page);
      await page.keyboard.press('1');
    }

    await active(page, 'result');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('justalk-stars') ?? '{}')[103])).toBe(3);
    expect(errors).toEqual([]);
  });

  test('level 101 enters slow correction after 3 misses without losing lives', async ({ page }) => {
    await page.goto('/christmas.html?input=keys');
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
      const scene = (await import('/src/christmas/game/main.ts')).game.scene.getScene('xmas-decorate') as {
        sim: { phase: string; lives: number };
        statusText: { text: string };
      };
      return { phase: scene.sim.phase, lives: scene.sim.lives, status: scene.statusText.text };
    })).toMatchObject({ phase: 'correcting', lives: 5 });

    await ready(page);
    const status = await page.evaluate(async () => {
      const scene = (await import('/src/christmas/game/main.ts')).game.scene.getScene('xmas-decorate') as { statusText: { text: string } };
      return scene.statusText.text;
    });
    expect(status).toContain('慢速纠正');

    await page.keyboard.press('1');
    await expect.poll(() => page.evaluate(async () => {
      const scene = (await import('/src/christmas/game/main.ts')).game.scene.getScene('xmas-decorate') as {
        sim: { phase: string; index: number };
      };
      return { phase: scene.sim.phase, index: scene.sim.index };
    })).toEqual({ phase: 'playing', index: 1 });
  });
});

test('Christmas neural singing tracks decode as real pitched vocals and bypass speechSynthesis reading', async ({ page }) => {
  await page.goto('/christmas.html?input=keys');
  await page.getByRole('button', { name: '不开麦，键盘 / 触屏试玩' }).click();
  await active(page, 'title');

  const check = await page.evaluate(async () => {
    const { XMAS_SINGING_TRACKS } = await import('/src/audio/xmas-singing-tracks.ts');
    const { XMAS_LINE_SCORES, findXmasLineScore } = await import('/src/audio/xmas-melody.ts');
    const { midiToHz } = await import('/src/audio/song-melody.ts');
    const { singXmasOrSay } = await import('/src/audio/tts.ts');
    const { gameAudio } = await import('/src/christmas/game/audio.ts');
    await gameAudio.unlock();

    const ctx = new OfflineAudioContext(1, 1, 22050);
    const decoded: { trackKey: string; duration: number; peak: number }[] = [];
    for (const [trackKey, b64] of Object.entries(XMAS_SINGING_TRACKS)) {
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const buffer = await ctx.decodeAudioData(bytes.buffer);
      let peak = 0;
      for (const sample of buffer.getChannelData(0)) peak = Math.max(peak, Math.abs(sample));
      decoded.push({ trackKey, duration: buffer.duration, peak });
    }

    const abort = new AbortController();
    const speechBefore = speechSynthesis.speaking || speechSynthesis.pending;
    const playPromise = singXmasOrSay('Jingle bells, jingle bells', { trackKey: 'jingle:4', rate: 0.85, signal: abort.signal });
    const speakingDuringSong = speechSynthesis.speaking || speechSynthesis.pending;
    abort.abort();
    await playPromise;

    const pitches = {
      jingle4: findXmasLineScore('Jingle bells, jingle bells', 'jingle:4')!.notes.map((n) => Math.round(midiToHz(n.midi))),
      jingle5: findXmasLineScore('Jingle all the way', 'jingle:5')!.notes.map((n) => Math.round(midiToHz(n.midi))),
      wish0: findXmasLineScore('We wish you a Merry Christmas', 'wish:0')!.notes.map((n) => Math.round(midiToHz(n.midi))),
      wish2: findXmasLineScore('We wish you a Merry Christmas', 'wish:2')!.notes.map((n) => Math.round(midiToHz(n.midi))),
    };

    return {
      scoreCount: XMAS_LINE_SCORES.length,
      decoded,
      speechBefore,
      speakingDuringSong,
      pitches,
    };
  });

  expect(check.scoreCount).toBe(16);
  expect(check.decoded).toHaveLength(15);
  for (const item of check.decoded) {
    expect(item.duration, item.trackKey).toBeGreaterThan(2.0);
    expect(item.peak, item.trackKey).toBeGreaterThan(0.25);
  }
  expect(check.speechBefore).toBe(false);
  expect(check.speakingDuringSong).toBe(false);
  expect(check.pitches.jingle4).toEqual([330, 330, 330, 330, 330, 330]);
  expect(check.pitches.jingle5).toEqual([330, 392, 262, 294, 330]);
  expect(check.pitches.wish0).toEqual([196, 262, 262, 294, 262, 247, 220, 220]);
  expect(check.pitches.wish2).toEqual([247, 330, 330, 349, 330, 294, 262, 220]);
});
