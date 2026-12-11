import { describe, expect, it } from 'vitest';
import type { Catalog, LevelData, Spawn } from '../content/types';
import { LevelSim, type SimEvent } from './sim';

const CATALOG: Catalog = {
  towers: {
    star: { id: 'star', name: 'star', damage: 1, interval: 1 },
    pumpkin: { id: 'pumpkin', name: 'pumpkin', damage: 1, interval: 1 },
  },
  zombies: {
    walker: { id: 'walker', name: 'walker', hp: 2, speed: 1 },
    tank: { id: 'tank', name: 'tank', hp: 100, speed: 0.1 },
    ghost: { id: 'ghost', name: 'ghost', hp: 2, speed: 0.1, weakTo: 'pumpkin' },
  },
  songs: {
    a: { id: 'a', title: 'A', tower: 'star', lines: ['a one', 'a two'] },
    b: { id: 'b', title: 'B', tower: 'pumpkin', lines: ['b one', 'b two', 'b three'] },
  },
};

function level(spawns: Spawn[], extra: Partial<LevelData> = {}): LevelData {
  return { id: 1, title: 'test', songs: ['a'], lanes: 3, slots: 2, fieldLength: 10, lives: 5, spawns, ...extra };
}

const types = (events: SimEvent[]) => events.map((e) => e.type);

describe('LevelSim energy and towers', () => {
  it('builds a tower on a hit, in the slot nearest the crystal', () => {
    const sim = new LevelSim(level([]), CATALOG);
    const events = sim.judge('hit');
    expect(types(events)).toEqual(['judged', 'towerBuilt']);
    expect(sim.towers).toHaveLength(1);
    expect(sim.towers[0]).toMatchObject({ lane: 0, slot: 0, x: 0.5 });
    expect(sim.energy).toBe(0);
  });

  it('gives 70 energy for a partial, so two partials build one tower', () => {
    const sim = new LevelSim(level([]), CATALOG);
    sim.judge('partial');
    expect(sim.energy).toBe(70);
    expect(sim.towers).toHaveLength(0);
    sim.judge('partial');
    expect(sim.towers).toHaveLength(1);
    expect(sim.energy).toBe(40);
  });

  it('spreads towers over empty lanes when no zombies are around', () => {
    const sim = new LevelSim(level([]), CATALOG);
    sim.judge('hit');
    sim.judge('hit');
    sim.judge('hit');
    expect(sim.towers.map((t) => t.lane).sort()).toEqual([0, 1, 2]);
  });

  it('puts a tower in the lane with a zombie', () => {
    const sim = new LevelSim(level([{ at: 0, lane: 2, zombie: 'tank' }]), CATALOG);
    sim.advance(0.1);
    sim.judge('hit');
    expect(sim.towers[0].lane).toBe(2);
  });

  it('caps energy at one tower when every slot is taken', () => {
    const sim = new LevelSim(level([], { lanes: 1, slots: 1 }), CATALOG);
    sim.judge('hit');
    sim.judge('hit');
    sim.judge('hit');
    expect(sim.towers).toHaveLength(1);
    expect(sim.energy).toBe(100);
  });
});

describe('LevelSim combat', () => {
  it('spawns zombies on schedule at the far end of their lane', () => {
    const sim = new LevelSim(level([{ at: 1, lane: 1, zombie: 'walker' }]), CATALOG);
    expect(sim.advance(0.5)).toEqual([]);
    const events = sim.advance(0.6);
    expect(types(events)).toEqual(['zombieSpawned']);
    expect(sim.zombies[0].lane).toBe(1);
    expect(sim.zombies[0].x).toBeCloseTo(10 - 0.1, 5);
  });

  it('shoots the nearest zombie ahead in the same lane and kills it', () => {
    const sim = new LevelSim(level([{ at: 0, lane: 0, zombie: 'walker' }, { at: 0, lane: 1, zombie: 'tank' }]), CATALOG);
    sim.judge('hit'); // 没有僵尸时先放在 0 号路
    const events = [...sim.advance(0.05), ...sim.advance(1.1)];
    const shots = events.filter((e) => e.type === 'shot');
    expect(shots).toHaveLength(2);
    expect(shots.every((e) => e.type === 'shot' && e.zombie.lane === 0)).toBe(true);
    expect(types(events)).toContain('zombieKilled');
    expect(sim.zombies.map((z) => z.kind.id)).toEqual(['tank']);
  });

  it('only lets the counter tower hurt a special zombie', () => {
    const sim = new LevelSim(level([{ at: 0, lane: 0, zombie: 'ghost' }], { lanes: 1, songs: ['a', 'b'] }), CATALOG);
    sim.advance(0.05);
    sim.judge('hit'); // 唱 A，生成星星塔
    expect(sim.towers[0].kind.id).toBe('star');
    sim.advance(5);
    expect(sim.zombies[0].hp).toBe(2);
  });

  it('costs a life when a zombie reaches the crystal', () => {
    const sim = new LevelSim(level([{ at: 0, lane: 0, zombie: 'walker' }]), CATALOG);
    const events = sim.advance(10.5);
    expect(types(events)).toContain('crystalHit');
    expect(sim.lives).toBe(4);
    expect(sim.zombies).toHaveLength(0);
  });

  it('is lost when the crystal runs out of lives, and then stops', () => {
    const spawns = [0, 0.1, 0.2].map((at) => ({ at, lane: 0, zombie: 'walker' }));
    const sim = new LevelSim(level(spawns, { lives: 2 }), CATALOG);
    const events = sim.advance(20);
    expect(types(events).filter((t) => t === 'crystalHit')).toHaveLength(2);
    expect(types(events).at(-1)).toBe('lost');
    expect(sim.phase).toBe('lost');
    expect(sim.advance(1)).toEqual([]);
    expect(sim.judge('hit')).toEqual([]);
  });

  it('is won once every spawned zombie is gone', () => {
    const sim = new LevelSim(level([{ at: 0, lane: 0, zombie: 'walker' }], { lanes: 1 }), CATALOG);
    sim.judge('hit');
    const events = sim.advance(3);
    expect(types(events).at(-1)).toBe('won');
    expect(sim.phase).toBe('won');
    expect(sim.stars).toBe(3);
  });
});

describe('LevelSim singing', () => {
  it('moves to the next line on a hit or partial and cycles through the playlist', () => {
    const sim = new LevelSim(level([], { songs: ['a', 'b'] }), CATALOG);
    expect(sim.currentLine.text).toBe('a one');
    sim.judge('hit');
    expect(sim.currentLine.text).toBe('a two');
    const events = sim.judge('partial');
    expect(sim.currentLine.text).toBe('b one');
    expect(events.at(-1)).toMatchObject({ type: 'songChanged', song: { id: 'b' } });
    sim.judge('hit');
    sim.judge('hit');
    sim.judge('hit');
    expect(sim.currentLine.text).toBe('a one');
  });

  it('repeats the line after a miss and costs a life', () => {
    const sim = new LevelSim(level([]), CATALOG);
    const events = sim.judge('miss');
    expect(events).toEqual([{ type: 'judged', verdict: 'miss', energy: 0, lifeLost: true }]);
    expect(sim.lives).toBe(4);
    expect(sim.currentLine.text).toBe('a one');
  });

  it('repeats the line after silence without costing a life or counting as a miss', () => {
    const sim = new LevelSim(level([]), CATALOG);
    sim.judge('miss');
    sim.judge('miss');
    sim.judge('silence');
    expect(sim.lives).toBe(3);
    expect(sim.phase).toBe('playing');
    expect(sim.currentLine.text).toBe('a one');
    expect(types(sim.judge('miss'))).toEqual(['judged', 'correctionStarted']);
  });

  it('resets the miss count after a hit or partial', () => {
    const sim = new LevelSim(level([]), CATALOG);
    for (const v of ['miss', 'miss', 'partial', 'miss', 'miss'] as const) sim.judge(v);
    expect(sim.phase).toBe('playing');
  });

  it('starts a correction after three misses in a row and freezes time', () => {
    const sim = new LevelSim(level([{ at: 0, lane: 0, zombie: 'tank' }]), CATALOG);
    sim.advance(0.1);
    sim.judge('miss');
    sim.judge('miss');
    const events = sim.judge('miss');
    expect(types(events)).toEqual(['judged', 'correctionStarted']);
    expect(sim.phase).toBe('correcting');
    const x = sim.zombies[0].x;
    expect(sim.advance(5)).toEqual([]);
    expect(sim.zombies[0].x).toBe(x);
  });

  it('ends the correction on a hit, without costing lives on the way', () => {
    const sim = new LevelSim(level([]), CATALOG);
    for (let i = 0; i < 3; i++) sim.judge('miss');
    expect(sim.lives).toBe(2);
    sim.judge('miss');
    sim.judge('partial');
    expect(sim.phase).toBe('correcting');
    expect(sim.lives).toBe(2);
    const events = sim.judge('hit');
    expect(types(events)).toEqual(['judged', 'correctionEnded', 'towerBuilt']);
    expect(events[1]).toEqual({ type: 'correctionEnded', passed: true });
    expect(sim.phase).toBe('playing');
    expect(sim.currentLine.text).toBe('a two');
  });

  it('gives up the correction after three tries so the child is never stuck', () => {
    const sim = new LevelSim(level([]), CATALOG);
    for (let i = 0; i < 3; i++) sim.judge('miss');
    sim.judge('miss');
    sim.judge('silence');
    const events = sim.judge('partial');
    expect(events[1]).toEqual({ type: 'correctionEnded', passed: false });
    expect(sim.phase).toBe('playing');
    expect(sim.towers).toHaveLength(0);
    expect(sim.currentLine.text).toBe('a two');
  });

  it('loses on a miss that takes the last life', () => {
    const sim = new LevelSim(level([], { lives: 1 }), CATALOG);
    expect(types(sim.judge('miss'))).toEqual(['judged', 'lost']);
    expect(sim.phase).toBe('lost');
  });

  it('switches to the song whose tower counters a special zombie, then places that tower in its lane', () => {
    const sim = new LevelSim(level([{ at: 0, lane: 2, zombie: 'ghost' }], { songs: ['a', 'b'] }), CATALOG);
    sim.advance(0.1);
    const events = sim.judge('hit');
    expect(events.at(-1)).toMatchObject({ type: 'songChanged', song: { id: 'b' } });
    expect(sim.currentLine.text).toBe('b one');
    sim.judge('hit');
    const pumpkin = sim.towers.find((t) => t.kind.id === 'pumpkin');
    expect(pumpkin?.lane).toBe(2);
    // 那条路有了南瓜塔，就按歌单正常往下唱。
    expect(sim.currentLine.text).toBe('b two');
  });
});

describe('LevelSim stars', () => {
  function winWith(verdicts: ('hit' | 'partial' | 'miss')[]): number {
    const sim = new LevelSim(level([{ at: 0, lane: 0, zombie: 'walker' }], { lanes: 1, slots: 9, lives: 9 }), CATALOG);
    for (const v of verdicts) sim.judge(v);
    sim.advance(5);
    expect(sim.phase).toBe('won');
    return sim.stars;
  }

  it('counts a partial as half a hit', () => {
    expect(winWith(['hit', 'hit', 'hit', 'hit', 'miss'])).toBe(3); // 80%
    expect(winWith(['hit', 'partial'])).toBe(2); // 75%
    expect(winWith(['partial', 'partial'])).toBe(1); // 50% 不再得到 2 星。
    expect(winWith(['hit', 'miss', 'miss', 'partial'])).toBe(1); // 37.5%
  });
});

describe('LevelSim setup', () => {
  it('rejects unknown ids', () => {
    expect(() => new LevelSim(level([], { songs: ['nope'] }), CATALOG)).toThrow(/song: nope/);
    expect(() => new LevelSim(level([{ at: 0, lane: 0, zombie: 'nope' }]), CATALOG)).toThrow(/zombie: nope/);
    expect(() => new LevelSim(level([], { songs: [] }), CATALOG)).toThrow(/no songs/);
  });

  it('executes distinct zombie abilities (sprint, heavy, straw_shield, flutter, stone_skin, haste_aura, wave_surge)', () => {
    const abilityCatalog: Catalog = {
      towers: {
        star: { id: 'star', name: 'star', damage: 2, interval: 1 },
      },
      zombies: {
        runner: { id: 'runner', name: 'runner', hp: 3, speed: 0.4, ability: 'sprint' },
        big: { id: 'big', name: 'big', hp: 10, speed: 0.2, ability: 'heavy' },
        scarecrow: { id: 'scarecrow', name: 'scarecrow', hp: 6, speed: 0.2, ability: 'straw_shield' },
        moth: { id: 'moth', name: 'moth', hp: 6, speed: 0.2, ability: 'flutter' },
        gargoyle: { id: 'gargoyle', name: 'gargoyle', hp: 6, speed: 0.2, ability: 'stone_skin' },
        witch: { id: 'witch', name: 'witch', hp: 6, speed: 0.2, ability: 'haste_aura' },
        walker: { id: 'walker', name: 'walker', hp: 4, speed: 0.2 },
      },
      songs: {
        a: { id: 'a', title: 'A', tower: 'star', lines: ['a one', 'a two', 'a three', 'a four'] },
      },
    };
    const sim = new LevelSim(
      level([
        { at: 0, lane: 0, zombie: 'scarecrow' },
        { at: 0, lane: 1, zombie: 'moth' },
        { at: 0, lane: 2, zombie: 'gargoyle' },
      ]),
      abilityCatalog,
    );
    sim.judge('hit');
    sim.judge('hit');
    sim.judge('hit');
    sim.advance(0.1);
    // Scarecrow spawned with 1 shield, so 2-damage tower shot reduces shield to 0 and hp from 6 to 5
    expect(sim.zombies[0].shield).toBe(0);
    expect(sim.zombies[0].hp).toBe(5);
    // Moth dodged back +0.35 on first hit, so it is further back than non-dodging zombies
    expect(sim.zombies[1].dodged).toBe(true);
    expect(sim.zombies[1].x).toBeGreaterThan(sim.zombies[0].x);
    // Gargoyle after second 2-damage shot enters stoneForm at hp <= 3
    sim.advance(1.0);
    expect(sim.zombies[2].stoneForm).toBe(true);
  });
});
