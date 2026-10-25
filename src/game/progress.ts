// 每关得到的最高星级，存在本机浏览器里。存不了（比如隐私模式）时只是不记进度。

const KEY = 'justalk-stars';

export function loadStars(): Record<number, number> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<number, number>;
  } catch {
    return {};
  }
}

export function saveStars(levelId: number, stars: number): void {
  try {
    const all = loadStars();
    all[levelId] = Math.max(all[levelId] ?? 0, stars);
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // 存不了就不记。
  }
}
