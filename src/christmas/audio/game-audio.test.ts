import { describe, expect, it, vi } from 'vitest';
import { GameAudio, MAX_VOICES } from './game-audio';
import { findLineScore, midiToHz } from './song-melody';
import { findXmasLineScore } from './xmas-melody';

class Param {
  value = 1;
  cancelScheduledValues = vi.fn();
  setValueAtTime = vi.fn((value: number) => { this.value = value; });
  exponentialRampToValueAtTime = vi.fn();
  setTargetAtTime = vi.fn((value: number) => { this.value = value; });
}
class Node {
  outputs = new Set<Node>();
  gain = new Param();
  connect = vi.fn((output: Node) => { this.outputs.add(output); return output; });
  disconnect = vi.fn((output?: Node) => { if (output) this.outputs.delete(output); else this.outputs.clear(); });
}
class Oscillator extends Node {
  frequency = new Param();
  type = 'sine';
  onended?: () => void;
  start = vi.fn((_time?: number) => {});
  stop = vi.fn((_time?: number) => {});
}
class ConstantSource extends Node {
  offset = new Param();
  start = vi.fn();
  stop = vi.fn();
}
class Context {
  state = 'suspended';
  currentTime = 1;
  destination = new Node();
  gains: Node[] = [];
  oscillators: Oscillator[] = [];
  outputs: (Node & { stream: MediaStream })[] = [];
  sources: Node[] = [];
  constants: ConstantSource[] = [];
  resume = vi.fn(async () => { this.state = 'running'; });
  close = vi.fn(async () => { this.state = 'closed'; });
  createGain = vi.fn(() => { const node = new Node(); this.gains.push(node); return node; });
  createOscillator = vi.fn(() => { const node = new Oscillator(); this.oscillators.push(node); return node; });
  createConstantSource = vi.fn(() => { const node = new ConstantSource(); this.constants.push(node); return node; });
  createMediaStreamDestination = vi.fn(() => {
    const track = { stop: vi.fn(), kind: 'audio' };
    const node = Object.assign(new Node(), { stream: { getTracks: () => [track], getAudioTracks: () => [track] } as unknown as MediaStream });
    this.outputs.push(node);
    return node;
  });
  createMediaStreamSource = vi.fn((_stream: MediaStream) => { const node = new Node(); this.sources.push(node); return node; });
}

function fixture() {
  const context = new Context();
  const factory = vi.fn(() => context as unknown as AudioContext);
  return { context, factory, audio: new GameAudio(factory) };
}

describe('game audio bus', () => {
  it('keeps a silent recording clock running between effects, and stops it with the output', async () => {
    const f = fixture();
    await f.audio.unlock();
    expect(f.context.constants).toHaveLength(0);
    const capture = f.audio.capture()!;
    expect(f.context.constants).toHaveLength(1);
    const clock = f.context.constants[0];
    expect(clock.offset.value).toBe(0);
    expect(clock.start).toHaveBeenCalledOnce();
    expect(clock.outputs).toEqual(new Set([f.context.outputs[0]]));
    capture.dispose();
    capture.dispose();
    expect(clock.stop).toHaveBeenCalledOnce();
    expect(clock.outputs.size).toBe(0);
  });

  it('does not initialize audio or capture before a gesture and explicit recording request', async () => {
    const f = fixture();
    f.audio.play('shot');
    expect(f.audio.capture()).toBeUndefined();
    expect(f.factory).not.toHaveBeenCalled();
    expect(await f.audio.unlock()).toBe(true);
    expect(f.context.createMediaStreamDestination).not.toHaveBeenCalled();
    expect(f.context.gains[0].outputs.has(f.context.destination)).toBe(true);
  });

  it('falls back silently when Web Audio initialization or resumption fails', async () => {
    const missing = new GameAudio(() => { throw Error('unsupported'); });
    expect(await missing.unlock()).toBe(false);
    expect(() => missing.play('shot')).not.toThrow();
    const f = fixture();
    f.context.resume.mockRejectedValue(Error('blocked'));
    expect(await f.audio.unlock()).toBe(false);
    expect(f.audio.capture()).toBeUndefined();
    f.audio.play('shot');
    expect(f.context.oscillators).toHaveLength(0);
  });

  it('synthesizes bounded short effects and releases ended nodes', async () => {
    const f = fixture();
    await f.audio.unlock();
    f.audio.play('towerBuilt');
    const oscillator = f.context.oscillators[0];
    expect(oscillator.start).toHaveBeenCalledOnce();
    expect(oscillator.stop.mock.calls[0][0]).toBeLessThanOrEqual(2);
    oscillator.onended?.();
    expect(oscillator.outputs.size).toBe(0);
    expect(f.context.gains[1].outputs.size).toBe(0);
  });

  it('mutes existing and future effects while voice listening, without overriding the manual mute', async () => {
    const f = fixture();
    await f.audio.unlock();
    f.audio.play('shot');
    f.audio.setDucked(true);
    expect(f.context.gains[0].gain.value).toBe(0);
    f.audio.play('shot');
    expect(f.context.oscillators).toHaveLength(1);
    f.audio.setMuted(true);
    f.audio.setDucked(false);
    expect(f.context.gains[0].gain.value).toBe(0);
    f.audio.setMuted(false);
    expect(f.context.gains[0].gain.value).toBeGreaterThan(0);
  });

  it('pauses active voices immediately and remains quiet until resumed', async () => {
    const f = fixture();
    await f.audio.unlock();
    f.audio.play('shot');
    f.audio.pause();
    expect(f.context.oscillators[0].outputs.size).toBe(0);
    f.audio.play('shot');
    expect(f.context.oscillators).toHaveLength(1);
    f.audio.resume();
    f.audio.play('shot');
    expect(f.context.oscillators).toHaveLength(2);
  });

  it('limits concurrent voices even when ended events never arrive', async () => {
    const f = fixture();
    await f.audio.unlock();
    for (let i = 0; i < MAX_VOICES + 8; i++) f.audio.play('shot');
    expect(f.context.oscillators.filter((node) => node.outputs.size > 0)).toHaveLength(MAX_VOICES);
    f.audio.close();
    expect(f.context.oscillators.every((node) => node.outputs.size === 0)).toBe(true);
  });

  it('routes the borrowed microphone only to recording, not speakers, and disposes only its output', async () => {
    const f = fixture();
    await f.audio.unlock();
    const microphone = {} as MediaStream;
    const capture = f.audio.capture(microphone)!;
    const output = f.context.outputs[0];
    expect(capture.stream).toBe(output.stream);
    expect(f.context.gains[0].outputs.has(output)).toBe(true);
    expect(f.context.sources[0].outputs).toEqual(new Set([output]));
    capture.dispose();
    capture.dispose();
    expect(output.stream.getTracks()[0].stop).toHaveBeenCalledOnce();
    expect(f.context.sources[0].outputs.size).toBe(0);
    expect(f.context.gains[0].outputs).toEqual(new Set([f.context.destination]));
    expect(f.context.close).not.toHaveBeenCalled();
    f.audio.play('shot');
    expect(f.context.oscillators).toHaveLength(1);
  });

  it('cleans partially created recording output if microphone graph connection fails', async () => {
    const f = fixture();
    await f.audio.unlock();
    f.context.createMediaStreamSource.mockImplementation(() => { throw Error('bad stream'); });
    expect(() => f.audio.capture({} as MediaStream)).toThrow();
    expect(f.context.outputs[0].stream.getTracks()[0].stop).toHaveBeenCalledOnce();
    expect(f.context.gains[0].outputs).toEqual(new Set([f.context.destination]));
  });

  it('closes all outputs and ignores a late resume after close', async () => {
    const f = fixture();
    await f.audio.unlock();
    const capture = f.audio.capture()!;
    let finish!: () => void;
    f.context.resume.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const unlock = f.audio.unlock();
    f.audio.close();
    finish();
    expect(await unlock).toBe(false);
    expect(f.audio.ready).toBe(false);
    capture.dispose();
    expect(capture.stream.getTracks()[0].stop).toHaveBeenCalledOnce();
    expect(f.context.close).toHaveBeenCalledOnce();
  });

  it('schedules the exact musical pitches of a song line and cleans up on stop', async () => {
    const f = fixture();
    await f.audio.unlock();
    const score = findLineScore('Twinkle, twinkle, little star')!;
    const stop = f.audio.singLine(score, 0.85);
    expect(stop).toBeTypeOf('function');
    expect(f.context.oscillators).toHaveLength(score.notes.length);
    const frequencies = f.context.oscillators.map((osc) => osc.frequency.value);
    expect(frequencies.map((hz) => Math.round(hz))).toEqual(
      score.notes.map((note) => Math.round(midiToHz(note.midi))),
    );
    stop?.();
    expect(f.context.oscillators.every((node) => node.outputs.size === 0)).toBe(true);
  });

  it('plays ascending festive jingleChime combos and respects silent state', async () => {
    const f = fixture();
    await f.audio.unlock();
    f.audio.playXmas('jingleChime', 0);
    f.audio.playXmas('jingleChime', 3);
    expect(f.context.oscillators.length).toBe(6);
    expect(f.context.oscillators[3].frequency.value).toBeGreaterThan(f.context.oscillators[0].frequency.value);

    f.audio.setMuted(true);
    const before = f.context.oscillators.length;
    f.audio.playXmas('fanfare');
    expect(f.context.oscillators.length).toBe(before);
  });

  it('schedules glockenspiel Christmas melody with chords and stops cleanly', async () => {
    const f = fixture();
    await f.audio.unlock();
    const score = findXmasLineScore('Jingle bells, jingle bells')!;
    const stop = f.audio.playXmasMelody(score, 0.85);
    expect(stop).toBeTypeOf('function');
    expect(f.context.oscillators.length).toBeGreaterThan(score.notes.length);
    stop?.();
    expect(f.context.oscillators.every((node) => node.outputs.size === 0)).toBe(true);
  });

  it('schedules real Christmas neural track melody frequencies with singXmasLine and cleans up on stop', async () => {
    const f = fixture();
    await f.audio.unlock();
    const score = findXmasLineScore('We wish you a Merry Christmas', 'wish:2')!;
    const stop = f.audio.singXmasLine(score, 0.85);
    expect(stop).toBeTypeOf('function');
    expect(f.context.oscillators).toHaveLength(score.notes.length);
    expect(f.context.oscillators.map((osc) => Math.round(osc.frequency.value))).toEqual(
      score.notes.map((note) => Math.round(midiToHz(note.midi))),
    );
    stop?.();
    expect(f.context.oscillators.every((node) => node.outputs.size === 0)).toBe(true);
  });
});
