// 阶段 5 第一版主应用控制器：9 委托完整区域 + 家长同意门槛 + 微信引导 + 录屏分享 + 匿名聚合埋点。

import {
  isSfxEnabled,
  playCauldronEffect,
  playFunnyBoing,
  playHintChime,
  playMicStart,
  playQuestFanfare,
  playSproutBloom,
  setSfxEnabled,
} from '../audio/sfx';
import { speak, stopSpeaking } from '../audio/tts';
import {
  createConsentStore,
  generateParentalGate,
  verifyParentalGate,
} from '../compliance/consent';
import { FIRST_DISTRICT_QUESTS } from '../content/quests';
import type { HintState } from '../dialogue/types';
import type { Alternative, GameType } from '../language/types';
import { createQuestSession } from '../quests';
import type {
  QuestCompletion,
  QuestConfig,
  QuestSession,
  QuestTurnResult,
  ReactionMood,
} from '../quests/types';
import { captureStageHighlightClip, shareHighlightClip } from '../share/share-clip';
import { BrowserSpeechInput } from '../speech/browser-input';
import { speechRecognitionSupport } from '../speech/browser-recognition';
import { TypedSpeechInput } from '../speech/typed-input';
import { createProgressStore } from '../storage/progress';
import { createTelemetryStore } from '../telemetry/analytics';
import { downloadCorpusJsonl, type RecordedUtterance } from '../woz/corpus-log';
import { renderQuestVisualStage } from '../woz/stage-renderers';
import { renderResidentSvg, renderSproutSvg } from '../woz/svg-art';
import { createPhaserStage } from './phaser-host';

const FEATURED_VERTICAL_SLICE_IDS = new Set([
  'lost_and_found_01',
  'magic_shop_01',
  'lend_a_hand_01',
]);

const GAME_TYPE_LABEL: Record<GameType, string> = {
  lost_and_found: 'Lost & Found',
  magic_shop: 'Magic Shop',
  who_am_i: 'Who Am I',
  lend_a_hand: 'Lend a Hand',
  grand_quest: 'Grand Quest',
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderStars(stars: 1 | 2 | 3): string {
  return '★'.repeat(stars) + '☆'.repeat(3 - stars);
}

function formatSprouts(count: number, capitalized = true): string {
  const word =
    count === 1
      ? capitalized
        ? 'Sprout'
        : 'sprout'
      : capitalized
        ? 'Sprouts'
        : 'sprouts';
  return `${count} ${word}`;
}

function triggerTurnSfx(result: QuestTurnResult, prevHintLevel: number): void {
  if (result.status === 'completed') {
    playQuestFanfare();
    return;
  }
  if (result.viewState.gameType === 'magic_shop' && result.viewState.lastCauldronEffect) {
    playCauldronEffect(result.viewState.lastCauldronEffect);
    return;
  }
  if (result.misunderstanding) {
    playFunnyBoing();
    return;
  }
  if (result.sproutsEarned > 0) {
    playSproutBloom();
    return;
  }
  if (result.dialogue.hint.level > prevHintLevel) {
    playHintChime();
  }
}

/** 挂载第一版《话芽镇 Sproutalk》完整体验与家长控制台到指定根节点。 */
export function mountSproutalkApp(root: HTMLElement): void {
  const isWeChat = /MicroMessenger/i.test(navigator.userAgent);

  root.innerHTML = `
    <main id="game-stage" aria-live="polite">
      <div id="phaser-stage-host" class="phaser-stage-host" data-testid="phaser-stage"></div>
      <div id="hud-root" class="hud-root"></div>
    </main>

    <footer id="woz-operator-dock" aria-label="大人测试与家长控制台">
      <div class="dock-inner">
        <span class="dock-tag">控制台</span>
        <form class="woz-form" id="woz-form">
          <input
            id="woz-input"
            data-testid="woz-input"
            type="text"
            autocomplete="off"
            placeholder="先选一个委托，再代输孩子说的英文（回车发送）..."
            disabled
          />
          <button type="submit" class="dock-btn send" id="woz-send" data-testid="woz-send" disabled>发送</button>
        </form>
        <button type="button" class="dock-btn" id="woz-silence" data-testid="woz-silence" disabled>沉默 5s</button>
        <button type="button" class="dock-btn" id="woz-tts-toggle" data-testid="woz-tts-toggle">朗读: 开</button>
        <button type="button" class="dock-btn" id="woz-sfx-toggle" data-testid="woz-sfx-toggle">音效: 开</button>
        <button type="button" class="dock-btn" id="woz-export-corpus" data-testid="woz-export-corpus">导出语料 (0)</button>
        <button type="button" class="dock-btn" id="woz-parent-summary" data-testid="woz-parent-summary">家长摘要</button>
        <button type="button" class="dock-btn" id="preview-wechat-guide" data-testid="preview-wechat-guide">微信引导预览</button>
        <a href="./speech-spike.html" class="dock-link">语音验证页</a>
      </div>
    </footer>

    <!-- 家长同意页（严格位于 #game-stage 之外） -->
    <div id="consent-modal" class="modal-backdrop" data-testid="consent-modal" hidden>
      <div class="modal-card wide">
        <div class="modal-header">
          <h3>家长须知与隐私保护同意（6–10 岁适用）</h3>
        </div>
        <ol class="consent-list">
          <li><strong>产品定位</strong>：本应用面向 6–10 岁儿童进行英语情景口语互动练习，请由家长阅读并同意后开启。</li>
          <li><strong>麦克风权限说明</strong>：通过麦克风听孩子说英语与居民交流；本服务<strong>绝不录制、不上传、不保存</strong>任何孩子的声音。</li>
          <li><strong>系统语音识别说明</strong>：第一版使用当前设备浏览器（如 iPad Safari）自带语音识别能力，转文字过程由设备/系统按其隐私政策处理。</li>
          <li><strong>识别文字只存本机</strong>：对话文字、自创组合与进步分析<strong>仅保存在当前设备本机</strong>；对外仅上报纯数字匿名聚合统计，绝不上传原始话语或个人信息。</li>
          <li><strong>本机录屏说明</strong>：使用录屏功能时，画面与音频仅在当前设备内存中合成，只有家长点击保存或分享时才会导出。</li>
          <li><strong>不开麦兜底选项</strong>：无需语音权限时，也可随时选用“仅打字模式”进行体验与家庭共玩。</li>
        </ol>
        <div class="parental-gate-box">
          <div style="font-size:13px;font-weight:700;">家长验证门槛（开启语音前请完成计算）</div>
          <div class="parental-gate-row">
            <span id="parental-gate-prompt" data-testid="parental-gate-prompt" style="font-weight:800;"></span>
            <input id="parental-gate-input" data-testid="parental-gate-input" type="text" inputmode="numeric" placeholder="输入答案" />
          </div>
          <div id="consent-error" class="consent-error" data-testid="consent-error"></div>
        </div>
        <div class="modal-footer-actions">
          <button type="button" class="btn-soft" id="consent-typing-btn" data-testid="consent-typing-btn">仅使用打字模式试玩（不开麦）</button>
          <button type="button" class="btn-primary" id="consent-voice-btn" data-testid="consent-voice-btn">同意并开启语音体验</button>
        </div>
      </div>
    </div>

    <!-- 微信转 Safari 引导浮层（严格位于 #game-stage 之外） -->
    <div id="wechat-safari-guide" class="modal-backdrop" data-testid="wechat-safari-guide" hidden>
      <div class="modal-card">
        <div class="modal-header">
          <h3>请在 Safari 中打开《话芽镇》</h3>
          <button type="button" class="btn-soft" id="close-wechat-guide" data-testid="close-wechat-guide">关闭</button>
        </div>
        <p style="font-size:14px;color:#334155;">微信内置浏览器暂不支持完整的语音识别与录屏分享。请点击右上角 <strong>&ldquo;···&rdquo;</strong>，选择 <strong>&ldquo;在 Safari 浏览器中打开&rdquo;</strong>，即可带孩子开口玩英语！</p>
        <p style="font-size:13px;color:#64748b;">如暂时不便切换浏览器，也可关闭本提示后选择“仅打字模式”预览全部委托。</p>
      </div>
    </div>

    <!-- 精彩片段录屏与 iPad 降级引导弹窗（严格位于 #game-stage 之外） -->
    <div id="share-modal" class="modal-backdrop" data-testid="share-modal" hidden>
      <div class="modal-card wide">
        <div class="modal-header">
          <h3>本机精彩片段录屏与分享</h3>
          <button type="button" class="btn-soft" id="close-share-modal" data-testid="close-share-modal">关闭</button>
        </div>
        <p style="font-size:13px;color:#334155;">视频完全在当前设备本机生成，不会上传到任何服务器。</p>
        <div class="modal-footer-actions" style="justify-content:flex-start;">
          <button type="button" class="btn-primary" id="record-highlight-btn" data-testid="record-highlight-btn">录制 5 秒舞台片段</button>
          <button type="button" class="btn-soft" id="share-native-btn" data-testid="share-native-btn" disabled>系统分享</button>
          <a id="download-highlight-link" class="btn-soft" hidden style="text-decoration:none;">下载视频</a>
        </div>
        <div id="share-status-text" style="font-size:13px;color:#475569;margin-top:8px;">尚未录制片段。</div>
        <video id="share-preview-video" class="share-video" controls playsinline hidden></video>
        <div class="fallback-box" data-testid="ipad-recording-fallback">
          <strong>iPad 系统录屏降级引导（推荐高画质方案）：</strong><br />
          若当前浏览器不支持网页内录制或需要更长对话视频，请从屏幕右上角向下轻扫打开<strong>控制中心</strong>，长按 <strong>屏幕录制</strong> 按钮并开启<strong>麦克风（开）</strong>，即可直接保存到 iPad 相册分享到微信或小红书。
        </div>
      </div>
    </div>

    <!-- 家长学习摘要与隐私透明面板（严格位于 #game-stage 之外） -->
    <div id="parent-summary-modal" class="modal-backdrop" data-testid="parent-summary-modal" hidden>
      <div class="modal-card wide">
        <div class="modal-header">
          <h3>家长端学习数据与隐私设置</h3>
          <button type="button" class="btn-soft" id="close-parent-summary" data-testid="close-parent-summary">关闭</button>
        </div>
        <div id="parent-summary-body"></div>
      </div>
    </div>
  `;

  const phaserHostEl = root.querySelector<HTMLElement>('#phaser-stage-host')!;
  const hudEl = root.querySelector<HTMLElement>('#hud-root')!;
  const formEl = root.querySelector<HTMLFormElement>('#woz-form')!;
  const inputEl = root.querySelector<HTMLInputElement>('#woz-input')!;
  const sendEl = root.querySelector<HTMLButtonElement>('#woz-send')!;
  const silenceEl = root.querySelector<HTMLButtonElement>('#woz-silence')!;
  const ttsToggleEl = root.querySelector<HTMLButtonElement>('#woz-tts-toggle')!;
  const sfxToggleEl = root.querySelector<HTMLButtonElement>('#woz-sfx-toggle')!;
  const exportCorpusEl = root.querySelector<HTMLButtonElement>('#woz-export-corpus')!;
  const parentSummaryBtn = root.querySelector<HTMLButtonElement>('#woz-parent-summary')!;
  const previewWechatBtn = root.querySelector<HTMLButtonElement>('#preview-wechat-guide')!;

  const consentModalEl = root.querySelector<HTMLElement>('#consent-modal')!;
  const gatePromptEl = root.querySelector<HTMLElement>('#parental-gate-prompt')!;
  const gateInputEl = root.querySelector<HTMLInputElement>('#parental-gate-input')!;
  const consentErrorEl = root.querySelector<HTMLElement>('#consent-error')!;
  const consentVoiceBtn = root.querySelector<HTMLButtonElement>('#consent-voice-btn')!;
  const consentTypingBtn = root.querySelector<HTMLButtonElement>('#consent-typing-btn')!;

  const wechatGuideEl = root.querySelector<HTMLElement>('#wechat-safari-guide')!;
  const closeWechatGuideBtn = root.querySelector<HTMLButtonElement>('#close-wechat-guide')!;

  const shareModalEl = root.querySelector<HTMLElement>('#share-modal')!;
  const closeShareModalBtn = root.querySelector<HTMLButtonElement>('#close-share-modal')!;
  const recordHighlightBtn = root.querySelector<HTMLButtonElement>('#record-highlight-btn')!;
  const shareNativeBtn = root.querySelector<HTMLButtonElement>('#share-native-btn')!;
  const downloadHighlightEl = root.querySelector<HTMLAnchorElement>('#download-highlight-link')!;
  const shareStatusEl = root.querySelector<HTMLElement>('#share-status-text')!;
  const shareVideoEl = root.querySelector<HTMLVideoElement>('#share-preview-video')!;

  const parentModalEl = root.querySelector<HTMLElement>('#parent-summary-modal')!;
  const parentSummaryBodyEl = root.querySelector<HTMLElement>('#parent-summary-body')!;
  const closeParentModalEl = root.querySelector<HTMLButtonElement>('#close-parent-summary')!;

  const phaserStage = createPhaserStage(phaserHostEl);
  const progressStore = createProgressStore();
  const consentStore = createConsentStore();
  const telemetryStore = createTelemetryStore();
  const browserSpeech = new BrowserSpeechInput();
  const corpusEntries: RecordedUtterance[] = [];

  telemetryStore.track('app_open');

  let currentChallenge = generateParentalGate();
  let view: 'hub' | 'quest' = 'hub';
  let ttsEnabled = true;

  let activeConfig: QuestConfig | undefined;
  let activeSession: QuestSession | undefined;
  let activeTypedInput: TypedSpeechInput | undefined;
  let activeAbort: AbortController | undefined;
  let micAbort: AbortController | undefined;
  let isMicListening = false;
  let micStatusNote = '';

  let residentLine = '';
  let partnerLine: string | undefined;
  let mood: ReactionMood = 'neutral';
  let speakerType: GameType = 'lost_and_found';
  let hint: HintState = { level: 0, usedModelSentence: false };
  let activeSprouts = 0;
  let lastSproutsDelta = 0;
  let lastMisunderstanding = false;
  let completion: QuestCompletion | undefined;

  let recordedHighlightBlob: Blob | undefined;
  let recordedHighlightUrl: string | undefined;

  function openConsentModal(): void {
    currentChallenge = generateParentalGate();
    gatePromptEl.textContent = currentChallenge.promptText;
    gateInputEl.value = '';
    consentErrorEl.textContent = '';
    consentModalEl.hidden = false;
  }

  function openShareModal(): void {
    shareModalEl.hidden = false;
  }

  function syncPhaser(): void {
    if (view === 'hub' || !activeConfig || !activeSession) {
      const completedQuestIds = progressStore.getAllRecords().map((r) => r.questId);
      phaserStage.updateState({
        mode: 'town',
        completedQuestIds,
        revivalRatio: progressStore.getRevivalRatio(FIRST_DISTRICT_QUESTS.length),
        totalSprouts: progressStore.getTotalSprouts(),
      });
      return;
    }

    phaserStage.updateState({
      mode: 'quest',
      questId: activeConfig.questId,
      gameType: activeConfig.gameType,
      viewState: activeSession.getViewState(),
      mood,
      speakerType,
      hintLevel: hint.level,
      totalSprouts: activeSprouts,
      lastSproutsDelta,
      misunderstanding: lastMisunderstanding,
      completed: activeSession.status === 'completed',
    });
  }

  function updateDock(): void {
    const canSpeak = view === 'quest' && activeSession?.status === 'active';
    inputEl.disabled = !canSpeak;
    sendEl.disabled = !canSpeak;
    silenceEl.disabled = !canSpeak;
    inputEl.placeholder = canSpeak
      ? '代输孩子说出的英文（回车发送）...'
      : view === 'quest'
        ? '本委托已完成，点击上方 Play Again 或 Back'
        : '先选一个委托，再代输孩子说的英文...';
    ttsToggleEl.textContent = `朗读: ${ttsEnabled ? '开' : '关'}`;
    sfxToggleEl.textContent = `音效: ${isSfxEnabled() ? '开' : '关'}`;
    exportCorpusEl.textContent = `导出语料 (${corpusEntries.length})`;
  }

  function renderParentModalBody(): void {
    const allRecords = progressStore.getAllRecords();
    const summarySource =
      completion ??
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

    parentSummaryBodyEl.innerHTML = `
      ${latestHtml}
      ${aggHtml}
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

    parentSummaryBodyEl.querySelector('#reopen-consent-btn')?.addEventListener('click', () => {
      parentModalEl.hidden = true;
      openConsentModal();
    });
    parentSummaryBodyEl.querySelector('#open-share-modal-btn')?.addEventListener('click', () => {
      parentModalEl.hidden = true;
      openShareModal();
    });
    parentSummaryBodyEl.querySelector('#reset-progress-btn')?.addEventListener('click', () => {
      progressStore.clear();
      completion = undefined;
      renderStage();
      renderParentModalBody();
      updateDock();
    });
  }

  function renderHub(): void {
    const revivedCount = progressStore.getAllRecords().length;
    const allRevived = revivedCount >= FIRST_DISTRICT_QUESTS.length;
    const cardsHtml = FIRST_DISTRICT_QUESTS.map((config) => {
      const done = progressStore.getRecord(config.questId);
      const starsBadge = done
        ? `<span class="stars-text">${renderStars(done.stars)}</span><span>${formatSprouts(done.bestSprouts, false)}</span>`
        : '<span>Ready to play</span>';
      const featuredTag = FEATURED_VERTICAL_SLICE_IDS.has(config.questId)
        ? '<span class="featured-badge">Featured</span>'
        : '';

      return `<button type="button" class="quest-card" data-quest-id="${escapeHtml(config.questId)}" data-testid="quest-card-${escapeHtml(config.questId)}">
        <div class="quest-card-top">
          <span class="type-badge">${escapeHtml(GAME_TYPE_LABEL[config.gameType])}</span>
          ${featuredTag}
        </div>
        <h2>${escapeHtml(config.title)}</h2>
        <p>${escapeHtml(config.openingLine)}</p>
        <div class="quest-card-footer">${starsBadge}</div>
      </button>`;
    }).join('');

    const districtBanner = allRevived
      ? '<div class="district-complete-banner" data-testid="district-complete-banner">Meadow Lane Fully Revived! Every resident can hear and talk again!</div>'
      : '';

    hudEl.innerHTML = `
      <section class="hub-view" data-testid="hub-view">
        <header class="hub-header">
          <div class="hub-title-group">
            <h1>Sproutalk · Meadow Lane</h1>
            <p>Talk with the town to grow new sprouts!</p>
          </div>
          <div class="topbar-right">
            <div class="revival-pill" data-testid="revival-badge">
              <span>Town Revival: ${revivedCount} / ${FIRST_DISTRICT_QUESTS.length} Revived</span>
            </div>
            <div class="sprout-pill" data-testid="hub-total-sprouts">
              ${renderSproutSvg()}
              <span>${formatSprouts(progressStore.getTotalSprouts())}</span>
            </div>
          </div>
        </header>
        ${districtBanner}
        <div class="quest-grid">${cardsHtml}</div>
      </section>
    `;

    hudEl.querySelectorAll<HTMLButtonElement>('[data-quest-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qid = btn.dataset.questId;
        const found = FIRST_DISTRICT_QUESTS.find((item) => item.questId === qid);
        if (found) startQuest(found);
      });
    });
  }

  function renderQuest(): void {
    if (!activeConfig || !activeSession) return;
    const viewState = activeSession.getViewState();
    const dragonMood = viewState.gameType === 'grand_quest' ? viewState.dragonMood : undefined;
    const showPartner = Boolean(partnerLine) || hint.level >= 2;
    const questDone = activeSession.status === 'completed';
    const isTypingOnly = consentStore.get()?.mode === 'typing_only';
    const micDisabled = questDone || isTypingOnly;
    const micLabel = isTypingOnly
      ? 'Typing Mode'
      : isMicListening
        ? 'Listening...'
        : 'Tap to Talk';

    const keywordsHtml =
      hint.level === 2 && hint.keywords && hint.keywords.length > 0
        ? `<div class="hint-chips" data-testid="hint-keywords">${hint.keywords
            .map((word) => `<span class="hint-chip">${escapeHtml(word)}</span>`)
            .join('')}</div>`
        : '';

    const modelHtml =
      hint.level === 3 && hint.modelSentence
        ? `<div class="hint-model" data-testid="hint-model">Try: &ldquo;${escapeHtml(hint.modelSentence)}&rdquo;</div>`
        : '';

    const partnerHtml = showPartner
      ? `<div class="partner-bubble" data-testid="partner-bubble">
          ${partnerLine ? `<span>${escapeHtml(partnerLine)}</span>` : '<span>Sprout Buddy says:</span>'}
          ${keywordsHtml}
          ${modelHtml}
        </div>`
      : '';

    const completionHtml = completion
      ? `<div class="completion-banner" data-testid="completion-banner">
          <div class="completion-info">
            <h3>Quest Complete!</h3>
            <div>
              <span class="stars-text" data-testid="completion-stars">${renderStars(completion.stars)}</span>
              &nbsp;&middot;&nbsp;
              <span>${formatSprouts(completion.totalSprouts, false)} earned!</span>
            </div>
          </div>
          <div class="completion-actions">
            <button type="button" class="btn-soft" id="open-share-btn" data-testid="open-share-btn">Share Clip</button>
            <button type="button" class="btn-soft" id="play-again-btn" data-testid="play-again-btn">Play Again</button>
            <button type="button" class="btn-primary" id="finish-back-btn" data-testid="finish-back-btn">Back to Town</button>
          </div>
        </div>`
      : '';

    hudEl.innerHTML = `
      <section class="quest-view" data-testid="quest-view">
        <div class="quest-topbar">
          <div class="topbar-left">
            <button type="button" class="btn-soft" id="back-to-hub" data-testid="back-to-hub">Back</button>
            <h2 class="quest-title">${escapeHtml(activeConfig.title)}</h2>
          </div>
          <div class="topbar-right">
            <div class="sprout-pill ${lastSproutsDelta > 0 ? 'pop' : ''}" data-testid="quest-sprouts">
              ${renderSproutSvg()}
              <span>${formatSprouts(activeSprouts)}</span>
            </div>
            <button type="button" class="btn-soft" id="restart-quest" data-testid="restart-quest">Replay</button>
          </div>
        </div>

        <div class="dialogue-area">
          <div class="resident-row">
            <div class="resident-avatar" data-testid="resident-avatar" data-speaker-type="${escapeHtml(speakerType)}">
              ${renderResidentSvg(speakerType, mood, speakerType === 'grand_quest' ? dragonMood : undefined)}
            </div>
            <div class="speech-bubble mood-${escapeHtml(mood)}" data-testid="resident-bubble">
              <div class="speech-text">${escapeHtml(residentLine)}</div>
              <div class="bubble-actions">
                <button type="button" class="btn-soft" id="replay-tts" data-testid="replay-tts" aria-label="Listen again">Listen</button>
                <button
                  type="button"
                  class="btn-mic ${isMicListening ? 'is-listening' : ''}"
                  id="mic-talk-btn"
                  data-testid="mic-talk-btn"
                  ${micDisabled ? 'disabled' : ''}
                >${micLabel}</button>
              </div>
            </div>
          </div>
          ${micStatusNote ? `<div class="mic-status-note">${escapeHtml(micStatusNote)}</div>` : ''}
          ${partnerHtml}
        </div>

        <div class="visual-stage" data-testid="visual-stage">
          ${renderQuestVisualStage(viewState, activeConfig, hint.level >= 1)}
        </div>

        ${completionHtml}
      </section>
    `;

    hudEl.querySelector('#back-to-hub')?.addEventListener('click', goToHub);
    hudEl.querySelector('#restart-quest')?.addEventListener('click', () => {
      if (activeConfig) startQuest(activeConfig);
    });
    hudEl.querySelector('#replay-tts')?.addEventListener('click', () => {
      if (residentLine) {
        stopSpeaking();
        void speak(residentLine);
      }
    });
    hudEl.querySelector('#mic-talk-btn')?.addEventListener('click', () => {
      void handleMicButtonClick();
    });
    hudEl.querySelector('#open-share-btn')?.addEventListener('click', openShareModal);
    hudEl.querySelector('#play-again-btn')?.addEventListener('click', () => {
      if (activeConfig) startQuest(activeConfig);
    });
    hudEl.querySelector('#finish-back-btn')?.addEventListener('click', goToHub);
  }

  function renderStage(): void {
    if (view === 'hub') {
      renderHub();
    } else {
      renderQuest();
    }
    syncPhaser();
  }

  function applyTurnAlternatives(
    session: QuestSession,
    config: QuestConfig,
    alternatives: readonly Alternative[],
  ): QuestTurnResult {
    const prevView = session.getViewState();
    const prevHintLevel = hint.level;
    const result = session.submitInput(alternatives);

    if (alternatives.length > 0) {
      telemetryStore.track('turn_total');
      if (result.dialogue.kind === 'resolved' || result.dialogue.kind === 'clarify') {
        telemetryStore.track('turn_understood');
      }
      corpusEntries.push({
        scene: session.scene.sceneId,
        heard: alternatives[0].transcript,
        questId: session.questId,
        expectedIntent: result.dialogue.intent ?? 'unknown',
        outcomeKind: result.dialogue.kind,
      });
    }

    speakerType =
      prevView.gameType === 'grand_quest' && prevView.stage === 1
        ? 'magic_shop'
        : config.gameType;
    residentLine = result.residentLine;
    partnerLine = result.partnerLine;
    mood = result.mood;
    hint = result.dialogue.hint;
    lastSproutsDelta = result.sproutsEarned;
    lastMisunderstanding = result.misunderstanding;
    activeSprouts = result.totalSprouts;
    completion = result.completion;

    if (completion) {
      progressStore.recordCompletion(completion);
      telemetryStore.track('quest_complete');
    }

    renderStage();
    updateDock();
    triggerTurnSfx(result, prevHintLevel);

    if (ttsEnabled) {
      stopSpeaking();
      void speak(result.residentLine);
    }
    return result;
  }

  async function handleMicButtonClick(): Promise<void> {
    if (!activeConfig || !activeSession || activeSession.status !== 'active') return;
    if (consentStore.get()?.mode === 'typing_only') return;

    if (isMicListening) {
      micAbort?.abort();
      micAbort = undefined;
      isMicListening = false;
      renderStage();
      return;
    }

    if (speechRecognitionSupport() === 'none') {
      micStatusNote = 'Mic speech API unavailable in this browser — type in the WoZ bar below!';
      renderStage();
      return;
    }

    const session = activeSession;
    const config = activeConfig;
    const abort = new AbortController();
    micAbort = abort;
    isMicListening = true;
    micStatusNote = 'Listening in English...';
    playMicStart();
    stopSpeaking();
    renderStage();

    const heard = await browserSpeech.listen(
      { vocabulary: session.scene.vocabulary, timeoutMs: 8000 },
      abort.signal,
    );

    if (abort.signal.aborted || session !== activeSession) return;
    isMicListening = false;
    micAbort = undefined;

    if (heard.error) {
      micStatusNote = `Mic note (${heard.error}) — try again or use the WoZ bar below!`;
      renderStage();
      return;
    }

    micStatusNote =
      heard.alternatives.length > 0
        ? `Heard: "${heard.alternatives[0].transcript}"`
        : '';
    applyTurnAlternatives(session, config, heard.alternatives);
  }

  function stopListeningLoop(): void {
    activeAbort?.abort();
    activeAbort = undefined;
    activeTypedInput = undefined;
    micAbort?.abort();
    micAbort = undefined;
    isMicListening = false;
    micStatusNote = '';
    stopSpeaking();
  }

  function goToHub(): void {
    stopListeningLoop();
    view = 'hub';
    activeConfig = undefined;
    activeSession = undefined;
    renderStage();
    updateDock();
    (document.activeElement as HTMLElement | null)?.blur?.();
  }

  async function runListenLoop(
    session: QuestSession,
    config: QuestConfig,
    typedInput: TypedSpeechInput,
    signal: AbortSignal,
  ): Promise<void> {
    while (!signal.aborted && session.status !== 'completed') {
      const heard = await typedInput.listen({ vocabulary: session.scene.vocabulary }, signal);
      if (signal.aborted || session !== activeSession) break;

      const result = applyTurnAlternatives(session, config, heard.alternatives);
      if (result.status !== 'completed') {
        inputEl.focus();
      } else {
        break;
      }
    }
  }

  function startQuest(config: QuestConfig): void {
    stopListeningLoop();
    telemetryStore.track('quest_start');

    const session = createQuestSession(config);
    const typedInput = new TypedSpeechInput();
    const abort = new AbortController();

    view = 'quest';
    activeConfig = config;
    activeSession = session;
    activeTypedInput = typedInput;
    activeAbort = abort;

    residentLine = config.openingLine;
    partnerLine = undefined;
    mood = 'neutral';
    speakerType = config.gameType;
    hint = { level: 0, usedModelSentence: false };
    activeSprouts = 0;
    lastSproutsDelta = 0;
    lastMisunderstanding = false;
    completion = undefined;

    renderStage();
    updateDock();
    inputEl.value = '';
    inputEl.focus();

    if (ttsEnabled) {
      stopSpeaking();
      void speak(config.openingLine);
    }

    void runListenLoop(session, config, typedInput, abort.signal);
  }

  // 家长同意门槛事件
  consentVoiceBtn.addEventListener('click', () => {
    if (!verifyParentalGate(currentChallenge, gateInputEl.value)) {
      consentErrorEl.textContent = '请先输入正确的家长算术验证答案。';
      return;
    }
    consentStore.save('voice');
    telemetryStore.track('consent_voice');
    consentModalEl.hidden = true;
    renderStage();
  });

  consentTypingBtn.addEventListener('click', () => {
    consentStore.save('typing_only');
    telemetryStore.track('consent_typing_only');
    consentModalEl.hidden = true;
    renderStage();
  });

  // 微信引导事件
  previewWechatBtn.addEventListener('click', () => {
    telemetryStore.track('wechat_guide_shown');
    wechatGuideEl.hidden = false;
  });
  closeWechatGuideBtn.addEventListener('click', () => {
    wechatGuideEl.hidden = true;
  });

  // 录屏分享事件
  closeShareModalBtn.addEventListener('click', () => {
    shareModalEl.hidden = true;
  });
  recordHighlightBtn.addEventListener('click', async () => {
    const canvas = phaserHostEl.querySelector('canvas');
    if (!canvas) {
      shareStatusEl.textContent = '未找到舞台画布，请使用下方 iPad 系统录屏引导。';
      return;
    }
    recordHighlightBtn.disabled = true;
    shareStatusEl.textContent = '正在录制 5 秒舞台片段...';
    try {
      const res = await captureStageHighlightClip(canvas, 5000);
      recordedHighlightBlob = res.blob;
      if (recordedHighlightUrl) URL.revokeObjectURL(recordedHighlightUrl);
      recordedHighlightUrl = URL.createObjectURL(res.blob);
      shareVideoEl.src = recordedHighlightUrl;
      shareVideoEl.hidden = false;
      downloadHighlightEl.href = recordedHighlightUrl;
      downloadHighlightEl.download = `sproutalk-highlight.${res.mimeType.includes('mp4') ? 'mp4' : 'webm'}`;
      downloadHighlightEl.hidden = false;
      shareNativeBtn.disabled = typeof (navigator as Navigator & { share?: unknown }).share !== 'function';
      shareStatusEl.textContent = `录制完成（${res.mimeType}，${res.sizeBytes} bytes）`;
      telemetryStore.track('share_recorded');
    } catch (err) {
      shareStatusEl.textContent = String(err);
    } finally {
      recordHighlightBtn.disabled = false;
    }
  });
  shareNativeBtn.addEventListener('click', async () => {
    if (!recordedHighlightBlob) return;
    telemetryStore.track('share_triggered');
    const outcome = await shareHighlightClip(recordedHighlightBlob);
    shareStatusEl.textContent =
      outcome === 'shared'
        ? '已唤起系统分享！'
        : outcome === 'unsupported'
          ? '当前浏览器不支持系统分享，请点击下载视频或使用 iPad 系统录屏。'
          : '已取消分享。';
  });

  // 控制台表单与按钮
  formEl.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!activeTypedInput || !activeSession || activeSession.status !== 'active') return;
    const text = inputEl.value.trim();
    if (!text) return;
    inputEl.value = '';
    activeTypedInput.submit(text);
  });

  silenceEl.addEventListener('click', () => {
    if (!activeTypedInput || !activeSession || activeSession.status !== 'active') return;
    activeTypedInput.submit('');
  });

  ttsToggleEl.addEventListener('click', () => {
    ttsEnabled = !ttsEnabled;
    if (!ttsEnabled) stopSpeaking();
    updateDock();
  });

  sfxToggleEl.addEventListener('click', () => {
    setSfxEnabled(!isSfxEnabled());
    updateDock();
  });

  exportCorpusEl.addEventListener('click', () => {
    downloadCorpusJsonl(corpusEntries);
  });

  parentSummaryBtn.addEventListener('click', () => {
    renderParentModalBody();
    parentModalEl.hidden = false;
  });

  closeParentModalEl.addEventListener('click', () => {
    parentModalEl.hidden = true;
  });

  parentModalEl.addEventListener('click', (event) => {
    if (event.target === parentModalEl) {
      parentModalEl.hidden = true;
    }
  });

  renderStage();
  updateDock();

  if (isWeChat) {
    telemetryStore.track('wechat_guide_shown');
    wechatGuideEl.hidden = false;
  }
  if (!consentStore.get()) {
    openConsentModal();
  }
}
