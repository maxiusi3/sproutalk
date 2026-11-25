---
labels: [ready-for-agent]
---

# 对话状态机（追问 + 复述 + 提示阶梯）

基于 `docs/scene-grammar.md` 第五至七章，实现不依赖渲染层的纯 TypeScript 回合制对话状态机 `src/dialogue/`。

## 任务范围

1. **多轮词槽合并与追问状态**：
   - 当理解结果为 `partial`（半懂）时，保留已识别词槽，根据缺失项生成对应**追问**语句（如 `"Big or small?"`、`"How many apples do you want?"`）；
   - 在下一回合收到 `refine` / `modify_request` / `self_correct` 时自动合并或覆盖已有词槽。
2. **复述（Recast）生成器**：
   - 根据词槽与词库复数/不可数/`a` vs `an` 规则，生成自然、语法正确的居民**复述**英文句。
3. **三级提示阶梯管理**：
   - 沉默或连续 2 次 `unknown` 自动升级：图片提示 → 关键词气泡 → 伙伴示范句；
   - 准确记录本回合与本委托使用过的最高提示级数、是否使用了第 3 级示范句、有效句长与**自创组合**标记。

## 依赖

- 依赖 `.scratch/language-engine/`。

## 完成标准

- 完成 `src/dialogue/` 核心模块与全覆盖 Vitest 单元测试；
- `npx tsc --noEmit && npx vitest run` 零报错通过。
