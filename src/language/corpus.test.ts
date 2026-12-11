import { describe, expect, it } from 'vitest';
import grandQuestRaw from '../../corpus/grand_quest.jsonl?raw';
import honestyRaw from '../../corpus/honesty.jsonl?raw';
import lendAHandRaw from '../../corpus/lend_a_hand.jsonl?raw';
import lostAndFoundRaw from '../../corpus/lost_and_found.jsonl?raw';
import magicShopRaw from '../../corpus/magic_shop.jsonl?raw';
import universalRaw from '../../corpus/universal.jsonl?raw';
import whoAmIRaw from '../../corpus/who_am_i.jsonl?raw';
import { findUnknownLexiconIds, parseCorpusJsonl, runCorpusSuite } from './corpus-runner';
import { CORPUS_SCENES } from './corpus-scenes';

const SCENES = CORPUS_SCENES;

const UNIVERSAL_AND_REPAIR_INTENTS = new Set([
  'greet', 'bye', 'thank', 'affirm', 'deny', 'repeat', 'help', 'self_correct',
]);

const SUITES = [
  { name: 'lost_and_found', raw: lostAndFoundRaw, minEntries: 40, checkQuota: true },
  { name: 'magic_shop', raw: magicShopRaw, minEntries: 40, checkQuota: true },
  { name: 'who_am_i', raw: whoAmIRaw, minEntries: 40, checkQuota: true },
  { name: 'lend_a_hand', raw: lendAHandRaw, minEntries: 40, checkQuota: true },
  { name: 'grand_quest', raw: grandQuestRaw, minEntries: 15, checkQuota: false },
  { name: 'universal', raw: universalRaw, minEntries: 16, checkQuota: false },
  { name: 'honesty', raw: honestyRaw, minEntries: 12, checkQuota: false },
] as const;

describe('corpus regression suite', () => {
  it('all scene vocabularies and corpus slot IDs exist in DEFAULT_LEXICON', () => {
    const allEntries = SUITES.flatMap((suite) => parseCorpusJsonl(suite.raw));
    expect(findUnknownLexiconIds(SCENES, allEntries)).toEqual([]);
  });

  for (const suite of SUITES) {
    it(`passes 100% of ${suite.name}.jsonl (>= ${suite.minEntries} entries)`, () => {
      const entries = parseCorpusJsonl(suite.raw);
      expect(entries.length).toBeGreaterThanOrEqual(suite.minEntries);

      if (suite.checkQuota) {
        const pos = entries.filter(
          (e) => e.expect.result === 'understood' && !UNIVERSAL_AND_REPAIR_INTENTS.has(e.expect.intent ?? ''),
        ).length;
        const neg = entries.filter((e) => e.expect.result === 'partial' || e.expect.result === 'unknown').length;
        const uni = entries.filter(
          (e) => UNIVERSAL_AND_REPAIR_INTENTS.has(e.expect.intent ?? '') || e.expect.result === 'silence',
        ).length;
        expect(pos).toBeGreaterThanOrEqual(25);
        expect(neg).toBeGreaterThanOrEqual(10);
        expect(uni).toBeGreaterThanOrEqual(5);
      }

      const report = runCorpusSuite(entries, SCENES);
      if (report.failures.length > 0) {
        const formatted = report.failures
          .map(
            (f) =>
              `#${f.index} (${f.entry.scene}) heard=${JSON.stringify(f.entry.heard)}\n  ` +
              f.reasons.join('\n  '),
          )
          .join('\n');
        expect.fail(`${suite.name} failed ${report.failures.length}/${report.total}:\n${formatted}`);
      }
      expect(report.passed).toBe(report.total);
    });
  }
});
