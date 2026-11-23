import Phaser from 'phaser';
import { H, label, W } from '../../ui';

/** 星尘粒子径向爆发。 */
export function burstSparkles(
  scene: Phaser.Scene,
  x: number,
  y: number,
  color = 0xffd84a,
  count = 14,
  spread = 90,
): void {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const dist = spread * (0.45 + Math.random() * 0.65);
    const radius = 2.5 + Math.random() * 3;
    const dot = scene.add.circle(x, y, radius, i % 3 === 0 ? 0xffffff : color, 0.95).setDepth(26);
    scene.tweens.add({
      targets: dot,
      x: x + Math.cos(angle) * dist,
      y: y + Math.sin(angle) * dist + 16,
      scale: 0.15,
      alpha: 0,
      duration: 380 + Math.random() * 220,
      ease: 'Cubic.Out',
      onComplete: () => dot.destroy(),
    });
  }
}

/** 节日彩带礼花飘落。 */
export function launchConfetti(scene: Phaser.Scene, count = 46): void {
  const palette = [0xff5a6e, 0xffd84a, 0x5be38c, 0x63d6ff, 0xffffff];
  for (let i = 0; i < count; i++) {
    const x = 40 + ((i * 79 + Math.random() * 45) % (W - 80));
    const y = -20 - (i % 6) * 28;
    const color = palette[i % palette.length];
    const ribbon = scene.add.rectangle(x, y, 8 + (i % 3) * 3, 14 + (i % 2) * 5, color, 0.95)
      .setDepth(28)
      .setAngle((i * 37) % 360);
    scene.tweens.add({
      targets: ribbon,
      x: x + (Math.random() - 0.5) * 160,
      y: H + 30,
      angle: ribbon.angle + (i % 2 ? 420 : -420),
      alpha: 0.25,
      duration: 1800 + (i % 5) * 340,
      delay: (i % 8) * 60,
      ease: 'Sine.In',
      onComplete: () => ribbon.destroy(),
    });
  }
}

/** 物体沿弧线飞行，并持续留下柔光拖尾粒子。 */
export function flyWithTrail(
  scene: Phaser.Scene,
  target: Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform,
  toX: number,
  toY: number,
  duration = 520,
  trailColor = 0xffd84a,
  onComplete?: () => void,
): void {
  const fromX = target.x;
  const fromY = target.y;
  const arcHeight = Math.max(55, Math.abs(toX - fromX) * 0.22);
  let lastTrailAt = 0;

  const state = { t: 0 };
  scene.tweens.add({
    targets: state,
    t: 1,
    duration,
    ease: 'Cubic.InOut',
    onUpdate: () => {
      if (!target.scene) return;
      const t = state.t;
      target.x = Phaser.Math.Linear(fromX, toX, t);
      target.y = Phaser.Math.Linear(fromY, toY, t) - Math.sin(t * Math.PI) * arcHeight;
      if (t - lastTrailAt >= 0.08) {
        lastTrailAt = t;
        const trail = scene.add.circle(target.x, target.y, 4.5 * (1 - t * 0.4), trailColor, 0.85).setDepth(24);
        scene.tweens.add({
          targets: trail,
          scale: 0.1,
          alpha: 0,
          duration: 240,
          onComplete: () => trail.destroy(),
        });
      }
    },
    onComplete: () => {
      if (!target.scene) return;
      target.setPosition(toX, toY);
      onComplete?.();
    },
  });
}

/** 弹出式浮动鼓励评语（"PERFECT! ✨" / "COMBO ×3 🔥"）。 */
export function floatPraise(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  color = '#ffd84a',
): void {
  const txt = label(scene, x, y, text, 30, color, true)
    .setOrigin(0.5)
    .setStroke('#091329', 6)
    .setScale(0.45)
    .setDepth(27);
  scene.tweens.add({
    targets: txt,
    scale: 1.15,
    y: y - 18,
    duration: 170,
    ease: 'Back.Out',
    onComplete: () => {
      if (!txt.scene) return;
      scene.tweens.add({
        targets: txt,
        scale: 1,
        y: y - 58,
        alpha: 0,
        duration: 560,
        ease: 'Quad.Out',
        onComplete: () => txt.destroy(),
      });
    },
  });
}

/** 边缘四边柔光暗角闪现（受击红晕 / 胜利金光 / 聚焦蓝框）。 */
export function flashVignette(
  scene: Phaser.Scene,
  color: number,
  alpha = 0.28,
  duration = 280,
): void {
  const frame = scene.add.rectangle(W / 2, H / 2, W - 8, H - 8)
    .setStrokeStyle(22, color, alpha)
    .setFillStyle(color, 0)
    .setDepth(29);
  scene.tweens.add({
    targets: frame,
    alpha: 0,
    duration,
    ease: 'Quad.Out',
    onComplete: () => frame.destroy(),
  });
}

/** 轻量子弹微震缩放脉冲（营造命中打击感）。 */
export function hitStop(scene: Phaser.Scene, durationMs = 100): void {
  const cam = scene.cameras.main;
  scene.tweens.killTweensOf(cam);
  cam.setZoom(1);
  scene.tweens.add({
    targets: cam,
    zoom: 1.024,
    duration: Math.round(durationMs * 0.55),
    yoyo: true,
    ease: 'Quad.Out',
    onComplete: () => cam.setZoom(1),
  });
}

/** 阶段转换横幅（例如 Boss 战第 2/3 段）。 */
export function showStageBanner(scene: Phaser.Scene, title: string, subtitle: string): void {
  const box = scene.add.rectangle(0, 0, W - 160, 108, 0x0e1d44, 0.94)
    .setStrokeStyle(3, 0xffd84a, 0.95);
  const t1 = label(scene, 0, -18, title, 32, '#ffd84a', true).setOrigin(0.5);
  const t2 = label(scene, 0, 22, subtitle, 21, '#e6f2ff').setOrigin(0.5);
  const banner = scene.add.container(W + 300, 235, [box, t1, t2]).setDepth(29);
  scene.tweens.add({
    targets: banner,
    x: W / 2,
    duration: 260,
    ease: 'Back.Out',
    onComplete: () => {
      scene.time.delayedCall(620, () => {
        if (!banner.scene) return;
        scene.tweens.add({
          targets: banner,
          x: -360,
          alpha: 0,
          duration: 240,
          ease: 'Quad.In',
          onComplete: () => banner.destroy(),
        });
      });
    },
  });
}
