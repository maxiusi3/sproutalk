import { describe, expect, it } from 'vitest';
import type { Verdict } from '../judge/judge';
import { XmasDefenseSim } from './defense-sim';

function play(turnSeconds: number, verdictFor: (turn: number) => Verdict) {
  const sim = new XmasDefenseSim();
  for (let turn = 0; turn < 1000 && !sim.ended; turn++) {
    sim.advance(turnSeconds);
    if (!sim.ended) sim.judge(verdictFor(turn));
  }
  return sim;
}

describe('xmas winding-path defense balance', () => {
  for (const seconds of [4, 6, 8, 10]) {
    it(`level 103 wins with 3 stars across all 16 lines at ${seconds}s per turn`, () => {
      const sim = play(seconds, () => 'hit');
      expect(sim.completedLines).toBe(16);
      expect(sim.phase).toBe('won');
      expect(sim.stars).toBe(3);
    });
  }

  it('level 103 is lost when the player stays silent', () => {
    expect(play(8, () => 'silence').phase).toBe('lost');
  });

  it('level 103 is lost when the player misses every line', () => {
    expect(play(8, () => 'miss').phase).toBe('lost');
  });
});
