// 规则式场景语法理解引擎入口，严格遵循 docs/scene-grammar.md 第二至八章。
// 纯 TypeScript，确定性输出，不依赖浏览器与大模型。

import { BUSINESS_INTENTS } from './constants';
import { evaluateDescribe } from './intents/describe';
import { evaluateOffer } from './intents/offer';
import { evaluateQuestion } from './intents/question';
import { evaluateRequest } from './intents/request';
import type { CandidateResult, IntentContext } from './intents/types';
import { tryUniversalIntent } from './intents/universal';
import { createLexiconIndex, DEFAULT_LEXICON, type LexiconIndex } from './lexicon';
import { containsChinese, splitClauses, tokenize } from './normalize';
import { applySelfRepairTruncation, cleanClauseTokens, detectNonEnglish, tagClause } from './tagging';
import type { Alternative, Lexicon, SceneGrammar, Understander, Understanding } from './types';

function collectConceptIdsFromSlots(value: unknown, out: Set<string>): void {
  if (typeof value === 'string') {
    if (
      /^[a-z_]+:[a-z0-9_]+$/.test(value) &&
      !value.startsWith('polite:') &&
      !value.startsWith('prep:')
    ) {
      out.add(value);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectConceptIdsFromSlots(item, out);
    return;
  }
  if (value && typeof value === 'object') {
    for (const v of Object.values(value as Record<string, unknown>)) {
      collectConceptIdsFromSlots(v, out);
    }
  }
}

function extractModelConceptIds(modelSentence: string, index: LexiconIndex): Set<string> {
  const ids = new Set<string>();
  const tokens = tokenize(modelSentence);
  let i = 0;
  while (i < tokens.length) {
    let matched = false;
    const maxLen = Math.min(index.maxPhraseLen, tokens.length - i);
    for (let len = maxLen; len >= 1; len--) {
      const phrase = tokens.slice(i, i + len).join(' ');
      const matches = index.lookupPhrase(phrase).filter((m) => m.matchType === 'exact' || m.matchType === 'synonym');
      if (matches.length > 0) {
        for (const m of matches) {
          if (m.concept.category !== 'polite' && m.concept.category !== 'preposition') {
            ids.add(m.concept.id);
          }
        }
        i += len;
        matched = true;
        break;
      }
    }
    if (!matched) i += 1;
  }
  return ids;
}

function evaluateSingleTranscript(
  transcript: string,
  confidence: number,
  ctx: IntentContext,
  index: LexiconIndex,
): CandidateResult {
  const { scene, vocabSet } = ctx;
  const rawClauses = splitClauses(transcript);
  if (rawClauses.length === 0 && !containsChinese(transcript)) {
    return {
      rankScore: -1,
      understanding: { result: 'silence', heard: '', slots: {}, unknownTokens: [] },
    };
  }

  const cleanedClauses = rawClauses.map(cleanClauseTokens).filter((c) => c.length > 0);
  const repairedClauses = applySelfRepairTruncation(cleanedClauses, transcript, index);
  const analyzedClauses = repairedClauses.map((tokens) => tagClause(tokens, scene, vocabSet, index));

  if (detectNonEnglish(transcript, analyzedClauses)) {
    const unknownTokens = analyzedClauses.flatMap((c) => c.unknownTokens);
    return {
      rankScore: 0.5,
      understanding: {
        result: 'unknown',
        heard: transcript,
        slots: {},
        unknownReason: 'non_english',
        unknownTokens,
      },
    };
  }

  if (analyzedClauses.every((c) => c.tokens.length === 0)) {
    return {
      rankScore: 0.1,
      understanding: {
        result: 'unknown',
        heard: transcript,
        slots: {},
        unknownReason: 'low_confidence',
        unknownTokens: [],
      },
    };
  }

  const universal = tryUniversalIntent(analyzedClauses, ctx);
  if (universal) {
    return {
      rankScore: (universal.result === 'understood' ? 3.2 : 2.0) + confidence * 0.2,
      understanding: { ...universal, heard: transcript },
    };
  }

  const expected = scene.expectedIntents;
  const evaluators: CandidateResult[] = [];

  const wantsDescribe =
    scene.gameType === 'lost_and_found' ||
    expected.some((id) => id === 'describe' || id === 'exclude');
  const wantsRequest =
    scene.gameType === 'magic_shop' ||
    expected.some((id) => id === 'request' || id === 'modify_request' || id === 'cancel_request');
  const wantsQuestion =
    scene.gameType === 'who_am_i' ||
    expected.some((id) => id === 'ask_yes_no' || id === 'guess');
  const wantsOffer =
    scene.gameType === 'lend_a_hand' ||
    expected.some((id) => id === 'offer' || id === 'ask_need');

  if (wantsDescribe) evaluators.push(evaluateDescribe(analyzedClauses, ctx));
  if (wantsRequest) evaluators.push(evaluateRequest(analyzedClauses, ctx));
  if (wantsQuestion) evaluators.push(evaluateQuestion(analyzedClauses, ctx));
  if (wantsOffer) evaluators.push(evaluateOffer(analyzedClauses, ctx));

  const best =
    evaluators.sort((a, b) => b.rankScore - a.rankScore)[0] ?? {
      rankScore: 0,
      understanding: {
        result: 'unknown' as const,
        heard: transcript,
        slots: {},
        unknownReason: 'out_of_scope' as const,
        unknownTokens: analyzedClauses.flatMap((c) => c.unknownTokens),
      },
    };

  const resultPriority =
    best.understanding.result === 'understood'
      ? 100
      : best.understanding.result === 'partial'
        ? 50
        : best.understanding.result === 'unknown'
          ? 10
          : 0;

  return {
    rankScore: resultPriority + best.rankScore + confidence * 0.2,
    understanding: {
      ...best.understanding,
      heard: transcript,
    },
  };
}

export class RuleBasedUnderstander implements Understander {
  private readonly index: LexiconIndex;

  constructor(lexicon: Lexicon = DEFAULT_LEXICON) {
    this.index = createLexiconIndex(lexicon);
  }

  understand(alternatives: readonly Alternative[], scene: SceneGrammar): Understanding {
    const nonEmpty = alternatives.filter((a) => a.transcript.trim().length > 0);
    if (nonEmpty.length === 0) {
      return { result: 'silence', heard: '', slots: {}, unknownTokens: [] };
    }

    const ctx: IntentContext = { scene, vocabSet: new Set(scene.vocabulary) };
    const evaluated = nonEmpty.map((alt) =>
      evaluateSingleTranscript(alt.transcript, alt.confidence, ctx, this.index),
    );

    const allSilence = evaluated.every((e) => e.understanding.result === 'silence');
    if (allSilence) {
      return { result: 'silence', heard: '', slots: {}, unknownTokens: [] };
    }

    evaluated.sort((a, b) => b.rankScore - a.rankScore);
    const chosen = evaluated[0].understanding;

    if (chosen.result === 'understood' && chosen.intent && BUSINESS_INTENTS.has(chosen.intent)) {
      const modelConcepts = extractModelConceptIds(scene.hints.modelSentence, this.index);
      const usedConcepts = new Set<string>();
      collectConceptIdsFromSlots(chosen.slots, usedConcepts);
      const novelCombination =
        usedConcepts.size >= 2 && [...usedConcepts].some((id) => !modelConcepts.has(id));
      return { ...chosen, novelCombination };
    }

    return chosen;
  }
}

const defaultUnderstander = new RuleBasedUnderstander();

export function understand(
  alternatives: readonly Alternative[],
  scene: SceneGrammar,
  lexicon?: Lexicon,
): Understanding {
  if (!lexicon || lexicon === DEFAULT_LEXICON) {
    return defaultUnderstander.understand(alternatives, scene);
  }
  return new RuleBasedUnderstander(lexicon).understand(alternatives, scene);
}
