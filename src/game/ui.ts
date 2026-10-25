// 画面通用的尺寸、文字和按钮。

import Phaser from 'phaser';

/** 设计分辨率：iPad 横屏 4:3，实际显示时等比缩放。 */
export const W = 1024;
export const H = 768;
export const FONT = 'system-ui, -apple-system, "PingFang SC", "Helvetica Neue", sans-serif';

export function label(
  scene: Phaser.Scene,
  x: number,
  y: number,
  content: string,
  size = 28,
  color = '#ffffff',
  bold = false,
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, content, {
    fontFamily: FONT,
    fontSize: `${size}px`,
    color,
    fontStyle: bold ? 'bold' : 'normal',
  });
}

export interface ButtonOptions {
  width?: number;
  height?: number;
  color?: number;
  size?: number;
  enabled?: boolean;
}

export function button(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  onClick: () => void,
  options: ButtonOptions = {},
): Phaser.GameObjects.Container {
  const { width = 280, height = 76, color = 0x5b3fd1, size = 30, enabled = true } = options;
  const bg = scene.add.rectangle(0, 0, width, height, enabled ? color : 0x4a4458).setStrokeStyle(3, 0xffffff, 0.3);
  const caption = label(scene, 0, 0, text, size, enabled ? '#ffffff' : '#9a93a8', true).setOrigin(0.5).setAlign('center');
  const view = scene.add.container(x, y, [bg, caption]);
  if (enabled) {
    bg.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
      scene.tweens.add({ targets: view, scale: 0.95, duration: 70, yoyo: true });
      onClick();
    });
  }
  return view;
}

export function starString(stars: number): string {
  return '★'.repeat(stars) + '☆'.repeat(Math.max(0, 3 - stars));
}
