import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { ART_LIST } from '../src/art/manifest.ts';

const site = new URL(process.argv[2] ?? 'http://localhost:5175/justalk-ipad-test/');
assert.ok(site.pathname.endsWith('/'), 'Pass the site URL with its trailing slash.');
const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined;
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROME_PATH,
  proxy,
});
try {
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, proxy });
  const page = await context.newPage();
  const errors = [];
  const loadedArt = new Set();
  const network = [];
  const starts = new Map();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.__micRequests = 0;
    window.__melodyFreqs = [];
    window.__singingBuffers = 0;
    window.__speechStarts = 0;
    window.__speechStops = 0;
    navigator.mediaDevices.getUserMedia = async () => { window.__micRequests++; throw new Error('Unexpected microphone access'); };
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      start() { window.__speechStarts++; window.__recognizer = this; }
      stop() { window.__speechStops++; this.onend?.(); }
      abort() { this.onend?.(); }
    };
    const NativeContext = window.AudioContext || window.webkitAudioContext;
    if (NativeContext) {
      const origOsc = NativeContext.prototype.createOscillator;
      NativeContext.prototype.createOscillator = function (...args) {
        const osc = origOsc.apply(this, args);
        const origSet = osc.frequency.setValueAtTime.bind(osc.frequency);
        osc.frequency.setValueAtTime = (val, time) => {
          window.__melodyFreqs.push(Math.round(val));
          return origSet(val, time);
        };
        return osc;
      };
      const origBuf = NativeContext.prototype.createBufferSource;
      NativeContext.prototype.createBufferSource = function (...args) {
        window.__singingBuffers++;
        return origBuf.apply(this, args);
      };
    }
  });
  await page.goto(site.href, { waitUntil: 'domcontentloaded', timeout: 60000 });
  const htmlFetch = await page.evaluate(async (url) => {
    const res = await fetch(url, { cache: 'no-store' });
    return { status: res.status, text: await res.text() };
  }, site.href);
  assert.equal(htmlFetch.status, 200);
  assert.equal(htmlFetch.text, await readFile(new URL('../dist/index.html', import.meta.url), 'utf8'));
  for (const path of ['spike/', 'art/source/companion-1.png', 'src/game/boot.ts', 'HANDOFF.md', '.env']) {
    const status = await page.evaluate(async (url) => (await fetch(url)).status, new URL(path, site).href);
    assert.equal(status, 404, path);
  }
  for (const asset of ART_LIST) {
    const assetUrl = new URL(asset.file, site).href;
    const fetched = await page.evaluate(async (url) => {
      const res = await fetch(url);
      const buf = new Uint8Array(await res.arrayBuffer());
      let binary = '';
      for (let i = 0; i < buf.length; i++) binary += String.fromCharCode(buf[i]);
      return { status: res.status, b64: btoa(binary) };
    }, assetUrl);
    assert.equal(fetched.status, 200, asset.file);
    assert.deepEqual(Buffer.from(fetched.b64, 'base64'), await readFile(new URL(`../public/${asset.file}`, import.meta.url)));
  }
  page.on('request', (request) => starts.set(request, Date.now()));
  page.on('requestfinished', async (request) => {
    if (request.url().includes('/art/runtime/')) {
      network.push({ url: request.url(), ms: Date.now() - starts.get(request), result: 'finished' });
      const response = await request.response();
      if (response?.ok()) loadedArt.add(new URL(request.url()).pathname.split('/').pop());
    }
  });
  page.on('requestfailed', (request) => {
    network.push({ url: request.url(), ms: Date.now() - starts.get(request), result: request.failure()?.errorText });
  });
  await page.getByRole('heading', { name: '家长须知与隐私同意' }).waitFor();
  assert.match(await page.locator('body').innerText(), /公网可访问/);
  assert.match(await page.locator('body').innerText(), /伙伴提供旋律领唱示范/);
  assert.equal(await page.locator('canvas').count(), 0);
  assert.equal(await page.locator('#ack').isChecked(), false);
  assert.equal(await page.evaluate(() => window.isSecureContext), true);
  assert.equal(await page.evaluate(() => window.__micRequests), 0);
  const voiceBtn = page.getByRole('button', { name: '同意并开始语音跟读' });
  assert.equal(await voiceBtn.isEnabled(), true, 'Voice button must be enabled');
  await page.locator('#ack').check();
  const questionText = await page.locator('[data-testid="parent-question"]').innerText();
  const [a, b] = questionText.match(/\d+/g).map(Number);
  await page.locator('#answer').fill(String(a + b));
  await voiceBtn.click();
  await page.locator('canvas').waitFor();
  await page.waitForTimeout(1000);
  await page.touchscreen.tap(512, 440);
  await page.waitForTimeout(600);
  await page.touchscreen.tap(212, 260);
  for (let attempt = 0; attempt < 30 && loadedArt.size < ART_LIST.length; attempt++) await page.waitForTimeout(500);
  await page.waitForTimeout(600);
  await mkdir(new URL('../test-results/', import.meta.url), { recursive: true });
  await writeFile('test-results/ipad-public-network.json', JSON.stringify({ site: site.href, network, errors }, null, 2));
  await page.screenshot({ path: 'test-results/ipad-public-loading.png' });
  assert.deepEqual([...loadedArt].sort(), ART_LIST.map((asset) => asset.file.split('/').pop()).sort());
  // Wait for first line singing demonstration (~4.5s) to finish and enter voice listening state
  await page.waitForTimeout(4800);
  const demoCheck = await page.evaluate(() => ({
    melodyFreqs: window.__melodyFreqs.slice(0, 7),
    singingBuffers: window.__singingBuffers,
    speechStarts: window.__speechStarts,
  }));
  assert.deepEqual(demoCheck.melodyFreqs, [262, 262, 392, 392, 440, 440, 392]);
  assert.ok(demoCheck.singingBuffers >= 1, 'Expected pitched singing buffer playback during demonstration');
  assert.equal(demoCheck.speechStarts, 1, 'Expected voice recognition to start automatically after demonstration');
  await page.evaluate(() => {
    window.__recognizer.onresult({
      results: [{ 0: { transcript: 'Twinkle twinkle little star', confidence: 0.98 }, length: 1, isFinal: false }],
    });
  });
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => window.__speechStops), 1, 'Expected voice recognition to auto-stop upon full line hit');
  assert.equal(await page.evaluate(() => window.__micRequests), 0);
  assert.deepEqual(errors, []);
  await page.screenshot({ path: 'test-results/ipad-public-landscape.png' });
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.screenshot({ path: 'test-results/ipad-public-portrait.png' });
  const bounds = await page.locator('canvas').boundingBox();
  assert.ok(bounds && bounds.width <= 768 && bounds.height <= 1024);
  await page.setViewportSize({ width: 390, height: 844 });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.setUserAgentOverride', {
    userAgent: 'Mozilla/5.0 (iPad) AppleWebKit/605.1.15 Mobile MicroMessenger/8.0',
  });
  await page.goto(new URL('?input=keys&record=local', site).href, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.getByRole('heading', { name: '请用 Safari 打开' }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.equal(await page.locator('canvas').count(), 0);
  assert.equal(await page.locator('#share-url').inputValue(), site.href);
  await context.close();
  console.log('PASS: deployed HTML and 18 formal art assets match; private paths return 404; voice consent, singing demo, voice recognition hit & tower build, portrait layout and WeChat guide work.');
  console.log('This is desktop Chromium verification, not real iPad speech or recording acceptance.');
} finally {
  await browser.close();
}
