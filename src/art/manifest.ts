// 运行时美术清单：键、文件、用途和显示尺度。规则与画面解耦，本文件不依赖 Phaser。

export interface ArtAsset {
  /** Phaser 纹理键，也是清单内唯一标识。 */
  key: string;
  /** 相对 public 的文件路径。 */
  file: string;
  /** 使用位置，同时作为素材记录。 */
  usage: string;
  /** 目标显示尺度（最长边，设计分辨率像素）。 */
  display: number;
}

const asset = (key: string, file: string, usage: string, display: number): ArtAsset => ({ key, file, usage, display });

export const ART: Readonly<Record<string, ArtAsset>> = {
  companion: asset('companion', 'art/runtime/companion.png', '跟读区伙伴头像', 88),
  crystal: asset('crystal', 'art/runtime/crystal.png', '关卡左侧水晶', 140),
  battlefield: asset('battlefield', 'art/runtime/battlefield-field.webp', '三路战场背景', 880),
  'tower-star': asset('tower-star', 'art/runtime/tower-star.png', '星星塔', 66),
  'tower-pumpkin': asset('tower-pumpkin', 'art/runtime/tower-pumpkin.png', '南瓜炮', 66),
  'tower-animal': asset('tower-animal', 'art/runtime/tower-animal.png', '动物助手', 66),
  'tower-boat': asset('tower-boat', 'art/runtime/tower-boat.png', '小船塔', 66),
  'tower-lamb': asset('tower-lamb', 'art/runtime/tower-lamb.png', '小羊塔', 66),
  'tower-bridge': asset('tower-bridge', 'art/runtime/tower-bridge.png', '石桥塔', 66),
  'zombie-walker': asset('zombie-walker', 'art/runtime/zombie-walker.png', '小僵尸', 66),
  'zombie-runner': asset('zombie-runner', 'art/runtime/zombie-runner.png', '快跑僵尸', 66),
  'zombie-big': asset('zombie-big', 'art/runtime/zombie-big.png', '大块头僵尸', 80),
  'zombie-ghost': asset('zombie-ghost', 'art/runtime/zombie-ghost.png', '小幽灵', 66),
  'zombie-witch': asset('zombie-witch', 'art/runtime/zombie-witch.png', '小女巫', 66),
  'zombie-scarecrow': asset('zombie-scarecrow', 'art/runtime/zombie-scarecrow.png', '稻草人', 66),
  'zombie-sailor': asset('zombie-sailor', 'art/runtime/zombie-sailor.png', '水手僵尸', 66),
  'zombie-moth': asset('zombie-moth', 'art/runtime/zombie-moth.png', '飞蛾僵尸', 66),
  'zombie-gargoyle': asset('zombie-gargoyle', 'art/runtime/zombie-gargoyle.png', '石像鬼僵尸', 66),
};

export const ART_LIST: readonly ArtAsset[] = Object.values(ART);

/** 纹理键到打包地址。Vite 基于相对路径打包，所以从 `./art/runtime/` 取。 */
export function artUrl(key: string): string {
  const entry = ART[key];
  if (!entry) throw new Error(`没有登记的素材：${key}`);
  return `./art/runtime/${entry.file.split('/').pop()}`;
}

export function artKeyForZombie(id: string): string | undefined {
  return ART[`zombie-${id}`] ? `zombie-${id}` : undefined;
}

export function artKeyForTower(id: string): string | undefined {
  return ART[`tower-${id}`] ? `tower-${id}` : undefined;
}

/** 返回清单里缺失的键，用于加载失败提示与测试。 */
export function missingArtKeys(available: Iterable<string>): string[] {
  const present = new Set(available);
  return ART_LIST.filter((entry) => !present.has(entry.key)).map((entry) => entry.key);
}

/** 把素材等比缩放到目标最长边；尺寸非法时返回 1，调用方不缩放。 */
export function fitScale(width: number, height: number, display: number): number {
  const longest = Math.max(width, height);
  if (!Number.isFinite(longest) || longest <= 0) return 1;
  return display / longest;
}
