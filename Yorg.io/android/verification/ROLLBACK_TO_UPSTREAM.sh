#!/usr/bin/env bash
set -euo pipefail

COPY_DIR="${1:?usage: ROLLBACK_TO_UPSTREAM.sh COPY_DIR}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE="$SCRIPT_DIR/pre-restore-current/bundle.js"
EXPECTED_SHA256="6a16f90f5bb13a2f597975d1a7773a694ebfb63eec6260ac13a545d6b2d6bbd1"

if [[ ! -f "$SOURCE" ]]; then
  printf 'Pre-restore bundle missing: %s\n' "$SOURCE" >&2
  exit 1
fi

mkdir -p "$COPY_DIR"
cp "$SOURCE" "$COPY_DIR/bundle.js"
actual_sha256="$(sha256sum "$COPY_DIR/bundle.js" | awk '{print $1}')"
if [[ "$actual_sha256" != "$EXPECTED_SHA256" ]]; then
  printf 'Rollback verification failed: %s\n' "$actual_sha256" >&2
  exit 1
fi

node --check "$COPY_DIR/bundle.js"
printf 'ROLLBACK_RESULT=restored pre-restore Android game bundle in %s\n' "$COPY_DIR"
printf 'ROLLBACK_BUNDLE_SHA256=%s\n' "$actual_sha256"
