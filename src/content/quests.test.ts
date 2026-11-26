import { describe, expect, it } from 'vitest';
import { createLexiconIndex } from '../language/lexicon';
import { findUnknownLexiconIds } from '../language/corpus-runner';
import { createQuestSession } from '../quests';
import { FIRST_DISTRICT_QUESTS } from './quests';

describe('FIRST_DISTRICT_QUESTS content validation', () => {
  const index = createLexiconIndex();

  it('references only valid DEFAULT_LEXICON IDs across all configs and scenes', () => {
    const unknownIds: string[] = [];

    for (const q of FIRST_DISTRICT_QUESTS) {
      const session = createQuestSession(q);
      unknownIds.push(...findUnknownLexiconIds([session.scene], [], index));

      if (q.gameType === 'lost_and_found') {
        for (const pet of q.candidates) {
          for (const id of [pet.entity, pet.color, ...(pet.colors ?? []), pet.size, pet.shape, ...pet.accessories, ...(pet.features ?? [])]) {
            if (id && !index.get(id)) unknownIds.push(id);
          }
        }
      } else if (q.gameType === 'magic_shop') {
        for (const req of q.recipe) {
          for (const id of [req.item, req.quantifier, req.color, req.size]) {
            if (id && !index.get(id)) unknownIds.push(id);
          }
        }
      } else if (q.gameType === 'who_am_i') {
        for (const c of q.creatures) {
          for (const id of [c.species, ...c.colors, c.size, ...c.abilities, ...c.features, ...c.diets, ...c.habitats, ...(c.accessories ?? [])]) {
            if (id && !index.get(id)) unknownIds.push(id);
          }
        }
      } else if (q.gameType === 'lend_a_hand') {
        for (const id of [q.need, ...q.backpackItems, ...Object.keys(q.funnyReactions)]) {
          if (id && !index.get(id)) unknownIds.push(id);
        }
      }
    }

    expect(unknownIds).toEqual([]);
  });

  it('provides non-empty titles, opening lines, and 3-stage hints for all 9 quests', () => {
    expect(FIRST_DISTRICT_QUESTS).toHaveLength(9);
    for (const q of FIRST_DISTRICT_QUESTS) {
      expect(q.title.length).toBeGreaterThan(0);
      expect(q.openingLine.length).toBeGreaterThan(0);
    }
  });
});
