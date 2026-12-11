import { describe, expect, it, vi } from 'vitest';
import { containsChinese } from '../language/normalize';
import {
  getVoiceMagicPreset,
  VOICE_MAGIC_PRESETS,
  VoiceMagicController,
} from './voice-magic';

describe('VoiceMagicController (local-only, compliance-safe)', () => {
  it('provides English-only presets with distinct pitch shifts', () => {
    expect(VOICE_MAGIC_PRESETS.map((p) => p.id)).toEqual(['off', 'baby_sprout', 'squirrel', 'dragon']);
    for (const preset of VOICE_MAGIC_PRESETS) {
      expect(containsChinese(preset.label)).toBe(false);
    }
    expect(getVoiceMagicPreset('squirrel').playbackRate).toBeGreaterThan(
      getVoiceMagicPreset('baby_sprout').playbackRate,
    );
    expect(getVoiceMagicPreset('dragon').playbackRate).toBeLessThan(1);
  });

  it('strictly refuses getUserMedia when consentMode is typing_only or undefined', async () => {
    const getUserMedia = vi.fn();
    const ctrl = new VoiceMagicController({ getUserMedia });

    const resTyping = await ctrl.captureAndPlay({
      preset: 'baby_sprout',
      consentMode: 'typing_only',
    });
    expect(resTyping).toEqual({ ok: false, reason: 'consent_typing_only' });

    const resUnset = await ctrl.captureAndPlay({
      preset: 'dragon',
      consentMode: undefined,
    });
    expect(resUnset).toEqual({ ok: false, reason: 'consent_typing_only' });
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('skips capture when preset is off', async () => {
    const getUserMedia = vi.fn();
    const ctrl = new VoiceMagicController({ getUserMedia });
    const res = await ctrl.captureAndPlay({ preset: 'off', consentMode: 'voice' });
    expect(res).toEqual({ ok: false, reason: 'preset_off' });
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('captures ephemerally, shifts pitch with filter, stops mic tracks, and clears RAM buffer', async () => {
    const trackStop = vi.fn();
    const fakeStream = {
      getTracks: () => [{ stop: trackStop }],
    } as unknown as MediaStream;

    const getUserMedia = vi.fn(async () => fakeStream);

    const createRecorder = vi.fn(() => {
      const rec = {
        state: 'inactive' as RecordingState,
        ondataavailable: null as ((ev: BlobEvent) => void) | null,
        onstop: null as ((ev: Event) => void) | null,
        onerror: null as ((ev: Event) => void) | null,
        start() {
          rec.state = 'recording';
          setTimeout(() => {
            rec.ondataavailable?.({ data: new Blob(['fake-pcm'], { type: 'audio/webm' }) } as BlobEvent);
            rec.state = 'inactive';
            rec.onstop?.(new Event('stop'));
          }, 10);
        },
        stop() {
          if (rec.state !== 'inactive') {
            rec.state = 'inactive';
            rec.onstop?.(new Event('stop'));
          }
        },
      };
      return rec as unknown as MediaRecorder;
    });

    const playbackRates: number[] = [];
    const filterConfigs: { type: string; freq: number }[] = [];
    const closeCtx = vi.fn(async () => undefined);

    const createAudioContext = vi.fn(() => {
      const source = {
        buffer: null as AudioBuffer | null,
        playbackRate: {
          set value(v: number) {
            playbackRates.push(v);
          },
        },
        onended: null as (() => void) | null,
        connect: vi.fn(),
        start: vi.fn(() => {
          setTimeout(() => source.onended?.(), 10);
        }),
        stop: vi.fn(),
      };
      const filter = {
        type: '',
        frequency: { value: 0 },
        connect: vi.fn(() => {
          filterConfigs.push({ type: filter.type, freq: filter.frequency.value });
        }),
      };
      return {
        destination: {},
        decodeAudioData: vi.fn(async () => ({ duration: 0.2 }) as AudioBuffer),
        createBufferSource: vi.fn(() => source),
        createBiquadFilter: vi.fn(() => filter),
        close: closeCtx,
      } as unknown as AudioContext;
    });

    const phases: string[] = [];
    const ctrl = new VoiceMagicController({
      getUserMedia,
      createRecorder,
      isTypeSupported: () => true,
      createAudioContext,
    });

    const outcome = await ctrl.captureAndPlay({
      preset: 'dragon',
      consentMode: 'voice',
      durationMs: 1000,
      onPhaseChange: (p) => phases.push(p),
    });

    expect(outcome.ok).toBe(true);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(trackStop).toHaveBeenCalled();
    expect(playbackRates).toEqual([getVoiceMagicPreset('dragon').playbackRate]);
    expect(filterConfigs).toEqual([{ type: 'lowpass', freq: 950 }]);
    expect(closeCtx).toHaveBeenCalledTimes(1);
    expect(ctrl.hasEphemeralBuffer()).toBe(false);
    expect(phases).toEqual(['recording', 'playing', 'idle']);
  });

  it('plays pitch-shifted TTS fallback when requested and stays silent when preset is off', async () => {
    const speakFn = vi.fn(async () => undefined);
    const ctrl = new VoiceMagicController({ speakFn });

    await ctrl.playTtsEcho('three apples', 'off');
    expect(speakFn).not.toHaveBeenCalled();

    await ctrl.playTtsEcho('three apples', 'squirrel');
    expect(speakFn).toHaveBeenCalledWith('three apples', {
      pitch: getVoiceMagicPreset('squirrel').ttsPitch,
      rate: getVoiceMagicPreset('squirrel').ttsRate,
    });
  });
});
