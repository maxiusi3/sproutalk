---
labels: [ready-for-agent]
---

# 反馈闭环：复述差异 → 吸收 → 开花

完整设计见 [`docs/feedback-loop.md`](../../docs/feedback-loop.md)。

## 问题

话芽镇已经有"诚实裁判"（居民按意思照做）和"没有选项"的交流方式，但还不知道居民的复述有没有被玩家吸收。另外，星级里"误会 ≤ 1 次才给 3 星"会让玩家不敢尝试，和产品主张冲突。

## 待人类拍板

1. 新术语：反馈回合、复述差异、吸收、开花、回访、讲给伙伴听、误会图鉴、先开口。
2. 第六条设计铁律"计算吸收，不计算时长"。
3. 先干再学用方案 A 还是方案 B（建议由试玩决定）。
4. 是否先完成 `woz-prototype` 家庭试玩，再推进 F5。

## 实施顺序

F0 拍板与试玩 → F1 复述差异提取、诚实裁判语料、星级调整 → F2 差异账本与吸收判定 → F3 回访 / F4 开花与误会图鉴 / F6 家长端 → F5 讲给伙伴听与先干再学 → F7 大模型居民（阶段 6）。

## 完成标准

- 各阶段 `npx tsc --noEmit && npx vitest run && npx vite build` 与 Playwright 端到端测试全部通过；
- 语料新增 `expectedGaps` 与 `honesty` 类别回归测试；
- 家长端不出现时长、连续天数或打卡日历；游戏内零中文。

## 实现记录

### F1（已完成）
- **术语与铁律**：[`GLOSSARY.md`](../../GLOSSARY.md) 写入 8 个新术语并更新"星级"定义；[`docs/product.md`](../../docs/product.md) 与 [`CLAUDE.md`](../../CLAUDE.md) 写入第六条设计铁律"计算吸收，不计算时长"；[`docs/feedback-loop.md`](../../docs/feedback-loop.md) 同步更新。
- **复述差异提取**：[`src/dialogue/recast-gaps.ts`](../../src/dialogue/recast-gaps.ts) 实现 `extractRecastGaps`（第一批覆盖 `plural`、`article`、`word-order`、`with-phrase`），[`src/dialogue/types.ts`](../../src/dialogue/types.ts)、[`src/dialogue/dialogue-machine.ts`](../../src/dialogue/dialogue-machine.ts) 与 [`src/dialogue/index.ts`](../../src/dialogue/index.ts) 接入 `gaps` 与 `clarifyCount`/`recastGapTurns`/`recastGapCount`；[`src/dialogue/recast-gaps.test.ts`](../../src/dialogue/recast-gaps.test.ts) 验证通过。
- **诚实裁判语料**：新增 [`corpus/honesty.jsonl`](../../corpus/honesty.jsonl)（13 条），并在 [`src/language/corpus.test.ts`](../../src/language/corpus.test.ts)（共用 [`src/language/corpus-scenes.ts`](../../src/language/corpus-scenes.ts)）纳入回归。
- **星级调整**：[`src/quests/scoring.ts`](../../src/quests/scoring.ts) 的 `computeStars(summary)` 移除 `misunderstandings` 参数，5 个委托实现与 [`src/quests/quests.test.ts`](../../src/quests/quests.test.ts) 同步更新（误会不降星）。
