import { describe, expect, it } from 'vitest';
import { createLexiconIndex } from '../language/lexicon';
import {
  formatQuantityNoun,
  indefiniteArticle,
  joinWithAnd,
  pluralizeConcept,
} from './grammar-format';
import {
  generateAskYesNoAnswer,
  generateDescribeRecast,
  generateGuessAnswer,
  generateOfferRecast,
  generateRequestRecast,
} from './recast';

const index = createLexiconIndex();

describe('grammar-format', () => {
  it('selects a vs an based on pronunciation', () => {
    expect(indefiniteArticle('apple')).toBe('an');
    expect(indefiniteArticle('umbrella')).toBe('an');
    expect(indefiniteArticle('orange fox')).toBe('an');
    expect(indefiniteArticle('ice cream')).toBe('an');
    expect(indefiniteArticle('unicorn')).toBe('a');
    expect(indefiniteArticle('one')).toBe('a');
    expect(indefiniteArticle('cat')).toBe('a');
  });

  it('pluralizes irregular and regular nouns cleanly', () => {
    expect(pluralizeConcept(index.get('animal:mouse')!)).toBe('mice');
    expect(pluralizeConcept(index.get('animal:fish')!)).toBe('fish');
    expect(pluralizeConcept(index.get('food:strawberry')!)).toBe('strawberries');
    expect(pluralizeConcept(index.get('food:water')!)).toBe('water');
  });

  it('formats uncountable quantities with natural containers', () => {
    expect(formatQuantityNoun(index.get('food:water')!, { quantity: 3 })).toBe('three cups of water');
    expect(formatQuantityNoun(index.get('food:milk')!, { quantity: 2 })).toBe('two bottles of milk');
    expect(formatQuantityNoun(index.get('food:milk')!, { quantifier: 'quant:some' })).toBe('some milk');
    expect(formatQuantityNoun(index.get('food:strawberry')!, { quantifier: 'quant:many' })).toBe('a lot of strawberries');
  });

  it('joins lists with Oxford comma when 3 or more items', () => {
    expect(joinWithAnd(['apples'])).toBe('apples');
    expect(joinWithAnd(['apples', 'bananas'])).toBe('apples and bananas');
    expect(joinWithAnd(['apples', 'bananas', 'pears'])).toBe('apples, bananas, and pears');
  });
});

describe('recast generators', () => {
  it('generates natural describe and exclude recasts', () => {
    expect(
      generateDescribeRecast(
        { size: 'size:small', color: 'color:red', entity: 'animal:cat', accessories: ['clothing:hat'] },
        index,
      ),
    ).toBe('Oh, a small red cat with a hat! Let me check!');

    expect(
      generateDescribeRecast({ excludedColors: ['color:blue'], color: 'color:red', entity: 'animal:cat' }, index),
    ).toBe('Got it! Not blue, a red cat!');

    expect(generateDescribeRecast({ excludedSizes: ['size:big'] }, index)).toBe('Got it! Not the big one.');
    expect(generateDescribeRecast({ excludedAccessories: ['clothing:glasses'] }, index)).toBe(
      'Got it! Without glasses.',
    );
  });

  it('generates request, multi-item, modify, and cancel recasts', () => {
    expect(generateRequestRecast('request', { items: [{ item: 'food:apple', quantity: 1 }] }, index)).toBe(
      'Sure! Here is an apple for you!',
    );
    expect(generateRequestRecast('request', { items: [{ item: 'food:apple', quantity: 3 }] }, index)).toBe(
      'Sure! Here are three apples for you!',
    );
    expect(
      generateRequestRecast('request', { items: [{ item: 'food:milk', quantifier: 'quant:some' }] }, index),
    ).toBe('Sure! Here is some milk for you!');
    expect(generateRequestRecast('request', { items: [{ item: 'food:water', quantity: 3 }] }, index)).toBe(
      'Sure! Here are three cups of water for you!',
    );
    expect(
      generateRequestRecast(
        'request',
        { items: [{ item: 'food:apple', quantity: 2 }, { item: 'animal:fish', quantity: 1 }] },
        index,
      ),
    ).toBe('Okay! Two apples and a fish, coming right up!');

    expect(generateRequestRecast('modify_request', { delta: 1, item: 'food:apple' }, index)).toBe(
      'Sure! One more apple for you!',
    );
    expect(generateRequestRecast('modify_request', { delta: -1 }, index)).toBe('Okay, one less!');
    expect(generateRequestRecast('modify_request', { quantity: 5 }, index)).toBe("Got it! Let's make it five!");
    expect(generateRequestRecast('cancel_request', {}, index)).toBe("No problem! I'll put it back.");
  });

  it('generates yes/no and guess answers across all 5 question forms', () => {
    expect(generateAskYesNoAnswer({ questionForm: 'be', color: 'color:green' }, true, index)).toBe(
      'Yes, it is! It is green.',
    );
    expect(generateAskYesNoAnswer({ questionForm: 'be', color: 'color:green' }, false, index)).toBe(
      "No, it isn't. It's not green.",
    );
    expect(generateAskYesNoAnswer({ questionForm: 'can', abilities: ['ability:fly'] }, true, index)).toBe(
      'Yes, it can! It can fly.',
    );
    expect(generateAskYesNoAnswer({ questionForm: 'can', abilities: ['ability:fly'] }, false, index)).toBe(
      "No, it can't. It cannot fly.",
    );
    expect(generateAskYesNoAnswer({ questionForm: 'do_have', features: ['feat:wings'] }, true, index)).toBe(
      'Yes, it does! It has wings.',
    );
    expect(generateAskYesNoAnswer({ questionForm: 'do_like', diet: 'food:carrot' }, true, index)).toBe(
      'Yes, it does! It likes carrots.',
    );
    expect(generateAskYesNoAnswer({ questionForm: 'do_live', habitat: 'nature:water_place' }, false, index)).toBe(
      "No, it doesn't. It doesn't live in water.",
    );

    expect(generateGuessAnswer({ species: 'animal:frog' }, true, index)).toBe("Yes! Good guess! It's a frog!");
    expect(generateGuessAnswer({ species: 'animal:frog' }, false, index)).toBe(
      "No, it's not a frog! Keep asking!",
    );
  });

  it('generates appropriate and funny misunderstanding offer recasts', () => {
    expect(generateOfferRecast({ item: 'clothing:scarf' }, { appropriate: true }, index)).toBe(
      "Thank you! Here's a scarf! Just what I need!",
    );
    expect(
      generateOfferRecast(
        { item: 'food:ice_cream' },
        { appropriate: false, funnyReaction: 'Brrr!', neededHint: 'something warm' },
        index,
      ),
    ).toBe('Whoa, some ice cream?! Brrr! Maybe I need something warm!');
  });
});
