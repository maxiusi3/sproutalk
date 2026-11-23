// 内容数据的类型：防御塔、僵尸、儿歌和关卡。术语见 GLOSSARY.md。

export interface TowerKind {
  id: string;
  name: string;
  /** 每次攻击扣僵尸多少血。 */
  damage: number;
  /** 两次攻击之间的秒数。 */
  interval: number;
  emoji?: string;
}

export type ZombieAbility =
  | 'sprint'
  | 'heavy'
  | 'phase'
  | 'haste_aura'
  | 'straw_shield'
  | 'wave_surge'
  | 'flutter'
  | 'stone_skin';

export interface ZombieKind {
  id: string;
  name: string;
  hp: number;
  /** 每秒走多少格。 */
  speed: number;
  /** 特殊僵尸：只有这种防御塔能打到它。 */
  weakTo?: string;
  /** 怪物专属能力标识。 */
  ability?: ZombieAbility;
  /** 战场特性短标签（用于向玩家展示能力差异）。 */
  trait?: string;
  emoji?: string;
}

export interface Song {
  id: string;
  title: string;
  /** 唱这首儿歌攒满能量时生成的防御塔。 */
  tower: string;
  lines: readonly string[];
}

export interface Catalog {
  towers: Readonly<Record<string, TowerKind>>;
  zombies: Readonly<Record<string, ZombieKind>>;
  songs: Readonly<Record<string, Song>>;
}

export interface Spawn {
  /** 关卡开始后第几秒出现。 */
  at: number;
  lane: number;
  zombie: string;
}

export interface LevelData {
  id: number;
  title: string;
  theme?: 'xmas';
  /** 按顺序轮流唱的儿歌。 */
  songs: readonly string[];
  lanes: number;
  /** 每条路上放防御塔的格数，从水晶一侧数起。 */
  slots: number;
  /** 路的总长度（格）。僵尸在这个位置出现，走到 0 就碰到水晶。 */
  fieldLength: number;
  lives: number;
  /** 按 at 从小到大排列。 */
  spawns: readonly Spawn[];
}
