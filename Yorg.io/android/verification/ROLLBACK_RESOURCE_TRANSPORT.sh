#!/usr/bin/env bash
set -euo pipefail

COPY_DIR="${1:?usage: ROLLBACK_RESOURCE_TRANSPORT.sh COPY_DIR}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BASELINE="$SCRIPT_DIR/resource-transport-baseline/bundle.js"
EXPECTED_SHA256="7106bf11332da606ac16c5e432fc447747776794bfc0e9f6468aad4d4531e699"

if [[ ! -f "$BASELINE" ]]; then
  printf 'Resource transport baseline missing: %s\n' "$BASELINE" >&2
  exit 1
fi

mkdir -p "$COPY_DIR"
cp "$BASELINE" "$COPY_DIR/bundle.js"
actual_sha256="$(sha256sum "$COPY_DIR/bundle.js" | awk '{print $1}')"
if [[ "$actual_sha256" != "$EXPECTED_SHA256" ]]; then
  printf 'Rollback verification failed: %s\n' "$actual_sha256" >&2
  exit 1
fi

node --check "$COPY_DIR/bundle.js"
printf 'ROLLBACK_RESULT=restored pre-resource-transport bundle in %s\n' "$COPY_DIR"
printf 'ROLLBACK_BUNDLE_SHA256=%s\n' "$actual_sha256"
