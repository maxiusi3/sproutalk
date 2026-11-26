import './styles.css';
import { speak, stopSpeaking } from '../audio/tts';
import { FIRST_DISTRICT_QUESTS } from '../content/quests';
import type { GameType } from '../language/types';
import { understand } from '../language/understand';
import { canCaptureCanvas, recordClip, supportedRecordingTypes } from '../share/recorder';
import { BrowserSpeechInput } from '../speech/browser-input';
import { recognizeOnce, speechRecognitionSupport } from '../speech/browser-recognition';
import {
  evaluateSpikeAttempt,
  sceneForQuest,
  SPIKE_PROMPTS,
  type SpikeAttemptResult,
  type SpikePrompt,
} from './prompts';
import {
  buildSpikeMarkdownReport,
  computeSpikeStats,
  type AudioConcurrencyLog,
  type RecordingCheckLog,
  type SpikeEnvironmentInfo,
} from './report';

const GAME_TYPE_CN: Record<GameType, string> = {
  lost_and_found: '失物招领',
  magic_shop: '魔法小卖部',
  who_am_i: '猜猜我是谁',
  lend_a_hand: '帮帮忙',
  grand_quest: '大委托',
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function detectEnvironment(): SpikeEnvironmentInfo {
  const ua = navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isWeChat = /MicroMessenger/i.test(ua);
  const isSafari = /Safari/i.test(ua) && !/Chrome|CriOS|EdgiOS|FxiOS/i.test(ua);
  const nav = navigator as Navigator & { share?: (data: ShareData) => Promise<void> };
  return {
    userAgent: ua,
    isIos,
    isSafari,
    isWeChat,
    isSecureContext: window.isSecureContext,
    speechSupport: speechRecognitionSupport(),
    recordingTypes: supportedRecordingTypes(),
    canCaptureCanvas: canCaptureCanvas(),
    canWebShare: typeof nav.share === 'function',
  };
}

function playWebAudioChime(): void {
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return;
  const ctx = new Ctor();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(523.25, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.18);
  gain.gain.setValueAtTime(0.18, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.36);
  setTimeout(() => void ctx.close(), 500);
}

function startCanvasAnimation(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  let angle = 0;
  const draw = () => {
    angle += 0.04;
    ctx.fillStyle = '#17231c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#74c69d';
    const x = 160 + Math.cos(angle) * 70;
    const y = 90 + Math.sin(angle * 1.4) * 32;
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f4f7f2';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('Sproutalk Spike Recorder', 16, 28);
    ctx.font = '13px monospace';
    ctx.fillText(new Date().toLocaleTimeString(), 16, 162);
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}

function mountSpeechSpike(): void {
  const rootEl = document.getElementById('spike-app');
  if (!rootEl) return;
  const root: HTMLElement = rootEl;

  const env = detectEnvironment();
  const resultsMap = new Map<string, SpikeAttemptResult>();
  let activeMicAbort: AbortController | undefined;
  let recordedBlob: Blob | undefined;
  let recordedUrl: string | undefined;

  const audioLog: AudioConcurrencyLog = {
    ttsDuckedVolume: 'unknown',
    routedToEarpiece: 'unknown',
    recoveredAfterStop: 'unknown',
    notes: '',
  };

  const recordingLog: RecordingCheckLog = {
    tested: false,
    shareOutcome: '未测试',
    notes: '',
  };

  let wechatNotes = '';

  const promptRowsHtml = SPIKE_PROMPTS.map(
    (p) => `<div class="prompt-row" data-prompt-id="${p.id}">
      <div class="prompt-top">
        <div>
          <span class="badge">${GAME_TYPE_CN[p.gameType]}</span>
          <strong>${escapeHtml(p.promptText)}</strong>
          <span style="font-size:12px;color:#64748b;">(${escapeHtml(p.note)})</span>
        </div>
        <div class="row-actions">
          <button type="button" class="btn btn-primary" data-mic-id="${p.id}">录音识别</button>
          <div class="sim-group">
            <input type="text" data-testid="sim-input-${p.id}" placeholder="模拟识别文本..." value="${escapeHtml(p.promptText)}" />
            <button type="button" class="btn" data-testid="sim-run-${p.id}" data-sim-id="${p.id}">模拟评估</button>
          </div>
        </div>
      </div>
      <div class="result-box" data-result-id="${p.id}">尚未测试</div>
    </div>`,
  ).join('');

  root.innerHTML = `
    <div class="spike-shell">
      <header class="spike-header">
        <div>
          <h1>话芽镇 Sproutalk · iPad Safari 语音与录屏技术验证</h1>
          <p>验证 Web Speech N-best 关键词槽准确率、TTS 并发音频表现、MediaRecorder 录屏与微信转 Safari 引导。</p>
        </div>
        <a href="./" class="btn">返回 WoZ 原型</a>
      </header>

      <section class="spike-card" data-testid="env-card">
        <h2>1. 环境与微信检测</h2>
        <div class="env-grid">
          <div class="env-item">安全上下文（HTTPS）：<strong>${env.isSecureContext ? '是' : '否（仅 localhost 可用麦克风）'}</strong></div>
          <div class="env-item">设备判断：<strong>${env.isIos ? 'iOS' : '非 iOS'} · ${env.isSafari ? 'Safari' : '非 Safari'}</strong></div>
          <div class="env-item">微信内置浏览器：<strong>${env.isWeChat ? '是' : '否'}</strong></div>
          <div class="env-item">语音识别 API：<strong>${env.speechSupport}</strong></div>
          <div class="env-item">Canvas captureStream：<strong>${env.canCaptureCanvas ? '支持' : '不支持'}</strong></div>
          <div class="env-item">MediaRecorder 格式：<strong>${env.recordingTypes.length ? env.recordingTypes.join(', ') : '无'}</strong></div>
          <div class="env-item">navigator.share：<strong>${env.canWebShare ? '支持' : '不支持'}</strong></div>
        </div>
        <div class="row-actions">
          <button type="button" class="btn" id="preview-wechat-btn" data-testid="preview-wechat-btn">预览微信转 Safari 引导</button>
          <input type="text" id="wechat-notes-input" placeholder="记录微信内置浏览器实测表现与引导顺畅度..." style="flex:1;min-width:240px;" />
        </div>
      </section>

      <section class="spike-card" data-testid="speech-bench">
        <div class="prompt-top">
          <h2>2. 开放式口语 N-best 识别与理解率实测（共 16 句）</h2>
          <button type="button" class="btn" id="stop-mic-btn">停止当前识别</button>
        </div>
        <div class="stats-row" data-testid="spike-stats"></div>
        <div id="interim-status" class="result-box">实时中间结果：待机</div>
        <div class="free-test-box">
          <strong>自由测试（直接调用 BrowserSpeechInput，贴近真实儿童随机口语）</strong>
          <div class="row-actions">
            <select id="free-quest-select">
              ${FIRST_DISTRICT_QUESTS.slice(0, 5)
                .map((q) => `<option value="${q.questId}">${escapeHtml(q.title)} (${GAME_TYPE_CN[q.gameType]})</option>`)
                .join('')}
            </select>
            <button type="button" class="btn btn-accent" id="free-mic-btn">自由开口试一句</button>
          </div>
          <div id="free-test-result" class="result-box">等待自由测试...</div>
        </div>
        <div class="prompt-list">${promptRowsHtml}</div>
      </section>

      <section class="spike-card" data-testid="audio-card">
        <h2>3. TTS 与音效并发测试（检查 iOS 压低音量 / 听筒路由）</h2>
        <div class="row-actions">
          <button type="button" class="btn" id="play-tts-sfx-btn">播放 TTS + 音效</button>
          <button type="button" class="btn btn-primary" id="concurrent-tts-mic-btn">识别中穿插播放 TTS + 音效</button>
        </div>
        <div id="audio-test-status" class="result-box">尚未执行音频并发测试</div>
        <div class="checklist-grid">
          <label class="env-item">识别期间是否压低音量：
            <select id="audio-duck-select">
              <option value="unknown">待勾选</option>
              <option value="yes">是</option>
              <option value="no">否</option>
            </select>
          </label>
          <label class="env-item">是否切到听筒播放：
            <select id="audio-earpiece-select">
              <option value="unknown">待勾选</option>
              <option value="yes">是</option>
              <option value="no">否</option>
            </select>
          </label>
          <label class="env-item">识别结束后音量是否恢复：
            <select id="audio-recover-select">
              <option value="unknown">待勾选</option>
              <option value="yes">是</option>
              <option value="no">否</option>
            </select>
          </label>
        </div>
        <input type="text" id="audio-notes-input" placeholder="记录 iOS 音频并发现象与耳机/外放表现..." />
      </section>

      <section class="spike-card" data-testid="recorder-card">
        <h2>4. Safari MediaRecorder 录屏与系统分享测试</h2>
        <div class="recorder-preview">
          <canvas id="spike-canvas" data-testid="spike-canvas" width="320" height="180"></canvas>
          <div style="flex:1;min-width:240px;display:flex;flex-direction:column;gap:10px;">
            <div class="row-actions">
              <button type="button" class="btn btn-primary" id="record-5s-btn">录制 5 秒演示片段（画面 + 音频）</button>
              <button type="button" class="btn" id="share-clip-btn" disabled>调用 navigator.share 分享</button>
              <a id="download-clip-link" class="btn" hidden>下载视频文件</a>
            </div>
            <div id="recorder-status" class="result-box">等待录制...</div>
            <video id="recorded-video" controls playsinline hidden></video>
            <input type="text" id="recorder-notes-input" placeholder="记录 Safari 录屏画质、音画同步与系统分享结果..." />
          </div>
        </div>
      </section>

      <section class="spike-card" data-testid="report-card">
        <div class="prompt-top">
          <h2>5. 一键导出 Markdown 实测报告（保存至 .scratch/speech-spike/results.md）</h2>
          <div class="row-actions">
            <button type="button" class="btn" id="copy-report-btn">复制 Markdown</button>
            <button type="button" class="btn btn-primary" id="download-report-btn" data-testid="download-report-btn">下载 results.md</button>
          </div>
        </div>
        <pre class="report-preview" data-testid="report-preview"></pre>
      </section>
    </div>

    <div class="wechat-overlay" id="wechat-guide" data-testid="wechat-guide" ${env.isWeChat ? '' : 'hidden'}>
      <div class="wechat-card">
        <h3>请在 Safari 中打开《话芽镇》</h3>
        <p>微信内置浏览器暂不支持完整的 Web Speech 语音识别。请点击右上角 <strong>&ldquo;···&rdquo;</strong>，选择 <strong>&ldquo;在 Safari 浏览器中打开&rdquo;</strong> 即可开始说话玩游戏！</p>
        <button type="button" class="btn btn-primary" id="close-wechat-guide">我知道了（关闭预览）</button>
      </div>
    </div>
  `;

  const statsEl = root.querySelector<HTMLElement>('[data-testid="spike-stats"]')!;
  const interimEl = root.querySelector<HTMLElement>('#interim-status')!;
  const reportPreviewEl = root.querySelector<HTMLElement>('[data-testid="report-preview"]')!;
  const wechatGuideEl = root.querySelector<HTMLElement>('#wechat-guide')!;
  const canvasEl = root.querySelector<HTMLCanvasElement>('#spike-canvas')!;
  startCanvasAnimation(canvasEl);

  function orderedResults(): SpikeAttemptResult[] {
    return SPIKE_PROMPTS.map((p) => resultsMap.get(p.id)).filter(
      (item): item is SpikeAttemptResult => Boolean(item),
    );
  }

  function currentMarkdown(): string {
    return buildSpikeMarkdownReport({
      environment: env,
      results: orderedResults(),
      totalPrompts: SPIKE_PROMPTS.length,
      audio: audioLog,
      recording: recordingLog,
      wechatNotes,
    });
  }

  function refreshStatsAndReport(): void {
    const results = orderedResults();
    const stats = computeSpikeStats(results, SPIKE_PROMPTS.length);
    const ratePct = Math.round(stats.understandingRate * 100);
    const slotPct = Math.round(stats.slotRecallRate * 100);

    statsEl.innerHTML = `
      <div class="stat-box">
        <div>已测句数</div>
        <div class="stat-value">${stats.completed} / ${stats.total}</div>
      </div>
      <div class="stat-box">
        <div>端到端理解率（目标 ≥85%）</div>
        <div class="stat-value ${stats.completed > 0 && !stats.meetsTarget85 ? 'warn' : ''}">${stats.completed > 0 ? `${ratePct}%` : '-'}</div>
      </div>
      <div class="stat-box">
        <div>关键词槽召回率</div>
        <div class="stat-value">${stats.completed > 0 ? `${slotPct}%` : '-'}</div>
      </div>
      <div class="stat-box">
        <div>平均首字 / 结束延迟</div>
        <div class="stat-value" style="font-size:16px;">${stats.avgFirstResultMs ?? '-'} / ${stats.avgEndMs ?? '-'} ms</div>
      </div>
    `;
    reportPreviewEl.textContent = currentMarkdown();
  }

  function renderPromptResult(prompt: SpikePrompt, res: SpikeAttemptResult): void {
    const box = root.querySelector<HTMLElement>(`[data-result-id="${prompt.id}"]`);
    if (!box) return;
    const altsHtml =
      res.alternatives.length > 0
        ? res.alternatives
            .map((a, idx) => `#${idx + 1} "${escapeHtml(a.transcript)}" (${a.confidence.toFixed(2)})`)
            .join(' | ')
        : res.error
          ? `错误: ${escapeHtml(res.error)}`
          : '未识别到声音';

    const statusBadge = `<span class="badge ${res.passed ? '' : 'fail'}">${res.passed ? '通过' : '未通过'}</span>`;
    box.innerHTML = `
      ${statusBadge}
      <span>意图：${escapeHtml(res.understanding.intent ?? 'none')}（预期 ${escapeHtml(prompt.expectedIntent)}）</span>
      · <span>词槽：${res.matchedSlotCount}/${res.expectedSlotCount}</span>
      · <span>延迟：${res.firstResultMs ?? '-'} / ${res.endMs ?? '-'} ms</span>
      <div style="margin-top:4px;">N-best 候选：${altsHtml}</div>
    `;
  }

  root.querySelectorAll<HTMLButtonElement>('[data-sim-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.simId;
      const prompt = SPIKE_PROMPTS.find((item) => item.id === id);
      const input = root.querySelector<HTMLInputElement>(`[data-testid="sim-input-${id}"]`);
      if (!prompt || !input) return;
      const text = input.value.trim();
      const res = evaluateSpikeAttempt(
        prompt,
        text ? [{ transcript: text, confidence: 0.95 }] : [],
        { firstResult: 120, end: 240 },
      );
      resultsMap.set(prompt.id, res);
      renderPromptResult(prompt, res);
      refreshStatsAndReport();
    });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-mic-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.micId;
      const prompt = SPIKE_PROMPTS.find((item) => item.id === id);
      if (!prompt) return;

      activeMicAbort?.abort();
      const abort = new AbortController();
      activeMicAbort = abort;
      interimEl.textContent = `正在听 [${prompt.promptText}] ...`;

      const recognition = await recognizeOnce({
        lang: 'en-US',
        maxAlternatives: 5,
        timeoutMs: 8000,
        signal: abort.signal,
        onInterim: (text) => {
          interimEl.textContent = `实时中间结果：${text}`;
        },
      });

      const res = evaluateSpikeAttempt(prompt, recognition.alternatives, recognition.timeline, {
        fromInterim: recognition.fromInterim,
        error: recognition.error,
      });
      resultsMap.set(prompt.id, res);
      renderPromptResult(prompt, res);
      refreshStatsAndReport();
      interimEl.textContent = `实时中间结果：完成 (${prompt.id})`;
    });
  });

  root.querySelector('#stop-mic-btn')?.addEventListener('click', () => {
    activeMicAbort?.abort();
    activeMicAbort = undefined;
    interimEl.textContent = '实时中间结果：已手动停止';
  });

  const browserSpeech = new BrowserSpeechInput();
  root.querySelector('#free-mic-btn')?.addEventListener('click', async () => {
    const select = root.querySelector<HTMLSelectElement>('#free-quest-select')!;
    const out = root.querySelector<HTMLElement>('#free-test-result')!;
    const scene = sceneForQuest(select.value);
    out.textContent = '正在聆听（最多 8 秒）...';
    const heard = await browserSpeech.listen({ vocabulary: scene.vocabulary, timeoutMs: 8000 });
    const result = understand(heard.alternatives, scene);
    out.textContent = `识别候选: ${JSON.stringify(heard.alternatives)} | 错误: ${heard.error ?? '无'} | 理解: ${result.result} / intent=${result.intent ?? 'none'} / slots=${JSON.stringify(result.slots ?? {})}`;
  });

  root.querySelector('#play-tts-sfx-btn')?.addEventListener('click', () => {
    playWebAudioChime();
    void speak('Hello! Tell me what your lost pet looks like!');
  });

  root.querySelector('#concurrent-tts-mic-btn')?.addEventListener('click', async () => {
    const status = root.querySelector<HTMLElement>('#audio-test-status')!;
    status.textContent = '正在同步开启语音识别与播放 TTS + 音效，请用手机/iPad听音量变化...';
    activeMicAbort?.abort();
    const abort = new AbortController();
    activeMicAbort = abort;

    setTimeout(() => {
      playWebAudioChime();
      void speak('Testing audio while listening.');
    }, 350);

    const rec = await recognizeOnce({ lang: 'en-US', maxAlternatives: 3, timeoutMs: 5000, signal: abort.signal });
    stopSpeaking();
    status.textContent = `并发测试完成：候选=${rec.alternatives.map((a) => a.transcript).join(' / ') || '无'}，错误=${rec.error ?? '无'}，总耗时=${rec.timeline.end ?? '-'} ms`;
  });

  root.querySelector<HTMLSelectElement>('#audio-duck-select')?.addEventListener('change', (e) => {
    audioLog.ttsDuckedVolume = (e.target as HTMLSelectElement).value as AudioConcurrencyLog['ttsDuckedVolume'];
    refreshStatsAndReport();
  });
  root.querySelector<HTMLSelectElement>('#audio-earpiece-select')?.addEventListener('change', (e) => {
    audioLog.routedToEarpiece = (e.target as HTMLSelectElement).value as AudioConcurrencyLog['routedToEarpiece'];
    refreshStatsAndReport();
  });
  root.querySelector<HTMLSelectElement>('#audio-recover-select')?.addEventListener('change', (e) => {
    audioLog.recoveredAfterStop = (e.target as HTMLSelectElement).value as AudioConcurrencyLog['recoveredAfterStop'];
    refreshStatsAndReport();
  });
  root.querySelector<HTMLInputElement>('#audio-notes-input')?.addEventListener('input', (e) => {
    audioLog.notes = (e.target as HTMLInputElement).value;
    refreshStatsAndReport();
  });

  root.querySelector('#record-5s-btn')?.addEventListener('click', async () => {
    const recStatus = root.querySelector<HTMLElement>('#recorder-status')!;
    const videoEl = root.querySelector<HTMLVideoElement>('#recorded-video')!;
    const downloadEl = root.querySelector<HTMLAnchorElement>('#download-clip-link')!;
    const shareBtn = root.querySelector<HTMLButtonElement>('#share-clip-btn')!;

    if (!canCaptureCanvas() || supportedRecordingTypes().length === 0) {
      recStatus.textContent = '当前浏览器不支持 Canvas captureStream 或 MediaRecorder。';
      return;
    }

    recStatus.textContent = '正在录制 5 秒演示片段...';
    const w = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    let mixedStream = new MediaStream();
    let audioCtx: AudioContext | undefined;
    let micStream: MediaStream | undefined;

    try {
      if (Ctor) {
        audioCtx = new Ctor();
        const dest = audioCtx.createMediaStreamDestination();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.frequency.value = 440;
        gain.gain.value = 0.06;
        osc.connect(gain);
        gain.connect(dest);
        osc.start();
        setTimeout(() => osc.stop(), 4800);

        if (navigator.mediaDevices?.getUserMedia) {
          try {
            micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            audioCtx.createMediaStreamSource(micStream).connect(dest);
          } catch {
            // 无麦克风时退回纯合成音频轨
          }
        }
        mixedStream = dest.stream;
      }

      const blob = await recordClip(canvasEl, mixedStream, 5000);
      recordedBlob = blob;
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
      recordedUrl = URL.createObjectURL(blob);

      videoEl.src = recordedUrl;
      videoEl.hidden = false;
      downloadEl.href = recordedUrl;
      downloadEl.download = `sproutalk-spike-${Date.now()}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
      downloadEl.hidden = false;
      shareBtn.disabled = !env.canWebShare;

      recordingLog.tested = true;
      recordingLog.mimeType = blob.type;
      recordingLog.sizeBytes = blob.size;
      recStatus.textContent = `录制成功！MIME=${blob.type}，大小=${blob.size} bytes`;
      refreshStatsAndReport();
    } catch (err) {
      recStatus.textContent = `录制失败：${String(err)}`;
    } finally {
      micStream?.getTracks().forEach((t) => t.stop());
      if (audioCtx) void audioCtx.close();
    }
  });

  root.querySelector('#share-clip-btn')?.addEventListener('click', async () => {
    const recStatus = root.querySelector<HTMLElement>('#recorder-status')!;
    const nav = navigator as Navigator & { share?: (data: ShareData) => Promise<void> };
    if (!recordedBlob || !nav.share) return;
    try {
      const ext = recordedBlob.type.includes('mp4') ? 'mp4' : 'webm';
      const file = new File([recordedBlob], `sproutalk-spike.${ext}`, { type: recordedBlob.type });
      await nav.share({ title: 'Sproutalk iPad Spike Clip', files: [file] });
      recordingLog.shareOutcome = 'navigator.share 成功';
    } catch (err) {
      recordingLog.shareOutcome = `分享取消或报错: ${String(err)}`;
    }
    recStatus.textContent = recordingLog.shareOutcome;
    refreshStatsAndReport();
  });

  root.querySelector<HTMLInputElement>('#recorder-notes-input')?.addEventListener('input', (e) => {
    recordingLog.notes = (e.target as HTMLInputElement).value;
    refreshStatsAndReport();
  });

  root.querySelector('#preview-wechat-btn')?.addEventListener('click', () => {
    wechatGuideEl.hidden = false;
  });
  root.querySelector('#close-wechat-guide')?.addEventListener('click', () => {
    wechatGuideEl.hidden = true;
  });
  root.querySelector<HTMLInputElement>('#wechat-notes-input')?.addEventListener('input', (e) => {
    wechatNotes = (e.target as HTMLInputElement).value;
    refreshStatsAndReport();
  });

  root.querySelector('#copy-report-btn')?.addEventListener('click', async () => {
    await navigator.clipboard?.writeText(currentMarkdown());
  });

  root.querySelector('#download-report-btn')?.addEventListener('click', () => {
    const blob = new Blob([currentMarkdown()], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'results.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  refreshStatsAndReport();
}

mountSpeechSpike();
