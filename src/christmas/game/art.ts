// 图片素材的加载与查询。加载失败不阻塞关卡：调用方退回几何图形。

import Phaser from 'phaser';
import { ART_LIST, artUrl, fitScale } from '../art/manifest';

/** 本次页面内已经加载成功和确认失败的纹理键，供回退判断和诊断使用。 */
export const artState = { loaded: new Set<string>(), failed: new Set<string>() };

export function preloadArt(scene: Phaser.Scene): void {
  const pending = ART_LIST.filter((asset) => !scene.textures.exists(asset.key));
  if (!pending.length) return;
  // 单张超时和重试次数由游戏配置限制；失败只记录，不抛出，也不阻塞关卡。
  const onError = (file: Phaser.Loader.File) => {
    artState.failed.add(file.key);
    artState.loaded.delete(file.key);
  };
  // FILE_COMPLETE 会带出每个文件的键；动态的 filecomplete-<type>-<key> 事件不适合按清单订阅。
  const onComplete = (key: string) => {
    artState.failed.delete(key);
    artState.loaded.add(key);
  };
  const clear = () => {
    scene.load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
    scene.load.off(Phaser.Loader.Events.FILE_COMPLETE, onComplete);
    scene.load.off(Phaser.Loader.Events.COMPLETE, clear);
  };
  scene.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
  scene.load.on(Phaser.Loader.Events.FILE_COMPLETE, onComplete);
  scene.load.once(Phaser.Loader.Events.COMPLETE, clear);
  for (const asset of pending) {
    artState.loaded.delete(asset.key);
    // Phaser 文件默认 timeout: 0 会覆盖全局值，必须逐张显式传递。
    scene.load.image(asset.key, artUrl(asset.key), { responseType: 'blob', timeout: scene.load.xhr.timeout });
  }
}

/** 纹理可用时返回图片对象；素材缺失、损坏或加载失败时返回 undefined。 */
export function artImage(scene: Phaser.Scene, key: string, display: number): Phaser.GameObjects.Image | undefined {
  if (!scene.textures.exists(key)) return undefined;
  const image = scene.add.image(0, 0, key);
  image.setScale(fitScale(image.width, image.height, display));
  return image;
}
