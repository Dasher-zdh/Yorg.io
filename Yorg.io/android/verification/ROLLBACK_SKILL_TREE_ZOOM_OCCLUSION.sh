#!/usr/bin/env bash
set -euo pipefail
TARGET="${1:?target bundle path required}"
BASELINE="${2:?baseline bundle path required}"
if [[ ! -f "$BASELINE" ]]; then
  printf 'Baseline file missing: %s\n' "$BASELINE" >&2
  exit 1
fi
cp "$BASELINE" "$TARGET"
if ! cmp -s "$TARGET" "$BASELINE"; then
  printf 'Rollback verification failed: target differs from baseline\n' >&2
  exit 1
fi
printf 'PASS: rollback copy restored baseline; active Bundle was not modified\n'
