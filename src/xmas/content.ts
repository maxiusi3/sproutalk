import type { Catalog, LevelData, Spawn } from '../content/types';
import type { PromptItem, PromptKind, PromptLevel } from './prompt-sim';

const FIELD = { lanes: 3, slots: 5, fieldLength: 9, lives: 5 } as const;

function spawns(...rows: [number, number, string][]): Spawn[] {
  return rows.map(([at, lane, zombie]) => ({ at, lane, zombie }));
}

const SLEIGH_OBSTACLES: Record<'up' | 'down' | 'house', PromptItem> = {
  up: { target: 'Fly up!', emoji: '🌲', label: '高松树！往上飞', demo: 'first', obstacle: 'high' },
  down: { target: 'Go down!', emoji: '⛈️', label: '雷雨云！往下躲', demo: 'first', obstacle: 'low' },
  house: { target: 'Merry Christmas!', emoji: '🏠', label: '经过小屋！送礼物', demo: 'first', obstacle: 'house' },
};

const SLEIGH_SEQUENCE: readonly ('up' | 'down' | 'house')[] = [
  'up', 'house', 'down', 'up', 'house', 'down', 'house', 'up', 'down', 'house',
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
    ],
  },
  {
    id: 102,
    kind: 'sleigh',
    title: '雪橇送礼',
    lives: 5,
    missCostsLife: true,
    missAdvances: true,
    prompts: SLEIGH_SEQUENCE.map((key) => ({ ...SLEIGH_OBSTACLES[key] })),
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
      { stage: 2, target: 'Jingle bells, jingle bells', emoji: '🔔', label: '第 2 段 · 唱圣诞歌充能', demo: 'always', sung: true },
      { stage: 2, target: 'Jingle all the way', emoji: '🔔', label: '第 2 段 · 唱圣诞歌充能', demo: 'always', sung: true },
      { stage: 3, cue: { text: '红色彩球', lang: 'zh-CN' }, target: 'red ball', emoji: '🔴', label: '第 3 段 · 说出英文：红色彩球', demo: 'never' },
      { stage: 3, cue: { text: '大星星', lang: 'zh-CN' }, target: 'big star', emoji: '⭐', label: '第 3 段 · 说出英文：大星星', demo: 'never' },
      { stage: 3, cue: { text: '泰迪熊', lang: 'zh-CN' }, target: 'teddy bear', emoji: '🧸', label: '第 3 段 · 说出英文：泰迪熊', demo: 'never' },
      { stage: 3, cue: { text: '圣诞快乐', lang: 'zh-CN' }, target: 'Merry Christmas', emoji: '🎄', label: '第 3 段 · 说出英文：圣诞快乐', demo: 'never' },
    ],
  },
];

export const XMAS_CATALOG: Catalog = {
  towers: {
    bell: { id: 'bell', name: '铃铛塔', damage: 1, interval: 1.0, emoji: '🔔' },
    gift: { id: 'gift', name: '礼物炮', damage: 2, interval: 2, emoji: '🎁' },
  },
  zombies: {
    snowimp: { id: 'snowimp', name: '小雪怪', hp: 4, speed: 0.3, trait: '普通慢行', emoji: '🥶' },
    icecube: { id: 'icecube', name: '冰块快跑', hp: 3, speed: 0.45, ability: 'sprint', trait: '疾跑冲刺', emoji: '🧊' },
    badsnowman: { id: 'badsnowman', name: '坏雪人', hp: 10, speed: 0.2, ability: 'heavy', trait: '重甲减伤', emoji: '⛄' },
    frost: { id: 'frost', name: '寒风精灵', hp: 4, speed: 0.3, weakTo: 'bell', ability: 'phase', trait: '寒风闪烁', emoji: '🌬️' },
  },
  songs: {
    jingle: {
      id: 'jingle',
      title: 'Jingle Bells',
      tower: 'bell',
      lines: [
        'Jingle bells, jingle bells',
        'Jingle all the way',
        'Oh what fun it is to ride',
        'In a one horse open sleigh',
      ],
    },
    wish: {
      id: 'wish',
      title: 'We Wish You a Merry Christmas',
      tower: 'gift',
      lines: [
        'We wish you a Merry Christmas',
        'We wish you a Merry Christmas',
        'We wish you a Merry Christmas',
        'And a Happy New Year',
      ],
    },
  },
};

export const XMAS_TD_LEVELS: readonly LevelData[] = [
  {
    id: 103,
    theme: 'xmas',
    title: '唱圣诞歌守护礼物',
    songs: ['jingle', 'wish'],
    ...FIELD,
    spawns: spawns(
      [8, 0, 'snowimp'],
      [16, 2, 'snowimp'],
      [24, 1, 'frost'],
      [32, 0, 'icecube'],
      [40, 2, 'badsnowman'],
      [48, 1, 'icecube'],
      [56, 0, 'frost'],
      [62, 2, 'snowimp'],
      [68, 1, 'badsnowman'],
      [74, 0, 'snowimp'],
    ),
  },
];

export const XMAS_LEVEL_ORDER: readonly number[] = [101, 102, 103, 104, 105];

export interface XmasNodeInfo {
  id: number;
  title: string;
  emoji: string;
  modeLabel: string;
}

export const XMAS_NODES: readonly XmasNodeInfo[] = [
  { id: 101, title: '点亮圣诞树', emoji: '🎄', modeLabel: '寻宝' },
  { id: 102, title: '雪橇送礼', emoji: '🛷', modeLabel: '跑酷' },
  { id: 103, title: '唱圣诞歌守护礼物', emoji: '🔔', modeLabel: '唱儿歌守护' },
  { id: 104, title: '送礼物给小朋友', emoji: '🎁', modeLabel: '解谜' },
  { id: 105, title: '雪怪王', emoji: '⛄👑', modeLabel: 'Boss 战' },
];

export function xmasKind(id: number): PromptKind | 'td' | undefined {
  if (id === 103) return 'td';
  return XMAS_PROMPT_LEVELS.find((l) => l.id === id)?.kind;
}

export function findPromptLevel(id: number): PromptLevel | undefined {
  return XMAS_PROMPT_LEVELS.find((l) => l.id === id);
}
