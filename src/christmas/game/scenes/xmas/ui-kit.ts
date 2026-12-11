import Phaser from 'phaser';
import { ART } from '../../../art/manifest';
import { gameAudio } from '../../audio';
import { artImage } from '../../art';
import { label } from '../../ui';
import { xmasArtImage } from '../../xmas-art';
import { burstSparkles } from './vfx';

export interface XmasButtonOptions {
  width?: number;
  height?: number;
  color?: number;
  size?: number;
  enabled?: boolean;
}

/** 3D 立体圆角圣诞按钮（带顶高光、下阴影与按下弹性反馈）。 */
export function xmasButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  onClick: () => void,
  options: XmasButtonOptions = {},
): Phaser.GameObjects.Container {
  const { width = 280, height = 76, color = 0x2a54a1, size = 28, enabled = true } = options;
  const hw = width / 2;
  const hh = height / 2;
  const radius = Math.min(20, hh);

  const gfx = scene.add.graphics();
  // 底阴影
  gfx.fillStyle(0x060c1f, 0.55);
  gfx.fillRoundedRect(-hw, -hh + 6, width, height, radius);
  // 主体圆角
  gfx.fillStyle(enabled ? color : 0x3b4459, 1);
  gfx.fillRoundedRect(-hw, -hh, width, height, radius);
  // 顶部柔和高光
  if (enabled) {
    gfx.fillStyle(0xffffff, 0.16);
    gfx.fillRoundedRect(-hw + 4, -hh + 3, width - 8, height * 0.42, { tl: radius - 2, tr: radius - 2, bl: 6, br: 6 });
  }
  gfx.lineStyle(2.5, 0xffffff, enabled ? 0.42 : 0.18);
  gfx.strokeRoundedRect(-hw, -hh, width, height, radius);

  const caption = label(scene, 0, -1, text, size, enabled ? '#ffffff' : '#96a0b5', true)
    .setOrigin(0.5)
    .setAlign('center')
    .setShadow(0, 2, '#071026', 4);

  const hitArea = scene.add.rectangle(0, 0, width, height, 0x000000, 0);
  const view = scene.add.container(x, y, [gfx, caption, hitArea]);

  if (enabled) {
    hitArea.setInteractive({ useHandCursor: true })
      .on('pointerover', () => {
        scene.tweens.add({ targets: view, scale: 1.03, duration: 90, ease: 'Sine.Out' });
      })
      .on('pointerout', () => {
        scene.tweens.add({ targets: view, scale: 1, y, duration: 90, ease: 'Sine.Out' });
      })
      .on('pointerdown', () => {
        gameAudio.playXmas('giftPop');
        scene.tweens.add({
          targets: view,
          scale: 0.96,
          y: y + 3,
          duration: 70,
          yoyo: true,
          onComplete: () => { if (view.scene) view.setPosition(x, y); },
        });
        onClick();
      });
  }
  return view;
}

/** 带圆角外框与顶部波浪积雪的圣诞展示卡片容器。 */
export function snowCard(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  options: { fill?: number; alpha?: number; stroke?: number; snowTop?: boolean } = {},
): Phaser.GameObjects.Container {
  const { fill = 0x13244a, alpha = 0.92, stroke = 0x6ea0eb, snowTop = true } = options;
  const hw = width / 2;
  const hh = height / 2;

  const gfx = scene.add.graphics();
  gfx.fillStyle(0x060c1f, 0.45);
  gfx.fillRoundedRect(-hw, -hh + 6, width, height, 20);
  gfx.fillStyle(fill, alpha);
  gfx.fillRoundedRect(-hw, -hh, width, height, 20);
  gfx.lineStyle(2.5, stroke, 0.85);
  gfx.strokeRoundedRect(-hw, -hh, width, height, 20);

  if (snowTop) {
    gfx.fillStyle(0xeaf4ff, 0.94);
    gfx.fillRoundedRect(-hw + 4, -hh - 4, width - 8, 9, { tl: 14, tr: 14, bl: 4, br: 4 });
    // 两侧与中部柔和积雪垂边
    gfx.fillCircle(-hw + 24, -hh + 4, 8);
    gfx.fillCircle(-hw + 38, -hh + 2, 7);
    gfx.fillCircle(0, -hh + 3, 7);
    gfx.fillCircle(hw - 38, -hh + 2, 7);
    gfx.fillCircle(hw - 24, -hh + 4, 8);
  }

  return scene.add.container(x, y, [gfx]);
}

export type VoiceMeterMode = 'idle' | 'demo' | 'listen';

export interface VoiceMeterControl {
  container: Phaser.GameObjects.Container;
  setMode(mode: VoiceMeterMode): void;
}

/** 5 根动态声波律动柱，直观反映示范、收音与待机状态。 */
export function createVoiceMeter(scene: Phaser.Scene, x: number, y: number): VoiceMeterControl {
  const bars: Phaser.GameObjects.Rectangle[] = [];
  for (let i = 0; i < 5; i++) {
    const bar = scene.add.rectangle((i - 2) * 9, 0, 5, 10, 0x7fd4ff, 0.85).setOrigin(0.5);
    bars.push(bar);
  }
  const container = scene.add.container(x, y, bars);

  let mode: VoiceMeterMode = 'idle';
  let t = 0;

  const onUpdate = (_time: number, delta: number) => {
    t += Math.min(delta / 1000, 0.1);
    bars.forEach((bar, i) => {
      let targetH = 6;
      let color = 0x7a96c7;
      if (mode === 'demo') {
        targetH = 12 + Math.sin(t * 6 + i * 0.9) * 8;
        color = 0xffd84a;
      } else if (mode === 'listen') {
        targetH = 15 + Math.abs(Math.sin(t * 11 + i * 1.25)) * 18;
        color = 0x7cf5a4;
      }
      bar.setDisplaySize(5, Math.max(5, targetH));
      bar.setFillStyle(color, mode === 'idle' ? 0.55 : 0.95);
    });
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
    container,
    setMode(next: VoiceMeterMode) {
      mode = next;
    },
  };
}

export type CompanionMood = 'idle' | 'demo' | 'listen' | 'cheer' | 'encourage';

export interface XmasCompanionControl {
  container: Phaser.GameObjects.Container;
  setMood(mood: CompanionMood): void;
}

/** 戴圣诞小红帽的伙伴立绘，支持实时情绪动作反馈。 */
export function createXmasCompanion(scene: Phaser.Scene, x: number, y: number, display = 90): XmasCompanionControl {
  const sprite = xmasArtImage(scene, 'xmas-companion', display) ?? artImage(scene, ART.companion.key, display);
  const parts: Phaser.GameObjects.GameObject[] = [];
  if (sprite) {
    parts.push(sprite);
  } else {
    parts.push(
      scene.add.circle(0, 4, 28, 0xfff4da),
      scene.add.circle(-9, 0, 4, 0x3a2a1a),
      scene.add.circle(9, 0, 4, 0x3a2a1a),
    );
  }

  // 俏皮圣诞小红帽
  const hat = scene.add.graphics();
  hat.fillStyle(0xd9383a, 1);
  hat.fillTriangle(-18, -28, 22, -26, 12, -56);
  hat.fillStyle(0xffffff, 1);
  hat.fillRoundedRect(-21, -33, 44, 11, 5);
  hat.fillCircle(14, -56, 7);
  parts.push(hat);

  const noteTag = label(scene, 34, -44, '♪', 24, '#ffd84a', true).setOrigin(0.5).setVisible(false);
  parts.push(noteTag);

  const container = scene.add.container(x, y, parts);
  let activeTween: Phaser.Tweens.Tween | undefined;

  const stopTween = () => {
    activeTween?.stop();
    activeTween = undefined;
    container.setPosition(x, y).setAngle(0).setScale(1);
    noteTag.setVisible(false);
  };

  const control: XmasCompanionControl = {
    container,
    setMood(mood: CompanionMood) {
      stopTween();
      if (mood === 'idle') {
        activeTween = scene.tweens.add({ targets: container, y: y - 4, duration: 950, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      } else if (mood === 'demo') {
        noteTag.setVisible(true);
        activeTween = scene.tweens.add({ targets: container, angle: { from: -5, to: 5 }, duration: 280, yoyo: true, repeat: -1 });
      } else if (mood === 'listen') {
        container.setAngle(-4);
        activeTween = scene.tweens.add({ targets: container, scale: 1.05, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      } else if (mood === 'cheer') {
        burstSparkles(scene, x, y - 16, 0xffd84a, 10, 56);
        activeTween = scene.tweens.add({
          targets: container,
          y: y - 18,
          scale: 1.1,
          duration: 200,
          yoyo: true,
          repeat: 1,
          ease: 'Back.Out',
        });
      } else if (mood === 'encourage') {
        activeTween = scene.tweens.add({
          targets: container,
          x: x + 6,
          duration: 90,
          yoyo: true,
          repeat: 3,
          onComplete: () => { if (container.scene) container.setX(x); },
        });
      }
    },
  };

  control.setMood('idle');
  return control;
}
