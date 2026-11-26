---
labels: [ready-for-human]
---

# 第一版（阶段 5 H5）上线总追踪单

对应 [`docs/product.md`](../../docs/product.md) 第一版上线范围，待前置验证完成后拆分推进。

## 包含清单

1. 1 个完整区域（四种小游戏类型若干委托 + 坏脾气龙堵桥大委托）。
2. 话芽镇主街区复苏可视化、星级结算与重玩。
3. 录屏分享功能（含 iPad 系统录屏降级引导）。
4. 家长同意页（按 `docs/compliance.md` 4.3 清单，含 Parental Gate 与不开麦兜底）。
5. 家长端中文学习数据页面（理解率、平均句长、提示依赖、自创组合，全部本地存储）。
6. 微信内置浏览器转 Safari 引导页与匿名聚合统计埋点。

## 前置依赖

- `.scratch/vertical-slice/` 试玩达标；
- `.scratch/hosting/` 与 `.scratch/naming/` 拍板。

## 实现记录（第一版 H5 功能已就绪，待域名/商标拍板与真机回归）

1. **完整 9 委托首区（Meadow Lane）**：在 [`src/content/quests.ts`](../../src/content/quests.ts) 补齐 `QUEST_LOST_BUNNY`、`QUEST_TREEHOUSE_FRIEND`、`QUEST_RAINY_POSTMAN`，涵盖 2 失物招领 + 2 魔法小卖部 + 2 猜猜我是谁 + 2 帮帮忙 + 1 堵桥大委托（9 地标复苏花朵 + 下雨/飘雪动态场景）。
2. **家长同意页与验证门槛**：[`src/compliance/consent.ts`](../../src/compliance/consent.ts) 实现两位数加法 Parental Gate 与不开麦“仅打字模式”兜底（按 `docs/compliance.md` 4.3 全清单）。
3. **本机录屏与 iPad 系统录屏降级引导**：[`src/share/share-clip.ts`](../../src/share/share-clip.ts) + 分享弹窗支持 5 秒片段本机录制与系统分享，并常驻 Control Center 系统录屏指引。
4. **微信转 Safari 引导与隐私安全聚合埋点**：[`src/telemetry/analytics.ts`](../../src/telemetry/analytics.ts) 仅累计纯数字匿名指标并在家长面板透明预览，严禁上传原音与识别文本。
5. **端到端验证**：[`e2e/v1-launch.spec.ts`](../../e2e/v1-launch.spec.ts) 已覆盖上述全流程。
