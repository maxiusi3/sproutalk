import { describe, expect, it } from 'vitest';
import type { Verdict } from '../judge/judge';
import { LevelSim } from '../level/sim';
import { XMAS_CATALOG, XMAS_TD_LEVELS } from './content';

function play(turnSeconds: number, verdictFor: (turn: number) => Verdict) {
  const sim = new LevelSim(XMAS_TD_LEVELS[0], XMAS_CATALOG);
  for (let turn = 0; turn < 1000 && !sim.ended; turn++) {
    sim.advance(turnSeconds);
    if (!sim.ended) sim.judge(verdictFor(turn));
  }
  return sim;
}

describe('xmas TD level balance', () => {
  for (const seconds of [6, 8, 10]) {
    it(`level 103 is won with 3 stars when every line is a hit at ${seconds}s per turn`, () => {
      const sim = play(seconds, () => 'hit');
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
