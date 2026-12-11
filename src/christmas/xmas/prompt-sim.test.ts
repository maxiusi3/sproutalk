import { describe, expect, it } from 'vitest';
import { PromptSim, type PromptEvent, type PromptLevel } from './prompt-sim';

const types = (events: PromptEvent[]) => events.map((e) => e.type);

function makeLevel(overrides: Partial<PromptLevel> = {}): PromptLevel {
  return {
    id: 999,
    kind: 'decorate',
    title: 'test',
    lives: 5,
    missCostsLife: false,
    missAdvances: false,
    prompts: [
      { target: 'red ball', emoji: '🔴', demo: 'first' },
      { target: 'gold bell', emoji: '🔔', demo: 'first' },
      { target: 'red ball', emoji: '🔴', demo: 'first' },
    ],
    ...overrides,
  };
}

describe('PromptSim', () => {
  it('demos first-seen targets once, skips repeat targets, and slows down in correction', () => {
    const sim = new PromptSim(makeLevel());
    expect(sim.plan().demo).toEqual({ text: 'red ball', rate: 0.85, sung: false });
    sim.judge('hit');
    expect(sim.plan().demo).toEqual({ text: 'gold bell', rate: 0.85, sung: false });
    sim.judge('hit');
    expect(sim.plan().demo).toBeUndefined();
  });

  it('supports demo always, never, and cue on every attempt', () => {
    const sim = new PromptSim(makeLevel({
      prompts: [
        { target: 'teddy bear', emoji: '🧸', demo: 'never', cue: { text: 'I want a teddy bear!' } },
        { target: 'Jingle bells', emoji: '🔔', demo: 'always', sung: true, cue: { text: '唱一唱', lang: 'zh-CN' } },
      ],
    }));
    expect(sim.plan()).toEqual({ cue: { text: 'I want a teddy bear!' } });
    sim.judge('miss');
    expect(sim.plan()).toEqual({ cue: { text: 'I want a teddy bear!' } });
    sim.judge('hit');
    expect(sim.plan()).toEqual({
      cue: { text: '唱一唱', lang: 'zh-CN' },
      demo: { text: 'Jingle bells', rate: 0.85, sung: true },
    });
  });

  it('demos once after two consecutive silences even on demo=never', () => {
    const sim = new PromptSim(makeLevel({
      prompts: [{ target: 'teddy bear', emoji: '🧸', demo: 'never', cue: { text: 'I want a teddy bear!' } }],
    }));
    expect(sim.plan().demo).toBeUndefined();
    sim.judge('silence');
    expect(sim.plan().demo).toBeUndefined();
    sim.judge('silence');
    expect(sim.plan().demo).toEqual({ text: 'teddy bear', rate: 0.85, sung: false });
    sim.judge('miss');
    expect(sim.plan().demo).toBeUndefined();
  });

  it('does not cost life or advance on miss in decorate mode, and enters correction after 3 misses', () => {
    const sim = new PromptSim(makeLevel({ missCostsLife: false, missAdvances: false }));
    sim.judge('miss');
    sim.judge('miss');
    expect(sim.lives).toBe(5);
    expect(sim.index).toBe(0);
    expect(sim.phase).toBe('playing');

    const events = sim.judge('miss');
    expect(types(events)).toEqual(['fail', 'correctionStarted']);
    expect(sim.lives).toBe(5);
    expect(sim.index).toBe(0);
    expect(sim.phase).toBe('correcting');
    expect(sim.plan().demo).toEqual({ text: 'red ball', rate: 0.65, sung: false });
  });

  it('advances on miss in sleigh mode until 3rd consecutive miss enters correction without advancing', () => {
    const sim = new PromptSim(makeLevel({
      kind: 'sleigh',
      missCostsLife: true,
      missAdvances: true,
      prompts: [
        { target: 'Fly up!', emoji: '🌲', demo: 'first', obstacle: 'high' },
        { target: 'Go down!', emoji: '⛈️', demo: 'first', obstacle: 'low' },
        { target: 'Merry Christmas!', emoji: '🏠', demo: 'first', obstacle: 'house' },
        { target: 'Fly up!', emoji: '🌲', demo: 'first', obstacle: 'high' },
      ],
    }));
    sim.judge('miss');
    expect(sim.lives).toBe(4);
    expect(sim.index).toBe(1);
    sim.judge('miss');
    expect(sim.lives).toBe(3);
    expect(sim.index).toBe(2);

    const events = sim.judge('miss');
    expect(types(events)).toEqual(['fail', 'correctionStarted']);
    expect(sim.lives).toBe(2);
    expect(sim.index).toBe(2);
    expect(sim.phase).toBe('correcting');
    expect(sim.current.target).toBe('Merry Christmas!');

    // Silence in correction does not cost life or consume correction attempts
    expect(types(sim.judge('silence'))).toEqual(['silence']);
    expect(sim.lives).toBe(2);
    expect(sim.phase).toBe('correcting');

    // 3 misses in correction end correction (passed=false) without costing lives and advance when missAdvances=true
    sim.judge('miss');
    sim.judge('miss');
    const endEvents = sim.judge('miss');
    expect(sim.lives).toBe(2);
    expect(endEvents[1]).toEqual({ type: 'correctionEnded', passed: false });
    expect(sim.phase).toBe('playing');
    expect(sim.index).toBe(3);
  });

  it('wins when sleigh advances past the final obstacle with remaining lives', () => {
    const sim = new PromptSim(makeLevel({
      kind: 'sleigh',
      missCostsLife: true,
      missAdvances: true,
      prompts: [{ target: 'Fly up!', emoji: '🌲', demo: 'first' }],
    }));
    const events = sim.judge('miss');
    expect(types(events)).toEqual(['fail', 'won']);
    expect(sim.lives).toBe(4);
    expect(sim.phase).toBe('won');
    expect(sim.stars).toBe(1);
  });

  it('exits correction with passed=true on partial or hit and advances', () => {
    const sim = new PromptSim(makeLevel({ missCostsLife: true, missAdvances: false }));
    sim.judge('miss');
    sim.judge('miss');
    sim.judge('miss');
    expect(sim.phase).toBe('correcting');
    const events = sim.judge('partial');
    expect(events[0]).toEqual({ type: 'correctionEnded', passed: true });
    expect(events[1]).toMatchObject({ type: 'success', verdict: 'partial', index: 0, bossHp: 2 });
    expect(sim.phase).toBe('playing');
    expect(sim.index).toBe(1);
  });

  it('decrements bossHp on each success and loses when lives hit 0', () => {
    const sim = new PromptSim(makeLevel({ kind: 'boss', lives: 2, missCostsLife: true, missAdvances: false }));
    expect(sim.bossHp).toBe(3);
    expect(sim.judge('hit')[0]).toMatchObject({ type: 'success', bossHp: 2 });
    sim.judge('miss');
    expect(sim.lives).toBe(1);
    const events = sim.judge('miss');
    expect(types(events)).toEqual(['fail', 'lost']);
    expect(sim.phase).toBe('lost');
    expect(sim.ended).toBe(true);
    expect(sim.judge('hit')).toEqual([]);
  });

  it('computes star ratings with the same thresholds as LevelSim (0.8 / 0.6, partial=0.5)', () => {
    const run = (verdicts: ('hit' | 'partial' | 'miss')[]) => {
      const sim = new PromptSim(makeLevel({
        lives: 10,
        missCostsLife: true,
        missAdvances: false,
        prompts: verdicts.filter((v) => v !== 'miss').map((_v, i) => ({ target: `w${i}`, emoji: '🎄', demo: 'never' })),
      }));
      for (const v of verdicts) sim.judge(v);
      expect(sim.phase).toBe('won');
      return sim.stars;
    };
    expect(run(['hit', 'hit', 'hit', 'hit', 'miss'])).toBe(3); // 4 / 5 = 0.8
    expect(run(['hit', 'partial'])).toBe(2); // 1.5 / 2 = 0.75
    expect(run(['partial', 'partial'])).toBe(1); // 1 / 2 = 0.5
    expect(run(['hit', 'hit', 'partial', 'miss', 'hit'])).toBe(2); // 3.5 / 5 = 0.7
  });

  it('tracks combo, maxCombo, accuracy and emits stageChanged across Boss stages', () => {
    const sim = new PromptSim(makeLevel({
      kind: 'boss',
      lives: 5,
      missCostsLife: true,
      missAdvances: false,
      prompts: [
        { target: 'Go down!', emoji: '❄️', demo: 'first', stage: 1 },
        { target: 'Jingle bells', emoji: '🔔', demo: 'always', stage: 2 },
        { target: 'red ball', emoji: '🔴', demo: 'never', stage: 3 },
      ],
    }));

    const e1 = sim.judge('hit');
    expect(e1[0]).toMatchObject({ type: 'success', combo: 1 });
    expect(e1[1]).toEqual({ type: 'stageChanged', stage: 2 });

    // Silence preserves combo
    sim.judge('silence');
    expect(sim.combo).toBe(1);

    const e2 = sim.judge('partial');
    expect(e2[0]).toMatchObject({ type: 'success', combo: 2 });
    expect(e2[1]).toEqual({ type: 'stageChanged', stage: 3 });
    expect(sim.maxCombo).toBe(2);

    // Miss resets combo without erasing maxCombo
    sim.judge('miss');
    expect(sim.combo).toBe(0);
    expect(sim.maxCombo).toBe(2);

    const e3 = sim.judge('hit');
    expect(types(e3)).toEqual(['success', 'won']);
    expect(sim.accuracy).toBeCloseTo(2.5 / 4);
  });
});
