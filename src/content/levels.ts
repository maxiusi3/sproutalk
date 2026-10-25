import type { LevelData, Spawn } from './types';

// 第一版的 5 个关卡（草稿）。难度安排见 docs/product.md「关卡难度」，数值在试玩中调整。

const FIELD = { lanes: 3, slots: 5, fieldLength: 9, lives: 5 } as const;

/** 每行是 [第几秒, 第几条路, 僵尸]。 */
function spawns(...rows: [number, number, string][]): Spawn[] {
  return rows.map(([at, lane, zombie]) => ({ at, lane, zombie }));
}

export const LEVELS: readonly LevelData[] = [
  {
    id: 1,
    title: '一闪一闪',
    songs: ['twinkle'],
    ...FIELD,
    spawns: spawns(
      [10, 1, 'walker'],
      [22, 0, 'walker'],
      [32, 2, 'walker'],
      [42, 1, 'walker'],
      [50, 0, 'walker'],
      [58, 2, 'walker'],
    ),
  },
  {
    id: 2,
    title: '僵尸变多了',
    songs: ['twinkle'],
    ...FIELD,
    spawns: spawns(
      [8, 1, 'walker'],
      [16, 0, 'walker'],
      [24, 2, 'runner'],
      [30, 1, 'walker'],
      [36, 0, 'runner'],
      [42, 2, 'walker'],
      [48, 1, 'runner'],
      [54, 0, 'walker'],
      [60, 2, 'walker'],
      [64, 1, 'runner'],
    ),
  },
  {
    id: 3,
    title: '南瓜来帮忙',
    songs: ['twinkle', 'pumpkins'],
    ...FIELD,
    spawns: spawns(
      [8, 0, 'walker'],
      [16, 2, 'walker'],
      [24, 1, 'big'],
      [32, 0, 'runner'],
      [40, 2, 'walker'],
      [48, 1, 'runner'],
      [56, 0, 'big'],
      [62, 2, 'walker'],
      [68, 1, 'walker'],
      [74, 0, 'runner'],
    ),
  },
  {
    id: 4,
    title: '幽灵和女巫',
    songs: ['twinkle', 'pumpkins'],
    ...FIELD,
    spawns: spawns(
      [8, 1, 'walker'],
      [16, 0, 'walker'],
      [26, 2, 'ghost'],
      [34, 1, 'runner'],
      [42, 0, 'witch'],
      [50, 2, 'walker'],
      [58, 1, 'big'],
      [66, 0, 'ghost'],
      [74, 2, 'witch'],
      [80, 1, 'walker'],
    ),
  },
  {
    id: 5,
    title: '万圣夜大游行',
    songs: ['twinkle', 'pumpkins', 'farm'],
    ...FIELD,
    spawns: spawns(
      [8, 0, 'walker'],
      [14, 2, 'runner'],
      [22, 1, 'ghost'],
      [30, 0, 'witch'],
      [38, 2, 'scarecrow'],
      [46, 1, 'big'],
      [54, 0, 'runner'],
      [60, 2, 'ghost'],
      [68, 1, 'scarecrow'],
      [76, 0, 'witch'],
      [82, 2, 'big'],
      [88, 1, 'walker'],
    ),
  },
];
