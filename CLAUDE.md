# Justalk

一款让孩子在 iPad 上通过游戏"用会"英语的产品。开发者完全依靠 AI 写代码。

- `HANDOFF.md`：**项目全面审计与开发交接文档（接手 Agent 请第一个读）**，包含精确断点诊断、代码状态与下一步行动步骤。
- `docs/product.md`：产品设计，包括所有已定决策、第一版范围和阶段路线。做任何功能前先读相关章节。
- `docs/architecture.md`：技术栈、模块边界、语音输入接口和测试方式。写代码前先读。
- `docs/compliance.md`：上线合规、游戏版号、未成年人隐私保护、儿歌公有领域版权核查与商标冲突审计。
- `docs/learning-design.md` & `docs/playtest-plan.md`：教学设计风险调优、新课标对标与四轮儿童试玩方案。
- `docs/market/`：市场调研（`market-research.md`）、竞品分析（`competitors.md`）与市场进入策略（`go-to-market.md`）。
- 规划只按阶段和依赖排序。开发全靠 AI，工期不是约束。

## Agent skills

### Issue tracker

Issues are tracked as markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-state vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` at repo root + `docs/adr/` for ADRs. See `docs/agents/domain.md`.
