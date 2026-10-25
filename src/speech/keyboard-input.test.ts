import { describe, expect, it } from 'vitest';
import { DEFAULT_OPTIONS, judge, type Verdict } from '../judge/judge';
import { fakeJudgement, KeyboardSpeechInput } from './keyboard-input';

const LINE = 'Five little pumpkins sitting on a gate';

describe('KeyboardSpeechInput', () => {
  it('resolves the pending listen with the pressed verdict', async () => {
    const input = new KeyboardSpeechInput(new EventTarget());
    const heard = input.listen(LINE);
    expect(input.listening).toBe(true);
    input.press('partial');
    expect((await heard).verdict).toBe('partial');
    expect(input.listening).toBe(false);
  });

  it('maps number keys to verdicts', async () => {
    const keys = new EventTarget();
    const input = new KeyboardSpeechInput(keys);
    const heard = input.listen(LINE);
    keys.dispatchEvent(Object.assign(new Event('keydown'), { key: '3' }));
    expect((await heard).verdict).toBe('miss');
  });

  it('ends as silence when aborted', async () => {
    const input = new KeyboardSpeechInput(new EventTarget());
    const controller = new AbortController();
    const heard = input.listen(LINE, controller.signal);
    controller.abort();
    expect((await heard).verdict).toBe('silence');

    expect((await input.listen(LINE, controller.signal)).verdict).toBe('silence');
  });

  it('ends an earlier listen as silence when a new one starts', async () => {
    const input = new KeyboardSpeechInput(new EventTarget());
    const first = input.listen(LINE);
    const second = input.listen(LINE);
    input.press('hit');
    expect((await first).verdict).toBe('silence');
    expect((await second).verdict).toBe('hit');
  });
});

describe('fakeJudgement', () => {
  it('produces coverage that the real judge thresholds classify the same way', () => {
    // 单个词的目标不存在部分命中，所以这里只用多词歌句。
    for (const line of [LINE, 'With a moo moo here', 'Twinkle, twinkle, little star']) {
      for (const verdict of ['hit', 'partial', 'miss'] as Verdict[]) {
        const fake = fakeJudgement(line, verdict);
        expect(fake.verdict).toBe(verdict);
        expect(judge(line, fake.heard).verdict, `${line} / ${verdict}`).toBe(verdict);
        expect(fake.coverage).toBe(judge(line, fake.heard).coverage);
      }
      expect(fakeJudgement(line, 'silence')).toMatchObject({ verdict: 'silence', heard: '', coverage: 0 });
    }
    expect(DEFAULT_OPTIONS.partial).toBeLessThanOrEqual(0.5);
  });
});
