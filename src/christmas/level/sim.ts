// 关卡模拟：唱儿歌打僵尸一个关卡的全部规则。纯 TypeScript，不依赖 Phaser 和浏览器。
// 场景每帧调用 advance(dt)，每次跟读结束调用 judge(verdict)，再按返回的事件播放动画和声音。
// 规则说明见 docs/product.md「一个关卡怎么玩」。

import type { Verdict } from '../judge/judge';
import type { Catalog, LevelData, Song, Spawn, TowerKind, ZombieKind } from '../content/types';

export interface Rules {
  /** 生成一座防御塔需要的能量。 */
  towerCost: number;
  hitEnergy: number;
  partialEnergy: number;
  /** 连续说错几次进入纠正。 */
  missesBeforeCorrection: number;
  /** 纠正里最多跟读几次；用完还没命中也继续游戏，免得孩子卡死在一句上。 */
  correctionAttempts: number;
  /** 命中率达到 [0] 得 2 星，达到 [1] 得 3 星。部分命中算半次。 */
  starThresholds: readonly [number, number];
}

export const DEFAULT_RULES: Rules = {
  towerCost: 100,
  hitEnergy: 100,
  partialEnergy: 70,
  missesBeforeCorrection: 3,
  correctionAttempts: 3,
  starThresholds: [0.6, 0.8],
};

export type Phase = 'playing' | 'correcting' | 'won' | 'lost';

export interface Zombie {
  readonly id: number;
  readonly kind: ZombieKind;
  readonly lane: number;
  /** 离水晶的距离（格）。 */
  x: number;
  hp: number;
  /** 稻草人护盾值。 */
  shield?: number;
  /** 飞蛾是否已触发过受击振翅闪避。 */
  dodged?: boolean;
  /** 石像是否已进入半血石化坚甲状态。 */
  stoneForm?: boolean;
  /** 快跑僵尸是否处于冲刺阶段。 */
  sprinting?: boolean;
  /** 小幽灵是否处于半透明闪烁相位。 */
  phasing?: boolean;
  /** 水手僵尸是否正处于乘浪突进波峰。 */
  surging?: boolean;
  /** 是否受到同行小女巫的魔咒加速光环影响。 */
  buffed?: boolean;
}

export interface Tower {
  readonly id: number;
  readonly kind: TowerKind;
  readonly lane: number;
  readonly slot: number;
  /** 格子中心离水晶的距离（格）。 */
  readonly x: number;
  cooldown: number;
}

export interface CurrentLine {
  song: Song;
  index: number;
  text: string;
}

export interface Stats {
  hit: number;
  partial: number;
  miss: number;
  silence: number;
}

export type SimEvent =
  | { type: 'zombieSpawned'; zombie: Zombie }
  | { type: 'towerBuilt'; tower: Tower }
  | { type: 'shot'; tower: Tower; zombie: Zombie }
  | { type: 'zombieKilled'; zombie: Zombie }
  | { type: 'crystalHit'; zombie: Zombie }
  | { type: 'judged'; verdict: Verdict; energy: number; lifeLost: boolean }
  | { type: 'correctionStarted' }
  | { type: 'correctionEnded'; passed: boolean }
  | { type: 'songChanged'; song: Song }
  | { type: 'won'; stars: number }
  | { type: 'lost' };

/** 一次模拟步长的上限（秒），帧率再低也不会让僵尸一步跨过防御塔。 */
const MAX_STEP = 1 / 30;

export class LevelSim {
  readonly rules: Rules;
  readonly zombies: Zombie[] = [];
  readonly towers: Tower[] = [];
  readonly stats: Stats = { hit: 0, partial: 0, miss: 0, silence: 0 };
  phase: Phase = 'playing';
  time = 0;
  lives: number;
  energy = 0;
  stars = 0;

  private readonly playlist: Song[];
  private readonly spawns: readonly Spawn[];
  private nextSpawn = 0;
  private nextId = 1;
  private songPos = 0;
  private lineIndex = 0;
  private consecutiveMisses = 0;
  private correctionTries = 0;

  constructor(
    readonly level: LevelData,
    private readonly catalog: Catalog,
    rules: Partial<Rules> = {},
  ) {
    this.rules = { ...DEFAULT_RULES, ...rules };
    this.lives = level.lives;
    this.playlist = level.songs.map((id) => lookup(catalog.songs, id, 'song'));
    if (this.playlist.length === 0) throw new Error(`level ${level.id}: no songs`);
    for (const song of this.playlist) lookup(catalog.towers, song.tower, 'tower');
    for (const s of level.spawns) lookup(catalog.zombies, s.zombie, 'zombie');
    this.spawns = [...level.spawns].sort((a, b) => a.at - b.at);
  }

  get currentLine(): CurrentLine {
    const song = this.playlist[this.songPos];
    return { song, index: this.lineIndex, text: song.lines[this.lineIndex] };
  }

  get ended(): boolean {
    return this.phase === 'won' || this.phase === 'lost';
  }

  /** 时间流逝。纠正中和结束后什么都不发生。 */
  advance(dt: number): SimEvent[] {
    const events: SimEvent[] = [];
    let remaining = dt;
    while (remaining > 1e-9 && this.phase === 'playing') {
      const h = Math.min(remaining, MAX_STEP);
      this.step(h, events);
      remaining -= h;
    }
    return events;
  }

  /** 对当前歌句的一次跟读结果。 */
  judge(verdict: Verdict): SimEvent[] {
    const events: SimEvent[] = [];
    if (this.ended) return events;
    this.stats[verdict]++;

    if (this.phase === 'correcting') {
      this.correctionTries++;
      const passed = verdict === 'hit';
      if (!passed && this.correctionTries < this.rules.correctionAttempts) {
        events.push({ type: 'judged', verdict, energy: 0, lifeLost: false });
        return events;
      }
      const energy = passed ? this.rules.hitEnergy : 0;
      events.push({ type: 'judged', verdict, energy, lifeLost: false });
      this.phase = 'playing';
      this.consecutiveMisses = 0;
      events.push({ type: 'correctionEnded', passed });
      this.gainEnergy(energy, events);
      this.nextLine(events);
      return events;
    }

    switch (verdict) {
      case 'hit':
      case 'partial': {
        const energy = verdict === 'hit' ? this.rules.hitEnergy : this.rules.partialEnergy;
        this.consecutiveMisses = 0;
        events.push({ type: 'judged', verdict, energy, lifeLost: false });
        this.gainEnergy(energy, events);
        this.nextLine(events);
        break;
      }
      case 'miss':
        // 说错就重唱这一句。
        this.lives--;
        this.consecutiveMisses++;
        events.push({ type: 'judged', verdict, energy: 0, lifeLost: true });
        if (this.lives <= 0) {
          this.lose(events);
        } else if (this.consecutiveMisses >= this.rules.missesBeforeCorrection) {
          this.phase = 'correcting';
          this.correctionTries = 0;
          events.push({ type: 'correctionStarted' });
        }
        break;
      case 'silence':
        // 沉默不扣生命，也不算说错：伙伴提示后重唱这一句。
        events.push({ type: 'judged', verdict, energy: 0, lifeLost: false });
        break;
    }
    return events;
  }

  /** 这种防御塔能不能打到这只僵尸。 */
  static canHurt(tower: TowerKind, zombie: ZombieKind): boolean {
    return zombie.weakTo === undefined || zombie.weakTo === tower.id;
  }

  private step(h: number, events: SimEvent[]): void {
    this.time += h;

    for (const z of this.zombies) {
      let speed = z.kind.speed;
      z.sprinting = false;
      z.phasing = false;
      z.surging = false;
      z.buffed = false;

      if (z.kind.ability === 'sprint' && z.x > this.level.fieldLength * 0.55) {
        speed *= 1.22;
        z.sprinting = true;
      } else if (z.kind.ability === 'phase') {
        z.phasing = Math.sin(this.time * 2.8 + z.id) > 0.25;
      } else if (z.kind.ability === 'wave_surge') {
        const wave = Math.sin(this.time * 2.4 + z.id);
        z.surging = wave > 0.3;
        speed *= z.surging ? 1.18 : 0.92;
      }

      // 同行小女巫的魔咒加速光环
      if (z.kind.ability !== 'haste_aura') {
        const hasWitchAura = this.zombies.some(
          (other) => other !== z && other.lane === z.lane && other.kind.ability === 'haste_aura' && Math.abs(other.x - z.x) <= 2.2,
        );
        if (hasWitchAura) {
          speed *= 1.12;
          z.buffed = true;
        }
      }

      z.x -= speed * h;
    }

    // 按准确的出场时间算位置，这样结果不受帧率和步长切分影响。
    while (this.nextSpawn < this.spawns.length && this.spawns[this.nextSpawn].at <= this.time) {
      const spawn = this.spawns[this.nextSpawn++];
      const kind = this.catalog.zombies[spawn.zombie];
      const x = this.level.fieldLength - kind.speed * (this.time - spawn.at);
      const zombie: Zombie = {
        id: this.nextId++,
        kind,
        lane: spawn.lane,
        x,
        hp: kind.hp,
        ...(kind.ability === 'straw_shield' ? { shield: 1 } : {}),
      };
      this.zombies.push(zombie);
      events.push({ type: 'zombieSpawned', zombie });
    }

    for (const z of this.zombies.filter((z) => z.x <= 0)) {
      this.remove(z);
      this.lives--;
      events.push({ type: 'crystalHit', zombie: z });
      if (this.lives <= 0) {
        this.lose(events);
        return;
      }
    }

    for (const t of this.towers) {
      t.cooldown = Math.max(0, t.cooldown - h);
      if (t.cooldown > 0) continue;
      const target = this.target(t);
      if (!target) continue;

      let damage = t.kind.damage;
      if (target.kind.ability === 'heavy' && damage > 1) {
        damage = Math.max(1, damage - 0.5);
      } else if (target.kind.ability === 'stone_skin' && target.stoneForm && damage > 1) {
        damage = Math.max(1, damage - 0.5);
      }

      if (target.shield && target.shield > 0) {
        const absorbed = Math.min(target.shield, damage);
        target.shield -= absorbed;
        damage -= absorbed;
      }
      target.hp -= damage;

      if (target.kind.ability === 'flutter' && !target.dodged && target.hp > 0) {
        target.dodged = true;
        target.x = Math.min(this.level.fieldLength, target.x + 0.35);
      }
      if (target.kind.ability === 'stone_skin' && target.hp > 0 && target.hp <= target.kind.hp / 2) {
        target.stoneForm = true;
      }

      t.cooldown = t.kind.interval;
      events.push({ type: 'shot', tower: t, zombie: target });
      if (target.hp <= 0) {
        this.remove(target);
        events.push({ type: 'zombieKilled', zombie: target });
      }
    }

    if (this.nextSpawn === this.spawns.length && this.zombies.length === 0) {
      this.phase = 'won';
      this.stars = this.starRating();
      events.push({ type: 'won', stars: this.stars });
    }
  }

  /** 同一条路上、在塔前方、离塔最近、而且打得到的僵尸。 */
  private target(t: Tower): Zombie | undefined {
    let best: Zombie | undefined;
    for (const z of this.zombies) {
      if (z.lane !== t.lane || z.x <= t.x || !LevelSim.canHurt(t.kind, z.kind)) continue;
      if (!best || z.x < best.x) best = z;
    }
    return best;
  }

  private gainEnergy(amount: number, events: SimEvent[]): void {
    this.energy += amount;
    const kind = this.catalog.towers[this.currentLine.song.tower];
    while (this.energy >= this.rules.towerCost) {
      const place = this.placement(kind);
      if (!place) {
        // 格子都满了：能量停在满格，等有空位再用。
        this.energy = this.rules.towerCost;
        return;
      }
      const tower: Tower = { id: this.nextId++, kind, lane: place.lane, slot: place.slot, x: place.slot + 0.5, cooldown: 0 };
      this.towers.push(tower);
      this.energy -= this.rules.towerCost;
      events.push({ type: 'towerBuilt', tower });
    }
  }

  /**
   * 自动选位置：优先放到有"只有这种塔能打"的特殊僵尸的路，其次是有它能打的僵尸的路，
   * 再其次是塔少的路、僵尸离水晶近的路。在路上放进离水晶最近的空格。
   */
  private placement(kind: TowerKind): { lane: number; slot: number } | undefined {
    let best: { lane: number; slot: number; key: number[] } | undefined;
    for (let lane = 0; lane < this.level.lanes; lane++) {
      const taken = new Set(this.towers.filter((t) => t.lane === lane).map((t) => t.slot));
      let slot = 0;
      while (taken.has(slot)) slot++;
      if (slot >= this.level.slots) continue;
      const inLane = this.zombies.filter((z) => z.lane === lane);
      const hurtable = inLane.filter((z) => LevelSim.canHurt(kind, z.kind));
      const key = [
        inLane.some((z) => z.kind.weakTo === kind.id) ? 0 : 1,
        hurtable.length > 0 ? 0 : 1,
        taken.size,
        Math.min(Infinity, ...hurtable.map((z) => z.x)),
      ];
      if (!best || compareKeys(key, best.key) < 0) best = { lane, slot, key };
    }
    return best && { lane: best.lane, slot: best.slot };
  }

  /** 唱下一句。场上有特殊僵尸而它那条路还没有克制它的塔时，改唱克制它的儿歌。 */
  private nextLine(events: SimEvent[]): void {
    const before = this.currentLine.song;
    this.lineIndex++;
    if (this.lineIndex >= before.lines.length) {
      this.songPos = (this.songPos + 1) % this.playlist.length;
      this.lineIndex = 0;
    }
    const counter = this.counterSong();
    if (counter !== undefined && counter !== this.songPos) {
      this.songPos = counter;
      this.lineIndex = 0;
    }
    const after = this.currentLine.song;
    if (after !== before) events.push({ type: 'songChanged', song: after });
  }

  private counterSong(): number | undefined {
    const specials = this.zombies.filter((z) => z.kind.weakTo !== undefined).sort((a, b) => a.x - b.x);
    for (const z of specials) {
      const covered = this.towers.some((t) => t.lane === z.lane && t.kind.id === z.kind.weakTo);
      if (covered) continue;
      const pos = this.playlist.findIndex((s) => s.tower === z.kind.weakTo);
      if (pos >= 0) return pos;
    }
    return undefined;
  }

  private starRating(): number {
    const { hit, partial, miss } = this.stats;
    const total = hit + partial + miss;
    if (total === 0) return 1;
    const rate = (hit + partial / 2) / total;
    const [two, three] = this.rules.starThresholds;
    return rate >= three ? 3 : rate >= two ? 2 : 1;
  }

  private lose(events: SimEvent[]): void {
    this.lives = 0;
    this.phase = 'lost';
    events.push({ type: 'lost' });
  }

  private remove(z: Zombie): void {
    const i = this.zombies.indexOf(z);
    if (i >= 0) this.zombies.splice(i, 1);
  }
}

function lookup<T>(table: Readonly<Record<string, T>>, id: string, what: string): T {
  const value = table[id];
  if (value === undefined) throw new Error(`unknown ${what}: ${id}`);
  return value;
}

function compareKeys(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}
