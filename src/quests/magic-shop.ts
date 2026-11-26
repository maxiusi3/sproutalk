// 魔法小卖部纯规则：单/多项配方匹配、严格按量出货与大锅搞笑误会。

import { DialogueMachine } from '../dialogue/dialogue-machine';
import { formatNumberWord, pluralizeConcept } from '../dialogue/grammar-format';
import { createLexiconIndex, DEFAULT_LEXICON, type LexiconIndex } from '../language/lexicon';
import type { Alternative, Lexicon, SceneGrammar, Understander } from '../language/types';
import { buildNonResolvedTurnResult, computeStars, sproutsForTurn } from './scoring';
import type {
  BasketEntry,
  MagicShopConfig,
  QuestCompletion,
  QuestSession,
  QuestStatus,
  QuestTurnResult,
  QuestViewState,
  RecipeRequirement,
} from './types';

function entrySatisfiesRequirement(entry: BasketEntry, req: RecipeRequirement): boolean {
  if (entry.item !== req.item) return false;
  if (req.quantity !== undefined && entry.quantity !== req.quantity) return false;
  if (req.quantifier !== undefined && entry.quantifier !== req.quantifier && entry.quantity === undefined) {
    return false;
  }
  if (req.color !== undefined && entry.color !== undefined && entry.color !== req.color) {
    return false;
  }
  if (req.size !== undefined && entry.size !== undefined && entry.size !== req.size) {
    return false;
  }
  return true;
}

export class MagicShopQuest implements QuestSession {
  readonly questId: string;
  readonly gameType = 'magic_shop' as const;
  readonly scene: SceneGrammar;

  private readonly dialogue: DialogueMachine;
  private readonly index: LexiconIndex;
  private statusValue: QuestStatus = 'active';
  private basket: BasketEntry[] = [];
  private lastCauldronEffect: string | undefined;
  private totalSprouts = 0;
  private misunderstandings = 0;
  private turns = 0;
  private completion: QuestCompletion | undefined;
  private lastResult: QuestTurnResult | undefined;

  constructor(
    private readonly config: MagicShopConfig,
    options: { understander?: Understander; lexicon?: Lexicon } = {},
  ) {
    this.questId = config.questId;
    const lexicon = options.lexicon ?? DEFAULT_LEXICON;
    this.index = createLexiconIndex(lexicon);
    this.scene = {
      sceneId: config.questId,
      gameType: 'magic_shop',
      expectedIntents: ['request', 'modify_request', 'cancel_request'],
      vocabulary: config.vocabulary,
      hints: config.hints,
    };
    this.dialogue = new DialogueMachine(this.scene, {
      understander: options.understander,
      lexicon,
      initialResidentLine: config.openingLine,
    });
  }

  get status(): QuestStatus {
    return this.statusValue;
  }

  getViewState(): QuestViewState {
    return {
      gameType: 'magic_shop',
      recipe: this.config.recipe,
      basket: this.basket.map((b) => ({ ...b })),
      ...(this.lastCauldronEffect ? { lastCauldronEffect: this.lastCauldronEffect } : {}),
    };
  }

  getCompletion(): QuestCompletion | undefined {
    return this.completion;
  }

  submitText(text: string): QuestTurnResult {
    const trimmed = text.trim();
    return this.submitInput(trimmed ? [{ transcript: trimmed, confidence: 1 }] : []);
  }

  submitInput(alternatives: readonly Alternative[]): QuestTurnResult {
    if (this.statusValue === 'completed' && this.lastResult) {
      return this.lastResult;
    }

    this.turns += 1;
    const outcome = this.dialogue.processInput(alternatives);
    if (outcome.kind !== 'resolved') {
      const res = buildNonResolvedTurnResult(outcome, this.totalSprouts, this.getViewState());
      this.lastResult = res;
      return res;
    }

    if (outcome.intent === 'cancel_request') {
      this.basket = [];
      this.lastCauldronEffect = undefined;
      const earned = sproutsForTurn(outcome.kind, false);
      this.totalSprouts += earned;
      const res: QuestTurnResult = {
        status: 'active',
        dialogue: outcome,
        residentLine: "No problem! I'll put everything back on the shelf.",
        mood: 'neutral',
        misunderstanding: false,
        sproutsEarned: earned,
        totalSprouts: this.totalSprouts,
        viewState: this.getViewState(),
      };
      this.lastResult = res;
      return res;
    }

    const incomingItems = Array.isArray(outcome.mergedSlots.items)
      ? (outcome.mergedSlots.items as readonly BasketEntry[])
      : [];

    for (const incoming of incomingItems) {
      const existingIdx = this.basket.findIndex((b) => b.item === incoming.item);
      if (existingIdx >= 0) {
        this.basket[existingIdx] = { ...incoming };
      } else {
        this.basket.push({ ...incoming });
      }
    }

    const recastPrefix = outcome.recast ? `${outcome.recast} ` : '';

    // 校验篮子里的物品与配方
    for (let i = 0; i < this.basket.length; i++) {
      const entry = this.basket[i];
      const req = this.config.recipe.find((r) => r.item === entry.item);

      if (!req) {
        this.basket.splice(i, 1);
        this.misunderstandings += 1;
        this.lastCauldronEffect = 'wrong_ingredient_poof';
        const earned = sproutsForTurn(outcome.kind, false);
        this.totalSprouts += earned;
        const itemConcept = this.index.get(entry.item);
        const itemName = itemConcept ? pluralizeConcept(itemConcept) : 'that';
        const res: QuestTurnResult = {
          status: 'active',
          dialogue: outcome,
          residentLine: `${recastPrefix}Whoa—POOF! Purple bubbles! We don't need ${itemName} in this potion! Let's try again!`,
          mood: 'funny_misunderstanding',
          misunderstanding: true,
          sproutsEarned: earned,
          totalSprouts: this.totalSprouts,
          viewState: this.getViewState(),
        };
        this.lastResult = res;
        return res;
      }

      if (req.quantity !== undefined && entry.quantity !== req.quantity) {
        this.basket.splice(i, 1);
        this.misunderstandings += 1;
        const tooMany = (entry.quantity ?? 0) > req.quantity;
        this.lastCauldronEffect = tooMany ? 'too_many_splash' : 'not_enough_fizz';
        const earned = sproutsForTurn(outcome.kind, false);
        this.totalSprouts += earned;
        const itemConcept = this.index.get(req.item);
        const pluralName = itemConcept ? pluralizeConcept(itemConcept) : 'those';
        const reaction = tooMany
          ? `Whoa—SPLASH! Too many ${pluralName}! The pot is bubbling over!`
          : `Fizzle... only ${formatNumberWord(entry.quantity ?? 0)}? We need ${formatNumberWord(req.quantity)} ${pluralName}!`;
        const res: QuestTurnResult = {
          status: 'active',
          dialogue: outcome,
          residentLine: `${recastPrefix}${reaction} Let's try again!`,
          mood: 'funny_misunderstanding',
          misunderstanding: true,
          sproutsEarned: earned,
          totalSprouts: this.totalSprouts,
          viewState: this.getViewState(),
        };
        this.lastResult = res;
        return res;
      }

      if (req.color !== undefined && entry.color !== undefined && entry.color !== req.color) {
        this.basket.splice(i, 1);
        this.misunderstandings += 1;
        this.lastCauldronEffect = 'wrong_color_smoke';
        const earned = sproutsForTurn(outcome.kind, false);
        this.totalSprouts += earned;
        const wantedColor = this.index.get(req.color)?.canonical ?? 'the right color';
        const res: QuestTurnResult = {
          status: 'active',
          dialogue: outcome,
          residentLine: `${recastPrefix}Poof! Funny smoke! Check the recipe—we need ${wantedColor} ones!`,
          mood: 'funny_misunderstanding',
          misunderstanding: true,
          sproutsEarned: earned,
          totalSprouts: this.totalSprouts,
          viewState: this.getViewState(),
        };
        this.lastResult = res;
        return res;
      }
    }

    // 检查是否整份配方都已集齐
    const allSatisfied = this.config.recipe.every((req) =>
      this.basket.some((b) => entrySatisfiesRequirement(b, req)),
    );

    if (allSatisfied) {
      this.statusValue = 'completed';
      this.lastCauldronEffect = 'sparkle_success';
      const earned = sproutsForTurn(outcome.kind, true);
      this.totalSprouts += earned;
      const summary = this.dialogue.getSummary();
      this.completion = {
        questId: this.questId,
        stars: computeStars(summary, this.misunderstandings),
        totalSprouts: this.totalSprouts,
        misunderstandings: this.misunderstandings,
        turns: this.turns,
        summary,
      };
      const res: QuestTurnResult = {
        status: 'completed',
        dialogue: outcome,
        residentLine: `${recastPrefix}Sparkle! The magic potion is ready!`,
        mood: 'celebrate',
        misunderstanding: false,
        sproutsEarned: earned,
        totalSprouts: this.totalSprouts,
        completion: this.completion,
        viewState: this.getViewState(),
      };
      this.lastResult = res;
      return res;
    }

    // 部分配方正确，继续向店主索要剩余物品
    this.lastCauldronEffect = undefined;
    const earned = sproutsForTurn(outcome.kind, false);
    this.totalSprouts += earned;
    const res: QuestTurnResult = {
      status: 'active',
      dialogue: outcome,
      residentLine: `${recastPrefix}Nice! What else do you need?`,
      mood: 'happy',
      misunderstanding: false,
      sproutsEarned: earned,
      totalSprouts: this.totalSprouts,
      viewState: this.getViewState(),
    };
    this.lastResult = res;
    return res;
  }
}
