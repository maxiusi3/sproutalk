export { generateClarification } from './clarify';
export { DialogueMachine, type DialogueMachineOptions } from './dialogue-machine';
export {
  formatDescriptiveNoun,
  formatNumberWord,
  formatQuantityNoun,
  indefiniteArticle,
  joinWithAnd,
  pluralizeConcept,
  withIndefiniteArticle,
} from './grammar-format';
export { HintLadderTracker } from './hint-ladder';
export {
  generateAskYesNoAnswer,
  generateDescribeRecast,
  generateGuessAnswer,
  generateOfferRecast,
  generateRecast,
  generateRequestRecast,
  type OfferRecastOutcome,
} from './recast';
export { applyModification, mergePendingSlots, type MergeResult } from './slot-merger';
export type {
  DialogueOutcomeKind,
  DialogueSummary,
  DialogueTurnOutcome,
  HintLevel,
  HintState,
  PendingClarification,
  TurnMetrics,
} from './types';
