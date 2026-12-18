#!/usr/bin/env bash
set -euo pipefail

TARGET="${1:?usage: ROLLBACK_RUNTIME_LOCAL.sh TARGET BASELINE}"
BASELINE="${2:?usage: ROLLBACK_RUNTIME_LOCAL.sh TARGET BASELINE}"

mkdir -p "$(dirname "$TARGET")"
cp -- "$BASELINE" "$TARGET"
node --check "$TARGET"
sha256sum "$TARGET"
