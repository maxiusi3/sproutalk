/**
 * [INPUT]: 依赖无外部依赖的确定性二维哈希，为 Canvas2D 舞台生成水彩/绘本纸张肌理
 * [OUTPUT]: 导出 synthesizePaperPixels、createPaperTextureCanvas 与 clearPaperTextureCache
 * [POS]: src/game/stage 的离屏程序化纹理烘焙器，启动时生成一次并在主画布叠加以提供实体绘本纸感
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export interface PaperTextureOptions {
  readonly width?: number;
  readonly height?: number;
  readonly seed?: number;
  readonly warmth?: number;
}

function hash2D(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Pure RGBA synthesizer for subtle cold-pressed watercolor paper grain (Node-testable).
 */
export function synthesizePaperPixels(
  width: number,
  height: number,
  opts: PaperTextureOptions = {},
): Uint8ClampedArray {
  const w = Math.max(16, Math.floor(width));
  const h = Math.max(16, Math.floor(height));
  const seed = (opts.seed ?? 1337) | 0;
  const warmth = opts.warmth ?? 1;
  const out = new Uint8ClampedArray(w * h * 4);

  const baseR = 246;
  const baseG = 240;
  const baseB = 224;
  const fiberR = 214;
  const fiberG = 202;
  const fiberB = 178;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const coarse = hash2D(x >> 2, y >> 2, seed);
      const fine = hash2D(x, y, seed + 19);
      const weave =
        Math.sin(x * 0.09 + coarse * 2.1) * 0.14 +
        Math.cos(y * 0.07 + coarse * 1.7) * 0.12 +
        ((x & 3) === 0 ? 0.06 : 0) +
        ((y & 3) === 0 ? 0.05 : 0);
      const t = Math.max(0, Math.min(1, 0.28 + weave + (fine - 0.5) * 0.26));

      const idx = (y * w + x) * 4;
      out[idx] = clampByte(baseR + (fiberR - baseR) * t);
      out[idx + 1] = clampByte(baseG + (fiberG - baseG) * t);
      out[idx + 2] = clampByte((baseB + (fiberB - baseB) * t) * (1 - 0.03 * (warmth - 1)));
      out[idx + 3] = 255;
    }
  }

  return out;
}

const cache = new Map<string, HTMLCanvasElement>();

/**
 * Bakes a cached offscreen Canvas2D paper grain tile once per dimension/seed pair.
 */
export function createPaperTextureCanvas(
  opts: PaperTextureOptions = {},
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const w = Math.max(32, Math.floor(opts.width ?? 192));
  const h = Math.max(32, Math.floor(opts.height ?? 192));
  const seed = (opts.seed ?? 1337) | 0;
  const key = `${w}x${h}:${seed}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const pixels = synthesizePaperPixels(w, h, { width: w, height: h, seed });
  const imgData = ctx.createImageData(w, h);
  imgData.data.set(pixels);
  ctx.putImageData(imgData, 0, 0);
  cache.set(key, canvas);
  return canvas;
}

export function clearPaperTextureCache(): void {
  cache.clear();
}
