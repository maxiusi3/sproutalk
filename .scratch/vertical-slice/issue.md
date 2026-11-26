---
labels: [ready-for-human]
---

# 垂直切片（美术风格规范 + 1 个区域 3 个委托成品级）

对应阶段 4：在验证玩法趣味与语音识别可用后，确立统一的美术和音频规范，将一个区域里的 3 个委托做到可对外展示的成品质量。

## 初步范围

1. 撰写美术风格说明并确定 AI 生图参考图（明亮温暖的奇幻手绘绘本风，体现"枯萎 → 长出话芽复苏"的视觉反馈）。
2. 完成 3 个成品委托（例如失物招领、魔法小卖部、帮帮忙各 1 个）：居民情绪/动作动画、搞笑误会演出、伙伴提示动画、TTS/定制配音与音效。
3. 组织小范围儿童试玩，验证孩子主动再玩意愿与家长自发录屏意愿。

## 前置依赖

- `.scratch/woz-prototype/` 试玩通过；
- `.scratch/speech-spike/` 选定语音方案。

## 实现记录（已就绪待小范围儿童试玩）

- **美术风格规范**：已编写 [`docs/art-style.md`](../../docs/art-style.md)，确立 Meadow Lane（绿芽小巷）温暖手绘水彩绘本风、色彩规范、动画/粒子演出表与轻柔音效标准，并在 `public/assets/art/` 放入 4 张统一风格参考背景图（`town-meadow.png`、`bg-lost-found.png`、`bg-magic-shop.png`、`bg-bakery.png`）。
- **Phaser 3 绘本舞台**：已引入 `phaser`（`Phaser.CANVAS`），实现 `TownScene`（沉寂薄雾随复苏进度退散、6 个地标萌芽亮起）与 `QuestScene`（居民情绪动作、伙伴提示光环、前景草地长出话芽弹跳动画、魔法大锅与冬晨飘雪/暖阳误会粒子）。
- **音频与本地进度**：新增程序化 WebAudio 轻柔音效 [`src/audio/sfx.ts`](../../src/audio/sfx.ts) 与浏览器本地进度持久化 [`src/storage/progress.ts`](../../src/storage/progress.ts)，主界面支持真实麦克风 `Tap to Talk`（`BrowserSpeechInput`）与大人 WoZ 代输控制台并存。
- **试玩验证方式**：运行 `npm run dev`（或本地桌面 `npm run dev:http`）即可试玩 3 个旗舰委托并验收重玩与录屏意愿；配套 [`e2e/vertical-slice.spec.ts`](../../e2e/vertical-slice.spec.ts) 已通过。
