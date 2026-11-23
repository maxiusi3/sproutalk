import { GameAudio } from '../audio/game-audio';

export const gameAudio = new GameAudio();

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => gameAudio.close());
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.hidden) gameAudio.pause(); });
}

export function soundControl(signal: AbortSignal): HTMLButtonElement {
  const control = document.createElement('button');
  control.id = 'sound-control';
  const refresh = () => {
    control.textContent = gameAudio.muted ? '音效：关闭' : gameAudio.ready ? '音效：开启' : '音效：未就绪';
    control.setAttribute('aria-pressed', String(gameAudio.ready && !gameAudio.muted));
  };
  control.onclick = async () => {
    if (gameAudio.ready && !gameAudio.muted) gameAudio.setMuted(true);
    else { gameAudio.setMuted(false); await gameAudio.unlock(); }
    if (!signal.aborted) refresh();
  };
  const remove = () => { control.remove(); signal.removeEventListener('abort', remove); };
  signal.addEventListener('abort', remove, { once: true });
  refresh();
  if (!signal.aborted) document.body.append(control);
  return control;
}
