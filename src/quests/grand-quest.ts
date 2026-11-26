// 区域大委托纯规则（坏脾气龙堵桥）：提问了解诉求 → 小卖部买三个苹果 → 回桥边交付，三段共用同一 DialogueMachine。

import { DialogueMachine } from '../dialogue/dialogue-machine';
import { formatNumberWord, pluralizeConcept } from '../dialogue/grammar-format';
import { createLexiconIndex, DEFAULT_LEXICON, type LexiconIndex } from '../language/lexicon';
import type { Alternative, HintLadder, Lexicon, SceneGrammar, Understander } from '../language/types';
import { buildNonResolvedTurnResult, computeStars, sproutsForTurn } from './scoring';
import type {
  BasketEntry,
  GrandQuestConfig,
  QuestCompletion,
  QuestSession,
  QuestStatus,
  QuestTurnResult,
  QuestViewState,
} from './types';

const DEFAULT_STAGE_HINTS: readonly [HintLadder, HintLadder, HintLadder] = [
  {
    visualCueId: 'cue_dragon_grumpy',
    keywords: ['whats', 'wrong', 'hungry'],
    modelSentence: "What's wrong? Are you hungry?",
  },
  {
    visualCueId: 'cue_shop_three_apples',
    keywords: ['three', 'red', 'apples'],
    modelSentence: 'Can I have three red apples, please?',
  },
  {
    visualCueId: 'cue_give_dragon_apples',
    keywords: ['here', 'three', 'apples'],
    modelSentence: 'Here are three red apples!',
  },
];

function stageScene(questId: string, stage: 0 | 1 | 2, hints: HintLadder): SceneGrammar {
  if (stage === 0) {
    return {
      sceneId: `${questId}_ask`,
      gameType: 'grand_quest',
      expectedIntents: ['ask_need', 'ask_yes_no'],
      vocabulary: [
        'feel:hungry', 'feel:cold', 'feel:angry', 'feel:thirsty',
        'food:apple', 'food:cake', 'color:red', 'number:3',
      ],
      hints,
    };
  }
  if (stage === 1) {
    return {
      sceneId: `${questId}_shop`,
      gameType: 'magic_shop',
      expectedIntents: ['request', 'modify_request', 'cancel_request'],
      vocabulary: ['food:apple', 'food:banana', 'food:cake', 'color:red', 'number:1', 'number:2', 'number:3', 'number:4', 'number:5'],
      hints,
    };
  }
  return {
    sceneId: `${questId}_deliver`,
    gameType: 'grand_quest',
    expectedIntents: ['offer', 'describe'],
    vocabulary: ['food:apple', 'color:red', 'number:3', 'food:ice_cream', 'clothing:scarf'],
    hints,
  };
}

export class GrandQuest implements QuestSession {
  readonly questId: string;
  readonly gameType = 'grand_quest' as const;

  private readonly dialogue: DialogueMachine;
  private readonly index: LexiconIndex;
  private readonly hintsByStage: readonly [HintLadder, HintLadder, HintLadder];
  private stage: 0 | 1 | 2 = 0;
  private dragonMood: 'grumpy' | 'hungry' | 'happy' = 'grumpy';
  private basket: BasketEntry[] = [];
  private statusValue: QuestStatus = 'active';
  private totalSprouts = 0;
  private misunderstandings = 0;
  private turns = 0;
  private completion: QuestCompletion | undefined;
  private lastResult: QuestTurnResult | undefined;

  constructor(
    config: GrandQuestConfig,
    options: { understander?: Understander; lexicon?: Lexicon } = {},
  ) {
    this.questId = config.questId;
    const lexicon = options.lexicon ?? DEFAULT_LEXICON;
    this.index = createLexiconIndex(lexicon);
    this.hintsByStage = config.hintsByStage ?? DEFAULT_STAGE_HINTS;
    this.dialogue = new DialogueMachine(this.scene, {
      understander: options.understander,
      lexicon,
      initialResidentLine: config.openingLine,
    });
  }

  get status(): QuestStatus {
    return this.statusValue;
  }

  get scene(): SceneGrammar {
    return stageScene(this.questId, this.stage, this.hintsByStage[this.stage]);
  }

  getViewState(): QuestViewState {
    const stageLabels = ['ask_dragon', 'shop_apples', 'deliver_apples'] as const;
    return {
      gameType: 'grand_quest',
      stage: this.stage,
      stageLabel: stageLabels[this.stage],
      dragonMood: this.dragonMood,
      basket: this.basket.map((b) => ({ ...b })),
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

    // 阶段 0：与堵桥小龙沟通，问出它到底想要什么
    if (this.stage === 0) {
      const cond = outcome.mergedSlots.condition;
      if (typeof cond === 'string' && cond !== 'feel:hungry' && cond !== 'feel:angry') {
        this.misunderstandings += 1;
        const earned = sproutsForTurn(outcome.kind, false, true);
        this.totalSprouts += earned;
        const res: QuestTurnResult = {
          status: 'active',
          dialogue: outcome,
          residentLine: "Puff! No, I'm a fire dragon—I'm not cold! Ask me what's wrong!",
          mood: 'curious',
          misunderstanding: true,
          sproutsEarned: earned,
          totalSprouts: this.totalSprouts,
          viewState: this.getViewState(),
        };
        this.lastResult = res;
        return res;
      }

      this.stage = 1;
      this.dragonMood = 'hungry';
      const nextScene = this.scene;
      const shopPrompt = "Grrr... I'm so hungry! I want three red apples! Please get them from the magic shop!";
      this.dialogue.setScene(nextScene, shopPrompt);
      const earned = sproutsForTurn(outcome.kind, false, true);
      this.totalSprouts += earned;
      const res: QuestTurnResult = {
        status: 'active',
        dialogue: outcome,
        residentLine: shopPrompt,
        mood: 'happy',
        misunderstanding: false,
        sproutsEarned: earned,
        totalSprouts: this.totalSprouts,
        viewState: this.getViewState(),
      };
      this.lastResult = res;
      return res;
    }

    // 阶段 1：去小卖部向店主请求 3 个苹果
    if (this.stage === 1) {
      if (outcome.intent === 'cancel_request') {
        this.basket = [];
        const earned = sproutsForTurn(outcome.kind, false, true);
        this.totalSprouts += earned;
        const res: QuestTurnResult = {
          status: 'active',
          dialogue: outcome,
          residentLine: "No problem! I'll put them back on the shelf.",
          mood: 'neutral',
          misunderstanding: false,
          sproutsEarned: earned,
          totalSprouts: this.totalSprouts,
          viewState: this.getViewState(),
        };
        this.lastResult = res;
        return res;
      }

      const items = Array.isArray(outcome.mergedSlots.items)
        ? (outcome.mergedSlots.items as readonly BasketEntry[])
        : [];
      const appleEntry = items.find((i) => i.item === 'food:apple');
      const otherEntry = items.find((i) => i.item !== 'food:apple');
      const recastPrefix = outcome.recast ? `${outcome.recast} ` : '';

      if (otherEntry) {
        this.misunderstandings += 1;
        const earned = sproutsForTurn(outcome.kind, false, true);
        this.totalSprouts += earned;
        const name = this.index.get(otherEntry.item);
        const label = name ? pluralizeConcept(name) : 'that';
        const res: QuestTurnResult = {
          status: 'active',
          dialogue: outcome,
          residentLine: `${recastPrefix}Haha! The dragon won't eat ${label}! He wants three red apples!`,
          mood: 'funny_misunderstanding',
          misunderstanding: true,
          sproutsEarned: earned,
          totalSprouts: this.totalSprouts,
          viewState: this.getViewState(),
        };
        this.lastResult = res;
        return res;
      }

      if (!appleEntry || appleEntry.quantity !== 3) {
        this.misunderstandings += 1;
        const earned = sproutsForTurn(outcome.kind, false, true);
        this.totalSprouts += earned;
        const gotWord = formatNumberWord(appleEntry?.quantity ?? 0);
        const res: QuestTurnResult = {
          status: 'active',
          dialogue: outcome,
          residentLine: `${recastPrefix}Oops! ${gotWord} won't fill up a hungry dragon—he asked for three apples!`,
          mood: 'funny_misunderstanding',
          misunderstanding: true,
          sproutsEarned: earned,
          totalSprouts: this.totalSprouts,
          viewState: this.getViewState(),
        };
        this.lastResult = res;
        return res;
      }

      this.basket = [{ ...appleEntry }];
      this.stage = 2;
      const deliverPrompt = `${recastPrefix}Hurry back to the bridge and give them to the dragon!`;
      this.dialogue.setScene(this.scene, deliverPrompt);
      const earned = sproutsForTurn(outcome.kind, false, true);
      this.totalSprouts += earned;
      const res: QuestTurnResult = {
        status: 'active',
        dialogue: outcome,
        residentLine: deliverPrompt,
        mood: 'happy',
        misunderstanding: false,
        sproutsEarned: earned,
        totalSprouts: this.totalSprouts,
        viewState: this.getViewState(),
      };
      this.lastResult = res;
      return res;
    }

    // 阶段 2：回桥边把苹果描述/递交给小龙
    const givenItem =
      typeof outcome.mergedSlots.item === 'string'
        ? outcome.mergedSlots.item
        : typeof outcome.mergedSlots.entity === 'string'
          ? outcome.mergedSlots.entity
          : undefined;
    const recastPrefix = outcome.recast ? `${outcome.recast} ` : '';

    if (givenItem !== 'food:apple') {
      this.misunderstandings += 1;
      const earned = sproutsForTurn(outcome.kind, false, true);
      this.totalSprouts += earned;
      const res: QuestTurnResult = {
        status: 'active',
        dialogue: outcome,
        residentLine: `${recastPrefix}Achoo! A puff of smoke! That's not my apples!`,
        mood: 'funny_misunderstanding',
        misunderstanding: true,
        sproutsEarned: earned,
        totalSprouts: this.totalSprouts,
        viewState: this.getViewState(),
      };
      this.lastResult = res;
      return res;
    }

    this.dragonMood = 'happy';
    this.statusValue = 'completed';
    const earned = sproutsForTurn(outcome.kind, true, true);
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
      residentLine: `${recastPrefix}Yum! Crunch, crunch! Thank you, helper! The bridge is open!`,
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
}
