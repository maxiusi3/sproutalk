// 阶段 1 真人扮演原型的几何占位 SVG 图形生成器。仅输出纯图形与英文标签。

import type { GameType } from '../language/types';
import type { CreatureProfile, PetCandidate, ReactionMood } from '../quests/types';

const COLOR_HEX: Record<string, string> = {
  'color:red': '#e76f51',
  'color:blue': '#4ea8de',
  'color:yellow': '#f4c95d',
  'color:green': '#6ab04c',
  'color:white': '#f8f9fa',
  'color:black': '#343a40',
  'color:orange': '#f77f00',
  'color:pink': '#f284b6',
  'color:purple': '#9d75cb',
  'color:brown': '#a47148',
};

function resolveHex(colorId?: string, fallback = '#95d5b2'): string {
  return (colorId && COLOR_HEX[colorId]) || fallback;
}

/** 将词库概念 ID 转为简洁英文展示词，如 food:ice_cream -> ice cream。 */
export function formatConceptLabel(conceptId: string): string {
  const raw = conceptId.includes(':') ? conceptId.split(':')[1] : conceptId;
  return raw.replace(/_/g, ' ');
}

/** 绘制居民或坏脾气龙的几何头像，随情绪变化表情。 */
export function renderResidentSvg(
  gameType: GameType,
  mood: ReactionMood,
  dragonMood?: 'grumpy' | 'hungry' | 'happy',
): string {
  if (gameType === 'grand_quest') {
    const body = dragonMood === 'happy' ? '#70c1b3' : dragonMood === 'hungry' ? '#f4a261' : '#e76f51';
    const brow =
      dragonMood === 'happy'
        ? '<path d="M26 30 Q32 25 38 30 M52 30 Q58 25 64 30" stroke="#264653" stroke-width="3" fill="none" stroke-linecap="round"/>'
        : '<path d="M25 27 L39 33 M65 27 L51 33" stroke="#264653" stroke-width="3.5" stroke-linecap="round"/>';
    const mouth =
      dragonMood === 'happy'
        ? '<path d="M33 56 Q45 66 57 56" stroke="#264653" stroke-width="3.5" fill="none" stroke-linecap="round"/>'
        : dragonMood === 'hungry'
          ? '<ellipse cx="45" cy="58" rx="9" ry="7" fill="#264653"/>'
          : '<path d="M34 60 Q45 52 56 60" stroke="#264653" stroke-width="3.5" fill="none" stroke-linecap="round"/>';
    return `<svg viewBox="0 0 90 90" width="76" height="76" aria-hidden="true">
      <polygon points="22,26 14,8 34,18" fill="#f4c95d" stroke="#264653" stroke-width="2.5"/>
      <polygon points="68,26 76,8 56,18" fill="#f4c95d" stroke="#264653" stroke-width="2.5"/>
      <rect x="16" y="20" width="58" height="54" rx="22" fill="${body}" stroke="#264653" stroke-width="3"/>
      ${brow}
      <circle cx="33" cy="39" r="4" fill="#264653"/>
      <circle cx="57" cy="39" r="4" fill="#264653"/>
      <circle cx="38" cy="48" r="2.2" fill="#264653"/>
      <circle cx="52" cy="48" r="2.2" fill="#264653"/>
      ${mouth}
    </svg>`;
  }

  const headColor =
    gameType === 'lost_and_found'
      ? '#ffd166'
      : gameType === 'magic_shop'
        ? '#c77dff'
        : gameType === 'who_am_i'
          ? '#72efdd'
          : '#ffadad';

  const mouth =
    mood === 'celebrate' || mood === 'happy'
      ? '<path d="M32 54 Q45 66 58 54" stroke="#2b2d42" stroke-width="3.5" fill="none" stroke-linecap="round"/>'
      : mood === 'funny_misunderstanding'
        ? '<path d="M33 56 Q39 50 45 56 Q51 62 57 56" stroke="#2b2d42" stroke-width="3.5" fill="none" stroke-linecap="round"/>'
        : mood === 'curious' || mood === 'confused'
          ? '<circle cx="45" cy="57" r="5" fill="#2b2d42"/>'
          : '<path d="M36 55 Q45 60 54 55" stroke="#2b2d42" stroke-width="3" fill="none" stroke-linecap="round"/>';

  const hat =
    gameType === 'magic_shop'
      ? '<polygon points="45,4 22,30 68,30" fill="#5e60ce" stroke="#2b2d42" stroke-width="2.5"/><rect x="16" y="28" width="58" height="6" rx="3" fill="#4ea8de" stroke="#2b2d42" stroke-width="2"/>'
      : gameType === 'lend_a_hand'
        ? '<rect x="26" y="10" width="38" height="18" rx="8" fill="#ffffff" stroke="#2b2d42" stroke-width="2.5"/>'
        : '';

  return `<svg viewBox="0 0 90 90" width="76" height="76" aria-hidden="true">
    <circle cx="45" cy="48" r="30" fill="${headColor}" stroke="#2b2d42" stroke-width="3"/>
    ${hat}
    <circle cx="34" cy="43" r="4" fill="#2b2d42"/>
    <circle cx="56" cy="43" r="4" fill="#2b2d42"/>
    <circle cx="27" cy="51" r="4.5" fill="#ff758f" opacity="0.45"/>
    <circle cx="63" cy="51" r="4.5" fill="#ff758f" opacity="0.45"/>
    ${mouth}
  </svg>`;
}

function renderAccessorySvg(accessories: readonly string[]): string {
  const parts: string[] = [];
  if (accessories.includes('clothing:hat')) {
    parts.push(
      '<polygon points="45,4 28,26 62,26" fill="#457b9d" stroke="#264653" stroke-width="2.2"/><rect x="22" y="24" width="46" height="5" rx="2.5" fill="#2a9d8f" stroke="#264653" stroke-width="2"/>',
    );
  }
  if (accessories.includes('clothing:crown')) {
    parts.push(
      '<polygon points="28,27 25,11 37,20 45,8 53,20 65,11 62,27" fill="#ffd166" stroke="#264653" stroke-width="2.2"/>',
    );
  }
  if (accessories.includes('clothing:glasses')) {
    parts.push(
      '<circle cx="35" cy="46" r="8" fill="none" stroke="#1d3557" stroke-width="3"/><circle cx="55" cy="46" r="8" fill="none" stroke="#1d3557" stroke-width="3"/><line x1="43" y1="46" x2="47" y2="46" stroke="#1d3557" stroke-width="3"/>',
    );
  }
  return parts.join('');
}

/** 绘制失物招领候选宠物：按尺寸缩放、填充颜色并叠加配饰。 */
export function renderPetSvg(pet: PetCandidate): string {
  const fill = resolveHex(pet.color);
  const scale = pet.size === 'size:small' ? 0.76 : 1;
  const species = pet.entity;
  let body = '';

  if (species === 'animal:cat') {
    body = `
      <polygon points="23,36 27,16 39,28" fill="${fill}" stroke="#2b2d42" stroke-width="2.5"/>
      <polygon points="67,36 63,16 51,28" fill="${fill}" stroke="#2b2d42" stroke-width="2.5"/>
      <circle cx="45" cy="50" r="24" fill="${fill}" stroke="#2b2d42" stroke-width="2.8"/>
      <circle cx="36" cy="46" r="3.5" fill="#2b2d42"/>
      <circle cx="54" cy="46" r="3.5" fill="#2b2d42"/>
      <polygon points="45,52 41,56 49,56" fill="#ff758f"/>
      <path d="M39 59 Q45 64 51 59" stroke="#2b2d42" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `;
  } else if (species === 'animal:dog') {
    body = `
      <ellipse cx="21" cy="48" rx="8" ry="16" fill="${fill}" stroke="#2b2d42" stroke-width="2.5"/>
      <ellipse cx="69" cy="48" rx="8" ry="16" fill="${fill}" stroke="#2b2d42" stroke-width="2.5"/>
      <circle cx="45" cy="50" r="23" fill="${fill}" stroke="#2b2d42" stroke-width="2.8"/>
      <circle cx="36" cy="46" r="3.5" fill="#2b2d42"/>
      <circle cx="54" cy="46" r="3.5" fill="#2b2d42"/>
      <ellipse cx="45" cy="55" rx="6" ry="4" fill="#2b2d42"/>
      <path d="M40 62 Q45 66 50 62" stroke="#2b2d42" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `;
  } else if (species === 'animal:rabbit') {
    body = `
      <ellipse cx="34" cy="24" rx="7" ry="17" fill="${fill}" stroke="#2b2d42" stroke-width="2.5"/>
      <ellipse cx="56" cy="24" rx="7" ry="17" fill="${fill}" stroke="#2b2d42" stroke-width="2.5"/>
      <circle cx="45" cy="54" r="22" fill="${fill}" stroke="#2b2d42" stroke-width="2.8"/>
      <circle cx="37" cy="50" r="3.5" fill="#2b2d42"/>
      <circle cx="53" cy="50" r="3.5" fill="#2b2d42"/>
      <circle cx="45" cy="56" r="3.5" fill="#ff758f"/>
    `;
  } else if (species === 'animal:duck') {
    body = `
      <circle cx="45" cy="48" r="24" fill="${fill}" stroke="#2b2d42" stroke-width="2.8"/>
      <circle cx="36" cy="42" r="3.5" fill="#2b2d42"/>
      <circle cx="54" cy="42" r="3.5" fill="#2b2d42"/>
      <ellipse cx="45" cy="54" rx="11" ry="6" fill="#f77f00" stroke="#2b2d42" stroke-width="2.2"/>
    `;
  } else {
    body = `
      <circle cx="31" cy="31" r="9" fill="${fill}" stroke="#2b2d42" stroke-width="2.5"/>
      <circle cx="59" cy="31" r="9" fill="${fill}" stroke="#2b2d42" stroke-width="2.5"/>
      <ellipse cx="45" cy="53" rx="26" ry="20" fill="${fill}" stroke="#2b2d42" stroke-width="2.8"/>
      <circle cx="31" cy="31" r="3.8" fill="#2b2d42"/>
      <circle cx="59" cy="31" r="3.8" fill="#2b2d42"/>
      <path d="M32 57 Q45 66 58 57" stroke="#2b2d42" stroke-width="2.8" fill="none" stroke-linecap="round"/>
    `;
  }

  return `<svg viewBox="0 0 90 90" width="84" height="84" aria-hidden="true">
    <g transform="translate(45 48) scale(${scale}) translate(-45 -48)">
      ${body}
      ${renderAccessorySvg(pet.accessories)}
    </g>
  </svg>`;
}

/** 绘制猜猜我是谁中的 4 种神秘生物。 */
export function renderCreatureSvg(creature: CreatureProfile): string {
  const mainColor = resolveHex(creature.colors[0]);
  const accentColor = resolveHex(creature.colors[1], '#ffd166');

  if (creature.species === 'animal:frog') {
    return renderPetSvg({
      id: creature.id,
      entity: 'animal:frog',
      color: creature.colors[0] ?? 'color:green',
      size: creature.size,
      accessories: [],
      funnyWrongLine: '',
    });
  }

  if (creature.species === 'animal:parrot') {
    return `<svg viewBox="0 0 90 90" width="84" height="84" aria-hidden="true">
      <ellipse cx="45" cy="52" rx="20" ry="25" fill="${mainColor}" stroke="#2b2d42" stroke-width="2.8"/>
      <ellipse cx="26" cy="54" rx="8" ry="15" fill="${accentColor}" stroke="#2b2d42" stroke-width="2.2"/>
      <circle cx="39" cy="40" r="3.5" fill="#2b2d42"/>
      <polygon points="48,42 64,47 48,53" fill="#f4c95d" stroke="#2b2d42" stroke-width="2.2"/>
    </svg>`;
  }

  if (creature.species === 'animal:rabbit') {
    return `<svg viewBox="0 0 90 90" width="84" height="84" aria-hidden="true">
      <ellipse cx="35" cy="22" rx="7" ry="18" fill="${mainColor}" stroke="#2b2d42" stroke-width="2.5"/>
      <ellipse cx="55" cy="22" rx="7" ry="18" fill="${mainColor}" stroke="#2b2d42" stroke-width="2.5"/>
      <circle cx="45" cy="54" r="22" fill="${mainColor}" stroke="#2b2d42" stroke-width="2.8"/>
      <circle cx="37" cy="50" r="3.5" fill="#2b2d42"/>
      <circle cx="53" cy="50" r="3.5" fill="#2b2d42"/>
      <circle cx="45" cy="56" r="3.5" fill="#ff758f"/>
    </svg>`;
  }

  if (creature.species === 'animal:owl') {
    return `<svg viewBox="0 0 90 90" width="84" height="84" aria-hidden="true">
      <polygon points="24,28 20,14 36,24" fill="${mainColor}" stroke="#2b2d42" stroke-width="2.4"/>
      <polygon points="66,28 70,14 54,24" fill="${mainColor}" stroke="#2b2d42" stroke-width="2.4"/>
      <ellipse cx="45" cy="50" rx="24" ry="26" fill="${mainColor}" stroke="#2b2d42" stroke-width="2.8"/>
      <circle cx="35" cy="43" r="8" fill="#ffffff" stroke="#2b2d42" stroke-width="2.2"/>
      <circle cx="55" cy="43" r="8" fill="#ffffff" stroke="#2b2d42" stroke-width="2.2"/>
      <circle cx="35" cy="43" r="3.5" fill="#2b2d42"/>
      <circle cx="55" cy="43" r="3.5" fill="#2b2d42"/>
      <polygon points="45,48 40,56 50,56" fill="#f4c95d" stroke="#2b2d42" stroke-width="2"/>
    </svg>`;
  }

  if (creature.species === 'animal:monkey') {
    return `<svg viewBox="0 0 90 90" width="84" height="84" aria-hidden="true">
      <circle cx="19" cy="44" r="9" fill="${mainColor}" stroke="#2b2d42" stroke-width="2.4"/>
      <circle cx="71" cy="44" r="9" fill="${mainColor}" stroke="#2b2d42" stroke-width="2.4"/>
      <circle cx="45" cy="48" r="24" fill="${mainColor}" stroke="#2b2d42" stroke-width="2.8"/>
      <ellipse cx="45" cy="54" rx="16" ry="12" fill="#f3d5b5"/>
      <circle cx="36" cy="42" r="3.5" fill="#2b2d42"/>
      <circle cx="54" cy="42" r="3.5" fill="#2b2d42"/>
      <path d="M37 56 Q45 62 53 56" stroke="#2b2d42" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    </svg>`;
  }

  if (creature.species === 'animal:penguin') {
    return `<svg viewBox="0 0 90 90" width="84" height="84" aria-hidden="true">
      <ellipse cx="45" cy="50" rx="23" ry="27" fill="#343a40" stroke="#2b2d42" stroke-width="2.8"/>
      <ellipse cx="45" cy="54" rx="15" ry="20" fill="#ffffff"/>
      <circle cx="37" cy="39" r="3.5" fill="#2b2d42"/>
      <circle cx="53" cy="39" r="3.5" fill="#2b2d42"/>
      <polygon points="45,44 39,51 51,51" fill="#f77f00" stroke="#2b2d42" stroke-width="2"/>
    </svg>`;
  }

  if (creature.species === 'animal:bear') {
    return `<svg viewBox="0 0 90 90" width="84" height="84" aria-hidden="true">
      <circle cx="24" cy="27" r="10" fill="${mainColor}" stroke="#2b2d42" stroke-width="2.5"/>
      <circle cx="66" cy="27" r="10" fill="${mainColor}" stroke="#2b2d42" stroke-width="2.5"/>
      <circle cx="45" cy="50" r="25" fill="${mainColor}" stroke="#2b2d42" stroke-width="2.8"/>
      <ellipse cx="45" cy="56" rx="11" ry="8" fill="#f3d5b5"/>
      <circle cx="35" cy="43" r="3.5" fill="#2b2d42"/>
      <circle cx="55" cy="43" r="3.5" fill="#2b2d42"/>
      <ellipse cx="45" cy="53" rx="4.5" ry="3" fill="#2b2d42"/>
    </svg>`;
  }

  // animal:panda 或兜底
  return `<svg viewBox="0 0 90 90" width="84" height="84" aria-hidden="true">
    <circle cx="24" cy="28" r="10" fill="#2b2d42"/>
    <circle cx="66" cy="28" r="10" fill="#2b2d42"/>
    <circle cx="45" cy="50" r="25" fill="#ffffff" stroke="#2b2d42" stroke-width="2.8"/>
    <ellipse cx="34" cy="46" rx="7" ry="6" fill="#2b2d42"/>
    <ellipse cx="56" cy="46" rx="7" ry="6" fill="#2b2d42"/>
    <circle cx="34" cy="46" r="2.2" fill="#ffffff"/>
    <circle cx="56" cy="46" r="2.2" fill="#ffffff"/>
    <ellipse cx="45" cy="56" rx="4.5" ry="3" fill="#2b2d42"/>
  </svg>`;
}

/** 绘制魔法小卖部食材与帮帮忙背包物品的几何图标。 */
export function renderItemSvg(conceptId: string): string {
  switch (conceptId) {
    case 'food:apple':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <path d="M32 14 Q38 6 44 12" stroke="#52b788" stroke-width="4" fill="none" stroke-linecap="round"/>
        <circle cx="32" cy="36" r="19" fill="#e63946" stroke="#2b2d42" stroke-width="2.5"/>
      </svg>`;
    case 'animal:fish':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <polygon points="46,32 60,20 60,44" fill="#4ea8de" stroke="#2b2d42" stroke-width="2.4"/>
        <ellipse cx="28" cy="32" rx="19" ry="13" fill="#72efdd" stroke="#2b2d42" stroke-width="2.5"/>
        <circle cx="19" cy="29" r="3" fill="#2b2d42"/>
      </svg>`;
    case 'food:banana':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <path d="M16 42 Q32 54 50 22 Q44 38 16 42 Z" fill="#ffd166" stroke="#2b2d42" stroke-width="2.5"/>
      </svg>`;
    case 'food:carrot':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <path d="M40 16 L48 8 M42 18 L54 16" stroke="#52b788" stroke-width="4" stroke-linecap="round"/>
        <polygon points="14,50 36,16 48,28" fill="#f77f00" stroke="#2b2d42" stroke-width="2.5"/>
      </svg>`;
    case 'clothing:scarf':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <rect x="12" y="18" width="40" height="14" rx="7" fill="#e76f51" stroke="#2b2d42" stroke-width="2.5"/>
        <rect x="34" y="24" width="12" height="28" rx="4" fill="#f4a261" stroke="#2b2d42" stroke-width="2.5"/>
      </svg>`;
    case 'clothing:coat':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <polygon points="20,14 44,14 54,32 46,36 44,52 20,52 18,36 10,32" fill="#457b9d" stroke="#2b2d42" stroke-width="2.5"/>
        <line x1="32" y1="16" x2="32" y2="52" stroke="#f1faee" stroke-width="2.2"/>
      </svg>`;
    case 'food:soup':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <path d="M22 18 Q24 12 22 8 M32 18 Q34 12 32 8 M42 18 Q44 12 42 8" stroke="#f77f00" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <path d="M12 28 H52 A20 20 0 0 1 12 28 Z" fill="#ffb703" stroke="#2b2d42" stroke-width="2.5"/>
      </svg>`;
    case 'food:ice_cream':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <circle cx="32" cy="24" r="14" fill="#ffafcc" stroke="#2b2d42" stroke-width="2.5"/>
        <polygon points="20,32 44,32 32,56" fill="#e9c46a" stroke="#2b2d42" stroke-width="2.5"/>
      </svg>`;
    case 'item:fan':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <circle cx="32" cy="28" r="16" fill="#a8dadc" stroke="#2b2d42" stroke-width="2.5"/>
        <circle cx="32" cy="28" r="4" fill="#2b2d42"/>
        <rect x="29" y="44" width="6" height="12" rx="2" fill="#457b9d"/>
      </svg>`;
    case 'item:soap':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <rect x="14" y="24" width="36" height="22" rx="10" fill="#bde0fe" stroke="#2b2d42" stroke-width="2.5"/>
        <circle cx="46" cy="16" r="5" fill="#e0fbfc" stroke="#4ea8de" stroke-width="2"/>
        <circle cx="22" cy="14" r="3.5" fill="#e0fbfc" stroke="#4ea8de" stroke-width="2"/>
      </svg>`;
    case 'clothing:umbrella':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <path d="M10 34 A22 22 0 0 1 54 34 Z" fill="#4ea8de" stroke="#2b2d42" stroke-width="2.5"/>
        <path d="M32 34 V50 A5 5 0 0 1 22 50" fill="none" stroke="#2b2d42" stroke-width="3" stroke-linecap="round"/>
      </svg>`;
    case 'clothing:raincoat':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <polygon points="20,14 44,14 54,32 46,36 44,54 20,54 18,36 10,32" fill="#f4c95d" stroke="#2b2d42" stroke-width="2.5"/>
        <line x1="32" y1="16" x2="32" y2="54" stroke="#2b2d42" stroke-width="2"/>
      </svg>`;
    case 'clothing:boots':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <path d="M18 14 H32 V42 H46 V52 H18 Z" fill="#6ab04c" stroke="#2b2d42" stroke-width="2.5"/>
      </svg>`;
    case 'toy:kite':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <polygon points="32,8 50,26 32,46 14,26" fill="#ff758f" stroke="#2b2d42" stroke-width="2.5"/>
        <path d="M32 46 Q38 52 30 58" fill="none" stroke="#2b2d42" stroke-width="2.2"/>
      </svg>`;
    default:
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        <rect x="16" y="16" width="32" height="32" rx="10" fill="#a8dadc" stroke="#2b2d42" stroke-width="2.5"/>
      </svg>`;
  }
}

/** 绘制魔法大锅，随 cauldronEffect 展示泡泡、水花、烟雾或星光。 */
export function renderCauldronSvg(effect?: string): string {
  const topVisual =
    effect === 'sparkle_success'
      ? '<circle cx="30" cy="20" r="5" fill="#ffd166"/><circle cx="52" cy="14" r="6" fill="#ffd166"/><circle cx="72" cy="22" r="4" fill="#72efdd"/>'
      : effect === 'too_many_splash'
        ? '<path d="M22 28 Q32 8 44 26 Q54 6 66 26 Q76 14 82 28" stroke="#4ea8de" stroke-width="4" fill="none" stroke-linecap="round"/>'
        : effect === 'wrong_ingredient_poof'
          ? '<circle cx="36" cy="20" r="10" fill="#adb5bd" opacity="0.8"/><circle cx="54" cy="16" r="12" fill="#ced4da" opacity="0.8"/><circle cx="68" cy="24" r="8" fill="#adb5bd" opacity="0.8"/>'
          : '<circle cx="38" cy="24" r="5" fill="#95d5b2"/><circle cx="55" cy="18" r="6" fill="#74c69d"/><circle cx="67" cy="26" r="4" fill="#95d5b2"/>';

  return `<svg viewBox="0 0 100 90" width="96" height="86" aria-hidden="true">
    ${topVisual}
    <ellipse cx="50" cy="34" rx="30" ry="8" fill="#52b788" stroke="#1b4332" stroke-width="2.5"/>
    <path d="M20 34 C16 68 30 78 50 78 C70 78 84 68 80 34 Z" fill="#2d3142" stroke="#1b1d28" stroke-width="3"/>
    <ellipse cx="50" cy="34" rx="28" ry="6" fill="#40916c"/>
  </svg>`;
}

/** 绘制神秘盲盒：未揭晓时展示问号礼盒，通关后揭示神秘生物。 */
export function renderMysteryBoxSvg(revealed?: CreatureProfile): string {
  if (revealed) {
    return renderCreatureSvg(revealed);
  }
  return `<svg viewBox="0 0 90 90" width="88" height="88" aria-hidden="true">
    <rect x="15" y="24" width="60" height="52" rx="12" fill="#9d75cb" stroke="#2b2d42" stroke-width="3"/>
    <rect x="11" y="16" width="68" height="14" rx="6" fill="#ffd166" stroke="#2b2d42" stroke-width="2.5"/>
    <text x="45" y="61" text-anchor="middle" font-size="30" font-weight="800" fill="#ffffff">?</text>
  </svg>`;
}

/** 话芽小图标。 */
export function renderSproutSvg(): string {
  return `<svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true">
    <path d="M16 28 V14" stroke="#2d6a4f" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="11" cy="12" rx="6" ry="4" transform="rotate(-25 11 12)" fill="#74c69d" stroke="#2d6a4f" stroke-width="1.8"/>
    <ellipse cx="21" cy="10" rx="6" ry="4" transform="rotate(25 21 10)" fill="#52b788" stroke="#2d6a4f" stroke-width="1.8"/>
  </svg>`;
}
