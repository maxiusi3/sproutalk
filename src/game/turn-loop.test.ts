import { describe, expect, it, vi } from 'vitest';
import { CATALOG } from '../content/catalog';
import { LEVELS } from '../content/levels';
import { LevelSim } from '../level/sim';
import { fakeJudgement, KeyboardSpeechInput } from '../speech/keyboard-input';
import { runTurns, type TurnPorts } from './turn-loop';

function setup() {
  const sim = new LevelSim(LEVELS[0], CATALOG);
  const controller = new AbortController();
  const input = new KeyboardSpeechInput(new EventTarget());
  const ports: TurnPorts = {
    input, speak: vi.fn(async () => undefined), wait: async () => undefined,
    state: vi.fn(), heard: vi.fn(), events: vi.fn(),
    recover: vi.fn(async () => { controller.abort(); }),
  };
  return { sim, controller, input, ports };
}

describe('follow-along lifecycle', () => {
  it('does not turn an aborted listen into a silence judgement', async () => {
    const { sim, controller, input, ports } = setup();
    const running = runTurns(sim, ports, controller.signal);
    await vi.waitFor(() => expect(input.listening).toBe(true));
    controller.abort();
    await running;
    expect(sim.stats.silence).toBe(0);
    expect(ports.events).not.toHaveBeenCalled();
  });

  it('does not listen after the scene exits during demonstration', async () => {
    const { sim, controller, input, ports } = setup();
    ports.speak = async () => { controller.abort(); return undefined; };
    await runTurns(sim, ports, controller.signal);
    expect(input.listening).toBe(false);
  });

  it('shows matched words for the heard line before moving on', async () => {
    const { sim, controller, ports } = setup();
    const line = sim.currentLine;
    ports.input = { listen: async (target) => fakeJudgement(target, 'partial') };
    ports.wait = async () => { controller.abort(); };
    await runTurns(sim, ports, controller.signal);
    expect(ports.heard).toHaveBeenCalledWith(line, fakeJudgement(line.text, 'partial'));
    expect(sim.stats.partial).toBe(1);
    expect(sim.currentLine.index).toBe(1);
  });

  it('uses slow demonstration in correction and delegates rules to LevelSim', async () => {
    const { sim, controller, ports } = setup();
    sim.judge('miss'); sim.judge('miss'); sim.judge('miss');
    ports.input = { listen: async (target) => fakeJudgement(target, 'hit') };
    ports.wait = async () => { controller.abort(); };
    await runTurns(sim, ports, controller.signal);
    expect(ports.speak).toHaveBeenCalledWith(CATALOG.songs.twinkle.lines[0], 0.65, controller.signal);
    expect(sim.phase).toBe('playing');
  });

  it('waits for explicit recovery on service errors without applying a verdict', async () => {
    const { sim, controller, ports } = setup();
    ports.input = { listen: async (target) => ({ ...fakeJudgement(target, 'miss'), error: 'network' }) };
    await runTurns(sim, ports, controller.signal);
    expect(ports.recover).toHaveBeenCalledWith('network', controller.signal);
    expect(sim.lives).toBe(5);
    expect(sim.stats.miss).toBe(0);
  });

  it('does not judge or restart listening after the simulation ends', async () => {
    const { sim, controller, ports } = setup();
    ports.input = { listen: async (target) => { sim.advance(200); return fakeJudgement(target, 'hit'); } };
    await runTurns(sim, ports, controller.signal);
    expect(sim.phase).toBe('lost');
    expect(sim.stats.hit).toBe(0);
  });
});
