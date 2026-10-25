# Issue tracker

**Where issues live:** local markdown files under `.scratch/<feature>/` in this repo.

This is a solo or pre-remote workflow. Issues are plain markdown files, one per feature or bug, organized in subdirectories. No GitHub/GitLab account required.

## Creating issues

When creating a new issue:

1. Pick a short kebab-case name for the feature/bug (e.g., `auth-flow`, `api-timeout`)
2. Create the directory: `.scratch/<name>/`
3. Write the issue as `.scratch/<name>/issue.md`

The issue file should include:
- A clear title (H1)
- Description of the problem or feature
- Acceptance criteria or definition of done
- Any relevant context or constraints

## Triage labels

Label an issue by adding a `labels:` frontmatter field:

```markdown
---
labels: [needs-triage, ready-for-agent]
---

# Issue title
...
```

See `triage-labels.md` for the vocabulary.

## Status tracking

Use the directory to hold related artifacts:
- `issue.md` — the issue itself
- `notes.md` — working notes, research
- `plan.md` — implementation plan
- `*.png` / `*.jpg` — screenshots, mockups

Close an issue by moving its directory to `.scratch/_done/<name>/` or deleting it.

## Finding issues

Agents can list open issues with:
```bash
find .scratch -maxdepth 1 -type d ! -name '_done' ! -name '.scratch'
```

And read them with standard file tools (Read, grep, etc.).

## PRs as a request surface

**Enabled:** No

External PRs are not treated as issues. If you want unsolicited PRs to enter the triage queue, flip this to "Yes" and describe the workflow.
