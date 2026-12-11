/**
 * [INPUT]: 依赖 CanvasRenderingContext2D 与同目录 juice.ts 的实体变换类型
 * [OUTPUT]: 导出 drawContactShadow、drawRoundRectPath、drawCauldronProp、drawPartnerSprout、drawTownLandmark 与 drawForegroundSprout
 * [POS]: src/game/stage 的伙伴小芽、大锅与小镇地标插画模块，复用公共阴影与圆角路径工具
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import type { EntityJuiceTransform } from './juice';

export const STORYBOOK_INK = '#2b3438';

export interface ActorRenderResult {
  readonly subparts: number;
  readonly visualSizePx: number;
}

export function drawContactShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(30, 52, 38, 0.24)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawRoundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const cr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + cr, y);
  ctx.arcTo(x + w, y, x + w, y + h, cr);
  ctx.arcTo(x + w, y + h, x, y + h, cr);
  ctx.arcTo(x, y + h, x, y, cr);
  ctx.arcTo(x, y, x + w, y, cr);
  ctx.closePath();
}

/**
 * Draws the bubbling copper cauldron prop for Magic Shop scenes.
 */
export function drawCauldronProp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  timeSec: number,
  glowing = false,
  effect?: string,
): number {
  drawContactShadow(ctx, x, y + 28, 34, 9);
  ctx.save();
  ctx.translate(x, y);

  const isSplash = effect === 'too_many_splash';
  const brewColor = isSplash ? '#38bdf8' : glowing ? '#ffd166' : '#72efdd';

  // Copper/iron cauldron pot with specular highlight
  const potGrad = ctx.createRadialGradient(-10, -2, 4, 0, 6, 32);
  potGrad.addColorStop(0, '#5a6275');
  potGrad.addColorStop(1, '#2b303c');
  ctx.fillStyle = potGrad;
  ctx.strokeStyle = STORYBOOK_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 5, 25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rolled rim
  ctx.fillStyle = '#3f4756';
  drawRoundRectPath(ctx, -28, -17, 56, 9, 4.5);
  ctx.fill();
  ctx.stroke();

  // Glowing brew pool sitting right on top of the rim
  ctx.fillStyle = brewColor;
  ctx.strokeStyle = STORYBOOK_INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -16, 23, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (isSplash) {
    // Bold overflowing cyan-emerald foam crest & splash plumes right over the rim
    ctx.fillStyle = '#72efdd';
    ctx.strokeStyle = '#1e3a3a';
    ctx.lineWidth = 2.2;
    const foamCircles = [
      [-18, -19, 9],
      [-7, -25, 11],
      [6, -24, 10],
      [17, -18, 9],
      [0, -18, 12],
    ];
    for (const [fx, fy, fr] of foamCircles) {
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Dripping potion spill down the cauldron front
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(-16, -11);
    ctx.quadraticCurveTo(-18, 6, -12, 8);
    ctx.quadraticCurveTo(-7, 6, -8, -8);
    ctx.quadraticCurveTo(-1, 14, 5, 13);
    ctx.quadraticCurveTo(10, 12, 10, -9);
    ctx.quadraticCurveTo(17, 4, 20, -11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Animated rising brew bubbles with crisp dark outlines
  for (let i = 0; i < 4; i += 1) {
    const p = (timeSec * 0.9 + i * 0.27) % 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0.25, 1 - p * 0.85);
    ctx.fillStyle = isSplash ? '#38bdf8' : '#e0fbfc';
    ctx.strokeStyle = '#1e3a3a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(-14 + i * 9, -20 - p * 26, (isSplash ? 5.6 : 4) - p * 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  return isSplash ? 12 : 7;
}

/**
 * Draws the Partner Baby Sprout companion with veined leaves, catchlights, and optional hint aura.
 */
export function drawPartnerSprout(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  timeSec: number,
  hintActive: boolean,
  transform: EntityJuiceTransform,
  scale = 1,
): ActorRenderResult {
  const floatY = Math.sin(timeSec * 2.8) * 5 * scale;
  drawContactShadow(ctx, x, y + 36 * scale, 22 * scale, 7 * scale);

  ctx.save();
  ctx.translate(x + transform.offsetX, y + floatY + transform.offsetY);
  ctx.rotate(transform.rotationRad);
  ctx.scale(transform.scaleX * scale, transform.scaleY * scale);

  if (hintActive) {
    const pulse = 1 + Math.sin(timeSec * 4.5) * 0.09;
    // High-contrast golden-amber radiant halo visible even against sunlit cobblestone
    const aura = ctx.createRadialGradient(0, 0, 14, 0, 0, 52 * pulse);
    aura.addColorStop(0, 'rgba(253, 224, 71, 0.88)');
    aura.addColorStop(0.58, 'rgba(245, 158, 11, 0.55)');
    aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 52 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Crisp dashed warm-amber halo ring
    ctx.save();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 35 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 6 orbiting dark-outlined golden sparkles
    for (let i = 0; i < 6; i += 1) {
      const a = timeSec * 1.4 + (Math.PI * 2 * i) / 6;
      const sx = Math.cos(a) * 41 * pulse;
      const sy = Math.sin(a) * 35 * pulse;
      const r = i % 2 === 0 ? 5.5 : 4.2;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.25, -r * 0.25, r, 0);
      ctx.quadraticCurveTo(r * 0.25, r * 0.25, 0, r);
      ctx.quadraticCurveTo(-r * 0.25, r * 0.25, -r, 0);
      ctx.quadraticCurveTo(-r * 0.25, -r * 0.25, 0, -r);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  const sway = Math.sin(timeSec * 3.1) * 0.12;
  ctx.strokeStyle = STORYBOOK_INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.quadraticCurveTo(sway * 14, -29, sway * 8, -34);
  ctx.stroke();

  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.translate(sway * 8, -32);
    ctx.rotate(dir * 0.55 + sway * 0.6);
    ctx.fillStyle = dir < 0 ? '#95d5b2' : '#52b788';
    ctx.beginPath();
    ctx.ellipse(dir * 10, 0, 12, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#2d6a4f';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(dir * 16, 0);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = '#40916c';
  ctx.strokeStyle = STORYBOOK_INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 21, 18, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const grad = ctx.createRadialGradient(-7, -8, 3, 0, 2, 24);
  grad.addColorStop(0, '#b7e4c7');
  grad.addColorStop(0.7, '#74c69d');
  grad.addColorStop(1, '#40916c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 2, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 117, 143, 0.45)';
  ctx.beginPath();
  ctx.ellipse(-11, 6, 4.2, 2.8, 0, 0, Math.PI * 2);
  ctx.ellipse(11, 6, 4.2, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = STORYBOOK_INK;
  for (const ex of [-7, 7]) {
    ctx.beginPath();
    ctx.arc(ex, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 1, -1.1, 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = STORYBOOK_INK;
  }

  ctx.strokeStyle = STORYBOOK_INK;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 4, 6, 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();

  ctx.restore();
  return { subparts: 11, visualSizePx: Math.round(74 * scale) };
}

/**
 * Draws a Town Meadow landmark: dormant mossy bud vs. revived glowing botanical flower-lantern.
 */
export function drawTownLandmark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  revived: boolean,
  timeSec: number,
  index: number,
): number {
  const bob = revived ? Math.sin(timeSec * 2.3 + index * 0.7) * 3 : 0;
  drawContactShadow(ctx, x, y + 18, revived ? 18 : 13, 5.5);

  ctx.save();
  ctx.translate(x, y + bob);
  ctx.strokeStyle = STORYBOOK_INK;
  ctx.lineWidth = 2;

  if (revived) {
    const halo = ctx.createRadialGradient(0, -4, 4, 0, -4, 30);
    halo.addColorStop(0, 'rgba(255, 209, 102, 0.65)');
    halo.addColorStop(1, 'rgba(255, 209, 102, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, -4, 30, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e07a5f';
    ctx.beginPath();
    ctx.moveTo(-11, 5);
    ctx.lineTo(11, 5);
    ctx.lineTo(8, 17);
    ctx.lineTo(-8, 17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#2d6a4f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.lineTo(0, -14);
    ctx.stroke();

    ctx.strokeStyle = STORYBOOK_INK;
    ctx.lineWidth = 1.8;
    ctx.fillStyle = '#74c69d';
    ctx.beginPath();
    ctx.ellipse(-9, -6, 8, 4.5, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#52b788';
    ctx.beginPath();
    ctx.ellipse(9, -8, 8, 4.5, 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff3b0';
    for (let p = 0; p < 5; p += 1) {
      const a = (Math.PI * 2 * p) / 5 - Math.PI / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 6.5, -18 + Math.sin(a) * 6.5, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#f4a261';
    ctx.beginPath();
    ctx.arc(0, -18, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return 10;
  }

  // Dormant sleeping terracotta planter with curled unopened green sprout bud
  ctx.fillStyle = '#b97a57';
  ctx.beginPath();
  ctx.moveTo(-11, 5);
  ctx.lineTo(11, 5);
  ctx.lineTo(8, 17);
  ctx.lineTo(-8, 17);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Planter rim
  ctx.fillStyle = '#d1926e';
  drawRoundRectPath(ctx, -13, 1, 26, 5, 2.5);
  ctx.fill();
  ctx.stroke();

  // Warm soil mound
  ctx.fillStyle = '#6c584c';
  ctx.beginPath();
  ctx.ellipse(0, 1, 9, 3.5, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Curled sleeping bud peeking out of planter
  ctx.fillStyle = '#90be6d';
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.quadraticCurveTo(-6, -10, 1, -11);
  ctx.quadraticCurveTo(7, -8, 4, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  return 6;
}

/**
 * Draws a full-width mossy stone-arch brook bridge with stream and grassy banks for Grand Quest.
 */
export function drawStorybookBridgeProp(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): number {
  ctx.save();
  ctx.strokeStyle = STORYBOOK_INK;
  ctx.lineWidth = 2.2;

  // Sparkling blue storybook brook flowing beneath the bridge arch
  const waterY = height - 46;
  const waterGrad = ctx.createLinearGradient(0, waterY, 0, height);
  waterGrad.addColorStop(0, '#7dd3fc');
  waterGrad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, waterY, width, height - waterY);

  // Soft water ripple highlights
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 2;
  for (const [rx, ry, rw] of [
    [120, height - 20, 48],
    [250, height - 12, 62],
    [410, height - 22, 54],
    [640, height - 15, 58],
  ]) {
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.quadraticCurveTo(rx + rw * 0.5, ry - 4, rx + rw, ry);
    ctx.stroke();
  }

  // Soft sloping meadow banks on left and right framing the stream
  ctx.strokeStyle = STORYBOOK_INK;
  ctx.lineWidth = 2.2;
  ctx.fillStyle = '#74c69d';
  ctx.beginPath();
  ctx.moveTo(0, height - 62);
  ctx.quadraticCurveTo(110, height - 58, 175, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(width, height - 66);
  ctx.quadraticCurveTo(width - 280, height - 62, width - 420, height);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Arched stone bridge deck & parapet spanning cleanly from left bank to right bank
  const wallY = height - 86;
  const stoneGrad = ctx.createLinearGradient(0, wallY - 12, 0, height);
  stoneGrad.addColorStop(0, '#d6cfc2');
  stoneGrad.addColorStop(1, '#9c9484');
  ctx.fillStyle = stoneGrad;
  ctx.beginPath();
  ctx.moveTo(0, wallY + 18);
  ctx.quadraticCurveTo(260, wallY - 26, 565, wallY + 24);
  ctx.lineTo(540, height - 22);
  ctx.quadraticCurveTo(260, height - 74, 65, height - 20);
  ctx.lineTo(0, height - 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm timber handrail posts & curved top rail tapering naturally into the right bank
  ctx.fillStyle = '#9c6644';
  for (const [px, py] of [
    [38, wallY + 6],
    [136, wallY - 9],
    [244, wallY - 16],
    [356, wallY - 11],
    [464, wallY + 3],
    [548, wallY + 18],
  ]) {
    drawRoundRectPath(ctx, px - 5.5, py - 24, 11, 36, 3);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#b07d56';
  ctx.beginPath();
  ctx.moveTo(12, wallY - 8);
  ctx.quadraticCurveTo(260, wallY - 46, 560, wallY + 4);
  ctx.lineTo(560, wallY + 13);
  ctx.quadraticCurveTo(260, wallY - 37, 12, wallY + 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Mossy stone arch seams
  ctx.strokeStyle = 'rgba(43, 52, 56, 0.32)';
  ctx.lineWidth = 1.6;
  for (let x = 72; x < 510; x += 62) {
    ctx.beginPath();
    ctx.moveTo(x, wallY + 10);
    ctx.lineTo(x + 4, wallY + 28);
    ctx.stroke();
  }
  ctx.restore();
  return 10;
}

/**
 * Draws a foreground meadow sprout grown during a quest.
 */
export function drawForegroundSprout(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale = 1,
  timeSec = 0,
  index = 0,
): void {
  const sway = Math.sin(timeSec * 2.5 + index * 0.9) * 0.08;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.rotate(sway);

  ctx.fillStyle = 'rgba(27, 67, 50, 0.24)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 10, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#2d6a4f';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 3);
  ctx.lineTo(0, -14);
  ctx.stroke();

  ctx.strokeStyle = STORYBOOK_INK;
  ctx.lineWidth = 1.6;
  ctx.fillStyle = '#74c69d';
  ctx.beginPath();
  ctx.ellipse(-7, -14, 7.5, 4.2, -0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#52b788';
  ctx.beginPath();
  ctx.ellipse(7, -15, 7.5, 4.2, 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}
