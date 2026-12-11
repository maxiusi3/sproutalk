/**
 * [INPUT]: 依赖外部画布尺寸、天气模式与粒子爆发调用；纯模拟步进无 DOM 依赖
 * [OUTPUT]: 导出 WeatherMode、StageFxPool 与 createStageFxPool 零分配粒子/光环/天气特效池
 * [POS]: src/game/stage 的对象池特效系统，负责花瓣、星光、魔法大锅气泡、雨雪与光环渲染
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export type WeatherMode = 'none' | 'rain' | 'snow';

type ParticleShape = 'petal' | 'sparkle' | 'bubble' | 'smoke' | 'rain' | 'snow' | 'mote';

interface ParticleSlot {
  active: boolean;
  shape: ParticleShape;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  life: number;
  gravity: number;
  angle: number;
  spin: number;
  color: string;
  alpha: number;
}

interface RingSlot {
  active: boolean;
  x: number;
  y: number;
  startR: number;
  endR: number;
  age: number;
  life: number;
  color: string;
}

export interface StageFxPool {
  setReducedMotion(enabled: boolean): void;
  setWeather(mode: WeatherMode): void;
  emitSparkles(x: number, y: number, color: string, count?: number): void;
  emitPetals(width: number, height: number, count?: number): void;
  emitCauldron(x: number, y: number, effect: string): void;
  emitDragonPuff(x: number, y: number): void;
  emitRing(x: number, y: number, color: string, endRadius?: number): void;
  seedAmbientMotes(width: number, height: number): void;
  step(dtSec: number, width: number, height: number): void;
  render(ctx: CanvasRenderingContext2D): void;
  activeCount(): number;
  clear(): void;
}

function makePrng(seed = 20261211): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function createStageFxPool(maxParticles = 140, maxRings = 12): StageFxPool {
  const rand = makePrng();
  let reducedMotion = false;
  let weather: WeatherMode = 'none';
  let weatherSpawnAccum = 0;

  const particles: ParticleSlot[] = Array.from({ length: maxParticles }, () => ({
    active: false,
    shape: 'sparkle',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 4,
    age: 0,
    life: 1,
    gravity: 0,
    angle: 0,
    spin: 0,
    color: '#ffd166',
    alpha: 1,
  }));

  const rings: RingSlot[] = Array.from({ length: maxRings }, () => ({
    active: false,
    x: 0,
    y: 0,
    startR: 8,
    endR: 48,
    age: 0,
    life: 0.5,
    color: '#ffd166',
  }));

  let pCursor = 0;
  let rCursor = 0;

  function densityScale(): number {
    return reducedMotion ? 0.45 : 1;
  }

  function spawnParticle(init: Omit<ParticleSlot, 'active' | 'age'>): void {
    const slot = particles[pCursor];
    pCursor = (pCursor + 1) % particles.length;
    slot.active = true;
    slot.age = 0;
    slot.shape = init.shape;
    slot.x = init.x;
    slot.y = init.y;
    slot.vx = init.vx;
    slot.vy = init.vy;
    slot.size = init.size;
    slot.life = Math.max(0.1, init.life);
    slot.gravity = init.gravity;
    slot.angle = init.angle;
    slot.spin = init.spin;
    slot.color = init.color;
    slot.alpha = init.alpha;
  }

  function emitRing(x: number, y: number, color: string, endRadius = 56): void {
    const slot = rings[rCursor];
    rCursor = (rCursor + 1) % rings.length;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.startR = 10;
    slot.endR = endRadius;
    slot.age = 0;
    slot.life = 0.55;
    slot.color = color;
  }

  function emitSparkles(x: number, y: number, color: string, count = 12): void {
    const n = Math.max(4, Math.round(count * densityScale()));
    for (let i = 0; i < n; i += 1) {
      const a = (Math.PI * 2 * i) / n + (rand() - 0.5) * 0.35;
      const spd = 46 + rand() * 68;
      spawnParticle({
        shape: 'sparkle',
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 28,
        size: 7 + rand() * 5,
        life: 0.72 + rand() * 0.38,
        gravity: 44,
        angle: rand() * Math.PI,
        spin: (rand() - 0.5) * 4,
        color,
        alpha: 1,
      });
    }
    emitRing(x, y, color, 68);
  }

  function emitPetals(width: number, height: number, count = 18): void {
    const palette = ['#ffd166', '#74c69d', '#ffafcc', '#fff3b0'];
    const n = Math.max(4, Math.round(count * densityScale()));
    for (let i = 0; i < n; i += 1) {
      spawnParticle({
        shape: 'petal',
        x: 60 + rand() * Math.max(80, width - 120),
        y: 30 + rand() * Math.max(60, height - 90),
        vx: (rand() - 0.5) * 34,
        vy: -(24 + rand() * 38),
        size: 5 + rand() * 4,
        life: 1.05 + rand() * 0.6,
        gravity: 22,
        angle: rand() * Math.PI * 2,
        spin: (rand() - 0.5) * 3.2,
        color: palette[i % palette.length],
        alpha: 0.92,
      });
    }
  }

  function emitCauldron(x: number, y: number, effect: string): void {
    if (effect === 'too_many_splash') {
      emitSparkles(x, y - 16, '#00b4d8', 14);
      for (let i = 0; i < Math.max(6, Math.round(14 * densityScale())); i += 1) {
        spawnParticle({
          shape: 'bubble',
          x: x + (rand() - 0.5) * 42,
          y: y - 10,
          vx: (rand() - 0.5) * 115,
          vy: -(82 + rand() * 72),
          size: 8 + rand() * 8,
          life: 0.92 + rand() * 0.38,
          gravity: 110,
          angle: 0,
          spin: 0,
          color: i % 2 === 0 ? '#38bdf8' : '#72efdd',
          alpha: 0.96,
        });
      }
      emitRing(x, y - 12, '#0284c7', 78);
      return;
    }

    if (effect === 'wrong_ingredient_poof') {
      const n = Math.max(6, Math.round(14 * densityScale()));
      for (let i = 0; i < n; i += 1) {
        spawnParticle({
          shape: 'smoke',
          x: x + (rand() - 0.5) * 34,
          y: y - 8 + (rand() - 0.5) * 14,
          vx: (rand() - 0.5) * 62,
          vy: -(36 + rand() * 42),
          size: 12 + rand() * 10,
          life: 0.92 + rand() * 0.4,
          gravity: -14,
          angle: 0,
          spin: 0,
          color: '#e2e8f0',
          alpha: 0.9,
        });
      }
      emitRing(x, y - 10, '#f4a261', 72);
      return;
    }

    if (effect === 'sparkle_success') {
      emitSparkles(x, y, '#ffd166', 20);
      emitSparkles(x, y - 10, '#72efdd', 10);
      return;
    }

    // Gentle magical bubbles for added ingredient.
    const n = Math.max(3, Math.round(7 * densityScale()));
    for (let i = 0; i < n; i += 1) {
      spawnParticle({
        shape: 'bubble',
        x: x + (rand() - 0.5) * 26,
        y,
        vx: (rand() - 0.5) * 18,
        vy: -(34 + rand() * 28),
        size: 4 + rand() * 4,
        life: 0.8 + rand() * 0.35,
        gravity: -8,
        angle: 0,
        spin: 0,
        color: '#80ed99',
        alpha: 0.86,
      });
    }
  }

  function emitDragonPuff(x: number, y: number): void {
    const n = Math.max(6, Math.round(12 * densityScale()));
    for (let i = 0; i < n; i += 1) {
      spawnParticle({
        shape: 'smoke',
        x: x + (rand() - 0.3) * 26,
        y: y + (rand() - 0.5) * 14,
        vx: 18 + rand() * 48,
        vy: -(24 + rand() * 44),
        size: 13 + rand() * 11,
        life: 1.05 + rand() * 0.4,
        gravity: -16,
        angle: 0,
        spin: 0,
        color: i % 3 === 0 ? '#f4a261' : '#64748b',
        alpha: 0.95,
      });
    }
    emitSparkles(x + 12, y - 4, '#fb923c', 6);
  }

  function seedAmbientMotes(width: number, height: number): void {
    const n = Math.max(4, Math.round(10 * densityScale()));
    for (let i = 0; i < n; i += 1) {
      spawnParticle({
        shape: 'mote',
        x: rand() * width,
        y: 24 + rand() * (height - 48),
        vx: 8 + rand() * 14,
        vy: (rand() - 0.5) * 10,
        size: 2.5 + rand() * 2.5,
        life: 3.6 + rand() * 2.4,
        gravity: 0,
        angle: 0,
        spin: 0,
        color: '#fff8d6',
        alpha: 0.6,
      });
    }
  }

  function step(dtSec: number, width: number, height: number): void {
    const dt = Math.max(0, Math.min(0.1, dtSec));

    if (weather !== 'none') {
      const rate = (weather === 'rain' ? 28 : 14) * densityScale();
      weatherSpawnAccum += dt * rate;
      while (weatherSpawnAccum >= 1) {
        weatherSpawnAccum -= 1;
        if (weather === 'rain') {
          spawnParticle({
            shape: 'rain',
            x: 16 + rand() * Math.max(40, width - 32),
            y: -12,
            vx: -28,
            vy: 230 + rand() * 70,
            size: 11 + rand() * 5,
            life: 1.4,
            gravity: 0,
            angle: 0,
            spin: 0,
            color: '#60a5fa',
            alpha: 0.72,
          });
        } else {
          spawnParticle({
            shape: 'snow',
            x: 16 + rand() * Math.max(40, width - 32),
            y: -10,
            vx: (rand() - 0.5) * 26,
            vy: 42 + rand() * 26,
            size: 2.6 + rand() * 2.4,
            life: 5.5,
            gravity: 0,
            angle: 0,
            spin: 0,
            color: '#ffffff',
            alpha: 0.88,
          });
        }
      }
    }

    for (const p of particles) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life || p.y > height + 24) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      if (p.shape === 'mote' && p.x > width + 12) {
        p.x = -12;
      }
    }

    for (const r of rings) {
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.life) {
        r.active = false;
      }
    }
  }

  function render(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const r of rings) {
      if (!r.active) continue;
      const t = r.age / r.life;
      const radius = r.startR + (r.endR - r.startR) * (1 - (1 - t) * (1 - t));
      ctx.globalAlpha = Math.max(0, (1 - t) * 0.65);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3 * (1 - t * 0.5);
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const p of particles) {
      if (!p.active) continue;
      const fade = p.shape === 'mote' ? Math.sin((p.age / p.life) * Math.PI) : 1 - p.age / p.life;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha * fade));
      ctx.fillStyle = p.color;

      if (p.shape === 'rain') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - 3, p.y + p.size);
        ctx.stroke();
      } else if (p.shape === 'snow' || p.shape === 'mote') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'bubble') {
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#1e3a3a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x - p.size * 0.32, p.y - p.size * 0.32, p.size * 0.28, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'smoke') {
        const rad = p.size * (0.85 + 0.5 * (p.age / p.life));
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.shape === 'petal') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.strokeStyle = '#2b3438';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.56, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        // Bold dark-outlined 4-point storybook star sparkle
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        const s = p.size;
        ctx.strokeStyle = '#2b3438';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.quadraticCurveTo(s * 0.22, -s * 0.22, s, 0);
        ctx.quadraticCurveTo(s * 0.22, s * 0.22, 0, s);
        ctx.quadraticCurveTo(-s * 0.22, s * 0.22, -s, 0);
        ctx.quadraticCurveTo(-s * 0.22, -s * 0.22, 0, -s);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function activeCount(): number {
    let total = 0;
    for (const p of particles) if (p.active) total += 1;
    for (const r of rings) if (r.active) total += 1;
    return total;
  }

  function clear(): void {
    weather = 'none';
    weatherSpawnAccum = 0;
    for (const p of particles) p.active = false;
    for (const r of rings) r.active = false;
  }

  return {
    setReducedMotion: (enabled: boolean) => {
      reducedMotion = enabled;
    },
    setWeather: (mode: WeatherMode) => {
      if (weather !== mode) {
        weather = mode;
        weatherSpawnAccum = 0;
      }
    },
    emitSparkles,
    emitPetals,
    emitCauldron,
    emitDragonPuff,
    emitRing,
    seedAmbientMotes,
    step,
    render,
    activeCount,
    clear,
  };
}
