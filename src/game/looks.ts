// 单位与场景物件：优先用 public/art/runtime 的正式素材，缺失时退回几何图形。

import Phaser from 'phaser';
import { ART, artKeyForTower, artKeyForZombie } from '../art/manifest';
import { xmasArtKeyForTower, xmasArtKeyForZombie } from '../art/xmas-manifest';
import type { TowerKind, ZombieKind } from '../content/types';
import { artImage } from './art';
import { label } from './ui';
import { xmasArtImage } from './xmas-art';

const ZOMBIE_COLORS: Readonly<Record<string, number>> = {
  walker: 0x8fd16a,
  runner: 0xc4e86a,
  big: 0x5e9e45,
  ghost: 0xe8f1ff,
  witch: 0xa66bd6,
  scarecrow: 0xd9a441,
  sailor: 0x77bcdb,
  moth: 0xe9bd64,
  gargoyle: 0x879ba8,
};

const TOWER_COLORS: Readonly<Record<string, number>> = {
  star: 0xffd84a, pumpkin: 0xff8c1a, animal: 0xc68642,
  boat: 0x52bde3, lamb: 0xf4ebd5, bridge: 0x8d9fa5,
  bell: 0xffd84a, gift: 0xff5a6e,
};

const HP_WIDTH = 50;

export function towerColor(kind: TowerKind): number {
  return TOWER_COLORS[kind.id] ?? 0xffffff;
}

export function drawZombie(scene: Phaser.Scene, kind: ZombieKind): Phaser.GameObjects.Container {
  const r = kind.id === 'big' ? 36 : 28;
  const art = artKeyForZombie(kind.id);
  const xmasArt = !art ? xmasArtKeyForZombie(kind.id) : undefined;
  const sprite = art
    ? artImage(scene, art, ART[art].display)
    : xmasArt
      ? xmasArtImage(scene, xmasArt)
      : undefined;
  const body = sprite
    ? [sprite]
    : kind.emoji
      ? [scene.add.text(0, 0, kind.emoji, { fontSize: `${kind.id === 'badsnowman' ? 62 : 52}px`, padding: { top: 4, bottom: 4 } }).setOrigin(0.5)]
      : zombieGeometry(scene, kind, r);
  // 帽子、触角与翅膀也计入轮廓，血条不能只按圆形身体的半径定位。
  const bounds = body.map((part) => part.getBounds());
  const top = Math.min(...bounds.map((part) => part.top));
  const bottom = Math.max(...bounds.map((part) => part.bottom));
  const hpY = top - 12;
  const hpFill = scene.add.rectangle(-HP_WIDTH / 2, hpY, HP_WIDTH, 7, 0xff5a5a).setOrigin(0, 0.5);
  const parts: Phaser.GameObjects.GameObject[] = [
    ...body, scene.add.rectangle(0, hpY, HP_WIDTH, 7, 0x000000, 0.5), hpFill,
  ];
  // 特殊僵尸标上名字，方便认出该唱哪首歌。
  if (kind.weakTo) parts.push(label(scene, 0, bottom + 3, kind.name, 16).setOrigin(0.5, 0));
  const view = scene.add.container(0, 0, parts);
  view.setData('hpFill', hpFill);
  return view;
}

function zombieGeometry(scene: Phaser.Scene, kind: ZombieKind, r: number): Phaser.GameObjects.Shape[] {
  const ink = 0x1b1b1b;
  const back: Phaser.GameObjects.Shape[] = [];
  const front: Phaser.GameObjects.Shape[] = [];
  switch (kind.id) {
    case 'sailor':
      front.push(
        scene.add.ellipse(0, -25, 48, 16, 0xfff7dc),
        scene.add.rectangle(0, -20, 54, 6, 0x286a99),
        scene.add.rectangle(0, 17, 36, 5, 0xfff7dc),
      );
      break;
    case 'moth':
      back.push(
        scene.add.ellipse(-25, 3, 28, 46, 0xc98649),
        scene.add.ellipse(25, 3, 28, 46, 0xc98649),
        scene.add.circle(-31, 6, 5, 0xffefb4),
        scene.add.circle(31, 6, 5, 0xffefb4),
        scene.add.rectangle(-10, -28, 3, 18, 0x79542b).setAngle(-25),
        scene.add.rectangle(10, -28, 3, 18, 0x79542b).setAngle(25),
      );
      break;
    case 'gargoyle':
      back.push(
        scene.add.polygon(-30, 7, [0, 0, 18, 10, 12, 32, 4, 20], 0x607680),
        scene.add.polygon(30, 7, [18, 0, 0, 10, 6, 32, 14, 20], 0x607680),
        scene.add.triangle(-18, -25, 0, 16, 0, 0, 15, 16, 0xc4d1d5),
        scene.add.triangle(18, -25, 0, 16, 15, 0, 15, 16, 0xc4d1d5),
      );
      break;
  }
  return [
    ...back,
    scene.add.circle(0, 0, r, ZOMBIE_COLORS[kind.id] ?? 0x8fd16a),
    scene.add.circle(-r * 0.35, -r * 0.2, r * 0.16, ink),
    scene.add.circle(r * 0.35, -r * 0.2, r * 0.16, ink),
    scene.add.rectangle(0, r * 0.35, r * 0.7, r * 0.12, ink),
    ...front,
  ];
}

export function setZombieHp(view: Phaser.GameObjects.Container, ratio: number): void {
  const fill = view.getData('hpFill') as Phaser.GameObjects.Rectangle | undefined;
  fill?.setDisplaySize(HP_WIDTH * Math.max(0, ratio), 7);
}

export function drawTower(scene: Phaser.Scene, kind: TowerKind): Phaser.GameObjects.Container {
  const color = towerColor(kind);
  const ink = 0x1b1b1b;
  const art = artKeyForTower(kind.id);
  const xmasArt = !art ? xmasArtKeyForTower(kind.id) : undefined;
  const sprite = art
    ? artImage(scene, art, ART[art].display)
    : xmasArt
      ? xmasArtImage(scene, xmasArt)
      : undefined;
  if (sprite) return scene.add.container(0, 0, [sprite]);
  if (kind.emoji) {
    return scene.add.container(0, 0, [
      scene.add.circle(0, 0, 30, 0x1a3868, 0.85).setStrokeStyle(2, color, 0.8),
      scene.add.text(0, 0, kind.emoji, { fontSize: '42px', padding: { top: 2, bottom: 2 } }).setOrigin(0.5),
    ]);
  }
  let parts: Phaser.GameObjects.GameObject[];
  switch (kind.id) {
    case 'star':
      parts = [scene.add.star(0, 0, 5, 14, 32, color).setStrokeStyle(3, 0xffffff, 0.6)];
      break;
    case 'pumpkin':
      parts = [
        scene.add.ellipse(0, 4, 60, 48, color),
        scene.add.rectangle(0, -22, 8, 12, 0x3c8d2f),
        scene.add.triangle(-11, 0, 0, 8, 5, 0, 10, 8, ink),
        scene.add.triangle(11, 0, 0, 8, 5, 0, 10, 8, ink),
      ];
      break;
    case 'animal':
      parts = [
        scene.add.rectangle(0, 4, 56, 40, color),
        scene.add.circle(-20, -18, 9, color),
        scene.add.circle(20, -18, 9, color),
        scene.add.circle(-10, 0, 4, ink),
        scene.add.circle(10, 0, 4, ink),
      ];
      break;
    case 'boat':
      parts = [
        scene.add.ellipse(0, 27, 68, 6, 0xb1e7f4),
        scene.add.rectangle(0, -7, 4, 40, 0x8a6340),
        scene.add.triangle(15, -12, 0, 0, 0, 32, 26, 32, 0xfff4d2),
        scene.add.polygon(0, 13, [0, 0, 60, 0, 48, 20, 12, 20], color),
      ];
      break;
    case 'lamb':
      parts = [
        scene.add.rectangle(-12, 24, 6, 16, 0x75624b),
        scene.add.rectangle(12, 24, 6, 16, 0x75624b),
        scene.add.ellipse(0, 8, 46, 26, color),
        scene.add.circle(-15, -4, 14, color),
        scene.add.circle(0, -10, 14, color),
        scene.add.circle(14, -4, 14, color),
        scene.add.ellipse(27, -9, 12, 8, 0xc4ab8a),
        scene.add.ellipse(18, 4, 20, 24, 0xc4ab8a),
        scene.add.circle(17, 2, 2, ink),
        scene.add.circle(23, 2, 2, ink),
      ];
      break;
    case 'bridge':
      parts = [
        scene.add.polygon(0, 0, [
          0, 54, 0, 16, 8, 16, 8, 8, 18, 8, 18, 0, 48, 0, 48, 8,
          58, 8, 58, 16, 66, 16, 66, 54, 48, 54, 48, 32, 42, 22, 24, 22, 18, 32, 18, 54,
        ], color),
        scene.add.rectangle(-24, 0, 10, 4, 0xdce5e6),
        scene.add.rectangle(24, 0, 10, 4, 0xdce5e6),
        scene.add.rectangle(0, -19, 16, 4, 0xdce5e6),
      ];
      break;
    default:
      parts = [scene.add.circle(0, 0, 26, color)];
  }
  return scene.add.container(0, 0, parts);
}

/** 场景共享物件：水晶与伙伴。素材缺失时同样退回几何图形。 */
export function drawSceneProp(scene: Phaser.Scene, key: 'crystal' | 'companion'): Phaser.GameObjects.Container {
  const asset = ART[key];
  const sprite = artImage(scene, key, asset.display);
  if (sprite) return scene.add.container(0, 0, [sprite]);
  if (key === 'crystal') {
    return scene.add.container(0, 0, [
      scene.add.polygon(0, 0, [34, 0, 68, 44, 58, 100, 34, 125, 10, 100, 0, 44], 0x72ddf5).setStrokeStyle(4, 0xd4faff),
    ]);
  }
  return scene.add.container(0, 0, [
    scene.add.circle(0, 0, 26, 0xfff4da),
    scene.add.ellipse(-26, -24, 30, 18, 0x8fd16a).setAngle(-24),
    scene.add.ellipse(26, -24, 30, 18, 0x8fd16a).setAngle(24),
    scene.add.circle(-9, -4, 4, 0x3a2a1a),
    scene.add.circle(9, -4, 4, 0x3a2a1a),
  ]);
}
