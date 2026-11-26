import { describe, expect, it } from 'vitest';
import { createLexiconIndex, DEFAULT_LEXICON } from './lexicon';
import type { ConceptCategory } from './types';

describe('DEFAULT_LEXICON', () => {
  it('contains all 403 unique concepts across all 17 categories', () => {
    expect(DEFAULT_LEXICON.concepts.length).toBe(403);

    const ids = new Set<string>();
    const categories = new Set<ConceptCategory>();
    for (const concept of DEFAULT_LEXICON.concepts) {
      expect(ids.has(concept.id)).toBe(false);
      ids.add(concept.id);
      categories.add(concept.category);
    }

    const expectedCategories: ConceptCategory[] = [
      'color',
      'number',
      'quantifier',
      'size',
      'shape',
      'animal',
      'food',
      'clothing',
      'body',
      'toy_school',
      'home_item',
      'feeling',
      'weather_nature',
      'ability',
      'feature',
      'preposition',
      'polite',
    ];
    for (const cat of expectedCategories) {
      expect(categories.has(cat)).toBe(true);
    }
  });

  it('assigns numericValue to cardinal number concepts and traits to help items', () => {
    const index = createLexiconIndex();
    expect(index.get('number:0')?.numericValue).toBe(0);
    expect(index.get('number:15')?.numericValue).toBe(15);
    expect(index.get('number:90')?.numericValue).toBe(90);
    expect(index.get('number:100')?.numericValue).toBe(100);

    expect(index.get('clothing:scarf')?.traits?.warmth).toBe(true);
    expect(index.get('food:ice_cream')?.traits?.cooling).toBe(true);
    expect(index.get('clothing:umbrella')?.traits?.rain_gear).toBe(true);
    expect(index.get('item:flashlight')?.traits?.light_source).toBe(true);
    expect(index.get('item:bandage')?.traits?.first_aid).toBe(true);
  });
});

describe('LexiconIndex', () => {
  const index = createLexiconIndex();

  it('matches multi-word phrases as exact or synonym entries', () => {
    expect(index.lookupPhrase('ice cream')[0]?.concept.id).toBe('food:ice_cream');
    expect(index.lookupPhrase('teddy bear')[0]?.concept.id).toBe('toy:teddy_bear');
    expect(index.lookupPhrase('polar bear')[0]?.concept.id).toBe('animal:polar_bear');
    expect(index.lookupPhrase('a lot of')[0]?.concept.id).toBe('quant:many');
    expect(index.lookupPhrase('in front of')[0]?.concept.id).toBe('prep:in_front_of');
  });

  it('matches irregular and regular plurals', () => {
    expect(index.lookupPhrase('mice')[0]?.concept.id).toBe('animal:mouse');
    expect(index.lookupPhrase('strawberries')[0]?.concept.id).toBe('food:strawberry');
    expect(index.lookupPhrase('foxes')[0]?.concept.id).toBe('animal:fox');
    expect(index.lookupPhrase('scarves')[0]?.concept.id).toBe('clothing:scarf');
  });

  it('maps high-frequency child ASR aliases to target concepts', () => {
    expect(index.lookupPhrase('tree').some((m) => m.concept.id === 'number:3' && m.matchType === 'alias')).toBe(true);
    expect(index.lookupPhrase('i scream').some((m) => m.concept.id === 'food:ice_cream' && m.matchType === 'alias')).toBe(true);
    expect(index.lookupPhrase('rub it').some((m) => m.concept.id === 'animal:rabbit' && m.matchType === 'alias')).toBe(true);
  });

  it('supports fuzzy lookup only for allowed scene vocabulary with length >= 4', () => {
    const allowed = new Set(['animal:rabbit', 'animal:cat', 'food:apple']);
    const rabbitFuzzy = index.lookupFuzzy('rabit', allowed);
    expect(rabbitFuzzy[0]?.concept.id).toBe('animal:rabbit');
    expect(rabbitFuzzy[0]?.matchType).toBe('fuzzy');

    // 短词（< 4 字母）即使在白名单中也不容错
    expect(index.lookupFuzzy('cut', allowed)).toEqual([]);
    // 不在场景白名单内的长词不容错
    expect(index.lookupFuzzy('bananx', allowed)).toEqual([]);
  });
});
