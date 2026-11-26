// 文本归一化与基础分词工具：纯函数，不依赖浏览器。
// 撇号规则：统一去除词内撇号（如 "it's" → "its"、"don't" → "dont"、"I'm" → "im"），
// 与词库及误识别表保持同一规范。

const ONES = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
];

const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventeen_unused', 'eighty', 'ninety'];
TENS[7] = 'seventy';

const ORDINALS = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

/**
 * 将 0–100 的整数转为英文数词；超出范围返回 undefined。
 * 复合数词以空格分隔（如 21 → "twenty one"，100 → "one hundred"），
 * 以便与 "twenty-one" / "twenty one" 切分出一致的 token 序列。
 */
export function numberToWords(n: number): string | undefined {
  if (!Number.isInteger(n) || n < 0 || n > 100) return undefined;
  if (n < 20) return ONES[n];
  if (n === 100) return 'one hundred';
  const ten = Math.floor(n / 10);
  const unit = n % 10;
  return unit === 0 ? TENS[ten] : `${TENS[ten]} ${ONES[unit]}`;
}

/** 将原始文本按词切分并归一化：小写、去标点与撇号、数字（0–100）和序数（1st–10th）转英文词。 */
export function tokenize(text: string): string[] {
  return text
    .split(/[^A-Za-z0-9'’]+/)
    .map((w) => w.replace(/^['’]+|['’]+$/g, ''))
    .filter((w) => /[A-Za-z0-9]/.test(w))
    .flatMap((w) => normalizeWord(w).split(' '));
}

/** 检测文本中是否包含汉字。 */
export function containsChinese(text: string): boolean {
  return /[\u4e00-\u9fff]/.test(text);
}

/**
 * 先按子句分隔符（句号、逗号、分号、感叹号、问号、破折号）分段，再对每段做 tokenize 并过滤空子句。
 * 保留子句边界供否定作用域、并列项列表和多句描述使用（保留词内连字符如 "twenty-one"）。
 */
export function splitClauses(text: string): string[][] {
  return text
    .split(/[.,;!?—]+|--/)
    .map((segment) => tokenize(segment))
    .filter((tokens) => tokens.length > 0);
}

/** 归一化单个英文词或数字串。 */
export function normalizeWord(word: string): string {
  const w = word.toLowerCase().replace(/['’]/g, '');
  if (/^\d+$/.test(w)) {
    return numberToWords(Number(w)) ?? w;
  }
  const ordinal = /^(\d+)(st|nd|rd|th)$/.exec(w);
  if (ordinal) {
    return ORDINALS[Number(ordinal[1])] || w;
  }
  return w;
}

/**
 * 判断两个词是否只差 1 个编辑操作（替换、插入或删除）。
 * 仅在两个词长度均 ≥ 4 时才允许容错，防止 "cat"/"hat"、"big"/"pig" 等短词误匹配。
 */
export function withinOneEdit(a: string, b: string): boolean {
  if (a.length < 4 || b.length < 4) return false;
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
