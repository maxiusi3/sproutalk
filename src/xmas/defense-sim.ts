import type { Verdict } from '../judge/judge';
import { DEFAULT_RULES, type Stats } from '../level/sim';

export type XmasDefenseTowerKind = 'bell' | 'gift';
export type XmasDefenseEnemyKind = 'snowimp' | 'icecube' | 'frost' | 'badsnowman' | 'snowcaptain';
export type XmasDefensePhase = 'playing' | 'correcting' | 'won' | 'lost';

export interface Waypoint {
  readonly x: number;
  readonly y: number;
}

export interface PedestalSlot {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

export interface DefenseSongLine {
  readonly songId: 'jingle' | 'wish';
  readonly songTitle: string;
  readonly tower: XmasDefenseTowerKind;
  readonly lineIndex: number;
  readonly lineCount: number;
  readonly text: string;
  readonly trackKey: string;
}

export interface DefenseTowerDef {
  readonly kind: XmasDefenseTowerKind;
  readonly name: string;
  readonly damages: readonly [number, number, number];
  readonly ranges: readonly [number, number, number];
  readonly cooldowns: readonly [number, number, number];
  readonly splashRadius: number;
  readonly slowSeconds: number;
}

export interface DefenseEnemyDef {
  readonly kind: XmasDefenseEnemyKind;
  readonly name: string;
  readonly hp: number;
  readonly speed: number;
  readonly trait: string;
  readonly weakTo?: XmasDefenseTowerKind;
  readonly armored?: boolean;
}

export interface DefenseWaveEnemy {
  readonly kind: XmasDefenseEnemyKind;
  readonly delay: number;
}

export interface DefenseWave {
  readonly id: number;
  readonly lineTrigger: number;
  readonly timeTrigger: number;
  readonly enemies: readonly DefenseWaveEnemy[];
}

export interface DefenseTower {
  readonly id: number;
  readonly pedestalId: number;
  readonly kind: XmasDefenseTowerKind;
  readonly x: number;
  readonly y: number;
  level: 1 | 2 | 3;
  cooldown: number;
}

export interface DefenseEnemy {
  readonly id: number;
  readonly def: DefenseEnemyDef;
  progress: number;
  x: number;
  y: number;
  dx: number;
  hp: number;
  maxHp: number;
  mistShield: boolean;
  chillTimer: number;
}

export type DefenseEvent =
  | { type: 'enemySpawned'; enemy: DefenseEnemy }
  | { type: 'towerBuilt'; tower: DefenseTower }
  | { type: 'towerUpgraded'; tower: DefenseTower }
  | { type: 'shot'; tower: DefenseTower; target: DefenseEnemy; splashTargets: DefenseEnemy[]; shieldBroken: boolean }
  | { type: 'voiceStrike'; target: DefenseEnemy; damage: number; pushed: boolean }
  | { type: 'chorusWave'; damage: number; grand: boolean; hitCount: number }
  | { type: 'enemyDefeated'; enemy: DefenseEnemy }
  | { type: 'sanctuaryHit'; enemy: DefenseEnemy; livesLeft: number }
  | { type: 'judged'; verdict: Verdict; energy: number; combo: number }
  | { type: 'songChanged'; songId: 'jingle' | 'wish'; songTitle: string; tower: XmasDefenseTowerKind }
  | { type: 'correctionStarted' }
  | { type: 'correctionEnded'; passed: boolean }
  | { type: 'won'; stars: number }
  | { type: 'lost' };

/** 圣诞蜿蜒石板路航点（从右上松林入口沿绘本石板路蜿蜒至左下圣诞树圣殿，1024×768 世界坐标）。 */
export const XMAS_DEFENSE_WAYPOINTS: readonly Waypoint[] = [
  { x: 980, y: 102 },
  { x: 874, y: 136 },
  { x: 758, y: 169 },
  { x: 632, y: 158 },
  { x: 484, y: 142 },
  { x: 315, y: 134 },
  { x: 194, y: 154 },
  { x: 120, y: 202 },
  { x: 136, y: 248 },
  { x: 236, y: 284 },
  { x: 362, y: 288 },
  { x: 506, y: 270 },
  { x: 638, y: 256 },
  { x: 754, y: 258 },
  { x: 858, y: 298 },
  { x: 902, y: 348 },
  { x: 854, y: 412 },
  { x: 724, y: 456 },
  { x: 562, y: 462 },
  { x: 432, y: 434 },
  { x: 338, y: 398 },
  { x: 248, y: 428 },
  { x: 196, y: 448 },
];

/** 6 个策略防御塔石基（对应场景 4 个石环空地及 2 处河畔高地）。 */
export const XMAS_PEDESTALS: readonly PedestalSlot[] = [
  { id: 0, x: 518, y: 196 },
  { id: 1, x: 288, y: 214 },
  { id: 2, x: 562, y: 390 },
  { id: 3, x: 778, y: 352 },
  { id: 4, x: 416, y: 224 },
  { id: 5, x: 258, y: 342 },
];

export const SANCTUARY_POS: Readonly<Waypoint> = { x: 162, y: 438 };

const SEGMENT_LENGTHS: number[] = [];
let TOTAL_PATH_LENGTH = 0;
for (let i = 0; i < XMAS_DEFENSE_WAYPOINTS.length - 1; i++) {
  const a = XMAS_DEFENSE_WAYPOINTS[i];
  const b = XMAS_DEFENSE_WAYPOINTS[i + 1];
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  SEGMENT_LENGTHS.push(len);
  TOTAL_PATH_LENGTH += len;
}

/** 按弧长进度 t ∈ [0, 1] 采样弯道位置与水平朝向，确保怪物转弯时视觉匀速移动。 */
export function sampleDefensePath(progress: number): { x: number; y: number; dx: number } {
  const clamped = Math.max(0, Math.min(1, progress));
  let targetDist = clamped * TOTAL_PATH_LENGTH;
  for (let i = 0; i < SEGMENT_LENGTHS.length; i++) {
    const segLen = SEGMENT_LENGTHS[i];
    const a = XMAS_DEFENSE_WAYPOINTS[i];
    const b = XMAS_DEFENSE_WAYPOINTS[i + 1];
    if (targetDist <= segLen || i === SEGMENT_LENGTHS.length - 1) {
      const ratio = segLen > 0 ? Math.max(0, Math.min(1, targetDist / segLen)) : 0;
      return {
        x: a.x + (b.x - a.x) * ratio,
        y: a.y + (b.y - a.y) * ratio,
        dx: b.x - a.x,
      };
    }
    targetDist -= segLen;
  }
  const last = XMAS_DEFENSE_WAYPOINTS[XMAS_DEFENSE_WAYPOINTS.length - 1];
  return { x: last.x, y: last.y, dx: -1 };
}

export const DEFENSE_TOWERS: Readonly<Record<XmasDefenseTowerKind, DefenseTowerDef>> = {
  bell: {
    kind: 'bell',
    name: '共鸣金铃塔',
    damages: [1.5, 2.3, 3.4],
    ranges: [185, 210, 235],
    cooldowns: [0.9, 0.74, 0.58],
    splashRadius: 72,
    slowSeconds: 0,
  },
  gift: {
    kind: 'gift',
    name: '礼物星辰炮',
    damages: [2.7, 4.1, 5.8],
    ranges: [205, 228, 255],
    cooldowns: [1.55, 1.32, 1.08],
    splashRadius: 0,
    slowSeconds: 2.4,
  },
};

export const DEFENSE_ENEMIES: Readonly<Record<XmasDefenseEnemyKind, DefenseEnemyDef>> = {
  snowimp: { kind: 'snowimp', name: '淘气小雪怪', hp: 5, speed: 0.028, trait: '雪径行进' },
  icecube: { kind: 'icecube', name: '滑冰冰块怪', hp: 4, speed: 0.043, trait: '冰面冲刺' },
  frost: { kind: 'frost', name: '寒雾霜灵', hp: 6, speed: 0.030, trait: '怕金铃破盾', weakTo: 'bell' },
  badsnowman: { kind: 'badsnowman', name: '重甲雪人', hp: 13, speed: 0.020, trait: '怕礼物破甲', armored: true, weakTo: 'gift' },
  snowcaptain: { kind: 'snowcaptain', name: '霜冠雪怪王', hp: 22, speed: 0.018, trait: '终章首领' },
};

export const DEFENSE_SONG_PLAYLIST: readonly DefenseSongLine[] = [
  { songId: 'jingle', songTitle: 'Jingle Bells', tower: 'bell', lineIndex: 0, lineCount: 8, text: 'Dashing through the snow', trackKey: 'jingle:0' },
  { songId: 'jingle', songTitle: 'Jingle Bells', tower: 'bell', lineIndex: 1, lineCount: 8, text: 'In a one horse open sleigh', trackKey: 'jingle:1' },
  { songId: 'jingle', songTitle: 'Jingle Bells', tower: 'bell', lineIndex: 2, lineCount: 8, text: 'Over the fields we go', trackKey: 'jingle:2' },
  { songId: 'jingle', songTitle: 'Jingle Bells', tower: 'bell', lineIndex: 3, lineCount: 8, text: 'Laughing all the way', trackKey: 'jingle:3' },
  { songId: 'jingle', songTitle: 'Jingle Bells', tower: 'bell', lineIndex: 4, lineCount: 8, text: 'Jingle bells, jingle bells', trackKey: 'jingle:4' },
  { songId: 'jingle', songTitle: 'Jingle Bells', tower: 'bell', lineIndex: 5, lineCount: 8, text: 'Jingle all the way', trackKey: 'jingle:5' },
  { songId: 'jingle', songTitle: 'Jingle Bells', tower: 'bell', lineIndex: 6, lineCount: 8, text: 'Oh what fun it is to ride', trackKey: 'jingle:6' },
  { songId: 'jingle', songTitle: 'Jingle Bells', tower: 'bell', lineIndex: 7, lineCount: 8, text: 'In a one horse open sleigh', trackKey: 'jingle:7' },

  { songId: 'wish', songTitle: 'We Wish You a Merry Christmas', tower: 'gift', lineIndex: 0, lineCount: 8, text: 'We wish you a Merry Christmas', trackKey: 'wish:0' },
  { songId: 'wish', songTitle: 'We Wish You a Merry Christmas', tower: 'gift', lineIndex: 1, lineCount: 8, text: 'We wish you a Merry Christmas', trackKey: 'wish:1' },
  { songId: 'wish', songTitle: 'We Wish You a Merry Christmas', tower: 'gift', lineIndex: 2, lineCount: 8, text: 'We wish you a Merry Christmas', trackKey: 'wish:2' },
  { songId: 'wish', songTitle: 'We Wish You a Merry Christmas', tower: 'gift', lineIndex: 3, lineCount: 8, text: 'And a Happy New Year', trackKey: 'wish:3' },
  { songId: 'wish', songTitle: 'We Wish You a Merry Christmas', tower: 'gift', lineIndex: 4, lineCount: 8, text: 'Good tidings we bring', trackKey: 'wish:4' },
  { songId: 'wish', songTitle: 'We Wish You a Merry Christmas', tower: 'gift', lineIndex: 5, lineCount: 8, text: 'To you and your kin', trackKey: 'wish:5' },
  { songId: 'wish', songTitle: 'We Wish You a Merry Christmas', tower: 'gift', lineIndex: 6, lineCount: 8, text: 'Good tidings for Christmas', trackKey: 'wish:6' },
  { songId: 'wish', songTitle: 'We Wish You a Merry Christmas', tower: 'gift', lineIndex: 7, lineCount: 8, text: 'And a Happy New Year', trackKey: 'wish:3' },
];

export const DEFENSE_WAVES: readonly DefenseWave[] = [
  { id: 0, lineTrigger: 0, timeTrigger: 0, enemies: [{ kind: 'snowimp', delay: 0.4 }, { kind: 'snowimp', delay: 3.2 }] },
  { id: 1, lineTrigger: 1, timeTrigger: 9, enemies: [{ kind: 'snowimp', delay: 0 }, { kind: 'snowimp', delay: 2.6 }] },
  { id: 2, lineTrigger: 2, timeTrigger: 17, enemies: [{ kind: 'frost', delay: 0 }, { kind: 'snowimp', delay: 2.4 }] },
  { id: 3, lineTrigger: 3, timeTrigger: 25, enemies: [{ kind: 'icecube', delay: 0 }, { kind: 'icecube', delay: 2.2 }] },
  { id: 4, lineTrigger: 4, timeTrigger: 33, enemies: [{ kind: 'frost', delay: 0 }, { kind: 'snowimp', delay: 2.0 }, { kind: 'icecube', delay: 3.8 }] },
  { id: 5, lineTrigger: 5, timeTrigger: 41, enemies: [{ kind: 'snowimp', delay: 0 }, { kind: 'frost', delay: 2.2 }] },
  { id: 6, lineTrigger: 6, timeTrigger: 49, enemies: [{ kind: 'icecube', delay: 0 }, { kind: 'icecube', delay: 1.8 }, { kind: 'frost', delay: 3.4 }] },
  { id: 7, lineTrigger: 7, timeTrigger: 57, enemies: [{ kind: 'badsnowman', delay: 0 }, { kind: 'frost', delay: 2.4 }] },
  { id: 8, lineTrigger: 8, timeTrigger: 65, enemies: [{ kind: 'badsnowman', delay: 0 }, { kind: 'snowimp', delay: 2.5 }] },
  { id: 9, lineTrigger: 9, timeTrigger: 73, enemies: [{ kind: 'icecube', delay: 0 }, { kind: 'frost', delay: 1.8 }, { kind: 'icecube', delay: 3.6 }] },
  { id: 10, lineTrigger: 10, timeTrigger: 81, enemies: [{ kind: 'badsnowman', delay: 0 }, { kind: 'icecube', delay: 2.2 }] },
  { id: 11, lineTrigger: 11, timeTrigger: 89, enemies: [{ kind: 'frost', delay: 0 }, { kind: 'badsnowman', delay: 2.0 }, { kind: 'frost', delay: 3.8 }] },
  { id: 12, lineTrigger: 12, timeTrigger: 97, enemies: [{ kind: 'icecube', delay: 0 }, { kind: 'badsnowman', delay: 1.8 }, { kind: 'snowimp', delay: 3.5 }] },
  { id: 13, lineTrigger: 13, timeTrigger: 105, enemies: [{ kind: 'frost', delay: 0 }, { kind: 'icecube', delay: 1.8 }, { kind: 'badsnowman', delay: 3.5 }] },
  { id: 14, lineTrigger: 14, timeTrigger: 113, enemies: [{ kind: 'snowcaptain', delay: 0 }, { kind: 'frost', delay: 2.2 }] },
  { id: 15, lineTrigger: 15, timeTrigger: 121, enemies: [{ kind: 'snowcaptain', delay: 0 }, { kind: 'badsnowman', delay: 2.0 }, { kind: 'icecube', delay: 3.5 }] },
];

const MAX_STEP = 1 / 30;

interface PendingSpawn {
  kind: XmasDefenseEnemyKind;
  at: number;
}

/**
 * 圣诞专属蜿蜒路径音乐塔防模拟器（完全独立于万圣节三路僵尸 Sim）：
 * - 完整两首 8 句圣诞歌（共 16 句），**唱完全曲之前绝不提前判胜**。
 * - 支持石基点选建造、1→2→3 级升级、开口音波直击、乐句爆发连击与每 4 句大合唱清屏波。
 */
export class XmasDefenseSim {
  readonly towers: DefenseTower[] = [];
  readonly enemies: DefenseEnemy[] = [];
  readonly stats: Stats = { hit: 0, partial: 0, miss: 0, silence: 0 };

  phase: XmasDefensePhase = 'playing';
  time = 0;
  lives = 5;
  energy = 0;
  stars = 0;
  completedLines = 0;
  combo = 0;
  maxCombo = 0;
  frenzyTimer = 0;
  selectedPedestal: number | undefined;

  private nextId = 1;
  private triggeredWaves = 0;
  private pendingSpawns: PendingSpawn[] = [];
  private consecutiveMisses = 0;
  private correctionTries = 0;

  readonly totalLines = DEFENSE_SONG_PLAYLIST.length;

  get currentLine(): DefenseSongLine {
    const idx = Math.min(this.completedLines, this.totalLines - 1);
    return DEFENSE_SONG_PLAYLIST[idx];
  }

  get allSongsCompleted(): boolean {
    return this.completedLines >= this.totalLines;
  }

  get ended(): boolean {
    return this.phase === 'won' || this.phase === 'lost';
  }

  get accuracy(): number {
    const { hit, partial, miss } = this.stats;
    const total = hit + partial + miss;
    return total === 0 ? 0 : (hit + partial / 2) / total;
  }

  selectPedestal(pedestalId: number | undefined): void {
    if (pedestalId !== undefined && (pedestalId < 0 || pedestalId >= XMAS_PEDESTALS.length)) return;
    this.selectedPedestal = pedestalId;
  }

  advance(dt: number): DefenseEvent[] {
    const events: DefenseEvent[] = [];
    let remaining = dt;
    while (remaining > 1e-9 && this.phase === 'playing') {
      const h = Math.min(remaining, MAX_STEP);
      this.step(h, events);
      remaining -= h;
    }
    return events;
  }

  judge(verdict: Verdict): DefenseEvent[] {
    const events: DefenseEvent[] = [];
    if (this.ended) return events;
    this.stats[verdict]++;

    if (this.phase === 'correcting') {
      this.correctionTries++;
      const passed = verdict === 'hit';
      if (!passed && this.correctionTries < DEFAULT_RULES.correctionAttempts) {
        events.push({ type: 'judged', verdict, energy: this.energy, combo: this.combo });
        return events;
      }
      this.phase = 'playing';
      this.consecutiveMisses = 0;
      events.push({ type: 'correctionEnded', passed });
      if (passed) {
        this.applySingSuccess('hit', events);
      } else {
        this.advanceSongLine(events);
        this.checkWon(events);
      }
      return events;
    }

    if (verdict === 'hit' || verdict === 'partial') {
      this.consecutiveMisses = 0;
      this.applySingSuccess(verdict, events);
      return events;
    }

    if (verdict === 'miss') {
      this.combo = 0;
      this.consecutiveMisses++;
      events.push({ type: 'judged', verdict, energy: this.energy, combo: 0 });
      if (this.consecutiveMisses >= DEFAULT_RULES.missesBeforeCorrection) {
        this.phase = 'correcting';
        this.correctionTries = 0;
        events.push({ type: 'correctionStarted' });
      }
      return events;
    }

    // silence: keep waiting on current line without dropping combo or lives
    events.push({ type: 'judged', verdict, energy: this.energy, combo: this.combo });
    return events;
  }

  private applySingSuccess(verdict: 'hit' | 'partial', events: DefenseEvent[]): void {
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    const gain = verdict === 'hit' ? 100 : 65;
    this.energy += gain;
    events.push({ type: 'judged', verdict, energy: this.energy, combo: this.combo });

    if (verdict === 'hit') {
      this.frenzyTimer = Math.max(this.frenzyTimer, 3.5);
    }

    const activeSongTower = this.currentLine.tower;
    while (this.energy >= 100) {
      if (!this.buildOrUpgradeTower(activeSongTower, events)) {
        this.energy = 100;
        break;
      }
      this.energy -= 100;
    }

    // Immediate Voice Strike against the lead enemy on path
    const lead = this.leadEnemy();
    if (lead) {
      const dmg = verdict === 'hit' ? 2.6 : 1.2;
      const pushed = verdict === 'partial';
      if (pushed) {
        lead.progress = Math.max(0, lead.progress - 0.045);
        this.syncEnemyPos(lead);
      }
      events.push({ type: 'voiceStrike', target: lead, damage: dmg, pushed });
      this.damageEnemy(lead, dmg, events);
    }

    this.advanceSongLine(events);
    this.checkWon(events);
  }

  private advanceSongLine(events: DefenseEvent[]): void {
    if (this.allSongsCompleted) return;
    const prevSongId = this.currentLine.songId;
    this.completedLines++;

    // Every 4 completed lines triggers a festive Chorus AoE shockwave!
    if (this.completedLines % 4 === 0) {
      const grand = this.completedLines >= this.totalLines;
      const dmg = grand ? 6.0 : 3.5;
      const snapshot = [...this.enemies];
      for (const enemy of snapshot) {
        enemy.chillTimer = Math.max(enemy.chillTimer, 2.5);
        this.damageEnemy(enemy, dmg, events);
      }
      events.push({ type: 'chorusWave', damage: dmg, grand, hitCount: snapshot.length });
    }

    if (!this.allSongsCompleted) {
      const next = this.currentLine;
      if (next.songId !== prevSongId) {
        events.push({
          type: 'songChanged',
          songId: next.songId,
          songTitle: next.songTitle,
          tower: next.tower,
        });
      }
    } else {
      // Permanent finale frenzy while finishing remaining stragglers after final line!
      this.frenzyTimer = Math.max(this.frenzyTimer, 30);
    }
  }

  private buildOrUpgradeTower(kind: XmasDefenseTowerKind, events: DefenseEvent[]): boolean {
    if (this.selectedPedestal !== undefined) {
      const existing = this.towers.find((t) => t.pedestalId === this.selectedPedestal);
      if (!existing) {
        const slot = XMAS_PEDESTALS[this.selectedPedestal];
        const tower: DefenseTower = {
          id: this.nextId++,
          pedestalId: slot.id,
          kind,
          x: slot.x,
          y: slot.y,
          level: 1,
          cooldown: 0,
        };
        this.towers.push(tower);
        events.push({ type: 'towerBuilt', tower });
        return true;
      }
      if (existing.level < 3) {
        existing.level = (existing.level + 1) as 1 | 2 | 3;
        events.push({ type: 'towerUpgraded', tower: existing });
        return true;
      }
    }

    // Smart auto: first fill empty pedestals nearest to the lead enemy (or start of path)
    const empty = XMAS_PEDESTALS.filter((p) => !this.towers.some((t) => t.pedestalId === p.id));
    if (empty.length > 0) {
      const focus = this.leadEnemy() ?? sampleDefensePath(0.28);
      empty.sort((a, b) => Math.hypot(a.x - focus.x, a.y - focus.y) - Math.hypot(b.x - focus.x, b.y - focus.y));
      const slot = empty[0];
      const tower: DefenseTower = {
        id: this.nextId++,
        pedestalId: slot.id,
        kind,
        x: slot.x,
        y: slot.y,
        level: 1,
        cooldown: 0,
      };
      this.towers.push(tower);
      events.push({ type: 'towerBuilt', tower });
      return true;
    }

    // Upgrade lowest-level tower (tie-break closest to lead enemy)
    const upgradable = this.towers.filter((t) => t.level < 3);
    if (upgradable.length === 0) return false;
    const focus = this.leadEnemy() ?? SANCTUARY_POS;
    upgradable.sort((a, b) => (a.level - b.level) || (Math.hypot(a.x - focus.x, a.y - focus.y) - Math.hypot(b.x - focus.x, b.y - focus.y)));
    const targetTower = upgradable[0];
    targetTower.level = (targetTower.level + 1) as 1 | 2 | 3;
    events.push({ type: 'towerUpgraded', tower: targetTower });
    return true;
  }

  private step(h: number, events: DefenseEvent[]): void {
    this.time += h;
    if (this.frenzyTimer > 0) {
      this.frenzyTimer = Math.max(0, this.frenzyTimer - h);
    }

    // Trigger any scheduled waves due by either line completion or elapsed time
    while (this.triggeredWaves < DEFENSE_WAVES.length) {
      const wave = DEFENSE_WAVES[this.triggeredWaves];
      if (this.completedLines < wave.lineTrigger && this.time < wave.timeTrigger) break;
      this.triggeredWaves++;
      for (const spec of wave.enemies) {
        this.pendingSpawns.push({ kind: spec.kind, at: this.time + spec.delay });
      }
    }

    // Spawn due wave members
    for (let i = this.pendingSpawns.length - 1; i >= 0; i--) {
      if (this.pendingSpawns[i].at <= this.time) {
        const spec = this.pendingSpawns.splice(i, 1)[0];
        const def = DEFENSE_ENEMIES[spec.kind];
        const pos = sampleDefensePath(0);
        const enemy: DefenseEnemy = {
          id: this.nextId++,
          def,
          progress: 0,
          x: pos.x,
          y: pos.y,
          dx: pos.dx,
          hp: def.hp,
          maxHp: def.hp,
          mistShield: spec.kind === 'frost',
          chillTimer: 0,
        };
        this.enemies.push(enemy);
        events.push({ type: 'enemySpawned', enemy });
      }
    }

    // Advance enemies along S-curve winding path
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.chillTimer > 0) e.chillTimer = Math.max(0, e.chillTimer - h);
      const speedMult = e.chillTimer > 0 ? 0.58 : 1;
      e.progress += e.def.speed * speedMult * h;
      if (e.progress >= 1) {
        this.enemies.splice(i, 1);
        this.lives = Math.max(0, this.lives - 1);
        events.push({ type: 'sanctuaryHit', enemy: e, livesLeft: this.lives });
        if (this.lives <= 0) {
          this.phase = 'lost';
          events.push({ type: 'lost' });
          return;
        }
      } else {
        this.syncEnemyPos(e);
      }
    }

    // Towers auto-target frontmost enemy in circular radius
    const speedFactor = this.allSongsCompleted ? 1.55 : this.frenzyTimer > 0 ? 1.35 : 1.0;
    for (const tower of this.towers) {
      tower.cooldown = Math.max(0, tower.cooldown - h * speedFactor);
      if (tower.cooldown > 0) continue;
      const def = DEFENSE_TOWERS[tower.kind];
      const lvlIdx = tower.level - 1;
      const range = def.ranges[lvlIdx];

      const inRange = this.enemies
        .filter((e) => Math.hypot(e.x - tower.x, e.y - tower.y) <= range)
        .sort((a, b) => b.progress - a.progress);
      if (inRange.length === 0) continue;

      const primary = inRange[0];
      const baseDmg = def.damages[lvlIdx];
      const splashTargets: DefenseEnemy[] = [];
      let shieldBroken = false;

      if (def.splashRadius > 0) {
        for (const candidate of [...this.enemies]) {
          if (Math.hypot(candidate.x - primary.x, candidate.y - primary.y) <= def.splashRadius) {
            const mult = candidate.id === primary.id ? 1 : 0.55;
            const res = this.applyTowerHit(candidate, tower.kind, baseDmg * mult, def.slowSeconds, events);
            if (res.shieldBroken) shieldBroken = true;
            if (candidate.id !== primary.id) splashTargets.push(candidate);
          }
        }
      } else {
        const res = this.applyTowerHit(primary, tower.kind, baseDmg, def.slowSeconds, events);
        shieldBroken = res.shieldBroken;
      }

      tower.cooldown = def.cooldowns[lvlIdx];
      events.push({ type: 'shot', tower, target: primary, splashTargets, shieldBroken });
    }

    this.checkWon(events);
  }

  private applyTowerHit(
    enemy: DefenseEnemy,
    towerKind: XmasDefenseTowerKind,
    rawDmg: number,
    slowSeconds: number,
    events: DefenseEvent[],
  ): { shieldBroken: boolean } {
    let dmg = rawDmg;
    let shieldBroken = false;
    if (enemy.mistShield) {
      if (towerKind === 'bell') {
        enemy.mistShield = false;
        shieldBroken = true;
        dmg *= 2.0;
      } else {
        dmg *= 0.5;
      }
    } else if (enemy.def.weakTo === towerKind) {
      dmg *= 1.3;
    }

    if (enemy.def.armored && towerKind !== 'gift') {
      dmg *= 0.65;
    }

    if (slowSeconds > 0) {
      enemy.chillTimer = Math.max(enemy.chillTimer, slowSeconds);
    }

    this.damageEnemy(enemy, dmg, events);
    return { shieldBroken };
  }

  private damageEnemy(enemy: DefenseEnemy, dmg: number, events: DefenseEvent[]): void {
    if (enemy.hp <= 0) return;
    enemy.hp -= dmg;
    if (enemy.hp <= 0) {
      const idx = this.enemies.indexOf(enemy);
      if (idx >= 0) this.enemies.splice(idx, 1);
      events.push({ type: 'enemyDefeated', enemy });
    }
  }

  private checkWon(events: DefenseEvent[]): void {
    if (this.ended) return;
    if (!this.allSongsCompleted) return;
    if (this.triggeredWaves < DEFENSE_WAVES.length || this.pendingSpawns.length > 0) return;
    if (this.enemies.length > 0) return;
    this.phase = 'won';
    const acc = this.accuracy;
    this.stars = acc >= DEFAULT_RULES.starThresholds[1] ? 3 : acc >= DEFAULT_RULES.starThresholds[0] ? 2 : 1;
    events.push({ type: 'won', stars: this.stars });
  }

  private leadEnemy(): DefenseEnemy | undefined {
    let best: DefenseEnemy | undefined;
    for (const e of this.enemies) {
      if (!best || e.progress > best.progress) best = e;
    }
    return best;
  }

  private syncEnemyPos(enemy: DefenseEnemy): void {
    const pos = sampleDefensePath(enemy.progress);
    enemy.x = pos.x;
    enemy.y = pos.y;
    enemy.dx = pos.dx;
  }
}
