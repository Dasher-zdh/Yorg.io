#!/usr/bin/env bash
set -euo pipefail
TARGET_DIR="${1:?usage: $0 TARGET_DIR [BASELINE_DIR]}"
BASELINE_DIR="${2:-$(cd "$(dirname "${BASH_SOURCE[0]}")/particle-kill-once-baseline" && pwd)}"
mkdir -p "$TARGET_DIR"
cp "$BASELINE_DIR/bundle.js" "$TARGET_DIR/bundle.js"
sha256sum "$TARGET_DIR/bundle.js"
