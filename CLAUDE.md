# 话芽镇（Sproutalk）

一款让 6–10 岁玩家在 iPad 上通过**说英语与居民交流**来解决问题的网页游戏。开发者完全依靠 AI 写代码。

- `HANDOFF.md`：**项目现状与交接文档（接手 Agent 请第一个读）**，包含代码架构现状、核心铁律与下一步行动顺序。
- `GLOSSARY.md`：**领域词汇表（硬约束）**，代码标识符、文档、UI 文案与 Issue 必须严格遵守。
- `docs/product.md`：产品主张、五条设计铁律、四种小游戏类型、阶段路线与第一版范围。
- `docs/scene-grammar.md` & `docs/lexicon.md`：第一版规则式语言理解引擎的完整场景语法规格与 400+ 标准词库。
- `docs/architecture.md`：技术栈、端到端流水线、模块边界与测试方式。写代码前先读。
- `docs/compliance.md`：上线合规、游戏版号、未成年人隐私保护与品牌商标核查。
- `docs/learning-design.md` & `docs/playtest-plan.md`：教学理论基础、新课标对标与阶段 1 真人扮演试玩方案。
- `docs/research/`：语音识别与评测技术调研。
- 规划只按阶段和依赖排序。开发全靠 AI，工期不是约束。

## Agent skills

### Issue tracker

Issues are tracked as markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-state vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` at repo root + `docs/adr/` for ADRs. See `docs/agents/domain.md`.
