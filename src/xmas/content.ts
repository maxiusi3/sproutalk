import { DEFENSE_ENEMIES, DEFENSE_SONG_PLAYLIST, DEFENSE_TOWERS } from './defense-sim';
import type { PromptItem, PromptKind, PromptLevel } from './prompt-sim';

const SLEIGH_OBSTACLES: Record<'up' | 'down' | 'house', PromptItem> = {
  up: { target: 'Fly up!', emoji: '🌲', label: '高松树！往上飞', demo: 'first', obstacle: 'high' },
  down: { target: 'Go down!', emoji: '⛈️', label: '雷雨云！往下躲', demo: 'first', obstacle: 'low' },
  house: { target: 'Merry Christmas!', emoji: '🏠', label: '经过小屋！送礼物', demo: 'first', obstacle: 'house' },
};

const SLEIGH_SEQUENCE: readonly ('up' | 'down' | 'house')[] = [
  'up', 'house', 'down', 'up', 'house', 'down', 'house', 'up', 'down', 'house',
];

const JINGLE_CHORUS_FINALE: readonly PromptItem[] = [
  { target: 'Jingle bells, jingle bells', emoji: '🔔', label: '合唱终章 · 唱响圣诞铃儿响叮当', demo: 'always', sung: true, trackKey: 'jingle:4' },
  { target: 'Jingle all the way', emoji: '🎶', label: '合唱终章 · 唱响圣诞铃儿响叮当', demo: 'always', sung: true, trackKey: 'jingle:5' },
  { target: 'Oh what fun it is to ride', emoji: '🛷', label: '合唱终章 · 唱响圣诞铃儿响叮当', demo: 'always', sung: true, trackKey: 'jingle:6' },
  { target: 'In a one horse open sleigh', emoji: '✨', label: '合唱终章 · 唱响圣诞铃儿响叮当', demo: 'always', sung: true, trackKey: 'jingle:7' },
];

const WISH_CHORUS_FINALE: readonly PromptItem[] = [
  { target: 'We wish you a Merry Christmas', emoji: '🎄', label: '圣诞大合唱 · 齐唱圣诞祝福歌', demo: 'always', sung: true, trackKey: 'wish:0' },
  { target: 'We wish you a Merry Christmas', emoji: '🎶', label: '圣诞大合唱 · 齐唱圣诞祝福歌', demo: 'always', sung: true, trackKey: 'wish:1' },
  { target: 'We wish you a Merry Christmas', emoji: '🔔', label: '圣诞大合唱 · 齐唱圣诞祝福歌', demo: 'always', sung: true, trackKey: 'wish:2' },
  { target: 'And a Happy New Year', emoji: '🎆', label: '圣诞大合唱 · 齐唱圣诞祝福歌', demo: 'always', sung: true, trackKey: 'wish:3' },
];

export const XMAS_PROMPT_LEVELS: readonly PromptLevel[] = [
  {
    id: 101,
    kind: 'decorate',
    title: '点亮圣诞树',
    lives: 5,
    missCostsLife: false,
    missAdvances: false,
    prompts: [
      { target: 'red ball', emoji: '🔴', label: '红色彩球', demo: 'first' },
      { target: 'gold bell', emoji: '🔔', label: '金铃铛', demo: 'first' },
      { target: 'candy', emoji: '🍭', label: '糖果', demo: 'first' },
      { target: 'red bow', emoji: '🎀', label: '红蝴蝶结', demo: 'first' },
      { target: 'snowflake', emoji: '❄️', label: '雪花', demo: 'first' },
      { target: 'candle', emoji: '🕯️', label: '蜡烛', demo: 'first' },
      { target: 'big star', emoji: '⭐', label: '大星星', demo: 'first' },
      ...WISH_CHORUS_FINALE,
    ],
  },
  {
    id: 102,
    kind: 'sleigh',
    title: '雪橇送礼',
    lives: 5,
    missCostsLife: true,
    missAdvances: true,
    prompts: [
      ...SLEIGH_SEQUENCE.map((key) => ({ ...SLEIGH_OBSTACLES[key] })),
      ...JINGLE_CHORUS_FINALE,
    ],
  },
  {
    id: 104,
    kind: 'gifts',
    title: '送礼物给小朋友',
    lives: 5,
    missCostsLife: true,
    missAdvances: false,
    prompts: [
      {
        cue: { text: 'I want a teddy bear!' },
        target: 'teddy bear',
        emoji: '🧸',
        label: '泰迪熊',
        demo: 'never',
        options: [
          { target: 'teddy bear', emoji: '🧸' },
          { target: 'toy car', emoji: '🚗' },
          { target: 'kite', emoji: '🪁' },
        ],
      },
      {
        cue: { text: 'I want a toy car!' },
        target: 'toy car',
        emoji: '🚗',
        label: '玩具小车',
        demo: 'never',
        options: [
          { target: 'toy car', emoji: '🚗' },
          { target: 'drum', emoji: '🥁' },
          { target: 'robot', emoji: '🤖' },
        ],
      },
      {
        cue: { text: 'I want a kite!' },
        target: 'kite',
        emoji: '🪁',
        label: '风筝',
        demo: 'never',
        options: [
          { target: 'kite', emoji: '🪁' },
          { target: 'teddy bear', emoji: '🧸' },
          { target: 'balloon', emoji: '🎈' },
        ],
      },
      {
        cue: { text: 'I want a robot!' },
        target: 'robot',
        emoji: '🤖',
        label: '机器人',
        demo: 'never',
        options: [
          { target: 'robot', emoji: '🤖' },
          { target: 'toy car', emoji: '🚗' },
          { target: 'drum', emoji: '🥁' },
        ],
      },
      {
        cue: { text: 'I want a drum!' },
        target: 'drum',
        emoji: '🥁',
        label: '小鼓',
        demo: 'never',
        options: [
          { target: 'drum', emoji: '🥁' },
          { target: 'kite', emoji: '🪁' },
          { target: 'teddy bear', emoji: '🧸' },
        ],
      },
      {
        cue: { text: 'I want a balloon!' },
        target: 'balloon',
        emoji: '🎈',
        label: '气球',
        demo: 'never',
        options: [
          { target: 'balloon', emoji: '🎈' },
          { target: 'robot', emoji: '🤖' },
          { target: 'toy car', emoji: '🚗' },
        ],
      },
      {
        cue: { text: 'I want a toy train!' },
        target: 'toy train',
        emoji: '🚂',
        label: '小火车',
        demo: 'never',
        options: [
          { target: 'toy train', emoji: '🚂' },
          { target: 'puppy', emoji: '🐶' },
          { target: 'kite', emoji: '🪁' },
        ],
      },
      {
        cue: { text: 'I want a puppy!' },
        target: 'puppy',
        emoji: '🐶',
        label: '小狗布偶',
        demo: 'never',
        options: [
          { target: 'puppy', emoji: '🐶' },
          { target: 'teddy bear', emoji: '🧸' },
          { target: 'toy train', emoji: '🚂' },
        ],
      },
      ...WISH_CHORUS_FINALE,
    ],
  },
  {
    id: 105,
    kind: 'boss',
    title: '雪怪王',
    lives: 5,
    missCostsLife: true,
    missAdvances: false,
    prompts: [
      { stage: 1, target: 'Go down!', emoji: '❄️', label: '第 1 段 · 躲雪球', demo: 'first', obstacle: 'low' },
      { stage: 1, target: 'Fly up!', emoji: '❄️', label: '第 1 段 · 躲雪球', demo: 'first', obstacle: 'high' },
      { stage: 1, target: 'Go down!', emoji: '❄️', label: '第 1 段 · 躲雪球', demo: 'first', obstacle: 'low' },
      { stage: 1, target: 'Fly up!', emoji: '❄️', label: '第 1 段 · 躲雪球', demo: 'first', obstacle: 'high' },
      { stage: 2, target: 'Jingle bells, jingle bells', emoji: '🔔', label: '第 2 段 · 唱响 Jingle Bells', demo: 'always', sung: true, trackKey: 'jingle:4' },
      { stage: 2, target: 'Jingle all the way', emoji: '🎶', label: '第 2 段 · 唱响 Jingle Bells', demo: 'always', sung: true, trackKey: 'jingle:5' },
      { stage: 2, target: 'Oh what fun it is to ride', emoji: '🛷', label: '第 2 段 · 唱响 Jingle Bells', demo: 'always', sung: true, trackKey: 'jingle:6' },
      { stage: 2, target: 'In a one horse open sleigh', emoji: '✨', label: '第 2 段 · 唱响 Jingle Bells', demo: 'always', sung: true, trackKey: 'jingle:7' },
      { stage: 3, cue: { text: '红色彩球', lang: 'zh-CN' }, target: 'red ball', emoji: '🔴', label: '第 3 段 · 说出英文：红色彩球', demo: 'never' },
      { stage: 3, cue: { text: '金铃铛', lang: 'zh-CN' }, target: 'gold bell', emoji: '🔔', label: '第 3 段 · 说出英文：金铃铛', demo: 'never' },
      { stage: 3, cue: { text: '大星星', lang: 'zh-CN' }, target: 'big star', emoji: '⭐', label: '第 3 段 · 说出英文：大星星', demo: 'never' },
      { stage: 3, cue: { text: '泰迪熊', lang: 'zh-CN' }, target: 'teddy bear', emoji: '🧸', label: '第 3 段 · 说出英文：泰迪熊', demo: 'never' },
      { stage: 3, cue: { text: '圣诞快乐', lang: 'zh-CN' }, target: 'Merry Christmas', emoji: '🎄', label: '第 3 段 · 说出英文：圣诞快乐', demo: 'never' },
    ],
  },
];

export const XMAS_SONGS = {
  jingle: {
    id: 'jingle',
    title: 'Jingle Bells',
    tower: 'bell',
    lines: DEFENSE_SONG_PLAYLIST.filter((l) => l.songId === 'jingle').map((l) => l.text),
  },
  wish: {
    id: 'wish',
    title: 'We Wish You a Merry Christmas',
    tower: 'gift',
    lines: DEFENSE_SONG_PLAYLIST.filter((l) => l.songId === 'wish').map((l) => l.text),
  },
} as const;

export const XMAS_DEFENSE_UNITS = {
  towers: DEFENSE_TOWERS,
  enemies: DEFENSE_ENEMIES,
} as const;

export const XMAS_LEVEL_ORDER: readonly number[] = [101, 102, 103, 104, 105];

export interface XmasNodeInfo {
  id: number;
  title: string;
  emoji: string;
  modeLabel: string;
}

export const XMAS_NODES: readonly XmasNodeInfo[] = [
  { id: 101, title: '点亮圣诞树', emoji: '🎄', modeLabel: '寻宝 + 欢唱' },
  { id: 102, title: '雪橇送礼', emoji: '🛷', modeLabel: '跑酷 + 欢唱' },
  { id: 103, title: '唱圣诞歌守护礼物', emoji: '🔔', modeLabel: '曲径音防' },
  { id: 104, title: '送礼物给小朋友', emoji: '🎁', modeLabel: '解谜 + 欢唱' },
  { id: 105, title: '雪怪王', emoji: '⛄👑', modeLabel: 'Boss 战' },
];

export function xmasKind(id: number): PromptKind | 'defense' | undefined {
  if (id === 103) return 'defense';
  return XMAS_PROMPT_LEVELS.find((l) => l.id === id)?.kind;
}

export function findPromptLevel(id: number): PromptLevel | undefined {
  return XMAS_PROMPT_LEVELS.find((l) => l.id === id);
}
