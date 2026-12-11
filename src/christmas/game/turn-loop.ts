import type { CurrentLine, LevelSim, SimEvent } from '../level/sim';
import type { Heard, SpeechInput } from '../speech/speech-input';

/** 只编排示范和输入，所有判定后的规则仍由 LevelSim 决定。 */
export interface TurnPorts {
  input: SpeechInput;
  speak(text: string, rate: number, signal: AbortSignal): Promise<string | undefined>;
  wait(signal: AbortSignal): Promise<void>;
  state(state: 'demo' | 'listen' | 'feedback', line: CurrentLine): void;
  heard(line: CurrentLine, heard: Heard): void;
  events(events: SimEvent[]): void;
  recover(error: string, signal: AbortSignal): Promise<void>;
}

export async function runTurns(sim: LevelSim, ports: TurnPorts, signal: AbortSignal): Promise<void> {
  const active = () => !signal.aborted && !sim.ended;
  while (active()) {
    const line = sim.currentLine;
    ports.state('demo', line);
    await ports.speak(line.text, sim.phase === 'correcting' ? 0.65 : 0.85, signal);
    if (!active()) return;
    ports.state('listen', line);
    const heard = await ports.input.listen(line.text, signal);
    if (!active()) return;
    if (heard.error) {
      await ports.recover(heard.error, signal);
      continue;
    }
    ports.state('feedback', line);
    ports.heard(line, heard);
    ports.events(sim.judge(heard.verdict));
    if (active()) await ports.wait(signal);
  }
}

export function waitForFeedback(signal: AbortSignal, milliseconds = 700): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, milliseconds);
    if (signal.aborted) finish();
    else signal.addEventListener('abort', finish, { once: true });
  });
}
