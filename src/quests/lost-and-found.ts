// 失物招领纯规则：候选宠物过滤、排除、歧义追问与选错搞笑误会。

import { generateClarification } from '../dialogue/clarify';
import { DialogueMachine } from '../dialogue/dialogue-machine';
import { createLexiconIndex, DEFAULT_LEXICON, type LexiconIndex } from '../language/lexicon';
import type { Alternative, Lexicon, SceneCandidate, SceneGrammar, Understander } from '../language/types';
import { buildNonResolvedTurnResult, computeStars, sproutsForTurn } from './scoring';
import type {
  LostAndFoundConfig,
  PetCandidate,
  QuestCompletion,
  QuestSession,
  QuestStatus,
  QuestTurnResult,
  QuestViewState,
} from './types';

function candidateColors(cand: PetCandidate): readonly string[] {
  return cand.colors && cand.colors.length > 0 ? cand.colors : [cand.color];
}

function matchesSlots(cand: PetCandidate, slots: Readonly<Record<string, unknown>>): boolean {
  if (typeof slots.entity === 'string' && cand.entity !== slots.entity) {
    return false;
  }

  const colors = candidateColors(cand);
  if (Array.isArray(slots.colors)) {
    const wanted = slots.colors.filter((c): c is string => typeof c === 'string');
    if (!wanted.every((c) => colors.includes(c))) return false;
  } else if (typeof slots.color === 'string') {
    if (!colors.includes(slots.color)) return false;
  }

  if (typeof slots.size === 'string' && cand.size !== slots.size) {
    return false;
  }
  if (typeof slots.shape === 'string' && cand.shape !== slots.shape) {
    return false;
  }

  if (Array.isArray(slots.accessories)) {
    const wantedAcc = slots.accessories.filter((a): a is string => typeof a === 'string');
    if (!wantedAcc.every((a) => cand.accessories.includes(a))) return false;
  }

  if (Array.isArray(slots.features)) {
    const candFeat = cand.features ?? [];
    const wantedFeat = slots.features.filter((f): f is string => typeof f === 'string');
    if (!wantedFeat.every((f) => candFeat.includes(f))) return false;
  }

  if (Array.isArray(slots.excludedColors)) {
    const badColors = slots.excludedColors.filter((c): c is string => typeof c === 'string');
    if (badColors.some((c) => colors.includes(c))) return false;
  }
  if (Array.isArray(slots.excludedSizes)) {
    const badSizes = slots.excludedSizes.filter((s): s is string => typeof s === 'string');
    if (badSizes.includes(cand.size)) return false;
  }
  if (Array.isArray(slots.excludedAccessories)) {
    const badAcc = slots.excludedAccessories.filter((a): a is string => typeof a === 'string');
    if (badAcc.some((a) => cand.accessories.includes(a))) return false;
  }

  return true;
}

function toSceneCandidates(pets: readonly PetCandidate[]): SceneCandidate[] {
  return pets.map((p) => ({
    id: p.id,
    entity: p.entity,
    color: p.color,
    ...(p.colors ? { colors: p.colors } : {}),
    size: p.size,
    accessories: p.accessories,
    ...(p.features ? { features: p.features } : {}),
  }));
}

export class LostAndFoundQuest implements QuestSession {
  readonly questId: string;
  readonly gameType = 'lost_and_found' as const;
  readonly scene: SceneGrammar;

  private readonly dialogue: DialogueMachine;
  private readonly index: LexiconIndex;
  private statusValue: QuestStatus = 'active';
  private remainingIds: string[];
  private pickedWrongId: string | undefined;
  private totalSprouts = 0;
  private misunderstandings = 0;
  private turns = 0;
  private completion: QuestCompletion | undefined;
  private lastResult: QuestTurnResult | undefined;

  constructor(
    private readonly config: LostAndFoundConfig,
    options: { understander?: Understander; lexicon?: Lexicon } = {},
  ) {
    this.questId = config.questId;
    const lexicon = options.lexicon ?? DEFAULT_LEXICON;
    this.index = createLexiconIndex(lexicon);
    this.remainingIds = config.candidates.map((c) => c.id);
    this.scene = {
      sceneId: config.questId,
      gameType: 'lost_and_found',
      expectedIntents: ['describe', 'refine', 'exclude'],
      vocabulary: config.vocabulary,
      candidates: toSceneCandidates(config.candidates),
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
      gameType: 'lost_and_found',
      targetId: this.config.targetId,
      candidates: this.config.candidates,
      remainingIds: [...this.remainingIds],
      ...(this.pickedWrongId ? { pickedWrongId: this.pickedWrongId } : {}),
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

    const currentPool = this.config.candidates.filter((c) => this.remainingIds.includes(c.id));
    let matches = currentPool.filter((c) => matchesSlots(c, outcome.mergedSlots));
    // 如果在窄化池里无命中（玩家换了完整新描述或自我纠正），回退在全部候选上重新匹配
    if (matches.length === 0 && currentPool.length < this.config.candidates.length) {
      matches = this.config.candidates.filter((c) => matchesSlots(c, outcome.mergedSlots));
    }

    const recastPrefix = outcome.recast ? `${outcome.recast} ` : '';

    // 1. 唯一命中
    if (matches.length === 1) {
      const hitPet = matches[0];
      if (hitPet.id === this.config.targetId) {
        this.remainingIds = [hitPet.id];
        this.pickedWrongId = undefined;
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
          residentLine: `${recastPrefix}Yes! That's my pet! Thank you!`,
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

      // 唯一命中但选错了宠物 → 搞笑误会，不判失败，重置候选池
      this.misunderstandings += 1;
      this.pickedWrongId = hitPet.id;
      this.remainingIds = this.config.candidates.map((c) => c.id);
      this.dialogue.updateSceneCandidates(toSceneCandidates(this.config.candidates));
      const earned = sproutsForTurn(outcome.kind, false);
      this.totalSprouts += earned;
      const res: QuestTurnResult = {
        status: 'active',
        dialogue: outcome,
        residentLine: `${recastPrefix}${hitPet.funnyWrongLine}`,
        mood: 'funny_misunderstanding',
        misunderstanding: true,
        sproutsEarned: earned,
        totalSprouts: this.totalSprouts,
        viewState: this.getViewState(),
      };
      this.lastResult = res;
      return res;
    }

    // 2. 仍有 ≥2 个候选匹配 → 缩小范围并追问差异
    if (matches.length >= 2) {
      this.remainingIds = matches.map((m) => m.id);
      this.pickedWrongId = undefined;
      this.dialogue.updateSceneCandidates(toSceneCandidates(matches));
      const earned = sproutsForTurn(outcome.kind, false);
      this.totalSprouts += earned;

      const distinctEntities = [...new Set(matches.map((m) => m.entity))];
      let followUp: string;
      if (distinctEntities.length >= 2) {
        const eA = this.index.get(distinctEntities[0])?.canonical ?? 'one';
        const eB = this.index.get(distinctEntities[1])?.canonical ?? 'other';
        followUp = `I see a ${eA} and a ${eB} like that! Which animal is it?`;
      } else {
        const narrowedScene: SceneGrammar = {
          ...this.scene,
          candidates: toSceneCandidates(matches),
        };
        followUp = generateClarification(
          'describe',
          { ...outcome.mergedSlots, entity: distinctEntities[0] },
          ['attribute'],
          narrowedScene,
          this.index,
        );
      }

      const res: QuestTurnResult = {
        status: 'active',
        dialogue: outcome,
        residentLine: `${recastPrefix}${followUp}`,
        mood: 'curious',
        misunderstanding: false,
        sproutsEarned: earned,
        totalSprouts: this.totalSprouts,
        viewState: this.getViewState(),
      };
      this.lastResult = res;
      return res;
    }

    // 3. 0 个候选匹配 → 误会提示重新观察画面
    this.misunderstandings += 1;
    this.pickedWrongId = undefined;
    this.remainingIds = this.config.candidates.map((c) => c.id);
    this.dialogue.updateSceneCandidates(toSceneCandidates(this.config.candidates));
    const earned = sproutsForTurn(outcome.kind, false);
    this.totalSprouts += earned;
    const res: QuestTurnResult = {
      status: 'active',
      dialogue: outcome,
      residentLine: `${recastPrefix}Hmm, I don't see one like that here! Look closely at the pets!`,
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
