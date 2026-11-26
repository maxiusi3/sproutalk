import type { Lexicon, Understander } from '../language/types';
import { GrandQuest } from './grand-quest';
import { LendAHandQuest } from './lend-a-hand';
import { LostAndFoundQuest } from './lost-and-found';
import { MagicShopQuest } from './magic-shop';
import type { QuestConfig, QuestSession } from './types';
import { WhoAmIQuest } from './who-am-i';

export { GrandQuest } from './grand-quest';
export { LendAHandQuest } from './lend-a-hand';
export { LostAndFoundQuest } from './lost-and-found';
export { MagicShopQuest } from './magic-shop';
export { buildNonResolvedTurnResult, computeStars, moodForNonResolved, sproutsForTurn } from './scoring';
export type {
  BasketEntry,
  CreatureProfile,
  GrandQuestConfig,
  LendAHandConfig,
  LostAndFoundConfig,
  MagicShopConfig,
  PetCandidate,
  QuestCompletion,
  QuestConfig,
  QuestSession,
  QuestStatus,
  QuestTurnResult,
  QuestViewState,
  ReactionMood,
  RecipeRequirement,
  WhoAmIConfig,
} from './types';
export { evaluateCreatureQuestion, WhoAmIQuest } from './who-am-i';

export function createQuestSession(
  config: QuestConfig,
  options: { understander?: Understander; lexicon?: Lexicon } = {},
): QuestSession {
  switch (config.gameType) {
    case 'lost_and_found':
      return new LostAndFoundQuest(config, options);
    case 'magic_shop':
      return new MagicShopQuest(config, options);
    case 'who_am_i':
      return new WhoAmIQuest(config, options);
    case 'lend_a_hand':
      return new LendAHandQuest(config, options);
    case 'grand_quest':
      return new GrandQuest(config, options);
  }
}
