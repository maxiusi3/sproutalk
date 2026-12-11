/**
 * [INPUT]: 依赖 src/audio/voice-magic、src/content/quests、src/dialogue、src/quests 与 src/woz 渲染器
 * [OUTPUT]: 导出 escapeHtml、renderStars、formatSprouts、renderHubHtml、renderQuestHtml 与 renderGalleryHudHtml
 * [POS]: src/game 的纯英文舞台 HUD 模板层，受 lint-invariants 零中文门禁保护
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { VOICE_MAGIC_PRESETS, type VoiceMagicPreset } from '../audio/voice-magic';
import { FIRST_DISTRICT_QUESTS } from '../content/quests';
import { computeBuddySingAlong, type RhythmicChant } from '../dialogue/chant';
import type { HintState } from '../dialogue/types';
import type { GameType } from '../language/types';
import type {
  QuestCompletion,
  QuestConfig,
  QuestViewState,
  ReactionMood,
} from '../quests/types';
import type { QuestRecord } from '../storage/progress';
import { renderQuestVisualStage } from '../woz/stage-renderers';
import { renderResidentSvg, renderSproutSvg } from '../woz/svg-art';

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

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderStars(stars: 1 | 2 | 3): string {
  return '★'.repeat(stars) + '☆'.repeat(3 - stars);
}

export function formatSprouts(count: number, capitalized = true): string {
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

export interface HubHudModel {
  readonly revivedCount: number;
  readonly totalSprouts: number;
  readonly getRecord: (questId: string) => QuestRecord | undefined;
}

export function renderHubHtml(model: HubHudModel): string {
  const allRevived = model.revivedCount >= FIRST_DISTRICT_QUESTS.length;
  const cardsHtml = FIRST_DISTRICT_QUESTS.map((config) => {
    const done = model.getRecord(config.questId);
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

  return `
    <section class="hub-view" data-testid="hub-view">
      <header class="hub-header">
        <div class="hub-title-group">
          <h1>Sproutalk · Meadow Lane</h1>
          <p>Talk with the town to grow new sprouts!</p>
        </div>
        <div class="topbar-right">
          <div class="revival-pill" data-testid="revival-badge">
            <span>Town Revival: ${model.revivedCount} / ${FIRST_DISTRICT_QUESTS.length} Revived</span>
          </div>
          <div class="sprout-pill" data-testid="hub-total-sprouts">
            ${renderSproutSvg()}
            <span>${formatSprouts(model.totalSprouts)}</span>
          </div>
        </div>
      </header>
      ${districtBanner}
      <div class="quest-grid">${cardsHtml}</div>
    </section>
  `;
}

export interface QuestHudModel {
  readonly config: QuestConfig;
  readonly viewState: QuestViewState;
  readonly questDone: boolean;
  readonly isTypingOnly: boolean;
  readonly isMicListening: boolean;
  readonly micStatusNote: string;
  readonly residentLine: string;
  readonly partnerLine?: string;
  readonly mood: ReactionMood;
  readonly speakerType: GameType;
  readonly hint: HintState;
  readonly activeSprouts: number;
  readonly lastSproutsDelta: number;
  readonly completion?: QuestCompletion;
  readonly chantPlayCount: number;
  readonly activeChant?: RhythmicChant;
  readonly activeChantLineIndex: number;
  readonly chantStopBeatReady: boolean;
  readonly isChantPlaying: boolean;
  readonly voiceMagicPreset: VoiceMagicPreset;
  readonly voiceMagicPhase: 'idle' | 'recording' | 'playing';
  readonly voiceMagicNote: string;
}

export function renderQuestHtml(model: QuestHudModel): string {
  const { config, viewState, hint } = model;
  const dragonMood = viewState.gameType === 'grand_quest' ? viewState.dragonMood : undefined;
  const showPartner = Boolean(model.partnerLine) || hint.level >= 2;
  const micDisabled = model.questDone || model.isTypingOnly;
  const micLabel = model.isTypingOnly
    ? 'Typing Mode'
    : model.isMicListening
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
        <span class="baby-buddy-tag">Baby Sprout</span>
        ${model.partnerLine ? `<span>${escapeHtml(model.partnerLine)}</span>` : '<span>Ooh, teach me!</span>'}
        ${keywordsHtml}
        ${modelHtml}
      </div>`
    : '';

  const singAlong = computeBuddySingAlong(model.chantPlayCount);
  const chantPanelHtml = model.activeChant
    ? `<div class="chant-panel" data-testid="chant-panel">
        <div class="chant-header">
          <span class="chant-buddy-badge" data-testid="chant-buddy-badge">${escapeHtml(singAlong.label)}</span>
        </div>
        <div class="chant-lines">
          ${model.activeChant.lines
            .map(
              (line, idx) =>
                `<div class="chant-line ${idx === model.activeChantLineIndex ? 'is-active' : ''}">${escapeHtml(line.text)}</div>`,
            )
            .join('')}
        </div>
        ${
          model.chantStopBeatReady
            ? `<div class="chant-blank-cue" data-testid="chant-blank-cue">${escapeHtml(model.activeChant.blankCue)}</div>`
            : ''
        }
      </div>`
    : '';

  const echoDisabled = model.isTypingOnly || model.voiceMagicPreset === 'off';
  const echoBtnLabel = model.isTypingOnly
    ? 'Mic Off'
    : model.voiceMagicPhase === 'recording'
      ? 'Listening...'
      : model.voiceMagicPhase === 'playing'
        ? 'Playing...'
        : 'Magic Echo';

  const voiceMagicBarHtml = `
    <div class="voice-magic-bar" data-testid="voice-magic-bar">
      <span class="voice-magic-label">Voice Magic:</span>
      ${VOICE_MAGIC_PRESETS.map(
        (spec) => `<button
          type="button"
          class="voice-magic-pill ${model.voiceMagicPreset === spec.id ? 'is-selected' : ''}"
          data-voice-preset="${escapeHtml(spec.id)}"
          data-testid="voice-magic-preset-${escapeHtml(spec.id)}"
        >${escapeHtml(spec.label)}</button>`,
      ).join('')}
      <button
        type="button"
        class="btn-magic-echo ${model.voiceMagicPhase !== 'idle' ? 'is-active' : ''}"
        id="voice-magic-echo-btn"
        data-testid="voice-magic-echo-btn"
        ${echoDisabled ? 'disabled' : ''}
      >${echoBtnLabel}</button>
      ${model.voiceMagicNote ? `<span class="voice-magic-note" data-testid="voice-magic-note">${escapeHtml(model.voiceMagicNote)}</span>` : ''}
    </div>
  `;

  const completionHtml = model.completion
    ? `<div class="completion-banner" data-testid="completion-banner">
        <div class="completion-info">
          <h3>Quest Complete!</h3>
          <div>
            <span class="stars-text" data-testid="completion-stars">${renderStars(model.completion.stars)}</span>
            &nbsp;&middot;&nbsp;
            <span>${formatSprouts(model.completion.totalSprouts, false)} earned!</span>
          </div>
        </div>
        <div class="completion-actions">
          <button type="button" class="btn-chant" id="celebration-chant-btn" data-testid="celebration-chant-btn">Sing Our Chant!</button>
          <button type="button" class="btn-soft" id="open-share-btn" data-testid="open-share-btn">Share Clip</button>
          <button type="button" class="btn-soft" id="play-again-btn" data-testid="play-again-btn">Play Again</button>
          <button type="button" class="btn-primary" id="finish-back-btn" data-testid="finish-back-btn">Back to Town</button>
        </div>
      </div>`
    : '';

  return `
    <section class="quest-view" data-testid="quest-view">
      <div class="quest-topbar">
        <div class="topbar-left">
          <button type="button" class="btn-soft" id="back-to-hub" data-testid="back-to-hub">Back</button>
          <h2 class="quest-title">${escapeHtml(config.title)}</h2>
        </div>
        <div class="topbar-right">
          <div class="sprout-pill ${model.lastSproutsDelta > 0 ? 'pop' : ''}" data-testid="quest-sprouts">
            ${renderSproutSvg()}
            <span>${formatSprouts(model.activeSprouts)}</span>
          </div>
          <button type="button" class="btn-soft" id="restart-quest" data-testid="restart-quest">Replay</button>
        </div>
      </div>

      <div class="dialogue-area">
        <div class="resident-row">
          <div class="resident-avatar" data-testid="resident-avatar" data-speaker-type="${escapeHtml(model.speakerType)}">
            ${renderResidentSvg(model.speakerType, model.mood, model.speakerType === 'grand_quest' ? dragonMood : undefined)}
          </div>
          <div class="speech-bubble mood-${escapeHtml(model.mood)}" data-testid="resident-bubble">
            <div class="speech-text">${escapeHtml(model.residentLine)}</div>
            <div class="bubble-actions">
              <button type="button" class="btn-soft" id="replay-tts" data-testid="replay-tts" aria-label="Listen again">Listen</button>
              <button
                type="button"
                class="btn-chant ${model.isChantPlaying ? 'is-playing' : ''}"
                id="play-chant-btn"
                data-testid="play-chant-btn"
                ${model.questDone ? 'disabled' : ''}
              >${model.isChantPlaying ? 'Stop Chant' : 'Chant!'}</button>
              <button
                type="button"
                class="btn-mic ${model.isMicListening ? 'is-listening' : ''}"
                id="mic-talk-btn"
                data-testid="mic-talk-btn"
                ${micDisabled ? 'disabled' : ''}
              >${micLabel}</button>
            </div>
          </div>
        </div>
        ${model.micStatusNote ? `<div class="mic-status-note">${escapeHtml(model.micStatusNote)}</div>` : ''}
        ${chantPanelHtml}
        ${partnerHtml}
        ${voiceMagicBarHtml}
      </div>

      <div class="visual-stage" data-testid="visual-stage">
        ${renderQuestVisualStage(viewState, config, hint.level >= 1)}
      </div>

      ${completionHtml}
    </section>
  `;
}

export function renderGalleryHudHtml(): string {
  return `
    <section class="gallery-hud" data-testid="gallery-view">
      <div class="quest-topbar">
        <div class="topbar-left">
          <h2 class="quest-title">Sproutalk Storybook Asset Gallery</h2>
        </div>
        <div class="topbar-right">
          <button type="button" class="btn-soft" id="exit-gallery-btn" data-testid="exit-gallery-btn">Enter Meadow Lane</button>
        </div>
      </div>
    </section>
  `;
}
