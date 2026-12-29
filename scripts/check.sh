#!/usr/bin/env bash
# Types, tests and lint of changed files, side by side. Only types and tests decide the result, as in CI.
set -uo pipefail
cd "$(dirname "$0")/../app"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT

npx tsc --noEmit >"$out/types" 2>&1 & types=$!
npx jest --ci >"$out/tests" 2>&1 & tests=$!
{ git diff -z --name-only --relative --diff-filter=d HEAD -- '*.ts' '*.tsx'
  git ls-files -z --others --exclude-standard -- '*.ts' '*.tsx'
} | xargs -0 -r npx eslint >"$out/lint" 2>&1 & lint=$!

failed=0
wait "$types" && echo "types: ok" || { failed=1; echo "types: FAILED"; cat "$out/types"; }
wait "$tests" && { echo "tests: ok"; grep '^Tests:' "$out/tests"; } || { failed=1; echo "tests: FAILED"; cat "$out/tests"; }
wait "$lint" && echo "lint (changed files): ok" || echo "lint (changed files): problems, advisory"
cat "$out/lint"
exit "$failed"
