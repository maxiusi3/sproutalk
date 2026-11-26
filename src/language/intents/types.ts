import type { SceneGrammar, Understanding } from '../types';

export interface IntentContext {
  scene: SceneGrammar;
  vocabSet: ReadonlySet<string>;
}

export interface CandidateResult {
  understanding: Understanding;
  rankScore: number;
}
