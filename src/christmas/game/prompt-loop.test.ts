import { describe, expect, it, vi } from 'vitest';
import { fakeJudgement, KeyboardSpeechInput } from '../speech/keyboard-input';
import { PromptSim, type PromptLevel } from '../xmas/prompt-sim';
import { runPromptTurns, type PromptTurnPorts } from './prompt-loop';

const LEVEL: PromptLevel = {
  id: 901,
  kind: 'gifts',
  title: 'gifts test',
  lives: 5,
  missCostsLife: true,
  missAdvances: false,
  prompts: [
    { cue: { text: 'I want a teddy bear!' }, target: 'teddy bear', emoji: '🧸', demo: 'never' },
    { cue: { text: '红色彩球', lang: 'zh-CN' }, target: 'red ball', emoji: '🔴', demo: 'first' },
  ],
};

function setup(level: PromptLevel = LEVEL) {
  const sim = new PromptSim(level);
  const controller = new AbortController();
  const input = new KeyboardSpeechInput(new EventTarget());
  const ports: PromptTurnPorts = {
    input,
    say: vi.fn(async () => undefined),
    demo: vi.fn(async () => undefined),
    wait: async () => undefined,
    state: vi.fn(),
    heard: vi.fn(),
    events: vi.fn(),
    recover: vi.fn(async () => { controller.abort(); }),
  };
  return { sim, controller, input, ports };
}

describe('prompt turn loop', () => {
  it('speaks cue, skips demo when demo=never, and calls afterSuccess on hit', async () => {
    const { sim, controller, ports } = setup();
    ports.input = { listen: async (target) => fakeJudgement(target, 'hit') };
    ports.afterSuccess = vi.fn(async () => undefined);
    await runPromptTurns(sim, ports, controller.signal);
    expect(ports.say).toHaveBeenNthCalledWith(1, 'I want a teddy bear!', undefined, controller.signal);
    expect(ports.say).toHaveBeenNthCalledWith(2, '红色彩球', 'zh-CN', controller.signal);
    expect(ports.demo).toHaveBeenCalledTimes(1);
    expect(ports.demo).toHaveBeenCalledWith('red ball', 0.85, false, controller.signal);
    expect(ports.afterSuccess).toHaveBeenCalledTimes(2);
    expect(sim.phase).toBe('won');
  });

  it('does not turn an aborted listen into a silence judgement', async () => {
    const { sim, controller, input, ports } = setup();
    const running = runPromptTurns(sim, ports, controller.signal);
    await vi.waitFor(() => expect(input.listening).toBe(true));
    controller.abort();
    await running;
    expect(sim.stats.silence).toBe(0);
    expect(ports.events).not.toHaveBeenCalled();
  });

  it('recovers on speech error without applying a verdict', async () => {
    const { sim, controller, ports } = setup();
    ports.input = { listen: async (target) => ({ ...fakeJudgement(target, 'miss'), error: 'network' }) };
    await runPromptTurns(sim, ports, controller.signal);
    expect(ports.recover).toHaveBeenCalledWith('network', controller.signal);
    expect(sim.lives).toBe(5);
    expect(sim.stats.miss).toBe(0);
  });

  it('uses slow demo during correction', async () => {
    const { sim, controller, ports } = setup();
    sim.judge('miss');
    sim.judge('miss');
    sim.judge('miss');
    ports.input = { listen: async (target) => fakeJudgement(target, 'hit') };
    ports.wait = async () => { controller.abort(); };
    await runPromptTurns(sim, ports, controller.signal);
    expect(ports.demo).toHaveBeenCalledWith('teddy bear', 0.65, false, controller.signal);
  });
});
