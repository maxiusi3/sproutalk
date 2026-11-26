// 猜猜我是谁纯规则：隐藏生物特征表、5 种是非提问自动作答、候选排除与猜测核验。

import { DialogueMachine } from '../dialogue/dialogue-machine';
import { generateAskYesNoAnswer, generateGuessAnswer } from '../dialogue/recast';
import { createLexiconIndex, DEFAULT_LEXICON, type LexiconIndex } from '../language/lexicon';
import type { Alternative, Lexicon, SceneGrammar, Understander } from '../language/types';
import { buildNonResolvedTurnResult, computeStars, sproutsForTurn } from './scoring';
import type {
  CreatureProfile,
  QuestCompletion,
  QuestSession,
  QuestStatus,
  QuestTurnResult,
  QuestViewState,
  WhoAmIConfig,
} from './types';

export function evaluateCreatureQuestion(
  creature: CreatureProfile,
  slots: Readonly<Record<string, unknown>>,
  allCreatures: readonly CreatureProfile[],
): boolean {
  if (Array.isArray(slots.colors)) {
    const wanted = slots.colors.filter((c): c is string => typeof c === 'string');
    if (!wanted.every((c) => creature.colors.includes(c))) return false;
  } else if (typeof slots.color === 'string') {
    if (!creature.colors.includes(slots.color)) return false;
  }

  if (typeof slots.comparativeSize === 'string') {
    const targetSpecies = typeof slots.compareTarget === 'string' ? slots.compareTarget : 'animal:cat';
    const refCreature = allCreatures.find((c) => c.species === targetSpecies);
    const refRank = refCreature?.sizeRank ?? 2;
    if (slots.comparativeSize === 'bigger' || slots.comparativeSize === 'taller') {
      if (creature.sizeRank <= refRank) return false;
    } else if (slots.comparativeSize === 'smaller' || slots.comparativeSize === 'shorter') {
      if (creature.sizeRank >= refRank) return false;
    }
  } else if (typeof slots.size === 'string') {
    if (creature.size !== slots.size) return false;
  }

  if (Array.isArray(slots.abilities) && slots.abilities.length > 0) {
    const asked = slots.abilities.filter((a): a is string => typeof a === 'string');
    if (!asked.some((a) => creature.abilities.includes(a))) return false;
  }

  if (Array.isArray(slots.features) && slots.features.length > 0) {
    const asked = slots.features.filter((f): f is string => typeof f === 'string');
    if (!asked.every((f) => creature.features.includes(f))) return false;
  }

  if (typeof slots.diet === 'string') {
    if (!creature.diets.includes(slots.diet)) return false;
  }

  if (typeof slots.habitat === 'string') {
    if (!creature.habitats.includes(slots.habitat)) return false;
  }

  return true;
}

export class WhoAmIQuest implements QuestSession {
  readonly questId: string;
  readonly gameType = 'who_am_i' as const;
  readonly scene: SceneGrammar;

  private readonly secret: CreatureProfile;
  private readonly dialogue: DialogueMachine;
  private readonly index: LexiconIndex;
  private statusValue: QuestStatus = 'active';
  private remainingIds: string[];
  private revealedSecretId: string | undefined;
  private askedHistory: { question: string; answer: boolean }[] = [];
  private totalSprouts = 0;
  private misunderstandings = 0;
  private turns = 0;
  private completion: QuestCompletion | undefined;
  private lastResult: QuestTurnResult | undefined;

  constructor(
    private readonly config: WhoAmIConfig,
    options: { understander?: Understander; lexicon?: Lexicon } = {},
  ) {
    const found = config.creatures.find((c) => c.id === config.secretId);
    if (!found) {
      throw new Error(`WhoAmIQuest: secretId "${config.secretId}" not found in creatures`);
    }
    this.secret = found;
    this.questId = config.questId;
    const lexicon = options.lexicon ?? DEFAULT_LEXICON;
    this.index = createLexiconIndex(lexicon);
    this.remainingIds = config.creatures.map((c) => c.id);
    this.scene = {
      sceneId: config.questId,
      gameType: 'who_am_i',
      expectedIntents: ['ask_yes_no', 'guess'],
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
      gameType: 'who_am_i',
      creatures: this.config.creatures,
      remainingIds: [...this.remainingIds],
      ...(this.revealedSecretId ? { revealedSecretId: this.revealedSecretId } : {}),
      askedHistory: [...this.askedHistory],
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

    if (outcome.intent === 'guess') {
      const guessedSpecies = outcome.mergedSlots.species;
      const accessories = Array.isArray(outcome.mergedSlots.accessories)
        ? outcome.mergedSlots.accessories.filter((a): a is string => typeof a === 'string')
        : [];
      const secretAcc = this.secret.accessories ?? [];
      const accOk = accessories.length === 0 || accessories.every((a) => secretAcc.includes(a));
      const correct = guessedSpecies === this.secret.species && accOk;

      if (correct) {
        this.statusValue = 'completed';
        this.revealedSecretId = this.secret.id;
        this.remainingIds = [this.secret.id];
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
          residentLine: generateGuessAnswer(outcome.mergedSlots, true, this.index),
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

      // 猜错物种 → 搞笑误会，排除该物种
      this.misunderstandings += 1;
      this.remainingIds = this.remainingIds.filter((id) => {
        if (id === this.secret.id) return true;
        const c = this.config.creatures.find((x) => x.id === id);
        return c ? c.species !== guessedSpecies : true;
      });
      const earned = sproutsForTurn(outcome.kind, false);
      this.totalSprouts += earned;
      const res: QuestTurnResult = {
        status: 'active',
        dialogue: outcome,
        residentLine: generateGuessAnswer(outcome.mergedSlots, false, this.index),
        mood: 'funny_misunderstanding',
        misunderstanding: true,
        sproutsEarned: earned,
        totalSprouts: this.totalSprouts,
        viewState: this.getViewState(),
      };
      this.lastResult = res;
      return res;
    }

    // 处理 ask_yes_no 是非提问
    const answer = evaluateCreatureQuestion(this.secret, outcome.mergedSlots, this.config.creatures);
    this.askedHistory.push({ question: outcome.understanding.heard, answer });
    this.remainingIds = this.remainingIds.filter((id) => {
      if (id === this.secret.id) return true;
      const creature = this.config.creatures.find((c) => c.id === id);
      if (!creature) return false;
      return evaluateCreatureQuestion(creature, outcome.mergedSlots, this.config.creatures) === answer;
    });

    const earned = sproutsForTurn(outcome.kind, false);
    this.totalSprouts += earned;
    const res: QuestTurnResult = {
      status: 'active',
      dialogue: outcome,
      residentLine: generateAskYesNoAnswer(outcome.mergedSlots, answer, this.index),
      mood: answer ? 'happy' : 'curious',
      misunderstanding: false,
      sproutsEarned: earned,
      totalSprouts: this.totalSprouts,
      viewState: this.getViewState(),
    };
    this.lastResult = res;
    return res;
  }
}
