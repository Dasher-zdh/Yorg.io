#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$ROOT/android"
SDK_ROOT="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-/opt/android-sdk}}"
PLATFORM="$SDK_ROOT/platforms/android-34/android.jar"
BUILD_TOOLS="$SDK_ROOT/build-tools/34.0.0"
BUILD_DIR="$ANDROID_DIR/build"
OUTPUT_DIR="$ANDROID_DIR/app/build/outputs/apk/debug"
PACKAGE_DIR="$BUILD_DIR/package"
APK_UNSIGNED="$BUILD_DIR/app-unsigned.apk"
APK_ALIGNED="$BUILD_DIR/app-aligned.apk"
KEYSTORE="$ANDROID_DIR/.debug.keystore"

for tool in "$SDK_ROOT/build-tools/34.0.0/aapt" \
            "$SDK_ROOT/build-tools/34.0.0/d8" \
            "$SDK_ROOT/build-tools/34.0.0/zipalign" \
            "$SDK_ROOT/build-tools/34.0.0/apksigner" \
            "$PLATFORM"; do
  if [[ ! -e "$tool" ]]; then
    printf 'Android SDK file missing: %s\n' "$tool" >&2
    exit 1
  fi
done

rm -rf "$BUILD_DIR"
mkdir -p "$PACKAGE_DIR" "$OUTPUT_DIR" "$BUILD_DIR/classes" "$BUILD_DIR/dex"
mkdir -p "$PACKAGE_DIR/assets/game"
cp -R "$ANDROID_DIR/official/game/." "$PACKAGE_DIR/assets/game/"

"$BUILD_TOOLS/aapt" package \
  -f \
  -M "$ANDROID_DIR/app/src/main/AndroidManifest.xml" \
  -S "$ANDROID_DIR/app/src/main/res" \
  -I "$PLATFORM" \
  --min-sdk-version 23 \
  --target-sdk-version 28 \
  -F "$APK_UNSIGNED"

javac -source 8 -target 8 -bootclasspath "$PLATFORM" \
  -d "$BUILD_DIR/classes" \
  "$ANDROID_DIR/app/src/main/java/com/matoxsvk/yorgio/MainActivity.java"

mapfile -d '' CLASS_FILES < <(find "$BUILD_DIR/classes" -type f -name '*.class' -print0)
if [[ ${#CLASS_FILES[@]} -eq 0 ]]; then
  printf 'No compiled Activity classes found in %s\n' "$BUILD_DIR/classes" >&2
  exit 1
fi

"$BUILD_TOOLS/d8" --min-api 23 --lib "$PLATFORM" \
  --output "$BUILD_DIR/dex" "${CLASS_FILES[@]}"

DEX_CLASSES="$($BUILD_TOOLS/dexdump -f "$BUILD_DIR/dex/classes.dex")"
if ! grep -Fq "Class descriptor  : 'Lcom/matoxsvk/yorgio/MainActivity;'" <<<"$DEX_CLASSES"; then
  printf 'DEX is missing MainActivity.\n' >&2
  exit 1
fi

cp "$BUILD_DIR/dex/classes.dex" "$PACKAGE_DIR/classes.dex"
(cd "$PACKAGE_DIR" && zip -q -r "$APK_UNSIGNED" .)

if [[ ! -f "$KEYSTORE" ]]; then
  keytool -genkeypair -noprompt \
    -keystore "$KEYSTORE" \
    -storepass android \
    -keypass android \
    -alias androiddebugkey \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=Android Debug,O=Android,C=US" >/dev/null 2>&1
fi

"$BUILD_TOOLS/zipalign" -f -p 4 "$APK_UNSIGNED" "$APK_ALIGNED"
"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-pass pass:android \
  --key-pass pass:android \
  --out "$OUTPUT_DIR/app-debug.apk" \
  "$APK_ALIGNED"
"$BUILD_TOOLS/apksigner" verify --verbose "$OUTPUT_DIR/app-debug.apk"

printf 'APK: %s\n' "$OUTPUT_DIR/app-debug.apk"
