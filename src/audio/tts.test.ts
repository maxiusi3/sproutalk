import { afterEach, expect, it, vi } from 'vitest';
import { CATALOG } from '../content/catalog';
import { displayWords } from '../judge/judge';
import { SINGING_TRACKS } from './singing-tracks';
import { findLineScore, midiToHz, wordCharOffsets } from './song-melody';
import { hasSingingVoice, say, singXmasOrSay, speak, stopSpeaking } from './tts';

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

it('say() forwards lang and rate to speechSynthesis and settles on abort', async () => {
  vi.useFakeTimers();
  const spoken: Array<{ text: string; lang?: string; rate?: number }> = [];
  class FakeUtterance {
    lang?: string;
    rate?: number;
    onend: (() => void) | null = null;
    constructor(readonly text: string) {}
  }
  const synth = {
    speak: vi.fn((u: FakeUtterance) => {
      spoken.push({ text: u.text, lang: u.lang, rate: u.rate });
      setTimeout(() => u.onend?.(), 10);
    }),
    cancel: vi.fn(),
  };
  vi.stubGlobal('window', { speechSynthesis: synth, AudioContext: class {} });
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);

  const ok = say('红色彩球', { lang: 'zh-CN', rate: 0.65 });
  await vi.advanceTimersByTimeAsync(10);
  await expect(ok).resolves.toBeUndefined();
  expect(spoken).toEqual([{ text: '红色彩球', lang: 'zh-CN', rate: 0.65 }]);

  const controller = new AbortController();
  synth.speak = vi.fn();
  const aborted = say('Fly up!', { signal: controller.signal });
  controller.abort();
  await expect(aborted).resolves.toBe('tts-aborted');
  expect(synth.cancel).toHaveBeenCalled();
});

it('hasSingingVoice distinguishes pitched catalog lines from spoken Christmas prompts', () => {
  expect(hasSingingVoice('Twinkle, twinkle, little star')).toBe(true);
  expect(hasSingingVoice('Jingle bells, jingle bells')).toBe(false);
  expect(hasSingingVoice('Fly up!')).toBe(false);
});

it('singXmasOrSay falls back cleanly to say() when speechSynthesis is mocked', async () => {
  vi.useFakeTimers();
  class FakeUtterance {
    onend: (() => void) | null = null;
    constructor(readonly text: string) {}
  }
  const synth = {
    speak: vi.fn((u: FakeUtterance) => setTimeout(() => u.onend?.(), 10)),
    cancel: vi.fn(),
  };
  vi.stubGlobal('window', { speechSynthesis: synth });
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  const res = singXmasOrSay('Jingle bells, jingle bells', { rate: 0.85 });
  await vi.advanceTimersByTimeAsync(10);
  await expect(res).resolves.toBeUndefined();
  expect(synth.speak).toHaveBeenCalledOnce();
});
