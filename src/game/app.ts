/**
 * [INPUT]: 依赖 src/audio、src/compliance、src/content、src/dialogue、src/quests、src/speech、src/storage、src/telemetry、src/woz 与 src/game 子模块
 * [OUTPUT]: 导出 mountSproutalkApp，编排 9 委托完整区域、Canvas2D 绘本舞台、?scene=gallery 展台与语音交互循环
 * [POS]: src/game 的精简主应用编排器，将 DOM 骨架、纯英文 HUD 与中文家长弹窗分别委托给 shell-template、hud-render 与 modals
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

import { playRhythmicChant } from '../audio/chant-player';
import {
  disposeSfxAudio,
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
import { VoiceMagicController, type VoiceMagicPreset } from '../audio/voice-magic';
import { createConsentStore } from '../compliance/consent';
import { FIRST_DISTRICT_QUESTS } from '../content/quests';
import {
  composeCelebrationChant,
  computeBuddySingAlong,
  createChantUsageStore,
  getQuestChant,
  type RhythmicChant,
} from '../dialogue/chant';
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
import { createTelemetryStore } from '../telemetry/analytics';
import { downloadCorpusJsonl, type RecordedUtterance } from '../woz/corpus-log';
import { renderGalleryHudHtml, renderHubHtml, renderQuestHtml } from './hud-render';
import { createModalsController } from './modals';
import { registerAppServiceWorker } from './pwa';
import { mountAppShell } from './shell-template';
import { createStorybookStage } from './stage/canvas-stage';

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

function readSceneParam(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return new URLSearchParams(window.location.search).get('scene');
  } catch {
    return null;
  }
}

/** 挂载第一版《话芽镇 Sproutalk》完整体验与家长控制台到指定根节点。 */
export function mountSproutalkApp(root: HTMLElement): void {
  const isWeChat = /MicroMessenger/i.test(navigator.userAgent);
  const isGalleryBoot = readSceneParam() === 'gallery';

  const els = mountAppShell(root);
  const stage = createStorybookStage(els.stageHostEl);
  const progressStore = createProgressStore();
  const chantUsageStore = createChantUsageStore();
  const consentStore = createConsentStore();
  const telemetryStore = createTelemetryStore();
  const browserSpeech = new BrowserSpeechInput();
  const voiceMagic = new VoiceMagicController();
  const corpusEntries: RecordedUtterance[] = [];

  telemetryStore.track('app_open');

  let view: 'hub' | 'quest' | 'gallery' = isGalleryBoot ? 'gallery' : 'hub';
  let ttsEnabled = true;

  let activeConfig: QuestConfig | undefined;
  let activeSession: QuestSession | undefined;
  let activeTypedInput: TypedSpeechInput | undefined;
  let activeAbort: AbortController | undefined;
  let micAbort: AbortController | undefined;
  let isMicListening = false;
  let micStatusNote = '';

  let chantAbort: AbortController | undefined;
  let activeChant: RhythmicChant | undefined;
  let activeChantLineIndex = -1;
  let chantStopBeatReady = false;
  let isChantPlaying = false;

  let voiceMagicPreset: VoiceMagicPreset = 'baby_sprout';
  let lastEnabledVoiceMagicPreset: Exclude<VoiceMagicPreset, 'off'> = 'baby_sprout';
  let voiceMagicAbort: AbortController | undefined;
  let voiceMagicPhase: 'idle' | 'recording' | 'playing' = 'idle';
  let voiceMagicNote = '';
  let spokenPhrasesInQuest: string[] = [];
  let speechEpoch = 0;

  let residentLine = '';
  let partnerLine: string | undefined;
  let mood: ReactionMood = 'neutral';
  let speakerType: GameType = 'lost_and_found';
  let hint: HintState = { level: 0, usedModelSentence: false };
  let activeSprouts = 0;
  let lastSproutsDelta = 0;
  let lastMisunderstanding = false;
  let completion: QuestCompletion | undefined;

  const modals = createModalsController({
    els,
    consentStore,
    progressStore,
    chantUsageStore,
    telemetryStore,
    getActiveConfig: () => activeConfig,
    getLatestCompletion: () => completion,
    getVoiceMagicPreset: () => voiceMagicPreset,
    onConsentUpdated: () => renderStage(),
    onProgressReset: () => {
      completion = undefined;
      renderStage();
      updateDock();
    },
  });

  function syncStage(): void {
    if (view === 'gallery') {
      stage.updateState({ mode: 'gallery' });
      return;
    }

    if (view === 'hub' || !activeConfig || !activeSession) {
      const completedQuestIds = progressStore.getAllRecords().map((r) => r.questId);
      stage.updateState({
        mode: 'town',
        completedQuestIds,
        revivalRatio: progressStore.getRevivalRatio(FIRST_DISTRICT_QUESTS.length),
        totalSprouts: progressStore.getTotalSprouts(),
      });
      return;
    }

    stage.updateState({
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
    els.inputEl.disabled = !canSpeak;
    els.sendEl.disabled = !canSpeak;
    els.silenceEl.disabled = !canSpeak;
    els.inputEl.placeholder = canSpeak
      ? '代输孩子说出的英文（回车发送）...'
      : view === 'quest'
        ? '本委托已完成，点击上方 Play Again 或 Back'
        : '先选一个委托，再代输孩子说的英文...';
    els.ttsToggleEl.textContent = `朗读: ${ttsEnabled ? '开' : '关'}`;
    els.sfxToggleEl.textContent = `音效: ${isSfxEnabled() ? '开' : '关'}`;
    els.voiceMagicToggleEl.textContent = `变声: ${voiceMagicPreset === 'off' ? '关' : '开'}`;
    els.exportCorpusEl.textContent = `导出语料 (${corpusEntries.length})`;
  }

  function renderHub(): void {
    els.hudEl.innerHTML = renderHubHtml({
      revivedCount: progressStore.getAllRecords().length,
      totalSprouts: progressStore.getTotalSprouts(),
      getRecord: (questId) => progressStore.getRecord(questId),
    });

    els.hudEl.querySelectorAll<HTMLButtonElement>('[data-quest-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = FIRST_DISTRICT_QUESTS.find((item) => item.questId === btn.dataset.questId);
        if (found) startQuest(found);
      });
    });
  }

  function renderQuest(): void {
    if (!activeConfig || !activeSession) return;
    els.hudEl.innerHTML = renderQuestHtml({
      config: activeConfig,
      viewState: activeSession.getViewState(),
      questDone: activeSession.status === 'completed',
      isTypingOnly: consentStore.get()?.mode === 'typing_only',
      isMicListening,
      micStatusNote,
      residentLine,
      partnerLine,
      mood,
      speakerType,
      hint,
      activeSprouts,
      lastSproutsDelta,
      completion,
      chantPlayCount: chantUsageStore.getPlayCount(activeConfig.gameType),
      activeChant,
      activeChantLineIndex,
      chantStopBeatReady,
      isChantPlaying,
      voiceMagicPreset,
      voiceMagicPhase,
      voiceMagicNote,
    });

    els.hudEl.querySelector('#back-to-hub')?.addEventListener('click', goToHub);
    els.hudEl.querySelector('#restart-quest')?.addEventListener('click', () => {
      if (activeConfig) startQuest(activeConfig);
    });
    els.hudEl.querySelector('#replay-tts')?.addEventListener('click', () => {
      if (residentLine) {
        stopSpeaking();
        void speak(residentLine);
      }
    });
    els.hudEl.querySelector('#play-chant-btn')?.addEventListener('click', () => {
      void handlePlayQuestChant();
    });
    els.hudEl.querySelector('#mic-talk-btn')?.addEventListener('click', () => {
      void handleMicButtonClick();
    });
    els.hudEl.querySelectorAll<HTMLButtonElement>('[data-voice-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.voicePreset as VoiceMagicPreset | undefined;
        if (!preset) return;
        voiceMagicPreset = preset;
        if (preset !== 'off') lastEnabledVoiceMagicPreset = preset;
        voiceMagicNote = '';
        renderStage();
        updateDock();
      });
    });
    els.hudEl.querySelector('#voice-magic-echo-btn')?.addEventListener('click', () => {
      void handleVoiceMagicEchoClick();
    });
    els.hudEl.querySelector('#celebration-chant-btn')?.addEventListener('click', () => {
      void handlePlayCelebrationChant();
    });
    els.hudEl.querySelector('#open-share-btn')?.addEventListener('click', modals.openShareModal);
    els.hudEl.querySelector('#play-again-btn')?.addEventListener('click', () => {
      if (activeConfig) startQuest(activeConfig);
    });
    els.hudEl.querySelector('#finish-back-btn')?.addEventListener('click', goToHub);
  }

  function renderGalleryHud(): void {
    els.hudEl.innerHTML = renderGalleryHudHtml();
    els.hudEl.querySelector('#exit-gallery-btn')?.addEventListener('click', goToHub);
  }

  function renderStage(): void {
    if (view === 'gallery') {
      renderGalleryHud();
    } else if (view === 'hub') {
      renderHub();
    } else {
      renderQuest();
    }
    syncStage();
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
        spokenPhrasesInQuest.push(alternatives[0].transcript);
      }
      corpusEntries.push({
        scene: session.scene.sceneId,
        heard: alternatives[0].transcript,
        questId: session.questId,
        expectedIntent: result.dialogue.intent ?? 'unknown',
        outcomeKind: result.dialogue.kind,
      });
    }

    chantAbort?.abort();
    chantAbort = undefined;
    isChantPlaying = false;
    activeChant = undefined;
    activeChantLineIndex = -1;
    chantStopBeatReady = false;

    speakerType =
      prevView.gameType === 'grand_quest' && prevView.stage === 1
        ? 'magic_shop'
        : config.gameType;
    residentLine = result.residentLine;
    partnerLine = result.partnerLine ?? result.dialogue.partnerLine;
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
      const epoch = ++speechEpoch;
      stopSpeaking();
      const buddyEchoText =
        result.dialogue.kind === 'resolved' && partnerLine && voiceMagicPreset !== 'off'
          ? partnerLine
          : undefined;
      void speak(result.residentLine).then(() => {
        if (epoch !== speechEpoch || !ttsEnabled || !buddyEchoText || voiceMagicPreset === 'off') {
          return;
        }
        return voiceMagic.playTtsEcho(buddyEchoText, voiceMagicPreset);
      });
    }
    return result;
  }

  async function runChantPlayback(chant: RhythmicChant, countUsage: boolean): Promise<void> {
    if (!activeConfig) return;
    if (isChantPlaying) {
      chantAbort?.abort();
      chantAbort = undefined;
      isChantPlaying = false;
      activeChant = undefined;
      activeChantLineIndex = -1;
      chantStopBeatReady = false;
      renderStage();
      return;
    }

    speechEpoch += 1;
    stopSpeaking();
    const singAlong = computeBuddySingAlong(chantUsageStore.getPlayCount(activeConfig.gameType));
    if (countUsage) {
      chantUsageStore.recordPlay(activeConfig.gameType);
    }

    const abort = new AbortController();
    chantAbort = abort;
    activeChant = chant;
    activeChantLineIndex = 0;
    chantStopBeatReady = false;
    isChantPlaying = true;
    renderStage();

    const completed = await playRhythmicChant(chant, singAlong, {
      ttsEnabled,
      signal: abort.signal,
      onLineStart: (idx) => {
        if (abort.signal.aborted) return;
        activeChantLineIndex = idx;
        renderStage();
      },
      onStopBeat: () => {
        if (abort.signal.aborted) return;
        activeChantLineIndex = -1;
        chantStopBeatReady = true;
        isChantPlaying = false;
        renderStage();
      },
    });

    if (abort.signal.aborted) return;
    if (!completed) {
      isChantPlaying = false;
      renderStage();
    }
  }

  async function handlePlayQuestChant(): Promise<void> {
    if (!activeConfig || !activeSession || activeSession.status !== 'active') return;
    await runChantPlayback(getQuestChant(activeConfig), true);
  }

  async function handlePlayCelebrationChant(): Promise<void> {
    if (!activeConfig) return;
    const chant = composeCelebrationChant(
      activeConfig.questId,
      activeConfig.gameType,
      spokenPhrasesInQuest,
    );
    await runChantPlayback(chant, false);
  }

  async function handleVoiceMagicEchoClick(): Promise<void> {
    if (consentStore.get()?.mode !== 'voice' || voiceMagicPreset === 'off') return;

    if (voiceMagicPhase !== 'idle') {
      voiceMagicAbort?.abort();
      voiceMagicAbort = undefined;
      voiceMagic.dispose();
      voiceMagicPhase = 'idle';
      voiceMagicNote = '';
      renderStage();
      return;
    }

    micAbort?.abort();
    micAbort = undefined;
    isMicListening = false;
    chantAbort?.abort();
    chantAbort = undefined;
    isChantPlaying = false;
    speechEpoch += 1;
    stopSpeaking();

    const abort = new AbortController();
    voiceMagicAbort = abort;
    voiceMagicNote = 'Say anything in English!';
    renderStage();

    const outcome = await voiceMagic.captureAndPlay({
      preset: voiceMagicPreset,
      consentMode: consentStore.get()?.mode,
      signal: abort.signal,
      onPhaseChange: (phase) => {
        if (abort.signal.aborted) return;
        voiceMagicPhase = phase;
        voiceMagicNote =
          phase === 'recording'
            ? 'Recording in memory... speak!'
            : phase === 'playing'
              ? 'Magic echo!'
              : '';
        renderStage();
      },
    });

    if (abort.signal.aborted) return;
    voiceMagicAbort = undefined;
    voiceMagicPhase = 'idle';
    if (!outcome.ok && outcome.reason !== 'aborted') {
      voiceMagicNote =
        outcome.reason === 'unsupported'
          ? 'Voice Magic mic unavailable in this browser.'
          : 'Try again!';
    } else if (outcome.ok) {
      voiceMagicNote = 'Poof! All clear!';
    }
    renderStage();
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
      heard.alternatives.length > 0 ? `Heard: "${heard.alternatives[0].transcript}"` : '';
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
    chantAbort?.abort();
    chantAbort = undefined;
    isChantPlaying = false;
    activeChant = undefined;
    activeChantLineIndex = -1;
    chantStopBeatReady = false;
    voiceMagicAbort?.abort();
    voiceMagicAbort = undefined;
    voiceMagic.dispose();
    voiceMagicPhase = 'idle';
    voiceMagicNote = '';
    spokenPhrasesInQuest = [];
    speechEpoch += 1;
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
        els.inputEl.focus({ preventScroll: true });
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
    els.inputEl.value = '';
    els.inputEl.focus({ preventScroll: true });

    if (ttsEnabled) {
      stopSpeaking();
      void speak(config.openingLine);
    }

    void runListenLoop(session, config, typedInput, abort.signal);
  }

  els.formEl.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!activeTypedInput || !activeSession || activeSession.status !== 'active') return;
    const text = els.inputEl.value.trim();
    if (!text) return;
    els.inputEl.value = '';
    activeTypedInput.submit(text);
  });

  els.silenceEl.addEventListener('click', () => {
    if (!activeTypedInput || !activeSession || activeSession.status !== 'active') return;
    activeTypedInput.submit('');
  });

  els.ttsToggleEl.addEventListener('click', () => {
    ttsEnabled = !ttsEnabled;
    if (!ttsEnabled) stopSpeaking();
    updateDock();
  });

  els.sfxToggleEl.addEventListener('click', () => {
    setSfxEnabled(!isSfxEnabled());
    updateDock();
  });

  els.voiceMagicToggleEl.addEventListener('click', () => {
    if (voiceMagicPreset === 'off') {
      voiceMagicPreset = lastEnabledVoiceMagicPreset;
    } else {
      voiceMagicAbort?.abort();
      voiceMagic.dispose();
      voiceMagicPhase = 'idle';
      voiceMagicPreset = 'off';
    }
    voiceMagicNote = '';
    renderStage();
    updateDock();
  });

  els.exportCorpusEl.addEventListener('click', () => {
    downloadCorpusJsonl(corpusEntries);
  });

  renderStage();
  updateDock();
  registerAppServiceWorker();

  if (isWeChat && !isGalleryBoot) {
    modals.openWechatGuide();
  }
  if (!consentStore.get() && !isGalleryBoot) {
    modals.openConsentModal();
  }

  window.addEventListener('pagehide', () => {
    stopListeningLoop();
    disposeSfxAudio();
    stage.destroy();
  });
}
