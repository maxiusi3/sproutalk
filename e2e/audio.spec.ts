import { expect, test, type Page } from '@playwright/test';

async function active(page: Page, key: string) {
  await expect.poll(() => page.evaluate(async (name) => (await import('/src/game/main.ts')).game.scene.isActive(name), key)).toBe(true);
}

async function enterLevel(page: Page) {
  await active(page, 'title');
  await page.mouse.click(512, 440);
  await active(page, 'levels');
  await page.mouse.click(212, 260);
  await active(page, 'level');
}

async function hit(page: Page) {
  await expect.poll(() => page.evaluate(async () => (await import('/src/game/services.ts')).speechInput().listening)).toBe(true);
  await page.keyboard.press('1');
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.__audioContexts = [];
    window.__tones = 0;
    const NativeContext = AudioContext;
    window.AudioContext = class extends NativeContext {
      constructor(...args) { super(...args); window.__audioContexts.push(this); }
      createOscillator() { window.__tones++; return super.createOscillator(); }
    };
    window.speechSynthesis.speak = (utterance) => setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 10);
    navigator.mediaDevices.getUserMedia = async () => { throw Error('must not request microphone'); };
  });
});

test('sound initializes from a gesture, follows game events, can be muted, and stops on exit', async ({ page }) => {
  await page.goto('/?input=keys');
  await page.getByRole('button', { name: '不开麦，键盘 / 触屏试玩' }).click();
  await active(page, 'title');
  await expect(page.locator('#sound-control')).toBeVisible();
  expect(await page.evaluate(() => window.__audioContexts.length)).toBe(0);
  await enterLevel(page);
  await expect(page.locator('#sound-control')).toHaveText('音效：开启');
  await hit(page);
  await expect.poll(() => page.evaluate(() => window.__tones)).toBeGreaterThan(0);
  await page.locator('#sound-control').click();
  await expect(page.locator('#sound-control')).toHaveText('音效：关闭');
  const count = await page.evaluate(() => window.__tones);
  await hit(page);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__tones)).toBe(count);
  await page.locator('#sound-control').click();
  await expect(page.locator('#sound-control')).toHaveText('音效：开启');
  await hit(page);
  await expect.poll(() => page.evaluate(() => window.__tones)).toBeGreaterThan(count);
  await page.mouse.click(95, 42);
  await active(page, 'levels');
  await expect(page.locator('#sound-control')).toHaveCount(0);
  expect(await page.evaluate(async () => (await import('/src/game/audio.ts')).gameAudio.voices.size)).toBe(0);
  await page.getByRole('button', { name: '家长设置' }).click();
  await expect(page.getByRole('heading', { name: '家长须知与隐私同意' })).toBeVisible();
});

test('voice listening is silent, feedback restores effects, and backgrounding stops them', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { value: 'iPad Version/17 Mobile Safari/605' });
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      start() { window.__recognition = this; }
      stop() { this.onend?.(); }
      abort() { this.onend?.(); }
    };
  });
  await page.goto('/');
  await page.getByLabel('我已阅读，并同意上述语音处理说明').check();
  const question = await page.getByTestId('parent-question').textContent();
  const [a, b] = question!.match(/\d+/g)!.map(Number);
  await page.getByLabel(/请家长计算/).fill(String(a + b));
  await page.getByRole('button', { name: '同意并开始语音跟读' }).click();
  await enterLevel(page);
  await expect.poll(() => page.evaluate(() => Boolean(window.__recognition))).toBe(true);
  await expect.poll(() => page.evaluate(async () => (await import('/src/game/audio.ts')).gameAudio.master.gain.value)).toBe(0);
  const count = await page.evaluate(() => window.__tones);
  await page.evaluate(async () => (await import('/src/game/audio.ts')).gameAudio.play('shot'));
  expect(await page.evaluate(() => window.__tones)).toBe(count);
  await page.evaluate(async () => {
    const scene = (await import('/src/game/main.ts')).game.scene.getScene('level');
    window.__recognition.onresult({ results: [{ 0: { transcript: scene.sim.currentLine.text, confidence: 1 }, length: 1, isFinal: true }] });
    window.__recognition.onend();
  });
  await expect.poll(() => page.evaluate(() => window.__tones)).toBeGreaterThan(count);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await page.evaluate(async () => (await import('/src/game/audio.ts')).gameAudio.voices.size)).toBe(0);
  // 无声源时浏览器可停止渲染，AudioParam.value 可能仍是上一音频块的缓存值。
  expect(await page.evaluate(async () => {
    const audio = (await import('/src/game/audio.ts')).gameAudio;
    const before = window.__tones;
    audio.play('shot');
    return { paused: audio.paused, newTones: window.__tones - before };
  })).toEqual({ paused: true, newTones: 0 });
});

test('a synthetic microphone reaches the real mixed recording while game effects are muted', async ({ page }) => {
  await page.goto('/?input=keys');
  await page.getByRole('button', { name: '不开麦，键盘 / 触屏试玩' }).click();
  await enterLevel(page);
  const result = await page.evaluate(async () => {
    const { game } = await import('/src/game/main.ts');
    const { gameAudio } = await import('/src/game/audio.ts');
    const { LocalRecorder } = await import('/src/recording/recorder.ts');
    const sourceContext = new AudioContext();
    await sourceContext.resume();
    const microphone = sourceContext.createMediaStreamDestination();
    const tone = sourceContext.createOscillator();
    tone.frequency.value = 1500;
    const gain = sourceContext.createGain();
    gain.gain.value = 0.2;
    tone.connect(gain).connect(microphone);
    tone.start();
    let requests = 0;
    navigator.mediaDevices.getUserMedia = async () => { requests++; return microphone.stream; };
    const recorder = new LocalRecorder();
    try {
      gameAudio.setMuted(true);
      const pending = recorder.record(game.canvas, { consent: true, microphone: true, captureAudio: (stream) => gameAudio.capture(stream) });
      await new Promise((resolve) => setTimeout(resolve, 650));
      recorder.stop();
      const recorded = await pending;
      if (recorded.status !== 'ready') throw Error(JSON.stringify(recorded));
      const decoded = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await recorded.clip.blob.arrayBuffer());
      let peak = 0;
      for (const sample of decoded.getChannelData(0)) peak = Math.max(peak, Math.abs(sample));
      return { kind: recorded.clip.audio, duration: decoded.duration, peak, requests,
        microphoneEnded: microphone.stream.getTracks().every((track) => track.readyState === 'ended'),
        captures: gameAudio.captures.size, gameReady: gameAudio.ready };
    } finally {
      recorder.cancel();
      tone.stop();
      microphone.stream.getTracks().forEach((track) => track.stop());
      await sourceContext.close();
    }
  });
  expect(result.kind).toBe('game-and-microphone');
  expect(result.duration).toBeGreaterThan(0.5);
  expect(result.peak).toBeGreaterThan(0.05);
  expect(result.requests).toBe(1);
  expect(result.microphoneEnded).toBe(true);
  expect(result.captures).toBe(0);
  expect(result.gameReady).toBe(true);
});

test('unavailable Web Audio does not stop keyboard play', async ({ page }) => {
  await page.addInitScript(() => { window.AudioContext = undefined; window.webkitAudioContext = undefined; });
  await page.goto('/?input=keys');
  await page.getByRole('button', { name: '不开麦，键盘 / 触屏试玩' }).click();
  await enterLevel(page);
  await expect(page.locator('#sound-control')).toHaveText('音效：未就绪');
  await page.locator('#sound-control').click();
  await hit(page);
  await expect.poll(() => page.evaluate(async () => (await import('/src/game/main.ts')).game.scene.getScene('level').sim.towers.length)).toBe(1);
});

test('real singing demonstration decodes pitched vocal tracks and plays song melodies for all six songs', async ({ page }) => {
  await page.goto('/?input=keys');
  await page.getByRole('button', { name: '不开麦，键盘 / 触屏试玩' }).click();
  await enterLevel(page);
  const check = await page.evaluate(async () => {
    const { CATALOG } = await import('/src/content/catalog.ts');
    const { SINGING_TRACKS } = await import('/src/audio/singing-tracks.ts');
    const { findLineScore, midiToHz } = await import('/src/audio/song-melody.ts');
    const { gameAudio } = await import('/src/game/audio.ts');
    const { displayWords } = await import('/src/judge/judge.ts');
    await gameAudio.unlock();
    const ctx = new OfflineAudioContext(1, 1, 22050);
    const decodedSongs: { id: string; firstLineDuration: number; peak: number; notesHz: number[] }[] = [];
    for (const song of Object.values(CATALOG.songs)) {
      const firstLine = song.lines[0];
      const score = findLineScore(firstLine)!;
      const key = displayWords(firstLine).join(' ').toLowerCase();
      const b64 = SINGING_TRACKS[key];
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const audioBuffer = await ctx.decodeAudioData(bytes.buffer);
      let peak = 0;
      for (const sample of audioBuffer.getChannelData(0)) peak = Math.max(peak, Math.abs(sample));
      const stop = gameAudio.singLine(score, 0.85);
      stop?.();
      decodedSongs.push({
        id: song.id,
        firstLineDuration: audioBuffer.duration,
        peak,
        notesHz: score.notes.map((n) => Math.round(midiToHz(n.midi))),
      });
    }
    return decodedSongs;
  });
  expect(check).toHaveLength(6);
  for (const item of check) {
    expect(item.firstLineDuration, item.id).toBeGreaterThan(2.5);
    expect(item.peak, item.id).toBeGreaterThan(0.2);
    expect(item.notesHz.length, item.id).toBeGreaterThanOrEqual(3);
  }
  // Verify distinct melodies across the songs (Twinkle: C4 C4 G4 G4 A4 A4 G4; Boat: C4 C4 C4 D4 E4; Lamb: E4 D4 C4 D4 E4 E4 E4; Bridge: G4 A4 G4 F4 E4 F4 G4)
  expect(check.find((s) => s.id === 'twinkle')?.notesHz).toEqual([262, 262, 392, 392, 440, 440, 392]);
  expect(check.find((s) => s.id === 'boat')?.notesHz).toEqual([262, 262, 262, 294, 330]);
  expect(check.find((s) => s.id === 'lamb')?.notesHz).toEqual([330, 294, 262, 294, 330, 330, 330]);
  expect(check.find((s) => s.id === 'bridge')?.notesHz).toEqual([392, 440, 392, 349, 330, 349, 392]);
});
