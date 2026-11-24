import type Phaser from 'phaser';
import { XMAS_LEVEL_ORDER, xmasKind } from '../xmas/content';
import { unlockAll } from './services';

export function isXmasLevel(id: number): boolean {
  return id >= 101;
}

export function xmasUnlocked(id: number, stars: Record<number, number>): boolean {
  if (unlockAll) return true;
  const idx = XMAS_LEVEL_ORDER.indexOf(id);
  if (idx < 0) return false;
  if (idx === 0) return true;
  return Boolean(stars[XMAS_LEVEL_ORDER[idx - 1]]);
}

export function nextXmasLevel(id: number): number | undefined {
  const idx = XMAS_LEVEL_ORDER.indexOf(id);
  if (idx < 0 || idx + 1 >= XMAS_LEVEL_ORDER.length) return undefined;
  return XMAS_LEVEL_ORDER[idx + 1];
}

export function startXmasLevel(scene: Phaser.Scene, id: number): void {
  const kind = xmasKind(id);
  if (kind === 'defense') {
    scene.scene.start('xmas-defense', { levelId: id });
  } else if (kind) {
    scene.scene.start(`xmas-${kind}`, { levelId: id });
  }
}
