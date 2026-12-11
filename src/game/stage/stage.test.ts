import { describe, expect, it } from 'vitest';
import { createStageFxPool } from './fx-pool';
import { createStageJuice } from './juice';
import { synthesizePaperPixels } from './paper-texture';

describe('Storybook Canvas2D Stage Subsystems', () => {
  it('synthesizes deterministic warm watercolor paper pixels', () => {
    const a = synthesizePaperPixels(32, 32, { seed: 42 });
    const b = synthesizePaperPixels(32, 32, { seed: 42 });
    expect(a.length).toBe(32 * 32 * 4);
    expect(a).toEqual(b);

    // Warm parchment tone: R >= G >= B and full alpha
    expect(a[0]).toBeGreaterThanOrEqual(a[1]);
    expect(a[1]).toBeGreaterThanOrEqual(a[2]);
    expect(a[3]).toBe(255);
  });

  it('scales bounce and wobble amplitudes safely under reducedMotion', () => {
    const full = createStageJuice(false);
    const reduced = createStageJuice(true);

    full.triggerBounce('resident', 1, 0.6);
    reduced.triggerBounce('resident', 1, 0.6);
    full.step(0.14);
    reduced.step(0.14);

    const tFull = full.getTransform('resident');
    const tReduced = reduced.getTransform('resident');
    expect(Math.abs(tReduced.offsetY)).toBeLessThan(Math.abs(tFull.offsetY));

    full.triggerWarmFlash(0.28, 0.4);
    reduced.triggerWarmFlash(0.28, 0.4);
    expect(reduced.getWarmFlashAlpha()).toBeLessThanOrEqual(0.1);
  });

  it('pools sparkles, petals, cauldron effects, and weather with bounded allocation', () => {
    const pool = createStageFxPool(64, 6);
    pool.emitSparkles(120, 120, '#ffd166', 14);
    expect(pool.activeCount()).toBeGreaterThan(0);

    pool.emitCauldron(480, 170, 'too_many_splash');
    pool.emitCauldron(480, 170, 'wrong_ingredient_poof');
    pool.emitCauldron(480, 170, 'sparkle_success');
    expect(pool.activeCount()).toBeLessThanOrEqual(70);

    pool.setWeather('rain');
    for (let i = 0; i < 15; i += 1) {
      pool.step(0.05, 960, 270);
    }
    expect(pool.activeCount()).toBeGreaterThan(0);

    pool.clear();
    expect(pool.activeCount()).toBe(0);
  });
});
