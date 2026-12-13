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

/** 绘制居民或坏脾气龙的绘本风肖像，与主舞台分层水粉角色保持一致。 */
export function renderResidentSvg(
  gameType: GameType,
  mood: ReactionMood,
  dragonMood?: 'grumpy' | 'hungry' | 'happy',
): string {
  if (gameType === 'grand_quest') {
    const happy = mood === 'celebrate' || dragonMood === 'happy';
    const hungry = !happy && dragonMood === 'hungry';
    const body = happy ? '#76c893' : hungry ? '#f4a261' : '#e76f51';
    const wing = happy ? '#99d98c' : '#f4c95d';
    const brow = happy
      ? '<path d="M24 34 Q31 28 38 34 M52 34 Q59 28 66 34" stroke="#2b3438" stroke-width="2.8" fill="none" stroke-linecap="round"/>'
      : '<path d="M23 31 L38 36 M67 31 L52 36" stroke="#2b3438" stroke-width="3.2" stroke-linecap="round"/>';
    const mouth = happy
      ? '<path d="M33 58 Q45 69 57 58 Z" fill="#ffe5ec" stroke="#2b3438" stroke-width="2.6" stroke-linejoin="round"/>'
      : hungry
        ? '<ellipse cx="45" cy="60" rx="9" ry="7" fill="#5c2b29" stroke="#2b3438" stroke-width="2.4"/>'
        : '<path d="M34 62 Q45 54 56 62" stroke="#2b3438" stroke-width="3" fill="none" stroke-linecap="round"/>';
    return `<svg viewBox="0 0 90 90" width="76" height="76" aria-hidden="true">
      <circle cx="45" cy="45" r="42" fill="#f7f2e4" stroke="#cfe1c6" stroke-width="2.5"/>
      <path d="M16 54 Q6 36 18 34 L26 48 Z" fill="${wing}" stroke="#2b3438" stroke-width="2.2"/>
      <path d="M74 54 Q84 36 72 34 L64 48 Z" fill="${wing}" stroke="#2b3438" stroke-width="2.2"/>
      <path d="M24 27 Q14 10 22 9 Q31 16 33 26 Z" fill="#f4c95d" stroke="#2b3438" stroke-width="2.2"/>
      <path d="M66 27 Q76 10 68 9 Q59 16 57 26 Z" fill="#f4c95d" stroke="#2b3438" stroke-width="2.2"/>
      <rect x="17" y="23" width="56" height="52" rx="22" fill="${body}" stroke="#2b3438" stroke-width="2.6"/>
      <ellipse cx="45" cy="70" rx="18" ry="10" fill="#fef3c7"/>
      <ellipse cx="33" cy="32" rx="9" ry="4" fill="#ffffff" opacity="0.22"/>
      ${brow}
      <circle cx="33" cy="42" r="4.2" fill="#2b3438"/><circle cx="31.7" cy="40.6" r="1.4" fill="#ffffff"/>
      <circle cx="57" cy="42" r="4.2" fill="#2b3438"/><circle cx="55.7" cy="40.6" r="1.4" fill="#ffffff"/>
      <circle cx="39" cy="51" r="2" fill="#2b3438"/><circle cx="51" cy="51" r="2" fill="#2b3438"/>
      ${mouth}
    </svg>`;
  }

  const palette =
    gameType === 'lost_and_found'
      ? { coat: '#e9a93a', trim: '#2a9d8f', hair: '#6d4c3d', bg: '#fff8e7' }
      : gameType === 'magic_shop'
        ? { coat: '#5e548e', trim: '#ffd166', hair: '#e8e8f2', bg: '#f1eefc' }
        : gameType === 'who_am_i'
          ? { coat: '#40916c', trim: '#f4a261', hair: '#5c4033', bg: '#eaf7ef' }
          : { coat: '#f28482', trim: '#fffbeb', hair: '#7f4f24', bg: '#fff1f0' };

  const mouth =
    mood === 'celebrate' || mood === 'happy'
      ? '<path d="M35 55 Q45 65 55 55 Z" fill="#e76f51" stroke="#2b3438" stroke-width="2.4"/>'
      : mood === 'funny_misunderstanding'
        ? '<ellipse cx="45" cy="58" rx="6" ry="5" fill="#5c2b29" stroke="#2b3438" stroke-width="2.2"/>'
        : mood === 'curious' || mood === 'confused'
          ? '<circle cx="45" cy="58" r="4.2" fill="none" stroke="#2b3438" stroke-width="2.4"/>'
          : '<path d="M37 56 Q45 61 53 56" stroke="#2b3438" stroke-width="2.6" fill="none" stroke-linecap="round"/>';

  const headgear =
    gameType === 'magic_shop'
      ? '<path d="M16 32 Q45 25 74 32 Q45 37 16 32 Z" fill="#4c3f91" stroke="#2b3438" stroke-width="2.2"/><path d="M26 31 Q41 6 52 5 Q58 20 63 31 Z" fill="#4c3f91" stroke="#2b3438" stroke-width="2.2"/><rect x="29" y="25" width="32" height="5" rx="2.5" fill="#ffd166" stroke="#2b3438" stroke-width="1.6"/>'
      : gameType === 'lend_a_hand'
        ? '<circle cx="33" cy="18" r="10" fill="#ffffff" stroke="#2b3438" stroke-width="2.2"/><circle cx="45" cy="14" r="12" fill="#ffffff" stroke="#2b3438" stroke-width="2.2"/><circle cx="57" cy="18" r="10" fill="#ffffff" stroke="#2b3438" stroke-width="2.2"/><rect x="27" y="20" width="36" height="10" rx="4" fill="#ffffff" stroke="#2b3438" stroke-width="2.2"/>'
        : gameType === 'lost_and_found'
          ? '<ellipse cx="43" cy="24" rx="24" ry="9" transform="rotate(-6 43 24)" fill="#2a9d8f" stroke="#2b3438" stroke-width="2.2"/><circle cx="43" cy="14" r="3.5" fill="#ffd166" stroke="#2b3438" stroke-width="1.8"/>'
          : '<ellipse cx="45" cy="28" rx="30" ry="6.5" fill="#d4a373" stroke="#2b3438" stroke-width="2.2"/><path d="M26 28 A19 16 0 0 1 64 28 Z" fill="#d4a373" stroke="#2b3438" stroke-width="2.2"/><ellipse cx="60" cy="18" rx="8" ry="3.5" transform="rotate(-28 60 18)" fill="#52b788" stroke="#2b3438" stroke-width="1.6"/>';

  const beard =
    gameType === 'magic_shop'
      ? '<path d="M30 57 Q45 74 60 57 Q45 62 30 57 Z" fill="#f1f5f9" stroke="#2b3438" stroke-width="2"/>'
      : '';

  return `<svg viewBox="0 0 90 90" width="76" height="76" aria-hidden="true">
    <circle cx="45" cy="45" r="42" fill="${palette.bg}" stroke="#cfe1c6" stroke-width="2.5"/>
    <path d="M22 83 Q25 65 45 65 Q65 65 68 83 Z" fill="${palette.coat}" stroke="#2b3438" stroke-width="2.4"/>
    <ellipse cx="45" cy="69" rx="14" ry="5" fill="${palette.trim}" stroke="#2b3438" stroke-width="1.8"/>
    <circle cx="21" cy="46" r="5.5" fill="#ffe3c4" stroke="#2b3438" stroke-width="2"/>
    <circle cx="69" cy="46" r="5.5" fill="#ffe3c4" stroke="#2b3438" stroke-width="2"/>
    <circle cx="45" cy="46" r="23" fill="#ffe4c8" stroke="#2b3438" stroke-width="2.6"/>
    <path d="M23 41 A22 22 0 0 1 67 41 Q55 34 45 32 Q34 34 23 41 Z" fill="${palette.hair}" stroke="#2b3438" stroke-width="2"/>
    ${beard}
    <circle cx="35" cy="45" r="3.8" fill="#2b3438"/><circle cx="33.8" cy="43.7" r="1.3" fill="#ffffff"/>
    <circle cx="55" cy="45" r="3.8" fill="#2b3438"/><circle cx="53.8" cy="43.7" r="1.3" fill="#ffffff"/>
    <ellipse cx="29" cy="52" rx="5" ry="3.2" fill="#f47286" opacity="0.45"/>
    <ellipse cx="61" cy="52" rx="5" ry="3.2" fill="#f47286" opacity="0.45"/>
    ${mouth}
    ${headgear}
  </svg>`;
}

function renderAccessorySvg(accessories: readonly string[]): string {
  const parts: string[] = [];
  if (accessories.includes('clothing:hat')) {
    parts.push(
      '<path d="M25 22 Q45 16 65 22 Q45 26 25 22 Z" fill="#2a9d8f" stroke="#2b3438" stroke-width="2"/><path d="M32 21 Q39 5 45 4 Q51 5 58 21 Z" fill="#457b9d" stroke="#2b3438" stroke-width="2"/><rect x="33" y="16" width="24" height="4" rx="2" fill="#ffd166" stroke="#2b3438" stroke-width="1.4"/>',
    );
  }
  if (accessories.includes('clothing:crown')) {
    parts.push(
      '<polygon points="30,23 27,9 38,16 45,5 52,16 63,9 60,23" fill="#ffd166" stroke="#2b3438" stroke-width="2" stroke-linejoin="round"/><circle cx="45" cy="14" r="2.2" fill="#e76f51"/>',
    );
  }
  if (accessories.includes('clothing:glasses')) {
    parts.push(
      '<circle cx="35" cy="48" r="8" fill="#ffffff" fill-opacity="0.28" stroke="#1d3557" stroke-width="2.8"/><circle cx="55" cy="48" r="8" fill="#ffffff" fill-opacity="0.28" stroke="#1d3557" stroke-width="2.8"/><line x1="43" y1="48" x2="47" y2="48" stroke="#1d3557" stroke-width="2.8"/>',
    );
  }
  return parts.join('');
}

const PET_PLATE =
  '<circle cx="45" cy="47" r="40" fill="#fbf6e9" stroke="#d5e4cd" stroke-width="2.2"/><ellipse cx="45" cy="77" rx="22" ry="5" fill="#2b3438" opacity="0.16"/>';

/** 绘制失物招领候选宠物：按尺寸缩放、填充水粉绘本色与高光并叠加配饰。 */
export function renderPetSvg(pet: PetCandidate): string {
  const fill = resolveHex(pet.color);
  const scale = pet.size === 'size:small' ? 0.78 : 1;
  const species = pet.entity;
  let body = '';

  if (species === 'animal:cat') {
    body = `
      <polygon points="20,40 23,15 39,30" fill="${fill}" stroke="#2b3438" stroke-width="2.5" stroke-linejoin="round"/>
      <polygon points="24,35 26,21 35,30" fill="#ffcad4"/>
      <polygon points="70,40 67,15 51,30" fill="${fill}" stroke="#2b3438" stroke-width="2.5" stroke-linejoin="round"/>
      <polygon points="66,35 64,21 55,30" fill="#ffcad4"/>
      <circle cx="45" cy="51" r="23" fill="${fill}" stroke="#2b3438" stroke-width="2.6"/>
      <ellipse cx="37" cy="37" rx="9" ry="4.5" fill="#ffffff" opacity="0.24"/>
      <ellipse cx="29" cy="55" rx="4.5" ry="2.8" fill="#ff758f" opacity="0.42"/>
      <ellipse cx="61" cy="55" rx="4.5" ry="2.8" fill="#ff758f" opacity="0.42"/>
      <circle cx="36" cy="48" r="3.6" fill="#2b3438"/><circle cx="34.8" cy="46.8" r="1.2" fill="#ffffff"/>
      <circle cx="54" cy="48" r="3.6" fill="#2b3438"/><circle cx="52.8" cy="46.8" r="1.2" fill="#ffffff"/>
      <polygon points="45,53 41.5,57 48.5,57" fill="#ff758f"/>
      <path d="M39 60 Q45 64 51 60" stroke="#2b3438" stroke-width="2.3" fill="none" stroke-linecap="round"/>
      <path d="M18 51 L29 53 M18 57 L29 56 M72 51 L61 53 M72 57 L61 56" stroke="#2b3438" stroke-width="1.6" stroke-linecap="round"/>
    `;
  } else if (species === 'animal:dog') {
    body = `
      <ellipse cx="20" cy="50" rx="8.5" ry="17" transform="rotate(8 20 50)" fill="${fill}" stroke="#2b3438" stroke-width="2.5"/>
      <ellipse cx="70" cy="50" rx="8.5" ry="17" transform="rotate(-8 70 50)" fill="${fill}" stroke="#2b3438" stroke-width="2.5"/>
      <circle cx="45" cy="51" r="23" fill="${fill}" stroke="#2b3438" stroke-width="2.6"/>
      <ellipse cx="37" cy="36" rx="9" ry="4.5" fill="#ffffff" opacity="0.24"/>
      <ellipse cx="45" cy="59" rx="13" ry="9" fill="#fff3dc"/>
      <ellipse cx="30" cy="55" rx="4.2" ry="2.6" fill="#ff758f" opacity="0.4"/>
      <ellipse cx="60" cy="55" rx="4.2" ry="2.6" fill="#ff758f" opacity="0.4"/>
      <circle cx="36" cy="47" r="3.6" fill="#2b3438"/><circle cx="34.8" cy="45.8" r="1.2" fill="#ffffff"/>
      <circle cx="54" cy="47" r="3.6" fill="#2b3438"/><circle cx="52.8" cy="45.8" r="1.2" fill="#ffffff"/>
      <ellipse cx="45" cy="55" rx="5.5" ry="3.8" fill="#2b3438"/>
      <path d="M40 62 Q45 66 50 62" stroke="#2b3438" stroke-width="2.3" fill="none" stroke-linecap="round"/>
    `;
  } else if (species === 'animal:rabbit') {
    body = `
      <ellipse cx="34" cy="25" rx="7" ry="17" fill="${fill}" stroke="#2b3438" stroke-width="2.5"/>
      <ellipse cx="34" cy="26" rx="3.4" ry="11" fill="#ffcad4"/>
      <ellipse cx="56" cy="25" rx="7" ry="17" fill="${fill}" stroke="#2b3438" stroke-width="2.5"/>
      <ellipse cx="56" cy="26" rx="3.4" ry="11" fill="#ffcad4"/>
      <circle cx="45" cy="55" r="22" fill="${fill}" stroke="#2b3438" stroke-width="2.6"/>
      <ellipse cx="37" cy="41" rx="8" ry="4" fill="#ffffff" opacity="0.24"/>
      <ellipse cx="30" cy="58" rx="4.5" ry="2.8" fill="#ff758f" opacity="0.45"/>
      <ellipse cx="60" cy="58" rx="4.5" ry="2.8" fill="#ff758f" opacity="0.45"/>
      <circle cx="37" cy="51" r="3.5" fill="#2b3438"/><circle cx="35.9" cy="49.8" r="1.2" fill="#ffffff"/>
      <circle cx="53" cy="51" r="3.5" fill="#2b3438"/><circle cx="51.9" cy="49.8" r="1.2" fill="#ffffff"/>
      <circle cx="45" cy="57" r="3.2" fill="#ff758f"/>
      <path d="M40 62 Q45 65 50 62" stroke="#2b3438" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    `;
  } else if (species === 'animal:duck') {
    body = `
      <path d="M40 24 Q45 14 52 22" fill="none" stroke="${fill}" stroke-width="5" stroke-linecap="round"/>
      <circle cx="45" cy="49" r="23" fill="${fill}" stroke="#2b3438" stroke-width="2.6"/>
      <ellipse cx="36" cy="35" rx="8.5" ry="4" fill="#ffffff" opacity="0.25"/>
      <ellipse cx="30" cy="51" rx="4.2" ry="2.6" fill="#ff758f" opacity="0.4"/>
      <ellipse cx="60" cy="51" rx="4.2" ry="2.6" fill="#ff758f" opacity="0.4"/>
      <circle cx="36" cy="44" r="3.5" fill="#2b3438"/><circle cx="34.9" cy="42.9" r="1.2" fill="#ffffff"/>
      <circle cx="54" cy="44" r="3.5" fill="#2b3438"/><circle cx="52.9" cy="42.9" r="1.2" fill="#ffffff"/>
      <ellipse cx="45" cy="55" rx="11.5" ry="6" fill="#f77f00" stroke="#2b3438" stroke-width="2.2"/>
      <ellipse cx="42" cy="53" rx="4.5" ry="1.8" fill="#ffd166" opacity="0.7"/>
    `;
  } else {
    body = `
      <circle cx="31" cy="32" r="9.5" fill="${fill}" stroke="#2b3438" stroke-width="2.5"/>
      <circle cx="59" cy="32" r="9.5" fill="${fill}" stroke="#2b3438" stroke-width="2.5"/>
      <ellipse cx="45" cy="54" rx="25" ry="19" fill="${fill}" stroke="#2b3438" stroke-width="2.6"/>
      <ellipse cx="45" cy="63" rx="16" ry="7" fill="#d8f3dc" opacity="0.8"/>
      <circle cx="31" cy="32" r="5" fill="#ffffff"/><circle cx="31" cy="32" r="3.2" fill="#2b3438"/><circle cx="29.9" cy="30.9" r="1.1" fill="#ffffff"/>
      <circle cx="59" cy="32" r="5" fill="#ffffff"/><circle cx="59" cy="32" r="3.2" fill="#2b3438"/><circle cx="57.9" cy="30.9" r="1.1" fill="#ffffff"/>
      <ellipse cx="28" cy="54" rx="4.5" ry="2.8" fill="#ff758f" opacity="0.42"/>
      <ellipse cx="62" cy="54" rx="4.5" ry="2.8" fill="#ff758f" opacity="0.42"/>
      <path d="M33 58 Q45 66 57 58" stroke="#2b3438" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    `;
  }

  return `<svg viewBox="0 0 90 90" width="84" height="84" aria-hidden="true">
    ${PET_PLATE}
    <g transform="translate(45 50) scale(${scale}) translate(-45 -50)">
      ${body}
      ${renderAccessorySvg(pet.accessories)}
    </g>
  </svg>`;
}

/** 绘制猜猜我是谁中的绘本风神秘生物。 */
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
      ${PET_PLATE}
      <path d="M36 24 Q42 12 49 20 Q53 14 55 24" fill="${accentColor}" stroke="#2b3438" stroke-width="2"/>
      <ellipse cx="45" cy="52" rx="19" ry="24" fill="${mainColor}" stroke="#2b3438" stroke-width="2.6"/>
      <ellipse cx="27" cy="55" rx="8.5" ry="15" transform="rotate(10 27 55)" fill="${accentColor}" stroke="#2b3438" stroke-width="2.2"/>
      <circle cx="39" cy="41" r="5" fill="#ffffff" stroke="#2b3438" stroke-width="1.6"/>
      <circle cx="40" cy="41" r="2.8" fill="#2b3438"/><circle cx="39" cy="40" r="1" fill="#ffffff"/>
      <path d="M47 41 Q64 43 61 52 Q53 54 47 51 Z" fill="#f4c95d" stroke="#2b3438" stroke-width="2.2"/>
    </svg>`;
  }

  if (creature.species === 'animal:rabbit') {
    return renderPetSvg({
      id: creature.id,
      entity: 'animal:rabbit',
      color: creature.colors[0] ?? 'color:white',
      size: creature.size,
      accessories: [],
      funnyWrongLine: '',
    });
  }

  if (creature.species === 'animal:owl') {
    return `<svg viewBox="0 0 90 90" width="84" height="84" aria-hidden="true">
      ${PET_PLATE}
      <polygon points="24,29 20,14 36,24" fill="${mainColor}" stroke="#2b3438" stroke-width="2.3" stroke-linejoin="round"/>
      <polygon points="66,29 70,14 54,24" fill="${mainColor}" stroke="#2b3438" stroke-width="2.3" stroke-linejoin="round"/>
      <ellipse cx="45" cy="51" rx="23" ry="25" fill="${mainColor}" stroke="#2b3438" stroke-width="2.6"/>
      <ellipse cx="45" cy="63" rx="14" ry="11" fill="#f3e5cc"/>
      <path d="M36 62 Q40 65 44 62 M46 62 Q50 65 54 62" stroke="#8d6e63" stroke-width="1.6" fill="none"/>
      <circle cx="35" cy="43" r="8.5" fill="#fffdf7" stroke="#2b3438" stroke-width="2.2"/>
      <circle cx="55" cy="43" r="8.5" fill="#fffdf7" stroke="#2b3438" stroke-width="2.2"/>
      <circle cx="35" cy="43" r="3.6" fill="#2b3438"/><circle cx="33.8" cy="41.8" r="1.2" fill="#ffffff"/>
      <circle cx="55" cy="43" r="3.6" fill="#2b3438"/><circle cx="53.8" cy="41.8" r="1.2" fill="#ffffff"/>
      <polygon points="45,47 40,55 50,55" fill="#f4c95d" stroke="#2b3438" stroke-width="2" stroke-linejoin="round"/>
    </svg>`;
  }

  if (creature.species === 'animal:monkey') {
    return `<svg viewBox="0 0 90 90" width="84" height="84" aria-hidden="true">
      ${PET_PLATE}
      <circle cx="19" cy="45" r="9" fill="${mainColor}" stroke="#2b3438" stroke-width="2.3"/><circle cx="19" cy="45" r="4.8" fill="#f3d5b5"/>
      <circle cx="71" cy="45" r="9" fill="${mainColor}" stroke="#2b3438" stroke-width="2.3"/><circle cx="71" cy="45" r="4.8" fill="#f3d5b5"/>
      <circle cx="45" cy="49" r="23" fill="${mainColor}" stroke="#2b3438" stroke-width="2.6"/>
      <ellipse cx="45" cy="56" rx="16" ry="12" fill="#f3d5b5"/>
      <ellipse cx="32" cy="54" rx="4" ry="2.5" fill="#ff758f" opacity="0.4"/>
      <ellipse cx="58" cy="54" rx="4" ry="2.5" fill="#ff758f" opacity="0.4"/>
      <circle cx="36" cy="43" r="3.5" fill="#2b3438"/><circle cx="34.9" cy="41.9" r="1.1" fill="#ffffff"/>
      <circle cx="54" cy="43" r="3.5" fill="#2b3438"/><circle cx="52.9" cy="41.9" r="1.1" fill="#ffffff"/>
      <path d="M37 57 Q45 63 53 57" stroke="#2b3438" stroke-width="2.3" fill="none" stroke-linecap="round"/>
    </svg>`;
  }

  if (creature.species === 'animal:penguin') {
    return `<svg viewBox="0 0 90 90" width="84" height="84" aria-hidden="true">
      ${PET_PLATE}
      <ellipse cx="21" cy="55" rx="6" ry="14" transform="rotate(14 21 55)" fill="#343a40" stroke="#2b3438" stroke-width="2.2"/>
      <ellipse cx="69" cy="55" rx="6" ry="14" transform="rotate(-14 69 55)" fill="#343a40" stroke="#2b3438" stroke-width="2.2"/>
      <ellipse cx="45" cy="51" rx="22" ry="25" fill="#343a40" stroke="#2b3438" stroke-width="2.6"/>
      <ellipse cx="45" cy="55" rx="15" ry="19" fill="#fffdf7"/>
      <ellipse cx="32" cy="45" rx="3.8" ry="2.4" fill="#ff758f" opacity="0.42"/>
      <ellipse cx="58" cy="45" rx="3.8" ry="2.4" fill="#ff758f" opacity="0.42"/>
      <circle cx="37" cy="40" r="3.5" fill="#2b3438"/><circle cx="35.9" cy="38.9" r="1.1" fill="#ffffff"/>
      <circle cx="53" cy="40" r="3.5" fill="#2b3438"/><circle cx="51.9" cy="38.9" r="1.1" fill="#ffffff"/>
      <polygon points="45,44 39,51 51,51" fill="#f77f00" stroke="#2b3438" stroke-width="2" stroke-linejoin="round"/>
    </svg>`;
  }

  if (creature.species === 'animal:bear') {
    return `<svg viewBox="0 0 90 90" width="84" height="84" aria-hidden="true">
      ${PET_PLATE}
      <circle cx="24" cy="28" r="10" fill="${mainColor}" stroke="#2b3438" stroke-width="2.4"/><circle cx="24" cy="28" r="5" fill="#f3d5b5"/>
      <circle cx="66" cy="28" r="10" fill="${mainColor}" stroke="#2b3438" stroke-width="2.4"/><circle cx="66" cy="28" r="5" fill="#f3d5b5"/>
      <circle cx="45" cy="51" r="24" fill="${mainColor}" stroke="#2b3438" stroke-width="2.6"/>
      <ellipse cx="45" cy="57" rx="12" ry="8.5" fill="#f3d5b5"/>
      <circle cx="35" cy="44" r="3.5" fill="#2b3438"/><circle cx="33.9" cy="42.9" r="1.1" fill="#ffffff"/>
      <circle cx="55" cy="44" r="3.5" fill="#2b3438"/><circle cx="53.9" cy="42.9" r="1.1" fill="#ffffff"/>
      <ellipse cx="45" cy="54" rx="4.5" ry="3" fill="#2b3438"/>
      <path d="M40 60 Q45 63 50 60" stroke="#2b3438" stroke-width="2" fill="none" stroke-linecap="round"/>
    </svg>`;
  }

  // animal:panda 或兜底
  return `<svg viewBox="0 0 90 90" width="84" height="84" aria-hidden="true">
    ${PET_PLATE}
    <circle cx="24" cy="28" r="9.5" fill="#2b3438"/>
    <circle cx="66" cy="28" r="9.5" fill="#2b3438"/>
    <circle cx="45" cy="51" r="24" fill="#fffdf7" stroke="#2b3438" stroke-width="2.6"/>
    <ellipse cx="34" cy="47" rx="7.2" ry="6" transform="rotate(-14 34 47)" fill="#2b3438"/>
    <ellipse cx="56" cy="47" rx="7.2" ry="6" transform="rotate(14 56 47)" fill="#2b3438"/>
    <circle cx="34.5" cy="46.5" r="2.3" fill="#ffffff"/>
    <circle cx="55.5" cy="46.5" r="2.3" fill="#ffffff"/>
    <ellipse cx="29" cy="56" rx="4" ry="2.5" fill="#ff758f" opacity="0.4"/>
    <ellipse cx="61" cy="56" rx="4" ry="2.5" fill="#ff758f" opacity="0.4"/>
    <ellipse cx="45" cy="56" rx="4.5" ry="3" fill="#2b3438"/>
    <path d="M40 62 Q45 65 50 62" stroke="#2b3438" stroke-width="2" fill="none" stroke-linecap="round"/>
  </svg>`;
}

const ITEM_PLATE = '<circle cx="32" cy="32" r="29" fill="#fbf6e9" stroke="#d5e4cd" stroke-width="2"/>';

/** 绘制魔法小卖部食材与帮帮忙背包物品的水粉绘本图标。 */
export function renderItemSvg(conceptId: string): string {
  switch (conceptId) {
    case 'food:apple':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        ${ITEM_PLATE}
        <path d="M32 18 V11" stroke="#6f4518" stroke-width="3" stroke-linecap="round"/>
        <ellipse cx="39" cy="13" rx="6.5" ry="3.5" transform="rotate(-24 39 13)" fill="#52b788" stroke="#2b3438" stroke-width="1.6"/>
        <circle cx="32" cy="36" r="17" fill="#e63946" stroke="#2b3438" stroke-width="2.4"/>
        <ellipse cx="25" cy="30" rx="5" ry="7" transform="rotate(-18 25 30)" fill="#ffffff" opacity="0.32"/>
      </svg>`;
    case 'animal:fish':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        ${ITEM_PLATE}
        <polygon points="44,32 56,21 56,43" fill="#4ea8de" stroke="#2b3438" stroke-width="2.2" stroke-linejoin="round"/>
        <ellipse cx="28" cy="32" rx="18" ry="12" fill="#72efdd" stroke="#2b3438" stroke-width="2.4"/>
        <path d="M27 25 Q32 32 27 39 M34 26 Q38 32 34 38" stroke="#2a9d8f" stroke-width="1.8" fill="none"/>
        <circle cx="19" cy="30" r="3" fill="#2b3438"/><circle cx="18.2" cy="29.2" r="1" fill="#ffffff"/>
      </svg>`;
    case 'food:banana':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        ${ITEM_PLATE}
        <path d="M16 42 Q32 54 49 20 Q43 37 16 42 Z" fill="#ffd166" stroke="#2b3438" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M25 42 Q35 42 44 28" stroke="#fff3b0" stroke-width="2.4" fill="none" stroke-linecap="round"/>
        <circle cx="49" cy="19" r="2.6" fill="#6f4518"/>
      </svg>`;
    case 'food:carrot':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        ${ITEM_PLATE}
        <path d="M40 18 L47 9 M42 20 L53 16 M39 17 L41 8" stroke="#52b788" stroke-width="3.5" stroke-linecap="round"/>
        <polygon points="15,49 35,17 47,29" fill="#f77f00" stroke="#2b3438" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M28 31 L34 37 M23 39 L28 43" stroke="#d95d00" stroke-width="2" stroke-linecap="round"/>
      </svg>`;
    case 'clothing:scarf':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        ${ITEM_PLATE}
        <rect x="13" y="18" width="38" height="13" rx="6.5" fill="#e76f51" stroke="#2b3438" stroke-width="2.3"/>
        <rect x="33" y="24" width="12" height="25" rx="4" fill="#f4a261" stroke="#2b3438" stroke-width="2.3"/>
        <line x1="33" y1="35" x2="45" y2="35" stroke="#fff3b0" stroke-width="2.5"/>
        <path d="M35 49 V54 M39 49 V54 M43 49 V54" stroke="#e76f51" stroke-width="2.2" stroke-linecap="round"/>
      </svg>`;
    case 'clothing:coat':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        ${ITEM_PLATE}
        <polygon points="20,15 44,15 53,32 45,36 43,51 21,51 19,36 11,32" fill="#457b9d" stroke="#2b3438" stroke-width="2.3" stroke-linejoin="round"/>
        <line x1="32" y1="16" x2="32" y2="51" stroke="#f1faee" stroke-width="2.2"/>
        <circle cx="28" cy="28" r="2" fill="#ffd166"/><circle cx="28" cy="38" r="2" fill="#ffd166"/>
      </svg>`;
    case 'food:soup':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        ${ITEM_PLATE}
        <path d="M23 20 Q25 14 23 10 M32 19 Q34 13 32 9 M41 20 Q43 14 41 10" stroke="#f77f00" stroke-width="2.4" fill="none" stroke-linecap="round"/>
        <ellipse cx="32" cy="29" rx="19" ry="5" fill="#ffd166" stroke="#2b3438" stroke-width="2.2"/>
        <path d="M13 29 H51 A19 19 0 0 1 13 29 Z" fill="#e07a5f" stroke="#2b3438" stroke-width="2.4"/>
      </svg>`;
    case 'food:ice_cream':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        ${ITEM_PLATE}
        <polygon points="21,32 43,32 32,55" fill="#e9c46a" stroke="#2b3438" stroke-width="2.3" stroke-linejoin="round"/>
        <circle cx="32" cy="24" r="13" fill="#ffafcc" stroke="#2b3438" stroke-width="2.3"/>
        <ellipse cx="27" cy="20" rx="4" ry="3" fill="#ffffff" opacity="0.45"/>
        <circle cx="32" cy="11" r="3.5" fill="#e63946" stroke="#2b3438" stroke-width="1.6"/>
      </svg>`;
    case 'item:fan':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        ${ITEM_PLATE}
        <rect x="29" y="42" width="6" height="12" rx="2.5" fill="#457b9d" stroke="#2b3438" stroke-width="1.8"/>
        <circle cx="32" cy="28" r="15" fill="#a8dadc" stroke="#2b3438" stroke-width="2.4"/>
        <path d="M32 16 A6 6 0 0 1 38 28 M44 28 A6 6 0 0 1 32 34 M20 28 A6 6 0 0 1 32 22" stroke="#2b3438" stroke-width="1.8" fill="none"/>
        <circle cx="32" cy="28" r="4" fill="#ffd166" stroke="#2b3438" stroke-width="1.8"/>
      </svg>`;
    case 'item:soap':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        ${ITEM_PLATE}
        <rect x="15" y="25" width="34" height="21" rx="10" fill="#bde0fe" stroke="#2b3438" stroke-width="2.3"/>
        <ellipse cx="27" cy="31" rx="7" ry="2.5" fill="#ffffff" opacity="0.6"/>
        <circle cx="46" cy="17" r="5" fill="#e0fbfc" stroke="#4ea8de" stroke-width="2"/>
        <circle cx="22" cy="15" r="3.5" fill="#e0fbfc" stroke="#4ea8de" stroke-width="2"/>
      </svg>`;
    case 'clothing:umbrella':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        ${ITEM_PLATE}
        <path d="M12 34 A20 20 0 0 1 52 34 Z" fill="#4ea8de" stroke="#2b3438" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M32 14 Q24 24 23 34 M32 14 Q40 24 41 34" stroke="#ffffff" stroke-width="1.6" fill="none" opacity="0.65"/>
        <path d="M32 34 V49 A4.5 4.5 0 0 1 23 49" fill="none" stroke="#6f4518" stroke-width="3" stroke-linecap="round"/>
      </svg>`;
    case 'clothing:raincoat':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        ${ITEM_PLATE}
        <polygon points="20,15 44,15 53,32 45,36 43,52 21,52 19,36 11,32" fill="#f4c95d" stroke="#2b3438" stroke-width="2.3" stroke-linejoin="round"/>
        <line x1="32" y1="16" x2="32" y2="52" stroke="#2b3438" stroke-width="2"/>
        <circle cx="28" cy="28" r="2" fill="#2b3438"/><circle cx="28" cy="39" r="2" fill="#2b3438"/>
      </svg>`;
    case 'clothing:boots':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        ${ITEM_PLATE}
        <path d="M19 15 H33 V41 H46 V51 H19 Z" fill="#6ab04c" stroke="#2b3438" stroke-width="2.3" stroke-linejoin="round"/>
        <rect x="19" y="47" width="27" height="4.5" fill="#2b3438"/>
        <rect x="19" y="15" width="14" height="5" fill="#ffd166" stroke="#2b3438" stroke-width="1.8"/>
      </svg>`;
    case 'toy:kite':
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        ${ITEM_PLATE}
        <polygon points="32,9 49,26 32,45 15,26" fill="#ff758f" stroke="#2b3438" stroke-width="2.3" stroke-linejoin="round"/>
        <line x1="32" y1="9" x2="32" y2="45" stroke="#fff3b0" stroke-width="2"/>
        <line x1="15" y1="26" x2="49" y2="26" stroke="#fff3b0" stroke-width="2"/>
        <path d="M32 45 Q38 51 30 57" fill="none" stroke="#2b3438" stroke-width="2.2" stroke-linecap="round"/>
      </svg>`;
    default:
      return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
        ${ITEM_PLATE}
        <rect x="17" y="17" width="30" height="30" rx="9" fill="#a8dadc" stroke="#2b3438" stroke-width="2.3"/>
      </svg>`;
  }
}

/** 绘制魔法大锅，随 cauldronEffect 展示泡泡、溢沫水花、烟雾或星光。 */
export function renderCauldronSvg(effect?: string): string {
  const topVisual =
    effect === 'sparkle_success'
      ? '<circle cx="30" cy="19" r="5" fill="#ffd166" stroke="#2b3438" stroke-width="1.5"/><circle cx="52" cy="13" r="6" fill="#ffd166" stroke="#2b3438" stroke-width="1.5"/><circle cx="72" cy="21" r="4.5" fill="#72efdd" stroke="#2b3438" stroke-width="1.5"/>'
      : effect === 'too_many_splash'
        ? '<circle cx="32" cy="26" r="9" fill="#72efdd" stroke="#1e3a3a" stroke-width="2"/><circle cx="48" cy="20" r="11" fill="#38bdf8" stroke="#1e3a3a" stroke-width="2"/><circle cx="65" cy="25" r="9" fill="#72efdd" stroke="#1e3a3a" stroke-width="2"/>'
        : effect === 'wrong_ingredient_poof'
          ? '<circle cx="36" cy="20" r="10" fill="#cbd5e1" stroke="#475569" stroke-width="1.8"/><circle cx="54" cy="16" r="12" fill="#e2e8f0" stroke="#475569" stroke-width="1.8"/><circle cx="68" cy="24" r="8" fill="#cbd5e1" stroke="#475569" stroke-width="1.8"/>'
          : '<circle cx="38" cy="24" r="5" fill="#95d5b2" stroke="#1b4332" stroke-width="1.5"/><circle cx="55" cy="18" r="6" fill="#74c69d" stroke="#1b4332" stroke-width="1.5"/><circle cx="67" cy="26" r="4.2" fill="#95d5b2" stroke="#1b4332" stroke-width="1.5"/>';

  return `<svg viewBox="0 0 100 90" width="96" height="86" aria-hidden="true">
    <ellipse cx="50" cy="80" rx="30" ry="6" fill="#2b3438" opacity="0.18"/>
    ${topVisual}
    <path d="M20 34 C16 68 30 78 50 78 C70 78 84 68 80 34 Z" fill="#353b4c" stroke="#2b3438" stroke-width="2.8"/>
    <ellipse cx="36" cy="52" rx="6" ry="11" transform="rotate(-14 36 52)" fill="#ffffff" opacity="0.14"/>
    <ellipse cx="50" cy="34" rx="30" ry="8" fill="${effect === 'too_many_splash' ? '#38bdf8' : '#52b788'}" stroke="#2b3438" stroke-width="2.5"/>
  </svg>`;
}

/** 绘制神秘盲盒：未揭晓时展示蝴蝶结问号礼盒，通关后揭示神秘生物。 */
export function renderMysteryBoxSvg(revealed?: CreatureProfile): string {
  if (revealed) {
    return renderCreatureSvg(revealed);
  }
  return `<svg viewBox="0 0 90 90" width="88" height="88" aria-hidden="true">
    ${PET_PLATE}
    <rect x="17" y="28" width="56" height="46" rx="10" fill="#9d75cb" stroke="#2b3438" stroke-width="2.6"/>
    <rect x="40" y="28" width="10" height="46" fill="#ffd166" stroke="#2b3438" stroke-width="1.8"/>
    <rect x="13" y="20" width="64" height="13" rx="5.5" fill="#ffd166" stroke="#2b3438" stroke-width="2.4"/>
    <ellipse cx="37" cy="16" rx="8" ry="4.5" transform="rotate(-18 37 16)" fill="#ff758f" stroke="#2b3438" stroke-width="2"/>
    <ellipse cx="53" cy="16" rx="8" ry="4.5" transform="rotate(18 53 16)" fill="#ff758f" stroke="#2b3438" stroke-width="2"/>
    <text x="45" y="61" text-anchor="middle" font-size="28" font-weight="800" fill="#ffffff" stroke="#2b3438" stroke-width="1">?</text>
  </svg>`;
}

/** 话芽小图标。 */
export function renderSproutSvg(): string {
  return `<svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true">
    <path d="M16 28 V14" stroke="#2d6a4f" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="11" cy="12" rx="6.2" ry="4" transform="rotate(-25 11 12)" fill="#95d5b2" stroke="#2b3438" stroke-width="1.6"/>
    <ellipse cx="21" cy="10" rx="6.2" ry="4" transform="rotate(25 21 10)" fill="#52b788" stroke="#2b3438" stroke-width="1.6"/>
  </svg>`;
}
