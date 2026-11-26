// 阶段 4 垂直切片主应用控制器：Phaser 3 绘本舞台 + 全英文 HUD + 真实麦克风/WoZ 双输入 + 本地“用会”持久化。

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
import { BrowserSpeechInput } from '../speech/browser-input';
import { speechRecognitionSupport } from '../speech/browser-recognition';
import { TypedSpeechInput } from '../speech/typed-input';
import { createProgressStore } from '../storage/progress';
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

/** 挂载垂直切片与 WoZ 测试工作台到指定根节点。 */
export function mountSproutalkApp(root: HTMLElement): void {
  root.innerHTML = `
    <main id="game-stage" aria-live="polite">
      <div id="phaser-stage-host" class="phaser-stage-host" data-testid="phaser-stage"></div>
      <div id="hud-root" class="hud-root"></div>
    </main>
    <footer id="woz-operator-dock" aria-label="大人测试控制台">
      <div class="dock-inner">
        <span class="dock-tag">WoZ 测试台</span>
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
        <a href="./speech-spike.html" class="dock-link">语音验证页</a>
      </div>
    </footer>
    <div id="parent-summary-modal" class="modal-backdrop" data-testid="parent-summary-modal" hidden>
      <div class="modal-card">
        <div class="modal-header">
          <h3>家长试玩学习摘要（不评分 · 看“用会”）</h3>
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
  const parentModalEl = root.querySelector<HTMLElement>('#parent-summary-modal')!;
  const parentSummaryBodyEl = root.querySelector<HTMLElement>('#parent-summary-body')!;
  const closeParentModalEl = root.querySelector<HTMLButtonElement>('#close-parent-summary')!;

  const phaserStage = createPhaserStage(phaserHostEl);
  const progressStore = createProgressStore();
  const browserSpeech = new BrowserSpeechInput();
  const corpusEntries: RecordedUtterance[] = [];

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
      <p style="font-size:13px;color:#475569;">说明：搞笑误会不扣分，只要开口就会长话芽；所有记录仅保存在当前浏览器本地。</p>
      <div class="modal-footer-actions">
        <button type="button" class="btn-soft" id="reset-progress-btn" data-testid="reset-progress-btn">重置本地进度</button>
      </div>
    `;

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
                  ${questDone ? 'disabled' : ''}
                >${isMicListening ? 'Listening...' : 'Tap to Talk'}</button>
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
}
