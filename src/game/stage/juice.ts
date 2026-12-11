/**
 * [INPUT]: 依赖外部时间步进 dtSec 与 reducedMotion 无障碍标志
 * [OUTPUT]: 导出 EntityJuiceState、StageJuiceController 与 createStageJuice 工厂
 * [POS]: src/game/stage 的柔和手感与弹性动效控制器，为角色挤压拉伸、开心弹跳与搞笑摇摆提供儿童友好动画
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export interface EntityJuiceTransform {
  readonly offsetX: number;
  readonly offsetY: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly rotationRad: number;
}

interface ActiveImpulse {
  kind: 'bounce' | 'wobble' | 'squash';
  elapsed: number;
  duration: number;
  strength: number;
}

export interface StageJuiceController {
  setReducedMotion(enabled: boolean): void;
  isReducedMotion(): boolean;
  triggerBounce(entityId: string, strength?: number, durationSec?: number): void;
  triggerWobble(entityId: string, strength?: number, durationSec?: number): void;
  triggerSquash(entityId: string, strength?: number, durationSec?: number): void;
  triggerWarmFlash(alpha?: number, durationSec?: number): void;
  step(dtSec: number): void;
  getTransform(entityId: string, phaseOffset?: number): EntityJuiceTransform;
  getWarmFlashAlpha(): number;
  reset(): void;
}

export function createStageJuice(initialReducedMotion = false): StageJuiceController {
  let reducedMotion = initialReducedMotion;
  let clockSec = 0;
  let flashElapsed = 0;
  let flashDuration = 0;
  let flashPeakAlpha = 0;
  const impulses = new Map<string, ActiveImpulse>();

  function motionScale(): number {
    return reducedMotion ? 0.3 : 1;
  }

  function triggerBounce(entityId: string, strength = 1, durationSec = 0.56): void {
    impulses.set(entityId, {
      kind: 'bounce',
      elapsed: 0,
      duration: Math.max(0.15, durationSec),
      strength,
    });
  }

  function triggerWobble(entityId: string, strength = 1, durationSec = 0.62): void {
    impulses.set(entityId, {
      kind: 'wobble',
      elapsed: 0,
      duration: Math.max(0.15, durationSec),
      strength,
    });
  }

  function triggerSquash(entityId: string, strength = 1, durationSec = 0.36): void {
    impulses.set(entityId, {
      kind: 'squash',
      elapsed: 0,
      duration: Math.max(0.12, durationSec),
      strength,
    });
  }

  function triggerWarmFlash(alpha = 0.24, durationSec = 0.45): void {
    flashPeakAlpha = Math.min(reducedMotion ? 0.1 : 0.32, Math.max(0, alpha));
    flashDuration = Math.max(0.1, durationSec);
    flashElapsed = 0;
  }

  function step(dtSec: number): void {
    const dt = Math.max(0, Math.min(0.25, dtSec));
    clockSec += dt;

    if (flashDuration > 0) {
      flashElapsed += dt;
      if (flashElapsed >= flashDuration) {
        flashDuration = 0;
        flashPeakAlpha = 0;
      }
    }

    for (const [id, imp] of impulses.entries()) {
      imp.elapsed += dt;
      if (imp.elapsed >= imp.duration) {
        impulses.delete(id);
      }
    }
  }

  function getTransform(entityId: string, phaseOffset = 0): EntityJuiceTransform {
    const ms = motionScale();
    const breath = Math.sin(clockSec * 2.4 + phaseOffset);
    let offsetX = 0;
    let offsetY = breath * 1.4 * ms;
    let scaleX = 1 - breath * 0.014 * ms;
    let scaleY = 1 + breath * 0.018 * ms;
    let rotationRad = 0;

    const imp = impulses.get(entityId);
    if (imp) {
      const p = Math.max(0, Math.min(1, imp.elapsed / imp.duration));
      const decay = 1 - p;
      const amp = imp.strength * ms;

      if (imp.kind === 'bounce') {
        const arc = Math.abs(Math.sin(p * Math.PI * 2)) * decay;
        offsetY -= arc * 22 * amp;
        scaleY += (arc * 0.12 - (1 - arc) * 0.04 * decay) * amp;
        scaleX -= (arc * 0.09 - (1 - arc) * 0.03 * decay) * amp;
      } else if (imp.kind === 'wobble') {
        const wave = Math.sin(p * Math.PI * 5) * decay;
        rotationRad += wave * 0.16 * amp;
        offsetX += wave * 5 * amp;
        scaleX += Math.abs(wave) * 0.04 * amp;
      } else if (imp.kind === 'squash') {
        const spring = Math.sin(p * Math.PI * 2.5) * decay;
        scaleX += spring * 0.16 * amp;
        scaleY -= spring * 0.14 * amp;
      }
    }

    return { offsetX, offsetY, scaleX, scaleY, rotationRad };
  }

  function getWarmFlashAlpha(): number {
    if (flashDuration <= 0 || flashPeakAlpha <= 0) return 0;
    const p = Math.max(0, Math.min(1, flashElapsed / flashDuration));
    return flashPeakAlpha * (1 - p) * (1 - p);
  }

  function reset(): void {
    impulses.clear();
    flashDuration = 0;
    flashPeakAlpha = 0;
    flashElapsed = 0;
  }

  return {
    setReducedMotion: (enabled: boolean) => {
      reducedMotion = enabled;
    },
    isReducedMotion: () => reducedMotion,
    triggerBounce,
    triggerWobble,
    triggerSquash,
    triggerWarmFlash,
    step,
    getTransform,
    getWarmFlashAlpha,
    reset,
  };
}
