// 匿名儿童试玩语料日志格式化与浏览器下载，供导出后回灌 corpus/*.jsonl。

export interface RecordedUtterance {
  scene: string;
  heard: string;
  questId: string;
  expectedIntent: string;
  outcomeKind: string;
}

/** 将试玩话语列表序列化为与 corpus/*.jsonl 兼容的匿名 JSONL 文本。 */
export function formatCorpusJsonl(entries: readonly RecordedUtterance[]): string {
  if (entries.length === 0) return '';
  return entries.map((entry) => JSON.stringify(entry)).join('\n') + '\n';
}

/** 触发浏览器下载匿名语料文件，不包含任何儿童姓名或个人隐私字段。 */
export function downloadCorpusJsonl(
  entries: readonly RecordedUtterance[],
  filename = `sproutalk-woz-corpus-${new Date().toISOString().slice(0, 10)}.jsonl`,
): void {
  const content = formatCorpusJsonl(entries);
  const blob = new Blob([content], { type: 'application/x-ndjson;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
