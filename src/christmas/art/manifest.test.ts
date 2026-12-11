import { describe, expect, it } from 'vitest';
import { CATALOG } from '../content/catalog';
import { ART_LIST, artKeyForTower, artKeyForZombie, artUrl, fitScale, missingArtKeys } from './manifest';

// 打包器和测试都会解析这些地址；文件被改名或删除时这里会先失败。
const runtimeFiles = Object.keys(import.meta.glob('../../../public/art/runtime/*', { query: '?url', import: 'default' }));

function globPathFor(file: string): string {
  return `../../../public/${file}`;
}

describe('运行时美术清单', () => {
  it('所有目录单位均有正式美术素材，且键与路径唯一', () => {
    for (const id of Object.keys(CATALOG.towers)) {
      expect(artKeyForTower(id), `防御塔 ${id}`).toBeTruthy();
    }
    for (const id of Object.keys(CATALOG.zombies)) {
      expect(artKeyForZombie(id), `僵尸 ${id}`).toBeTruthy();
    }
    expect(new Set(ART_LIST.map((asset) => asset.key)).size).toBe(ART_LIST.length);
    expect(new Set(ART_LIST.map((asset) => asset.file)).size).toBe(ART_LIST.length);
  });

  it('清单里的每个文件在 public/art/runtime 下都存在', () => {
    for (const asset of ART_LIST) {
      expect(runtimeFiles, `${asset.file} 应该存在`).toContain(globPathFor(asset.file));
    }
  });

  it('素材地址相对打包根目录，显示尺度不超过所在区域', () => {
    for (const asset of ART_LIST) {
      expect(artUrl(asset.key)).toBe(`./art/runtime/${asset.file.split('/').pop()}`);
      expect(asset.display, asset.key).toBeGreaterThanOrEqual(48);
      expect(asset.display, asset.key).toBeLessThanOrEqual(880);
    }
  });

  it('资源缺失时能报告缺少的键', () => {
    const ready = ART_LIST.filter((asset) => asset.key !== 'zombie-big').map((asset) => asset.key);
    expect(missingArtKeys(ready)).toEqual(['zombie-big']);
    expect(missingArtKeys(ART_LIST.map((asset) => asset.key))).toEqual([]);
  });

  it('未知内容标识返回空键，交给几何图形回退', () => {
    expect(artKeyForZombie('not-a-zombie')).toBeUndefined();
    expect(artKeyForTower('not-a-tower')).toBeUndefined();
    expect(artKeyForZombie('ghost')).toBe('zombie-ghost');
    expect(artKeyForTower('star')).toBe('tower-star');
  });

  it('素材按最长边等比缩放，尺寸缺失时不缩放', () => {
    expect(fitScale(360, 180, 90)).toBeCloseTo(0.25);
    expect(fitScale(180, 360, 90)).toBeCloseTo(0.25);
    expect(fitScale(0, 0, 90)).toBe(1);
    expect(fitScale(Number.NaN, 10, 90)).toBe(1);
    // 清单登记的目标尺度不能让素材超过所在区域，也不能放大到失真。
    for (const asset of ART_LIST) expect(fitScale(asset.display, asset.display, asset.display)).toBeCloseTo(1);
  });
});
