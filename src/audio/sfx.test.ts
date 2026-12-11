import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  disposeSfxAudio,
  getSfxState,
  isSfxEnabled,
  MAX_ACTIVE_VOICES,
  MAX_SFX_GAIN,
  playFunnyBoing,
  playHintChime,
  playMicStart,
  playQuestFanfare,
  playSproutBloom,
  setSfxEnabled,
} from './sfx';

interface FakeOscillator {
  type: OscillatorType;
  frequency: {
    setValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  onended: (() => void) | null;
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  currentTime = 1;
  state: AudioContextState = 'running';
  destination = {};
  oscillators: FakeOscillator[] = [];
  compressorCreated = false;
  closed = false;

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  createGain() {
    return {
      gain: {
        value: 1,
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
        setTargetAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
  }

  createDynamicsCompressor() {
    this.compressorCreated = true;
    return {
      threshold: { value: 0 },
      knee: { value: 0 },
      ratio: { value: 1 },
      attack: { value: 0 },
      release: { value: 0 },
      connect: vi.fn(),
    };
  }

  createOscillator() {
    const osc: FakeOscillator = {
      type: 'sine',
      frequency: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      onended: null,
    };
    this.oscillators.push(osc);
    return osc;
  }

  resume = vi.fn().mockResolvedValue(undefined);
  close = vi.fn().mockImplementation(async () => {
    this.closed = true;
  });
}

describe('Singleton WebAudio SFX Bus', () => {
  beforeEach(() => {
    FakeAudioContext.instances = [];
    vi.stubGlobal('window', {
      AudioContext: FakeAudioContext,
      location: { search: '' },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    setSfxEnabled(true);
    disposeSfxAudio();
  });

  afterEach(() => {
    disposeSfxAudio();
    vi.unstubAllGlobals();
  });

  it('reuses a single AudioContext with a DynamicsCompressor across multiple cues', () => {
    playSproutBloom();
    playFunnyBoing();
    playHintChime();
    playQuestFanfare();
    playMicStart();

    expect(FakeAudioContext.instances).toHaveLength(1);
    const ctx = FakeAudioContext.instances[0];
    expect(ctx.compressorCreated).toBe(true);
    expect(ctx.closed).toBe(false);
    expect(getSfxState().hasContext).toBe(true);
    expect(MAX_SFX_GAIN).toBeLessThanOrEqual(0.18);
  });

  it('throttles rapid identical cues and releases voices onended', () => {
    playSproutBloom();
    const ctx = FakeAudioContext.instances[0];
    const firstCount = ctx.oscillators.length;
    expect(firstCount).toBe(3);
    expect(getSfxState().activeVoices).toBe(3);

    // Immediate repeat within rate-limit window is dropped.
    playSproutBloom();
    expect(ctx.oscillators.length).toBe(firstCount);

    for (const osc of ctx.oscillators) {
      osc.onended?.();
    }
    expect(getSfxState().activeVoices).toBe(0);
  });

  it('honors mute toggle and ?mute=1 query flag without spawning oscillators', () => {
    setSfxEnabled(false);
    expect(isSfxEnabled()).toBe(false);
    playSproutBloom();
    expect(FakeAudioContext.instances).toHaveLength(0);

    setSfxEnabled(true);
    vi.stubGlobal('window', {
      AudioContext: FakeAudioContext,
      location: { search: '?mute=1' },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    expect(isSfxEnabled()).toBe(false);
    playQuestFanfare();
    expect(FakeAudioContext.instances).toHaveLength(0);
    expect(MAX_ACTIVE_VOICES).toBeGreaterThanOrEqual(8);
  });
});
