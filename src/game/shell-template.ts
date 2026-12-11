/**
 * [INPUT]: 依赖 DOM HTMLElement 容器，提供固定结构的主舞台、控制台与中文家长弹窗骨架
 * [OUTPUT]: 导出 ShellElements 类型与 mountAppShell 函数
 * [POS]: src/game 的静态 DOM 骨架装配器，严格将家长中文弹窗隔离在 #game-stage 之外
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */

export interface ShellElements {
  readonly stageHostEl: HTMLElement;
  readonly hudEl: HTMLElement;
  readonly formEl: HTMLFormElement;
  readonly inputEl: HTMLInputElement;
  readonly sendEl: HTMLButtonElement;
  readonly silenceEl: HTMLButtonElement;
  readonly ttsToggleEl: HTMLButtonElement;
  readonly sfxToggleEl: HTMLButtonElement;
  readonly voiceMagicToggleEl: HTMLButtonElement;
  readonly exportCorpusEl: HTMLButtonElement;
  readonly parentSummaryBtn: HTMLButtonElement;
  readonly previewWechatBtn: HTMLButtonElement;
  readonly consentModalEl: HTMLElement;
  readonly gatePromptEl: HTMLElement;
  readonly gateInputEl: HTMLInputElement;
  readonly consentErrorEl: HTMLElement;
  readonly consentVoiceBtn: HTMLButtonElement;
  readonly consentTypingBtn: HTMLButtonElement;
  readonly wechatGuideEl: HTMLElement;
  readonly closeWechatGuideBtn: HTMLButtonElement;
  readonly shareModalEl: HTMLElement;
  readonly closeShareModalBtn: HTMLButtonElement;
  readonly recordHighlightBtn: HTMLButtonElement;
  readonly shareNativeBtn: HTMLButtonElement;
  readonly downloadHighlightEl: HTMLAnchorElement;
  readonly shareStatusEl: HTMLElement;
  readonly shareVideoEl: HTMLVideoElement;
  readonly parentModalEl: HTMLElement;
  readonly parentSummaryBodyEl: HTMLElement;
  readonly closeParentModalEl: HTMLButtonElement;
}

export function mountAppShell(root: HTMLElement): ShellElements {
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
        <button type="button" class="dock-btn" id="woz-voice-magic-toggle" data-testid="woz-voice-magic-toggle">变声: 开</button>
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
          <li><strong>本机变声魔法说明</strong>：开启变声魔法时，孩子说话的声音仅在设备内存中短暂变调播放（如小芽宝宝、小松鼠或小火龙声音），<strong>不落盘、不上传</strong>，播完或离开页面即销毁，可随时关闭。</li>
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

  return {
    stageHostEl: root.querySelector<HTMLElement>('#phaser-stage-host')!,
    hudEl: root.querySelector<HTMLElement>('#hud-root')!,
    formEl: root.querySelector<HTMLFormElement>('#woz-form')!,
    inputEl: root.querySelector<HTMLInputElement>('#woz-input')!,
    sendEl: root.querySelector<HTMLButtonElement>('#woz-send')!,
    silenceEl: root.querySelector<HTMLButtonElement>('#woz-silence')!,
    ttsToggleEl: root.querySelector<HTMLButtonElement>('#woz-tts-toggle')!,
    sfxToggleEl: root.querySelector<HTMLButtonElement>('#woz-sfx-toggle')!,
    voiceMagicToggleEl: root.querySelector<HTMLButtonElement>('#woz-voice-magic-toggle')!,
    exportCorpusEl: root.querySelector<HTMLButtonElement>('#woz-export-corpus')!,
    parentSummaryBtn: root.querySelector<HTMLButtonElement>('#woz-parent-summary')!,
    previewWechatBtn: root.querySelector<HTMLButtonElement>('#preview-wechat-guide')!,
    consentModalEl: root.querySelector<HTMLElement>('#consent-modal')!,
    gatePromptEl: root.querySelector<HTMLElement>('#parental-gate-prompt')!,
    gateInputEl: root.querySelector<HTMLInputElement>('#parental-gate-input')!,
    consentErrorEl: root.querySelector<HTMLElement>('#consent-error')!,
    consentVoiceBtn: root.querySelector<HTMLButtonElement>('#consent-voice-btn')!,
    consentTypingBtn: root.querySelector<HTMLButtonElement>('#consent-typing-btn')!,
    wechatGuideEl: root.querySelector<HTMLElement>('#wechat-safari-guide')!,
    closeWechatGuideBtn: root.querySelector<HTMLButtonElement>('#close-wechat-guide')!,
    shareModalEl: root.querySelector<HTMLElement>('#share-modal')!,
    closeShareModalBtn: root.querySelector<HTMLButtonElement>('#close-share-modal')!,
    recordHighlightBtn: root.querySelector<HTMLButtonElement>('#record-highlight-btn')!,
    shareNativeBtn: root.querySelector<HTMLButtonElement>('#share-native-btn')!,
    downloadHighlightEl: root.querySelector<HTMLAnchorElement>('#download-highlight-link')!,
    shareStatusEl: root.querySelector<HTMLElement>('#share-status-text')!,
    shareVideoEl: root.querySelector<HTMLVideoElement>('#share-preview-video')!,
    parentModalEl: root.querySelector<HTMLElement>('#parent-summary-modal')!,
    parentSummaryBodyEl: root.querySelector<HTMLElement>('#parent-summary-body')!,
    closeParentModalEl: root.querySelector<HTMLButtonElement>('#close-parent-summary')!,
  };
}
