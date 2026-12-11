// 小宝宝伙伴人设（Baby Sprout）：刚学说话的小魔法生物。
// 平时奶声奶气地学玩家说英语（偶尔俏皮学错再笑着改对），卡住时用宝宝口吻提供提示阶梯。
// 严格遵守“游戏内零中文”铁律。

import { createLexiconIndex, type LexiconIndex } from '../language/lexicon';
import type { Concept, HintLadder, IntentId } from '../language/types';
import {
  formatDescriptiveNoun,
  formatQuantityNoun,
  joinWithAnd,
  withIndefiniteArticle,
} from './grammar-format';
import type { HintLevel } from './types';

export type BuddyHintTrigger = 'silence' | 'non_english' | 'unknown' | 'help';

const PLAYFUL_BABY_SLIPS: Readonly<Record<string, string>> = {
  cat: 'bat',
  cats: 'bats',
  dog: 'bog',
  frog: 'fog',
  rabbit: 'wabbit',
  owl: 'towel',
  apple: 'bapple',
  apples: 'bapples',
  banana: 'nanana',
  bananas: 'nananas',
  fish: 'dish',
  scarf: 'starf',
  hat: 'pat',
  umbrella: 'umby-brella',
  fly: 'fry',
  swim: 'swish',
  jump: 'bump',
  red: 'bread',
  blue: 'boo',
  green: 'bean',
  three: 'tree',
};

function lookupSingle(id: unknown, index: LexiconIndex): Concept | undefined {
  return typeof id === 'string' ? index.get(id) : undefined;
}

function lookupMany(ids: unknown, index: LexiconIndex): Concept[] {
  if (!Array.isArray(ids)) return [];
  return ids.map((id) => lookupSingle(id, index)).filter((c): c is Concept => Boolean(c));
}

/** 从已听懂的意图和词槽里提炼一句简短、自然、适合宝宝学舌的英文短语。 */
export function extractBuddyMimicPhrase(
  intent: IntentId | undefined,
  slots: Readonly<Record<string, unknown>>,
  index: LexiconIndex = createLexiconIndex(),
): string | undefined {
  if (!intent) return undefined;

  if (intent === 'describe' || intent === 'refine') {
    const entity = lookupSingle(slots.entity, index);
    const colors = Array.isArray(slots.colors)
      ? lookupMany(slots.colors, index)
      : (() => {
          const single = lookupSingle(slots.color, index);
          return single ? [single] : [];
        })();
    const size = lookupSingle(slots.size, index);
    const shape = lookupSingle(slots.shape, index);
    const accessories = lookupMany(slots.accessories, index);
    const quantity = typeof slots.quantity === 'number' ? slots.quantity : undefined;
    if (!entity && colors.length === 0 && !size && !shape && accessories.length === 0) {
      return undefined;
    }
    return formatDescriptiveNoun({ entity, colors, size, shape, accessories, quantity });
  }

  if (intent === 'request') {
    const rawItems = Array.isArray(slots.items) ? (slots.items as Readonly<Record<string, unknown>>[]) : [];
    const phrases = rawItems
      .map((entry) => {
        const item = lookupSingle(entry.item, index);
        if (!item) return undefined;
        return formatQuantityNoun(item, {
          quantity: typeof entry.quantity === 'number' ? entry.quantity : undefined,
          quantifier: typeof entry.quantifier === 'string' ? entry.quantifier : undefined,
          color: lookupSingle(entry.color, index),
          size: lookupSingle(entry.size, index),
          useIndefiniteForOne: true,
        });
      })
      .filter((p): p is string => Boolean(p));
    return phrases.length > 0 ? joinWithAnd(phrases) : undefined;
  }

  if (intent === 'offer') {
    const item = lookupSingle(slots.item, index);
    if (!item) return undefined;
    return formatQuantityNoun(item, {
      quantity: typeof slots.quantity === 'number' ? slots.quantity : undefined,
      color: lookupSingle(slots.color, index),
      size: lookupSingle(slots.size, index),
      useIndefiniteForOne: true,
    });
  }

  if (intent === 'guess') {
    const species = lookupSingle(slots.species, index);
    return species ? withIndefiniteArticle(species.canonical) : undefined;
  }

  if (intent === 'ask_yes_no') {
    const form = typeof slots.questionForm === 'string' ? slots.questionForm : 'be';
    if (form === 'can') {
      const abilities = lookupMany(slots.abilities, index).map((c) => c.canonical);
      return abilities.length > 0 ? `can it ${joinWithAnd(abilities)}` : undefined;
    }
    if (form === 'do_have') {
      const features = lookupMany(slots.features, index).map((c) => c.canonical);
      return features.length > 0 ? `does it have ${joinWithAnd(features)}` : undefined;
    }
    const colors = Array.isArray(slots.colors)
      ? lookupMany(slots.colors, index).map((c) => c.canonical)
      : (() => {
          const single = lookupSingle(slots.color, index);
          return single ? [single.canonical] : [];
        })();
    const size = lookupSingle(slots.size, index)?.canonical;
    const adj = colors.length > 0 ? joinWithAnd(colors) : size;
    return adj ? `is it ${adj}` : undefined;
  }

  if (intent === 'ask_need') {
    const cond = lookupSingle(slots.condition, index);
    return cond ? `are you ${cond.canonical}` : "what's wrong";
  }

  return undefined;
}

/** 给短语里的一个关键词制造可爱无害的宝宝口误（用于学错再咯咯笑改对）。 */
export function makePlayfulBabySlip(phrase: string): string {
  const words = phrase.split(' ');
  for (let i = words.length - 1; i >= 0; i--) {
    const lower = words[i].toLowerCase();
    const mapped = PLAYFUL_BABY_SLIPS[lower];
    if (mapped) {
      const copy = [...words];
      copy[i] = mapped;
      return copy.join(' ');
    }
  }
  const last = words[words.length - 1];
  const copy = [...words];
  copy[copy.length - 1] = `b-${last}`;
  return copy.join(' ');
}

/**
 * 生成小宝宝伙伴的学舌台词：
 * - 普通回合：奶声奶气地开心模仿；
 * - 每第 3 个被听懂回合：俏皮学错一点点再咯咯笑改对，让玩家当“教宝宝说话的小老师”。
 */
export function generateBuddyMimic(
  intent: IntentId | undefined,
  slots: Readonly<Record<string, unknown>>,
  understoodCount: number,
  index: LexiconIndex = createLexiconIndex(),
): string | undefined {
  const phrase = extractBuddyMimicPhrase(intent, slots, index);
  if (!phrase) return undefined;

  const cap = phrase.charAt(0).toUpperCase() + phrase.slice(1);
  if (understoodCount > 0 && understoodCount % 3 === 0) {
    const slip = makePlayfulBabySlip(phrase);
    const capSlip = slip.charAt(0).toUpperCase() + slip.slice(1);
    return `Tee-hee! ${capSlip}? Oops—${phrase}! You teach me so well!`;
  }

  if (understoodCount % 2 === 1) {
    return `Ooh! ${cap}! Me say: "${phrase}"!`;
  }

  return `Yay! I learned "${phrase}" from you!`;
}

/** 用刚学说话的小宝宝口吻生成提示阶梯台词（严格全英文）。 */
export function generateBuddyHintLine(
  trigger: BuddyHintTrigger,
  level: HintLevel,
  hints: HintLadder,
): string {
  if (trigger === 'non_english') {
    if (level === 3) {
      return `Ooh, English please! Say it with me: "${hints.modelSentence}"`;
    }
    return 'Ooh, English please! Look at the picture with me!';
  }

  if (trigger === 'help') {
    if (level === 1) return 'Ooh! Look closely at the picture with me!';
    if (level === 2) return `Can you teach me these words: ${hints.keywords.join(', ')}?`;
    return `Psst! Say it with me: "${hints.modelSentence}"`;
  }

  if (trigger === 'silence') {
    if (level === 3) return `Psst! Say it with me: "${hints.modelSentence}"`;
    if (level === 2) return `Hmm... ${hints.keywords.join(', ')}? Teach me!`;
    return "Ooh, I'm listening! Teach me what to say!";
  }

  // trigger === 'unknown'
  if (level === 3) return `Psst! Say it with me: "${hints.modelSentence}"`;
  if (level === 2) return `Ooh, let's try ${hints.keywords.join(', ')}!`;
  return 'Hehe, say it again? I want to learn!';
}
