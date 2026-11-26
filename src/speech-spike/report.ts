// iPad 语音与录屏技术验证的统计指标计算与 Markdown 实测报告生成器。

import type { GameType } from '../language/types';
import type { SpikeAttemptResult } from './prompts';

export interface SpikeEnvironmentInfo {
  userAgent: string;
  isIos: boolean;
  isSafari: boolean;
  isWeChat: boolean;
  isSecureContext: boolean;
  speechSupport: 'standard' | 'webkit' | 'none';
  recordingTypes: readonly string[];
  canCaptureCanvas: boolean;
  canWebShare: boolean;
}

export interface AudioConcurrencyLog {
  ttsDuckedVolume: 'unknown' | 'yes' | 'no';
  routedToEarpiece: 'unknown' | 'yes' | 'no';
  recoveredAfterStop: 'unknown' | 'yes' | 'no';
  notes: string;
}

export interface RecordingCheckLog {
  tested: boolean;
  mimeType?: string;
  sizeBytes?: number;
  shareOutcome: string;
  notes: string;
}

export interface SpikeReportPayload {
  environment: SpikeEnvironmentInfo;
  results: readonly SpikeAttemptResult[];
  totalPrompts: number;
  audio: AudioConcurrencyLog;
  recording: RecordingCheckLog;
  wechatNotes: string;
}

export interface SpikeStats {
  completed: number;
  total: number;
  passedCount: number;
  understandingRate: number;
  meetsTarget85: boolean;
  slotRecallRate: number;
  avgFirstResultMs?: number;
  avgEndMs?: number;
}

const GAME_TYPE_CN: Record<GameType, string> = {
  lost_and_found: '失物招领',
  magic_shop: '魔法小卖部',
  who_am_i: '猜猜我是谁',
  lend_a_hand: '帮帮忙',
  grand_quest: '大委托',
};

function avg(nums: readonly number[]): number | undefined {
  if (nums.length === 0) return undefined;
  return Math.round(nums.reduce((a, b) => a + b, 0) / nums.length);
}

export function computeSpikeStats(
  results: readonly SpikeAttemptResult[],
  totalPrompts: number,
): SpikeStats {
  const completed = results.length;
  const passedCount = results.filter((r) => r.passed).length;
  const understandingRate = completed > 0 ? passedCount / completed : 0;

  const expectedSlots = results.reduce((sum, r) => sum + r.expectedSlotCount, 0);
  const matchedSlots = results.reduce((sum, r) => sum + r.matchedSlotCount, 0);
  const slotRecallRate = expectedSlots > 0 ? matchedSlots / expectedSlots : 0;

  const firstResults = results
    .map((r) => r.firstResultMs)
    .filter((v): v is number => typeof v === 'number');
  const endTimes = results
    .map((r) => r.endMs)
    .filter((v): v is number => typeof v === 'number');

  return {
    completed,
    total: totalPrompts,
    passedCount,
    understandingRate,
    meetsTarget85: completed > 0 && understandingRate >= 0.85,
    slotRecallRate,
    avgFirstResultMs: avg(firstResults),
    avgEndMs: avg(endTimes),
  };
}

function escapeCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function formatYesNoUnknown(val: 'unknown' | 'yes' | 'no'): string {
  if (val === 'yes') return '是';
  if (val === 'no') return '否';
  return '待勾选';
}

/** 导出可直接保存为 .scratch/speech-spike/results.md 的实测报告。 */
export function buildSpikeMarkdownReport(payload: SpikeReportPayload): string {
  const stats = computeSpikeStats(payload.results, payload.totalPrompts);
  const ratePct = `${Math.round(stats.understandingRate * 100)}%`;
  const slotPct = `${Math.round(stats.slotRecallRate * 100)}%`;
  const recommendation =
    stats.completed === 0
      ? '尚未完成语音采样。'
      : stats.meetsTarget85
        ? '端到端理解率达到 ≥ 85% 基线，可继续采用浏览器原生 Web Speech N-best + 本地场景语法方案。'
        : '端到端理解率低于 85%，建议先补充儿童常见 ASR 误识别别名后再复测；若仍不达标，启用限定场景词表的 WASM 离线识别（sherpa-onnx / Vosk）作为备选。';

  const env = payload.environment;
  const rows =
    payload.results.length === 0
      ? '| - | - | 暂无测试记录 | - | - | - | - |'
      : payload.results
          .map((r) => {
            const alts =
              r.alternatives.length > 0
                ? r.alternatives.map((a, idx) => `#${idx + 1}: ${a.transcript}`).join(' / ')
                : r.error
                  ? `(error: ${r.error})`
                  : '(silence)';
            const latency =
              r.endMs !== undefined
                ? `${r.firstResultMs ?? '-'} / ${r.endMs} ms`
                : '-';
            const slotsText = `${r.matchedSlotCount}/${r.expectedSlotCount} (${r.understanding.result}/${r.understanding.intent ?? 'none'})`;
            return `| ${r.prompt.id} | ${GAME_TYPE_CN[r.prompt.gameType]} | ${escapeCell(r.prompt.promptText)} | ${escapeCell(alts)} | ${escapeCell(slotsText)} | ${r.passed ? '通过' : '未通过'} | ${latency} |`;
          })
          .join('\n');

  return `# iPad Safari 语音识别与录屏实测报告

> 生成时间：${new Date().toISOString()}

## 1. 测试环境与浏览器能力
- User-Agent：\`${env.userAgent}\`
- 设备检测：iOS=${env.isIos ? '是' : '否'} / Safari=${env.isSafari ? '是' : '否'} / 微信内置浏览器=${env.isWeChat ? '是' : '否'}
- 安全上下文（HTTPS）：${env.isSecureContext ? '是' : '否'}
- 语音识别支持：\`${env.speechSupport}\`
- Canvas captureStream 支持：${env.canCaptureCanvas ? '是' : '否'}
- MediaRecorder 可用格式：${env.recordingTypes.length > 0 ? env.recordingTypes.join(', ') : '无'}
- Web Share 支持：${env.canWebShare ? '是' : '否'}

## 2. 开放式口语 N-best 准确率与延迟汇总
- 已测条目：${stats.completed} / ${stats.total}
- 端到端理解通过率：${ratePct}（${stats.passedCount}/${stats.completed}，目标基线 ≥ 85%）
- 关键词槽召回率：${slotPct}
- 平均首字结果延迟 / 结束延迟：${stats.avgFirstResultMs ?? '-'} ms / ${stats.avgEndMs ?? '-'} ms
- **结论建议**：${recommendation}

## 3. 逐句识别明细
| ID | 玩法 | 测试句 | N-best 识别结果 | 词槽 / 理解状态 | 结果 | 延迟 (first/end) |
| --- | --- | --- | --- | --- | --- | --- |
${rows}

## 4. TTS 与音效并发测试（iOS 音量与路由）
- 识别期间是否压低媒体音量：${formatYesNoUnknown(payload.audio.ttsDuckedVolume)}
- 是否切到听筒播放：${formatYesNoUnknown(payload.audio.routedToEarpiece)}
- 停止识别后音量是否恢复：${formatYesNoUnknown(payload.audio.recoveredAfterStop)}
- 实测备注：${payload.audio.notes || '无'}

## 5. Safari 录屏与系统分享测试
- 是否完成录制：${payload.recording.tested ? '是' : '否'}
- 实际 MIME 类型：${payload.recording.mimeType ?? '未录制'}
- 录制文件大小：${payload.recording.sizeBytes !== undefined ? `${payload.recording.sizeBytes} bytes` : '-'}
- \`navigator.share\` 结果：${payload.recording.shareOutcome}
- 实测备注：${payload.recording.notes || '无'}

## 6. 微信内置浏览器与转 Safari 引导观察
- 实测备注：${payload.wechatNotes || '待补充'}
`;
}
