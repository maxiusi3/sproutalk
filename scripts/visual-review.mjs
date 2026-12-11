#!/usr/bin/env node
// Automated iPad visual review packet builder for Sproutalk (inspired by OpenGames gallery + review + craft-stages).
// Serves built dist/ over local HTTP, captures gallery + town + 3 quest states at 1180x820, verifies mechanical craft metrics,
// and writes .shots/review/review-packet.json for a fresh blind Critic subagent.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, 'dist');
const REVIEW_DIR = path.join(ROOT, '.shots', 'review');
const VIEWPORT = { width: 1180, height: 820 };
const HANZI_RE = /[\u4e00-\u9fff]/;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
      if (!relPath || relPath.endsWith('/')) relPath += 'index.html';
      const absPath = path.resolve(rootDir, relPath);
      if (!absPath.startsWith(rootDir) || !fs.existsSync(absPath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(absPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(absPath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function sampleStageStats(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="phaser-stage"] canvas');
    if (!(canvas instanceof HTMLCanvasElement)) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const w = canvas.width;
    const h = canvas.height;
    const data = ctx.getImageData(0, 0, w, h).data;

    const stride = Math.max(1, Math.floor((w * h) / 16000));
    const buckets = new Map();
    let sampled = 0;
    let whiteCount = 0;
    let sumLum = 0;
    let sumLumSq = 0;

    for (let p = 0; p < w * h; p += stride) {
      const idx = p * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      buckets.set(key, (buckets.get(key) || 0) + 1);
      if (r >= 246 && g >= 246 && b >= 246) whiteCount += 1;
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sumLum += lum;
      sumLumSq += lum * lum;
      sampled += 1;
    }

    let maxBucket = 0;
    for (const c of buckets.values()) {
      if (c > maxBucket) maxBucket = c;
    }
    const mean = sumLum / Math.max(1, sampled);
    const variance = Math.max(0, sumLumSq / Math.max(1, sampled) - mean * mean);
    return {
      width: w,
      height: h,
      uniqueColorBuckets: buckets.size,
      dominantBucketPct: Number(((maxBucket / Math.max(1, sampled)) * 100).toFixed(2)),
      whiteBlowoutPct: Number(((whiteCount / Math.max(1, sampled)) * 100).toFixed(2)),
      lumStdev: Number(Math.sqrt(variance).toFixed(2)),
    };
  });
}

async function captureStop(page, name, outPath) {
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    window.__SPROUTALK_STAGE__?.step?.(0.14);
  });
  await page.waitForTimeout(120);

  const stageText = await page.locator('#game-stage').innerText();
  const hasHanzi = HANZI_RE.test(stageText);
  const visualMetrics = await page.evaluate(() => window.__SPROUTALK_STAGE__?.visualMetrics?.() ?? null);
  const pixelStats = await sampleStageStats(page);
  const canvasRect = await page.evaluate(() => {
    const c = document.querySelector('[data-testid="phaser-stage"] canvas');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
  });

  await page.screenshot({ path: outPath, fullPage: false });

  const violations = [];
  if (hasHanzi) violations.push('ZERO_CHINESE_VIOLATION');
  if (canvasRect && canvasRect.top < 0) violations.push('CANVAS_TOP_CLIPPED');
  if (!visualMetrics) {
    violations.push('MISSING_VISUAL_METRICS');
  } else {
    if (visualMetrics.rawPrimitiveActors > 0) violations.push('RAW_PRIMITIVE_ACTORS');
    if (visualMetrics.depthLayers < 5) violations.push('INSUFFICIENT_DEPTH_LAYERS');
    if (visualMetrics.heroScreenSizePx < 48) violations.push('HERO_TOO_SMALL');
    if (visualMetrics.actorSubparts < 10) violations.push('LOW_ACTOR_SUBPARTS');
  }
  if (!pixelStats) {
    violations.push('MISSING_CANVAS_STATS');
  } else {
    if (pixelStats.uniqueColorBuckets < 24) violations.push('FLAT_CANVAS_PALETTE');
    if (pixelStats.dominantBucketPct > 82) violations.push('DOMINANT_EMPTY_VOID');
    if (pixelStats.whiteBlowoutPct > 45) violations.push('WHITE_BLOWOUT');
  }

  return {
    name,
    file: path.relative(ROOT, outPath),
    hasHanzi,
    canvasRect,
    visualMetrics,
    pixelStats,
    violations,
  };
}

async function main() {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    console.error('Missing dist/index.html. Run `npm run build` first.');
    process.exit(1);
  }

  fs.mkdirSync(REVIEW_DIR, { recursive: true });
  const { server, baseUrl } = await startStaticServer(DIST_DIR);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });

  const errors = [];
  const stops = [];

  try {
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 2,
    });
    await context.addInitScript(() => {
      localStorage.setItem(
        'sproutalk_consent_v1',
        JSON.stringify({ version: 1, mode: 'voice', consentedAt: '2026-12-11T00:00:00.000Z' }),
      );
    });

    const page = await context.newPage();
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    // 1. Isolated Studio Asset Gallery (?scene=gallery)
    await page.goto(`${baseUrl}/?scene=gallery&mute=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="gallery-view"]');
    stops.push(await captureStop(page, 'gallery', path.join(REVIEW_DIR, 'gallery.png')));

    // 2. Town Meadow Hub
    await page.goto(`${baseUrl}/?mute=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="hub-view"]');
    stops.push(await captureStop(page, 'town-hub', path.join(REVIEW_DIR, 'town-hub.png')));

    // 3. Quest: Lost & Found (initial + Level 1 hint glow)
    await page.getByTestId('quest-card-lost_and_found_01').click();
    await page.waitForSelector('[data-testid="quest-view"]');
    await page.getByTestId('woz-silence').click();
    stops.push(
      await captureStop(page, 'quest-lost-and-found', path.join(REVIEW_DIR, 'quest-lost-and-found.png')),
    );

    // 4. Quest: Magic Shop (funny misunderstanding splash FX + cauldron)
    await page.getByTestId('back-to-hub').click();
    await page.getByTestId('quest-card-magic_shop_01').click();
    await page.getByTestId('woz-input').fill('five apples please');
    await page.getByTestId('woz-send').click();
    stops.push(await captureStop(page, 'quest-magic-shop', path.join(REVIEW_DIR, 'quest-magic-shop.png')));

    // 5. Quest: Grand Quest Dragon (hungry state)
    await page.getByTestId('back-to-hub').click();
    await page.getByTestId('quest-card-grand_quest_01').click();
    await page.getByTestId('woz-input').fill('What is wrong?');
    await page.getByTestId('woz-send').click();
    stops.push(await captureStop(page, 'quest-grand-dragon', path.join(REVIEW_DIR, 'quest-grand-dragon.png')));
  } finally {
    await browser.close();
    server.close();
  }

  const allViolations = stops.flatMap((s) => s.violations.map((v) => `${s.name}:${v}`));
  const packet = {
    ok: errors.length === 0 && allViolations.length === 0,
    viewport: VIEWPORT,
    capturedAt: new Date().toISOString(),
    errors,
    violations: allViolations,
    stops,
  };

  const packetPath = path.join(REVIEW_DIR, 'review-packet.json');
  fs.writeFileSync(packetPath, `${JSON.stringify(packet, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(packet, null, 2));

  if (!packet.ok) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
