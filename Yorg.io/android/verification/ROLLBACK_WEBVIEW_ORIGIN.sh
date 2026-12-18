#!/usr/bin/env bash
set -euo pipefail

COPY_DIR="${1:?usage: ROLLBACK_WEBVIEW_ORIGIN.sh COPY_DIR}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_DIR="$SCRIPT_DIR/pre-webview-origin"

for file in MainActivity.java AndroidManifest.xml index.html; do
  if [[ ! -f "$SOURCE_DIR/$file" ]]; then
    printf 'Rollback source missing: %s\n' "$SOURCE_DIR/$file" >&2
    exit 1
  fi
done

mkdir -p "$COPY_DIR"
cp "$SOURCE_DIR/MainActivity.java" "$COPY_DIR/MainActivity.java"
cp "$SOURCE_DIR/AndroidManifest.xml" "$COPY_DIR/AndroidManifest.xml"
cp "$SOURCE_DIR/index.html" "$COPY_DIR/index.html"

cmp -s "$SOURCE_DIR/MainActivity.java" "$COPY_DIR/MainActivity.java"
cmp -s "$SOURCE_DIR/AndroidManifest.xml" "$COPY_DIR/AndroidManifest.xml"
cmp -s "$SOURCE_DIR/index.html" "$COPY_DIR/index.html"

printf 'ROLLBACK_RESULT=restored pre-secure-origin Android launcher in %s\n' "$COPY_DIR"
printf 'ROLLBACK_MAIN_ACTIVITY_SHA256=%s\n' "$(sha256sum "$COPY_DIR/MainActivity.java" | awk '{print $1}')"
printf 'ROLLBACK_MANIFEST_SHA256=%s\n' "$(sha256sum "$COPY_DIR/AndroidManifest.xml" | awk '{print $1}')"
printf 'ROLLBACK_PAGE_SHA256=%s\n' "$(sha256sum "$COPY_DIR/index.html" | awk '{print $1}')"
