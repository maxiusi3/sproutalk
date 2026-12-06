// 委托业务规则统一类型与会话接口，不依赖渲染层。

import type { DialogueSummary, DialogueTurnOutcome } from '../dialogue/types';
import type { Alternative, ConceptId, GameType, HintLadder, SceneGrammar } from '../language/types';

export type QuestStatus = 'active' | 'completed';

export type ReactionMood =
  | 'neutral'
  | 'happy'
  | 'celebrate'
  | 'curious'
  | 'confused'
  | 'funny_misunderstanding';

export interface PetCandidate {
  id: string;
  entity: string;
  color: string;
  colors?: readonly string[];
  size: string;
  shape?: string;
  accessories: readonly string[];
  features?: readonly string[];
  funnyWrongLine: string;
}

export interface RecipeRequirement {
  item: string;
  quantity?: number;
  quantifier?: 'quant:some' | 'quant:many';
  color?: string;
  size?: string;
}

export interface BasketEntry {
  item: string;
  quantity?: number;
  quantifier?: string;
  color?: string;
  size?: string;
}

export interface CreatureProfile {
  id: string;
  species: string;
  colors: readonly string[];
  size: string;
  sizeRank: number;
  abilities: readonly string[];
  features: readonly string[];
  diets: readonly string[];
  habitats: readonly string[];
  accessories?: readonly string[];
}

export type QuestViewState =
  | {
      gameType: 'lost_and_found';
      targetId: string;
      candidates: readonly PetCandidate[];
      remainingIds: readonly string[];
      pickedWrongId?: string;
    }
  | {
      gameType: 'magic_shop';
      recipe: readonly RecipeRequirement[];
      basket: readonly BasketEntry[];
      lastCauldronEffect?: string;
    }
  | {
      gameType: 'who_am_i';
      creatures: readonly CreatureProfile[];
      remainingIds: readonly string[];
      revealedSecretId?: string;
      askedHistory: readonly { question: string; answer: boolean }[];
    }
  | {
      gameType: 'lend_a_hand';
      need: string;
      backpackItems: readonly string[];
      lastGivenItem?: string;
    }
  | {
      gameType: 'grand_quest';
      stage: 0 | 1 | 2;
      stageLabel: 'ask_dragon' | 'shop_apples' | 'deliver_apples';
      dragonMood: 'grumpy' | 'hungry' | 'happy';
      basket: readonly BasketEntry[];
    };

export interface QuestCompletion {
  questId: string;
  stars: 1 | 2 | 3;
  totalSprouts: number;
  misunderstandings: number;
  turns: number;
  summary: DialogueSummary;
}

export interface QuestTurnResult {
  status: QuestStatus;
  dialogue: DialogueTurnOutcome;
  residentLine: string;
  partnerLine?: string;
  mood: ReactionMood;
  misunderstanding: boolean;
  sproutsEarned: number;
  totalSprouts: number;
  completion?: QuestCompletion;
  viewState: QuestViewState;
}

export interface QuestSession {
  readonly questId: string;
  readonly gameType: GameType;
  readonly status: QuestStatus;
  readonly scene: SceneGrammar;
  getViewState(): QuestViewState;
  getCompletion(): QuestCompletion | undefined;
  submitInput(alternatives: readonly Alternative[]): QuestTurnResult;
  submitText(text: string): QuestTurnResult;
}

export interface LostAndFoundConfig {
  questId: string;
  gameType: 'lost_and_found';
  title: string;
  openingLine: string;
  targetId: string;
  candidates: readonly PetCandidate[];
  vocabulary: readonly string[];
  hints: HintLadder;
}

export interface MagicShopConfig {
  questId: string;
  gameType: 'magic_shop';
  title: string;
  openingLine: string;
  recipe: readonly RecipeRequirement[];
  vocabulary: readonly string[];
  hints: HintLadder;
}

export interface WhoAmIConfig {
  questId: string;
  gameType: 'who_am_i';
  title: string;
  openingLine: string;
  secretId: string;
  creatures: readonly CreatureProfile[];
  vocabulary: readonly string[];
  hints: HintLadder;
}

export interface LendAHandConfig {
  questId: string;
  gameType: 'lend_a_hand';
  title: string;
  residentName: string;
  openingLine: string;
  need: ConceptId;
  requiredTrait: string;
  neededHint: string;
  backpackItems: readonly ConceptId[];
  funnyReactions: Readonly<Record<string, string>>;
  vocabulary: readonly string[];
  hints: HintLadder;
}

export interface GrandQuestConfig {
  questId: string;
  gameType: 'grand_quest';
  title: string;
  openingLine: string;
  hintsByStage?: readonly [HintLadder, HintLadder, HintLadder];
}

export type QuestConfig =
  | LostAndFoundConfig
  | MagicShopConfig
  | WhoAmIConfig
  | LendAHandConfig
  | GrandQuestConfig;
