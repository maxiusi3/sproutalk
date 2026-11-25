# 技术架构

选型理由见 [`docs/adr/0001-web-first-with-phaser.md`](./adr/0001-web-first-with-phaser.md)、[`0002`](./adr/0002-browser-speech-first-behind-seam.md)、[`0003`](./adr/0003-understand-meaning-not-match-target.md) 与 [`0004`](./adr/0004-rule-based-scene-grammar-before-llm.md)。

## 技术栈

- **渲染与运行时**：Phaser 3 + TypeScript，用 Vite 构建（阶段 0 仅保留占位入口，阶段 1 真人扮演原型起引入 Phaser）。
- **测试**：纯逻辑与语料回归测试用 Vitest；浏览器端到端用 Playwright（配合 `TypedSpeechInput` 打字输入，无需麦克风）。
- **部署**：静态网页，必须走 HTTPS（自签名证书供局域网 iPad 测试，生产需正式 HTTPS），因为浏览器只在安全上下文里开放麦克风。托管方案见 `.scratch/hosting/`。
- **后端**：第一版仅聚合统计埋点需要极简后端，原始录音与识别文字均不上传。
- **原生包装**：阶段 6 用 Capacitor 把网页打包成 iOS App。

## 端到端数据流水线

```mermaid
flowchart LR
  S["src/speech/\nSpeechInput (Browser / Typed)"] -->|"alternatives"| L["src/language/\nnormalize → lexicon → understand"]
  C["src/content/\n委托配置 + SceneGrammar"] --> L
  L -->|"Understanding"| D["src/dialogue/\n追问 / 复述 / 提示阶梯"]
  D -->|"Intent + Slots"| Q["src/quests/\n四种委托纯规则 + 话芽结算"]
  Q -->|"ViewState / Events"| G["src/game/\nPhaser 场景（仅渲染与交互）"]
  G -->|"录制"| SH["src/share/\nCanvas+音频录屏"]
  D -->|"聚合指标"| T["src/telemetry/\n本地学习统计 + 聚合上报"]
```

## 模块划分

游戏规则、语言理解与对话管理全部放在不依赖 Phaser 和浏览器的纯 TypeScript 模块里，可以直接用 Vitest 单元测试与语料回归测试验证；Phaser 场景只负责显示画面、播放语音/动画和转发输入。

- **`src/speech/`**：语音输入唯一边界（`SpeechInput`）。传入当前场景词库提示 `ListenHints`，返回 N-best 候选文本 `Heard`。
  - `browser-recognition.ts` / `browser-input.ts`：第一版使用 iPad Safari `webkitSpeechRecognition`。
  - `typed-input.ts`：阶段 1 真人扮演原型（大人代打字）与自动化测试使用。
  - 未来扩展：浏览器离线 WASM 识别（sherpa-onnx / Vosk）、Capacitor 原生识别。
- **`src/language/`**：纯规则语义理解。
  - `normalize.ts`：分词、大小写与撇号统一、数字 0–100 与序数转换、≥4 字母编辑距离 1 容错。
  - `lexicon.ts`：按 [`docs/lexicon.md`](./lexicon.md) 实现标准词库、同义词、多词短语与儿童误识别映射。
  - `understand.ts`：按 [`docs/scene-grammar.md`](./scene-grammar.md) 实现去口语填充、概念标注、句式线索与场景先验打分、词槽绑定、否定作用域与输出 `Understanding`。
- **`src/dialogue/`**：回合制对话状态机。处理 `understood` / `partial` / `unknown` / `silence` 四种结果：合并追问补充的词槽、生成居民**复述**、驱动三级**提示阶梯**。
- **`src/quests/`**：四种小游戏类型（失物招领、魔法小卖部、猜猜我是谁、帮帮忙）与大委托的纯规则，包含信息差校验、物品×需求合适性判断、搞笑误会分支、话芽与星级结算。
- **`src/content/`**：各区域委托数据、候选物体、提示阶梯与 `SceneGrammar` 定义，以结构化数据保存，不写死在场景代码里。
- **`src/game/`**：Phaser 场景，仅负责渲染居民、伙伴、话芽复苏表现、对话气泡、TTS 示范朗读及界面交互。
- **`src/share/`**：`recorder.ts` 等录屏与分享封装，独立模块，不可用时降级引导使用 iPad 系统录屏。
- **`src/telemetry/`**：本地记录理解率、平均句长、提示依赖与自创组合（供家长端中文展示），对外仅上报匿名聚合数字。
- **`corpus/`**：按小游戏类型存放 `.jsonl` 语料，作为每次改动后的自动化回归门禁。

## 开发方式

- 每个功能先在 `.scratch/<feature>/` 下建好 issue，再动手开发。
- 开发和自动化测试默认使用 `TypedSpeechInput`，不依赖开口即可跑通完整委托。
- 真实的儿童语音识别与录音效果必须在 iPad Safari 实机验证，结果记录在 `.scratch/speech-spike/`。

## 待技术验证的风险

- **儿童开放式语音识别准确率**：Web Speech API 对 6–10 岁中国儿童短句与裸词组的 N-best 召回率尚未实测；若误识别率过高，需在 `SpeechInput` 后切换为限定当前场景词表的 WASM 离线识别（sherpa-onnx / Vosk，见 `docs/research/browser-speech-and-recording.md`）。
- **中国大陆网络环境**：Chrome Web Speech 依赖 Google 服务在大陆预计不可用；第一版专注 iPad Safari（Apple 听写服务），需实测大陆家庭网络下的响应延迟与稳定性。
- **微信内置浏览器**：微信 WebView 通常限制麦克风或不支持 `webkitSpeechRecognition`，第一版需通过引导页提示家长改用 Safari 打开。
- **iOS 开麦音量压低 / 听筒路由**：开启麦克风时 iOS 可能自动压低媒体音量或把音频路由到听筒，需在 `.scratch/speech-spike/` 中结合 TTS 和音效实测。
