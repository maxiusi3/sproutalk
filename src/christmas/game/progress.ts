// 每关得到的最高星级，存在本机浏览器里。存不了（比如隐私模式）时只是不记进度。

const KEY = 'justalk-stars';

export function loadStars(): Record<number, number> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
    const stars: Record<number, number> = {};
    for (const [key, value] of Object.entries(stored)) {
      if (/^[1-9]\d*$/.test(key) && Number.isSafeInteger(Number(key)) && validStars(value)) stars[Number(key)] = value;
    }
    return stars;
  } catch {
    return {};
  }
}

export function saveStars(levelId: number, stars: number): void {
  if (!Number.isSafeInteger(levelId) || levelId < 1 || !validStars(stars)) return;
  try {
    const all = loadStars();
    all[levelId] = Math.max(all[levelId] ?? 0, stars);
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // 存不了就不记。
  }
}

function validStars(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 3;
}
