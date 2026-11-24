import { describe, expect, it } from 'vitest';
import {
  DEFENSE_WAVES,
  XMAS_DEFENSE_WAYPOINTS,
  XMAS_PEDESTALS,
  XmasDefenseSim,
  sampleDefensePath,
} from './defense-sim';

describe('XmasDefenseSim', () => {
  it('traces a smooth bounded S-curve winding path and places 6 pedestals in the battlefield', () => {
    expect(XMAS_DEFENSE_WAYPOINTS.length).toBeGreaterThanOrEqual(8);
    expect(XMAS_PEDESTALS).toHaveLength(6);
    const start = sampleDefensePath(0);
    const mid = sampleDefensePath(0.5);
    const end = sampleDefensePath(1);
    expect(start.x).toBeGreaterThan(end.x);
    expect(mid.y).toBeGreaterThan(start.y);
    for (const p of XMAS_PEDESTALS) {
      expect(p.x).toBeGreaterThan(150);
      expect(p.x).toBeLessThan(950);
      expect(p.y).toBeGreaterThan(150);
      expect(p.y).toBeLessThan(410);
    }
  });

  it('never wins before all 16 song lines are completed even if the path is completely empty', () => {
    const sim = new XmasDefenseSim();
    for (let line = 0; line < sim.totalLines - 1; line++) {
      sim.judge('hit');
      for (let t = 0; t < 40 && !sim.ended; t++) sim.advance(0.5);
    }
    expect(sim.completedLines).toBe(sim.totalLines - 1);
    expect(sim.phase).not.toBe('won');

    // Finishing the final line unlocks victory once remaining enemies & spawns clear
    sim.judge('hit');
    expect(sim.allSongsCompleted).toBe(true);
    for (let t = 0; t < 200 && !sim.ended; t++) sim.advance(0.5);
    expect(sim.phase).toBe('won');
    expect(sim.stars).toBe(3);
  });

  it('supports clicking a pedestal to build and upgrade Lv.1 -> Lv.2 -> Lv.3 towers and triggers chorus waves every 4 lines', () => {
    const sim = new XmasDefenseSim();
    sim.selectPedestal(2);
    sim.judge('hit');
    expect(sim.towers).toHaveLength(1);
    expect(sim.towers[0]).toMatchObject({ pedestalId: 2, kind: 'bell', level: 1 });

    sim.judge('hit');
    expect(sim.towers[0].level).toBe(2);

    const e3 = sim.judge('hit');
    expect(sim.towers[0].level).toBe(3);
    expect(e3.some((e) => e.type === 'towerUpgraded')).toBe(true);

    // Line 4 fires a stanza chorus wave; maxed pedestal 2 smart-auto builds on another pedestal
    const e4 = sim.judge('hit');
    expect(e4.some((e) => e.type === 'chorusWave' && !e.grand)).toBe(true);
    expect(sim.towers).toHaveLength(2);
  });

  it('switches from Jingle Bells (bell) to We Wish You a Merry Christmas (gift) after line 8', () => {
    const sim = new XmasDefenseSim();
    for (let i = 0; i < 7; i++) sim.judge('hit');
    expect(sim.currentLine.songId).toBe('jingle');
    const transition = sim.judge('hit');
    expect(transition.some((e) => e.type === 'songChanged' && e.songId === 'wish' && e.tower === 'gift')).toBe(true);
    expect(sim.currentLine.songId).toBe('wish');
  });

  it('keeps Bell splash breaking Frost mist shields and Gift slow chilling targets', () => {
    const sim = new XmasDefenseSim();
    // Build bell on pedestal 0 (near upper bend)
    sim.selectPedestal(0);
    sim.judge('hit');
    // Fast-forward to line 2 wave (spawns frost at t <= 17)
    sim.judge('hit');
    sim.advance(0.6);
    const frost = sim.enemies.find((e) => e.def.kind === 'frost');
    expect(frost?.mistShield).toBe(true);
    for (let s = 0; s < 30; s++) {
      const evs = sim.advance(0.25);
      if (evs.some((e) => e.type === 'shot' && e.shieldBroken)) break;
    }
    expect(frost?.mistShield).toBe(false);
    expect(DEFENSE_WAVES).toHaveLength(16);
  });

  it('enters correction after 3 consecutive misses without immediately losing, and loses when silence lets 5 enemies breach', () => {
    const missSim = new XmasDefenseSim();
    missSim.judge('miss');
    missSim.judge('miss');
    const c = missSim.judge('miss');
    expect(missSim.phase).toBe('correcting');
    expect(c.some((e) => e.type === 'correctionStarted')).toBe(true);

    const silentSim = new XmasDefenseSim();
    for (let i = 0; i < 40 && !silentSim.ended; i++) {
      silentSim.advance(3);
      if (!silentSim.ended) silentSim.judge('silence');
    }
    expect(silentSim.phase).toBe('lost');
    expect(silentSim.lives).toBe(0);
  });
});
