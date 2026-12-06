// Executable product, linguistic, privacy, and UX invariants.
// Enforces rules previously documented only in prose (product.md, scene-grammar.md, compliance.md, art-style.md).

import { describe, expect, it } from 'vitest';
import grandQuestRaw from '../corpus/grand_quest.jsonl?raw';
import lendAHandRaw from '../corpus/lend_a_hand.jsonl?raw';
import lostAndFoundRaw from '../corpus/lost_and_found.jsonl?raw';
import magicShopRaw from '../corpus/magic_shop.jsonl?raw';
import universalRaw from '../corpus/universal.jsonl?raw';
import whoAmIRaw from '../corpus/who_am_i.jsonl?raw';
import { MAX_SFX_GAIN } from './audio/sfx';
import { generateParentalGate, verifyParentalGate } from './compliance/consent';
import { FIRST_DISTRICT_QUESTS } from './content/quests';
import { createLexiconIndex, DEFAULT_LEXICON } from './language/lexicon';
import { parseCorpusJsonl } from './language/corpus-runner';
import { containsChinese } from './language/normalize';
import type { GameType } from './language/types';
import { understand } from './language/understand';
import { createQuestSession } from './quests';
import { computeStars, sproutsForTurn } from './quests/scoring';
import { createProgressStore, type StorageLike } from './storage/progress';
import { createTelemetryStore } from './telemetry/analytics';
import { computeLandmarkCoords } from './game/layout';
import { STAGE_HEIGHT, STAGE_WIDTH } from './game/types';
import { renderQuestVisualStage } from './woz/stage-renderers';
import { renderItemSvg } from './woz/svg-art';

function memoryStorage(): { storage: StorageLike; dump(): Record<string, string> } {
  const map = new Map<string, string>();
  return {
    storage: {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
      removeItem: (k) => {
        map.delete(k);
      },
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

describe('Executable Repo Invariants', () => {
  const lexiconIndex = createLexiconIndex();

  describe('Lexicon & Determinism (replaces lexicon.md & ADR-0004 prose)', () => {
    it('keeps every concept ID formatted as <prefix>:<slug> and all surface strings normalized', () => {
      const idRe = /^[a-z_]+:[a-z0-9_]+$/;
      const surfaceRe = /^[a-z0-9]+(?: [a-z0-9]+)*$/;
      let withAliases = 0;

      for (const concept of DEFAULT_LEXICON.concepts) {
        expect(concept.id).toMatch(idRe);
        expect(concept.canonical).toMatch(surfaceRe);
        if (concept.plural) expect(concept.plural).toMatch(surfaceRe);
        for (const syn of concept.synonyms) {
          expect(syn).toMatch(surfaceRe);
        }
        for (const alias of concept.asrAliases) {
          expect(alias).toMatch(surfaceRe);
        }
        if (concept.asrAliases.length > 0) withAliases += 1;
      }

      expect(withAliases).toBeGreaterThanOrEqual(60);
    });

    it('is strictly deterministic for identical inputs across all game types', () => {
      for (const quest of FIRST_DISTRICT_QUESTS) {
        const session = createQuestSession(quest);
        const sample = quest.gameType === 'grand_quest' ? "What's wrong?" : quest.hints.modelSentence;
        const first = understand([{ transcript: sample, confidence: 0.9 }], session.scene);
        const second = understand([{ transcript: sample, confidence: 0.9 }], session.scene);
        expect(second).toEqual(first);
      }
    });
  });

  describe('Quest Iron Laws: Information Gap, Zero-Chinese, Hints, Always-Completable', () => {
    it('covers all 5 game types with unique questIds', () => {
      const ids = new Set(FIRST_DISTRICT_QUESTS.map((q) => q.questId));
      expect(ids.size).toBe(FIRST_DISTRICT_QUESTS.length);

      const gameTypes = new Set<GameType>(FIRST_DISTRICT_QUESTS.map((q) => q.gameType));
      expect(gameTypes).toEqual(
        new Set<GameType>(['lost_and_found', 'magic_shop', 'who_am_i', 'lend_a_hand', 'grand_quest']),
      );
    });

    it('enforces zero Chinese in all in-game quest copy, hints, and runtime outputs', () => {
      for (const q of FIRST_DISTRICT_QUESTS) {
        expect(containsChinese(q.title), `${q.questId}.title`).toBe(false);
        expect(containsChinese(q.openingLine), `${q.questId}.openingLine`).toBe(false);

        const session = createQuestSession(q);
        const hints = session.scene.hints;
        expect(hints.visualCueId.trim().length).toBeGreaterThan(0);
        expect(hints.keywords.length).toBeGreaterThanOrEqual(1);
        expect(hints.keywords.length).toBeLessThanOrEqual(3);
        expect(containsChinese(hints.modelSentence), `${q.questId}.modelSentence`).toBe(false);
        for (const kw of hints.keywords) {
          expect(containsChinese(kw), `${q.questId}.keyword`).toBe(false);
        }

        // Every quest's own Level-3 model sentence must be understood by its own scene grammar.
        const u = understand([{ transcript: hints.modelSentence, confidence: 1 }], session.scene);
        expect(u.result, `${q.questId} modelSentence "${hints.modelSentence}"`).toBe('understood');

        // Non-English player input must receive English-only gentle guidance and level-1 hint.
        const zhTurn = session.submitText('我不知道');
        expect(containsChinese(zhTurn.residentLine), `${q.questId}.zhTurn.residentLine`).toBe(false);
        if (zhTurn.partnerLine) {
          expect(containsChinese(zhTurn.partnerLine), `${q.questId}.zhTurn.partnerLine`).toBe(false);
        }
        expect(zhTurn.dialogue.hint.level).toBeGreaterThanOrEqual(1);

        if (q.gameType === 'lost_and_found') {
          for (const c of q.candidates) {
            expect(containsChinese(c.funnyWrongLine)).toBe(false);
            expect(c.funnyWrongLine.trim().length).toBeGreaterThan(0);
          }
        } else if (q.gameType === 'lend_a_hand') {
          expect(containsChinese(q.residentName)).toBe(false);
          expect(containsChinese(q.neededHint)).toBe(false);
          for (const line of Object.values(q.funnyReactions)) {
            expect(containsChinese(line)).toBe(false);
          }
        }
      }
    });

    it('enforces a real information gap and playful misunderstanding possibility on every quest', () => {
      for (const q of FIRST_DISTRICT_QUESTS) {
        if (q.gameType === 'lost_and_found') {
          expect(q.candidates.length).toBeGreaterThanOrEqual(2);
          const target = q.candidates.find((c) => c.id === q.targetId);
          expect(target, `${q.questId} targetId missing`).toBeDefined();
          const sig = (c: (typeof q.candidates)[number]) =>
            JSON.stringify([c.entity, c.color, c.size, [...c.accessories].sort()]);
          const targetSig = sig(target!);
          for (const other of q.candidates) {
            if (other.id !== target!.id) {
              expect(sig(other), `${q.questId} distractor indistinguishable from target`).not.toBe(targetSig);
            }
          }
        } else if (q.gameType === 'magic_shop') {
          expect(q.recipe.length).toBeGreaterThanOrEqual(1);
          const vocab = new Set(q.vocabulary);
          for (const req of q.recipe) {
            expect(req.quantity ? req.quantity > 0 : Boolean(req.quantifier)).toBe(true);
            expect(vocab.has(req.item), `${q.questId} missing ${req.item} in vocabulary`).toBe(true);
          }
        } else if (q.gameType === 'who_am_i') {
          expect(q.creatures.length).toBeGreaterThanOrEqual(2);
          expect(q.creatures.some((c) => c.id === q.secretId)).toBe(true);
          const species = new Set(q.creatures.map((c) => c.species));
          expect(species.size).toBe(q.creatures.length);
          const vocab = new Set(q.vocabulary);
          for (const sp of species) {
            expect(vocab.has(sp), `${q.questId} missing ${sp} in vocabulary`).toBe(true);
          }
        } else if (q.gameType === 'lend_a_hand') {
          expect(q.backpackItems.length).toBeGreaterThanOrEqual(2);
          const matching = q.backpackItems.filter(
            (id) => lexiconIndex.get(id)?.traits?.[q.requiredTrait] === true,
          );
          const nonMatching = q.backpackItems.filter(
            (id) => lexiconIndex.get(id)?.traits?.[q.requiredTrait] !== true,
          );
          expect(matching.length, `${q.questId} needs >=1 suitable item`).toBeGreaterThanOrEqual(1);
          expect(nonMatching.length, `${q.questId} needs >=1 funny-misunderstanding trap item`).toBeGreaterThanOrEqual(1);
        }
      }
    });

    it('never penalizes players or blocks completion regardless of hints or misunderstandings', () => {
      const worstStars = computeStars(
        {
          understandingRate: 0.1,
          averageWordCount: 1,
          maxHintLevel: 3,
          usedModelSentence: true,
          novelCombinationCount: 0,
        },
        99,
      );
      expect(worstStars).toBe(1);
      expect(sproutsForTurn('resolved', false)).toBeGreaterThanOrEqual(1);
      expect(sproutsForTurn('resolved', true)).toBeGreaterThan(sproutsForTurn('resolved', false));
    });
  });

  describe('Privacy, Parental Gate, Audio, and Corpus Hygiene (replaces compliance.md & playtest-plan.md prose)', () => {
    it('enforces gentle audio gain cap <= 0.18', () => {
      expect(MAX_SFX_GAIN).toBeLessThanOrEqual(0.18);
    });

    it('enforces two-digit arithmetic Parental Gate', () => {
      for (const seed of [0.01, 0.25, 0.5, 0.77, 0.99]) {
        const challenge = generateParentalGate(seed);
        expect(challenge.a).toBeGreaterThanOrEqual(11);
        expect(challenge.b).toBeGreaterThanOrEqual(12);
        expect(verifyParentalGate(challenge, String(challenge.answer))).toBe(true);
        expect(verifyParentalGate(challenge, String(challenge.answer + 1))).toBe(false);
        expect(verifyParentalGate(challenge, '')).toBe(false);
        expect(verifyParentalGate(challenge, 'abc')).toBe(false);
      }
    });

    it('keeps telemetry beacon payloads strictly numeric and free of speech text or PII', () => {
      const mem = memoryStorage();
      const telemetry = createTelemetryStore(mem.storage);
      telemetry.track('app_open');
      telemetry.track('quest_complete');
      const parsed = JSON.parse(telemetry.buildBeaconPayload()) as {
        schemaVersion: number;
        counts: Record<string, unknown>;
      };
      expect(parsed.schemaVersion).toBe(1);
      for (const val of Object.values(parsed.counts)) {
        expect(typeof val).toBe('number');
        expect(Number.isInteger(val)).toBe(true);
        expect(val as number).toBeGreaterThanOrEqual(0);
      }
    });

    it('keeps local ProgressStore free of raw audio, transcripts, or PII keys', () => {
      const mem = memoryStorage();
      const store = createProgressStore(mem.storage);
      const session = createQuestSession(FIRST_DISTRICT_QUESTS[0]);
      const res = session.submitText('a small red cat with a hat');
      expect(res.completion).toBeDefined();
      store.recordCompletion(res.completion!);

      const raw = JSON.stringify(mem.dump());
      for (const forbiddenKey of ['"audio"', '"transcript"', '"heard"', '"email"', '"phone"', '"deviceId"']) {
        expect(raw).not.toContain(forbiddenKey);
      }
    });

    it('keeps all corpus files free of email/phone PII', () => {
      const allRaw = [
        lostAndFoundRaw,
        magicShopRaw,
        whoAmIRaw,
        lendAHandRaw,
        grandQuestRaw,
        universalRaw,
      ];
      const emailRe = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/;
      const phoneRe = /\b1[3-9]\d{9}\b/;
      for (const raw of allRaw) {
        const entries = parseCorpusJsonl(raw);
        for (const entry of entries) {
          for (const h of entry.heard) {
            expect(h).not.toMatch(emailRe);
            expect(h).not.toMatch(phoneRe);
          }
        }
      }
    });
  });

  describe('Data-Driven UI & Stage Rendering Regressions (from ablation failure modes)', () => {
    it('renders every quest stage and backpack item dynamically with zero Chinese', () => {
      for (const q of FIRST_DISTRICT_QUESTS) {
        const session = createQuestSession(q);
        const html = renderQuestVisualStage(session.getViewState(), q, true);
        expect(html.length).toBeGreaterThan(0);
        expect(containsChinese(html), `${q.questId} stage HTML`).toBe(false);

        if (q.gameType === 'lend_a_hand') {
          expect(html).toContain(q.residentName);
          for (const itemId of q.backpackItems) {
            const svg = renderItemSvg(itemId);
            expect(svg).toContain('<svg');
            expect(containsChinese(svg)).toBe(false);
          }
        }
      }
    });

    it('derives lend_a_hand helpful highlights and resident name dynamically for new traits', () => {
      const syntheticQuest = {
        questId: 'lend_a_hand_synthetic',
        gameType: 'lend_a_hand' as const,
        title: 'Help the Sleepy Camper',
        residentName: 'Camper Sam',
        openingLine: 'Yawn! I am so sleepy!',
        need: 'feel:sleepy' as const,
        requiredTrait: 'rest_gear',
        neededHint: 'something to rest with',
        backpackItems: ['item:pillow', 'toy:drum'] as const,
        funnyReactions: { 'toy:drum': 'Boom! Too loud for a nap!' },
        vocabulary: ['feel:sleepy', 'item:pillow', 'toy:drum'],
        hints: { visualCueId: 'cue_sleepy', keywords: ['pillow'], modelSentence: "Here's a pillow." },
      };
      const session = createQuestSession(syntheticQuest);
      const html = renderQuestVisualStage(session.getViewState(), syntheticQuest, true);
      expect(html).toContain('Camper Sam');
      expect(html).toContain('backpack-item hint-highlight" data-testid="backpack-item-item:pillow"');
      expect(html).not.toContain('backpack-item hint-highlight" data-testid="backpack-item-toy:drum"');
      expect(containsChinese(html)).toBe(false);
    });

    it('computes in-bounds town landmark spacing for arbitrary quest counts', () => {
      for (const count of [1, 9, 10, 15]) {
        const coords = computeLandmarkCoords(count);
        expect(coords).toHaveLength(count);
        for (const pt of coords) {
          expect(pt.x).toBeGreaterThan(0);
          expect(pt.x).toBeLessThan(STAGE_WIDTH);
          expect(pt.y).toBeGreaterThan(0);
          expect(pt.y).toBeLessThan(STAGE_HEIGHT);
        }
      }
      expect(computeLandmarkCoords(0)).toEqual([]);
    });
  });
});
