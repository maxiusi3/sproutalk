import type { Verdict } from '../judge/judge';
import { DEFAULT_RULES, type Stats } from '../level/sim';

export type PromptKind = 'decorate' | 'sleigh' | 'gifts' | 'boss';
export type PromptPhase = 'playing' | 'correcting' | 'won' | 'lost';

export interface Cue {
  text: string;
  lang?: string;
}

export interface PromptOption {
  target: string;
  emoji: string;
}

export interface PromptItem {
  target: string;
  emoji: string;
  label?: string;
  demo: 'first' | 'always' | 'never';
  cue?: Cue;
  sung?: boolean;
  trackKey?: string;
  stage?: number;
  options?: readonly PromptOption[];
  obstacle?: 'high' | 'low' | 'house';
}

export interface PromptLevel {
  id: number;
  kind: PromptKind;
  title: string;
  lives: number;
  missCostsLife: boolean;
  missAdvances: boolean;
  prompts: readonly PromptItem[];
}

export interface PromptRules {
  missesBeforeCorrection: number;
  correctionAttempts: number;
  starThresholds: readonly [number, number];
}

export interface PromptPlan {
  cue?: Cue;
  demo?: { text: string; rate: number; sung: boolean };
}

export type PromptEvent =
  | { type: 'success'; verdict: 'hit' | 'partial'; item: PromptItem; index: number; bossHp: number; combo: number }
  | { type: 'stageChanged'; stage: number }
  | { type: 'fail'; item: PromptItem; lifeLost: boolean }
  | { type: 'silence' }
  | { type: 'correctionStarted' }
  | { type: 'correctionEnded'; passed: boolean }
  | { type: 'won'; stars: number }
  | { type: 'lost' };

/** 圣诞节点通用提示关卡状态机（寻宝、跑酷、NPC 解谜、Boss 战）。纯 TypeScript，不依赖浏览器。 */
export class PromptSim {
  readonly rules: PromptRules;
  readonly stats: Stats = { hit: 0, partial: 0, miss: 0, silence: 0 };
  index = 0;
  lives: number;
  phase: PromptPhase = 'playing';
  stars = 0;
  bossHp: number;
  combo = 0;
  maxCombo = 0;

  private consecutiveMisses = 0;
  private consecutiveSilences = 0;
  private correctionTries = 0;
  private readonly seenTargets = new Set<string>();

  constructor(readonly level: PromptLevel, rules: Partial<PromptRules> = {}) {
    if (level.prompts.length === 0) throw new Error(`level ${level.id}: no prompts`);
    this.rules = {
      missesBeforeCorrection: rules.missesBeforeCorrection ?? DEFAULT_RULES.missesBeforeCorrection,
      correctionAttempts: rules.correctionAttempts ?? DEFAULT_RULES.correctionAttempts,
      starThresholds: rules.starThresholds ?? DEFAULT_RULES.starThresholds,
    };
    this.lives = level.lives;
    this.bossHp = level.prompts.length;
  }

  get current(): PromptItem {
    return this.level.prompts[Math.min(this.index, this.level.prompts.length - 1)];
  }

  get ended(): boolean {
    return this.phase === 'won' || this.phase === 'lost';
  }

  get accuracy(): number {
    const { hit, partial, miss } = this.stats;
    const total = hit + partial + miss;
    return total === 0 ? 0 : (hit + partial / 2) / total;
  }

  /** 规划当前回合的提示音与示范方式。 */
  plan(): PromptPlan {
    if (this.ended) return {};
    const item = this.current;
    const sung = Boolean(item.sung);
    let demo: PromptPlan['demo'];
    if (this.phase === 'correcting') {
      demo = { text: item.target, rate: 0.65, sung };
    } else if (item.demo === 'always') {
      demo = { text: item.target, rate: 0.85, sung };
    } else if (item.demo === 'first' && !this.seenTargets.has(item.target.toLowerCase())) {
      demo = { text: item.target, rate: 0.85, sung };
    } else if (this.consecutiveSilences >= 2) {
      demo = { text: item.target, rate: 0.85, sung };
    }
    return {
      ...(item.cue ? { cue: item.cue } : {}),
      ...(demo ? { demo } : {}),
    };
  }

  judge(verdict: Verdict): PromptEvent[] {
    const events: PromptEvent[] = [];
    if (this.ended) return events;

    const item = this.current;
    this.stats[verdict]++;
    this.seenTargets.add(item.target.toLowerCase());

    if (verdict === 'silence') {
      this.consecutiveSilences++;
      events.push({ type: 'silence' });
      return events;
    }

    this.consecutiveSilences = 0;

    if (verdict === 'hit' || verdict === 'partial') {
      this.consecutiveMisses = 0;
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      if (this.phase === 'correcting') {
        this.phase = 'playing';
        this.correctionTries = 0;
        events.push({ type: 'correctionEnded', passed: true });
      }
      const completedIndex = this.index;
      this.index++;
      this.bossHp = Math.max(0, this.bossHp - 1);
      events.push({ type: 'success', verdict, item, index: completedIndex, bossHp: this.bossHp, combo: this.combo });
      if (this.index < this.level.prompts.length) {
        const nextStage = this.level.prompts[this.index].stage;
        if (nextStage !== undefined && item.stage !== undefined && nextStage !== item.stage) {
          events.push({ type: 'stageChanged', stage: nextStage });
        }
      }
      this.checkWon(events);
      return events;
    }

    // miss
    this.combo = 0;
    if (this.phase === 'correcting') {
      this.correctionTries++;
      events.push({ type: 'fail', item, lifeLost: false });
      if (this.correctionTries >= this.rules.correctionAttempts) {
        this.phase = 'playing';
        this.consecutiveMisses = 0;
        this.correctionTries = 0;
        events.push({ type: 'correctionEnded', passed: false });
        if (this.level.missAdvances) {
          this.index++;
          this.checkWon(events);
        }
      }
      return events;
    }

    const lifeLost = this.level.missCostsLife;
    if (lifeLost) this.lives--;
    events.push({ type: 'fail', item, lifeLost });
    if (this.lives <= 0) {
      this.lives = 0;
      this.phase = 'lost';
      events.push({ type: 'lost' });
      return events;
    }

    this.consecutiveMisses++;
    if (this.consecutiveMisses >= this.rules.missesBeforeCorrection) {
      this.phase = 'correcting';
      this.correctionTries = 0;
      events.push({ type: 'correctionStarted' });
    } else if (this.level.missAdvances) {
      this.index++;
      this.checkWon(events);
    }
    return events;
  }

  private checkWon(events: PromptEvent[]): void {
    if (this.index < this.level.prompts.length) return;
    this.phase = 'won';
    this.stars = this.starRating();
    events.push({ type: 'won', stars: this.stars });
  }

  private starRating(): number {
    const { hit, partial, miss } = this.stats;
    const total = hit + partial + miss;
    if (total === 0) return 1;
    const rate = (hit + partial / 2) / total;
    const [two, three] = this.rules.starThresholds;
    return rate >= three ? 3 : rate >= two ? 2 : 1;
  }
}
