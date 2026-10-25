// 判定：比较目标（歌句或指令）和识别出来的文字，给出命中 / 部分命中 / 说错 / 沉默。
// 纯函数，不依赖浏览器。术语见 GLOSSARY.md。

export type Verdict = 'hit' | 'partial' | 'miss' | 'silence';

export interface Judgement {
  verdict: Verdict;
  /** 目标里每个词有没有被唱到，顺序与 displayWords(target) 一致。 */
  matched: boolean[];
  /** 唱到的词占目标词数的比例，0 到 1。 */
  coverage: number;
  /** 得分最高的那条识别文字；沉默时为空字符串。 */
  heard: string;
}

export interface JudgeOptions {
  /** coverage 达到这个值算命中。 */
  hit: number;
  /** coverage 达到这个值算部分命中；更低但有声音算说错。 */
  partial: number;
  /** 目标词 → 识别器常把它写成的其他词，例如 star → stuck。键和值都用小写。 */
  aliases: Readonly<Record<string, readonly string[]>>;
  /** 4 个字母以上的目标词，差一个字母也算唱到（pumpkin / pumpkins）。 */
  fuzzy: boolean;
}

export const DEFAULT_OPTIONS: JudgeOptions = { hit: 0.8, partial: 0.4, aliases: {}, fuzzy: true };

/**
 * @param heard 识别结果。可以传多条候选（识别器的 alternatives），取得分最高的一条。
 *              null、空字符串或只有标点都算沉默。
 */
export function judge(
  target: string,
  heard: string | readonly string[] | null | undefined,
  options: Partial<JudgeOptions> = {},
): Judgement {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const targetWords = tokenize(target);
  if (targetWords.length === 0) throw new Error(`judge: target has no words: "${target}"`);

  const heardList: readonly string[] = typeof heard === 'string' ? [heard] : (heard ?? []);
  const candidates = heardList.filter((h) => tokenize(h).length > 0);
  if (candidates.length === 0) {
    return { verdict: 'silence', matched: targetWords.map(() => false), coverage: 0, heard: '' };
  }

  const same = (t: string, h: string) =>
    t === h || (opts.aliases[t]?.includes(h) ?? false) || (opts.fuzzy && t.length >= 4 && withinOneEdit(t, h));

  return candidates
    .map((candidate): Judgement => {
      const matched = align(targetWords, tokenize(candidate), same);
      const coverage = matched.filter(Boolean).length / targetWords.length;
      return { verdict: verdictFor(coverage, opts), matched, coverage, heard: candidate };
    })
    .reduce((best, j) => (j.coverage > best.coverage ? j : best));
}

/** 按显示用的写法切词（保留大小写和词内撇号），和 judge 返回的 matched 一一对应。 */
export function displayWords(text: string): string[] {
  return text
    .split(/[^A-Za-z0-9'’]+/)
    .map((w) => w.replace(/^['’]+|['’]+$/g, ''))
    .filter((w) => /[A-Za-z0-9]/.test(w));
}

/** 把文字切成用于比对的词：小写、去撇号、数字和序数词转成英文单词。 */
export function tokenize(text: string): string[] {
  return displayWords(text).map(normalizeWord);
}

const NUMBERS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty',
];
const ORDINALS = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

function normalizeWord(word: string): string {
  const w = word.toLowerCase().replace(/['’]/g, '');
  if (/^\d+$/.test(w)) return NUMBERS[Number(w)] ?? w;
  const ordinal = /^(\d+)(st|nd|rd|th)$/.exec(w);
  if (ordinal) return ORDINALS[Number(ordinal[1])] || w;
  return w;
}

function verdictFor(coverage: number, opts: JudgeOptions): Verdict {
  if (coverage >= opts.hit) return 'hit';
  if (coverage >= opts.partial) return 'partial';
  return 'miss';
}

/**
 * 按顺序对齐（最长公共子序列）：每个识别出的词最多算给一个目标词，
 * 所以重复喊同一个词、或者把歌句顺序唱乱，都拿不到满分。
 */
function align(target: string[], heard: string[], same: (t: string, h: string) => boolean): boolean[] {
  const n = target.length;
  const m = heard.length;
  const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = same(target[i], heard[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const matched = new Array<boolean>(n).fill(false);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (same(target[i], heard[j]) && dp[i][j] === dp[i + 1][j + 1] + 1) {
      matched[i] = true;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }
  return matched;
}

function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (a.length < b.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}
