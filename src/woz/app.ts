// 阶段 1 真人扮演（WoZ）原型应用控制器。
// 严格遵守：#game-stage 内零中文；游戏规则全部由 src/quests/ 驱动；大人通过 TypedSpeechInput 代输话语。

import { speak, stopSpeaking } from '../audio/tts';
import { FIRST_DISTRICT_QUESTS } from '../content/quests';
import type { HintState } from '../dialogue/types';
import type { GameType } from '../language/types';
import { createQuestSession } from '../quests';
import type {
  QuestCompletion,
  QuestConfig,
  QuestSession,
  ReactionMood,
} from '../quests/types';
import { TypedSpeechInput } from '../speech/typed-input';
import { downloadCorpusJsonl, type RecordedUtterance } from './corpus-log';
import { renderQuestVisualStage } from './stage-renderers';
import { renderResidentSvg, renderSproutSvg } from './svg-art';

interface QuestProgress {
  stars: 1 | 2 | 3;
  bestSprouts: number;
  lastCompletion?: QuestCompletion;
}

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

/** 挂载真人扮演可玩原型到指定根节点。 */
export function mountWozApp(root: HTMLElement): void {
  root.innerHTML = `
    <main id="game-stage" aria-live="polite"></main>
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
        <button type="button" class="dock-btn" id="woz-export-corpus" data-testid="woz-export-corpus">导出语料 (0)</button>
        <button type="button" class="dock-btn" id="woz-parent-summary" data-testid="woz-parent-summary">家长摘要</button>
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

  const stageEl = root.querySelector<HTMLElement>('#game-stage')!;
  const formEl = root.querySelector<HTMLFormElement>('#woz-form')!;
  const inputEl = root.querySelector<HTMLInputElement>('#woz-input')!;
  const sendEl = root.querySelector<HTMLButtonElement>('#woz-send')!;
  const silenceEl = root.querySelector<HTMLButtonElement>('#woz-silence')!;
  const ttsToggleEl = root.querySelector<HTMLButtonElement>('#woz-tts-toggle')!;
  const exportCorpusEl = root.querySelector<HTMLButtonElement>('#woz-export-corpus')!;
  const parentSummaryBtn = root.querySelector<HTMLButtonElement>('#woz-parent-summary')!;
  const parentModalEl = root.querySelector<HTMLElement>('#parent-summary-modal')!;
  const parentSummaryBodyEl = root.querySelector<HTMLElement>('#parent-summary-body')!;
  const closeParentModalEl = root.querySelector<HTMLButtonElement>('#close-parent-summary')!;

  let view: 'hub' | 'quest' = 'hub';
  const progress = new Map<string, QuestProgress>();
  const corpusEntries: RecordedUtterance[] = [];
  let ttsEnabled = true;

  let activeConfig: QuestConfig | undefined;
  let activeSession: QuestSession | undefined;
  let activeTypedInput: TypedSpeechInput | undefined;
  let activeAbort: AbortController | undefined;

  let residentLine = '';
  let partnerLine: string | undefined;
  let mood: ReactionMood = 'neutral';
  let speakerType: GameType = 'lost_and_found';
  let hint: HintState = { level: 0, usedModelSentence: false };
  let activeSprouts = 0;
  let sproutPopping = false;
  let completion: QuestCompletion | undefined;
  let lastCompletionOverall: QuestCompletion | undefined;

  function totalTownSprouts(): number {
    let sum = 0;
    for (const item of progress.values()) {
      sum += item.bestSprouts;
    }
    return sum;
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
    exportCorpusEl.textContent = `导出语料 (${corpusEntries.length})`;
  }

  function renderParentModalBody(): void {
    const summarySource =
      completion ??
      (activeConfig ? progress.get(activeConfig.questId)?.lastCompletion : undefined) ??
      lastCompletionOverall;

    if (!summarySource) {
      parentSummaryBodyEl.innerHTML =
        '<p>完成任意一个委托后，这里会展示孩子的四项“用会”指标（理解率、平均英文词数、最高提示级别、自创组合数）。</p>';
      return;
    }

    const ratePct = Math.round(summarySource.summary.understandingRate * 100);
    const questTitle =
      FIRST_DISTRICT_QUESTS.find((q) => q.questId === summarySource.questId)?.title ??
      summarySource.questId;
    parentSummaryBodyEl.innerHTML = `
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
      </div>
      <p style="font-size:13px;color:#475569;">说明：搞笑误会不扣分，只要开口就会长话芽；若第 3 级才用示范句，下次会优先引导孩子独立组合关键词。</p>
    `;
  }

  function renderHub(): void {
    const cardsHtml = FIRST_DISTRICT_QUESTS.map((config) => {
      const done = progress.get(config.questId);
      const starsBadge = done
        ? `<span class="stars-text">${renderStars(done.stars)}</span><span>${formatSprouts(done.bestSprouts, false)}</span>`
        : '<span>Ready to play</span>';

      return `<button type="button" class="quest-card" data-quest-id="${escapeHtml(config.questId)}" data-testid="quest-card-${escapeHtml(config.questId)}">
        <div class="quest-card-top">
          <span class="type-badge">${escapeHtml(GAME_TYPE_LABEL[config.gameType])}</span>
        </div>
        <h2>${escapeHtml(config.title)}</h2>
        <p>${escapeHtml(config.openingLine)}</p>
        <div class="quest-card-footer">${starsBadge}</div>
      </button>`;
    }).join('');

    stageEl.innerHTML = `
      <section class="hub-view" data-testid="hub-view">
        <header class="hub-header">
          <div class="hub-title-group">
            <h1>Sproutalk</h1>
            <p>Talk with the town to grow new sprouts!</p>
          </div>
          <div class="sprout-pill" data-testid="hub-total-sprouts">
            ${renderSproutSvg()}
            <span>${formatSprouts(totalTownSprouts())}</span>
          </div>
        </header>
        <div class="quest-grid">${cardsHtml}</div>
      </section>
    `;

    stageEl.querySelectorAll<HTMLButtonElement>('[data-quest-id]').forEach((btn) => {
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

    stageEl.innerHTML = `
      <section class="quest-view" data-testid="quest-view">
        <div class="quest-topbar">
          <div class="topbar-left">
            <button type="button" class="btn-soft" id="back-to-hub" data-testid="back-to-hub">Back</button>
            <h2 class="quest-title">${escapeHtml(activeConfig.title)}</h2>
          </div>
          <div class="topbar-right">
            <div class="sprout-pill ${sproutPopping ? 'pop' : ''}" data-testid="quest-sprouts">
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
              <button type="button" class="btn-soft" id="replay-tts" data-testid="replay-tts" aria-label="Listen again">Listen</button>
            </div>
          </div>
          ${partnerHtml}
        </div>

        <div class="visual-stage" data-testid="visual-stage">
          ${renderQuestVisualStage(viewState, activeConfig, hint.level >= 1)}
        </div>

        ${completionHtml}
      </section>
    `;

    stageEl.querySelector('#back-to-hub')?.addEventListener('click', goToHub);
    stageEl.querySelector('#restart-quest')?.addEventListener('click', () => {
      if (activeConfig) startQuest(activeConfig);
    });
    stageEl.querySelector('#replay-tts')?.addEventListener('click', () => {
      if (residentLine) {
        stopSpeaking();
        void speak(residentLine);
      }
    });
    stageEl.querySelector('#play-again-btn')?.addEventListener('click', () => {
      if (activeConfig) startQuest(activeConfig);
    });
    stageEl.querySelector('#finish-back-btn')?.addEventListener('click', goToHub);
  }

  function renderStage(): void {
    if (view === 'hub') {
      renderHub();
    } else {
      renderQuest();
    }
  }

  function stopListeningLoop(): void {
    activeAbort?.abort();
    activeAbort = undefined;
    activeTypedInput = undefined;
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

      const prevView = session.getViewState();
      const result = session.submitInput(heard.alternatives);
      if (heard.alternatives.length > 0) {
        corpusEntries.push({
          scene: session.scene.sceneId,
          heard: heard.alternatives[0].transcript,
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
      sproutPopping = result.sproutsEarned > 0;
      activeSprouts = result.totalSprouts;
      completion = result.completion;

      if (completion) {
        lastCompletionOverall = completion;
        const prev = progress.get(config.questId);
        progress.set(config.questId, {
          stars: prev && prev.stars > completion.stars ? prev.stars : completion.stars,
          bestSprouts: Math.max(prev?.bestSprouts ?? 0, completion.totalSprouts),
          lastCompletion: completion,
        });
      }

      renderStage();
      updateDock();

      if (ttsEnabled) {
        stopSpeaking();
        void speak(result.residentLine);
      }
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
    sproutPopping = false;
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
