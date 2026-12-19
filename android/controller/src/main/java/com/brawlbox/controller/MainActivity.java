package com.brawlbox.controller;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import com.google.mlkit.vision.codescanner.GmsBarcodeScanning;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Brawlbox controller: opens the website's controller page full screen and adds
 * what a browser can't: a QR scanner, proper vibration, no browser bars, screen always on.
 */
public class MainActivity extends Activity {

    private static final int BG = Color.parseColor("#120f1c");
    private final Handler ui = new Handler(Looper.getMainLooper());
    private SharedPreferences prefs;
    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        prefs = getSharedPreferences("brawlbox", MODE_PRIVATE);
        showWeb(startUrl(getIntent()));
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        Uri data = intent.getData();
        if (data != null && web != null) web.loadUrl(data.toString());
    }

    /** A scanned link (camera app / deep link) opens that room; otherwise the controller home page. */
    private String startUrl(Intent i) {
        Uri data = i == null ? null : i.getData();
        if (data != null && "https".equals(data.getScheme())) return data.toString();
        String site = siteUrl();
        return site + (site.contains("?") ? "&" : "?") + "pad=1";
    }

    private String siteUrl() {
        return prefs.getString("site", getString(R.string.default_site_url));
    }

    // ---------- full screen

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
    }

    // ---------- screen to change the website address (if it can't be reached)

    private void showSetup(String error) {
        destroyWeb();
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_VERTICAL);
        box.setBackgroundColor(BG);
        int pad = dp(24);
        box.setPadding(pad, pad, pad, pad);

        TextView title = new TextView(this);
        title.setText("Brawlbox");
        title.setTextColor(Color.WHITE);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 28);
        box.addView(title);

        TextView msg = new TextView(this);
        msg.setText(error != null ? error : "Address of your Brawlbox website:");
        msg.setTextColor(error != null ? Color.parseColor("#ff8f8f") : Color.parseColor("#a59fbd"));
        msg.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        msg.setPadding(0, dp(10), 0, dp(8));
        box.addView(msg);

        final EditText input = new EditText(this);
        input.setSingleLine(true);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setImeOptions(EditorInfo.IME_ACTION_GO);
        input.setText(siteUrl());
        input.setTextColor(Color.WHITE);
        box.addView(input, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        Button go = new Button(this);
        go.setText("Save");
        go.setOnClickListener(v -> save(input.getText().toString()));
        input.setOnEditorActionListener((v, actionId, event) -> { save(input.getText().toString()); return true; });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(12);
        box.addView(go, lp);
        setContentView(box);
    }

    private void save(String raw) {
        String s = raw == null ? "" : raw.trim();
        if (s.isEmpty()) return;
        if (!s.startsWith("http://") && !s.startsWith("https://")) s = "https://" + s;
        Uri u = Uri.parse(s);
        if (u.getHost() == null || u.getHost().isEmpty()) {
            Toast.makeText(this, "That isn't a web address", Toast.LENGTH_SHORT).show();
            return;
        }
        if ((u.getPath() == null || u.getPath().isEmpty()) && u.getQuery() == null) s = s + "/";
        prefs.edit().putString("site", s).apply();
        showWeb(startUrl(null));
    }

    // ---------- the website

    private void showWeb(final String url) {
        destroyWeb();
        web = new WebView(this);
        web.setBackgroundColor(BG);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setSupportMultipleWindows(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUserAgentString(s.getUserAgentString() + " BrawlboxApp/1.0");
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setHapticFeedbackEnabled(false);

        final String host = Uri.parse(url).getHost();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri target = request.getUrl();
                String h = target.getHost();
                String path = target.getPath() == null ? "" : target.getPath();
                if (h != null && h.equalsIgnoreCase(host) && !path.endsWith("/app")) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, target)); } catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    final String why = String.valueOf(error.getDescription());
                    ui.post(() -> showSetup("Couldn't open the website (" + why + "). Check the address and your internet."));
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "BrawlApp");
        setContentView(web);
        hideSystemBars();
        web.loadUrl(url);
    }

    private void destroyWeb() {
        if (web == null) return;
        ViewGroup parent = (ViewGroup) web.getParent();
        if (parent != null) parent.removeView(web);
        web.destroy();
        web = null;
    }

    private void callJs(String fn, String arg) {
        if (web == null) return;
        web.evaluateJavascript("window." + fn + " && window." + fn + "(" + JSONObject.quote(arg == null ? "" : arg) + ")", null);
    }

    /** Called from the web page as window.BrawlApp.* */
    private class Bridge {
        @JavascriptInterface
        public void scan() {
            ui.post(() -> GmsBarcodeScanning.getClient(MainActivity.this)
                    .startScan()
                    .addOnSuccessListener(code -> callJs("__bbScanned", code.getRawValue()))
                    .addOnFailureListener(e -> Toast.makeText(MainActivity.this,
                            "Couldn't start the scanner. Type the room code instead.", Toast.LENGTH_SHORT).show()));
        }

        /** pattern: JSON array like the web Vibration API, e.g. [30] or [120, 60, 160] */
        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void vibrate(String pattern) {
            try {
                JSONArray a = new JSONArray(pattern);
                long[] p = new long[a.length() + 1];
                p[0] = 0;
                for (int i = 0; i < a.length(); i++) p[i + 1] = Math.max(0, Math.min(1000, a.getLong(i)));
                Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
                if (v == null || !v.hasVibrator()) return;
                if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(p, -1));
                else v.vibrate(p, -1);
            } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public void openSettings() { ui.post(() -> showSetup(null)); }

        @JavascriptInterface
        public String version() { return "1.0"; }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web != null && web.canGoBack()) { web.goBack(); return; }
        super.onBackPressed();
    }

    @Override
    protected void onResume() { super.onResume(); if (web != null) web.onResume(); hideSystemBars(); }

    @Override
    protected void onPause() { if (web != null) web.onPause(); super.onPause(); }

    @Override
    protected void onDestroy() { destroyWeb(); super.onDestroy(); }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}
