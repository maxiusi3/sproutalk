import { afterEach, expect, it, vi } from 'vitest';
import { CATALOG } from '../content/catalog';
import { displayWords } from '../judge/judge';
import { SINGING_TRACKS } from './singing-tracks';
import { findLineScore, midiToHz, wordCharOffsets } from './song-melody';
import { speak, stopSpeaking } from './tts';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it('maps every catalog song line to an exact musical score and pitched singing track', () => {
  for (const song of Object.values(CATALOG.songs)) {
    for (const line of song.lines) {
      const score = findLineScore(line);
      expect(score, line).toBeDefined();
      expect(score!.songId).toBe(song.id);
      const words = displayWords(line);
      const offsets = wordCharOffsets(line);
      expect(offsets).toHaveLength(words.length);
      for (const note of score!.notes) {
        expect(midiToHz(note.midi)).toBeGreaterThan(200);
        expect(midiToHz(note.midi)).toBeLessThan(600);
        expect(note.wordIndex).toBeGreaterThanOrEqual(0);
        expect(note.wordIndex).toBeLessThan(words.length);
      }
      const key = words.join(' ').toLowerCase();
      expect(SINGING_TRACKS[key]?.length ?? 0, key).toBeGreaterThan(1000);
    }
  }
});

it('settles immediately on abort even when Safari never emits onend', async () => {
  vi.useFakeTimers();
  const synth = { speak: vi.fn(), cancel: vi.fn() };
  vi.stubGlobal('window', { speechSynthesis: synth });
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', class {});
  const controller = new AbortController();
  const result = speak('Twinkle little star', { signal: controller.signal });
  controller.abort();
  await expect(result).resolves.toBe('tts-aborted');
  expect(vi.getTimerCount()).toBe(0);
  expect(synth.cancel).toHaveBeenCalled();
});

it('stopSpeaking settles the pending demonstration and clears its fallback', async () => {
  vi.useFakeTimers();
  const synth = { speak: vi.fn(), cancel: vi.fn() };
  vi.stubGlobal('window', { speechSynthesis: synth });
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', class {});
  const result = speak('Little star');
  stopSpeaking();
  await expect(result).resolves.toBe('tts-aborted');
  expect(vi.getTimerCount()).toBe(0);
});
