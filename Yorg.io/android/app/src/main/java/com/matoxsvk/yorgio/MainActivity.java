package com.matoxsvk.yorgio;

import android.app.Activity;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.webkit.WebChromeClient;
import android.webkit.ConsoleMessage;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.ValueCallback;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.TextView;

import java.io.IOException;
import java.io.InputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStreamWriter;
import java.io.BufferedWriter;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public final class MainActivity extends Activity implements View.OnClickListener {
    private static final String TAG = "YorgIo";
    private static final String ORIENTATION_PREF = "screen_orientation";
    private static final String GAME_URL =
            "https://appassets.androidplatform.net/assets/game/index.html?lang=zh-cn&androidBuild=resource-local-3";
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String ASSET_PREFIX = "/assets/";
    private WebView gameView;
    private RadioButton landscapeButton;
    private RadioButton portraitButton;
    private Button enterButton;
    private int selectedOrientation;
    private final Object runtimeLogLock = new Object();
    private File runtimeLogFile;
    private File runtimeLogFallbackFile;
    private Thread.UncaughtExceptionHandler previousExceptionHandler;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        initRuntimeLog();
        writeRuntimeLog("LIFECYCLE", "onCreate");
        selectedOrientation = getPreferences(MODE_PRIVATE).getInt(
                ORIENTATION_PREF, ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE);
        applyOrientation(selectedOrientation);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
            WebView.setWebContentsDebuggingEnabled(false);
        }

        showOrientationChooser();
    }

    private void showOrientationChooser() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setGravity(Gravity.CENTER_HORIZONTAL);
        page.setPadding(dp(28), dp(24), dp(28), dp(24));
        page.setBackgroundColor(Color.rgb(17, 21, 27));

        TextView title = new TextView(this);
        title.setText("YORG.io 生存建造");
        title.setTextColor(Color.WHITE);
        title.setTextSize(24);
        title.setGravity(Gravity.CENTER);
        page.addView(title, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        TextView subtitle = new TextView(this);
        subtitle.setText("选择游戏方向");
        subtitle.setTextColor(Color.rgb(210, 218, 230));
        subtitle.setTextSize(17);
        subtitle.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subtitleParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        subtitleParams.topMargin = dp(18);
        page.addView(subtitle, subtitleParams);

        RadioGroup orientations = new RadioGroup(this);
        orientations.setOrientation(RadioGroup.VERTICAL);
        orientations.setGravity(Gravity.CENTER_HORIZONTAL);

        landscapeButton = new RadioButton(this);
        landscapeButton.setText("横屏");
        landscapeButton.setTextColor(Color.WHITE);
        landscapeButton.setTextSize(17);
        orientations.addView(landscapeButton, new RadioGroup.LayoutParams(
                RadioGroup.LayoutParams.WRAP_CONTENT, RadioGroup.LayoutParams.WRAP_CONTENT));

        portraitButton = new RadioButton(this);
        portraitButton.setText("竖屏");
        portraitButton.setTextColor(Color.WHITE);
        portraitButton.setTextSize(17);
        orientations.addView(portraitButton, new RadioGroup.LayoutParams(
                RadioGroup.LayoutParams.WRAP_CONTENT, RadioGroup.LayoutParams.WRAP_CONTENT));

        if (selectedOrientation == ActivityInfo.SCREEN_ORIENTATION_PORTRAIT) {
            portraitButton.setChecked(true);
        } else {
            landscapeButton.setChecked(true);
        }

        LinearLayout.LayoutParams choicesParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        choicesParams.topMargin = dp(16);
        page.addView(orientations, choicesParams);

        enterButton = new Button(this);
        enterButton.setText("进入游戏");
        enterButton.setTextSize(16);
        enterButton.setOnClickListener(this);
        LinearLayout.LayoutParams buttonParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(52));
        buttonParams.topMargin = dp(22);
        page.addView(enterButton, buttonParams);

        setContentView(page);
    }

    @Override
    public void onClick(View view) {
        if (view != enterButton) {
            return;
        }
        selectedOrientation = portraitButton.isChecked()
                ? ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
                : ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE;
        getPreferences(MODE_PRIVATE).edit()
                .putInt(ORIENTATION_PREF, selectedOrientation)
                .apply();
        applyOrientation(selectedOrientation);
        loadGame();
    }

    private void applyOrientation(int orientation) {
        setRequestedOrientation(orientation);
    }

    private void loadGame() {
        enterImmersiveMode();
        writeRuntimeLog("LIFECYCLE", "loadGame orientation=" + selectedOrientation);
        try {
            gameView = new WebView(this);
            gameView.setBackgroundColor(0xff11151b);
            gameView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            gameView.setFocusable(true);
            gameView.setFocusableInTouchMode(true);

            WebSettings settings = gameView.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            // The official game creates Blob Web Workers for its transport graph.
            // Give it a secure HTTPS origin backed by APK assets instead of file://.
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(false);
            settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
            settings.setSupportZoom(false);
            settings.setBuiltInZoomControls(false);
            settings.setDisplayZoomControls(false);
            settings.setMediaPlaybackRequiresUserGesture(false);

            gameView.setWebViewClient(new GameWebViewClient());
            gameView.setWebChromeClient(new WebChromeClient() {
                @Override
                public boolean onConsoleMessage(ConsoleMessage message) {
                    String text = "JS " + message.sourceId() + ":" + message.lineNumber()
                            + " " + message.message();
                    Log.println(consolePriority(message.messageLevel()), TAG, text);
                    writeRuntimeLog("CONSOLE/" + message.messageLevel().name(), text);
                    return true;
                }
            });
            setContentView(gameView);
            Log.i(TAG, "Loading official game from secure APK asset origin: " + GAME_URL);
            writeRuntimeLog("NAVIGATION", "loadUrl " + GAME_URL);
            gameView.loadUrl(GAME_URL);
        } catch (Throwable error) {
            writeRuntimeLog("NATIVE_EXCEPTION", describeThrowable(error));
            if (gameView != null) {
                gameView.destroy();
                gameView = null;
            }
            showErrorPage(error);
        }
    }

    private static int consolePriority(ConsoleMessage.MessageLevel level) {
        if (level == ConsoleMessage.MessageLevel.ERROR) return Log.ERROR;
        if (level == ConsoleMessage.MessageLevel.WARNING) return Log.WARN;
        if (level == ConsoleMessage.MessageLevel.DEBUG) return Log.DEBUG;
        return Log.INFO;
    }

    private final class GameWebViewClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(
                WebView view, WebResourceRequest request) {
            writeRuntimeLog("RESOURCE_REQUEST", request.getMethod() + " " + request.getUrl());
            return openBundledAsset(request.getUrl().toString());
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            Log.i(TAG, "Game page finished: " + url);
            writeRuntimeLog("NAVIGATION", "pageFinished " + url);
        }

        @Override
        public void onReceivedError(
                WebView view, WebResourceRequest request, WebResourceError error) {
            super.onReceivedError(view, request, error);
            Log.e(TAG, "Web resource error " + error.getErrorCode() + " for "
                    + request.getUrl() + ": " + error.getDescription());
            writeRuntimeLog("RESOURCE_ERROR", error.getErrorCode() + " "
                    + request.getUrl() + " " + error.getDescription());
        }

        @Override
        public void onReceivedHttpError(
                WebView view, WebResourceRequest request,
                android.webkit.WebResourceResponse response) {
            super.onReceivedHttpError(view, request, response);
            Log.e(TAG, "Web resource HTTP error " + response.getStatusCode()
                    + " for " + request.getUrl());
            writeRuntimeLog("HTTP_ERROR", response.getStatusCode() + " " + request.getUrl());
        }
    }

    private WebResourceResponse openBundledAsset(String requestUrl) {
        android.net.Uri uri = android.net.Uri.parse(requestUrl);
        if (!"https".equalsIgnoreCase(uri.getScheme())
                || !ASSET_HOST.equalsIgnoreCase(uri.getHost())
                || uri.getPath() == null
                || !uri.getPath().startsWith(ASSET_PREFIX)) {
            return null;
        }

        String assetPath;
        try {
            assetPath = URLDecoder.decode(uri.getPath().substring(ASSET_PREFIX.length()),
                    StandardCharsets.UTF_8.name());
        } catch (Exception error) {
            Log.e(TAG, "Could not decode asset URL: " + requestUrl, error);
            writeRuntimeLog("ASSET_ERROR", "decode " + requestUrl + " " + describeThrowable(error));
            return null;
        }
        if (assetPath.length() == 0 || assetPath.contains("..")) {
            writeRuntimeLog("ASSET_ERROR", "rejected path " + assetPath + " from " + requestUrl);
            return null;
        }

        try {
            InputStream stream = getAssets().open(assetPath);
            writeRuntimeLog("ASSET_OPEN", assetPath);
            return new WebResourceResponse(assetMimeType(assetPath), assetEncoding(assetPath), stream);
        } catch (IOException error) {
            Log.e(TAG, "Bundled asset missing: " + assetPath + " from " + requestUrl);
            writeRuntimeLog("ASSET_MISSING", assetPath + " from " + requestUrl);
            return null;
        }
    }

    private void initRuntimeLog() {
        File internalLogDirectory = new File(getFilesDir(), "logs");
        ensureDirectory(internalLogDirectory);
        runtimeLogFallbackFile = new File(internalLogDirectory, "yorgio-runtime.log");

        File externalLogDirectory = getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS);
        if (externalLogDirectory != null && ensureDirectory(externalLogDirectory)) {
            runtimeLogFile = new File(externalLogDirectory, "yorgio-runtime.log");
        } else {
            runtimeLogFile = runtimeLogFallbackFile;
        }

        previousExceptionHandler = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() {
            @Override
            public void uncaughtException(Thread thread, Throwable error) {
                writeRuntimeLog("UNCAUGHT_EXCEPTION", thread.getName() + " " + describeThrowable(error));
                if (previousExceptionHandler != null) {
                    previousExceptionHandler.uncaughtException(thread, error);
                }
            }
        });
        writeRuntimeLog("LOG_FILE_PRIMARY", runtimeLogFile.getAbsolutePath());
        writeRuntimeLog("LOG_FILE_FALLBACK", runtimeLogFallbackFile.getAbsolutePath());
        writeRuntimeLog("SESSION", "new application process started");
    }

    private void writeRuntimeLog(String category, String message) {
        String line = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS", Locale.US).format(new Date())
                + " [" + category + "] " + message + "\n";
        synchronized (runtimeLogLock) {
            if (runtimeLogFile == null) return;
            appendRuntimeLog(runtimeLogFile, line);
            if (runtimeLogFallbackFile != null
                    && !runtimeLogFallbackFile.getAbsolutePath().equals(
                    runtimeLogFile.getAbsolutePath())) {
                appendRuntimeLog(runtimeLogFallbackFile, line);
            }
        }
    }

    private void appendRuntimeLog(File file, String line) {
        try (BufferedWriter writer = new BufferedWriter(new OutputStreamWriter(
                new FileOutputStream(file, true), StandardCharsets.UTF_8))) {
            writer.write(line);
            writer.flush();
        } catch (IOException error) {
            Log.e(TAG, "Could not write runtime log: " + file, error);
        }
    }

    private static boolean ensureDirectory(File directory) {
        return directory.exists() || directory.mkdirs() || directory.isDirectory();
    }

    private static String describeThrowable(Throwable error) {
        String message = error.getMessage();
        return error.getClass().getName() + (message == null ? "" : ": " + message);
    }

    private static String assetMimeType(String assetPath) {
        String lower = assetPath.toLowerCase(Locale.US);
        if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html";
        if (lower.endsWith(".js")) return "application/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".mp3")) return "audio/mpeg";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".woff")) return "font/woff";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".gif")) return "image/gif";
        return "application/octet-stream";
    }

    private static String assetEncoding(String assetPath) {
        String lower = assetPath.toLowerCase(Locale.US);
        if (lower.endsWith(".html") || lower.endsWith(".htm")
                || lower.endsWith(".js") || lower.endsWith(".css")
                || lower.endsWith(".json")) return "UTF-8";
        return null;
    }

    private void showErrorPage(Throwable error) {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setGravity(Gravity.CENTER);
        page.setPadding(dp(24), dp(24), dp(24), dp(24));
        page.setBackgroundColor(Color.rgb(17, 21, 27));

        TextView message = new TextView(this);
        message.setText("游戏启动失败\n请重新打开应用");
        message.setTextColor(Color.WHITE);
        message.setTextSize(18);
        message.setGravity(Gravity.CENTER);
        page.addView(message, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        TextView detail = new TextView(this);
        detail.setText(error.getClass().getSimpleName());
        detail.setTextColor(Color.rgb(180, 190, 205));
        detail.setTextSize(13);
        detail.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams detailParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        detailParams.topMargin = dp(12);
        page.addView(detail, detailParams);
        setContentView(page);
    }

    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    private void enterImmersiveMode() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    private void requestGameSave(final String reason) {
        if (gameView == null) {
            return;
        }
        writeRuntimeLog("SAVE_REQUEST", reason);
        gameView.evaluateJavascript(
                "(function(){try{return String(window.__yorgAndroidSave "
                        + "&& window.__yorgAndroidSave())}"
                        + "catch(e){return 'error:'+String(e)}})();",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        writeRuntimeLog("SAVE_RESULT", reason + " result=" + value);
                    }
                });
    }

    @Override
    protected void onPause() {
        requestGameSave("onPause");
        super.onPause();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && gameView != null) {
            enterImmersiveMode();
        }
    }

    @Override
    protected void onDestroy() {
        writeRuntimeLog("LIFECYCLE", "onDestroy");
        if (gameView != null) {
            requestGameSave("onDestroy");
            gameView.destroy();
            gameView = null;
        }
        super.onDestroy();
    }
}
