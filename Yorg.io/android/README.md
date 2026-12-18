# Android build

The wrapper is a native Android Activity with the official YORG.io game page
and bundled game resources. The launcher passes `lang=zh-cn`, so the official
Chinese translation is selected when the game starts. The page, game core,
sprite atlas, fonts, and background music are packaged into the APK.

The WebView opens the packaged page at
`https://appassets.androidplatform.net/assets/game/index.html`. The launcher
maps this HTTPS asset origin back to the APK. The official game Bundle stays
unchanged while its Blob Web Workers can calculate transport paths from a
secure origin.

Web-only advertising and chat hooks are omitted from the local page. The game
can still use local storage for save data. Online leaderboard requests are
allowed to fail without preventing the local game from starting.

Requirements: JDK 8 or later and Android SDK platform 34 with build-tools 34.0.0.
Set `ANDROID_SDK_ROOT` when the SDK is not at `/opt/android-sdk`.

```sh
./android/build-android.sh
```

The signed debug APK is written to
`android/app/build/outputs/apk/debug/app-debug.apk`. Install it with:

```sh
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

The script keeps a local debug keystore at the ignored
`android/.debug.keystore`, so later builds can update an installed debug APK.
This is a development APK, not a Play Store release signing key.

## Mobile touch performance

The Android package caps the game canvas pixel ratio at 1.25 to limit the backing
store on high-density screens. Single-finger map movement is coalesced to one
pointer update per animation frame. A second finger releases map dragging so the
existing pinch-zoom path can handle the gesture without moving the map. Browser
scrolling and overscroll are disabled on the game surface.

Other options if a device still drops frames:

- Measure frame time and WebView rendering cost on a physical low-end device.
- Reduce particle density and off-screen entity updates, then cull tiles outside
the visible camera rectangle.
- Batch tile drawing and avoid rebuilding unchanged map layers each frame.
- Test a WebGL renderer with a Canvas fallback; compare it on devices that have
  different GPU and WebView support before making it the default.

## Crash fix

The orientation chooser uses two anonymous click-listener classes. The Android
build now passes every compiled Activity class to D8 and checks that
`MainActivity$1` and `MainActivity$2` are present in the generated DEX. This
prevents the launcher from crashing when the orientation dialog is opened or
confirmed.

## Runtime diagnostics

The launcher records JavaScript console output, page resource failures, and
WebView load errors under the `YorgIo` Android log tag. Worker and transport
path failures from the official Bundle therefore include their original source
URL and line number in logcat.

The same records are appended to this file inside the app sandbox:

`/storage/emulated/0/Android/data/com.matoxsvk.yorgio/files/Documents/yorgio-runtime.log`

If the device does not expose the app-specific Documents directory, the
fallback is:

`/data/data/com.matoxsvk.yorgio/files/logs/yorgio-runtime.log`

Install the diagnostic APK, reproduce the missing resource and connection-line
problem, then export the file with:

```sh
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb logcat -c
adb shell monkey -p com.matoxsvk.yorgio 1
adb shell run-as com.matoxsvk.yorgio cat \
  /data/data/com.matoxsvk.yorgio/files/logs/yorgio-runtime.log \
  > yorgio-runtime.log
```

On devices where the external app directory is readable, this path can be
pulled directly:

```sh
adb pull \
  /sdcard/Android/data/com.matoxsvk.yorgio/files/Documents/yorgio-runtime.log \
  ./yorgio-runtime.log
```

Search the exported file for `WORKER_CREATE`, `WORKER_POST`,
`WORKER_CREATE_ERROR`, `WORKER_ERROR`, `WORKER_BLOB_URL`, `WORKER_MESSAGE`,
`computeEntity`, `onNewNodeNet`, `RESOURCE_ERROR`, `ASSET_MISSING`,
`ERROR`, and `UNHANDLED_REJECTION`.
