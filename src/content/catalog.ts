import type { Catalog } from './types';

// 草稿数据：曲目、歌词版本和版权以 .scratch/songs/songs.md 为准，数值在试玩中调整。
// 歌词里识别器难以转写的部分（比如 Old MacDonald 的 "E-I-E-I-O"）先不放进歌句。
export const CATALOG: Catalog = {
  towers: {
    star: { id: 'star', name: '星星塔', damage: 1, interval: 1.2 },
    pumpkin: { id: 'pumpkin', name: '南瓜炮', damage: 2, interval: 2 },
    animal: { id: 'animal', name: '动物助手', damage: 1, interval: 0.9 },
  },
  zombies: {
    walker: { id: 'walker', name: '小僵尸', hp: 4, speed: 0.3 },
    runner: { id: 'runner', name: '快跑僵尸', hp: 3, speed: 0.45 },
    big: { id: 'big', name: '大块头僵尸', hp: 10, speed: 0.2 },
    ghost: { id: 'ghost', name: '小幽灵', hp: 4, speed: 0.3, weakTo: 'star' },
    witch: { id: 'witch', name: '小女巫', hp: 6, speed: 0.25, weakTo: 'pumpkin' },
    scarecrow: { id: 'scarecrow', name: '稻草人', hp: 6, speed: 0.25, weakTo: 'animal' },
  },
  songs: {
    twinkle: {
      id: 'twinkle',
      title: 'Twinkle Twinkle Little Star',
      tower: 'star',
      lines: [
        'Twinkle, twinkle, little star',
        'How I wonder what you are',
        'Up above the world so high',
        'Like a diamond in the sky',
      ],
    },
    pumpkins: {
      id: 'pumpkins',
      title: 'Five Little Pumpkins',
      tower: 'pumpkin',
      lines: [
        'Five little pumpkins sitting on a gate',
        'The first one said, "Oh my, it\'s getting late"',
        'The second one said, "There are witches in the air"',
        'The third one said, "But we don\'t care"',
        'The fourth one said, "Let\'s run and run and run"',
        'The fifth one said, "I\'m ready for some fun"',
      ],
    },
    farm: {
      id: 'farm',
      title: 'Old MacDonald Had a Farm',
      tower: 'animal',
      lines: ['Old MacDonald had a farm', 'And on his farm he had a cow', 'With a moo moo here', 'And a moo moo there'],
    },
  },
};
