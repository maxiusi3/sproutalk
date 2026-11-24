import { displayWords } from '../judge/judge';
import type { NoteEvent } from './song-melody';

export interface XmasLineScore {
  songId: 'jingle' | 'wish';
  lineIndex: number;
  trackKey: string;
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

/** 圣诞儿歌真实旋律曲谱（供人声旋律领唱音轨与钟琴伴奏示范使用，独立于万圣节 SINGING_TRACKS）。 */
export const XMAS_LINE_SCORES: readonly XmasLineScore[] = [
  // 1. Jingle Bells (C major, 120 BPM, full 8-line verse + chorus, G3=55..G4=67)
  {
    songId: 'jingle',
    lineIndex: 0,
    trackKey: 'jingle:0',
    text: 'Dashing through the snow',
    bpm: 120,
    chords: [[48, 52, 55], [48, 52, 55]],
    notes: [
      n(55, 1, 0, 'Dash'), n(64, 1, 0, 'ing'),
      n(62, 1, 1, 'through'), n(60, 1, 2, 'the'),
      n(55, 3, 3, 'snow'),
    ],
  },
  {
    songId: 'jingle',
    lineIndex: 1,
    trackKey: 'jingle:1',
    text: 'In a one horse open sleigh',
    bpm: 120,
    chords: [[48, 52, 55], [45, 48, 52]],
    notes: [
      n(55, 0.5, 0, 'In'), n(55, 0.5, 1, 'a'),
      n(64, 1, 2, 'one'), n(62, 1, 3, 'horse'),
      n(60, 1, 4, 'o'), n(57, 1, 4, 'pen'),
      n(57, 2.5, 5, 'sleigh'),
    ],
  },
  {
    songId: 'jingle',
    lineIndex: 2,
    trackKey: 'jingle:2',
    text: 'Over the fields we go',
    bpm: 120,
    chords: [[50, 53, 57], [43, 47, 50]],
    notes: [
      n(57, 1, 0, 'O'), n(65, 1, 0, 'ver'),
      n(64, 1, 1, 'the'), n(62, 1, 2, 'fields'),
      n(62, 0.5, 3, 'we'), n(59, 2.5, 4, 'go'),
    ],
  },
  {
    songId: 'jingle',
    lineIndex: 3,
    trackKey: 'jingle:3',
    text: 'Laughing all the way',
    bpm: 120,
    chords: [[43, 47, 50], [48, 52, 55]],
    notes: [
      n(67, 1, 0, 'Laugh'), n(67, 1, 0, 'ing'),
      n(65, 1, 1, 'all'), n(62, 1, 2, 'the'),
      n(64, 3, 3, 'way'),
    ],
  },
  {
    songId: 'jingle',
    lineIndex: 4,
    trackKey: 'jingle:4',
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
    lineIndex: 5,
    trackKey: 'jingle:5',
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
    lineIndex: 6,
    trackKey: 'jingle:6',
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
    lineIndex: 7,
    trackKey: 'jingle:7',
    text: 'In a one horse open sleigh',
    bpm: 120,
    chords: [[43, 47, 50], [48, 52, 55]],
    notes: [
      n(64, 0.5, 0, 'In'), n(64, 0.5, 1, 'a'),
      n(67, 1, 2, 'one'), n(67, 1, 3, 'horse'),
      n(65, 1, 4, 'o'), n(62, 1, 4, 'pen'),
      n(60, 3, 5, 'sleigh'),
    ],
  },

  // 2. We Wish You a Merry Christmas (C major, 3/4 feel, 126 BPM, full 8 lines)
  {
    songId: 'wish',
    lineIndex: 0,
    trackKey: 'wish:0',
    text: 'We wish you a Merry Christmas',
    bpm: 126,
    chords: [[48, 52, 55], [45, 48, 52]],
    notes: [
      n(55, 1, 0, 'We'), n(60, 1, 1, 'wish'),
      n(60, 0.5, 2, 'you'), n(62, 0.5, 3, 'a'),
      n(60, 0.5, 4, 'Mer'), n(59, 0.5, 4, 'ry'),
      n(57, 1, 5, 'Christ'), n(57, 1, 5, 'mas'),
    ],
  },
  {
    songId: 'wish',
    lineIndex: 1,
    trackKey: 'wish:1',
    text: 'We wish you a Merry Christmas',
    bpm: 126,
    chords: [[50, 53, 57], [43, 47, 50]],
    notes: [
      n(57, 1, 0, 'We'), n(62, 1, 1, 'wish'),
      n(62, 0.5, 2, 'you'), n(64, 0.5, 3, 'a'),
      n(62, 0.5, 4, 'Mer'), n(60, 0.5, 4, 'ry'),
      n(59, 1, 5, 'Christ'), n(55, 1, 5, 'mas'),
    ],
  },
  {
    songId: 'wish',
    lineIndex: 2,
    trackKey: 'wish:2',
    text: 'We wish you a Merry Christmas',
    bpm: 126,
    chords: [[52, 55, 59], [45, 48, 52]],
    notes: [
      n(59, 1, 0, 'We'), n(64, 1, 1, 'wish'),
      n(64, 0.5, 2, 'you'), n(65, 0.5, 3, 'a'),
      n(64, 0.5, 4, 'Mer'), n(62, 0.5, 4, 'ry'),
      n(60, 1, 5, 'Christ'), n(57, 1, 5, 'mas'),
    ],
  },
  {
    songId: 'wish',
    lineIndex: 3,
    trackKey: 'wish:3',
    text: 'And a Happy New Year',
    bpm: 126,
    chords: [[43, 47, 50], [48, 52, 55]],
    notes: [
      n(55, 0.5, 0, 'And'), n(55, 0.5, 1, 'a'),
      n(57, 1, 2, 'Hap'), n(62, 1, 2, 'py'),
      n(59, 1, 3, 'New'), n(60, 2, 4, 'Year'),
    ],
  },
  {
    songId: 'wish',
    lineIndex: 4,
    trackKey: 'wish:4',
    text: 'Good tidings we bring',
    bpm: 126,
    chords: [[48, 52, 55], [43, 47, 50]],
    notes: [
      n(55, 1, 0, 'Good'), n(60, 1, 1, 'ti'),
      n(60, 1, 1, 'dings'), n(60, 1, 2, 'we'),
      n(59, 2, 3, 'bring'),
    ],
  },
  {
    songId: 'wish',
    lineIndex: 5,
    trackKey: 'wish:5',
    text: 'To you and your kin',
    bpm: 126,
    chords: [[50, 53, 57], [43, 47, 50]],
    notes: [
      n(59, 1, 0, 'To'), n(60, 1, 1, 'you'),
      n(59, 1, 2, 'and'), n(57, 1, 3, 'your'),
      n(55, 2, 4, 'kin'),
    ],
  },
  {
    songId: 'wish',
    lineIndex: 6,
    trackKey: 'wish:6',
    text: 'Good tidings for Christmas',
    bpm: 126,
    chords: [[50, 53, 57], [48, 52, 55]],
    notes: [
      n(62, 1, 0, 'Good'), n(64, 1, 1, 'ti'),
      n(62, 1, 1, 'dings'), n(60, 1, 2, 'for'),
      n(67, 1, 3, 'Christ'), n(55, 1.5, 3, 'mas'),
    ],
  },
  {
    songId: 'wish',
    lineIndex: 7,
    trackKey: 'wish:3',
    text: 'And a Happy New Year',
    bpm: 126,
    chords: [[43, 47, 50], [48, 52, 55]],
    notes: [
      n(55, 0.5, 0, 'And'), n(55, 0.5, 1, 'a'),
      n(57, 1, 2, 'Hap'), n(62, 1, 2, 'py'),
      n(59, 1, 3, 'New'), n(60, 2, 4, 'Year'),
    ],
  },
];

function normalizeKey(text: string): string {
  return displayWords(text).join(' ').toLowerCase();
}

const XMAS_SCORE_BY_TRACK = new Map<string, XmasLineScore>();
const XMAS_SCORE_BY_TEXT = new Map<string, XmasLineScore>();
for (const score of XMAS_LINE_SCORES) {
  if (!XMAS_SCORE_BY_TRACK.has(score.trackKey)) XMAS_SCORE_BY_TRACK.set(score.trackKey, score);
  const key = normalizeKey(score.text);
  if (!XMAS_SCORE_BY_TEXT.has(key)) XMAS_SCORE_BY_TEXT.set(key, score);
}

export function findXmasLineScore(text: string, trackKey?: string): XmasLineScore | undefined {
  if (trackKey) {
    const byTrack = XMAS_SCORE_BY_TRACK.get(trackKey);
    if (byTrack) return byTrack;
  }
  return XMAS_SCORE_BY_TEXT.get(normalizeKey(text));
}

export function getXmasSongScores(songId: 'jingle' | 'wish'): readonly XmasLineScore[] {
  return XMAS_LINE_SCORES.filter((s) => s.songId === songId);
}

export function xmasScoreDurationSeconds(score: XmasLineScore, rate = 0.85): number {
  const tempoScale = Math.max(0.5, Math.min(1.5, rate / 0.85));
  const beatSeconds = 60 / (score.bpm * tempoScale);
  const totalBeats = score.notes.reduce((sum, note) => sum + note.beats, 0);
  return totalBeats * beatSeconds;
}
