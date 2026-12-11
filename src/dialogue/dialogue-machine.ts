// 回合制对话状态机：串联语言理解、追问合并、复述生成、提示阶梯与“用会”学习指标。

import { createLexiconIndex, DEFAULT_LEXICON, type LexiconIndex } from '../language/lexicon';
import { tokenize } from '../language/normalize';
import type {
  Alternative,
  IntentId,
  Lexicon,
  SceneCandidate,
  SceneGrammar,
  Understander,
  Understanding,
} from '../language/types';
import { RuleBasedUnderstander } from '../language/understand';
import { generateBuddyHintLine, generateBuddyMimic } from './baby-buddy';
import { generateClarification } from './clarify';
import { HintLadderTracker } from './hint-ladder';
import { generateRecast } from './recast';
import { extractRecastGaps } from './recast-gaps';
import { applyModification, mergePendingSlots } from './slot-merger';
import type {
  DialogueSummary,
  DialogueTurnOutcome,
  PendingClarification,
  RecastGap,
  TurnMetrics,
} from './types';

export interface DialogueMachineOptions {
  understander?: Understander;
  lexicon?: Lexicon;
  initialResidentLine?: string;
}

const DEFAULT_GREETING_BY_GAME: Readonly<Record<string, string>> = {
  lost_and_found: 'Oh no! My pet is lost! Can you tell me what it looks like?',
  magic_shop: 'Welcome to my magic shop! What would you like?',
  who_am_i: 'Guess what is hiding in the box! Ask me yes-or-no questions!',
  lend_a_hand: 'Oh dear, I need some help! Look at what is wrong!',
  grand_quest: 'Grrr! Who goes there? Tell me what you want!',
};

function isSimpleUniversal(intent: IntentId | undefined): boolean {
  return (
    intent === 'greet' ||
    intent === 'bye' ||
    intent === 'thank' ||
    intent === 'affirm' ||
    intent === 'deny' ||
    intent === 'repeat' ||
    intent === 'help'
  );
}

export class DialogueMachine {
  private scene: SceneGrammar;
  private readonly index: LexiconIndex;
  private readonly understander: Understander;
  private readonly hintLadder = new HintLadderTracker();

  private pending: PendingClarification | undefined;
  private lastResolved: { intent: IntentId; slots: Record<string, unknown> } | undefined;
  private lastResidentLine: string;

  private metrics: {
    totalTurns: number;
    understoodTurns: number;
    partialTurns: number;
    unknownTurns: number;
    silenceTurns: number;
    validWordCounts: number[];
    novelCombinationCount: number;
    clarifyCount: number;
    recastGapTurns: number;
    recastGapCount: number;
  } = {
    totalTurns: 0,
    understoodTurns: 0,
    partialTurns: 0,
    unknownTurns: 0,
    silenceTurns: 0,
    validWordCounts: [],
    novelCombinationCount: 0,
    clarifyCount: 0,
    recastGapTurns: 0,
    recastGapCount: 0,
  };

  constructor(scene: SceneGrammar, options: DialogueMachineOptions = {}) {
    this.scene = scene;
    const lexicon = options.lexicon ?? DEFAULT_LEXICON;
    this.index = createLexiconIndex(lexicon);
    this.understander = options.understander ?? new RuleBasedUnderstander(lexicon);
    this.lastResidentLine =
      options.initialResidentLine ?? DEFAULT_GREETING_BY_GAME[scene.gameType] ?? 'Hello! Can you help me?';
  }

  get currentScene(): SceneGrammar {
    return this.scene;
  }

  get pendingClarification(): PendingClarification | undefined {
    return this.pending;
  }

  get currentResidentLine(): string {
    return this.lastResidentLine;
  }

  /** 根据当前是否处于追问阶段，调整传给理解引擎的预期意图优先级。 */
  getEffectiveScene(): SceneGrammar {
    if (!this.pending) return this.scene;

    if (this.pending.missingSlots.includes('confirm_offer')) {
      return {
        ...this.scene,
        expectedIntents: ['affirm', 'deny', ...this.scene.expectedIntents],
      };
    }

    const filtered = this.scene.expectedIntents.filter((id) => id !== 'refine');
    return {
      ...this.scene,
      expectedIntents: ['refine', ...filtered],
    };
  }

  /** 更新当前场景候选集合（供失物招领在排除后同步缩小候选池），保留累计指标。 */
  updateSceneCandidates(candidates: readonly SceneCandidate[]): void {
    this.scene = { ...this.scene, candidates };
  }

  /** 切换当前委托场景（例如大委托三段流程切换），清空本段挂起状态但保留累计学习指标。 */
  setScene(scene: SceneGrammar, initialResidentLine?: string): void {
    this.scene = scene;
    this.pending = undefined;
    this.lastResolved = undefined;
    this.hintLadder.resetTurn();
    this.lastResidentLine =
      initialResidentLine ?? DEFAULT_GREETING_BY_GAME[scene.gameType] ?? 'Hello! Can you help me?';
  }

  processText(text: string): DialogueTurnOutcome {
    const trimmed = text.trim();
    return this.processInput(trimmed ? [{ transcript: trimmed, confidence: 1 }] : []);
  }

  processInput(alternatives: readonly Alternative[]): DialogueTurnOutcome {
    const understanding = this.understander.understand(alternatives, this.getEffectiveScene());
    this.metrics.totalTurns += 1;

    if (understanding.result === 'understood' || understanding.result === 'partial') {
      const words = tokenize(understanding.heard);
      if (words.length > 0) {
        this.metrics.validWordCounts.push(words.length);
      }
    }

    // 1. 沉默
    if (understanding.result === 'silence') {
      this.metrics.silenceTurns += 1;
      const level = this.hintLadder.onSilence();
      const residentLine = "Take your time! I'm listening.";
      const partnerLine = generateBuddyHintLine('silence', level, this.scene.hints);
      return this.buildOutcome('retry', understanding, undefined, {}, undefined, residentLine, partnerLine, false);
    }

    // 2. 没听懂（非英语 / Wh-问句拦截 / 超出范围）
    if (understanding.result === 'unknown') {
      this.metrics.unknownTurns += 1;
      const level = this.hintLadder.onUnknown(understanding.unknownReason);

      if (understanding.unknownReason === 'non_english') {
        const residentLine = 'Hmm? I only understand English!';
        const partnerLine = generateBuddyHintLine('non_english', level, this.scene.hints);
        return this.buildOutcome('retry', understanding, undefined, {}, undefined, residentLine, partnerLine, false);
      }

      if (understanding.slots.whQuestion === true) {
        const residentLine = "Haha, that's a secret! Ask me yes-or-no questions! Like 'Can it fly?'";
        this.lastResidentLine = residentLine;
        return this.buildOutcome('retry', understanding, undefined, understanding.slots, undefined, residentLine, undefined, false);
      }

      const residentLine = "Hmm? I didn't catch that. Can you say it again?";
      const partnerLine = generateBuddyHintLine('unknown', level, this.scene.hints);
      return this.buildOutcome('retry', understanding, undefined, {}, undefined, residentLine, partnerLine, false);
    }

    // 3. 挂起追问合并分支
    if (this.pending) {
      if (this.pending.missingSlots.includes('confirm_offer') && understanding.intent === 'deny') {
        this.pending = undefined;
        this.hintLadder.onProgress(false);
        const residentLine = 'Okay! Tell me what you want to give me.';
        this.lastResidentLine = residentLine;
        return this.buildOutcome('universal', understanding, 'deny', {}, undefined, residentLine, undefined, false);
      }

      const canMerge =
        understanding.intent === 'refine' ||
        understanding.intent === 'self_correct' ||
        understanding.intent === 'modify_request' ||
        understanding.intent === 'affirm' ||
        understanding.intent === this.pending.intent ||
        (this.pending.intent === 'describe' && understanding.intent === 'exclude');

      if (canMerge) {
        const merged = mergePendingSlots(this.pending, understanding, this.scene);
        if (merged.resolved) {
          this.pending = undefined;
          this.metrics.understoodTurns += 1;
          this.hintLadder.onProgress(true);
          this.lastResolved = { intent: merged.intent, slots: merged.slots };

          const isNovel = Boolean(understanding.novelCombination) || this.checkNovelSlots(merged.slots);
          if (isNovel) this.metrics.novelCombinationCount += 1;

          const recast = generateRecast(merged.intent, merged.slots, this.index);
          const residentLine = recast ?? 'Got it!';
          const partnerLine = generateBuddyMimic(
            merged.intent,
            merged.slots,
            this.metrics.understoodTurns,
            this.index,
          );
          this.lastResidentLine = residentLine;
          const outcome = this.buildOutcome(
            'resolved',
            understanding,
            merged.intent,
            merged.slots,
            recast,
            residentLine,
            partnerLine,
            isNovel,
          );
          this.hintLadder.resetTurn();
          return outcome;
        }

        // 合并后仍缺槽位，继续追问
        this.metrics.partialTurns += 1;
        this.metrics.clarifyCount += 1;
        this.hintLadder.onProgress(false);
        this.pending = {
          intent: merged.intent,
          accumulatedSlots: merged.slots,
          missingSlots: merged.missingSlots,
        };
        const residentLine = generateClarification(
          merged.intent,
          merged.slots,
          merged.missingSlots,
          this.scene,
          this.index,
        );
        this.lastResidentLine = residentLine;
        return this.buildOutcome(
          'clarify',
          understanding,
          merged.intent,
          merged.slots,
          undefined,
          residentLine,
          undefined,
          false,
        );
      }
    }

    // 4. 通用意图（无挂起或非确认流程）
    if (isSimpleUniversal(understanding.intent)) {
      this.metrics.understoodTurns += 1;
      if (understanding.intent === 'help') {
        const level = this.hintLadder.onHelp();
        const partnerLine = generateBuddyHintLine('help', level, this.scene.hints);
        return this.buildOutcome(
          'universal',
          understanding,
          'help',
          {},
          undefined,
          this.lastResidentLine,
          partnerLine,
          false,
        );
      }

      this.hintLadder.onProgress(false);
      let residentLine = this.lastResidentLine;
      if (understanding.intent === 'greet') residentLine = 'Hi there! Can you help me?';
      else if (understanding.intent === 'bye') residentLine = 'Bye bye! See you soon!';
      else if (understanding.intent === 'thank') residentLine = "You're welcome!";
      else if (understanding.intent === 'affirm') residentLine = 'Great!';
      else if (understanding.intent === 'deny') residentLine = 'Okay!';
      // repeat 保持 this.lastResidentLine 不变

      return this.buildOutcome(
        'universal',
        understanding,
        understanding.intent,
        understanding.slots,
        undefined,
        residentLine,
        undefined,
        false,
      );
    }

    // 5. 跨轮 modify_request / self_correct（已有上一轮已解决槽位时合并）
    if (
      (understanding.intent === 'modify_request' || understanding.intent === 'self_correct') &&
      this.lastResolved
    ) {
      const modified = applyModification(this.lastResolved.intent, this.lastResolved.slots, understanding);
      if (modified) {
        this.metrics.understoodTurns += 1;
        this.hintLadder.onProgress(true);
        this.lastResolved = { intent: modified.intent, slots: modified.slots };
        const isNovel = Boolean(understanding.novelCombination) || this.checkNovelSlots(modified.slots);
        if (isNovel) this.metrics.novelCombinationCount += 1;

        const recast = generateRecast(modified.intent, modified.slots, this.index);
        const residentLine = recast ?? 'Got it!';
        const partnerLine = generateBuddyMimic(
          modified.intent,
          modified.slots,
          this.metrics.understoodTurns,
          this.index,
        );
        this.lastResidentLine = residentLine;
        const outcome = this.buildOutcome(
          'resolved',
          understanding,
          modified.intent,
          modified.slots,
          recast,
          residentLine,
          partnerLine,
          isNovel,
        );
        this.hintLadder.resetTurn();
        return outcome;
      }
    }

    // 6. 半懂（发起追问）
    if (understanding.result === 'partial') {
      this.metrics.partialTurns += 1;
      this.metrics.clarifyCount += 1;
      this.hintLadder.onProgress(false);
      const intent = understanding.intent ?? this.scene.expectedIntents[0] ?? 'describe';
      const missingSlots = understanding.missingSlots ? [...understanding.missingSlots] : [];
      this.pending = {
        intent,
        accumulatedSlots: { ...understanding.slots },
        missingSlots,
      };
      const residentLine = generateClarification(intent, understanding.slots, missingSlots, this.scene, this.index);
      this.lastResidentLine = residentLine;
      return this.buildOutcome(
        'clarify',
        understanding,
        intent,
        understanding.slots,
        undefined,
        residentLine,
        undefined,
        false,
      );
    }

    // 7. 完整听懂的业务意图
    this.metrics.understoodTurns += 1;
    this.hintLadder.onProgress(true);
    const resolvedIntent = understanding.intent ?? this.scene.expectedIntents[0] ?? 'describe';
    const resolvedSlots = { ...understanding.slots };
    this.lastResolved = { intent: resolvedIntent, slots: resolvedSlots };

    const isNovel = Boolean(understanding.novelCombination);
    if (isNovel) this.metrics.novelCombinationCount += 1;

    const recast = generateRecast(resolvedIntent, resolvedSlots, this.index);
    // 只在单句直接听懂时提取复述差异：原话与复述对应同一句，比较才有意义。
    const gaps = recast ? extractRecastGaps(understanding, this.index) : [];
    if (gaps.length > 0) {
      this.metrics.recastGapTurns += 1;
      this.metrics.recastGapCount += gaps.length;
    }
    const residentLine = recast ?? 'Got it!';
    const partnerLine = generateBuddyMimic(
      resolvedIntent,
      resolvedSlots,
      this.metrics.understoodTurns,
      this.index,
    );
    this.lastResidentLine = residentLine;
    const outcome = this.buildOutcome(
      'resolved',
      understanding,
      resolvedIntent,
      resolvedSlots,
      recast,
      residentLine,
      partnerLine,
      isNovel,
      gaps,
    );
    this.hintLadder.resetTurn();
    return outcome;
  }

  getSummary(): DialogueSummary {
    const nonSilenceTurns =
      this.metrics.understoodTurns + this.metrics.partialTurns + this.metrics.unknownTurns;
    const understandingRate =
      nonSilenceTurns > 0 ? this.metrics.understoodTurns / nonSilenceTurns : 0;
    const wordSum = this.metrics.validWordCounts.reduce((acc, n) => acc + n, 0);
    const averageWordCount =
      this.metrics.validWordCounts.length > 0 ? wordSum / this.metrics.validWordCounts.length : 0;

    return {
      understandingRate,
      averageWordCount,
      maxHintLevel: this.hintLadder.maxLevelUsed,
      usedModelSentence: this.hintLadder.usedModelSentence,
      novelCombinationCount: this.metrics.novelCombinationCount,
    };
  }

  private checkNovelSlots(slots: Readonly<Record<string, unknown>>): boolean {
    const used = new Set<string>();
    const collect = (val: unknown) => {
      if (typeof val === 'string') {
        if (/^[a-z_]+:[a-z0-9_]+$/.test(val) && !val.startsWith('polite:') && !val.startsWith('prep:')) {
          used.add(val);
        }
        return;
      }
      if (Array.isArray(val)) {
        for (const item of val) collect(item);
        return;
      }
      if (val && typeof val === 'object') {
        for (const v of Object.values(val as Record<string, unknown>)) collect(v);
      }
    };
    collect(slots);
    if (used.size < 2) return false;

    const modelTokens = tokenize(this.scene.hints.modelSentence);
    const modelIds = new Set<string>();
    for (const tok of modelTokens) {
      for (const m of this.index.lookupPhrase(tok)) {
        if (m.matchType === 'exact' || m.matchType === 'synonym') {
          modelIds.add(m.concept.id);
        }
      }
    }
    return [...used].some((id) => !modelIds.has(id));
  }

  private snapshotMetrics(): TurnMetrics {
    return {
      totalTurns: this.metrics.totalTurns,
      understoodTurns: this.metrics.understoodTurns,
      partialTurns: this.metrics.partialTurns,
      unknownTurns: this.metrics.unknownTurns,
      silenceTurns: this.metrics.silenceTurns,
      validWordCounts: [...this.metrics.validWordCounts],
      maxHintLevel: this.hintLadder.maxLevelUsed,
      usedModelSentence: this.hintLadder.usedModelSentence,
      novelCombinationCount: this.metrics.novelCombinationCount,
      clarifyCount: this.metrics.clarifyCount,
      recastGapTurns: this.metrics.recastGapTurns,
      recastGapCount: this.metrics.recastGapCount,
    };
  }

  private buildOutcome(
    kind: DialogueTurnOutcome['kind'],
    understanding: Understanding,
    intent: IntentId | undefined,
    mergedSlots: Readonly<Record<string, unknown>>,
    recast: string | undefined,
    residentLine: string,
    partnerLine: string | undefined,
    isNovelCombination: boolean,
    gaps: readonly RecastGap[] = [],
  ): DialogueTurnOutcome {
    return {
      kind,
      understanding,
      intent,
      mergedSlots,
      recast,
      residentLine,
      partnerLine,
      hint: this.hintLadder.snapshot(this.scene.hints),
      isNovelCombination,
      gaps,
      metrics: this.snapshotMetrics(),
    };
  }
}
