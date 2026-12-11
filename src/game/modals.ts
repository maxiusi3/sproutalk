/**
 * [INPUT]: 依赖 src/compliance/consent、src/content/quests、src/share/share-clip、src/storage/progress、src/telemetry/analytics 与 shell-template
 * [OUTPUT]: 导出 ModalsController 接口与 createModalsController 工厂函数
 * [POS]: src/game 的家长侧中文弹窗控制器，管理家长同意门禁、微信引导、录屏分享与学习摘要
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { VOICE_MAGIC_PRESETS, type VoiceMagicPreset } from '../audio/voice-magic';
import {
  generateParentalGate,
  verifyParentalGate,
  type ConsentStore,
} from '../compliance/consent';
import { FIRST_DISTRICT_QUESTS } from '../content/quests';
import type { ChantUsageStore } from '../dialogue/chant';
import type { QuestCompletion, QuestConfig } from '../quests/types';
import { captureStageHighlightClip, shareHighlightClip } from '../share/share-clip';
import type { ProgressStore } from '../storage/progress';
import type { TelemetryStore } from '../telemetry/analytics';
import { escapeHtml, renderStars } from './hud-render';
import type { ShellElements } from './shell-template';

export interface ModalsDeps {
  readonly els: ShellElements;
  readonly consentStore: ConsentStore;
  readonly progressStore: ProgressStore;
  readonly chantUsageStore: ChantUsageStore;
  readonly telemetryStore: TelemetryStore;
  readonly getActiveConfig: () => QuestConfig | undefined;
  readonly getLatestCompletion: () => QuestCompletion | undefined;
  readonly getVoiceMagicPreset: () => VoiceMagicPreset;
  readonly onConsentUpdated: () => void;
  readonly onProgressReset: () => void;
}

export interface ModalsController {
  openConsentModal(): void;
  openShareModal(): void;
  openParentSummaryModal(): void;
  openWechatGuide(): void;
}

export function createModalsController(deps: ModalsDeps): ModalsController {
  const { els, consentStore, progressStore, chantUsageStore, telemetryStore } = deps;
  let currentChallenge = generateParentalGate();
  let recordedHighlightBlob: Blob | undefined;
  let recordedHighlightUrl: string | undefined;

  function openConsentModal(): void {
    currentChallenge = generateParentalGate();
    els.gatePromptEl.textContent = currentChallenge.promptText;
    els.gateInputEl.value = '';
    els.consentErrorEl.textContent = '';
    els.consentModalEl.hidden = false;
  }

  function openShareModal(): void {
    els.shareModalEl.hidden = false;
  }

  function openWechatGuide(): void {
    telemetryStore.track('wechat_guide_shown');
    els.wechatGuideEl.hidden = false;
  }

  function renderParentModalBody(): void {
    const allRecords = progressStore.getAllRecords();
    const activeConfig = deps.getActiveConfig();
    const summarySource =
      deps.getLatestCompletion() ??
      (activeConfig ? progressStore.getRecord(activeConfig.questId)?.lastCompletion : undefined) ??
      allRecords[allRecords.length - 1]?.lastCompletion;

    const agg = progressStore.getAggregateMetrics();
    const consent = consentStore.get();
    const modeLabel =
      consent?.mode === 'voice'
        ? '已开启语音 + 打字体验'
        : consent?.mode === 'typing_only'
          ? '仅打字模式（不开麦）'
          : '尚未选择';

    const latestHtml = summarySource
      ? (() => {
          const ratePct = Math.round(summarySource.summary.understandingRate * 100);
          const questTitle =
            FIRST_DISTRICT_QUESTS.find((q) => q.questId === summarySource.questId)?.title ??
            summarySource.questId;
          return `
            <p>最近完成委托：<strong>${escapeHtml(questTitle)}</strong>（${renderStars(summarySource.stars)}，获得 ${summarySource.totalSprouts} 颗话芽）</p>
            <div class="metrics-list">
              <div class="metric-box">
                <div class="metric-label">非沉默回合被听懂率</div>
                <div class="metric-value">${ratePct}%</div>
              </div>
              <div class="metric-box">
                <div class="metric-label">有效表达平均词数</div>
                <div class="metric-value">${summarySource.summary.averageWordCount.toFixed(1)} 词</div>
              </div>
              <div class="metric-box">
                <div class="metric-label">最高触发提示阶梯</div>
                <div class="metric-value">Level ${summarySource.summary.maxHintLevel}</div>
              </div>
              <div class="metric-box">
                <div class="metric-label">自创组合 / 搞笑误会</div>
                <div class="metric-value">${summarySource.summary.novelCombinationCount} 次 / ${summarySource.misunderstandings} 次</div>
              </div>
            </div>`;
        })()
      : '<p>完成任意一个委托后，这里会展示孩子的四项“用会”指标（理解率、平均英文词数、最高提示级别、自创组合数）。</p>';

    const aggHtml =
      agg.completedCount > 0
        ? `<p style="font-size:13px;color:#334155;">全区累计已复苏 <strong>${agg.completedCount} / ${FIRST_DISTRICT_QUESTS.length}</strong> 个委托 · 独立完成率 <strong>${Math.round(agg.independentCompletionRate * 100)}%</strong> · 累计自创组合 <strong>${agg.totalNovelCombinations}</strong> 次</p>`
        : '';

    const preset = deps.getVoiceMagicPreset();
    const voiceMagicDesc =
      preset === 'off'
        ? '已关闭'
        : `已开启（${VOICE_MAGIC_PRESETS.find((p) => p.id === preset)?.label ?? preset}，仅本机内存处理）`;

    els.parentSummaryBodyEl.innerHTML = `
      ${latestHtml}
      ${aggHtml}
      <p style="font-size:13px;color:#334155;">韵律唱段与伙伴陪唱累计使用 <strong>${chantUsageStore.getTotalPlays()}</strong> 次 · 本机变声魔法：<strong>${voiceMagicDesc}</strong></p>
      <p style="font-size:13px;color:#334155;">当前隐私与输入模式：<strong>${modeLabel}</strong></p>
      <div class="modal-footer-actions">
        <button type="button" class="btn-soft" id="reopen-consent-btn" data-testid="reopen-consent-btn">修改隐私与开麦设置</button>
        <button type="button" class="btn-soft" id="open-share-modal-btn" data-testid="open-share-modal-btn">录屏与分享</button>
        <button type="button" class="btn-soft" id="reset-progress-btn" data-testid="reset-progress-btn">重置本地进度</button>
      </div>
      <div style="margin-top:12px;">
        <div style="font-size:12px;font-weight:700;color:#475569;">匿名聚合统计透明预览（仅纯数字计数，无任何识别文本或 PII）：</div>
        <pre class="telemetry-pre" data-testid="telemetry-preview">${escapeHtml(JSON.stringify(telemetryStore.getSnapshot(), null, 2))}</pre>
      </div>
    `;

    els.parentSummaryBodyEl.querySelector('#reopen-consent-btn')?.addEventListener('click', () => {
      els.parentModalEl.hidden = true;
      openConsentModal();
    });
    els.parentSummaryBodyEl.querySelector('#open-share-modal-btn')?.addEventListener('click', () => {
      els.parentModalEl.hidden = true;
      openShareModal();
    });
    els.parentSummaryBodyEl.querySelector('#reset-progress-btn')?.addEventListener('click', () => {
      progressStore.clear();
      chantUsageStore.clear();
      deps.onProgressReset();
      renderParentModalBody();
    });
  }

  function openParentSummaryModal(): void {
    renderParentModalBody();
    els.parentModalEl.hidden = false;
  }

  els.consentVoiceBtn.addEventListener('click', () => {
    if (!verifyParentalGate(currentChallenge, els.gateInputEl.value)) {
      els.consentErrorEl.textContent = '请先输入正确的家长算术验证答案。';
      return;
    }
    consentStore.save('voice');
    telemetryStore.track('consent_voice');
    els.consentModalEl.hidden = true;
    deps.onConsentUpdated();
  });

  els.consentTypingBtn.addEventListener('click', () => {
    consentStore.save('typing_only');
    telemetryStore.track('consent_typing_only');
    els.consentModalEl.hidden = true;
    deps.onConsentUpdated();
  });

  els.previewWechatBtn.addEventListener('click', openWechatGuide);
  els.closeWechatGuideBtn.addEventListener('click', () => {
    els.wechatGuideEl.hidden = true;
  });

  els.closeShareModalBtn.addEventListener('click', () => {
    els.shareModalEl.hidden = true;
  });

  els.recordHighlightBtn.addEventListener('click', async () => {
    const canvas = els.stageHostEl.querySelector('canvas');
    if (!canvas) {
      els.shareStatusEl.textContent = '未找到舞台画布，请使用下方 iPad 系统录屏引导。';
      return;
    }
    els.recordHighlightBtn.disabled = true;
    els.shareStatusEl.textContent = '正在录制 5 秒舞台片段...';
    try {
      const res = await captureStageHighlightClip(canvas, 5000);
      recordedHighlightBlob = res.blob;
      if (recordedHighlightUrl) URL.revokeObjectURL(recordedHighlightUrl);
      recordedHighlightUrl = URL.createObjectURL(res.blob);
      els.shareVideoEl.src = recordedHighlightUrl;
      els.shareVideoEl.hidden = false;
      els.downloadHighlightEl.href = recordedHighlightUrl;
      els.downloadHighlightEl.download = `sproutalk-highlight.${res.mimeType.includes('mp4') ? 'mp4' : 'webm'}`;
      els.downloadHighlightEl.hidden = false;
      els.shareNativeBtn.disabled = typeof (navigator as Navigator & { share?: unknown }).share !== 'function';
      els.shareStatusEl.textContent = `录制完成（${res.mimeType}，${res.sizeBytes} bytes）`;
      telemetryStore.track('share_recorded');
    } catch (err) {
      els.shareStatusEl.textContent = String(err);
    } finally {
      els.recordHighlightBtn.disabled = false;
    }
  });

  els.shareNativeBtn.addEventListener('click', async () => {
    if (!recordedHighlightBlob) return;
    telemetryStore.track('share_triggered');
    const outcome = await shareHighlightClip(recordedHighlightBlob);
    els.shareStatusEl.textContent =
      outcome === 'shared'
        ? '已唤起系统分享！'
        : outcome === 'unsupported'
          ? '当前浏览器不支持系统分享，请点击下载视频或使用 iPad 系统录屏。'
          : '已取消分享。';
  });

  els.parentSummaryBtn.addEventListener('click', openParentSummaryModal);
  els.closeParentModalEl.addEventListener('click', () => {
    els.parentModalEl.hidden = true;
  });
  els.parentModalEl.addEventListener('click', (event) => {
    if (event.target === els.parentModalEl) {
      els.parentModalEl.hidden = true;
    }
  });

  return {
    openConsentModal,
    openShareModal,
    openParentSummaryModal,
    openWechatGuide,
  };
}
