/**
 * [INPUT]: 依赖 src/content/quests、src/game/layout、src/game/types 与同目录 paper-texture、juice、fx-pool、storybook-actors
 * [OUTPUT]: 导出 createStorybookStage 与 StorybookStageHook 类型，挂载 DPR 高清 Canvas2D 绘本舞台与 ?scene=gallery 展台
 * [POS]: src/game/stage 的唯一渲染宿主，完全替代 Phaser 4 并在 window.__SPROUTALK_STAGE__ 暴露视觉度量与确定性步进
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { FIRST_DISTRICT_QUESTS } from '../../content/quests';
import type { GameType } from '../../language/types';
import { computeLandmarkCoords } from '../layout';
import {
  STAGE_HEIGHT,
  STAGE_WIDTH,
  type QuestStageState,
  type StageHandle,
  type StageState,
  type StageVisualMetrics,
  type TownStageState,
} from '../types';
import { createStageFxPool, type WeatherMode } from './fx-pool';
import { createStageJuice } from './juice';
import { createPaperTextureCanvas } from './paper-texture';
import { drawResidentActor } from './storybook-actors';
import {
  drawCauldronProp,
  drawForegroundSprout,
  drawPartnerSprout,
  drawStorybookBridgeProp,
  drawTownLandmark,
} from './storybook-props';

const GALLERY_HEIGHT = 540;

const ART_BACKDROPS: readonly { key: string; url: string }[] = [
  { key: 'town-meadow', url: './assets/art/town-meadow.webp' },
  { key: 'bg-lost-found', url: './assets/art/bg-lost-found.webp' },
  { key: 'bg-magic-shop', url: './assets/art/bg-magic-shop.webp' },
  { key: 'bg-bakery', url: './assets/art/bg-bakery.webp' },
];

export interface StorybookStageHook {
  step(dtSec: number): void;
  visualMetrics(): StageVisualMetrics;
  getMode(): StageState['mode'];
}

declare global {
  interface Window {
    __SPROUTALK_STAGE__?: StorybookStageHook;
  }
}

function backdropKeyFor(gameType: GameType): string {
  switch (gameType) {
    case 'lost_and_found':
      return 'bg-lost-found';
    case 'magic_shop':
      return 'bg-magic-shop';
    case 'lend_a_hand':
      return 'bg-bakery';
    default:
      return 'town-meadow';
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function createStorybookStage(container: HTMLElement): StageHandle {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-label', 'Sproutalk Meadow Lane Storybook Stage');
  container.innerHTML = '';
  container.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, Math.max(1, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1));
  const reducedMotion = prefersReducedMotion();

  const fx = createStageFxPool(140, 12);
  fx.setReducedMotion(reducedMotion);
  const juice = createStageJuice(reducedMotion);
  const paperCanvas = createPaperTextureCanvas({ width: 192, height: 192, seed: 1337 });
  let paperPattern: CanvasPattern | null = null;

  const images = new Map<string, HTMLImageElement>();
  const loadedKeys = new Set<string>();

  for (const asset of ART_BACKDROPS) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      loadedKeys.add(asset.key);
      renderFrame();
    };
    img.src = asset.url;
    images.set(asset.key, img);
  }

  let state: StageState = {
    mode: 'town',
    completedQuestIds: [],
    revivalRatio: 0,
    totalSprouts: 0,
  };
  let logicalW = STAGE_WIDTH;
  let logicalH = STAGE_HEIGHT;
  let timeSec = 0;
  let mistAlpha = 0.56;
  let targetMistAlpha = 0.56;
  let sunGlowAlpha = 0;
  let targetSunGlowAlpha = 0;
  let previousRevival = 0;
  let currentQuestId = '';
  let sproutPopTimer = 0;
  let destroyed = false;
  let rafId: number | null = null;
  let lastRafMs = 0;

  let lastMetrics: StageVisualMetrics = {
    backend: 'canvas2d',
    mode: 'town',
    width: logicalW,
    height: logicalH,
    dpr,
    depthLayers: 5,
    boundTextures: 1,
    heroScreenSizePx: 112,
    focalSubjectSizePx: 112,
    actorSubparts: 14,
    rawPrimitiveActors: 0,
    reducedMotion,
    activeParticles: 0,
    frameTimeSec: 0,
  };

  function syncCanvasSize(nextH: number): void {
    logicalW = STAGE_WIDTH;
    logicalH = nextH;
    const pxW = Math.round(logicalW * dpr);
    const pxH = Math.round(logicalH * dpr);
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }
  }

  function drawCoverBackdrop(c: CanvasRenderingContext2D, key: string): void {
    const img = images.get(key);
    if (img && loadedKeys.has(key) && img.naturalWidth > 0 && img.naturalHeight > 0) {
      const scale = Math.max(logicalW / img.naturalWidth, logicalH / img.naturalHeight);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      c.drawImage(img, (logicalW - drawW) * 0.5, (logicalH - drawH) * 0.5, drawW, drawH);
      return;
    }

    // Painted storybook meadow fallback while WebP streams in
    const sky = c.createLinearGradient(0, 0, 0, logicalH);
    sky.addColorStop(0, '#c8e6c9');
    sky.addColorStop(0.58, '#edf5e4');
    sky.addColorStop(1, '#b7dfb9');
    c.fillStyle = sky;
    c.fillRect(0, 0, logicalW, logicalH);

    c.fillStyle = '#95d5b2';
    c.beginPath();
    c.ellipse(logicalW * 0.25, logicalH * 0.98, logicalW * 0.42, logicalH * 0.42, 0, Math.PI, Math.PI * 2);
    c.ellipse(logicalW * 0.78, logicalH * 1.02, logicalW * 0.46, logicalH * 0.48, 0, Math.PI, Math.PI * 2);
    c.fill();
  }

  function drawPaperOverlayAndVignette(c: CanvasRenderingContext2D, grainAlpha = 0.14): void {
    if (paperCanvas) {
      if (!paperPattern) {
        paperPattern = c.createPattern(paperCanvas, 'repeat');
      }
      if (paperPattern) {
        c.save();
        c.globalAlpha = grainAlpha;
        c.globalCompositeOperation = 'multiply';
        c.fillStyle = paperPattern;
        c.fillRect(0, 0, logicalW, logicalH);
        c.restore();
      }
    }

    // Gentle storybook page vignette
    const vig = c.createRadialGradient(
      logicalW * 0.5,
      logicalH * 0.5,
      Math.min(logicalW, logicalH) * 0.32,
      logicalW * 0.5,
      logicalH * 0.5,
      Math.max(logicalW, logicalH) * 0.65,
    );
    vig.addColorStop(0, 'rgba(255, 252, 240, 0)');
    vig.addColorStop(1, 'rgba(42, 58, 44, 0.16)');
    c.fillStyle = vig;
    c.fillRect(0, 0, logicalW, logicalH);
  }

  function renderTown(c: CanvasRenderingContext2D, town: TownStageState): { subparts: number; focalPx: number } {
    // Layer 1: Storybook meadow backdrop
    drawCoverBackdrop(c, 'town-meadow');

    // Layer 2: Soft dormant mist clearing with revival ratio
    if (mistAlpha > 0.01) {
      c.fillStyle = `rgba(217, 222, 213, ${mistAlpha.toFixed(3)})`;
      c.fillRect(0, 0, logicalW, logicalH);
    }

    // Layer 3 & 4: 9 Meadow Lane botanical landmarks
    const completedSet = new Set(town.completedQuestIds);
    const coords = computeLandmarkCoords(FIRST_DISTRICT_QUESTS.length);
    let totalSubparts = 0;
    for (let i = 0; i < FIRST_DISTRICT_QUESTS.length; i += 1) {
      const quest = FIRST_DISTRICT_QUESTS[i];
      const pt = coords[i];
      if (!pt) continue;
      totalSubparts += drawTownLandmark(c, pt.x, pt.y, completedSet.has(quest.questId), timeSec, i);
    }

    // Partner Baby Sprout welcoming visitors on a clear meadow foreground spot (zero landmark collision)
    const buddy = drawPartnerSprout(
      c,
      288,
      logicalH - 44,
      timeSec,
      town.revivalRatio > 0,
      juice.getTransform('partner', 1.1),
      0.86,
    );
    totalSubparts += buddy.subparts;

    // Layer 5: Petals / ambient motes + paper grain overlay
    fx.render(c);
    drawPaperOverlayAndVignette(c, 0.13);

    return { subparts: totalSubparts, focalPx: Math.max(64, buddy.visualSizePx) };
  }

  function renderQuest(c: CanvasRenderingContext2D, quest: QuestStageState): { subparts: number; focalPx: number } {
    const texKey = backdropKeyFor(
      quest.speakerType === 'magic_shop' && quest.gameType === 'grand_quest' ? 'magic_shop' : quest.gameType,
    );

    // Layer 1: Quest backdrop
    drawCoverBackdrop(c, texKey);

    // Layer 2: Atmospheric mist + victory warm sunbeam
    if (mistAlpha > 0.01) {
      c.fillStyle = `rgba(217, 222, 213, ${mistAlpha.toFixed(3)})`;
      c.fillRect(0, 0, logicalW, logicalH);
    }
    if (sunGlowAlpha > 0.01) {
      const sun = c.createRadialGradient(logicalW * 0.28, 36, 12, logicalW * 0.28, 36, 220);
      sun.addColorStop(0, `rgba(255, 224, 122, ${(sunGlowAlpha * 1.15).toFixed(3)})`);
      sun.addColorStop(1, 'rgba(255, 209, 102, 0)');
      c.fillStyle = sun;
      c.fillRect(0, 0, logicalW, logicalH);
    }

    // Layer 3: Grounded mid-ground meadow strip & role props
    const groundGrad = c.createLinearGradient(0, logicalH - 54, 0, logicalH);
    groundGrad.addColorStop(0, 'rgba(64, 145, 108, 0)');
    groundGrad.addColorStop(1, 'rgba(45, 106, 79, 0.26)');
    c.fillStyle = groundGrad;
    c.fillRect(0, logicalH - 54, logicalW, 54);

    let totalSubparts = 0;
    if (quest.gameType === 'grand_quest' && quest.speakerType === 'grand_quest') {
      totalSubparts += drawStorybookBridgeProp(c, logicalW, logicalH);
    }
    if (quest.speakerType === 'magic_shop') {
      const cauldronFx =
        quest.viewState.gameType === 'magic_shop' ? quest.viewState.lastCauldronEffect : undefined;
      totalSubparts += drawCauldronProp(
        c,
        logicalW * 0.5,
        190,
        timeSec,
        cauldronFx === 'sparkle_success',
        cauldronFx,
      );
    }

    // Layer 4: Multi-part storybook Resident & Partner Baby Sprout
    const dragonMood = quest.viewState.gameType === 'grand_quest' ? quest.viewState.dragonMood : undefined;
    const isRainyPostman =
      quest.viewState.gameType === 'lend_a_hand' && quest.viewState.need === 'nature:rain';

    const resident = drawResidentActor(c, {
      x: 224,
      y: 178,
      speakerType: quest.speakerType,
      mood: quest.mood,
      dragonMood,
      isRainyPostman,
      timeSec,
      transform: juice.getTransform('resident', 0),
      scale: 1.05,
    });
    totalSubparts += resident.subparts;

    const partner = drawPartnerSprout(
      c,
      logicalW - 148,
      166,
      timeSec,
      quest.hintLevel >= 1 && !quest.completed,
      juice.getTransform('partner', 1.7),
      1,
    );
    totalSubparts += partner.subparts;

    // Foreground grown sprouts along the mossy meadow bank (kept off the stone bridge in Grand Quest)
    const visibleSprouts = Math.min(12, quest.totalSprouts);
    const sproutStartX = quest.gameType === 'grand_quest' && quest.speakerType === 'grand_quest' ? 580 : 326;
    for (let i = 0; i < visibleSprouts; i += 1) {
      const sx = sproutStartX + i * 30;
      const isLatest = i === visibleSprouts - 1 && sproutPopTimer > 0;
      const popScale = isLatest ? 1 + Math.sin((1 - sproutPopTimer / 0.45) * Math.PI) * 0.28 : 1;
      drawForegroundSprout(c, sx, logicalH - 20, popScale, timeSec, i);
    }

    // Layer 5: Weather, cauldron/misunderstanding/victory FX, warm flash & paper grain
    fx.render(c);
    const flashAlpha = juice.getWarmFlashAlpha();
    if (flashAlpha > 0.005) {
      c.fillStyle = `rgba(255, 232, 163, ${flashAlpha.toFixed(3)})`;
      c.fillRect(0, 0, logicalW, logicalH);
    }
    drawPaperOverlayAndVignette(c, 0.14);

    return { subparts: totalSubparts, focalPx: resident.visualSizePx };
  }

  function renderGallery(c: CanvasRenderingContext2D): { subparts: number; focalPx: number } {
    // Layer 1: Warm storybook cream parchment studio backdrop
    const bg = c.createLinearGradient(0, 0, 0, logicalH);
    bg.addColorStop(0, '#fbf6e9');
    bg.addColorStop(1, '#efe5cc');
    c.fillStyle = bg;
    c.fillRect(0, 0, logicalW, logicalH);

    // Header banner
    c.fillStyle = '#2b3438';
    c.font = '800 22px "Nunito", "Quicksand", system-ui, sans-serif';
    c.textAlign = 'left';
    c.fillText('Sproutalk · Meadow Lane Storybook Asset Gallery', 32, 42);
    c.fillStyle = '#52606d';
    c.font = '600 13px "Nunito", "Quicksand", system-ui, sans-serif';
    c.fillText('Multi-part Gouache Actors · Props · Botanical Landmarks · Procedural Watercolor Grain', 32, 64);

    const drawPedestal = (x: number, y: number, w: number, h: number, caption: string): void => {
      c.save();
      c.fillStyle = 'rgba(255, 253, 247, 0.88)';
      c.strokeStyle = '#cfe1c6';
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(x - w * 0.5, y - h * 0.5, w, h, 16);
      c.fill();
      c.stroke();

      c.fillStyle = '#2b3438';
      c.font = '700 13px "Nunito", "Quicksand", system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillText(caption, x, y + h * 0.5 - 12);
      c.restore();
    };

    const neutral = { offsetX: 0, offsetY: 0, scaleX: 1, scaleY: 1, rotationRad: 0 };
    let totalSubparts = 0;

    // Row 1: Five Quest Residents
    const row1: readonly {
      label: string;
      type: GameType;
      mood: QuestStageState['mood'];
      dragonMood?: 'grumpy' | 'hungry' | 'happy';
      rainy?: boolean;
    }[] = [
      { label: 'Lost & Found Keeper', type: 'lost_and_found', mood: 'happy' },
      { label: 'Magic Shop Wizard', type: 'magic_shop', mood: 'celebrate' },
      { label: 'Baker (Funny Mood)', type: 'lend_a_hand', mood: 'funny_misunderstanding' },
      { label: 'Who Am I Explorer', type: 'who_am_i', mood: 'curious' },
      { label: 'Grand Quest Dragon', type: 'grand_quest', mood: 'celebrate', dragonMood: 'happy' },
    ];

    let maxHeroPx = 0;
    for (let i = 0; i < row1.length; i += 1) {
      const item = row1[i];
      const cx = 112 + i * 184;
      const cy = 186;
      drawPedestal(cx, cy, 168, 198, item.label);
      const res = drawResidentActor(c, {
        x: cx,
        y: cy + 16,
        speakerType: item.type,
        mood: item.mood,
        dragonMood: item.dragonMood,
        isRainyPostman: item.rainy,
        timeSec,
        transform: neutral,
        scale: 0.92,
      });
      totalSubparts += res.subparts;
      maxHeroPx = Math.max(maxHeroPx, res.visualSizePx);
    }

    // Row 2: Partner, Cauldron, Postman, Landmarks, Sprouts
    const row2Y = 408;
    drawPedestal(112, row2Y, 168, 192, 'Baby Sprout (Hint)');
    totalSubparts += drawPartnerSprout(c, 112, row2Y - 4, timeSec, true, neutral, 1.05).subparts;

    drawPedestal(296, row2Y, 168, 192, 'Magic Cauldron');
    totalSubparts += drawCauldronProp(c, 296, row2Y + 8, timeSec, true);

    drawPedestal(480, row2Y, 168, 192, 'Rainy Postman');
    totalSubparts += drawResidentActor(c, {
      x: 480,
      y: row2Y + 14,
      speakerType: 'lend_a_hand',
      mood: 'neutral',
      isRainyPostman: true,
      timeSec,
      transform: neutral,
      scale: 0.88,
    }).subparts;

    drawPedestal(664, row2Y, 168, 192, 'Town Landmarks');
    totalSubparts += drawTownLandmark(c, 632, row2Y + 4, false, timeSec, 0);
    totalSubparts += drawTownLandmark(c, 696, row2Y + 4, true, timeSec, 1);

    drawPedestal(848, row2Y, 168, 192, 'Meadow Sprouts');
    for (let s = 0; s < 3; s += 1) {
      drawForegroundSprout(c, 816 + s * 32, row2Y + 14, 1.25, timeSec, s);
    }
    totalSubparts += 6;

    fx.render(c);
    drawPaperOverlayAndVignette(c, 0.16);
    return { subparts: totalSubparts, focalPx: maxHeroPx };
  }

  function renderFrame(): void {
    if (!ctx || destroyed) return;
    syncCanvasSize(state.mode === 'gallery' ? GALLERY_HEIGHT : STAGE_HEIGHT);

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, logicalW, logicalH);

    let result: { subparts: number; focalPx: number };
    if (state.mode === 'gallery') {
      result = renderGallery(ctx);
    } else if (state.mode === 'town') {
      result = renderTown(ctx, state);
    } else {
      result = renderQuest(ctx, state);
    }
    ctx.restore();

    lastMetrics = {
      backend: 'canvas2d',
      mode: state.mode,
      width: logicalW,
      height: logicalH,
      dpr,
      depthLayers: 5,
      boundTextures: loadedKeys.size + (paperCanvas ? 1 : 0),
      heroScreenSizePx: result.focalPx,
      focalSubjectSizePx: result.focalPx,
      actorSubparts: result.subparts,
      rawPrimitiveActors: 0,
      reducedMotion,
      activeParticles: fx.activeCount(),
      frameTimeSec: Number(timeSec.toFixed(3)),
    };
  }

  function step(dtSec: number): void {
    const dt = Math.max(0, Math.min(0.2, dtSec));
    timeSec += dt;
    mistAlpha += (targetMistAlpha - mistAlpha) * Math.min(1, dt * 5);
    sunGlowAlpha += (targetSunGlowAlpha - sunGlowAlpha) * Math.min(1, dt * 4);
    if (sproutPopTimer > 0) {
      sproutPopTimer = Math.max(0, sproutPopTimer - dt);
    }
    juice.step(dt);
    fx.step(dt, logicalW, logicalH);
    renderFrame();
  }

  function updateState(next: StageState): void {
    const modeChanged = next.mode !== state.mode;
    state = next;
    container.dataset.stageMode = next.mode;

    if (next.mode === 'gallery') {
      fx.clear();
      fx.seedAmbientMotes(STAGE_WIDTH, GALLERY_HEIGHT);
      renderFrame();
      return;
    }

    if (next.mode === 'town') {
      fx.setWeather('none');
      targetMistAlpha = Math.max(0, 0.56 * (1 - next.revivalRatio));
      targetSunGlowAlpha = next.revivalRatio >= 1 ? 0.35 : 0;
      if (modeChanged) {
        mistAlpha = targetMistAlpha;
        fx.clear();
        fx.seedAmbientMotes(STAGE_WIDTH, STAGE_HEIGHT);
      }
      if (next.revivalRatio > previousRevival) {
        fx.emitPetals(STAGE_WIDTH, STAGE_HEIGHT, 20);
        juice.triggerWarmFlash(0.22, 0.5);
      }
      previousRevival = next.revivalRatio;
      renderFrame();
      return;
    }

    // Quest mode transitions & visual juice
    const isFreshQuest = modeChanged || currentQuestId !== next.questId;
    currentQuestId = next.questId;

    targetMistAlpha = next.completed ? 0 : Math.max(0.05, 0.24 - next.totalSprouts * 0.045);
    targetSunGlowAlpha = next.completed ? 0.36 : 0;
    if (isFreshQuest) {
      mistAlpha = targetMistAlpha;
      sunGlowAlpha = targetSunGlowAlpha;
      fx.clear();
      juice.reset();
    }

    const desiredWeather: WeatherMode =
      next.viewState.gameType === 'lend_a_hand' && !next.completed
        ? next.viewState.need === 'nature:rain'
          ? 'rain'
          : next.viewState.need === 'feel:cold'
            ? 'snow'
            : 'none'
        : 'none';
    fx.setWeather(desiredWeather);

    if (!isFreshQuest) {
      if (next.mood === 'funny_misunderstanding') {
        juice.triggerWobble('resident', 1.05, 0.62);
      } else if (next.mood === 'celebrate' || next.mood === 'happy') {
        juice.triggerBounce('resident', next.mood === 'celebrate' ? 1.15 : 0.85, 0.56);
      }

      if (next.lastSproutsDelta > 0) {
        sproutPopTimer = 0.45;
        juice.triggerSquash('partner', 0.9, 0.38);
        const latestIdx = Math.min(12, next.totalSprouts) - 1;
        fx.emitSparkles(326 + Math.max(0, latestIdx) * 32, STAGE_HEIGHT - 32, '#ffd166', 10);
      }

      if (next.viewState.gameType === 'magic_shop' && next.viewState.lastCauldronEffect) {
        fx.emitCauldron(STAGE_WIDTH * 0.5, 174, next.viewState.lastCauldronEffect);
      } else if (next.viewState.gameType === 'grand_quest' && next.speakerType === 'grand_quest' && !next.completed) {
        fx.emitDragonPuff(252, 146);
      } else if (next.misunderstanding) {
        fx.emitSparkles(
          236,
          142,
          next.gameType === 'lend_a_hand' ? '#38bdf8' : '#f4a261',
          12,
        );
      }

      if (next.hintLevel >= 1 && !next.completed) {
        fx.emitSparkles(STAGE_WIDTH - 148, 162, '#fde047', 10);
      }

      if (next.completed) {
        fx.emitPetals(STAGE_WIDTH, STAGE_HEIGHT, 22);
        juice.triggerWarmFlash(0.24, 0.55);
      }
    }

    renderFrame();
  }

  function tickRaf(nowMs: number): void {
    if (destroyed) return;
    const dt = lastRafMs > 0 ? (nowMs - lastRafMs) / 1000 : 1 / 60;
    lastRafMs = nowMs;
    step(dt);
    rafId = window.requestAnimationFrame(tickRaf);
  }

  if (typeof window !== 'undefined') {
    window.__SPROUTALK_STAGE__ = {
      step,
      visualMetrics: () => lastMetrics,
      getMode: () => state.mode,
    };
    if (typeof window.requestAnimationFrame === 'function') {
      rafId = window.requestAnimationFrame(tickRaf);
    }
  }

  renderFrame();

  return {
    updateState,
    step,
    getVisualMetrics: () => lastMetrics,
    getCanvas: () => canvas,
    destroy: () => {
      destroyed = true;
      if (rafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
      if (typeof window !== 'undefined' && window.__SPROUTALK_STAGE__) {
        delete window.__SPROUTALK_STAGE__;
      }
    },
  };
}
