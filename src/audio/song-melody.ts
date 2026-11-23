// 六首儿歌共 36 个歌句的完整曲谱（MIDI 音高、节拍时长、对应歌词词序与伴奏和弦）。
// 用于伙伴示范领唱与曲调伴奏合成，保证每句旋律与歌曲严格对应，而非平调朗读。

import { displayWords } from '../judge/judge';

export interface NoteEvent {
  /** MIDI 音高（60 = C4 = 261.63 Hz）。 */
  midi: number;
  /** 持续拍数。 */
  beats: number;
  /** 对应 displayWords(line) 中的第几个词（0-based）。 */
  wordIndex: number;
  /** 对应演唱音节。 */
  syllable: string;
}

export interface LineScore {
  songId: 'twinkle' | 'pumpkins' | 'farm' | 'boat' | 'lamb' | 'bridge';
  lineIndex: number;
  text: string;
  bpm: number;
  /** 和弦根音与和声音高（MIDI）。 */
  chords: readonly (readonly [number, number, number])[];
  notes: readonly NoteEvent[];
}

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

const n = (midi: number, beats: number, wordIndex: number, syllable: string): NoteEvent => ({
  midi,
  beats,
  wordIndex,
  syllable,
});

export const LINE_SCORES: readonly LineScore[] = [
  // 1. Twinkle, Twinkle, Little Star (C major, 108 BPM, complete 6-line ABA verse)
  {
    songId: 'twinkle',
    lineIndex: 0,
    text: 'Twinkle, twinkle, little star',
    bpm: 108,
    chords: [[48, 52, 55], [48, 52, 55], [53, 57, 60], [48, 52, 55]],
    notes: [
      n(60, 1, 0, 'Twin'), n(60, 1, 0, 'kle'),
      n(67, 1, 1, 'twin'), n(67, 1, 1, 'kle'),
      n(69, 1, 2, 'lit'), n(69, 1, 2, 'tle'),
      n(67, 2, 3, 'star'),
    ],
  },
  {
    songId: 'twinkle',
    lineIndex: 1,
    text: 'How I wonder what you are',
    bpm: 108,
    chords: [[53, 57, 60], [48, 52, 55], [55, 59, 62], [48, 52, 55]],
    notes: [
      n(65, 1, 0, 'How'), n(65, 1, 1, 'I'),
      n(64, 1, 2, 'won'), n(64, 1, 2, 'der'),
      n(62, 1, 3, 'what'), n(62, 1, 4, 'you'),
      n(60, 2, 5, 'are'),
    ],
  },
  {
    songId: 'twinkle',
    lineIndex: 2,
    text: 'Up above the world so high',
    bpm: 108,
    chords: [[48, 52, 55], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
    notes: [
      n(67, 1, 0, 'Up'), n(67, 1, 1, 'a'),
      n(65, 1, 1, 'bove'), n(65, 1, 2, 'the'),
      n(64, 1, 3, 'world'), n(64, 1, 4, 'so'),
      n(62, 2, 5, 'high'),
    ],
  },
  {
    songId: 'twinkle',
    lineIndex: 3,
    text: 'Like a diamond in the sky',
    bpm: 108,
    chords: [[48, 52, 55], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
    notes: [
      n(67, 1, 0, 'Like'), n(67, 1, 1, 'a'),
      n(65, 1, 2, 'dia'), n(65, 1, 2, 'mond'),
      n(64, 1, 3, 'in'), n(64, 1, 4, 'the'),
      n(62, 2, 5, 'sky'),
    ],
  },
  {
    songId: 'twinkle',
    lineIndex: 4,
    text: 'Twinkle, twinkle, little star',
    bpm: 108,
    chords: [[48, 52, 55], [48, 52, 55], [53, 57, 60], [48, 52, 55]],
    notes: [
      n(60, 1, 0, 'Twin'), n(60, 1, 0, 'kle'),
      n(67, 1, 1, 'twin'), n(67, 1, 1, 'kle'),
      n(69, 1, 2, 'lit'), n(69, 1, 2, 'tle'),
      n(67, 2, 3, 'star'),
    ],
  },
  {
    songId: 'twinkle',
    lineIndex: 5,
    text: 'How I wonder what you are',
    bpm: 108,
    chords: [[53, 57, 60], [48, 52, 55], [55, 59, 62], [48, 52, 55]],
    notes: [
      n(65, 1, 0, 'How'), n(65, 1, 1, 'I'),
      n(64, 1, 2, 'won'), n(64, 1, 2, 'der'),
      n(62, 1, 3, 'what'), n(62, 1, 4, 'you'),
      n(60, 2, 5, 'are'),
    ],
  },

  // 2. Glowing Pumpkins on the Gate (D minor playful Halloween melody, 108 BPM, 6 lines)
  {
    songId: 'pumpkins',
    lineIndex: 0,
    text: 'Glowing pumpkins on the gate',
    bpm: 108,
    chords: [[50, 53, 57], [50, 53, 57], [55, 58, 62], [57, 61, 64]],
    notes: [
      n(62, 1, 0, 'Glow'), n(65, 1, 0, 'ing'),
      n(69, 1, 1, 'pump'), n(69, 1, 1, 'kins'),
      n(70, 1, 2, 'on'), n(69, 1, 3, 'the'),
      n(67, 2, 4, 'gate'),
    ],
  },
  {
    songId: 'pumpkins',
    lineIndex: 1,
    text: 'Watch the night as it gets late',
    bpm: 108,
    chords: [[50, 53, 57], [55, 58, 62], [57, 61, 64], [50, 53, 57]],
    notes: [
      n(69, 1, 0, 'Watch'), n(67, 1, 1, 'the'),
      n(65, 1, 2, 'night'), n(64, 1, 3, 'as'),
      n(65, 1, 4, 'it'), n(64, 1, 5, 'gets'),
      n(62, 2, 6, 'late'),
    ],
  },
  {
    songId: 'pumpkins',
    lineIndex: 2,
    text: 'Silly witches in the air',
    bpm: 108,
    chords: [[50, 53, 57], [55, 58, 62], [50, 53, 57], [57, 61, 64]],
    notes: [
      n(69, 1, 0, 'Sil'), n(69, 1, 0, 'ly'),
      n(67, 1, 1, 'witch'), n(67, 1, 1, 'es'),
      n(65, 1, 2, 'in'), n(65, 1, 3, 'the'),
      n(64, 2, 4, 'air'),
    ],
  },
  {
    songId: 'pumpkins',
    lineIndex: 3,
    text: 'Golden lanterns everywhere',
    bpm: 108,
    chords: [[53, 57, 60], [55, 58, 62], [57, 61, 64], [50, 53, 57]],
    notes: [
      n(65, 1, 0, 'Gold'), n(67, 1, 0, 'en'),
      n(69, 1, 1, 'lan'), n(67, 1, 1, 'terns'),
      n(65, 1, 2, 'ev'), n(64, 1, 2, 'ery'),
      n(62, 2, 2, 'where'),
    ],
  },
  {
    songId: 'pumpkins',
    lineIndex: 4,
    text: 'Glowing pumpkins shine so bright',
    bpm: 108,
    chords: [[50, 53, 57], [50, 53, 57], [55, 58, 62], [57, 61, 64]],
    notes: [
      n(62, 1, 0, 'Glow'), n(65, 1, 0, 'ing'),
      n(69, 1, 1, 'pump'), n(69, 1, 1, 'kins'),
      n(70, 1, 2, 'shine'), n(69, 1, 3, 'so'),
      n(67, 2, 4, 'bright'),
    ],
  },
  {
    songId: 'pumpkins',
    lineIndex: 5,
    text: 'Keep the crystal safe tonight',
    bpm: 108,
    chords: [[53, 57, 60], [55, 58, 62], [57, 61, 64], [50, 53, 57]],
    notes: [
      n(69, 1, 0, 'Keep'), n(67, 1, 1, 'the'),
      n(65, 1, 2, 'crys'), n(64, 1, 2, 'tal'),
      n(65, 1, 3, 'safe'), n(64, 1, 4, 'to'),
      n(62, 2, 4, 'night'),
    ],
  },

  // 3. Old MacDonald Had a Farm (G major, 112 BPM, 6 lines)
  {
    songId: 'farm',
    lineIndex: 0,
    text: 'Old MacDonald had a farm',
    bpm: 112,
    chords: [[55, 59, 62], [48, 52, 55], [55, 59, 62], [50, 54, 57]],
    notes: [
      n(67, 1, 0, 'Old'),
      n(67, 1, 1, 'Mac'), n(67, 1, 1, 'Don'), n(62, 1, 1, 'ald'),
      n(64, 1, 2, 'had'), n(64, 1, 3, 'a'),
      n(62, 2, 4, 'farm'),
    ],
  },
  {
    songId: 'farm',
    lineIndex: 1,
    text: 'E I E I O',
    bpm: 112,
    chords: [[55, 59, 62], [50, 54, 57], [55, 59, 62], [55, 59, 62]],
    notes: [
      n(71, 1, 0, 'E'), n(71, 1, 1, 'I'),
      n(69, 1, 2, 'E'), n(69, 1, 3, 'I'),
      n(67, 3, 4, 'O'),
    ],
  },
  {
    songId: 'farm',
    lineIndex: 2,
    text: 'On his farm he had a cow',
    bpm: 112,
    chords: [[55, 59, 62], [48, 52, 55], [50, 54, 57], [55, 59, 62]],
    notes: [
      n(67, 1, 0, 'On'), n(67, 1, 1, 'his'),
      n(67, 1, 2, 'farm'), n(62, 1, 3, 'he'),
      n(64, 1, 4, 'had'), n(64, 1, 5, 'a'),
      n(62, 2, 6, 'cow'),
    ],
  },
  {
    songId: 'farm',
    lineIndex: 3,
    text: 'With a moo moo here',
    bpm: 112,
    chords: [[55, 59, 62], [55, 59, 62], [48, 52, 55], [55, 59, 62]],
    notes: [
      n(62, 0.75, 0, 'With'), n(62, 0.75, 1, 'a'),
      n(67, 1.25, 2, 'moo'), n(67, 1.25, 3, 'moo'),
      n(67, 2, 4, 'here'),
    ],
  },
  {
    songId: 'farm',
    lineIndex: 4,
    text: 'And a moo moo there',
    bpm: 112,
    chords: [[55, 59, 62], [50, 54, 57], [55, 59, 62], [55, 59, 62]],
    notes: [
      n(62, 0.75, 0, 'And'), n(62, 0.75, 1, 'a'),
      n(67, 1.25, 2, 'moo'), n(67, 1.25, 3, 'moo'),
      n(67, 2, 4, 'there'),
    ],
  },
  {
    songId: 'farm',
    lineIndex: 5,
    text: 'Everywhere a moo moo',
    bpm: 112,
    chords: [[55, 59, 62], [48, 52, 55], [50, 54, 57], [55, 59, 62]],
    notes: [
      n(67, 0.75, 0, 'Ev'), n(67, 0.75, 0, 'ery'), n(67, 1, 0, 'where'),
      n(64, 0.75, 1, 'a'),
      n(67, 1.25, 2, 'moo'), n(62, 2, 3, 'moo'),
    ],
  },

  // 4. Row, Row, Row Your Boat (C major, 108 BPM, 6 lines)
  {
    songId: 'boat',
    lineIndex: 0,
    text: 'Row, row, row your boat',
    bpm: 108,
    chords: [[48, 52, 55], [48, 52, 55], [48, 52, 55], [48, 52, 55]],
    notes: [
      n(60, 1.5, 0, 'Row'),
      n(60, 1.5, 1, 'row'),
      n(60, 1, 2, 'row'),
      n(62, 0.5, 3, 'your'),
      n(64, 1.5, 4, 'boat'),
    ],
  },
  {
    songId: 'boat',
    lineIndex: 1,
    text: 'Gently down the stream',
    bpm: 108,
    chords: [[48, 52, 55], [53, 57, 60], [55, 59, 62], [48, 52, 55]],
    notes: [
      n(64, 1, 0, 'Gent'), n(62, 0.5, 0, 'ly'),
      n(64, 1, 1, 'down'), n(65, 0.5, 2, 'the'),
      n(67, 3, 3, 'stream'),
    ],
  },
  {
    songId: 'boat',
    lineIndex: 2,
    text: 'Merrily, merrily, merrily, merrily',
    bpm: 108,
    chords: [[48, 52, 55], [55, 59, 62], [48, 52, 55], [48, 52, 55]],
    notes: [
      n(72, 0.5, 0, 'Mer'), n(72, 0.5, 0, 'ri'), n(72, 0.5, 0, 'ly'),
      n(67, 0.5, 1, 'mer'), n(67, 0.5, 1, 'ri'), n(67, 0.5, 1, 'ly'),
      n(64, 0.5, 2, 'mer'), n(64, 0.5, 2, 'ri'), n(64, 0.5, 2, 'ly'),
      n(60, 0.5, 3, 'mer'), n(60, 0.5, 3, 'ri'), n(60, 0.5, 3, 'ly'),
    ],
  },
  {
    songId: 'boat',
    lineIndex: 3,
    text: 'Life is but a dream',
    bpm: 108,
    chords: [[55, 59, 62], [55, 59, 62], [48, 52, 55], [48, 52, 55]],
    notes: [
      n(67, 1, 0, 'Life'), n(65, 0.5, 1, 'is'),
      n(64, 1, 2, 'but'), n(62, 0.5, 3, 'a'),
      n(60, 3, 4, 'dream'),
    ],
  },
  {
    songId: 'boat',
    lineIndex: 4,
    text: 'Row, row, row your boat',
    bpm: 108,
    chords: [[48, 52, 55], [48, 52, 55], [48, 52, 55], [48, 52, 55]],
    notes: [
      n(60, 1.5, 0, 'Row'),
      n(60, 1.5, 1, 'row'),
      n(60, 1, 2, 'row'),
      n(62, 0.5, 3, 'your'),
      n(64, 1.5, 4, 'boat'),
    ],
  },
  {
    songId: 'boat',
    lineIndex: 5,
    text: 'Sailing on the stream',
    bpm: 108,
    chords: [[55, 59, 62], [55, 59, 62], [48, 52, 55], [48, 52, 55]],
    notes: [
      n(67, 1, 0, 'Sail'), n(65, 0.5, 0, 'ing'),
      n(64, 1, 1, 'on'), n(62, 0.5, 2, 'the'),
      n(60, 3, 3, 'stream'),
    ],
  },

  // 5. Mary Had a Little Lamb (C major, 112 BPM, 6 lines)
  {
    songId: 'lamb',
    lineIndex: 0,
    text: 'Mary had a little lamb',
    bpm: 112,
    chords: [[48, 52, 55], [48, 52, 55], [48, 52, 55], [48, 52, 55]],
    notes: [
      n(64, 1, 0, 'Ma'), n(62, 1, 0, 'ry'),
      n(60, 1, 1, 'had'), n(62, 1, 2, 'a'),
      n(64, 1, 3, 'lit'), n(64, 1, 3, 'tle'),
      n(64, 2, 4, 'lamb'),
    ],
  },
  {
    songId: 'lamb',
    lineIndex: 1,
    text: 'Little lamb, little lamb',
    bpm: 112,
    chords: [[55, 59, 62], [55, 59, 62], [48, 52, 55], [48, 52, 55]],
    notes: [
      n(62, 1, 0, 'Lit'), n(62, 1, 0, 'tle'),
      n(62, 2, 1, 'lamb'),
      n(64, 1, 2, 'lit'), n(67, 1, 2, 'tle'),
      n(67, 2, 3, 'lamb'),
    ],
  },
  {
    songId: 'lamb',
    lineIndex: 2,
    text: 'Mary had a little lamb',
    bpm: 112,
    chords: [[48, 52, 55], [48, 52, 55], [48, 52, 55], [48, 52, 55]],
    notes: [
      n(64, 1, 0, 'Ma'), n(62, 1, 0, 'ry'),
      n(60, 1, 1, 'had'), n(62, 1, 2, 'a'),
      n(64, 1, 3, 'lit'), n(64, 1, 3, 'tle'),
      n(64, 2, 4, 'lamb'),
    ],
  },
  {
    songId: 'lamb',
    lineIndex: 3,
    text: 'Its fleece was white as snow',
    bpm: 112,
    chords: [[55, 59, 62], [55, 59, 62], [48, 52, 55], [48, 52, 55]],
    notes: [
      n(64, 1, 0, 'Its'), n(62, 1, 1, 'fleece'),
      n(62, 1, 2, 'was'), n(64, 1, 3, 'white'),
      n(62, 1, 4, 'as'), n(60, 3, 5, 'snow'),
    ],
  },
  {
    songId: 'lamb',
    lineIndex: 4,
    text: 'Everywhere that Mary went',
    bpm: 112,
    chords: [[48, 52, 55], [48, 52, 55], [53, 57, 60], [48, 52, 55]],
    notes: [
      n(64, 1, 0, 'Ev'), n(62, 1, 0, 'ery'), n(60, 1, 0, 'where'),
      n(62, 1, 1, 'that'),
      n(64, 1, 2, 'Ma'), n(64, 1, 2, 'ry'),
      n(64, 2, 3, 'went'),
    ],
  },
  {
    songId: 'lamb',
    lineIndex: 5,
    text: 'The lamb was sure to go',
    bpm: 112,
    chords: [[55, 59, 62], [55, 59, 62], [48, 52, 55], [48, 52, 55]],
    notes: [
      n(62, 1, 0, 'The'), n(62, 1, 1, 'lamb'),
      n(64, 1, 2, 'was'), n(62, 1, 3, 'sure'),
      n(60, 1, 4, 'to'), n(60, 3, 5, 'go'),
    ],
  },

  // 6. London Bridge Is Falling Down (C major, 112 BPM, 6 lines)
  {
    songId: 'bridge',
    lineIndex: 0,
    text: 'London Bridge is falling down',
    bpm: 112,
    chords: [[48, 52, 55], [48, 52, 55], [48, 52, 55], [48, 52, 55]],
    notes: [
      n(67, 1.5, 0, 'Lon'), n(69, 0.5, 0, 'don'),
      n(67, 1, 1, 'Bridge'), n(65, 1, 2, 'is'),
      n(64, 1, 3, 'fall'), n(65, 1, 3, 'ing'),
      n(67, 2, 4, 'down'),
    ],
  },
  {
    songId: 'bridge',
    lineIndex: 1,
    text: 'Falling down, falling down',
    bpm: 112,
    chords: [[55, 59, 62], [55, 59, 62], [48, 52, 55], [48, 52, 55]],
    notes: [
      n(62, 1, 0, 'Fall'), n(64, 1, 0, 'ing'),
      n(65, 2, 1, 'down'),
      n(64, 1, 2, 'fall'), n(65, 1, 2, 'ing'),
      n(67, 2, 3, 'down'),
    ],
  },
  {
    songId: 'bridge',
    lineIndex: 2,
    text: 'London Bridge is falling down',
    bpm: 112,
    chords: [[48, 52, 55], [48, 52, 55], [48, 52, 55], [48, 52, 55]],
    notes: [
      n(67, 1.5, 0, 'Lon'), n(69, 0.5, 0, 'don'),
      n(67, 1, 1, 'Bridge'), n(65, 1, 2, 'is'),
      n(64, 1, 3, 'fall'), n(65, 1, 3, 'ing'),
      n(67, 2, 4, 'down'),
    ],
  },
  {
    songId: 'bridge',
    lineIndex: 3,
    text: 'My fair lady',
    bpm: 112,
    chords: [[55, 59, 62], [55, 59, 62], [48, 52, 55], [48, 52, 55]],
    notes: [
      n(62, 2, 0, 'My'),
      n(67, 2, 1, 'fair'),
      n(64, 1, 2, 'la'), n(60, 3, 2, 'dy'),
    ],
  },
  {
    songId: 'bridge',
    lineIndex: 4,
    text: 'Build it up with stone so strong',
    bpm: 112,
    chords: [[48, 52, 55], [48, 52, 55], [48, 52, 55], [48, 52, 55]],
    notes: [
      n(67, 1.5, 0, 'Build'), n(69, 0.5, 1, 'it'),
      n(67, 1, 2, 'up'), n(65, 1, 3, 'with'),
      n(64, 1, 4, 'stone'), n(65, 1, 5, 'so'),
      n(67, 2, 6, 'strong'),
    ],
  },
  {
    songId: 'bridge',
    lineIndex: 5,
    text: 'My fair lady',
    bpm: 112,
    chords: [[55, 59, 62], [55, 59, 62], [48, 52, 55], [48, 52, 55]],
    notes: [
      n(62, 2, 0, 'My'),
      n(67, 2, 1, 'fair'),
      n(64, 1, 2, 'la'), n(60, 3, 2, 'dy'),
    ],
  },
];

function normalizeKey(text: string): string {
  return displayWords(text).join(' ').toLowerCase();
}

const SCORE_BY_TEXT = new Map<string, LineScore>();
for (const score of LINE_SCORES) {
  const key = normalizeKey(score.text);
  if (!SCORE_BY_TEXT.has(key)) SCORE_BY_TEXT.set(key, score);
}

export function findLineScore(text: string): LineScore | undefined {
  return SCORE_BY_TEXT.get(normalizeKey(text));
}

/** 计算给定词序在原字符串中的起始字符偏移，供 onWord 高亮使用。 */
export function wordCharOffsets(text: string): number[] {
  const words = displayWords(text);
  const offsets: number[] = [];
  let cursor = 0;
  for (const word of words) {
    const idx = text.indexOf(word, cursor);
    offsets.push(idx >= 0 ? idx : cursor);
    if (idx >= 0) cursor = idx + word.length;
  }
  return offsets;
}

/** 计算歌句旋律总时长（秒）。rate=0.85 为正常示范，rate=0.65 为慢速纠正示范。 */
export function scoreDurationSeconds(score: LineScore, rate = 0.85): number {
  const tempoScale = Math.max(0.5, Math.min(1.5, rate / 0.85));
  const beatSeconds = 60 / (score.bpm * tempoScale);
  const totalBeats = score.notes.reduce((sum, note) => sum + note.beats, 0);
  return totalBeats * beatSeconds;
}
