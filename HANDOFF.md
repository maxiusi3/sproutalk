# 话芽镇（Sproutalk）项目现状与交接文档（HANDOFF）

> **更新日期**：2026-11-29
> **当前阶段**：已完成全部前置工程模块与阶段 5 第一版 H5 代码交付（`.scratch/v1-launch/`），已发布至 Vercel 生产环境并完成线上真人模拟浏览测试与 13 条 Playwright 端到端回归，已合并回 `main` 主分支。
> **线上体验地址**：https://sproutalk.vercel.app/ （iPad 语音与录屏验证页：https://sproutalk.vercel.app/speech-spike.html ）

---

## 一、接手 Agent 必读铁律

1. **纯 AI 驱动，只按阶段和依赖排序，绝不估算工期**：切勿在计划中估算时间周期，也不要以时间不足为由裁剪核心设计。
2. **严格遵守领域词汇表 [`GLOSSARY.md`](./GLOSSARY.md)**：严禁使用旧设计术语（不要出现"关卡、判定、指令、节点、僵尸、儿歌、防御塔、水晶、歌句、跟读"等词），统一使用**话芽镇、居民、区域、委托、大委托、小游戏类型、说话目的、信息差、场景语法、词库、意图、词槽、理解结果、误会、复述、追问、提示阶梯、话芽、自创组合、语料**。
3. **逻辑与画面彻底解耦**：词库、场景语法理解、对话状态机与四种委托规则一律写在纯 TypeScript 模块（`src/language/`、`src/dialogue/`、`src/quests/`）中并用 Vitest 单元测试 + 语料回归测试验证；Phaser 场景只负责渲染与交互转发。
4. **国内网络环境**：安装 npm 包建议使用 `--registry=https://registry.npmmirror.com`。

---

## 二、为什么重新设计，以及保留 / 删除了什么

原设计（"唱儿歌打僵尸"）本质上属于跟读判分或语音按钮控制，玩家无需理解英文意思即可推进。现已彻底推倒重做为**《话芽镇》（Sproutalk）**：玩家通过说英语与居民真实交流来解决委托，说出的意思直接决定游戏世界的剧情反应。

### 已删除的旧代码（可随时在 Git 基线 `60f2f4c` 中查回）
- `src/game/`、`src/level/`、`src/content/`、`src/judge/`、`src/speech/keyboard-input.ts`、`src/speech/keyboard-input.test.ts`、`spike/`（除 `recorder.ts` 外）及旧的 `.scratch/` 任务单。

### 保留并改造的底层模块
- [`src/speech/browser-recognition.ts`](./src/speech/browser-recognition.ts)：原样保留 Web Speech N-best 多候选识别封装。
- [`src/speech/speech-input.ts`](./src/speech/speech-input.ts) & [`browser-input.ts`](./src/speech/browser-input.ts)：已改造为基于 `ListenHints` 返回候选文本列表 `Heard`。
- [`src/speech/typed-input.ts`](./src/speech/typed-input.ts)：新实现的打字输入适配器（含单元测试），供自动化测试与阶段 1 真人扮演原型使用。
- [`src/language/`](./src/language/)：已完成拆分后的纯 TS 语言引擎，包括 `normalize.ts`（0–100 数词、子句切分、编辑距离容错）、`types.ts`、`constants.ts`、403 概念词库（`lexicon-data.ts` + `lexicon.ts`）、词库标注与精确词优先消歧（`tagging.ts`）、五类意图评估器（`intents/universal.ts`、`intents/describe.ts`、`intents/request.ts`、`intents/question.ts`、`intents/offer.ts`、`intents/types.ts`）、入口协调与自创组合判断（`understand.ts`）以及 `corpus-runner.ts`（含概念 ID 合法性校验），配 **230 条**语料回归测试（[`corpus/`](./corpus/)）。
- [`src/dialogue/`](./src/dialogue/)：已完成纯 TS 回合制对话状态机，包括 `types.ts`、英文语法格式化（`grammar-format.ts`）、复述生成（`recast.ts`）、半懂追问（`clarify.ts`）、三级提示阶梯（`hint-ladder.ts`）、多轮词槽合并与跨轮修改（`slot-merger.ts`）及 `DialogueMachine`（`dialogue-machine.ts`），含四项“用会”学习指标统计。
- [`src/quests/`](./src/quests/) & [`src/content/`](./src/content/)：已完成四种小游戏类型（失物招领、魔法小卖部、猜猜我是谁、帮帮忙）、坏脾气龙堵桥大委托（`grand-quest.ts`）、星级与话芽结算（`scoring.ts`）及首区 6 个示范委托配置（`src/content/quests.ts`）。
- [`src/audio/`](./src/audio/) & [`src/share/recorder.ts`](./src/share/recorder.ts)：保留 TTS 朗读与录屏能力，新增阶段 4 绘本风程序化 WebAudio 音效 [`src/audio/sfx.ts`](./src/audio/sfx.ts)。
- [`src/storage/progress.ts`](./src/storage/progress.ts)：纯本地学习进度与“用会”累计指标持久化（无个人隐私字段）。
- [`src/compliance/consent.ts`](./src/compliance/consent.ts) & [`src/telemetry/analytics.ts`](./src/telemetry/analytics.ts)：第一版家长须知与算术验证门槛（Parental Gate + 不开麦兜底）、纯数字匿名聚合统计埋点与透明预览。
- [`src/share/recorder.ts`](./src/share/recorder.ts) & [`src/share/share-clip.ts`](./src/share/share-clip.ts)：本机舞台精彩片段录制、系统分享及 iPad 控制中心系统录屏降级引导。
- [`src/game/`](./src/game/)、[`docs/art-style.md`](./docs/art-style.md)、[`public/assets/art/`](./public/assets/art/)：已完成第一版完整 9 委托（Meadow Lane）与 Phaser 3 动画舞台（`TownScene` 9 地标沉寂薄雾→复苏开花、`QuestScene` 飘雪/下雨/暖阳与长话芽粒子）。
- [`src/speech-spike/`](./src/speech-spike/) 与 [`speech-spike.html`](./speech-spike.html)：已完成阶段 2 iPad Safari 开放式儿童语音与录屏验证页（接入 `BrowserSpeechInput`、`recognizeOnce`、`understand` 引擎、`recordClip` 与 `results.md` 一键导出），配 [`e2e/speech-spike.spec.ts`](./e2e/speech-spike.spec.ts) 端到端测试。

---

## 三、阶段路线与当前 Issue 执行顺序

完整产品设计见 [`docs/product.md`](./docs/product.md)，技术架构见 [`docs/architecture.md`](./docs/architecture.md)，语言引擎规格见 [`docs/scene-grammar.md`](./docs/scene-grammar.md) 与 [`docs/lexicon.md`](./docs/lexicon.md)。

按依赖关系推进以下 `.scratch/` 中的任务单：

1. **`.scratch/_done/language-engine/`**（已完成）：已实现词库（`src/language/lexicon.ts`）、规则式场景语法理解引擎（`src/language/understand.ts`）与 `corpus/*.jsonl` 回归测试框架。
2. **`.scratch/_done/dialogue-engine/`**（已完成）：已实现回合制对话状态机（`src/dialogue/`）、半懂追问合并、复述生成与三级提示阶梯。
3. **`.scratch/_done/quest-rules/`**（已完成）：已实现四种小游戏类型（失物招领、魔法小卖部、猜猜我是谁、帮帮忙）与大委托的纯 TS 规则（`src/quests/`）、首区配置（`src/content/`），并补齐 6 套共 230 条语料回归测试。
4. **`.scratch/woz-prototype/`**（`ready-for-human`）：已完成几何占位真人扮演原型与 Playwright E2E 测试；运行 `npm run dev:http` 打开 `http://localhost:5173`（或 `npm run dev` 打开 `https://localhost:5173`）即可试玩并导出匿名语料，等待人类按 [`docs/playtest-plan.md`](./docs/playtest-plan.md) 开展 5–10 组家庭试玩并产出 `notes.md`。
5. **`.scratch/speech-spike/`**（`ready-for-human`）：已完成 iPad Safari 语音识别与录屏验证页（`npm run dev` 后真机访问 `https://<局域网IP>:5173/speech-spike.html`），等待真机实测并导出 `results.md`。
6. **`.scratch/naming/`**（`ready-for-human`）& **`.scratch/hosting/`**（`needs-info`）：人类核查"话芽镇 / Sproutalk"商标与应用商店重名、拍板域名与备案方案。
7. **`.scratch/vertical-slice/`**（`ready-for-human`）：已完成美术风格规范（`docs/art-style.md`）、4 张绘本风背景图、Phaser 3 动画舞台（`TownScene` / `QuestScene`）、WebAudio 音效与本地进度持久化，待小范围试玩验收。
8. **`.scratch/v1-launch/`**（`ready-for-human`）：已完成 9 委托首区内容、家长同意与 Parental Gate、微信转 Safari 引导、本机录屏分享与降级引导及匿名聚合统计（配 [`e2e/v1-launch.spec.ts`](./e2e/v1-launch.spec.ts)），待前置人类核查与备案就绪后发布。
9. **`.scratch/feedback-loop/`**（`ready-for-agent`）：学习反馈闭环（见 [`docs/feedback-loop.md`](./docs/feedback-loop.md)）。F1（复述差异提取、诚实裁判语料、误会不降星）已完成；F2 差异账本与吸收判定待做。
10. **`.scratch/speaking-scaffolds/`**（`ready-for-agent`）：沉默期开口脚手架（见 [`docs/speaking-scaffolds.md`](./docs/speaking-scaffolds.md)），含**韵律唱段**与**伙伴陪唱**渐隐、**伙伴**小宝宝学舌人设、本机**变声魔法**（严格对齐 [`docs/compliance.md`](./docs/compliance.md)）。
