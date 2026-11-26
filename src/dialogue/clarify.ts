// 半懂追问生成器：严格按照 docs/scene-grammar.md 第六章生成自然英文追问句。

import { createLexiconIndex, type LexiconIndex } from '../language/lexicon';
import type { IntentId, SceneCandidate, SceneGrammar } from '../language/types';
import { formatNumberWord, pluralizeConcept } from './grammar-format';

function labelOf(id: string | undefined, index: LexiconIndex): string | undefined {
  return id ? index.get(id)?.canonical : undefined;
}

function buildDistinguishingPrompt(
  entityId: string,
  candidates: readonly SceneCandidate[],
  slots: Readonly<Record<string, unknown>>,
  index: LexiconIndex,
): string {
  const entityConcept = index.get(entityId);
  const entityPlural = entityConcept ? pluralizeConcept(entityConcept) : 'ones';
  const sameEntity = candidates.filter((c) => c.entity === entityId);

  if (sameEntity.length < 2) {
    return `I see a ${entityConcept?.canonical ?? 'pet'} here! What does it look like?`;
  }

  // 1. 优先比较颜色差异
  if (!slots.color && !slots.colors) {
    const colors = [...new Set(sameEntity.map((c) => c.color).filter((v): v is string => Boolean(v)))];
    if (colors.length >= 2) {
      const cA = labelOf(colors[0], index) ?? colors[0];
      const cB = labelOf(colors[1], index) ?? colors[1];
      return `I see a few ${entityPlural} here! Is it ${cA} or ${cB}?`;
    }
  }

  // 2. 其次比较大小差异
  if (!slots.size) {
    const sizes = [...new Set(sameEntity.map((c) => c.size).filter((v): v is string => Boolean(v)))];
    if (sizes.length >= 2) {
      const sA = labelOf(sizes[0], index) ?? sizes[0];
      const sB = labelOf(sizes[1], index) ?? sizes[1];
      return `I see a few ${entityPlural} here! Is it ${sA} or ${sB}?`;
    }
  }

  // 3. 再次比较配件差异
  const accList = [...new Set(sameEntity.flatMap((c) => c.accessories ?? []))];
  if (accList.length >= 2) {
    const aA = labelOf(accList[0], index) ?? accList[0];
    const aB = labelOf(accList[1], index) ?? accList[1];
    const knownColor = typeof slots.color === 'string' ? labelOf(slots.color, index) : undefined;
    const prefix = knownColor ? `Hmm, both are ${knownColor} ${entityPlural}!` : `I see a few ${entityPlural} here!`;
    return `${prefix} Does it have a ${aA} or ${aB}?`;
  }

  return `I see a few ${entityPlural} here! What else does it look like?`;
}

export function generateClarification(
  intent: IntentId,
  slots: Readonly<Record<string, unknown>>,
  missingSlots: readonly string[],
  scene: SceneGrammar,
  index: LexiconIndex = createLexiconIndex(),
): string {
  const missing = missingSlots[0];

  if (intent === 'describe' || intent === 'refine') {
    if (missing === 'entity') {
      const color = typeof slots.color === 'string' ? labelOf(slots.color, index) : undefined;
      const size = typeof slots.size === 'string' ? labelOf(slots.size, index) : undefined;
      const attr = [size, color].filter(Boolean).join(' ');
      if (attr) {
        return `It's ${attr}, got it! What animal is it?`;
      }
      if (Array.isArray(slots.accessories) && typeof slots.accessories[0] === 'string') {
        const acc = labelOf(slots.accessories[0], index) ?? 'that';
        return `Who is wearing the ${acc}?`;
      }
      return 'Tell me what it looks like!';
    }
    if (missing === 'attribute' && typeof slots.entity === 'string') {
      return buildDistinguishingPrompt(slots.entity, scene.candidates ?? [], slots, index);
    }
    return 'Tell me more about it!';
  }

  if (intent === 'request') {
    if (missing === 'quantity') {
      const items = Array.isArray(slots.items) ? (slots.items as Readonly<Record<string, unknown>>[]) : [];
      const firstItemId = typeof items[0]?.item === 'string' ? items[0].item : undefined;
      const itemConcept = firstItemId ? index.get(firstItemId) : undefined;
      if (itemConcept) {
        return `Sure, ${pluralizeConcept(itemConcept)}! How many do you want?`;
      }
      return 'How many do you want?';
    }
    if (missing === 'item') {
      if (typeof slots.quantity === 'number') {
        const qtyWord = formatNumberWord(slots.quantity);
        const capQty = qtyWord.charAt(0).toUpperCase() + qtyWord.slice(1);
        const color = typeof slots.color === 'string' ? labelOf(slots.color, index) : undefined;
        return color
          ? `${capQty} ${color} what? Look at the shelf!`
          : `${capQty} of what? Look at the shelf!`;
      }
      return 'What would you like to buy?';
    }
  }

  if (intent === 'ask_yes_no') {
    return 'Is it what? You can ask about its color, size, or what it can do!';
  }

  if (intent === 'offer') {
    if (missing === 'confirm_offer') {
      const item = typeof slots.item === 'string' ? labelOf(slots.item, index) : undefined;
      return item ? `Wait, do you want to give me a ${item}?` : 'Wait, do you want to give me that?';
    }
    if (typeof slots.condition === 'string') {
      const cond = labelOf(slots.condition, index) ?? 'that';
      return `Yes, I'm ${cond}! What can help me?`;
    }
    if (typeof slots.quantity === 'number') {
      const qtyWord = formatNumberWord(slots.quantity);
      const capQty = qtyWord.charAt(0).toUpperCase() + qtyWord.slice(1);
      return `${capQty} of what? What are you giving me?`;
    }
    return 'Ooh, what are you giving me?';
  }

  return 'Could you tell me a bit more?';
}
