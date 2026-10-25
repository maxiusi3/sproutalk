// 技术验证用的歌句：两首儿歌的前四句。版权核实在 .scratch/songs/ 里做，这里只用于内部测试。

export interface Line {
  song: string;
  text: string;
}

export const LINES: readonly Line[] = [
  { song: 'Twinkle Twinkle Little Star', text: 'Twinkle, twinkle, little star' },
  { song: 'Twinkle Twinkle Little Star', text: 'How I wonder what you are' },
  { song: 'Twinkle Twinkle Little Star', text: 'Up above the world so high' },
  { song: 'Twinkle Twinkle Little Star', text: 'Like a diamond in the sky' },
  { song: 'Five Little Pumpkins', text: 'Five little pumpkins sitting on a gate' },
  { song: 'Five Little Pumpkins', text: 'The first one said, "Oh my, it\'s getting late"' },
  { song: 'Five Little Pumpkins', text: 'The second one said, "There are witches in the air"' },
  { song: 'Five Little Pumpkins', text: 'The third one said, "But we don\'t care"' },
];
