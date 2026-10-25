# Triage labels

The `triage` skill uses these labels to route issues through the workflow.

## Label vocabulary

| Role | Label string | Meaning |
|------|-------------|---------|
| Needs triage | `needs-triage` | New issue awaiting initial review |
| Needs info | `needs-info` | Blocked on user input or clarification |
| Ready for agent | `ready-for-agent` | Agent can pick this up and implement |
| Ready for human | `ready-for-human` | Needs human decision, review, or approval |
| Won't fix | `wontfix` | Closed without action |

## Usage

These are the canonical states. When an issue moves between states, the `triage` skill updates its labels accordingly.

**Example:**
- Issue starts with `needs-triage`
- After review, moves to `ready-for-agent` or `needs-info`
- Implementation done → `ready-for-human` for code review
- Merged or closed → remove labels or add `wontfix`

For local markdown issues (`.scratch/<feature>/issue.md`), labels live in frontmatter:

```markdown
---
labels: [ready-for-agent]
---

# Feature title
...
```

## Overrides

This vocabulary matches the `triage` skill's defaults. If you need different names (e.g., your tracker already uses `bug:triage` instead of `needs-triage`), edit this file and map each role to your label string.
