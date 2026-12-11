import Phaser from 'phaser';
import { fitScale, XMAS_ART, XMAS_ART_LIST, xmasArtUrl } from '../art/xmas-manifest';

/** 预加载圣诞主题美术资产；单张失败时退回几何/emoji，不阻塞游戏。 */
export function preloadXmasArt(scene: Phaser.Scene): void {
  const pending = XMAS_ART_LIST.filter((asset) => !scene.textures.exists(asset.key));
  for (const asset of pending) {
    scene.load.image(asset.key, xmasArtUrl(asset.key), {
      responseType: 'blob',
      timeout: scene.load.xhr.timeout,
    });
  }
}

export function xmasArtImage(
  scene: Phaser.Scene,
  key: string,
  display?: number,
): Phaser.GameObjects.Image | undefined {
  if (!scene.textures.exists(key)) return undefined;
  const image = scene.add.image(0, 0, key);
  const target = display ?? XMAS_ART[key]?.display;
  if (target) image.setScale(fitScale(image.width, image.height, target));
  return image;
}
