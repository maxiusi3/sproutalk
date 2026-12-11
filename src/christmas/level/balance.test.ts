import { describe, expect, it } from 'vitest';
import type { Verdict } from '../judge/judge';
import { CATALOG } from '../content/catalog';
import { LEVELS } from '../content/levels';
import { LevelSim } from './sim';

/** 一次跟读的大致耗时：伙伴示范 + 孩子跟读 + 停顿。 */
const TURN_SECONDS = 8;

function play(levelId: number, verdictFor: (turn: number) => Verdict) {
  const level = LEVELS.find((l) => l.id === levelId)!;
  const sim = new LevelSim(level, CATALOG);
  for (let turn = 0; turn < 1000 && !sim.ended; turn++) {
    sim.advance(TURN_SECONDS);
    if (!sim.ended) sim.judge(verdictFor(turn));
  }
  return sim;
}

describe('level balance (draft numbers)', () => {
  it('introduces all six songs during successful play, not only in the catalog', () => {
    const heard = new Set<string>();
    for (const level of LEVELS) {
      const sim = new LevelSim(level, CATALOG);
      for (let turn = 0; turn < 1000 && !sim.ended; turn++) {
        sim.advance(TURN_SECONDS);
        if (!sim.ended) { heard.add(sim.currentLine.song.id); sim.judge('hit'); }
      }
      expect(sim.phase, `level ${level.id}`).toBe('won');
    }
    expect(heard).toEqual(new Set(Object.keys(CATALOG.songs)));
    expect(heard.size).toBe(6);
  });
  for (const level of LEVELS) {
    it(`level ${level.id} is won with 3 stars when every line is a hit`, () => {
      const sim = play(level.id, () => 'hit');
      expect(sim.phase).toBe('won');
      expect(sim.stars).toBe(3);
    });

    it(`level ${level.id} is lost when the child never sings`, () => {
      expect(play(level.id, () => 'silence').phase).toBe('lost');
    });
  }
});
