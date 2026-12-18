#!/usr/bin/env bash
set -euo pipefail
TARGET="${1:?Usage: ROLLBACK_ANDROID_SAVE_ICON.sh TARGET_ROOT BASELINE_ROOT}"
BASELINE="${2:?Usage: ROLLBACK_ANDROID_SAVE_ICON.sh TARGET_ROOT BASELINE_ROOT}"
cp "$BASELINE/official/game/bundle.js" "$TARGET/official/game/bundle.js"
cp "$BASELINE/app/src/main/java/com/matoxsvk/yorgio/MainActivity.java" "$TARGET/app/src/main/java/com/matoxsvk/yorgio/MainActivity.java"
cp "$BASELINE/app/src/main/AndroidManifest.xml" "$TARGET/app/src/main/AndroidManifest.xml"
cp "$BASELINE/build-android.sh" "$TARGET/build-android.sh"
rm -rf "$TARGET/app/src/main/res"
if [[ -d "$BASELINE/app/src/main/res" ]]; then
  mkdir -p "$TARGET/app/src/main"
  cp -R "$BASELINE/app/src/main/res" "$TARGET/app/src/main/res"
fi
sha256sum \
  "$TARGET/official/game/bundle.js" \
  "$TARGET/app/src/main/java/com/matoxsvk/yorgio/MainActivity.java" \
  "$TARGET/app/src/main/AndroidManifest.xml" \
  "$TARGET/build-android.sh"
