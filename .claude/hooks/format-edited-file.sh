#!/usr/bin/env bash
# PostToolUse hook: run Prettier on the file Claude just edited.
# Never blocks: a formatting problem should not undo the edit.
set -uo pipefail

file_path=$(node -e '
  let input = "";
  process.stdin.on("data", (chunk) => (input += chunk));
  process.stdin.on("end", () => {
    try {
      process.stdout.write(JSON.parse(input).tool_input?.file_path ?? "");
    } catch {}
  });
')

if [[ -z "$file_path" || ! -f "$file_path" ]]; then
  exit 0
fi

cd "$CLAUDE_PROJECT_DIR" || exit 0
pnpm exec prettier --write --ignore-unknown --log-level warn -- "$file_path" >&2 || true
exit 0
