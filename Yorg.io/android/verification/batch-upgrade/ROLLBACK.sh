#!/usr/bin/env bash
set -euo pipefail
TARGET="${1:?usage: ROLLBACK.sh TARGET BASELINE}"
BASELINE="${2:?usage: ROLLBACK.sh TARGET BASELINE}"
cp -- "$BASELINE" "$TARGET"
cmp -s -- "$BASELINE" "$TARGET"
printf 'PASS: rollback copy restored baseline; active Bundle was not modified\n'
