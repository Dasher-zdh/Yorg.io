#!/usr/bin/env bash
set -euo pipefail

TARGET="${1:?target bundle path required}"
BASELINE="${2:?baseline bundle path required}"
if [[ ! -f "$BASELINE" ]]; then
  printf 'Baseline file missing: %s\n' "$BASELINE" >&2
  exit 1
fi
cp "$BASELINE" "$TARGET"
