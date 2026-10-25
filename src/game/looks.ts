// 占位美术：用几何图形画防御塔和僵尸。正式美术做好后替换这个文件。

import Phaser from 'phaser';
import type { TowerKind, ZombieKind } from '../content/types';
import { label } from './ui';

const ZOMBIE_COLORS: Readonly<Record<string, number>> = {
  walker: 0x8fd16a,
  runner: 0xc4e86a,
  big: 0x5e9e45,
  ghost: 0xe8f1ff,
  witch: 0xa66bd6,
  scarecrow: 0xd9a441,
};

const TOWER_COLORS: Readonly<Record<string, number>> = { star: 0xffd84a, pumpkin: 0xff8c1a, animal: 0xc68642 };

const HP_WIDTH = 50;

export function towerColor(kind: TowerKind): number {
  return TOWER_COLORS[kind.id] ?? 0xffffff;
}

export function drawZombie(scene: Phaser.Scene, kind: ZombieKind): Phaser.GameObjects.Container {
  const r = kind.id === 'big' ? 36 : 28;
  const ink = 0x1b1b1b;
  const hpFill = scene.add.rectangle(-HP_WIDTH / 2, -r - 12, HP_WIDTH, 7, 0xff5a5a).setOrigin(0, 0.5);
  const parts: Phaser.GameObjects.GameObject[] = [
    scene.add.circle(0, 0, r, ZOMBIE_COLORS[kind.id] ?? 0x8fd16a),
    scene.add.circle(-r * 0.35, -r * 0.2, r * 0.16, ink),
    scene.add.circle(r * 0.35, -r * 0.2, r * 0.16, ink),
    scene.add.rectangle(0, r * 0.35, r * 0.7, r * 0.12, ink),
    scene.add.rectangle(0, -r - 12, HP_WIDTH, 7, 0x000000, 0.5),
    hpFill,
  ];
  // 特殊僵尸标上名字，方便认出该唱哪首歌。
  if (kind.weakTo) parts.push(label(scene, 0, r + 4, kind.name, 16).setOrigin(0.5, 0));
  const view = scene.add.container(0, 0, parts);
  view.setData('hpFill', hpFill);
  return view;
}

export function setZombieHp(view: Phaser.GameObjects.Container, ratio: number): void {
  const fill = view.getData('hpFill') as Phaser.GameObjects.Rectangle | undefined;
  fill?.setDisplaySize(HP_WIDTH * Math.max(0, ratio), 7);
}

export function drawTower(scene: Phaser.Scene, kind: TowerKind): Phaser.GameObjects.Container {
  const color = towerColor(kind);
  const ink = 0x1b1b1b;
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
    default:
      parts = [scene.add.circle(0, 0, 26, color)];
  }
  return scene.add.container(0, 0, parts);
}
