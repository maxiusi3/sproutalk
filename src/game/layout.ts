// Pure town map landmark layout helper (decoupled from Phaser for direct unit testing).

import { STAGE_WIDTH } from './types';

const LANDMARK_Y_WAVE = [185, 162, 152, 188, 158, 192, 150, 194, 168] as const;

export function computeLandmarkCoords(count: number): readonly { x: number; y: number }[] {
  if (count <= 0) return [];
  const marginX = 95;
  const span = STAGE_WIDTH - marginX * 2;
  return Array.from({ length: count }, (_, i) => ({
    x: count === 1 ? Math.round(STAGE_WIDTH / 2) : Math.round(marginX + (span * i) / (count - 1)),
    y: LANDMARK_Y_WAVE[i % LANDMARK_Y_WAVE.length] ?? 172,
  }));
}
