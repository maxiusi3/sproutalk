// 帮帮忙纯规则：居民需求、背包物品核验、属性×需求合适性判断与搞笑误会。

import { DialogueMachine } from '../dialogue/dialogue-machine';
import { generateOfferRecast } from '../dialogue/recast';
import { createLexiconIndex, DEFAULT_LEXICON, type LexiconIndex } from '../language/lexicon';
import type { Alternative, Lexicon, SceneGrammar, Understander } from '../language/types';
import { buildNonResolvedTurnResult, computeStars, sproutsForTurn } from './scoring';
import type {
  LendAHandConfig,
  QuestCompletion,
  QuestSession,
  QuestStatus,
  QuestTurnResult,
  QuestViewState,
} from './types';

export class LendAHandQuest implements QuestSession {
  readonly questId: string;
  readonly gameType = 'lend_a_hand' as const;
  readonly scene: SceneGrammar;

  private readonly dialogue: DialogueMachine;
  private readonly index: LexiconIndex;
  private statusValue: QuestStatus = 'active';
  private lastGivenItem: string | undefined;
  private totalSprouts = 0;
  private misunderstandings = 0;
  private turns = 0;
  private completion: QuestCompletion | undefined;
  private lastResult: QuestTurnResult | undefined;

  constructor(
    private readonly config: LendAHandConfig,
    options: { understander?: Understander; lexicon?: Lexicon } = {},
  ) {
    this.questId = config.questId;
    const lexicon = options.lexicon ?? DEFAULT_LEXICON;
    this.index = createLexiconIndex(lexicon);
    this.scene = {
      sceneId: config.questId,
      gameType: 'lend_a_hand',
      expectedIntents: ['offer', 'ask_need'],
      vocabulary: config.vocabulary,
      appropriateness: [{ need: config.need, requiredTrait: config.requiredTrait }],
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
      gameType: 'lend_a_hand',
      need: this.config.need,
      backpackItems: this.config.backpackItems,
      ...(this.lastGivenItem ? { lastGivenItem: this.lastGivenItem } : {}),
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

    if (outcome.intent === 'ask_need') {
      const cond = outcome.mergedSlots.condition;
      let residentLine = this.config.openingLine;
      if (typeof cond === 'string') {
        residentLine =
          cond === this.config.need
            ? `Yes! ${this.config.openingLine}`
            : `No, I'm not feeling that! ${this.config.openingLine}`;
      }
      const earned = sproutsForTurn(outcome.kind, false);
      this.totalSprouts += earned;
      const res: QuestTurnResult = {
        status: 'active',
        dialogue: outcome,
        residentLine,
        mood: 'curious',
        misunderstanding: false,
        sproutsEarned: earned,
        totalSprouts: this.totalSprouts,
        viewState: this.getViewState(),
      };
      this.lastResult = res;
      return res;
    }

    const itemId = typeof outcome.mergedSlots.item === 'string' ? outcome.mergedSlots.item : '';
    this.lastGivenItem = itemId || undefined;

    if (!(this.config.backpackItems as readonly string[]).includes(itemId)) {
      this.misunderstandings += 1;
      const earned = sproutsForTurn(outcome.kind, false);
      this.totalSprouts += earned;
      const res: QuestTurnResult = {
        status: 'active',
        dialogue: outcome,
        residentLine: "Oh, I don't see that in your backpack! Look at what you have!",
        mood: 'confused',
        misunderstanding: true,
        sproutsEarned: earned,
        totalSprouts: this.totalSprouts,
        viewState: this.getViewState(),
      };
      this.lastResult = res;
      return res;
    }

    const itemConcept = this.index.get(itemId);
    const appropriate = itemConcept?.traits?.[this.config.requiredTrait] === true;

    if (appropriate) {
      this.statusValue = 'completed';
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
        residentLine: generateOfferRecast(outcome.mergedSlots, { appropriate: true }, this.index),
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

    // 递了背包里有但不合适的物品 → 搞笑误会
    this.misunderstandings += 1;
    const earned = sproutsForTurn(outcome.kind, false);
    this.totalSprouts += earned;
    const funnyReaction = this.config.funnyReactions[itemId] ?? 'Oops, that did not work!';
    const res: QuestTurnResult = {
      status: 'active',
      dialogue: outcome,
      residentLine: generateOfferRecast(
        outcome.mergedSlots,
        { appropriate: false, funnyReaction, neededHint: this.config.neededHint },
        this.index,
      ),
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
