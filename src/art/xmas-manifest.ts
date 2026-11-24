import { fitScale, type ArtAsset } from './manifest.ts';

const asset = (key: string, file: string, usage: string, display: number): ArtAsset => ({
  key,
  file,
  usage,
  display,
});

/** 圣诞节点独立绘本风运行时美术清单（不触碰万圣节 ART_LIST）。 */
export const XMAS_ART: Readonly<Record<string, ArtAsset>> = {
  'xmas-bg-town': asset('xmas-bg-town', 'art/xmas/bg-town.webp', '圣诞小镇全景与结算背景', 1024),
  'xmas-bg-tree': asset('xmas-bg-tree', 'art/xmas/bg-tree.webp', '101 关点亮圣诞树广场', 1024),
  'xmas-bg-defense': asset('xmas-bg-defense', 'art/xmas/bg-defense-path.webp', '103 关圣诞曲径音乐塔防战场', 1024),
  'xmas-bg-cottage': asset('xmas-bg-cottage', 'art/xmas/bg-cottage.webp', '104 关暖窗木屋庭院', 1024),
  'xmas-companion': asset('xmas-companion', 'art/xmas/companion.png', '圣诞跟读区伙伴', 90),
  'xmas-sleigh': asset('xmas-sleigh', 'art/xmas/sleigh.png', '圣诞老人与驯鹿雪橇', 155),
  'xmas-boss': asset('xmas-boss', 'art/xmas/boss.png', '雪怪王 Boss', 195),
  'xmas-boss-happy': asset('xmas-boss-happy', 'art/xmas/boss-happy.png', '击败后开心雪人', 180),
  'xmas-kid': asset('xmas-kid', 'art/xmas/kid.png', '104 关窗边小朋友', 112),
  'xmas-tower-bell': asset('xmas-tower-bell', 'art/xmas/tower-bell.png', '铃铛塔', 68),
  'xmas-tower-gift': asset('xmas-tower-gift', 'art/xmas/tower-gift.png', '礼物炮', 68),
  'xmas-zombie-snowimp': asset('xmas-zombie-snowimp', 'art/xmas/snowimp.png', '小雪怪', 68),
  'xmas-zombie-icecube': asset('xmas-zombie-icecube', 'art/xmas/icecube.png', '冰块快跑', 68),
  'xmas-zombie-badsnowman': asset('xmas-zombie-badsnowman', 'art/xmas/badsnowman.png', '坏雪人', 82),
  'xmas-zombie-frost': asset('xmas-zombie-frost', 'art/xmas/frost.png', '寒风精灵', 68),
};

export const XMAS_ART_LIST: readonly ArtAsset[] = Object.values(XMAS_ART);

export function xmasArtUrl(key: string): string {
  const entry = XMAS_ART[key];
  if (!entry) throw new Error(`没有登记的圣诞素材：${key}`);
  return `./${entry.file}`;
}

export function xmasArtKeyForTower(id: string): string | undefined {
  return XMAS_ART[`xmas-tower-${id}`] ? `xmas-tower-${id}` : undefined;
}

export function xmasArtKeyForZombie(id: string): string | undefined {
  return XMAS_ART[`xmas-zombie-${id}`] ? `xmas-zombie-${id}` : undefined;
}

export { fitScale };
