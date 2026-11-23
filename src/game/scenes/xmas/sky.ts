import Phaser from 'phaser';
import { H, W } from '../../ui';

interface Snowflake {
  dot: Phaser.GameObjects.Arc;
  speedY: number;
  driftX: number;
}

/** 圣诞深蓝夜空渐变背景与持续循环的飘雪效果。 */
export function addXmasSky(scene: Phaser.Scene, options: { moon?: boolean } = {}): void {
  const { moon = true } = options;
  const bands: readonly [number, number][] = [
    [0x091633, 0.28],
    [0x0e214a, 0.28],
    [0x152f66, 0.24],
    [0x1d3f7d, 0.20],
  ];
  let top = 0;
  for (const [color, share] of bands) {
    const height = H * share;
    scene.add.rectangle(W / 2, top + height / 2, W, height + 2, color).setDepth(-30);
    top += height;
  }

  // 点缀几颗柔和闪烁的星辰
  const starPositions: readonly [number, number, number][] = [
    [90, 92, 2.2], [210, 65, 1.8], [350, 110, 2.4], [485, 72, 1.6],
    [640, 96, 2.2], [775, 68, 1.8], [910, 108, 2.5], [965, 165, 1.5],
  ];
  for (let i = 0; i < starPositions.length; i++) {
    const [sx, sy, sr] = starPositions[i];
    const star = scene.add.circle(sx, sy, sr, 0xfff2b2, 0.85).setDepth(-28);
    scene.tweens.add({
      targets: star,
      alpha: 0.25,
      duration: 1300 + i * 240,
      yoyo: true,
      repeat: -1,
    });
  }

  // 右上角暖黄月亮（仅标题页、地图与结算页显示，避免遮挡战斗血条/能量条）
  if (moon) {
    scene.add.circle(W - 92, 110, 32, 0xffe89e, 0.9).setDepth(-29);
    scene.add.circle(W - 80, 102, 26, 0x091633, 1).setDepth(-29);
  }

  // 飘雪粒子（轻盈柔和，不遮挡 UI）
  const flakes: Snowflake[] = [];
  for (let i = 0; i < 36; i++) {
    const x = ((i * 97 + 41) % W);
    const y = ((i * 73 + 19) % H);
    const radius = 1.6 + (i % 3) * 1.1;
    const dot = scene.add.circle(x, y, radius, 0xffffff, 0.4 + (i % 4) * 0.12).setDepth(-15);
    flakes.push({
      dot,
      speedY: 24 + (i % 5) * 11,
      driftX: ((i % 3) - 1) * 9,
    });
  }

  const onUpdate = (_time: number, delta: number) => {
    const dt = Math.min(delta / 1000, 0.1);
    for (const f of flakes) {
      f.dot.y += f.speedY * dt;
      f.dot.x += f.driftX * dt;
      if (f.dot.y > H + 8) f.dot.y = -8;
      if (f.dot.x > W + 8) f.dot.x = -8;
      if (f.dot.x < -8) f.dot.x = W + 8;
    }
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, onUpdate);
  const detach = () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, detach);
    scene.events.off(Phaser.Scenes.Events.DESTROY, detach);
  };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, detach);
  scene.events.once(Phaser.Scenes.Events.DESTROY, detach);
}
