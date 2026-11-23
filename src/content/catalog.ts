import type { Catalog } from './types';

// 六首完整儿歌（每首 6 句）、六种防御塔与九种各具特性的僵尸，与 .scratch/songs/manual-song-pack.json 一致。
export const CATALOG: Catalog = {
  towers: {
    star: { id: 'star', name: '星星塔', damage: 1, interval: 1.2 },
    pumpkin: { id: 'pumpkin', name: '南瓜炮', damage: 2, interval: 2 },
    animal: { id: 'animal', name: '动物助手', damage: 1, interval: 0.9 },
    boat: { id: 'boat', name: '小船防御塔', damage: 1, interval: 1.2 },
    lamb: { id: 'lamb', name: '绵羊防御塔', damage: 1, interval: 0.9 },
    bridge: { id: 'bridge', name: '石桥防御塔', damage: 2, interval: 2 },
  },
  zombies: {
    walker: { id: 'walker', name: '小僵尸', hp: 4, speed: 0.3, trait: '普通慢行' },
    runner: { id: 'runner', name: '快跑僵尸', hp: 3, speed: 0.45, ability: 'sprint', trait: '疾跑冲刺' },
    big: { id: 'big', name: '大块头僵尸', hp: 10, speed: 0.2, ability: 'heavy', trait: '重甲减伤' },
    ghost: { id: 'ghost', name: '小幽灵', hp: 4, speed: 0.3, weakTo: 'star', ability: 'phase', trait: '幽灵闪烁' },
    witch: { id: 'witch', name: '小女巫', hp: 6, speed: 0.25, weakTo: 'pumpkin', ability: 'haste_aura', trait: '魔咒加速' },
    scarecrow: { id: 'scarecrow', name: '稻草人', hp: 6, speed: 0.25, weakTo: 'animal', ability: 'straw_shield', trait: '草盾护体' },
    sailor: { id: 'sailor', name: '水手僵尸', hp: 4, speed: 0.3, weakTo: 'boat', ability: 'wave_surge', trait: '乘浪突进' },
    moth: { id: 'moth', name: '飞蛾僵尸', hp: 6, speed: 0.25, weakTo: 'lamb', ability: 'flutter', trait: '振翅闪避' },
    gargoyle: { id: 'gargoyle', name: '石像僵尸', hp: 6, speed: 0.25, weakTo: 'bridge', ability: 'stone_skin', trait: '石化坚甲' },
  },
  songs: {
    twinkle: {
      id: 'twinkle',
      title: 'Twinkle, Twinkle, Little Star',
      tower: 'star',
      lines: [
        'Twinkle, twinkle, little star',
        'How I wonder what you are',
        'Up above the world so high',
        'Like a diamond in the sky',
        'Twinkle, twinkle, little star',
        'How I wonder what you are',
      ],
    },
    pumpkins: {
      id: 'pumpkins',
      title: 'Glowing Pumpkins on the Gate',
      tower: 'pumpkin',
      lines: [
        'Glowing pumpkins on the gate',
        'Watch the night as it gets late',
        'Silly witches in the air',
        'Golden lanterns everywhere',
        'Glowing pumpkins shine so bright',
        'Keep the crystal safe tonight',
      ],
    },
    farm: {
      id: 'farm',
      title: 'Old MacDonald Had a Farm',
      tower: 'animal',
      lines: [
        'Old MacDonald had a farm',
        'E I E I O',
        'On his farm he had a cow',
        'With a moo moo here',
        'And a moo moo there',
        'Everywhere a moo moo',
      ],
    },
    boat: {
      id: 'boat',
      title: 'Row, Row, Row Your Boat',
      tower: 'boat',
      lines: [
        'Row, row, row your boat',
        'Gently down the stream',
        'Merrily, merrily, merrily, merrily',
        'Life is but a dream',
        'Row, row, row your boat',
        'Sailing on the stream',
      ],
    },
    lamb: {
      id: 'lamb',
      title: 'Mary Had a Little Lamb',
      tower: 'lamb',
      lines: [
        'Mary had a little lamb',
        'Little lamb, little lamb',
        'Mary had a little lamb',
        'Its fleece was white as snow',
        'Everywhere that Mary went',
        'The lamb was sure to go',
      ],
    },
    bridge: {
      id: 'bridge',
      title: 'London Bridge Is Falling Down',
      tower: 'bridge',
      lines: [
        'London Bridge is falling down',
        'Falling down, falling down',
        'London Bridge is falling down',
        'My fair lady',
        'Build it up with stone so strong',
        'My fair lady',
      ],
    },
  },
};
