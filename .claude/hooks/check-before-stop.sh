#!/usr/bin/env bash
# Stop hook: run typecheck and unit tests before Claude finishes.
#
# - Exit 2 blocks the stop and shows stderr to Claude. It blocks at most once per stop:
#   when stop_hook_active is true, Claude is already continuing because of this hook.
# - After a passing run it stores a fingerprint of the code state (HEAD, the diff against
#   HEAD and the untracked files) in .git/. If nothing has changed since, it skips the suite,
#   so plain replies stay fast. Commits change HEAD, so committed work is checked too.
set -uo pipefail

stop_hook_active=$(node -e '
  let input = "";
  process.stdin.on("data", (chunk) => (input += chunk));
  process.stdin.on("end", () => {
    try {
      process.stdout.write(String(JSON.parse(input).stop_hook_active === true));
    } catch {
      process.stdout.write("false");
    }
  });
')

if [[ "$stop_hook_active" == "true" ]]; then
  exit 0
fi

cd "$CLAUDE_PROJECT_DIR" || exit 0

fingerprint_file=$(git rev-parse --git-path claude-stop-check-fingerprint) || exit 0

fingerprint=$(
  {
    git rev-parse --verify --quiet HEAD || echo "no-commits"
    git diff HEAD --binary --no-ext-diff 2>/dev/null
    git ls-files --others --exclude-standard -z | while IFS= read -r -d '' path; do
      printf '%s\0' "$path"
      git hash-object -- "$path"
    done
  } | git hash-object --stdin
)

if [[ -f "$fingerprint_file" && "$(cat "$fingerprint_file")" == "$fingerprint" ]]; then
  exit 0
fi

if ! output=$(pnpm typecheck 2>&1 && pnpm test 2>&1); then
  echo "Typecheck or unit tests failed. Fix them before finishing:" >&2
  echo "$output" >&2
  exit 2
fi

echo "$fingerprint" > "$fingerprint_file"
exit 0
