import { describe, expect, it } from 'vitest';
import { XMAS_CATALOG } from '../xmas/content';
import { XMAS_ART_LIST, xmasArtKeyForTower, xmasArtKeyForZombie, xmasArtUrl } from './xmas-manifest';

const xmasFiles = Object.keys(import.meta.glob('../../public/art/xmas/*', { query: '?url', import: 'default' }));

describe('圣诞运行时美术清单', () => {
  it('全部圣诞塔防单位均有登记素材，且键与路径唯一', () => {
    for (const id of Object.keys(XMAS_CATALOG.towers)) {
      expect(xmasArtKeyForTower(id), `防御塔 ${id}`).toBeTruthy();
    }
    for (const id of Object.keys(XMAS_CATALOG.zombies)) {
      expect(xmasArtKeyForZombie(id), `雪怪 ${id}`).toBeTruthy();
    }
    expect(new Set(XMAS_ART_LIST.map((a) => a.key)).size).toBe(XMAS_ART_LIST.length);
    expect(new Set(XMAS_ART_LIST.map((a) => a.file)).size).toBe(XMAS_ART_LIST.length);
  });

  it('清单中每个文件均存在于 public/art/xmas 下', () => {
    for (const asset of XMAS_ART_LIST) {
      expect(xmasFiles, asset.file).toContain(`../../public/${asset.file}`);
      expect(xmasArtUrl(asset.key)).toBe(`./${asset.file}`);
    }
  });
});
