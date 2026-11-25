import { describe, expect, it } from 'vitest';
import { TypedSpeechInput } from './typed-input';

describe('TypedSpeechInput', () => {
  it('resolves submitted text as a single high-confidence alternative', async () => {
    const input = new TypedSpeechInput();
    const promise = input.listen({ vocabulary: ['red', 'cat'] });
    expect(input.listening).toBe(true);

    input.submit('  a red cat  ');
    expect(input.listening).toBe(false);
    await expect(promise).resolves.toEqual({
      alternatives: [{ transcript: 'a red cat', confidence: 1 }],
    });
  });

  it('treats empty or whitespace-only submissions as silence', async () => {
    const input = new TypedSpeechInput();
    const promise = input.listen({});
    input.submit('   ');
    await expect(promise).resolves.toEqual({ alternatives: [] });
  });

  it('resolves as silence when aborted before or during listen', async () => {
    const input = new TypedSpeechInput();
    const preAborted = new AbortController();
    preAborted.abort();
    await expect(input.listen({}, preAborted.signal)).resolves.toEqual({ alternatives: [] });

    const ac = new AbortController();
    const pending = input.listen({}, ac.signal);
    expect(input.listening).toBe(true);
    ac.abort();
    expect(input.listening).toBe(false);
    await expect(pending).resolves.toEqual({ alternatives: [] });
  });
});
