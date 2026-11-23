import { expect, test } from '@playwright/test';

test('leaving a voice level cleans up even when the browser abort throws', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { value: 'iPad Version/17 Mobile Safari/605' });
    window.__speechStarts = 0;
    window.__speechAborts = 0;
    window.SpeechRecognition = class {
      start() { window.__speechStarts++; window.__recognizer = this; }
      stop() {}
      abort() { window.__speechAborts++; throw new Error('injected abort failure'); }
    };
    window.speechSynthesis.speak = (utterance) => {
      setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 10);
    };
  });
  await page.goto('/');
  await page.getByLabel('我已阅读，并同意上述语音处理说明').check();
  const question = await page.getByTestId('parent-question').textContent();
  const [a, b] = question!.match(/\d+/g)!.map(Number);
  await page.getByLabel(/请家长计算/).fill(String(a + b));
  await page.getByRole('button', { name: '同意并开始语音跟读' }).click();
  const active = (key: string) => expect.poll(() => page.evaluate(async (name) => {
    return (await import('/src/game/main.ts')).game.scene.isActive(name);
  }, key)).toBe(true);
  await active('title');
  await page.mouse.click(512, 440);
  await active('levels');
  await page.mouse.click(212, 260);
  await active('level');
  await expect.poll(() => page.evaluate(() => window.__speechStarts)).toBe(1);
  await page.mouse.click(95, 42);
  await active('levels');
  expect(await page.evaluate(() => ({
    starts: window.__speechStarts,
    aborts: window.__speechAborts,
    handlers: ['onaudiostart', 'onspeechstart', 'onspeechend', 'onresult', 'onerror', 'onend']
      .map((key) => window.__recognizer[key]),
  }))).toEqual({ starts: 1, aborts: 1, handlers: [null, null, null, null, null, null] });
  expect(errors).toEqual([]);
});

test('voice mode works on standard browsers with live word highlighting, early stop on hit, and full 18-asset art rendering', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.__speechStarts = 0;
    window.__speechStops = 0;
    window.SpeechRecognition = class {
      onresult?: (e: unknown) => void;
      onend?: () => void;
      start() { window.__speechStarts++; window.__recognizer = this; }
      stop() { window.__speechStops++; this.onend?.(); }
      abort() { this.onend?.(); }
    };
    window.speechSynthesis.speak = (utterance) => {
      setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 10);
    };
  });
  await page.goto('/?unlock=all');
  const voiceBtn = page.getByRole('button', { name: '同意并开始语音跟读' });
  await expect(voiceBtn).toBeEnabled();
  await page.getByLabel('我已阅读，并同意上述语音处理说明').check();
  const question = await page.getByTestId('parent-question').textContent();
  const [a, b] = question!.match(/\d+/g)!.map(Number);
  await page.getByLabel(/请家长计算/).fill(String(a + b));
  await voiceBtn.click();

  const active = (key: string) => expect.poll(() => page.evaluate(async (name) => {
    return (await import('/src/game/main.ts')).game.scene.isActive(name);
  }, key)).toBe(true);

  await active('title');
  await page.mouse.click(512, 440);
  await active('levels');
  // Enter Level 4 (which includes boat, lamb, bridge songs/towers and sailor, moth, gargoyle zombies)
  await page.mouse.click(362, 460);
  await active('level');

  const artCheck = await page.evaluate(async () => {
    const { artState } = await import('/src/game/art.ts');
    const { ART_LIST } = await import('/src/art/manifest.ts');
    return { loadedCount: artState.loaded.size, totalCount: ART_LIST.length, failed: [...artState.failed] };
  });
  expect(artCheck).toEqual({ loadedCount: 18, totalCount: 18, failed: [] });

  await expect.poll(() => page.evaluate(() => window.__speechStarts)).toBe(1);

  // Send an interim partial result ("Old MacDonald had") for Level 4's first song ("Old MacDonald had a farm") and verify live green word highlighting (#92f2a1)
  const interimColors = await page.evaluate(async () => {
    const scene = (await import('/src/game/main.ts')).game.scene.getScene('level');
    window.__recognizer.onresult({
      results: [{ 0: { transcript: 'Old MacDonald had', confidence: 0.9 }, length: 1, isFinal: false }],
    });
    return scene.words.map((w: { style: { color: string } }) => w.style.color);
  });
  expect(interimColors).toEqual(['#92f2a1', '#92f2a1', '#92f2a1', '#ffffff', '#ffffff']);

  // Now send the full line as interim; verify shouldStop triggers rec.stop() automatically (~350ms) and builds the tower!
  await page.evaluate(async () => {
    const scene = (await import('/src/game/main.ts')).game.scene.getScene('level');
    window.__recognizer.onresult({
      results: [{ 0: { transcript: scene.sim.currentLine.text, confidence: 0.95 }, length: 1, isFinal: false }],
    });
  });
  await expect.poll(() => page.evaluate(() => window.__speechStops)).toBe(1);
  await expect.poll(() => page.evaluate(async () => {
    const scene = (await import('/src/game/main.ts')).game.scene.getScene('level');
    return scene.towers.size;
  })).toBe(1);
  expect(errors).toEqual([]);
});
