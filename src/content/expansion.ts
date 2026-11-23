import type { Catalog, LevelData, Spawn } from './types';
import { SONG_SLOTS, validateSongPack, type ManualSongPack } from './manual-song-pack.ts';

export interface ContentSet { catalog: Catalog; levels: readonly LevelData[] }
export interface ContentExpansion extends ContentSet { songPack: ManualSongPack }

function spawns(...rows: [number, number, string][]): Spawn[] {
  return rows.map(([at, lane, zombie]) => ({ at, lane, zombie }));
}

/** 返回待接入的完整内容，不注册到游戏，也不修改现有目录或关卡。 */
export function buildContentExpansion(base: ContentSet, input: unknown): ContentExpansion {
  const checked = validateSongPack(input);
  if (!checked.ok) throw new Error(checked.errors.join('\n'));
  if (base.levels.length !== 5 || base.levels.some((level, index) => level.id !== index + 1)) {
    throw new Error('content expansion requires levels 1 through 5');
  }
  const towers = {
    ...Object.fromEntries(Object.entries(base.catalog.towers).map(([id, kind]) => [id, { ...kind }])),
    boat: { id: 'boat', name: '小船防御塔', damage: 1, interval: 1.2 },
    lamb: { id: 'lamb', name: '绵羊防御塔', damage: 1, interval: 0.9 },
    bridge: { id: 'bridge', name: '石桥防御塔', damage: 2, interval: 2 },
  };
  const zombies = {
    ...Object.fromEntries(Object.entries(base.catalog.zombies).map(([id, kind]) => [id, { ...kind }])),
    sailor: { id: 'sailor', name: '水手僵尸', hp: 4, speed: 0.3, weakTo: 'boat', ability: 'wave_surge' as const, trait: '乘浪突进' },
    moth: { id: 'moth', name: '飞蛾僵尸', hp: 6, speed: 0.25, weakTo: 'lamb', ability: 'flutter' as const, trait: '振翅闪避' },
    gargoyle: { id: 'gargoyle', name: '石像僵尸', hp: 6, speed: 0.25, weakTo: 'bridge', ability: 'stone_skin' as const, trait: '石化坚甲' },
  };
  const songs = Object.fromEntries(SONG_SLOTS.map((slot) => {
    const text = checked.pack.songs.find((song) => song.id === slot.id)!;
    return [slot.id, { id: slot.id, title: text.title, tower: slot.tower, lines: [...text.lines] }];
  }));
  const levels = base.levels.map((level): LevelData => {
    if (level.id === 4) return {
      ...level, title: '农场与小船', songs: ['farm', 'boat'],
      spawns: spawns(
        [8, 1, 'walker'], [16, 0, 'walker'], [26, 2, 'scarecrow'], [34, 1, 'runner'],
        [42, 0, 'sailor'], [50, 2, 'walker'], [58, 1, 'big'], [66, 2, 'scarecrow'],
        [74, 0, 'sailor'], [80, 1, 'walker'],
      ),
    };
    if (level.id === 5) return {
      ...level, songs: ['lamb', 'bridge', 'twinkle', 'pumpkins'],
      spawns: spawns(
        [8, 0, 'walker'], [14, 2, 'runner'], [22, 1, 'moth'], [30, 0, 'gargoyle'],
        [38, 2, 'ghost'], [46, 1, 'witch'], [54, 0, 'big'], [62, 2, 'runner'],
        [70, 1, 'moth'], [78, 0, 'gargoyle'], [86, 2, 'ghost'], [94, 1, 'witch'],
      ),
    };
    return { ...level, songs: [...level.songs], spawns: level.spawns.map((spawn) => ({ ...spawn })) };
  });
  return { catalog: { towers, zombies, songs }, levels, songPack: checked.pack };
}
