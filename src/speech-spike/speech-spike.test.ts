import { describe, expect, it } from 'vitest';
import { evaluateSpikeAttempt, SPIKE_PROMPTS } from './prompts';
import { buildSpikeMarkdownReport, computeSpikeStats, type SpikeEnvironmentInfo } from './report';

const MOCK_ENV: SpikeEnvironmentInfo = {
  userAgent: 'iPadOS Safari Mock',
  isIos: true,
  isSafari: true,
  isWeChat: false,
  isSecureContext: true,
  speechSupport: 'webkit',
  recordingTypes: ['video/mp4'],
  canCaptureCanvas: true,
  canWebShare: true,
};

describe('speech-spike prompts & report', () => {
  it('evaluates all 16 representative prompts cleanly with exact transcripts', () => {
    expect(SPIKE_PROMPTS).toHaveLength(16);

    const results = SPIKE_PROMPTS.map((prompt) =>
      evaluateSpikeAttempt(prompt, [{ transcript: prompt.promptText, confidence: 0.92 }], {
        firstResult: 450,
        end: 780,
      }),
    );

    for (const res of results) {
      expect(res.passed, `Expected ${res.prompt.id} ("${res.prompt.promptText}") to pass`).toBe(true);
    }

    const stats = computeSpikeStats(results, SPIKE_PROMPTS.length);
    expect(stats.completed).toBe(16);
    expect(stats.passedCount).toBe(16);
    expect(stats.understandingRate).toBe(1);
    expect(stats.slotRecallRate).toBe(1);
    expect(stats.meetsTarget85).toBe(true);
    expect(stats.avgFirstResultMs).toBe(450);
    expect(stats.avgEndMs).toBe(780);
  });

  it('tracks partial slot recall and empty/error recognition attempts', () => {
    const first = SPIKE_PROMPTS[0];
    const partial = evaluateSpikeAttempt(first, [{ transcript: 'red cat', confidence: 0.8 }]);
    expect(partial.passed).toBe(false);
    expect(partial.matchedSlotCount).toBe(2);
    expect(partial.expectedSlotCount).toBe(3);

    const failed = evaluateSpikeAttempt(first, [], {}, { error: 'network' });
    expect(failed.passed).toBe(false);
    expect(failed.error).toBe('network');

    const stats = computeSpikeStats([partial, failed], SPIKE_PROMPTS.length);
    expect(stats.understandingRate).toBe(0);
    expect(stats.meetsTarget85).toBe(false);
    expect(stats.slotRecallRate).toBeCloseTo(2 / 6);
  });

  it('generates a Markdown report covering all 5 spike questions', () => {
    const r0 = evaluateSpikeAttempt(SPIKE_PROMPTS[0], [
      { transcript: SPIKE_PROMPTS[0].promptText, confidence: 0.9 },
      { transcript: 'a small red hat', confidence: 0.5 },
    ], { firstResult: 500, end: 820 });

    const md = buildSpikeMarkdownReport({
      environment: MOCK_ENV,
      results: [r0],
      totalPrompts: SPIKE_PROMPTS.length,
      audio: {
        ttsDuckedVolume: 'yes',
        routedToEarpiece: 'no',
        recoveredAfterStop: 'yes',
        notes: 'TTS audible',
      },
      recording: {
        tested: true,
        mimeType: 'video/mp4',
        sizeBytes: 123456,
        shareOutcome: 'success',
        notes: 'Saved to Photos',
      },
      wechatNotes: 'Banner guides user to Safari',
    });

    expect(md).toContain('# iPad Safari 语音识别与录屏实测报告');
    expect(md).toContain('端到端理解通过率：100%');
    expect(md).toContain('laf_1');
    expect(md).toContain('video/mp4');
    expect(md).toContain('Banner guides user to Safari');
  });
});
