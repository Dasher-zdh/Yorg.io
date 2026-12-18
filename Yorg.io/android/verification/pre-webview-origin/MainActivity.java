package com.matoxsvk.yorgio;

import android.app.Activity;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.TextView;

public final class MainActivity extends Activity implements View.OnClickListener {
    private static final String ORIENTATION_PREF = "screen_orientation";
    private WebView gameView;
    private RadioButton landscapeButton;
    private RadioButton portraitButton;
    private Button enterButton;
    private int selectedOrientation;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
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
        try {
            gameView = new WebView(this);
            gameView.setBackgroundColor(0xff11151b);
            gameView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            gameView.setFocusable(true);
            gameView.setFocusableInTouchMode(true);

            WebSettings settings = gameView.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setAllowFileAccess(true);
            settings.setAllowContentAccess(false);
            settings.setCacheMode(WebSettings.LOAD_CACHE_ELSE_NETWORK);
            settings.setSupportZoom(false);
            settings.setBuiltInZoomControls(false);
            settings.setDisplayZoomControls(false);
            settings.setMediaPlaybackRequiresUserGesture(false);

            gameView.setWebChromeClient(new WebChromeClient());
            setContentView(gameView);
            gameView.loadUrl("file:///android_asset/game/index.html?lang=zh-cn");
        } catch (Throwable error) {
            if (gameView != null) {
                gameView.destroy();
                gameView = null;
            }
            showErrorPage(error);
        }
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

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && gameView != null) {
            enterImmersiveMode();
        }
    }

    @Override
    protected void onDestroy() {
        if (gameView != null) {
            gameView.loadUrl("about:blank");
            gameView.destroy();
            gameView = null;
        }
        super.onDestroy();
    }
}
