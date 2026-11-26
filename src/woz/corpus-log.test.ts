import { describe, expect, it } from 'vitest';
import { formatCorpusJsonl, type RecordedUtterance } from './corpus-log';

describe('formatCorpusJsonl', () => {
  it('returns empty string for empty list', () => {
    expect(formatCorpusJsonl([])).toBe('');
  });

  it('formats one or more entries as valid JSONL lines', () => {
    const entries: RecordedUtterance[] = [
      {
        scene: 'lost_and_found_01',
        heard: 'the big blue cat',
        questId: 'lost_and_found_01',
        expectedIntent: 'describe_object',
        outcomeKind: 'resolved',
      },
      {
        scene: 'magic_shop_01',
        heard: 'three apples please',
        questId: 'magic_shop_01',
        expectedIntent: 'request_item',
        outcomeKind: 'resolved',
      },
    ];

    const out = formatCorpusJsonl(entries);
    expect(out.endsWith('\n')).toBe(true);
    const lines = out.trim().split('\n');
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[0])).toEqual(entries[0]);
    expect(JSON.parse(lines[1])).toEqual(entries[1]);
  });
});
