import { displayWords } from '../judge/judge';
import type { NoteEvent } from './song-melody';

export interface XmasLineScore {
  songId: 'jingle' | 'wish';
  lineIndex: number;
  text: string;
  bpm: number;
  chords: readonly (readonly [number, number, number])[];
  notes: readonly NoteEvent[];
}

const n = (midi: number, beats: number, wordIndex: number, syllable: string): NoteEvent => ({
  midi,
  beats,
  wordIndex,
  syllable,
});

/** 圣诞儿歌真实旋律曲谱（供八音盒/钟琴伴奏示范，独立于万圣节 SINGING_TRACKS）。 */
export const XMAS_LINE_SCORES: readonly XmasLineScore[] = [
  // Jingle Bells (C major, 120 BPM)
  {
    songId: 'jingle',
    lineIndex: 0,
    text: 'Jingle bells, jingle bells',
    bpm: 120,
    chords: [[48, 52, 55], [48, 52, 55]],
    notes: [
      n(64, 1, 0, 'Jin'), n(64, 1, 0, 'gle'), n(64, 2, 1, 'bells'),
      n(64, 1, 2, 'jin'), n(64, 1, 2, 'gle'), n(64, 2, 3, 'bells'),
    ],
  },
  {
    songId: 'jingle',
    lineIndex: 1,
    text: 'Jingle all the way',
    bpm: 120,
    chords: [[48, 52, 55], [43, 47, 50], [48, 52, 55]],
    notes: [
      n(64, 1, 0, 'Jin'), n(67, 1, 0, 'gle'),
      n(60, 1.5, 1, 'all'), n(62, 0.5, 2, 'the'),
      n(64, 3, 3, 'way'),
    ],
  },
  {
    songId: 'jingle',
    lineIndex: 2,
    text: 'Oh what fun it is to ride',
    bpm: 120,
    chords: [[53, 57, 60], [48, 52, 55]],
    notes: [
      n(65, 1, 0, 'Oh'), n(65, 1, 1, 'what'),
      n(65, 1.5, 2, 'fun'), n(65, 0.5, 3, 'it'),
      n(65, 1, 4, 'is'), n(64, 1, 5, 'to'), n(64, 1.5, 6, 'ride'),
    ],
  },
  {
    songId: 'jingle',
    lineIndex: 3,
    text: 'In a one horse open sleigh',
    bpm: 120,
    chords: [[50, 54, 57], [55, 59, 62]],
    notes: [
      n(64, 0.5, 0, 'In'), n(64, 0.5, 1, 'a'),
      n(64, 1, 2, 'one'), n(62, 1, 3, 'horse'),
      n(62, 1, 4, 'o'), n(64, 1, 4, 'pen'),
      n(62, 1.5, 5, 'sleigh'), n(67, 1.5, 5, '!'),
    ],
  },
  // We Wish You a Merry Christmas (F major, 3/4 feel, 120 BPM)
  {
    songId: 'wish',
    lineIndex: 0,
    text: 'We wish you a Merry Christmas',
    bpm: 120,
    chords: [[53, 57, 60], [50, 53, 57]],
    notes: [
      n(60, 1, 0, 'We'), n(65, 1, 1, 'wish'),
      n(65, 0.5, 2, 'you'), n(67, 0.5, 3, 'a'),
      n(65, 0.5, 4, 'Mer'), n(64, 0.5, 4, 'ry'),
      n(62, 1, 5, 'Christ'), n(62, 1, 5, 'mas'),
    ],
  },
  {
    songId: 'wish',
    lineIndex: 1,
    text: 'And a Happy New Year',
    bpm: 120,
    chords: [[48, 52, 55], [53, 57, 60]],
    notes: [
      n(67, 0.5, 0, 'And'), n(67, 0.5, 1, 'a'),
      n(69, 1, 2, 'Hap'), n(67, 1, 2, 'py'),
      n(64, 1, 3, 'New'), n(65, 2, 4, 'Year'),
    ],
  },
];

function normalizeKey(text: string): string {
  return displayWords(text).join(' ').toLowerCase();
}

const XMAS_SCORE_BY_TEXT = new Map<string, XmasLineScore>();
for (const score of XMAS_LINE_SCORES) {
  const key = normalizeKey(score.text);
  if (!XMAS_SCORE_BY_TEXT.has(key)) XMAS_SCORE_BY_TEXT.set(key, score);
}

export function findXmasLineScore(text: string): XmasLineScore | undefined {
  return XMAS_SCORE_BY_TEXT.get(normalizeKey(text));
}

export function xmasScoreDurationSeconds(score: XmasLineScore, rate = 0.85): number {
  const tempoScale = Math.max(0.5, Math.min(1.5, rate / 0.85));
  const beatSeconds = 60 / (score.bpm * tempoScale);
  const totalBeats = score.notes.reduce((sum, note) => sum + note.beats, 0);
  return totalBeats * beatSeconds;
}
