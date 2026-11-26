---
labels: [ready-for-human]
---

# 真人扮演（WoZ）可玩原型与第一轮儿童试玩

搭建阶段 1 真人扮演原型（Wizard of Oz Prototype）：用最简几何图形与对话气泡表现四种委托（每种 1 个委托），接入 `TypedSpeechInput`（大人在旁边把孩子说的话打进去，绕开语音识别不确定性）。

## 任务范围

1. 按 `docs/adr/0001-web-first-with-phaser.md` 引入 `phaser`（或先用轻量 HTML/Canvas 验证，若装 Phaser 使用 `--registry=https://registry.npmmirror.com`）。
2. 实现 4 个最小可玩委托场景（失物招领、魔法小卖部、猜猜我是谁、帮帮忙各 1 个）：
   - 展示信息差画面、居民英文气泡（配 TTS 朗读）、打字输入栏、三级提示阶梯与搞笑误会反馈。
3. 编写 Playwright 端到端测试（通过打字输入跑通四种委托的成功、误会与追问分支）。
4. **完成后转为 `ready-for-human`**：开发者按 `docs/playtest-plan.md` 找 5–10 个 6–10 岁家庭实测，把观察记录与真实儿童话语写入本目录 `notes.md` 并回灌 `corpus/*.jsonl`。

## 依赖

- 依赖 `.scratch/language-engine/`、`.scratch/dialogue-engine/`、`.scratch/quest-rules/` 的最小可用版本。

## 完成标准

- 4 个委托均可完整通关、触发误会与追问、展示话芽增长；
- Playwright 端到端测试与 `npx tsc --noEmit && npx vitest run && npx vite build` 全通过；
- 人类试玩完成并产出 `notes.md` 与首批真实儿童语料。

## 实现记录（已就绪待人类试玩）

- **启动试玩**：运行 `npm run dev`，打开 `https://localhost:5173`（支持桌面浏览器与局域网 iPad）。
- **页面结构**：上方 `#game-stage` 严格全英文，包含小镇入口（6 个首区委托，含全部 4 种小游戏类型与坏脾气龙堵桥大委托）、几何占位 SVG、信息差线索卡、三级提示阶梯、搞笑误会与星级/话芽结算；底部 `#woz-operator-dock` 为大人测试控制台（接入 `TypedSpeechInput`，支持回车代输、一键“沉默 5s”触发提示、TTS 朗读开关、“家长摘要”看四项“用会”指标、“导出语料”下载匿名 JSONL）。
- **端到端测试**：`npm run test:e2e`（`e2e/woz.spec.ts`）已覆盖小镇入口零中文校验、4 种小游戏类型与大委托通关、搞笑误会、追问补全与三级提示阶梯。
