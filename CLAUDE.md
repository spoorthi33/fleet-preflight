@AGENTS.md

# Claude Code

- Start each task in plan mode and wait for the plan to be approved.
- Show evidence: the command you ran and its output, not just "tests pass".
- When something fails, explain the cause with evidence before changing code.
- Before finishing a task, run `/code-review` on the branch and report what it found.
- Hooks in `.claude/settings.json` (added in P0-1) enforce formatting, typecheck and tests.
