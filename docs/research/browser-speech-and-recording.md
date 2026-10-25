# 调研：iPad Safari 上的离线识别备选与录屏分享（部分完成）

> [!WARNING]
> 本文由 2026-10-25 的交接审计从 Claude Code 中断会话的子 agent 日志里**抢救**出来（原始调研日期 2026-10-20）。原调研因 API 配额/权限服务故障中途终止，**没有覆盖 Safari 自带 `webkitSpeechRecognition` 在大陆的可用性**（这只能靠 `.scratch/tech-spike/` 的实机测试回答）。"已证实"指原 agent 读到了一手来源；"推断"没有来源支撑。工具恢复后应补齐文末"未查证"各项。

## 一、浏览器内离线识别（Safari 识别不可用时的备选，见 `docs/architecture.md`「待技术验证的风险」）

**结论（推断）：** 可以作为备选，首选 vosk-browser + 小模型 + grammar 词表，sherpa-onnx 的关键词识别（KWS）第二。没有一个方案有官方的"iPad Safari 已验证"说明，必须实机测。Whisper 类方案不适合本项目。

### vosk-browser
- 维护状态（已证实）：npm 最新 0.0.8，发布于 2022-12-25，之后无提交，29 个未关闭 issue，基本停更。https://github.com/ccoreilly/vosk-browser
- 实现（已证实）：Web Worker 内运行，示例用已弃用的 `createScriptProcessor` 取音频，模型以 tar.gz 加载，Apache-2.0。
- 限定词表（已证实）：`KaldiRecognizer(sampleRate, grammar?)`；grammar 是 JSON 短语数组，如 `["one two three", "[unk]"]`，可用 `SetGrammar` 切换；只有 lookahead（小）模型支持。https://github.com/alphacep/vosk-api/blob/master/src/vosk_api.h
- 模型（已证实）：`vosk-model-small-en-us-0.15` 40M，WER 9.85，约需 300MB 内存；`en-us-0.22-lgraph` 128M；大模型 1.8G 不能改词表。https://alphacephei.com/vosk/models
- iOS 记录：#93（2025-07）个人报告网页版在 iPhone 浏览器可跑，但 Capacitor 打包后 `createModel()` 失败（未证实，无回复）。#8 请求 AudioWorklet 支持，未关闭。

### whisper.cpp WASM
- 需要 WASM SIMD，tiny/base 约 2–3 倍实时，单段 ≤120 秒，只有 Greedy 解码（已证实）。
- 多线程需要 COOP/COEP 跨源隔离头（已证实），静态托管可用 `coi-serviceworker.js`。
- 模型：tiny.en 75MB / Q5_1 31MB；base.en 142MB / Q5_1 57MB（已证实）。
- 语法只是软约束，WASM 绑定未暴露 grammar（已证实）。→ 不适合。

### transformers.js（Whisper）
- 4.3.1（2026-10-07），WASM 默认，可选 WebGPU；Safari 26.0 正式带 WebGPU（已证实，https://webkit.org/blog/17333/webkit-features-in-safari-26-0/ ）。
- iOS 已知问题：iPadOS 18.3.2 上 whisper-base 让 Safari 反复崩溃（内存约 3.5GB），#1242 / WebKit bug 284752；2025-12 仍有 iOS 26 问题报告；#1298 未关闭。→ 不适合。

### sherpa-onnx WASM
- 活跃维护，v1.13.8（2026-09-10），Apache-2.0，有 `wasm/asr`、`wasm/kws`、`wasm/vad-asr`（已证实）。
- KWS "can only decode words/phrases in the given keywords"，可设 boosting score 与触发阈值；有中英文 KWS 小模型（约 3M 参数）（已证实）。
- 英文流式小模型 `streaming-zipformer-en-20M` int8 encoder 41M（已证实）。
- iOS Safari：#1315（2024-09）报告 `loadPackage` 失败，无结论关闭。

### Picovoice Rhino（商用）
- 按预定义指令集识别意图，README 写明兼容 Safari，无 COOP/COEP 时退回单线程（已证实）。定价未查。

### 平台限制
- Safari 15.2 起支持 COOP/COEP → SharedArrayBuffer + Wasm 线程（已证实）。iOS 单标签页内存上限：未找到官方文档。
- **附带发现（已证实）：Safari 26.0 修复为 "SpeechRecognition interface available only within a secure context"**——语音识别必须 HTTPS。MediaRecorder 新增 ALAC 和 PCM。

### 需实机验证
- vosk-browser / sherpa-onnx Demo 在 iPadOS 18/26 Safari 能否加载、连续识别 5 分钟不崩、首次加载 40MB 模型在大陆 CDN 的耗时。
- grammar 模式下唱歌的命中率和误触发率；与游戏音频同时运行的 CPU 与帧率。
- COOP/COEP 对微信分享和第三方资源的影响；Capacitor 打包后能否加载模型。

## 二、Safari 录屏（画面 + 游戏声音 + 麦克风）与分享

### 已证实（一手来源）
1. MediaRecorder 自 iOS/iPadOS 14.5（Safari 14.1）默认开启。
2. 最早只支持 MP4（H.264 + AAC），不能设码率；可接收 Canvas、WebAudio 生成的轨道。https://webkit.org/blog/11353/mediarecorder-api/
3. Safari 18.4（2025-03-31）起支持录 WebM，并修复了帧乱序问题。
4. Web Audio 自 Safari 14.1 去前缀并含 AudioWorklet。
5. iOS 15 起支持 Web Share Level 2 分享文件；用户手势经 `requestAnimationFrame` 传递有 1 秒时限。
6. WKWebView 自 iOS 14.5 可用 getUserMedia（宿主 App 需有麦克风权限）。

### 未查证（工具故障，不是"查过但没有"）
- `canvas.captureStream` 的 Safari 起始版本；`MediaStreamAudioDestinationNode` 支持版本。
- WebKit bugzilla 里 canvas 录制黑屏、音画不同步等已知问题。
- Web Share 是否要求 transient activation、canShare 行为、文件类型与大小上限。
- 微信内置浏览器、WKWebView、Capacitor 里 `navigator.share` / MediaRecorder / captureStream 是否可用。

### 推断
- iPadOS 18.4 以下只能录 `video/mp4`；一键分享需要 iPadOS 15+。
- `share()` 应直接在"分享"按钮点击回调里调用，不要先 await 耗时操作。

### 需实机验证（`spike/` 已覆盖大部分）
captureStream 可用性；`isTypeSupported` 结果与 blob 实际类型；回放里画面/音乐/人声是否齐全同步；**边识别边录制是否抢麦克风**；`canShare` 结果与分享面板选项（存储视频、微信）；微信里的表现；10 秒文件大小。
