---
labels: [ready-for-human]
---

# iPad Safari 开放式儿童语音识别与录屏技术验证

本任务对应阶段 2：在真实 iPad Safari（中国大陆网络环境）下，验证开放式英语口语的 N-best 识别准确率、儿童嗓音关键词槽召回率，以及浏览器内录屏分享可行性。

## 需要回答的问题

1. 在大陆网络下，iPad Safari `webkitSpeechRecognition` 对 6–10 岁儿童自然说出 1–8 词短句时，N-best 候选里的**关键词槽准确率**有多高？延迟几秒？
2. 结合阶段 1 收集的儿童真实语料与 `docs/scene-grammar.md` 的误识别表后，端到端理解率能否达到 ≥ 85%？若不达标，是否需要切换为限定场景词表的 WASM 离线识别（sherpa-onnx / Vosk）？
3. 在开启语音识别期间播放 TTS 示范与音效，iOS 是否压低媒体音量或切到听筒？
4. Safari `MediaRecorder` 录屏（画面 + 游戏音频 + 麦克风）与 `navigator.share` 导出效果是否稳定？
5. 从微信内置浏览器打开链接时的表现与转 Safari 引导流程是否顺畅？

## 做法

1. **Agent 阶段（`ready-for-agent`）**：制作独立 HTTPS 测试页，接入 `BrowserSpeechInput`、`understand` 引擎与 `src/share/recorder.ts`，加载四种玩法代表语料作为测试脚本，支持一键导出 Markdown 实测报告。
2. **人工实测（完成后转 `ready-for-human`）**：开发者在 iPad Safari 真机与儿童测试者完成实测，将导出报告保存为 `.scratch/speech-spike/results.md`。

## 完成标准

- 产出 `results.md` 实测数据；
- 明确阶段 5 采用的语音识别方案（原生 Safari Web Speech 或 WASM 备选）及校准后的准确率基线。

## 实现记录（已就绪待真机实测）

- **启动真机测试页**：在桌面运行 `npm run dev`（默认启用 HTTPS 与局域网监听），用同一 Wi-Fi 下的 iPad Safari 打开终端显示的局域网地址 `https://<局域网IP>:5173/speech-spike.html`（或先从微信打开以验证微信转 Safari 引导）。
- **页面功能（[`src/speech-spike/main.ts`](../../src/speech-spike/main.ts)）**：
  1. 环境检测（HTTPS、iOS/Safari/微信、`SpeechRecognition`、`MediaRecorder`、`navigator.share`）与微信转 Safari 引导浮层；
  2. 4 种小游戏类型共 16 句代表语料（[`src/speech-spike/prompts.ts`](../../src/speech-spike/prompts.ts)）的实时 `recognizeOnce` N-best 识别评估 + `BrowserSpeechInput` 自由口语测试 + 85% 达标率统计；
  3. TTS 与 WebAudio 音效并发（检查 iOS 压低音量与听筒路由）记录面板；
  4. 5 秒 Canvas + 音频混流录制（[`src/share/recorder.ts`](../../src/share/recorder.ts)）与 `navigator.share` 分享；
  5. 一键复制 / 下载 Markdown 实测报告（可保存至 `.scratch/speech-spike/results.md`）。
