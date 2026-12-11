import Phaser from 'phaser';
import { H, W } from '../../ui';

interface Snowflake {
  dot: Phaser.GameObjects.Arc;
  speedY: number;
  baseDriftX: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
}

export interface XmasSkyControl {
  setSnowSpeed(scale: number): void;
}

const SKY_TEXTURE_KEY = 'xmas-sky-grad';

function ensureSkyGradientTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(SKY_TEXTURE_KEY)) return;
  const tex = scene.textures.createCanvas(SKY_TEXTURE_KEY, 4, H);
  if (!tex) return;
  const ctx = tex.getContext();
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#07122b');
  grad.addColorStop(0.32, '#0d1f49');
  grad.addColorStop(0.68, '#15316b');
  grad.addColorStop(1, '#1e4384');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, H);
  tex.refresh();
}

/** 圣诞极夜平滑渐变天空、柔美北极光与三层景深飘雪（支持子弹时间调速）。 */
export function addXmasSky(
  scene: Phaser.Scene,
  options: { moon?: boolean; aurora?: boolean; background?: boolean } = {},
): XmasSkyControl {
  const { moon = true, aurora = true, background = true } = options;

  if (background) {
    ensureSkyGradientTexture(scene);
    if (scene.textures.exists(SKY_TEXTURE_KEY)) {
      scene.add.image(W / 2, H / 2, SKY_TEXTURE_KEY).setDisplaySize(W, H).setDepth(-30);
    } else {
      scene.add.rectangle(W / 2, H / 2, W, H, 0x0d1f49).setDepth(-30);
    }
  }

  // 柔和波动的北极光绸带
  if (aurora && background) {
    const a1 = scene.add.ellipse(W * 0.36, 125, 620, 120, 0x38f2c2, 0.08).setAngle(-7).setDepth(-29);
    const a2 = scene.add.ellipse(W * 0.68, 155, 580, 100, 0x7c8cff, 0.07).setAngle(6).setDepth(-29);
    scene.tweens.add({ targets: a1, alpha: 0.14, y: 115, duration: 3600, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    scene.tweens.add({ targets: a2, alpha: 0.12, y: 165, duration: 4200, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  }

  // 闪烁星辰
  if (background) {
    const starPositions: readonly [number, number, number][] = [
      [85, 88, 2.0], [185, 56, 1.5], [290, 108, 2.2], [415, 66, 1.6],
      [540, 92, 2.0], [665, 58, 1.7], [780, 104, 2.3], [925, 76, 1.8], [975, 160, 1.5],
    ];
    for (let i = 0; i < starPositions.length; i++) {
      const [sx, sy, sr] = starPositions[i];
      const star = scene.add.circle(sx, sy, sr, 0xfff3ba, 0.85).setDepth(-28);
      scene.tweens.add({
        targets: star,
        alpha: 0.22,
        duration: 1300 + i * 220,
        yoyo: true,
        repeat: -1,
      });
    }
  }

  // 右上角暖月（用微光环修饰，避免硬切圆）
  if (moon) {
    scene.add.circle(W - 92, 104, 42, 0xffe89e, 0.12).setDepth(-29);
    scene.add.circle(W - 92, 104, 30, 0xffe9a6, 0.92).setDepth(-29);
    scene.add.circle(W - 79, 97, 25, 0x091638, 1).setDepth(-29);
  }

  // 三层景深飘雪：远景小慢、中景柔和、近景飘逸
  const flakes: Snowflake[] = [];
  const totalFlakes = 44;
  for (let i = 0; i < totalFlakes; i++) {
    const tier = i % 3;
    const x = (i * 97 + 41) % W;
    const y = (i * 73 + 19) % H;
    const radius = tier === 0 ? 1.4 : tier === 1 ? 2.3 : 3.4;
    const alpha = tier === 0 ? 0.3 : tier === 1 ? 0.52 : 0.75;
    const speedY = tier === 0 ? 22 + (i % 4) * 5 : tier === 1 ? 42 + (i % 5) * 6 : 68 + (i % 4) * 8;
    const dot = scene.add.circle(x, y, radius, 0xffffff, alpha).setDepth(tier === 2 ? -12 : -18);
    flakes.push({
      dot,
      speedY,
      baseDriftX: tier === 2 ? -12 : ((i % 3) - 1) * 7,
      swayAmp: tier === 0 ? 6 : tier === 1 ? 14 : 22,
      swayFreq: 1.1 + (i % 4) * 0.35,
      phase: i * 0.7,
    });
  }

  let speedScale = 1;
  let elapsed = 0;

  const onUpdate = (_time: number, delta: number) => {
    const dt = Math.min(delta / 1000, 0.1) * speedScale;
    elapsed += dt;
    for (const f of flakes) {
      f.dot.y += f.speedY * dt;
      f.dot.x += (f.baseDriftX + Math.sin(elapsed * f.swayFreq + f.phase) * f.swayAmp) * dt;
      if (f.dot.y > H + 10) f.dot.y = -10;
      if (f.dot.x > W + 10) f.dot.x = -10;
      if (f.dot.x < -10) f.dot.x = W + 10;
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

  return {
    setSnowSpeed(scale: number) {
      speedScale = Math.max(0, scale);
    },
  };
}
