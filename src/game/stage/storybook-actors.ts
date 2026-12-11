/**
 * [INPUT]: 依赖 CanvasRenderingContext2D、src/language/types、src/quests/types 与同目录 storybook-props、juice
 * [OUTPUT]: 导出 ResidentDrawOptions 与 drawResidentActor 分层绘本居民插画器
 * [POS]: src/game/stage 的 5 类居民与坏脾气龙插画模块，以 14+ 分层部件、暖色渐变与情绪五官呈现绘本角色
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import type { GameType } from '../../language/types';
import type { ReactionMood } from '../../quests/types';
import type { EntityJuiceTransform } from './juice';
import {
  drawContactShadow,
  drawRoundRectPath,
  STORYBOOK_INK as INK,
  type ActorRenderResult,
} from './storybook-props';

export interface ResidentDrawOptions {
  readonly x: number;
  readonly y: number;
  readonly speakerType: GameType;
  readonly mood: ReactionMood;
  readonly dragonMood?: 'grumpy' | 'hungry' | 'happy';
  readonly isRainyPostman?: boolean;
  readonly timeSec: number;
  readonly transform: EntityJuiceTransform;
  readonly scale?: number;
}

function drawExpressiveFace(
  ctx: CanvasRenderingContext2D,
  mood: ReactionMood,
  timeSec: number,
  eyeY = -26,
  mouthY = -10,
): void {
  const blinkPhase = timeSec % 4.2;
  const isBlinking = blinkPhase > 4.02;

  // Soft rosy gouache cheeks
  ctx.fillStyle = 'rgba(244, 114, 134, 0.42)';
  ctx.beginPath();
  ctx.ellipse(-18, eyeY + 9, 6.5, 4.2, 0, 0, Math.PI * 2);
  ctx.ellipse(18, eyeY + 9, 6.5, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes with catchlights
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineCap = 'round';
  if (isBlinking || mood === 'celebrate') {
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(-11, eyeY + 1, 4.8, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(11, eyeY + 1, 4.8, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  } else {
    for (const ex of [-11, 11]) {
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 4.1, 4.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 1.3, eyeY - 1.6, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;
    }
  }

  // Eyebrows
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  if (mood === 'funny_misunderstanding') {
    ctx.moveTo(-17, eyeY - 10);
    ctx.quadraticCurveTo(-11, eyeY - 14, -5, eyeY - 8);
    ctx.moveTo(5, eyeY - 7);
    ctx.quadraticCurveTo(11, eyeY - 13, 17, eyeY - 11);
  } else if (mood === 'curious' || mood === 'confused') {
    ctx.moveTo(-16, eyeY - 9);
    ctx.lineTo(-6, eyeY - 11);
    ctx.moveTo(6, eyeY - 11);
    ctx.lineTo(16, eyeY - 8);
  } else {
    ctx.moveTo(-16, eyeY - 9);
    ctx.quadraticCurveTo(-11, eyeY - 12, -6, eyeY - 9);
    ctx.moveTo(6, eyeY - 9);
    ctx.quadraticCurveTo(11, eyeY - 12, 16, eyeY - 9);
  }
  ctx.stroke();

  // Mouth
  ctx.lineWidth = 2.8;
  if (mood === 'celebrate' || mood === 'happy') {
    ctx.fillStyle = '#e76f51';
    ctx.beginPath();
    ctx.arc(0, mouthY - 2, 9.5, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'funny_misunderstanding') {
    ctx.fillStyle = '#5c2b29';
    ctx.beginPath();
    ctx.ellipse(0, mouthY + 1, 6.5, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'curious' || mood === 'confused') {
    ctx.beginPath();
    ctx.arc(0, mouthY + 1, 4.2, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, mouthY - 4, 8, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }
}

function drawDragonActor(
  ctx: CanvasRenderingContext2D,
  mood: ReactionMood,
  dragonMood: 'grumpy' | 'hungry' | 'happy',
  timeSec: number,
): ActorRenderResult {
  const happy = mood === 'celebrate' || dragonMood === 'happy';
  const hungry = !happy && dragonMood === 'hungry';
  const bodyTop = happy ? '#76c893' : hungry ? '#f4a261' : '#e76f51';
  const bodyBot = happy ? '#34a0a4' : hungry ? '#e07a5f' : '#c8553d';
  const wingFlap = Math.sin(timeSec * (happy ? 6 : 2.6)) * 0.16;

  // Tail with leaf-spade tip
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.fillStyle = bodyBot;
  ctx.beginPath();
  ctx.moveTo(24, 24);
  ctx.quadraticCurveTo(54, 22, 58, 4 + Math.sin(timeSec * 3) * 4);
  ctx.quadraticCurveTo(48, 34, 20, 34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Scalloped wings
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.translate(dir * 26, 2);
    ctx.rotate(dir * (0.28 + wingFlap));
    ctx.fillStyle = happy ? '#99d98c' : '#f4c95d';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(dir * 26, -24, dir * 32, -4);
    ctx.quadraticCurveTo(dir * 20, 4, dir * 24, 14);
    ctx.quadraticCurveTo(dir * 10, 12, 0, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Plump torso + ribbed cream belly
  const bodyGrad = ctx.createRadialGradient(-8, -4, 6, 0, 14, 42);
  bodyGrad.addColorStop(0, bodyTop);
  bodyGrad.addColorStop(1, bodyBot);
  ctx.fillStyle = bodyGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(0, 16, 30, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.ellipse(0, 20, 18, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(180, 128, 72, 0.55)';
  ctx.lineWidth = 1.6;
  for (const ry of [12, 19, 26]) {
    ctx.beginPath();
    ctx.moveTo(-13, ry);
    ctx.quadraticCurveTo(0, ry + 3, 13, ry);
    ctx.stroke();
  }

  // Curved amber horns
  ctx.fillStyle = '#f4c95d';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * 16, -44);
    ctx.quadraticCurveTo(dir * 30, -64, dir * 24, -68);
    ctx.quadraticCurveTo(dir * 12, -56, dir * 8, -46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Head + rounded snout
  const headGrad = ctx.createRadialGradient(-10, -38, 5, 0, -24, 34);
  headGrad.addColorStop(0, bodyTop);
  headGrad.addColorStop(1, bodyBot);
  ctx.fillStyle = headGrad;
  drawRoundRectPath(ctx, -28, -50, 56, 46, 22);
  ctx.fill();
  ctx.stroke();

  // Snout highlight & nostrils
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.beginPath();
  ctx.ellipse(-10, -40, 11, 5, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Dragon eyes + nostrils + mouth
  ctx.fillStyle = INK;
  for (const ex of [-12, 12]) {
    ctx.beginPath();
    ctx.arc(ex, -31, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 1.3, -32.6, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
  }
  ctx.beginPath();
  ctx.arc(-5, -20, 2, 0, Math.PI * 2);
  ctx.arc(5, -20, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  if (happy) {
    ctx.beginPath();
    ctx.moveTo(-18, -38);
    ctx.quadraticCurveTo(-12, -43, -6, -38);
    ctx.moveTo(6, -38);
    ctx.quadraticCurveTo(12, -43, 18, -38);
    ctx.stroke();
    ctx.fillStyle = '#ffe5ec';
    ctx.beginPath();
    ctx.arc(0, -14, 11, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hungry) {
    ctx.fillStyle = '#5c2b29';
    ctx.beginPath();
    ctx.ellipse(0, -12, 8.5, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-19, -40);
    ctx.lineTo(-6, -35);
    ctx.moveTo(19, -40);
    ctx.lineTo(6, -35);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -8, 10, 1.15 * Math.PI, 1.85 * Math.PI);
    ctx.stroke();
  }

  return { subparts: 15, visualSizePx: 112 };
}

function drawHumanoidResident(
  ctx: CanvasRenderingContext2D,
  speakerType: GameType,
  mood: ReactionMood,
  isRainyPostman: boolean,
  timeSec: number,
): ActorRenderResult {
  const palette =
    speakerType === 'lost_and_found'
      ? { coat: '#e9a93a', coatDark: '#c9821e', trim: '#2a9d8f', skin: '#ffe3c4', hair: '#6d4c3d' }
      : speakerType === 'magic_shop'
        ? { coat: '#5e548e', coatDark: '#3c3168', trim: '#ffd166', skin: '#fce1cb', hair: '#e8e8f2' }
        : speakerType === 'who_am_i'
          ? { coat: '#40916c', coatDark: '#2d6a4f', trim: '#f4a261', skin: '#ffe4c8', hair: '#5c4033' }
          : isRainyPostman
            ? { coat: '#3b82c4', coatDark: '#265c91', trim: '#ffd166', skin: '#ffe3c4', hair: '#6b4f3a' }
            : { coat: '#f28482', coatDark: '#d65d5a', trim: '#fffbeb', skin: '#ffe4c8', hair: '#7f4f24' };

  // Boots / shoes peeking under cloak
  ctx.fillStyle = '#4a3728';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(-12, 41, 9, 5.5, 0, 0, Math.PI * 2);
  ctx.ellipse(12, 41, 9, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Layered cloak / tunic torso
  const coatGrad = ctx.createLinearGradient(-26, -6, 26, 40);
  coatGrad.addColorStop(0, palette.coat);
  coatGrad.addColorStop(1, palette.coatDark);
  ctx.fillStyle = coatGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-22, -2);
  ctx.quadraticCurveTo(-30, 22, -26, 39);
  ctx.lineTo(26, 39);
  ctx.quadraticCurveTo(30, 22, 22, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Apron / scarf / satchel details by role
  if (speakerType === 'lost_and_found') {
    // Cream shirt triangle + diagonal leather satchel strap
    ctx.fillStyle = '#fff8eb';
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.lineTo(0, 14);
    ctx.lineTo(10, -2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6f4518';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-18, -1);
    ctx.lineTo(20, 32);
    ctx.stroke();
    // Brass magnifying glass prop
    ctx.save();
    ctx.translate(33, 14 + Math.sin(timeSec * 3) * 2);
    ctx.strokeStyle = '#8d5b2d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(0, 20);
    ctx.stroke();
    ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.strokeStyle = '#d4a338';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -3, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (speakerType === 'magic_shop') {
    // Golden robe trim + wand with glowing star
    ctx.strokeStyle = palette.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 38);
    ctx.stroke();
    ctx.save();
    ctx.translate(33, 8 + Math.sin(timeSec * 3.5) * 3);
    ctx.rotate(0.24);
    ctx.strokeStyle = '#7f4f24';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.lineTo(0, -6);
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -10, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (speakerType === 'lend_a_hand') {
    // Cozy white baker apron or postman satchel badge
    ctx.fillStyle = '#fffdf7';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    drawRoundRectPath(ctx, -16, 4, 32, 34, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = palette.trim;
    ctx.beginPath();
    ctx.ellipse(0, 2, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Explorer scarf + brass binoculars
    ctx.fillStyle = '#f4a261';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    drawRoundRectPath(ctx, -18, -3, 36, 11, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d4a338';
    ctx.beginPath();
    ctx.arc(-7, 15, 6.5, 0, Math.PI * 2);
    ctx.arc(7, 15, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Ears
  ctx.fillStyle = palette.skin;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(-27, -24, 6.5, 0, Math.PI * 2);
  ctx.arc(27, -24, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Head with warm gouache gradient
  const headGrad = ctx.createRadialGradient(-9, -36, 4, 0, -24, 30);
  headGrad.addColorStop(0, '#fff2df');
  headGrad.addColorStop(1, palette.skin);
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.arc(0, -24, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hair fringe / wizard beard
  ctx.fillStyle = palette.hair;
  ctx.beginPath();
  ctx.arc(0, -32, 26, Math.PI * 1.05, Math.PI * 1.95);
  ctx.quadraticCurveTo(10, -40, 0, -43);
  ctx.quadraticCurveTo(-12, -40, -25, -34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (speakerType === 'magic_shop') {
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(-16, -6);
    ctx.quadraticCurveTo(0, 14, 16, -6);
    ctx.quadraticCurveTo(0, -1, -16, -6);
    ctx.fill();
    ctx.stroke();
  }

  // Expressive face
  drawExpressiveFace(ctx, mood, timeSec, -24, -10);

  // Signature headgear
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  if (speakerType === 'magic_shop') {
    ctx.fillStyle = '#4c3f91';
    ctx.beginPath();
    ctx.moveTo(-34, -44);
    ctx.quadraticCurveTo(0, -52, 34, -44);
    ctx.quadraticCurveTo(0, -38, -34, -44);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-21, -45);
    ctx.quadraticCurveTo(-6, -82, 8, -86);
    ctx.quadraticCurveTo(16, -64, 22, -45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gold hat band & star
    ctx.fillStyle = '#ffd166';
    drawRoundRectPath(ctx, -18, -51, 36, 6, 3);
    ctx.fill();
    ctx.stroke();
  } else if (speakerType === 'lend_a_hand' && !isRainyPostman) {
    // Puffy chef toque
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-13, -58, 12, 0, Math.PI * 2);
    ctx.arc(0, -64, 14, 0, Math.PI * 2);
    ctx.arc(13, -58, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawRoundRectPath(ctx, -20, -56, 40, 13, 4);
    ctx.fill();
    ctx.stroke();
  } else if (speakerType === 'lend_a_hand' && isRainyPostman) {
    // Sky-blue postman cap
    ctx.fillStyle = '#2b6cb0';
    ctx.beginPath();
    ctx.arc(0, -45, 24, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1e3a5f';
    ctx.beginPath();
    ctx.ellipse(6, -45, 24, 5.5, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (speakerType === 'lost_and_found') {
    // Warm sage beret
    ctx.fillStyle = '#2a9d8f';
    ctx.beginPath();
    ctx.ellipse(-2, -49, 27, 11, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(-2, -60, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // Explorer sunhat + leaf feather
    ctx.fillStyle = '#d4a373';
    ctx.beginPath();
    ctx.ellipse(0, -44, 34, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -45, 21, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#52b788';
    ctx.beginPath();
    ctx.ellipse(18, -56, 10, 4.5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  return { subparts: 14, visualSizePx: 118 };
}

/**
 * Draws the current resident character (or Grumpy/Happy Dragon) with contact shadow & juice transform.
 */
export function drawResidentActor(
  ctx: CanvasRenderingContext2D,
  opts: ResidentDrawOptions,
): ActorRenderResult {
  const s = opts.scale ?? 1;
  drawContactShadow(ctx, opts.x, opts.y + 44 * s, 38 * s, 10 * s);

  ctx.save();
  ctx.translate(opts.x + opts.transform.offsetX, opts.y + opts.transform.offsetY);
  ctx.rotate(opts.transform.rotationRad);
  ctx.scale(opts.transform.scaleX * s, opts.transform.scaleY * s);

  const res =
    opts.speakerType === 'grand_quest'
      ? drawDragonActor(ctx, opts.mood, opts.dragonMood ?? 'grumpy', opts.timeSec)
      : drawHumanoidResident(
          ctx,
          opts.speakerType,
          opts.mood,
          Boolean(opts.isRainyPostman),
          opts.timeSec,
        );

  ctx.restore();
  return { subparts: res.subparts, visualSizePx: Math.round(res.visualSizePx * s) };
}
