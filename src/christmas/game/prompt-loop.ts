import type { Heard, SpeechInput } from '../speech/speech-input';
import type { PromptEvent, PromptItem, PromptSim } from '../xmas/prompt-sim';

/** 编排圣诞提示类关卡的提问、示范与跟读回合，规则判定由 PromptSim 决定。 */
export interface PromptTurnPorts {
  input: SpeechInput;
  say(text: string, lang: string | undefined, signal: AbortSignal): Promise<string | undefined>;
  demo(text: string, rate: number, sung: boolean, signal: AbortSignal): Promise<string | undefined>;
  wait(signal: AbortSignal): Promise<void>;
  state(state: 'cue' | 'demo' | 'listen' | 'feedback', item: PromptItem): void;
  heard(item: PromptItem, heard: Heard): void;
  events(events: PromptEvent[], item: PromptItem): void;
  recover(error: string, signal: AbortSignal): Promise<void>;
  afterSuccess?(item: PromptItem, signal: AbortSignal): Promise<void>;
}

export async function runPromptTurns(sim: PromptSim, ports: PromptTurnPorts, signal: AbortSignal): Promise<void> {
  const active = () => !signal.aborted && !sim.ended;
  while (active()) {
    const item = sim.current;
    const plan = sim.plan();
    if (plan.cue) {
      ports.state('cue', item);
      await ports.say(plan.cue.text, plan.cue.lang, signal);
      if (!active()) return;
    }
    if (plan.demo) {
      ports.state('demo', item);
      await ports.demo(plan.demo.text, plan.demo.rate, plan.demo.sung, signal);
      if (!active()) return;
    }
    ports.state('listen', item);
    const heard = await ports.input.listen(item.target, signal);
    if (!active()) return;
    if (heard.error) {
      await ports.recover(heard.error, signal);
      continue;
    }
    ports.state('feedback', item);
    ports.heard(item, heard);
    const events = sim.judge(heard.verdict);
    ports.events(events, item);
    if (events.some((e) => e.type === 'success') && ports.afterSuccess && !signal.aborted) {
      await ports.afterSuccess(item, signal);
    }
    if (active()) await ports.wait(signal);
  }
}
