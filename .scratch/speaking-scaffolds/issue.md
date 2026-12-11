---
labels: [ready-for-human]
---

# 开口脚手架：韵律唱段、伙伴小宝宝与变声魔法

完整设计见 [`docs/speaking-scaffolds.md`](../../docs/speaking-scaffolds.md)。

## 目标

帮助“爱看爱听不爱说、但愿意跟着唱”的沉默期儿童自然开口，同时严守“意思决定结果”“游戏内零中文”“不录存上传音频”的铁律：
1. **韵律唱段与伙伴陪唱**：居民带节拍唱段，伙伴陪唱音量随练习次数自动渐隐，空位前停拍再交给理解引擎；通关后用玩家说出的短语生成专属庆祝唱段。
2. **伙伴小宝宝人设**：伙伴改为刚学说话的小宝宝，玩家被听懂时奶声奶气学舌（偶尔俏皮学错再改对），提示阶梯全改宝宝口吻。
3. **本机变声魔法**：基于 WebAudio 的纯内存瞬时变调回放（小芽宝宝 / 小松鼠 / 小火龙），含严格合规披露与“仅打字模式”禁麦兜底。

## 完成标准

- `GLOSSARY.md`、`docs/compliance.md`、`docs/speaking-scaffolds.md`、`HANDOFF.md` 更新一致；
- 纯 TS 单元测试覆盖小宝宝伙伴、韵律唱段与伙伴陪唱渐隐、本机变声魔法隐私约束；
- `npx tsc --noEmit && npx vitest run && npx vite build && npm run test:e2e` 全部通过，游戏内零中文。

## 实现记录（核心功能已就绪，待 iPad 真机与家庭试玩）

1. **术语、合规与文档**：更新 [`GLOSSARY.md`](../../GLOSSARY.md)、[`docs/compliance.md`](../../docs/compliance.md)、[`docs/speaking-scaffolds.md`](../../docs/speaking-scaffolds.md) 与 [`HANDOFF.md`](../../HANDOFF.md)。
2. **小宝宝伙伴人设**：[`src/dialogue/baby-buddy.ts`](../../src/dialogue/baby-buddy.ts) + [`baby-buddy.test.ts`](../../src/dialogue/baby-buddy.test.ts) 实现学舌模仿（每第 3 次听懂触发俏皮口误 + 咯咯笑改对）与宝宝口吻三级提示阶梯，已接入 [`dialogue-machine.ts`](../../src/dialogue/dialogue-machine.ts)。
3. **韵律唱段与伙伴陪唱**：[`src/dialogue/chant.ts`](../../src/dialogue/chant.ts) + [`chant.test.ts`](../../src/dialogue/chant.test.ts) + [`src/audio/chant-player.ts`](../../src/audio/chant-player.ts) 实现 9 委托留空停拍唱段、伙伴陪唱 3 档渐隐（全陪唱 → 轻声陪唱 → 静静拍手倾听）及通关专属庆祝唱段。
4. **本机变声魔法**：[`src/audio/voice-magic.ts`](../../src/audio/voice-magic.ts) + [`voice-magic.test.ts`](../../src/audio/voice-magic.test.ts) 实现 4 种预设（`Off` / `Baby` / `Squirrel` / `Dragon`）的纯内存 WebAudio 实时变调回放与 TTS 变声回响兜底；`typing_only` 模式下严禁调用 `getUserMedia`，播完/离页立即停麦清空内存。
5. **舞台与家长同意页集成**：[`src/game/app.ts`](../../src/game/app.ts) 与 [`src/game/styles.css`](../../src/game/styles.css) 接入 `Chant!`、伙伴气泡、`Voice Magic` 预设与 `Magic Echo`、通关 `Sing Our Chant!`、家长同意页披露条目及 `pagehide` 释放；[`e2e/v1-launch.spec.ts`](../../e2e/v1-launch.spec.ts) 全量端到端测试通过。
