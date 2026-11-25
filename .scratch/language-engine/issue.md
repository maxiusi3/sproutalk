---
labels: [ready-for-agent]
---

# 语言理解引擎（词库 + 场景语法 + 语料回归测试框架）

依据 [`docs/scene-grammar.md`](../../docs/scene-grammar.md) 与 [`docs/lexicon.md`](../../docs/lexicon.md) 实现《话芽镇》第一版纯 TypeScript 规则式语言理解引擎，不依赖浏览器与 Phaser。

## 任务范围

1. **`src/language/lexicon.ts`**：按 `docs/lexicon.md` 落地标准词库数据结构（覆盖 15 个类别 ≥400 概念、同义词、多词短语、复数、语义属性 `traits` 与 ≥60 条儿童高频 ASR 误识别映射）。
2. **`src/language/understand.ts`**：按 `docs/scene-grammar.md` 七步流水线实现 `understand(alternatives, sceneGrammar)`：
   - 去口头填充词与相邻重复折叠、起头改口截断；
   - 多词短语最长匹配概念标注 + 场景白名单消歧 + `withinOneEdit` 容错；
   - 句式线索 + 场景期望先验打分（支持通用意图与四种说话目的全部业务意图）；
   - 局部词槽绑定（数量、形容词、`with`/`without`、并列 `and`、否定作用域）；
   - 输出四档理解结果（`understood` / `partial` / `unknown` / `silence`）及中文/拼音引导标识。
3. **语料回归测试框架**：支持读取 `corpus/*.jsonl`，用 Vitest 校验理解结果、意图与词槽，输出端到端通过率报告。

## 依赖

- 依赖阶段 0 已完成的 `src/language/normalize.ts` 及 `docs/scene-grammar.md`、`docs/lexicon.md`。

## 完成标准

- 实现 `lexicon.ts`、`understand.ts` 与语料回归运行器；
- `npx tsc --noEmit && npx vitest run` 零报错通过；
- 每种小游戏类型与通用意图均配有完整单元测试和初始语料回归用例且 100% 通过。
