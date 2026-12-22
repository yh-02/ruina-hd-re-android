package com.ruina.hd.re;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.ActionMode;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.ValueCallback;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.List;
import java.util.Date;
import java.util.Locale;

import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Environment;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;


    /** Suppress Chromium selection handles, blue focus frame, copy and image-recognition menus. */
final class NoLongPressWebView extends WebView {
        NoLongPressWebView(android.content.Context context) { super(context); }
        @Override public boolean performLongClick() { return true; }
        @Override public ActionMode startActionMode(ActionMode.Callback callback) { return null; }
        @Override public ActionMode startActionMode(ActionMode.Callback callback, int type) { return null; }
    }


/** Virtual analog stick: base + knob, directional key presses with accelerating repeat. */
class JoystickView extends View {
    interface StickListener { void onDir(String key); }
    private StickListener listener = null;
    private boolean turnHaptic = false;
    private boolean accel = true;   // true=长按加速；false=匀速
    void setStickListener(StickListener l) { this.listener = l; }
    void setTurnHaptic(boolean on) { this.turnHaptic = on; }
    void setAccel(boolean on) { this.accel = on; }
    private final Handler handler = new Handler(Looper.getMainLooper());
    private float knobX = 0f, knobY = 0f;      // -1..1
    private boolean active = false;
    private String curDir = "";
    private long curInterval = 120;
    private static final long START_INTERVAL = 120;
    private static final long MIN_INTERVAL = 42;
    // v148：连发首格延迟对齐方向键 400ms，杜绝轻点多走一格
    private static final long FIRST_DELAY = 420;
    private static final long SWITCH_COOLDOWN = 90;
    private static final float TRIGGER_THRESH = 0.36f;
    private static final float RELEASE_THRESH = 0.22f;
    private static final float DIAG_RATIO = 1.35f;
    private long lastFireAt = 0;
    private String pendingDir = null;

    private final Runnable repeat = new Runnable() {
        @Override public void run() {
            if (!active || "".equals(curDir)) return;
            lastFireAt = android.os.SystemClock.uptimeMillis();
            if (listener != null) listener.onDir(curDir);
            // 加速模式逐次递减；匀速模式保持起始间隔，不再自带加速
            curInterval = accel ? Math.max(MIN_INTERVAL, (long) (curInterval * 0.84)) : START_INTERVAL;
            handler.postDelayed(this, curInterval);
        }
    };

    private void fireDir(String dir) {
        handler.removeCallbacks(repeat);
        curDir = dir;
        curInterval = START_INTERVAL;
        if ("".equals(dir)) return;
        lastFireAt = android.os.SystemClock.uptimeMillis();
        if (listener != null) listener.onDir(dir);   // 立即走一格
        handler.postDelayed(repeat, FIRST_DELAY);     // 420ms 后才开始连发
        if (turnHaptic) performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
    }

    private final Runnable pendingFire = new Runnable() {
        @Override public void run() {
            if (!active || pendingDir == null) return;
            String d = pendingDir; pendingDir = null;
            if (!d.equals(dirFromKnob())) {   // 手指已离开该方向，不补发
                if (active && !"".equals(curDir)) handler.postDelayed(repeat, FIRST_DELAY);
                return;
            }
            fireDir(d);
        }
    };

    private final GradientDrawable base = new GradientDrawable();
    private final GradientDrawable knob = new GradientDrawable();
    private final android.graphics.Paint ringPaint = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
    private final android.graphics.Paint tickPaint = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
    private final android.graphics.Paint knobShadowPaint = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
    private final android.graphics.Paint stickTrackPaint = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);

    JoystickView(android.content.Context c) {
        super(c);
        base.setShape(GradientDrawable.OVAL);
        base.setColors(new int[]{Color.argb(236, 50, 36, 26), Color.argb(248, 26, 18, 13)});
        base.setStroke(Math.max(1, Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, 2.5f, getResources().getDisplayMetrics()))), Color.argb(235, 216, 179, 106));
        setElevation(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, 4, getResources().getDisplayMetrics()));
        knob.setShape(GradientDrawable.OVAL);
        knob.setColors(new int[]{Color.rgb(255, 242, 206), Color.rgb(226, 183, 102), Color.rgb(140, 100, 46)});
        knob.setStroke(2, Color.argb(235, 255, 241, 193));
        ringPaint.setStyle(android.graphics.Paint.Style.STROKE);
        ringPaint.setStrokeCap(android.graphics.Paint.Cap.ROUND);
        tickPaint.setStyle(android.graphics.Paint.Style.STROKE);
        tickPaint.setStrokeCap(android.graphics.Paint.Cap.ROUND);
        knobShadowPaint.setColor(Color.argb(150, 0, 0, 0));
        knobShadowPaint.setShadowLayer(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, 3, getResources().getDisplayMetrics()), 0f, TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, 2, getResources().getDisplayMetrics()), Color.argb(180, 0, 0, 0));
        stickTrackPaint.setStyle(android.graphics.Paint.Style.STROKE);
        stickTrackPaint.setStrokeCap(android.graphics.Paint.Cap.ROUND);
        setLayerType(View.LAYER_TYPE_SOFTWARE, null);
        setBackground(base);
    }

    @Override protected void onDraw(android.graphics.Canvas canvas) {
        super.onDraw(canvas);
        int w = getWidth(), h = getHeight();
        float cx = w / 2f, cy = h / 2f;
        float half = Math.min(w, h) / 2f;
        float radius = Math.min(w, h) * 0.32f;
        // 内圈金环 + 四个方向小刻度
        ringPaint.setStrokeWidth(Math.max(1.5f, half * 0.035f));
        ringPaint.setColor(Color.argb(active ? 175 : 145, 224, 190, 112));
        canvas.drawCircle(cx, cy, half * 0.68f, ringPaint);
        ringPaint.setStrokeWidth(Math.max(1f, half * 0.012f));
        ringPaint.setColor(Color.argb(active ? 100 : 72, 255, 232, 176));
        canvas.drawCircle(cx, cy, half * 0.57f, ringPaint);
        tickPaint.setStrokeWidth(Math.max(1.7f, half * 0.055f));
        tickPaint.setColor(Color.argb(active ? 220 : 170, 237, 199, 123));
        float inner = half * 0.79f, outer = half * 0.90f;
        canvas.drawLine(cx, cy - inner, cx, cy - outer, tickPaint);
        canvas.drawLine(cx, cy + inner, cx, cy + outer, tickPaint);
        canvas.drawLine(cx - inner, cy, cx - outer, cy, tickPaint);
        canvas.drawLine(cx + inner, cy, cx + outer, cy, tickPaint);
        float kx = cx + knobX * radius;
        float ky = cy + knobY * radius;
        stickTrackPaint.setStrokeWidth(Math.max(1f, half * 0.018f));
        stickTrackPaint.setColor(Color.argb(74, 232, 190, 112));
        if (active && (Math.abs(knobX) > 0.02f || Math.abs(knobY) > 0.02f)) {
            canvas.drawLine(cx, cy, kx, ky, stickTrackPaint);
        }
        int kr = Math.round(Math.min(w, h) * 0.15f);
        knob.setAlpha(active ? 255 : 242);
        canvas.drawCircle(kx, ky + Math.max(2f, half * 0.045f), kr * 1.02f, knobShadowPaint);
        knob.setBounds(Math.round(kx - kr), Math.round(ky - kr), Math.round(kx + kr), Math.round(ky + kr));
        knob.draw(canvas);
        ringPaint.setStyle(android.graphics.Paint.Style.STROKE);
        ringPaint.setStrokeWidth(Math.max(1f, half * 0.018f));
        ringPaint.setColor(Color.argb(active ? 230 : 170, 255, 239, 194));
        canvas.drawCircle(kx, ky, kr - Math.max(1f, half * 0.025f), ringPaint);
    }

    private String dirFromKnob() {
        float ax = Math.abs(knobX), ay = Math.abs(knobY);
        float hi = Math.max(ax, ay), lo = Math.min(ax, ay);
        // 回中滞后：未触发时需推过 0.36，已触发后掉到 0.22 以下才算回中
        float thresh = "".equals(curDir) ? TRIGGER_THRESH : RELEASE_THRESH;
        if (hi < thresh) return "";
        // 斜向死区：主轴/次轴不够悬殊时保持上一方向，无上一方向则不触发
        if (lo > 0f && (hi / lo) < DIAG_RATIO) return curDir;
        if (ax >= ay) return knobX > 0 ? "ArrowRight" : "ArrowLeft";
        return knobY > 0 ? "ArrowDown" : "ArrowUp";
    }

    @Override public boolean onTouchEvent(android.view.MotionEvent e) {
        int action = e.getActionMasked();
        if (action == android.view.MotionEvent.ACTION_UP || action == android.view.MotionEvent.ACTION_CANCEL) {
            active = false;
            curDir = "";
            pendingDir = null;
            knobX = 0f; knobY = 0f;
            handler.removeCallbacks(repeat);
            handler.removeCallbacks(pendingFire);
            invalidate();
            return true;
        }
        int cx = getWidth() / 2, cy = getHeight() / 2;
        float radius = Math.min(getWidth(), getHeight()) * 0.32f;
        float dx = (e.getX() - cx) / radius;
        float dy = (e.getY() - cy) / radius;
        float len = (float) Math.sqrt(dx * dx + dy * dy);
        if (len > 1f) { dx /= len; dy /= len; }
        knobX = dx; knobY = dy;
        active = true;

        String dir = dirFromKnob();
        if (!dir.equals(curDir)) {
            boolean dirToDir = !"".equals(curDir) && !"".equals(dir);
            long since = android.os.SystemClock.uptimeMillis() - lastFireAt;
            if (dirToDir && since < SWITCH_COOLDOWN) {
                // 边界抖动：先停连发，冷却到点再切方向，避免一次滑动多走一格
                handler.removeCallbacks(repeat);
                pendingDir = dir;
                handler.removeCallbacks(pendingFire);
                handler.postDelayed(pendingFire, SWITCH_COOLDOWN - since);
            } else {
                pendingDir = null;
                handler.removeCallbacks(pendingFire);
                fireDir(dir);
            }
        }
        invalidate();
        return true;
    }
}

public class MainActivity extends Activity {
    private WebView web;
    private FrameLayout controlsLayer;
    private FrameLayout padPanel;
    private FrameLayout actionsPanel;
    private LinearLayout functionItems;
    private LinearLayout functionBar;
    private TextView hideControlsItem;
    private TextView touchItem;
    private TextView soundItem;
    private TextView displayModeItem;
    private TextView journalKey;
    private boolean titleMode = true;
    private View touchShield;
    private View zoneLeftShield;
    private View zoneRightShield;
    private View menuDismissLayer;
    private boolean touchShieldOn = false;
    private final List<Runnable> activeRepeats = new ArrayList<>();
    private boolean controlsShown = true;
    private boolean nativeModalOpen = false;
    private boolean webModalTouchOpen = false;
    private float uiScale = 1f;
    private View dpadView = null;
    private View stickView = null;
    private int padMode = 0; // 0=方向键 1=摇杆
    private final List<View> allKeyViews = new ArrayList<>();
    private float keyAlpha = 0.5f;
    private float keyScaleFactor = 1.0f;
    private boolean vibrateKeys = true;
    private int fastMode = 0;
    private boolean layoutEditMode = false;
    private String dragKey = null;
    private View dragView = null;
    private float dragStartScreenX = 0f, dragStartScreenY = 0f;
    private int webLeft = 0, webTop = 0, webWpx = 0, webHpx = 0;
    private FrameLayout webClip;
    private FrameLayout rootView;
    private int lastScreenW = 0, lastScreenH = 0;
    private float lastDensity = 0f;
    private boolean relayoutQueued = false;
    private TextView editDoneBtn = null;
    private TextView editExitBtn = null;
    private TextView editResetBtn = null;

    // 方向键滑动换向连发
    private TextView dpadUp = null, dpadLeft = null, dpadRight = null, dpadDown = null;
    private TextView activeDirBtn = null;
    private String activeDirKey = "";
    private Runnable dirRepeatRunnable = null;
    private boolean dirRepeatHeld = false;
    private long dirRepeatInterval = 120;
    private int screenWpx = 0, screenHpx = 0;
    // ===== 游戏内日志（环形缓冲 + 文件留存）=====
    private static final int LOG_CAPACITY = 500;
    private static final long LOG_FILE_MAX = 200 * 1024;
    private final java.util.ArrayDeque<String> logBuffer = new java.util.ArrayDeque<>();
    private final Object logLock = new Object();

    private void appendLog(String level, String msg) {
        if (msg == null) return;
        String line = new java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.CHINA).format(new java.util.Date())
                + " [" + level + "] " + msg;
        synchronized (logLock) {
            logBuffer.addLast(line);
            while (logBuffer.size() > LOG_CAPACITY) logBuffer.removeFirst();
        }
        appendLogFile(line);
    }

    private void appendLogFile(String line) {
        try {
            File dir = new File(getFilesDir(), "logs");
            if (!dir.isDirectory()) dir.mkdirs();
            File f = new File(dir, "ruina.log");
            if (f.length() > LOG_FILE_MAX) {
                File old = new File(dir, "ruina.old.log");
                if (old.isFile()) old.delete();
                f.renameTo(old);
            }
            try (java.io.FileWriter w = new java.io.FileWriter(f, true)) {
                w.write(line);
                w.write("\n");
            }
        } catch (Exception ignored) {}
    }

    private String dumpLogs(int limit) {
        StringBuilder sb = new StringBuilder();
        synchronized (logLock) {
            int skip = Math.max(0, logBuffer.size() - limit);
            int i = 0;
            for (String l : logBuffer) {
                if (i++ < skip) continue;
                sb.append(l).append('\n');
            }
        }
        return sb.toString();
    }

    private final java.util.HashMap<String, float[]> layoutSnapshot = new java.util.HashMap<>();
    private float[] stickSnapshot = null;

    // 默认布局（取自旧包 com.ruina.hd 的实际布局 v211 用户设定）
    private static final float DEF_CONFIRM_X = -93.950195f, DEF_CONFIRM_Y = -56.45117f;
    private static final float DEF_BACK_X = -64.134766f, DEF_BACK_Y = -61.5f;
    private static final float DEF_JOURNAL_X = -77.0f, DEF_JOURNAL_Y = -54.29785f;
    private static final float DEF_STICK_X = 6.5498047f, DEF_STICK_Y = 0.3955078f;
    private static final int DEF_TOUCH_SHIELD_OFF = 0; // 旧包 touch_shield=false
    private static final int DEF_PAD_MODE = 1;         // 旧包 pad_mode=1（摇杆）

    private static float defaultPosX(String key) {
        if ("确认".equals(key)) return DEF_CONFIRM_X;
        if ("返回".equals(key)) return DEF_BACK_X;
        if ("子菜单".equals(key)) return DEF_JOURNAL_X;
        return 0f;
    }
    private static float defaultPosY(String key) {
        if ("确认".equals(key)) return DEF_CONFIRM_Y;
        if ("返回".equals(key)) return DEF_BACK_Y;
        if ("子菜单".equals(key)) return DEF_JOURNAL_Y;
        return 0f;
    }
    private static float defaultStickX() { return DEF_STICK_X; }
    private static float defaultStickY() { return DEF_STICK_Y; }
    private float dragStartX = 0f, dragStartY = 0f, dragOrigX = 0f, dragOrigY = 0f;
    private String lastDirKey = "";
    private static final int REQ_EXPORT_SAVES = 4101;
    private static final int REQ_IMPORT_SAVES = 4102;
    private static final int REQ_EXPORT_LOG = 4103;
    private static final String UPDATE_FILE = "version.json";
    private static final String[] UPDATE_URLS = new String[] {
            "https://raw.githubusercontent.com/yh-02/ruina-hd-re-android/main/" + UPDATE_FILE,
            "https://api.github.com/repos/yh-02/ruina-hd-re-android/contents/" + UPDATE_FILE,
            "https://fastly.jsdelivr.net/gh/yh-02/ruina-hd-re-android@main/" + UPDATE_FILE
    };
    private static final String PAN_UPDATE_URL = "https://pan.quark.cn/s/6a335dd97493";
    private long lastDownloadId = -1L;
    private BroadcastReceiver updateReceiver = null;
    private String pendingExportJson = null;
    private String pendingLogText = null;
    private int assetPort = 0;
    private boolean mainPageLoaded = false;
    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private boolean activityResumed = false;
    private boolean mainPageReady = false;
    private boolean launchUpdateCheckDone = false;
    private boolean launchLatestToastShown = false;
    private boolean updateCheckInFlight = false;
    private final Runnable launchUpdateCheckRunnable = new Runnable() {
        @Override public void run() {
            if (!activityResumed || !mainPageLoaded || launchUpdateCheckDone || isFinishing() || isDestroyed()) return;
            checkForUpdateOnLaunch();
        }
    };
    // WebViewClient 回调兜底：页面若加载完成但没有回调（或 URL 形态不匹配），仍触发启动检查。
    private final Runnable launchUpdateFallback = new Runnable() {
        @Override public void run() {
            if (launchUpdateCheckDone || !mainPageLoaded || isFinishing() || isDestroyed()) return;
            if (!activityResumed) {
                uiHandler.postDelayed(this, 1000);
                return;
            }
            mainPageReady = true;
            appendLog("UPDATE", "启动检查使用页面加载兜底触发");
            checkForUpdateOnLaunch();
        }
    };
    private static final long UPDATE_CHECK_INTERVAL_MS = 60L * 60L * 1000L;
    private long sessionSnoozedUpdateCode = -1L;
    private final Runnable periodicUpdateCheck = new Runnable() {
        @Override public void run() {
            if (!activityResumed || isFinishing() || isDestroyed()) return;
            if (mainPageLoaded && !updateCheckInFlight) checkForUpdateAutomatic(false);
            if (activityResumed && !isFinishing() && !isDestroyed()) uiHandler.postDelayed(this, UPDATE_CHECK_INTERVAL_MS);
        }
    };
    private final Runnable pagePoll = new Runnable() {
        @Override public void run() {
            if (web == null) return;
            web.evaluateJavascript("(function(){try{return (window.RuinaAudio&&window.RuinaAudio.muted)?'1':'0';}catch(e){return '0';}})()",
                value -> {
                    String muted = value == null ? "0" : value.replace("\"", "");
                    if (soundItem != null) soundItem.setText("1".equals(muted) ? "静音：开" : "静音：关");
                });
            uiHandler.postDelayed(this, 500);
        }
    };

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        android.util.DisplayMetrics metrics = getResources().getDisplayMetrics();
        float heightDp = metrics.heightPixels / Math.max(1f, metrics.density);
        uiScale = Math.max(0.8f, Math.min(1f, heightDp / 400f));
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        web = new NoLongPressWebView(this);
        // 正式版默认关闭 WebView 调试；隐藏入口可手动切换
        boolean wvDebug = getSharedPreferences("ruina_settings", MODE_PRIVATE)
                .getBoolean("webview_debug", false);
        WebView.setWebContentsDebuggingEnabled(wvDebug);
        web.setBackgroundColor(Color.BLACK);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage m) {
                Log.e("RuinaHD", m.message() + " @" + m.sourceId() + ":" + m.lineNumber());
                appendLog("JS", m.message() + " @" + m.sourceId() + ":" + m.lineNumber());
                return true;
            }
        });
        web.setLongClickable(false);
        web.setHapticFeedbackEnabled(false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            web.setDefaultFocusHighlightEnabled(false);
            root.setDefaultFocusHighlightEnabled(false);
            getWindow().getDecorView().setDefaultFocusHighlightEnabled(false);
        }
        root.setFocusable(false);
        root.setFocusableInTouchMode(false);
        web.setOnLongClickListener(v -> true);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
                return !(url.startsWith("http://ruina.local") || url.startsWith("http://127.0.0.1:"));
            }
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                if (webModalTouchOpen) {
                    webModalTouchOpen = false;
                    applyNativeVisibility();
                }
            }
            @Override public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if ("http://ruina.local/index.html".equals(url)) {
                    mainPageReady = true;
                    appendLog("UPDATE", "主页面加载完成，准备执行启动检查");
                    scheduleLaunchUpdateCheck();
                }
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (!"http".equals(u.getScheme()) || !"ruina.local".equals(u.getHost())) return null;
                String path = u.getPath();
                if (path == null || path.isEmpty() || "/".equals(path)) path = "/index.html";
                path = Uri.decode(path.substring(1));
                if (path.contains("..") || path.startsWith("/")) {
                    return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
                }
                try {
                    InputStream in = getAssets().open(path);
                    String mime = AssetServer.mime(path);
                    String enc = (mime.startsWith("text/") || mime.contains("json") || mime.contains("javascript")) ? "UTF-8" : null;
                    return new WebResourceResponse(mime, enc, in);
                } catch (Exception e) {
                    return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
                }
            }
        });
        web.addJavascriptInterface(new AppBridge(), "AndroidApp");
        int screenW = metrics.widthPixels;
        int screenH = metrics.heightPixels;
        int webW = Math.min(screenW, Math.round(screenH * 16f / 9f));
        int webH = Math.round(webW * 9f / 16f);
        FrameLayout.LayoutParams webLp = new FrameLayout.LayoutParams(webW, webH);
        webLp.gravity = Gravity.CENTER;
        webClip = new FrameLayout(this);
        this.webClip = webClip;
        webClip.setBackgroundColor(Color.BLACK);
        webClip.setClipChildren(false);
        webClip.setClipToPadding(false);
        root.addView(webClip, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        webClip.addView(web, webLp);
        webWpx = webW; webHpx = webH;
        webLeft = (screenW - webW) / 2; webTop = (screenH - webH) / 2;
        screenWpx = screenW; screenHpx = screenH;
        rootView = root;
        lastScreenW = screenW; lastScreenH = screenH; lastDensity = metrics.density;
        uiScale = Math.max(0.8f, Math.min(1f, (metrics.heightPixels / Math.max(1f, metrics.density)) / 400f));
        root.setClipChildren(false); root.setClipToPadding(false);
        root.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> {
            if (r - l == or - ol && b - t == ob - ot) return;
            if (relayoutQueued) return;
            relayoutQueued = true;
            uiHandler.postDelayed(() -> { relayoutQueued = false; relayoutForScreen(); }, 120);
        });

        touchShield = new View(this);
        touchShield.setBackgroundColor(Color.TRANSPARENT);
        touchShield.setClickable(true);
        touchShield.setFocusable(false);
        touchShield.setOnTouchListener((v, e) -> true);
        touchShield.setVisibility(View.GONE);
        root.addView(touchShield, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // v176：触屏「开」+ 虚拟按键显示时，左下/右下两块区域拦截触屏（键区并集外扩 12dp）
        zoneLeftShield = new View(this);
        zoneLeftShield.setBackgroundColor(Color.TRANSPARENT);
        zoneLeftShield.setClickable(true);
        zoneLeftShield.setFocusable(false);
        zoneLeftShield.setOnTouchListener((v, e) -> true);
        zoneLeftShield.setVisibility(View.GONE);
        root.addView(zoneLeftShield, new FrameLayout.LayoutParams(0, 0));

        zoneRightShield = new View(this);
        zoneRightShield.setBackgroundColor(Color.TRANSPARENT);
        zoneRightShield.setClickable(true);
        zoneRightShield.setFocusable(false);
        zoneRightShield.setOnTouchListener((v, e) -> true);
        zoneRightShield.setVisibility(View.GONE);
        root.addView(zoneRightShield, new FrameLayout.LayoutParams(0, 0));

        buildControls(root);
        buildFunctionBar(root);
        SharedPreferences prefs = getSharedPreferences("ruina_settings", MODE_PRIVATE);
        loadSettingsFromPrefs(prefs);
        setControlsShown(!prefs.getBoolean("controls_hidden", false));
        setTouchShield(prefs.getBoolean("touch_shield", DEF_TOUCH_SHIELD_OFF == 1));
        applyKeyAppearance();
        applyPadMode();
        applyDisplayMode(prefs.getString("display_mode", "fill"));
        web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        root.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        setContentView(root);
        if (needsLegacyMigration()) startLegacyMigration();
        else loadMainPage();
        uiHandler.postDelayed(pagePoll, 900);
        immersive();
        registerUpdateReceiver();
    }

    private File migrationMarker() {
        return new File(getFilesDir(), "legacy_origin_migrated_v3");
    }

    private boolean needsLegacyMigration() {
        return !migrationMarker().isFile();
    }

    private void startLegacyMigration() {
        String html = "<!doctype html><html><head><meta charset='utf-8'></head><body>"
            + "<script>(function(){var out={};try{for(var i=1;i<=8;i++){var v=localStorage.getItem('ruina_hd_save_slot_'+i);if(v)out[String(i)]=v;}}catch(e){}"
            + "try{if(window.AndroidApp&&AndroidApp.receiveLegacySaves)AndroidApp.receiveLegacySaves(JSON.stringify(out));}catch(e){}"
            + "try{if(window.AndroidApp&&AndroidApp.legacyMigrationDone)AndroidApp.legacyMigrationDone();}catch(e){}})();<" + "/script></body></html>";
        web.loadDataWithBaseURL("http://127.0.0.1:28765/", html, "text/html", "UTF-8", null);
        uiHandler.postDelayed(() -> { if (!mainPageLoaded) finishLegacyMigration(); }, 2500);
    }

    private void finishLegacyMigration() {
        if (mainPageLoaded) return;
        try {
            FileOutputStream out = new FileOutputStream(migrationMarker());
            out.write("ok".getBytes(StandardCharsets.UTF_8));
            out.close();
        } catch (Exception e) {
            Log.w("RuinaHD", "migration marker failed", e);
        }
        loadMainPage();
    }

    private void loadMainPage() {
        if (mainPageLoaded) return;
        mainPageLoaded = true;
        web.loadUrl("http://ruina.local/index.html");
        appendLog("UPDATE", "主页面导航已提交，已安排启动更新检查");
        scheduleLaunchUpdateCheck();
        uiHandler.removeCallbacks(launchUpdateFallback);
        uiHandler.postDelayed(launchUpdateFallback, 10000);
    }

    private void buildControls(FrameLayout root) {
        controlsLayer = new FrameLayout(this);
        controlsLayer.setClipChildren(false); controlsLayer.setClipToPadding(false);
        // v150：控件层始终铺满屏幕，按键固定贴屏幕边缘，切全屏不动；跨屏由 relayoutForScreen 重算
        FrameLayout.LayoutParams stageLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        root.addView(controlsLayer, stageLp);

        buildDpad();
        buildActionCluster();
        buildEditDoneButton();

        // 容器全屏：控件被 translation 拖出原区域后仍能接收触摸（之前锁在小容器里抓不回）
        controlsLayer.addView(padPanel, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        controlsLayer.addView(actionsPanel, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private void buildDpad() {
        padPanel = new FrameLayout(this);
        padPanel.setClipChildren(false); padPanel.setClipToPadding(false);

        dpadView = new FrameLayout(this);
        ((FrameLayout) dpadView).setClipChildren(false);
        FrameLayout dpadHost = (FrameLayout) dpadView;

        int padLeft = dp(6);
        int padTop = screenHpx - dp(12) - dp(144);

        TextView up = keyButton("▲", 44, 44, 18, false);
        up.setTextColor(Color.rgb(255, 231, 177));
        up.setElevation(dp(3));
        dpadUp = up;
        bindDpadButton(up);
        FrameLayout.LayoutParams upLp = new FrameLayout.LayoutParams(dp(44), dp(44));
        upLp.gravity = Gravity.TOP | Gravity.START;
        upLp.leftMargin = padLeft + dp(50);
        upLp.topMargin = padTop;
        dpadHost.addView(up, upLp);

        TextView left = keyButton("◀", 44, 44, 18, false);
        left.setTextColor(Color.rgb(255, 231, 177));
        left.setElevation(dp(3));
        dpadLeft = left;
        bindDpadButton(left);
        FrameLayout.LayoutParams leftLp = new FrameLayout.LayoutParams(dp(44), dp(44));
        leftLp.gravity = Gravity.TOP | Gravity.START;
        leftLp.leftMargin = padLeft;
        leftLp.topMargin = padTop + dp(50);
        dpadHost.addView(left, leftLp);

        TextView right = keyButton("▶", 44, 44, 18, false);
        right.setTextColor(Color.rgb(255, 231, 177));
        right.setElevation(dp(3));
        dpadRight = right;
        bindDpadButton(right);
        FrameLayout.LayoutParams rightLp = new FrameLayout.LayoutParams(dp(44), dp(44));
        rightLp.gravity = Gravity.TOP | Gravity.START;
        rightLp.leftMargin = padLeft + dp(100);
        rightLp.topMargin = padTop + dp(50);
        dpadHost.addView(right, rightLp);

        TextView down = keyButton("▼", 44, 44, 18, false);
        down.setTextColor(Color.rgb(255, 231, 177));
        down.setElevation(dp(3));
        dpadDown = down;
        bindDpadButton(down);
        FrameLayout.LayoutParams downLp = new FrameLayout.LayoutParams(dp(44), dp(44));
        downLp.gravity = Gravity.TOP | Gravity.START;
        downLp.leftMargin = padLeft + dp(50);
        downLp.topMargin = padTop + dp(100);
        dpadHost.addView(down, downLp);

        FrameLayout.LayoutParams dpadLp = new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT);
        padPanel.addView(dpadView, dpadLp);

        stickView = new JoystickView(this);
        ((JoystickView) stickView).setStickListener(key -> dispatchStickKey(key));
        stickView.setOnTouchListener((v, e) -> handleStickDrag(v, e));
        FrameLayout.LayoutParams stickLp = new FrameLayout.LayoutParams(dp(132), dp(132));
        stickLp.gravity = Gravity.TOP | Gravity.START;
        stickLp.leftMargin = padLeft + dp(6);
        stickLp.topMargin = padTop + dp(6);
        padPanel.addView(stickView, stickLp);
    }

    private void buildEditDoneButton() {
        editDoneBtn = keyButton("完成", 70, 40, 13, false);
        editDoneBtn.setVisibility(View.GONE);
        editDoneBtn.setOnClickListener(v -> finishLayoutEdit());
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(dp(70), dp(40));
        lp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        lp.rightMargin = dp(38);
        lp.bottomMargin = dp(98);
        controlsLayer.addView(editDoneBtn, lp);

        editExitBtn = keyButton("退出", 70, 40, 13, false);
        editExitBtn.setVisibility(View.GONE);
        editExitBtn.setOnClickListener(v -> cancelLayoutEdit());
        FrameLayout.LayoutParams xlp = new FrameLayout.LayoutParams(dp(70), dp(40));
        xlp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        xlp.leftMargin = dp(38);
        xlp.bottomMargin = dp(98);
        controlsLayer.addView(editExitBtn, xlp);

        editResetBtn = keyButton("恢复默认布局", 116, 40, 12, false);
        editResetBtn.setVisibility(View.GONE);
        editResetBtn.setOnClickListener(v -> resetLayoutPositionsForEdit());
        FrameLayout.LayoutParams rlp = new FrameLayout.LayoutParams(dp(116), dp(40));
        rlp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        rlp.bottomMargin = dp(52);
        controlsLayer.addView(editResetBtn, rlp);
    }

    // 进入编辑前拍快照：记录每个按键与摇杆的当前位置（内存，不落盘）
    private void captureLayoutSnapshot() {
        layoutSnapshot.clear();
        for (View v : allKeyViews) {
            String k = String.valueOf(v.getTag());
            if (isFunctionKey(k)) continue;
            layoutSnapshot.put(k, new float[]{v.getTranslationX(), v.getTranslationY()});
        }
        if (stickView != null) stickSnapshot = new float[]{stickView.getTranslationX(), stickView.getTranslationY()};
        else stickSnapshot = null;
    }

    // 退出：用快照还原位置到内存，不写盘——下次启动仍是进入编辑前的布局
    private void restoreLayoutSnapshot() {
        for (java.util.Map.Entry<String, float[]> en : layoutSnapshot.entrySet()) {
            for (View v : allKeyViews) {
                if (en.getKey().equals(String.valueOf(v.getTag()))) {
                    v.setTranslationX(en.getValue()[0]);
                    v.setTranslationY(en.getValue()[1]);
                    break;
                }
            }
        }
        if (stickView != null && stickSnapshot != null) {
            stickView.setTranslationX(stickSnapshot[0]);
            stickView.setTranslationY(stickSnapshot[1]);
        }
    }

    private void hideEditButtons() {
        if (editDoneBtn != null) editDoneBtn.setVisibility(View.GONE);
        if (editExitBtn != null) editExitBtn.setVisibility(View.GONE);
        if (editResetBtn != null) editResetBtn.setVisibility(View.GONE);
    }

    private void finishLayoutEdit() {
        if (!layoutEditMode) return;
        layoutEditMode = false;
        hideEditButtons();
        // 完成：落盘当前所有位置
        SharedPreferences.Editor e = getSharedPreferences("ruina_settings", MODE_PRIVATE).edit();
        for (View v : allKeyViews) {
            String k = String.valueOf(v.getTag());
            if (isFunctionKey(k)) continue;
            e.putFloat("pos_" + k + "_x", v.getTranslationX());
            e.putFloat("pos_" + k + "_y", v.getTranslationY());
        }
        if (stickView != null) {
            e.putFloat("pos_stick_x", stickView.getTranslationX());
            e.putFloat("pos_stick_y", stickView.getTranslationY());
        }
        e.apply();
        js("(function(){try{if(window.Ruina&&window.Ruina._gsOnEditDone)window.Ruina._gsOnEditDone();}catch(e){}})()");
        android.widget.Toast.makeText(this, "布局已应用", android.widget.Toast.LENGTH_SHORT).show();
    }

    private void cancelLayoutEdit() {
        if (!layoutEditMode) return;
        layoutEditMode = false;
        restoreLayoutSnapshot();
        hideEditButtons();
        js("(function(){try{if(window.Ruina&&window.Ruina._gsOnEditDone)window.Ruina._gsOnEditDone();}catch(e){}})()");
        android.widget.Toast.makeText(this, "已退出，恢复原布局", android.widget.Toast.LENGTH_SHORT).show();
    }

    private void buildActionCluster() {
        actionsPanel = new FrameLayout(this);
        actionsPanel.setClipChildren(false); actionsPanel.setClipToPadding(false);

        // 返回 / 确认：右下角并排拇指区
        // v174：三个圆形按键排成等腰三角形：左下确认、右下取消（返回）、上方子菜单
        int confirmY = screenHpx - dp(16) - dp(64);
        int cancelX = screenWpx - dp(14) - dp(64);
        int confirmX = cancelX - dp(8) - dp(64);
        int journalX = (confirmX + cancelX + dp(64)) / 2 - dp(64) / 2;
        int journalY = confirmY - dp(8) - dp(64);

        journalKey = keyButton("子菜单", 64, 64, 11, true);
        journalKey.setText(iconLabelStacked("✦", "子菜单"));
        journalKey.setBackground(buildAccentControlBackground(true, false));
        journalKey.setElevation(dp(4));
        journalKey.setOnClickListener(v -> keyPress("Shift"));
        FrameLayout.LayoutParams jLp = new FrameLayout.LayoutParams(dp(64), dp(64));
        jLp.gravity = Gravity.TOP | Gravity.START;
        jLp.leftMargin = journalX;
        jLp.topMargin = journalY;
        actionsPanel.addView(journalKey, jLp);

        TextView back = keyButton("返回", 64, 64, 11, true);
        back.setText(iconLabel("↶", "取消"));
        back.setSingleLine(true);
        back.setBackground(buildAccentControlBackground(true, false));
        back.setElevation(dp(5));
        back.setOnClickListener(v -> triggerAndroidBack());
        FrameLayout.LayoutParams bLp = new FrameLayout.LayoutParams(dp(64), dp(64));
        bLp.gravity = Gravity.TOP | Gravity.START;
        bLp.leftMargin = cancelX;
        bLp.topMargin = confirmY;
        actionsPanel.addView(back, bLp);

        TextView confirm = keyButton("确认", 64, 64, 12, true);
        confirm.setText(iconLabel("✓", "确认"));
        confirm.setSingleLine(true);
        confirm.setBackground(buildAccentControlBackground(true, true));
        confirm.setTextColor(Color.rgb(255, 239, 194));
        confirm.setElevation(dp(6));
        confirm.setOnClickListener(v -> keyPress("Enter"));
        FrameLayout.LayoutParams cLp = new FrameLayout.LayoutParams(dp(64), dp(64));
        cLp.gravity = Gravity.TOP | Gravity.START;
        cLp.leftMargin = confirmX;
        cLp.topMargin = confirmY;
        actionsPanel.addView(confirm, cLp);
    }

    private void buildFunctionBar(FrameLayout root) {
        menuDismissLayer = new View(this);
        menuDismissLayer.setBackgroundColor(Color.TRANSPARENT);
        // 不启用全屏遮罩：它会盖住虚拟按键导致弹窗/菜单展开时按键失灵。
        // 菜单只由「功能」键切换，展开时点外部不会关闭，也不拦截任何触摸。
        menuDismissLayer.setVisibility(View.GONE);
        root.addView(menuDismissLayer, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        functionBar = new LinearLayout(this);
        functionBar.setOrientation(LinearLayout.HORIZONTAL);
        functionBar.setGravity(Gravity.CENTER_VERTICAL);

        TextView function = keyButton("菜单", 76, 38, 13, false);
        function.setOnClickListener(v -> {
            boolean open = functionItems.getVisibility() == View.VISIBLE;
            setFunctionMenuOpen(!open);
        });
        functionBar.addView(function, new LinearLayout.LayoutParams(dp(76), dp(38)));

        functionItems = new LinearLayout(this);
        functionItems.setOrientation(LinearLayout.HORIZONTAL);
        functionItems.setGravity(Gravity.CENTER_VERTICAL);
        functionItems.setVisibility(View.GONE);

        TextView returnTitle = keyButton("返回标题", 76, 38, 11, false);
        returnTitle.setOnClickListener(v -> {
            js("(function(){try{var b=document.getElementById('btn-return-title');if(b)b.click();}catch(e){} })()");
        });
        functionItems.addView(returnTitle, rowLp(76, 38));

        TextView settingsItem = keyButton("游戏设置", 76, 38, 11, false);
        settingsItem.setOnClickListener(v -> {
            js("(function(){try{if(window.Ruina&&window.Ruina.openGameSettings)window.Ruina.openGameSettings();}catch(e){}})()");
        });
        functionItems.addView(settingsItem, rowLp(76, 38));

        TextView save = keyButton("存档", 64, 38, 12, false);
        save.setOnClickListener(v -> {
            if (touchShieldOn) setTouchShield(false);
            js("(function(){try{if(window.Ruina&&window.Ruina.openSaveScreen)window.Ruina.openSaveScreen();}catch(e){}})()");
        });
        functionItems.addView(save, rowLp(64, 38));

        TextView load = keyButton("读档", 64, 38, 12, false);
        load.setOnClickListener(v -> {
            if (touchShieldOn) setTouchShield(false);
            js("(function(){try{if(window.Ruina&&window.Ruina.openLoadScreen)window.Ruina.openLoadScreen();}catch(e){}})()");
        });
        functionItems.addView(load, rowLp(64, 38));

        TextView backup = keyButton("备份", 64, 38, 12, false);
        backup.setOnClickListener(v -> {
            if (touchShieldOn) setTouchShield(false);
            js("(function(){try{if(window.Ruina&&window.Ruina.openBackupHub)window.Ruina.openBackupHub();}catch(e){}})()");
        });
        functionItems.addView(backup, rowLp(64, 38));

        displayModeItem = keyButton("全屏", 76, 38, 11, false);
        displayModeItem.setText("全屏：关");
        displayModeItem.setOnClickListener(v -> {
            SharedPreferences p = getSharedPreferences("ruina_settings", MODE_PRIVATE);
            String cur = p.getString("display_mode", "fill");
            String next = "fill".equals(cur) ? "fit" : "fill";
            p.edit().putString("display_mode", next).apply();
            applyDisplayMode(next);
            js("(function(){try{if(window.Ruina&&window.Ruina.scheduleGameShellWidth)window.Ruina.scheduleGameShellWidth(2);}catch(e){}})()");
        });
        functionItems.addView(displayModeItem, rowLp(76, 38));

        hideControlsItem = keyButton("按键隐藏：关", 76, 38, 10, false);
        hideControlsItem.setOnClickListener(v -> {
            setControlsShown(!controlsShown);
        });
        functionItems.addView(hideControlsItem, rowLp(76, 38));

        touchItem = keyButton("触屏：关", 76, 38, 11, false);
        touchItem.setOnClickListener(v -> {
            setTouchShield(!touchShieldOn);
        });
        functionItems.addView(touchItem, rowLp(76, 38));

        soundItem = keyButton("静音：关", 76, 38, 11, false);
        soundItem.setOnClickListener(v -> {
            toggleSound();
        });
        functionItems.addView(soundItem, rowLp(76, 38));

        functionBar.addView(functionItems, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        FrameLayout.LayoutParams barLp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        barLp.gravity = Gravity.TOP | Gravity.START;
        barLp.topMargin = dp(10);
        barLp.leftMargin = dp(2);
        root.addView(functionBar, barLp);
    }

    private LinearLayout.LayoutParams rowLp(int widthDp, int heightDp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(widthDp), dp(heightDp));
        lp.setMargins(dp(5), 0, 0, 0);
        return lp;
    }

    private android.graphics.drawable.Drawable buildKeyBackground(boolean circle, boolean pressed) {
        int r = dp(8);
        // 外圈：香槟金金属边
        GradientDrawable rim = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                pressed ? new int[]{Color.rgb(255, 232, 168), Color.rgb(192, 145, 74)}
                        : new int[]{Color.rgb(198, 160, 94), Color.rgb(104, 76, 38)});
        rim.setShape(circle ? GradientDrawable.OVAL : GradientDrawable.RECTANGLE);
        rim.setCornerRadius(circle ? 0 : r);
        // 内层：胡桃木深棕皮面
        GradientDrawable fill = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                pressed ? new int[]{Color.rgb(92, 64, 38), Color.rgb(46, 31, 19)}
                        : new int[]{Color.rgb(50, 36, 26), Color.rgb(26, 18, 13)});
        fill.setShape(circle ? GradientDrawable.OVAL : GradientDrawable.RECTANGLE);
        fill.setCornerRadius(circle ? 0 : Math.max(0, r - dp(1)));
        // 顶部柔和高光
        GradientDrawable gloss = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{Color.argb(pressed ? 72 : 34, 255, 240, 206), Color.argb(0, 255, 240, 206)});
        gloss.setShape(circle ? GradientDrawable.OVAL : GradientDrawable.RECTANGLE);
        gloss.setCornerRadius(circle ? 0 : Math.max(0, r - dp(2)));
        android.graphics.drawable.LayerDrawable ld = new android.graphics.drawable.LayerDrawable(
                new android.graphics.drawable.Drawable[]{rim, fill, gloss});
        ld.setLayerInset(0, 0, 0, 0, 0);
        ld.setLayerInset(1, dp(1), dp(1), dp(1), dp(1));
        ld.setLayerInset(2, dp(2), dp(2), dp(2), dp(2));
        return ld;
    }

    private android.graphics.drawable.Drawable buildAccentControlBackground(boolean circle, boolean primary) {
        android.graphics.drawable.StateListDrawable states = new android.graphics.drawable.StateListDrawable();
        states.addState(new int[]{android.R.attr.state_pressed}, buildAccentControlLayer(circle, primary, true));
        states.addState(new int[]{}, buildAccentControlLayer(circle, primary, false));
        return states;
    }

    private android.graphics.drawable.Drawable buildAccentControlLayer(boolean circle, boolean primary, boolean pressed) {
        int radius = dp(10);
        int[] rimColors = pressed
                ? new int[]{Color.rgb(255, 238, 184), Color.rgb(196, 143, 61)}
                : new int[]{Color.rgb(226, 190, 119), Color.rgb(113, 78, 37)};
        int[] faceColors = primary
                ? (pressed ? new int[]{Color.rgb(189, 143, 61), Color.rgb(105, 69, 30)}
                           : new int[]{Color.rgb(116, 80, 35), Color.rgb(55, 37, 23)})
                : (pressed ? new int[]{Color.rgb(105, 76, 49), Color.rgb(47, 32, 22)}
                           : new int[]{Color.rgb(57, 41, 29), Color.rgb(29, 21, 16)});
        GradientDrawable rim = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, rimColors);
        rim.setShape(circle ? GradientDrawable.OVAL : GradientDrawable.RECTANGLE);
        rim.setCornerRadius(circle ? 0 : radius);
        rim.setStroke(Math.max(1, dp(1)), Color.argb(235, 238, 207, 143));
        GradientDrawable face = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, faceColors);
        face.setShape(circle ? GradientDrawable.OVAL : GradientDrawable.RECTANGLE);
        face.setCornerRadius(circle ? 0 : Math.max(0, radius - dp(2)));
        GradientDrawable gloss = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{Color.argb(pressed ? 82 : 46, 255, 245, 215), Color.argb(0, 255, 245, 215)});
        gloss.setShape(circle ? GradientDrawable.OVAL : GradientDrawable.RECTANGLE);
        gloss.setCornerRadius(circle ? 0 : Math.max(0, radius - dp(3)));
        android.graphics.drawable.LayerDrawable layer = new android.graphics.drawable.LayerDrawable(
                new android.graphics.drawable.Drawable[]{rim, face, gloss});
        layer.setLayerInset(1, dp(2), dp(2), dp(2), dp(2));
        layer.setLayerInset(2, dp(3), dp(3), dp(3), dp(3));
        return layer;
    }

    private CharSequence iconLabel(String icon, String label) {
        android.text.SpannableStringBuilder sb = new android.text.SpannableStringBuilder();
        sb.append(icon);
        int end = sb.length();
        sb.setSpan(new android.text.style.RelativeSizeSpan(1.25f), 0, end, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        sb.setSpan(new android.text.style.ForegroundColorSpan(Color.rgb(255, 230, 172)), 0, end, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        sb.append(" ");
        sb.append(label);
        return sb;
    }

    private CharSequence iconLabelStacked(String icon, String label) {
        android.text.SpannableStringBuilder sb = new android.text.SpannableStringBuilder();
        sb.append(icon);
        int end = sb.length();
        sb.setSpan(new android.text.style.RelativeSizeSpan(1.25f), 0, end, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        sb.setSpan(new android.text.style.ForegroundColorSpan(Color.rgb(255, 230, 172)), 0, end, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        sb.append("\n");
        sb.append(label);
        return sb;
    }

    private TextView keyButton(String text, int widthDp, int heightDp, int textSp, boolean circle) {        TextView b = new TextView(this);
        b.setText(text);
        b.setTextColor(Color.rgb(250, 241, 222));
        b.setTextSize(textSp);
        b.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        b.setGravity(Gravity.CENTER);
        b.setLetterSpacing(0.04f);
        b.setShadowLayer(2f, 0f, 1f, Color.argb(150, 0, 0, 0));
        android.graphics.drawable.StateListDrawable sld = new android.graphics.drawable.StateListDrawable();
        sld.addState(new int[]{android.R.attr.state_pressed}, buildKeyBackground(circle, true));
        sld.addState(new int[]{}, buildKeyBackground(circle, false));
        b.setBackground(sld);
        b.setTag(text);
        boolean fnKey = isFunctionKey(text);
        b.setAlpha(isAlphaControlledKey(text) ? keyAlpha : 1f);
        b.setClickable(true);
        b.setFocusable(false);
        allKeyViews.add(b);
        b.setOnTouchListener((v, e) -> {
            if (handleLayoutDrag(v, e, String.valueOf(v.getTag()))) return true;
            float baseAlpha = isAlphaControlledKey(String.valueOf(v.getTag())) ? keyAlpha : 1f;
            if (e.getAction() == android.view.MotionEvent.ACTION_DOWN) {
                v.setAlpha(baseAlpha * 0.74f);
                if (vibrateKeys) v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
            } else if (e.getAction() == android.view.MotionEvent.ACTION_UP
                    || e.getAction() == android.view.MotionEvent.ACTION_CANCEL) {
                v.setAlpha(baseAlpha);
            }
            return false;
        });
        return b;
    }

    private void setFunctionMenuOpen(boolean open) {
        if (functionItems == null) return;
        functionItems.setVisibility(open ? View.VISIBLE : View.GONE);
        syncMenuDismissLayer();
    }

    // 遮罩只在菜单展开且无 WebView modal 时拦截触摸；modal 打开时让位给网页，但不改变菜单展开状态
    private void syncMenuDismissLayer() {
        if (menuDismissLayer == null) return;
        menuDismissLayer.setVisibility(View.GONE);
    }

    private void setControlsShown(boolean shown) {
        controlsShown = shown;
        hideControlsItem.setText(shown ? "按键隐藏：关" : "按键隐藏：开");
        getSharedPreferences("ruina_settings", MODE_PRIVATE).edit().putBoolean("controls_hidden", !shown).apply();
        applyNativeVisibility();
    }

    private void applyNativeVisibility() {
        boolean showControls = !nativeModalOpen && controlsShown;
        if (padPanel != null) padPanel.setVisibility(showControls ? View.VISIBLE : View.GONE);
        if (actionsPanel != null) actionsPanel.setVisibility(showControls ? View.VISIBLE : View.GONE);
        if (journalKey != null) journalKey.setVisibility(titleMode ? View.GONE : View.VISIBLE);
        if (functionBar != null) functionBar.setVisibility(nativeModalOpen ? View.GONE : View.VISIBLE);
        syncMenuDismissLayer();
        if (touchShield != null) touchShield.setVisibility(!nativeModalOpen && touchShieldOn && !webModalTouchOpen ? View.VISIBLE : View.GONE);
        updateZoneShields();
    }

    private void updateZoneShields() {
        if (zoneLeftShield == null || zoneRightShield == null) return;
        boolean show = !nativeModalOpen && controlsShown && !touchShieldOn && !webModalTouchOpen;
        if (!show || screenWpx <= 0 || screenHpx <= 0) {
            zoneLeftShield.setVisibility(View.GONE);
            zoneRightShield.setVisibility(View.GONE);
            return;
        }
        SharedPreferences p = getSharedPreferences("ruina_settings", MODE_PRIVATE);
        int pad = dp(12);

        // 左下：摇杆或方向键四键的并集
        float l = Float.MAX_VALUE, t = Float.MAX_VALUE, r = -1f, b = -1f;
        if (padMode == 1) {
            float x = dp(12) + p.getFloat("pos_stick_x", defaultStickX());
            float y = screenHpx - dp(150) + p.getFloat("pos_stick_y", defaultStickY());
            l = Math.min(l, x); t = Math.min(t, y);
            r = Math.max(r, x + dp(132)); b = Math.max(b, y + dp(132));
        } else {
            int padLeft = dp(6), padTop = screenHpx - dp(12) - dp(144);
            int[][] boxes = {
                    {padLeft + dp(50), padTop},
                    {padLeft, padTop + dp(50)},
                    {padLeft + dp(100), padTop + dp(50)},
                    {padLeft + dp(50), padTop + dp(100)}
            };
            String[] tags = {"▲", "◀", "▶", "▼"};
            for (int i = 0; i < 4; i++) {
                float x = boxes[i][0] + p.getFloat("pos_" + tags[i] + "_x", defaultPosX(tags[i]));
                float y = boxes[i][1] + p.getFloat("pos_" + tags[i] + "_y", defaultPosY(tags[i]));
                l = Math.min(l, x); t = Math.min(t, y);
                r = Math.max(r, x + dp(44)); b = Math.max(b, y + dp(44));
            }
        }
        if (r > l && b > t) setZoneBounds(zoneLeftShield, l, t, r, b, pad);
        else zoneLeftShield.setVisibility(View.GONE);

        // 右下：取消/确认/子菜单三键并集
        int cancelX = screenWpx - dp(14) - dp(64);
        int confirmX = cancelX - dp(8) - dp(64);
        int bottomY = screenHpx - dp(16) - dp(64);
        int journalY = bottomY - dp(8) - dp(64);
        int journalX = (confirmX + cancelX + dp(64)) / 2 - dp(64) / 2;
        float rl = Float.MAX_VALUE, rt = Float.MAX_VALUE, rr = -1f, rb = -1f;
        String[] rtags = {"返回", "确认"};
        int[][] rboxes = {{cancelX, bottomY}, {confirmX, bottomY}};
        for (int i = 0; i < 2; i++) {
            float x = rboxes[i][0] + p.getFloat("pos_" + rtags[i] + "_x", defaultPosX(rtags[i]));
            float y = rboxes[i][1] + p.getFloat("pos_" + rtags[i] + "_y", defaultPosY(rtags[i]));
            rl = Math.min(rl, x); rt = Math.min(rt, y);
            rr = Math.max(rr, x + dp(64)); rb = Math.max(rb, y + dp(64));
        }
        if (!titleMode) {
            float x = journalX + p.getFloat("pos_子菜单_x", defaultPosX("子菜单"));
            float y = journalY + p.getFloat("pos_子菜单_y", defaultPosY("子菜单"));
            rl = Math.min(rl, x); rt = Math.min(rt, y);
            rr = Math.max(rr, x + dp(64)); rb = Math.max(rb, y + dp(64));
        }
        if (rr > rl && rb > rt) setZoneBounds(zoneRightShield, rl, rt, rr, rb, pad);
        else zoneRightShield.setVisibility(View.GONE);
    }

    private void setZoneBounds(View zone, float l, float t, float r, float b, int pad) {
        int x1 = Math.max(0, Math.round(l) - pad);
        int y1 = Math.max(0, Math.round(t) - pad);
        int x2 = Math.min(screenWpx, Math.round(r) + pad);
        int y2 = Math.min(screenHpx, Math.round(b) + pad);
        int w = Math.max(0, x2 - x1), h = Math.max(0, y2 - y1);
        if (w <= 0 || h <= 0) { zone.setVisibility(View.GONE); return; }
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(w, h);
        lp.gravity = Gravity.TOP | Gravity.START;
        lp.leftMargin = x1;
        lp.topMargin = y1;
        zone.setLayoutParams(lp);
        zone.setVisibility(View.VISIBLE);
    }

    private void setTouchShield(boolean enabled) {
        touchShieldOn = enabled;
        if (touchItem != null) touchItem.setText(enabled ? "触屏：关" : "触屏：开");
        getSharedPreferences("ruina_settings", MODE_PRIVATE).edit().putBoolean("touch_shield", enabled).apply();
        applyNativeVisibility();
    }

    private void toggleSound() {
        js("(function(){try{var b=document.getElementById('btn-mute');if(b){b.click();}else if(window.RuinaAudio){window.RuinaAudio.toggleMute();}return (window.RuinaAudio&&window.RuinaAudio.muted)?'1':'0';}catch(e){return '0';}})()",
            value -> {
                boolean muted = value != null && "1".equals(value.replace("\"", ""));
                if (soundItem != null) soundItem.setText(muted ? "静音：开" : "静音：关");
            });
    }

    private void triggerAndroidBack() {
        js("(function(){try{if(window.Ruina&&window.Ruina.androidBack)return window.Ruina.androidBack();}catch(e){}})()");
    }

    /* 关于弹窗安全区：把原生虚拟控件（功能栏、摇杆/方向键、确认/取消/子菜单）的实际屏幕矩形映射给网页 */
    private void addVisibleControlRect(org.json.JSONArray arr, View v) {
        if (v == null || !v.isShown() || v.getWidth() <= 0 || v.getHeight() <= 0) return;
        try {
            int[] loc = new int[2];
            v.getLocationOnScreen(loc);
            double w = Math.abs(v.getWidth() * v.getScaleX());
            double h = Math.abs(v.getHeight() * v.getScaleY());
            JSONObject r = new JSONObject();
            r.put("x", (double) loc[0]);
            r.put("y", (double) loc[1]);
            r.put("w", w);
            r.put("h", h);
            arr.put(r);
        } catch (Exception ignored) {}
    }

    private String buildModalSafeAreaJson() {
        JSONObject o = new JSONObject();
        try {
            o.put("webLeft", webLeft);
            o.put("webTop", webTop);
            o.put("webW", webWpx);
            o.put("webH", webHpx);
            o.put("screenW", screenWpx);
            o.put("screenH", screenHpx);
            org.json.JSONArray rects = new org.json.JSONArray();
            if (functionBar != null && functionBar.isShown()) addVisibleControlRect(rects, functionBar);
            if (padPanel != null && padPanel.isShown()) {
                if (stickView != null && stickView.isShown()) addVisibleControlRect(rects, stickView);
                if (dpadView != null && dpadView.isShown() && dpadView instanceof ViewGroup) {
                    ViewGroup vg = (ViewGroup) dpadView;
                    for (int i = 0; i < vg.getChildCount(); i++) addVisibleControlRect(rects, vg.getChildAt(i));
                }
            }
            if (actionsPanel != null && actionsPanel.isShown()) {
                for (int i = 0; i < actionsPanel.getChildCount(); i++) addVisibleControlRect(rects, actionsPanel.getChildAt(i));
            }
            o.put("rects", rects);
        } catch (Exception e) {
            Log.w("RuinaHD", "build modal safe area failed", e);
        }
        return o.toString();
    }

    // 关于弹窗安全区（供网页布局避让原生控件；在主线程实时读取控件坐标）
    private volatile String modalSafeAreaJson = "{}";

    private final class AppBridge {
        @JavascriptInterface public void setModalOpen(final boolean open) {
            runOnUiThread(() -> {
                nativeModalOpen = open;
                applyNativeVisibility();
            });
        }
        @JavascriptInterface public void setWebModalTouch(final boolean open) {
            runOnUiThread(() -> {
                if (webModalTouchOpen == open) return;
                webModalTouchOpen = open;
                applyNativeVisibility();
            });
        }
        @JavascriptInterface public void setTitleMode(final boolean isTitle) {
            runOnUiThread(() -> {
                titleMode = isTitle;
                applyNativeVisibility();
            });
        }
        @JavascriptInterface public void exitGame() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) finishAndRemoveTask();
                else finish();
            });
        }
        @JavascriptInterface public String readSave(int slot) {
            if (slot < 1 || slot > 8) return null;
            File f = new File(saveDir(), "slot_" + slot + ".json");
            if (!f.isFile()) return null;
            try (InputStream in = new FileInputStream(f)) {
                return new String(readLimited(in, 20 * 1024 * 1024), StandardCharsets.UTF_8);
            } catch (Exception e) {
                Log.w("RuinaHD", "readSave failed", e);
                return null;
            }
        }
        @JavascriptInterface public boolean writeSave(int slot, String json) {
            if (slot < 1 || slot > 8 || json == null) return false;
            return writeAtomic(new File(saveDir(), "slot_" + slot + ".json"), json);
        }
        @JavascriptInterface public boolean deleteSave(int slot) {
            if (slot < 1 || slot > 8) return false;
            File f = new File(saveDir(), "slot_" + slot + ".json");
            if (!f.exists()) return true;
            return f.delete();
        }
        @JavascriptInterface public boolean writeBackup(String json) {
            if (json == null) return false;
            return writeAtomic(new File(saveDir(), "backup_before_import.json"), json);
        }
        @JavascriptInterface public void exportSaves(final String json) {
            pendingExportJson = json;
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("application/json");
                    String stamp = new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.CHINA).format(new Date());
                    i.putExtra(Intent.EXTRA_TITLE, "废都物语存档-" + stamp + ".json");
                    startActivityForResult(i, REQ_EXPORT_SAVES);
                } catch (Exception e) {
                    pendingExportJson = null;
                    jsCall("window.Ruina&&window.Ruina.onSaveExportResult&&window.Ruina.onSaveExportResult(false,'无法打开文件选择器')");
                }
            });
        }
        @JavascriptInterface public void importSaves() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("application/json");
                    startActivityForResult(i, REQ_IMPORT_SAVES);
                } catch (Exception e) {
                    jsCall("window.Ruina&&window.Ruina.onSaveImportResult&&window.Ruina.onSaveImportResult(false,'无法打开文件选择器')");
                }
            });
        }
        @JavascriptInterface public void receiveLegacySaves(String json) {
            try {
                org.json.JSONObject root = new org.json.JSONObject(json);
                for (int i = 1; i <= 8; i++) {
                    String raw = root.optString(String.valueOf(i), "");
                    if (raw.isEmpty()) continue;
                    File target = new File(saveDir(), "slot_" + i + ".json");
                    if (!target.isFile()) writeAtomic(target, raw);
                }
            } catch (Exception e) {
                Log.w("RuinaHD", "legacy save migration failed", e);
            }
        }
        @JavascriptInterface public void legacyMigrationDone() {
            runOnUiThread(() -> finishLegacyMigration());
        }
        @JavascriptInterface public void applySetting(final String key, final String value) {
            runOnUiThread(() -> saveAndApplySetting(key, value));
        }
        @JavascriptInterface public void resetLayout() {
            runOnUiThread(() -> resetLayoutInternal());
        }
        @JavascriptInterface public void resetAllSettings() {
            runOnUiThread(() -> resetAllSettingsInternal());
        }
        @JavascriptInterface public void syncSoundVibrateState(final boolean unused) {
            // 兼容旧接口：当前声音按钮只控制静音，不再与震动联动
        }
        @JavascriptInterface public String getSettings() {
            SharedPreferences p = getSharedPreferences("ruina_settings", MODE_PRIVATE);
            org.json.JSONObject o = new org.json.JSONObject();
            try {
                o.put("showControls", !p.getBoolean("controls_hidden", false));
                o.put("keyOpacity", p.getInt("key_opacity", 50));
                o.put("keyScale", p.getInt("key_scale", 100));
                o.put("fastMode", p.getInt("fast_mode", 0) == 1);
                o.put("vibrateKeys", p.getBoolean("vibrate_keys", true));
                o.put("layoutEditMode", layoutEditMode);
                o.put("padMode", p.getInt("pad_mode", DEF_PAD_MODE));
                o.put("displayMode", "fill".equals(p.getString("display_mode", "fill")) ? "fill" : "fit");
            } catch (Exception e) {}
            return o.toString();
        }
        @JavascriptInterface public String getVersionInfo() {
            try {
                PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
                long code = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? pi.getLongVersionCode() : pi.versionCode;
                JSONObject o = new JSONObject();
                o.put("versionName", pi.versionName);
                o.put("versionCode", code);
                return o.toString();
            } catch (Exception e) {
                return "{}";
            }
        }
        @JavascriptInterface public String getModalSafeArea() {
            if (Looper.myLooper() == Looper.getMainLooper()) {
                modalSafeAreaJson = buildModalSafeAreaJson();
                return modalSafeAreaJson;
            }
            final java.util.concurrent.CountDownLatch latch = new java.util.concurrent.CountDownLatch(1);
            runOnUiThread(() -> {
                try {
                    modalSafeAreaJson = buildModalSafeAreaJson();
                } catch (Exception e) {
                    Log.w("RuinaHD", "read modal safe area failed", e);
                } finally {
                    latch.countDown();
                }
            });
            try {
                latch.await(120, java.util.concurrent.TimeUnit.MILLISECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            return modalSafeAreaJson;
        }
        @JavascriptInterface public void checkUpdate() {
            checkForUpdate();
        }
        @JavascriptInterface public void openUpdateLog() {
            showUpdateLogFromRemote();
        }
        @JavascriptInterface public void logJs(String level, String msg) {
            appendLog(level == null ? "JS" : level, msg);
        }
        @JavascriptInterface public String getLogs(int limit) {
            return dumpLogs(limit <= 0 ? 200 : limit);
        }
        @JavascriptInterface public void clearLogs() {
            synchronized (logLock) { logBuffer.clear(); }
            try {
                File dir = new File(getFilesDir(), "logs");
                File f = new File(dir, "ruina.log");
                if (f.isFile()) f.delete();
                File old = new File(dir, "ruina.old.log");
                if (old.isFile()) old.delete();
            } catch (Exception ignored) {}
        }
        @JavascriptInterface public void exportLogs() {
            pendingLogText = dumpLogs(LOG_CAPACITY);
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("text/plain");
                    String stamp = new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.CHINA).format(new Date());
                    i.putExtra(Intent.EXTRA_TITLE, "ruina-log-" + stamp + ".txt");
                    startActivityForResult(i, REQ_EXPORT_LOG);
                } catch (Exception e) {
                    pendingLogText = null;
                    jsCall("window.Ruina&&window.Ruina.onLogExportResult&&window.Ruina.onLogExportResult(false,'无法打开文件选择器')");
                }
            });
        }
        @JavascriptInterface public boolean isWebViewDebug() {
            return getSharedPreferences("ruina_settings", MODE_PRIVATE).getBoolean("webview_debug", false);
        }
        @JavascriptInterface public void setWebViewDebug(final boolean on) {
            getSharedPreferences("ruina_settings", MODE_PRIVATE).edit().putBoolean("webview_debug", on).apply();
            runOnUiThread(() -> {
                WebView.setWebContentsDebuggingEnabled(on);
                android.widget.Toast.makeText(MainActivity.this, on ? "WebView 调试已开启（重启后仍生效）" : "WebView 调试已关闭", android.widget.Toast.LENGTH_SHORT).show();
            });
        }
        @JavascriptInterface public void openUrl(final String url) {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                } catch (Exception e) {
                    Log.w("RuinaHD", "open url failed", e);
                }
            });
        }
    }

    // ===== 游戏内更新：检查 / 下载 / 安装 =====
    private void scheduleLaunchUpdateCheck() {
        if (launchUpdateCheckDone || !mainPageReady || !activityResumed) return;
        uiHandler.removeCallbacks(launchUpdateCheckRunnable);
        uiHandler.postDelayed(launchUpdateCheckRunnable, 1200);
    }

    private void checkForUpdateOnLaunch() {
        if (launchUpdateCheckDone || !mainPageLoaded || !activityResumed) return;
        launchUpdateCheckDone = true;
        appendLog("UPDATE", "执行应用启动自动检查");
        checkForUpdateAutomatic(true);
        uiHandler.removeCallbacks(periodicUpdateCheck);
        uiHandler.postDelayed(periodicUpdateCheck, UPDATE_CHECK_INTERVAL_MS);
    }

    private void checkForUpdateAutomatic(boolean isLaunchCheck) {
        if (updateCheckInFlight || isFinishing() || isDestroyed()) return;
        updateCheckInFlight = true;
        new Thread(() -> {
            final String json = fetchUpdateJson();
            runOnUiThread(() -> {
                updateCheckInFlight = false;
                showAutomaticUpdateResult(json, isLaunchCheck);
            });
        }).start();
    }

    private void showAutomaticUpdateResult(String json, boolean isLaunchCheck) {
        if (json == null || json.isEmpty()) {
            appendLog("UPDATE", isLaunchCheck ? "启动时自动检查更新失败" : "前台定时检查更新失败");
            return;
        }
        try {
            JSONObject o = new JSONObject(json);
            long code = o.optLong("versionCode", 0);
            if (code <= 0 || o.optString("apkUrl", "").isEmpty()) return;
            long installedCode = currentVersionCode();
            if (code <= installedCode) {
                sessionSnoozedUpdateCode = -1L;
                if (isLaunchCheck && !launchLatestToastShown) {
                    launchLatestToastShown = true;
                    android.widget.Toast.makeText(this, "当前版本已是最新", android.widget.Toast.LENGTH_SHORT).show();
                }
                return;
            }
            launchUpdateCheckDone = true;
            if (sessionSnoozedUpdateCode == code) return;
            showUpdateDialog(code, o.optString("versionName", ""), o.optString("apkUrl", ""),
                    o.optLong("apkSize", 0), o.optString("changelog", ""));
        } catch (Exception e) {
            Log.w("RuinaHD", "automatic update check parse failed", e);
        }
    }

    private void snoozeUpdate(long versionCode) {
        sessionSnoozedUpdateCode = versionCode;
    }

    private void checkForUpdate() {
        new Thread(() -> {
            final String json = fetchUpdateJson();
            runOnUiThread(() -> showUpdateResult(json));
        }).start();
    }

    private void showUpdateLogFromRemote() {
        new Thread(() -> {
            final String json = fetchUpdateJson();
            runOnUiThread(() -> showUpdateLogResult(json));
        }).start();
    }

    private void showUpdateLogResult(String json) {
        if (isFinishing() || isDestroyed()) return;
        if (json == null || json.isEmpty()) {
            android.widget.Toast.makeText(this, "获取更新日志失败，请稍后再试", android.widget.Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            JSONObject o = new JSONObject(json);
            final long newCode = o.optLong("versionCode", 0);
            final String newName = o.optString("versionName", "");
            final String apkUrl = o.optString("apkUrl", "");
            final long apkSize = o.optLong("apkSize", 0);
            final String changelog = o.optString("changelog", "");
            if (newCode <= 0 || apkUrl.isEmpty()) {
                android.widget.Toast.makeText(this, "更新信息无效", android.widget.Toast.LENGTH_SHORT).show();
                return;
            }
            showUpdateDialog(newCode, newName, apkUrl, apkSize, changelog, true);
        } catch (Exception e) {
            Log.w("RuinaHD", "parse update log json failed", e);
            android.widget.Toast.makeText(this, "获取更新日志失败", android.widget.Toast.LENGTH_SHORT).show();
        }
    }

    private String fetchUpdateJson() {
        for (int i = 0; i < UPDATE_URLS.length; i++) {
            HttpURLConnection conn = null;
            long startedAt = android.os.SystemClock.elapsedRealtime();
            String source = i == 0 ? "GitHub Raw" : (i == 1 ? "GitHub API" : "jsDelivr Fastly");
            try {
                String baseUrl = UPDATE_URLS[i];
                String freshUrl = baseUrl + (baseUrl.contains("?") ? "&" : "?")
                        + "_ruina_ts=" + System.currentTimeMillis();
                conn = (HttpURLConnection) new URL(freshUrl).openConnection();
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(5000);
                conn.setInstanceFollowRedirects(true);
                conn.setRequestProperty("User-Agent", "RuinaHD-Updater");
                conn.setRequestProperty("Cache-Control", "no-cache, no-store, max-age=0");
                conn.setRequestProperty("Pragma", "no-cache");
                if (i == 1) conn.setRequestProperty("Accept", "application/vnd.github.raw+json");
                int status = conn.getResponseCode();
                if (status != HttpURLConnection.HTTP_OK) {
                    appendLog("UPDATE", source + " HTTP " + status + "，尝试备用源");
                    continue;
                }
                StringBuilder sb = new StringBuilder();
                try (BufferedReader r = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = r.readLine()) != null) {
                        sb.append(line);
                        if (sb.length() > 64 * 1024) throw new java.io.IOException("update json exceeds 64 KiB");
                    }
                }
                JSONObject check = new JSONObject(sb.toString());
                if (check.optLong("versionCode", 0) <= 0 || check.optString("apkUrl", "").isEmpty()) {
                    appendLog("UPDATE", source + " 返回的 JSON 缺少必要字段，尝试备用源");
                    continue;
                }
                if (i == 0) {
                    appendLog("UPDATE", source + " 检查清单读取成功，耗时 " + (android.os.SystemClock.elapsedRealtime() - startedAt) + " ms");
                    return sb.toString();
                }
                appendLog("UPDATE", source + " 读取候选清单 versionCode=" + check.optLong("versionCode"));
                return sb.toString();
            } catch (Exception e) {
                appendLog("UPDATE", source + " 失败：" + e.getClass().getSimpleName() + ": " + e.getMessage());
                Log.w("RuinaHD", "update source failed: " + source, e);
            } finally {
                if (conn != null) conn.disconnect();
            }
        }
        appendLog("UPDATE", "所有更新源均不可用");
        return null;
    }

    private long currentVersionCode() {
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? pi.getLongVersionCode() : pi.versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    private void showUpdateResult(String json) {
        if (json == null || json.isEmpty()) {
            android.widget.Toast.makeText(this, "检查更新失败，请稍后再试", android.widget.Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            JSONObject o = new JSONObject(json);
            final long newCode = o.optLong("versionCode", 0);
            final String newName = o.optString("versionName", "");
            final String apkUrl = o.optString("apkUrl", "");
            final long apkSize = o.optLong("apkSize", 0);
            final String changelog = o.optString("changelog", "");
            if (newCode <= 0 || apkUrl.isEmpty()) {
                android.widget.Toast.makeText(this, "更新信息无效", android.widget.Toast.LENGTH_SHORT).show();
                return;
            }
            if (newCode <= currentVersionCode()) {
                android.widget.Toast.makeText(this, "已是最新版本", android.widget.Toast.LENGTH_SHORT).show();
                return;
            }
            showUpdateDialog(newCode, newName, apkUrl, apkSize, changelog);
        } catch (Exception e) {
            Log.w("RuinaHD", "parse update json failed", e);
            android.widget.Toast.makeText(this, "检查更新失败", android.widget.Toast.LENGTH_SHORT).show();
        }
    }

    private GradientDrawable updatePanelDrawable() {
        GradientDrawable bg = new GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                new int[] { Color.rgb(250, 241, 219), Color.rgb(230, 211, 174) });
        bg.setCornerRadius(dp(14));
        bg.setStroke(dp(2), Color.rgb(133, 94, 42));
        return bg;
    }

    private GradientDrawable updateActionDrawable(int fill, int stroke) {
        GradientDrawable bg = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
                new int[] { fill, Color.rgb(Math.max(0, Color.red(fill) - 12), Math.max(0, Color.green(fill) - 12), Math.max(0, Color.blue(fill) - 12)) });
        bg.setCornerRadius(dp(10));
        bg.setStroke(dp(1), stroke);
        return bg;
    }

    private StateListDrawable updateActionStates(int fill, int stroke, int pressedFill, int pressedStroke) {
        StateListDrawable states = new StateListDrawable();
        GradientDrawable pressed = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
                new int[] { pressedFill, Color.rgb(Math.max(0, Color.red(pressedFill) - 14), Math.max(0, Color.green(pressedFill) - 14), Math.max(0, Color.blue(pressedFill) - 14)) });
        pressed.setCornerRadius(dp(10));
        pressed.setStroke(dp(2), pressedStroke);
        GradientDrawable normal = updateActionDrawable(fill, stroke);
        states.addState(new int[] { android.R.attr.state_pressed }, pressed);
        states.addState(new int[] { android.R.attr.state_focused }, pressed);
        states.addState(new int[] {}, normal);
        return states;
    }

    private TextView updateText(String text, int sizeSp, int color, boolean bold) {
        TextView v = new TextView(this);
        v.setText(text);
        v.setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp);
        v.setTextColor(color);
        v.setGravity(Gravity.CENTER_VERTICAL);
        v.setIncludeFontPadding(true);
        if (bold) v.setTypeface(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD);
        return v;
    }

    private View updateDivider() {
        View divider = new View(this);
        GradientDrawable line = new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT,
                new int[] { Color.TRANSPARENT, Color.rgb(151, 111, 53), Color.TRANSPARENT });
        divider.setBackground(line);
        return divider;
    }

    private void showUpdateDialog(long versionCode, String versionName, String apkUrl, long apkSize, String changelog) {
        showUpdateDialog(versionCode, versionName, apkUrl, apkSize, changelog, false);
    }

    private void showUpdateDialog(long versionCode, String versionName, String apkUrl, long apkSize, String changelog, boolean logOnly) {
        int ink = Color.rgb(55, 39, 24);
        int muted = Color.rgb(110, 83, 49);
        int gold = Color.rgb(139, 99, 43);

        LinearLayout shell = new LinearLayout(this);
        shell.setOrientation(LinearLayout.VERTICAL);
        shell.setBackground(updatePanelDrawable());
        shell.setClipToOutline(true);
        shell.setElevation(dp(8));

        AlertDialog dialog = new AlertDialog.Builder(this).setView(shell).create();

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(22), dp(10), dp(14), dp(6));

        TextView title = updateText("更新日志", 22, ink, true);
        title.setGravity(Gravity.CENTER_VERTICAL);
        header.addView(title, new LinearLayout.LayoutParams(0, dp(40), 1f));

        TextView closeButton = updateText("✕", 18, gold, true);
        closeButton.setGravity(Gravity.CENTER);
        closeButton.setPadding(0, 0, 0, 0);
        closeButton.setMinWidth(dp(40));
        closeButton.setMinHeight(dp(40));
        closeButton.setElevation(dp(2));
        closeButton.setBackground(updateActionStates(Color.rgb(247, 237, 216), Color.rgb(170, 134, 77), Color.rgb(233, 211, 166), Color.rgb(126, 87, 39)));
        closeButton.setOnClickListener(v -> {
            if (!logOnly) snoozeUpdate(versionCode);
            dialog.dismiss();
        });
        header.addView(closeButton, new LinearLayout.LayoutParams(dp(40), dp(40)));
        shell.addView(header, new LinearLayout.LayoutParams(-1, -2));

        shell.addView(updateDivider(), new LinearLayout.LayoutParams(-1, dp(1)));

        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(22), dp(9), dp(22), dp(8));

        String sizeStr = apkSize > 0 ? "  ·  " + (apkSize / 1024 / 1024) + " MB" : "";
        TextView version = updateText("版本  " + versionName + sizeStr, 14, gold, true);
        content.addView(version, new LinearLayout.LayoutParams(-1, dp(26)));

        ScrollView notesScroll = new ScrollView(this);
        notesScroll.setFillViewport(false);
        notesScroll.setVerticalScrollBarEnabled(true);
        notesScroll.setOverScrollMode(View.OVER_SCROLL_IF_CONTENT_SCROLLS);
        notesScroll.setBackground(updateActionDrawable(Color.rgb(246, 235, 211), Color.rgb(190, 158, 105)));
        notesScroll.setPadding(dp(12), dp(10), dp(10), dp(10));
        TextView notes = updateText(changelog.isEmpty() ? "暂无更新说明。" : changelog, 14, muted, false);
        notes.setGravity(Gravity.TOP | Gravity.START);
        notes.setLineSpacing(dp(3), 1.0f);
        notes.setTextIsSelectable(true);
        notesScroll.addView(notes, new ScrollView.LayoutParams(-1, -2));
        LinearLayout.LayoutParams notesLp = new LinearLayout.LayoutParams(-1, dp(160));
        notesLp.topMargin = dp(5);
        content.addView(notesScroll, notesLp);
        shell.addView(content, new LinearLayout.LayoutParams(-1, -2));

        shell.addView(updateDivider(), new LinearLayout.LayoutParams(-1, dp(1)));

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        actions.setGravity(Gravity.CENTER_VERTICAL);
        actions.setPadding(dp(18), dp(12), dp(18), dp(14));

        int parchmentFill = Color.rgb(247, 237, 216);
        int parchmentStroke = Color.rgb(176, 140, 80);
        int pressedFill = Color.rgb(235, 211, 157);
        int pressedStroke = Color.rgb(126, 87, 39);

        if (logOnly) {
            TextView panDownloadButton = updateText("网盘下载", 14, ink, true);
            panDownloadButton.setGravity(Gravity.CENTER);
            panDownloadButton.setPadding(dp(6), 0, dp(6), 0);
            panDownloadButton.setMinHeight(dp(46));
            panDownloadButton.setElevation(dp(3));
            panDownloadButton.setBackground(updateActionStates(Color.rgb(240, 222, 184), Color.rgb(151, 111, 53), pressedFill, pressedStroke));
            panDownloadButton.setLetterSpacing(0.02f);
            panDownloadButton.setOnClickListener(v -> {
                dialog.dismiss();
                openUpdateLink(PAN_UPDATE_URL);
            });
            actions.addView(panDownloadButton, new LinearLayout.LayoutParams(-1, dp(46)));
            shell.addView(actions, new LinearLayout.LayoutParams(-1, -2));

            dialog.setCancelable(false);
            dialog.setCanceledOnTouchOutside(false);
            dialog.show();
            dialog.getWindow().setBackgroundDrawableResource(android.R.color.transparent);
            int logDialogWidth = Math.min(getResources().getDisplayMetrics().widthPixels - dp(36), dp(620));
            if (logDialogWidth < dp(280)) logDialogWidth = getResources().getDisplayMetrics().widthPixels - dp(24);
            dialog.getWindow().setLayout(logDialogWidth, ViewGroup.LayoutParams.WRAP_CONTENT);
            return;
        }

        TextView laterButton = updateText("稍后提醒", 14, ink, true);
        laterButton.setGravity(Gravity.CENTER);
        laterButton.setPadding(dp(6), 0, dp(6), 0);
        laterButton.setMinHeight(dp(46));
        laterButton.setElevation(dp(2));
        laterButton.setBackground(updateActionStates(parchmentFill, parchmentStroke, pressedFill, pressedStroke));
        laterButton.setLetterSpacing(0.02f);
        laterButton.setOnClickListener(v -> {
            snoozeUpdate(versionCode);
            dialog.dismiss();
        });
        LinearLayout.LayoutParams laterLp = new LinearLayout.LayoutParams(0, dp(46), 1f);
        laterLp.rightMargin = dp(10);
        actions.addView(laterButton, laterLp);

        TextView panButton = updateText("网盘更新", 14, ink, true);
        panButton.setGravity(Gravity.CENTER);
        panButton.setPadding(dp(6), 0, dp(6), 0);
        panButton.setMinHeight(dp(46));
        panButton.setElevation(dp(2));
        panButton.setBackground(updateActionStates(Color.rgb(244, 230, 202), parchmentStroke, pressedFill, pressedStroke));
        panButton.setLetterSpacing(0.02f);
        panButton.setOnClickListener(v -> {
            dialog.dismiss();
            openUpdateLink(PAN_UPDATE_URL);
        });
        LinearLayout.LayoutParams panLp = new LinearLayout.LayoutParams(0, dp(46), 1f);
        panLp.rightMargin = dp(10);
        actions.addView(panButton, panLp);

        TextView downloadButton = updateText("下载更新", 14, ink, true);
        downloadButton.setGravity(Gravity.CENTER);
        downloadButton.setPadding(dp(6), 0, dp(6), 0);
        downloadButton.setMinHeight(dp(46));
        downloadButton.setElevation(dp(3));
        downloadButton.setBackground(updateActionStates(Color.rgb(240, 222, 184), Color.rgb(151, 111, 53), pressedFill, pressedStroke));
        downloadButton.setLetterSpacing(0.02f);
        downloadButton.setOnClickListener(v -> {
            dialog.dismiss();
            openUpdateLink(apkUrl);
        });
        actions.addView(downloadButton, new LinearLayout.LayoutParams(0, dp(46), 1f));
        shell.addView(actions, new LinearLayout.LayoutParams(-1, -2));

        dialog.setCancelable(false);
        dialog.setCanceledOnTouchOutside(false);
        dialog.show();
        dialog.getWindow().setBackgroundDrawableResource(android.R.color.transparent);
        int dialogWidth = Math.min(getResources().getDisplayMetrics().widthPixels - dp(36), dp(620));
        if (dialogWidth < dp(280)) dialogWidth = getResources().getDisplayMetrics().widthPixels - dp(24);
        dialog.getWindow().setLayout(dialogWidth, ViewGroup.LayoutParams.WRAP_CONTENT);
    }

    private void openUpdateLink(String url) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(i);
        } catch (Exception e) {
            Log.w("RuinaHD", "open update link failed", e);
            android.widget.Toast.makeText(this, "无法打开链接", android.widget.Toast.LENGTH_SHORT).show();
        }
    }

    private void downloadApk(String url, String versionName) {
        try {
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
            req.setTitle("废都物语 HD 更新");
            req.setDescription("正在下载 " + versionName);
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "ruina-hd-" + versionName + ".apk");
            req.setAllowedOverMetered(true);
            req.setAllowedOverRoaming(true);
            lastDownloadId = dm.enqueue(req);
            android.widget.Toast.makeText(this, "已开始后台下载，可在通知栏查看进度", android.widget.Toast.LENGTH_LONG).show();
        } catch (Exception e) {
            Log.w("RuinaHD", "download apk failed", e);
            android.widget.Toast.makeText(this, "下载启动失败", android.widget.Toast.LENGTH_SHORT).show();
        }
    }

    private void installApk(long downloadId) {
        try {
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            Uri uri = dm.getUriForDownloadedFile(downloadId);
            if (uri == null) {
                android.widget.Toast.makeText(this, "安装包获取失败", android.widget.Toast.LENGTH_SHORT).show();
                return;
            }
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception e) {
            Log.w("RuinaHD", "install apk failed", e);
            android.widget.Toast.makeText(this, "无法调起安装，请手动安装下载目录里的 APK", android.widget.Toast.LENGTH_SHORT).show();
        }
    }

    private void registerUpdateReceiver() {
        try {
            updateReceiver = new BroadcastReceiver() {
                @Override public void onReceive(Context c, Intent i) {
                    long id = i.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                    if (id == lastDownloadId && lastDownloadId >= 0) {
                        installApk(id);
                    }
                }
            };
            IntentFilter f = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
            if (Build.VERSION.SDK_INT >= 33) {
                registerReceiver(updateReceiver, f, 2); // Context.RECEIVER_EXPORTED (API 33+)
            } else {
                registerReceiver(updateReceiver, f);
            }
        } catch (Exception e) {
            Log.w("RuinaHD", "register update receiver failed", e);
        }
    }

    private int clampInt(String v, int lo, int hi) {
        try { return Math.max(lo, Math.min(hi, Integer.parseInt(v))); }
        catch (Exception e) { return lo; }
    }

    // 显示模式：fit=默认（16:9 居中），fill=全屏（整屏自适应铺满）
    private void applyDisplayMode(String mode) {
        android.util.DisplayMetrics m = getResources().getDisplayMetrics();
        // v147.1：分屏/自由窗口下 DisplayMetrics 给的是整屏，舞台必须按窗口实际尺寸算
        int sw = m.widthPixels, sh = m.heightPixels;
        if (rootView != null && rootView.getWidth() > 0 && rootView.getHeight() > 0) {
            sw = rootView.getWidth(); sh = rootView.getHeight();
        }
        int ww, wh, wl, wt;
        if ("fill".equals(mode)) {
            ww = sw; wh = sh; wl = 0; wt = 0;
        } else {
            ww = Math.min(sw, Math.round(sh * 16f / 9f));
            wh = Math.round(ww * 9f / 16f);
            wl = (sw - ww) / 2; wt = (sh - wh) / 2;
        }
        if (web != null) {
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(ww, wh);
            lp.gravity = Gravity.CENTER;
            web.setLayoutParams(lp);
            web.setPivotX(ww / 2f);
            web.setPivotY(wh / 2f);
            web.setScaleX(1f);
            web.setScaleY(1f);
            web.setTranslationX(0f);
            web.setTranslationY(0f);
        }
        if (webClip != null) webClip.setBackgroundColor(Color.BLACK);
        if (controlsLayer != null) {
            FrameLayout.LayoutParams clp = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
            controlsLayer.setLayoutParams(clp);
        }
        if (displayModeItem != null) displayModeItem.setText("fill".equals(mode) ? "全屏：开" : "全屏：关");
        webWpx = ww; webHpx = wh;
        webLeft = wl; webTop = wt;
        screenWpx = sw; screenHpx = sh;
    }

    // 屏幕/窗口尺寸变化后重排：舞台重算 + 控件层重建（不重建 WebView，进度不丢）
    private void relayoutForScreen() {
        if (rootView == null) return;
        int rw = rootView.getWidth(), rh = rootView.getHeight();
        if (rw <= 0 || rh <= 0) return;
        android.util.DisplayMetrics m = getResources().getDisplayMetrics();
        if (rw == lastScreenW && rh == lastScreenH && m.density == lastDensity) return;
        lastScreenW = rw; lastScreenH = rh; lastDensity = m.density;
        if (layoutEditMode) cancelLayoutEdit();
        SharedPreferences p = getSharedPreferences("ruina_settings", MODE_PRIVATE);
        applyDisplayMode("fill".equals(p.getString("display_mode", "fill")) ? "fill" : "fit");
        uiScale = Math.max(0.8f, Math.min(1f, (rh / Math.max(1f, m.density)) / 400f));
        if (controlsLayer != null) rootView.removeView(controlsLayer);
        if (functionBar != null) rootView.removeView(functionBar);
        if (menuDismissLayer != null) rootView.removeView(menuDismissLayer);
        allKeyViews.clear();
        buildControls(rootView);
        buildFunctionBar(rootView);
        applyKeyAppearance();
        applyPadMode();
        setControlsShown(controlsShown);
        setTouchShield(touchShieldOn);
        applyNativeVisibility();
    }

    @Override public void onConfigurationChanged(android.content.res.Configuration cfg) {
        super.onConfigurationChanged(cfg);
        if (rootView == null) return;
        uiHandler.postDelayed(this::relayoutForScreen, 80);
    }

    private void loadSettingsFromPrefs(SharedPreferences p) {
        keyAlpha = p.getInt("key_opacity", 50) / 100f;
        keyScaleFactor = p.getInt("key_scale", 100) / 100f;
        fastMode = p.getInt("fast_mode", 0);
        vibrateKeys = p.getBoolean("vibrate_keys", true);
        layoutEditMode = false; // 编辑布局不跨会话，避免吞掉功能键点击
        padMode = p.getInt("pad_mode", DEF_PAD_MODE);
    }

    private void applyPadMode() {
        if (dpadView != null) dpadView.setVisibility(padMode == 0 ? View.VISIBLE : View.GONE);
        if (stickView != null) {
            stickView.setVisibility(padMode == 1 ? View.VISIBLE : View.GONE);
            ((JoystickView) stickView).setTurnHaptic(vibrateKeys);
            ((JoystickView) stickView).setAccel(fastMode == 1);
        }
    }

    private void applyKeyAppearance() {
        SharedPreferences p = getSharedPreferences("ruina_settings", MODE_PRIVATE);
        for (View v : allKeyViews) {
            String k = String.valueOf(v.getTag());
            if (isFunctionKey(k)) {
                // 顶部功能键不受布局拖拽影响；「完成/退出」跟随按键透明度与大小比例
                boolean editAction = "完成".equals(k) || "退出".equals(k) || "恢复默认布局".equals(k);
                v.setAlpha(editAction ? keyAlpha : 1f);
                v.setScaleX(editAction ? keyScaleFactor : 1f);
                v.setScaleY(editAction ? keyScaleFactor : 1f);
                v.setTranslationX(0f); v.setTranslationY(0f);
            } else {
                v.setAlpha(keyAlpha);
                v.setScaleX(keyScaleFactor);
                v.setScaleY(keyScaleFactor);
                v.setTranslationX(p.getFloat("pos_" + k + "_x", defaultPosX(k)));
                v.setTranslationY(p.getFloat("pos_" + k + "_y", defaultPosY(k)));
            }
        }
        if (stickView != null) {
            // 摇杆同样受按键透明度与比例控制
            stickView.setAlpha(keyAlpha);
            stickView.setScaleX(keyScaleFactor);
            stickView.setScaleY(keyScaleFactor);
            stickView.setTranslationX(p.getFloat("pos_stick_x", defaultStickX()));
            stickView.setTranslationY(p.getFloat("pos_stick_y", defaultStickY()));
        }
        updateZoneShields();
    }

    private boolean isAlphaControlledKey(String key) {
        if (key == null) return false;
        if ("完成".equals(key) || "退出".equals(key) || "恢复默认布局".equals(key)) return true;
        return !isFunctionKey(key);
    }

    private boolean isFunctionKey(String key) {
        if (key == null) return false;
        return "完成".equals(key) || "退出".equals(key) || "菜单".equals(key) || "≡ 功能".equals(key) || "游戏设置".equals(key)
                || "存档".equals(key) || "读档".equals(key) || "备份".equals(key)
                || "返回标题".equals(key) || "全屏".equals(key) || "默认".equals(key)
                || "恢复默认布局".equals(key)
                || "按键隐藏：开".equals(key) || "按键隐藏：关".equals(key)
                || "隐藏按键".equals(key) || "显示按键".equals(key)
                || "触屏：开".equals(key) || "触屏：关".equals(key)
                || "关闭触屏".equals(key) || "开启触屏".equals(key)
                || "静音：开".equals(key) || "静音：关".equals(key)
                || "静音".equals(key) || "取消静音".equals(key)
                || "关闭声音和震动".equals(key) || "开启声音和震动".equals(key)
                || "关闭声音".equals(key) || "开启声音".equals(key);
    }

    private float clamp(float v, float lo, float hi) { return Math.max(lo, Math.min(hi, v)); }

    // 拖动定位：只用布局坐标（父容器坐标 + translation），不依赖 getLocationOnScreen。
    // 旧实现用 getLocationOnScreen 反推中心，该值受 setScaleX/Y 的按键缩放影响：
    // 缩放≠100% 时算出的"中心"偏离真实位置，clamp 上界会把按键卡在原始位置左侧，往右拖不回去。
    private void applyDragClamp(View v, float tx, float ty) {
        float hw = v.getWidth() / 2f;
        float hh = v.getHeight() / 2f;
        float baseLeft = v.getX() - v.getTranslationX();
        float baseTop = v.getY() - v.getTranslationY();
        float cx = clamp(baseLeft + hw + tx, hw, screenWpx - hw);
        float cy = clamp(baseTop + hh + ty, hh, screenHpx - hh);
        v.setTranslationX(cx - baseLeft - hw);
        v.setTranslationY(cy - baseTop - hh);
    }

    private int[] viewCenterScreen(View v) {
        int[] loc = new int[2];
        v.getLocationOnScreen(loc);
        return new int[]{loc[0] + v.getWidth() / 2, loc[1] + v.getHeight() / 2};
    }

    private boolean handleLayoutDrag(View v, android.view.MotionEvent e, String key) {
        if (!layoutEditMode || isFunctionKey(key)) return false;
        int a = e.getActionMasked();
        if (a == android.view.MotionEvent.ACTION_DOWN) {
            dragKey = key;
            dragView = v;
            dragStartX = e.getRawX(); dragStartY = e.getRawY();
            dragOrigX = v.getTranslationX(); dragOrigY = v.getTranslationY();
            int[] c = viewCenterScreen(v);
            dragStartScreenX = c[0]; dragStartScreenY = c[1];
            v.setAlpha(keyAlpha * 0.55f);
            return true;
        }
        if (a == android.view.MotionEvent.ACTION_MOVE && v == dragView) {
            applyDragClamp(v, dragOrigX + e.getRawX() - dragStartX, dragOrigY + e.getRawY() - dragStartY);
            return true;
        }
        if ((a == android.view.MotionEvent.ACTION_UP || a == android.view.MotionEvent.ACTION_CANCEL) && v == dragView) {
            v.setAlpha(keyAlpha);
            // 编辑期间只改内存位置；点「完成」才落盘，点「退出」回滚快照
            dragKey = null;
            dragView = null;
            return true;
        }
        return true;
    }

    // 摇杆单独复用拖动：编辑模式下拖动改位置，非编辑模式交还 JoystickView 处理方向
    private boolean handleStickDrag(View v, android.view.MotionEvent e) {
        if (!layoutEditMode) return false;
        int a = e.getActionMasked();
        String key = "__stick__";
        if (a == android.view.MotionEvent.ACTION_DOWN) {
            dragKey = key;
            dragView = v;
            dragStartX = e.getRawX(); dragStartY = e.getRawY();
            dragOrigX = v.getTranslationX(); dragOrigY = v.getTranslationY();
            int[] c = viewCenterScreen(v);
            dragStartScreenX = c[0]; dragStartScreenY = c[1];
            v.setAlpha(keyAlpha * 0.55f);
            return true;
        }
        if (a == android.view.MotionEvent.ACTION_MOVE && v == dragView) {
            applyDragClamp(v, dragOrigX + e.getRawX() - dragStartX, dragOrigY + e.getRawY() - dragStartY);
            return true;
        }
        if ((a == android.view.MotionEvent.ACTION_UP || a == android.view.MotionEvent.ACTION_CANCEL) && v == dragView) {
            v.setAlpha(keyAlpha);
            // 编辑期间只改内存位置；点「完成」才落盘，点「退出」回滚快照
            dragKey = null;
            dragView = null;
            return true;
        }
        return true;
    }

    private void resetAllSettingsInternal() {
        SharedPreferences p = getSharedPreferences("ruina_settings", MODE_PRIVATE);
        p.edit().clear().apply();
        loadSettingsFromPrefs(p);
        layoutEditMode = false;
        hideEditButtons();
        padMode = DEF_PAD_MODE;
        dragKey = null;
        lastDirKey = "";
        applyPadMode();
        applyDisplayMode("fill");
        setTouchShield(DEF_TOUCH_SHIELD_OFF == 1);
        setControlsShown(true);
        // 写回旧包（com.ruina.hd）的按键位置
        SharedPreferences.Editor e = p.edit();
        e.putFloat("pos_确认_x", DEF_CONFIRM_X); e.putFloat("pos_确认_y", DEF_CONFIRM_Y);
        e.putFloat("pos_返回_x", DEF_BACK_X); e.putFloat("pos_返回_y", DEF_BACK_Y);
        e.putFloat("pos_子菜单_x", DEF_JOURNAL_X); e.putFloat("pos_子菜单_y", DEF_JOURNAL_Y);
        e.putFloat("pos_stick_x", DEF_STICK_X); e.putFloat("pos_stick_y", DEF_STICK_Y);
        e.putInt("pad_mode", DEF_PAD_MODE);
        e.apply();
        applyKeyAppearance();
        if (stickView != null) { stickView.setTranslationX(DEF_STICK_X); stickView.setTranslationY(DEF_STICK_Y); }
        android.widget.Toast.makeText(this, "已恢复初始设置", android.widget.Toast.LENGTH_SHORT).show();
    }

    private void saveAndApplySetting(String key, String value) {
        SharedPreferences p = getSharedPreferences("ruina_settings", MODE_PRIVATE);
        SharedPreferences.Editor e = p.edit();
        try {
            if ("displayMode".equals(key)) {
                String mode = "fill".equals(value) ? "fill" : "fit";
                e.putString("display_mode", mode);
                e.apply();
                applyDisplayMode(mode);
                return;
            } else if ("showControls".equals(key)) {
                boolean on = "on".equals(value);
                e.putBoolean("controls_hidden", !on);
                e.apply();
                setControlsShown(on);
                return;
            } else if ("keyOpacity".equals(key)) {
                int op = clampInt(value, 0, 100);
                keyAlpha = op / 100f;
                e.putInt("key_opacity", op);
            } else if ("keyScale".equals(key)) {
                int sc = clampInt(value, 50, 200);
                keyScaleFactor = sc / 100f;
                e.putInt("key_scale", sc);
            } else if ("fastMode".equals(key)) {
                fastMode = "on".equals(value) ? 1 : 0;
                e.putInt("fast_mode", fastMode);
                if (stickView != null) ((JoystickView) stickView).setAccel(fastMode == 1);
            } else if ("vibrateKeys".equals(key)) {
                vibrateKeys = "on".equals(value);
                e.putBoolean("vibrate_keys", vibrateKeys);
                if (stickView != null) ((JoystickView) stickView).setTurnHaptic(vibrateKeys);
            } else if ("padMode".equals(key)) {
                padMode = padMode == 0 ? 1 : 0;
                e.putInt("pad_mode", padMode);
                e.apply();
                applyPadMode();
                android.widget.Toast.makeText(this,
                        padMode == 1 ? "已切换：摇杆模式" : "已切换：方向键模式",
                        android.widget.Toast.LENGTH_SHORT).show();
                return;
            } else if ("editLayout".equals(key)) {
                layoutEditMode = !layoutEditMode;
                if (layoutEditMode) {
                    captureLayoutSnapshot();
                    if (editDoneBtn != null) editDoneBtn.setVisibility(View.VISIBLE);
                    if (editExitBtn != null) editExitBtn.setVisibility(View.VISIBLE);
                    if (editResetBtn != null) editResetBtn.setVisibility(View.VISIBLE);
                } else {
                    hideEditButtons();
                }
                android.widget.Toast.makeText(this,
                        layoutEditMode ? "布局编辑：拖动按键或摇杆，顶部「完成」应用 / 「退出」还原" : "布局编辑已退出",
                        android.widget.Toast.LENGTH_SHORT).show();
                return;
            }
            e.apply();
            applyKeyAppearance();
        } catch (Exception ex) {
            Log.w("RuinaHD", "saveAndApplySetting failed", ex);
        }
    }

    private void resetLayoutPositionsForEdit() {
        SharedPreferences p = getSharedPreferences("ruina_settings", MODE_PRIVATE);
        SharedPreferences.Editor e = p.edit();
        for (View v : allKeyViews) {
            String k = String.valueOf(v.getTag());
            if (isFunctionKey(k)) continue;
            float dx = defaultPosX(k), dy = defaultPosY(k);
            v.setTranslationX(dx);
            v.setTranslationY(dy);
            e.putFloat("pos_" + k + "_x", dx);
            e.putFloat("pos_" + k + "_y", dy);
        }
        if (stickView != null) {
            stickView.setTranslationX(defaultStickX());
            stickView.setTranslationY(defaultStickY());
            e.putFloat("pos_stick_x", defaultStickX());
            e.putFloat("pos_stick_y", defaultStickY());
        }
        // 同时恢复按键不透明度与按键大小比例到默认（50% / 100%）
        e.remove("key_opacity");
        e.remove("key_scale");
        keyAlpha = 0.5f;
        keyScaleFactor = 1f;
        e.apply();
        applyKeyAppearance();
        // 更新编辑快照：之后点「退出」也停留在默认位置
        for (String k : new ArrayList<>(layoutSnapshot.keySet())) {
            layoutSnapshot.put(k, new float[]{defaultPosX(k), defaultPosY(k)});
        }
        stickSnapshot = stickView != null ? new float[]{defaultStickX(), defaultStickY()} : null;
        android.widget.Toast.makeText(this, "已恢复默认布局", android.widget.Toast.LENGTH_SHORT).show();
    }

    private void resetLayoutInternal() {
        SharedPreferences p = getSharedPreferences("ruina_settings", MODE_PRIVATE);
        SharedPreferences.Editor e = p.edit();
        // 恢复所有按键外观/行为到默认
        e.remove("key_opacity");
        e.remove("key_scale");
        e.remove("fast_mode");
        e.remove("vibrate_keys");
        e.remove("vibrate_stick");
        e.remove("vibrate_dir_change");
        e.remove("layout_edit_mode");
        e.remove("controls_hidden");
        // 旧包默认：摇杆模式 + 按键位置
        e.putInt("pad_mode", DEF_PAD_MODE);
        e.putFloat("pos_确认_x", DEF_CONFIRM_X); e.putFloat("pos_确认_y", DEF_CONFIRM_Y);
        e.putFloat("pos_返回_x", DEF_BACK_X); e.putFloat("pos_返回_y", DEF_BACK_Y);
        e.putFloat("pos_子菜单_x", DEF_JOURNAL_X); e.putFloat("pos_子菜单_y", DEF_JOURNAL_Y);
        e.putFloat("pos_stick_x", DEF_STICK_X); e.putFloat("pos_stick_y", DEF_STICK_Y);
        // 清除所有已保存的按键拖动位置（旧包默认位置已单独写入）
        for (View v : allKeyViews) {
            String k = String.valueOf(v.getTag());
            if (isFunctionKey(k)) continue;
            if (defaultPosX(k) != 0f || defaultPosY(k) != 0f) continue;
            e.remove("pos_" + k + "_x");
            e.remove("pos_" + k + "_y");
        }
        e.apply();
        loadSettingsFromPrefs(p);
        padMode = DEF_PAD_MODE;
        applyKeyAppearance();
        layoutEditMode = false;
        hideEditButtons();
        applyPadMode();
        if (stickView != null) { stickView.setTranslationX(DEF_STICK_X); stickView.setTranslationY(DEF_STICK_Y); }
        dragKey = null;
        lastDirKey = "";
        setControlsShown(true);
        android.widget.Toast.makeText(this, "已恢复默认布局", android.widget.Toast.LENGTH_SHORT).show();
    }

    private File saveDir() {
        File d = new File(getFilesDir(), "saves");
        if (!d.isDirectory()) d.mkdirs();
        return d;
    }

    private static byte[] readLimited(InputStream in, int limit) throws Exception {
        try (InputStream src = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = src.read(buf)) > 0) {
                if (out.size() + n > limit) throw new IllegalStateException("file too large");
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        }
    }

    private boolean writeAtomic(File target, String text) {
        File tmp = new File(target.getParentFile(), target.getName() + ".tmp");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            out.write(text.getBytes(StandardCharsets.UTF_8));
            out.getFD().sync();
        } catch (Exception e) {
            Log.w("RuinaHD", "save write failed", e);
            try { tmp.delete(); } catch (Exception ignored) {}
            return false;
        }
        if (target.exists() && !target.delete()) return false;
        return tmp.renameTo(target);
    }

    private void jsCall(String code) {
        if (web != null) web.evaluateJavascript(code, null);
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_EXPORT_SAVES) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null && pendingExportJson != null) {
                try (OutputStream out = getContentResolver().openOutputStream(data.getData(), "wt")) {
                    out.write(pendingExportJson.getBytes(StandardCharsets.UTF_8));
                    out.flush();
                    jsCall("window.Ruina&&window.Ruina.onSaveExportResult&&window.Ruina.onSaveExportResult(true,'存档已导出')");
                } catch (Exception e) {
                    Log.w("RuinaHD", "export failed", e);
                    jsCall("window.Ruina&&window.Ruina.onSaveExportResult&&window.Ruina.onSaveExportResult(false,'导出失败')");
                }
            } else {
                jsCall("window.Ruina&&window.Ruina.onSaveExportResult&&window.Ruina.onSaveExportResult(false,'已取消导出')");
            }
            pendingExportJson = null;
            return;
        }
        if (requestCode == REQ_EXPORT_LOG) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null && pendingLogText != null) {
                try (OutputStream out = getContentResolver().openOutputStream(data.getData(), "wt")) {
                    out.write(pendingLogText.getBytes(StandardCharsets.UTF_8));
                    out.flush();
                    jsCall("window.Ruina&&window.Ruina.onLogExportResult&&window.Ruina.onLogExportResult(true,'日志已导出')");
                } catch (Exception e) {
                    Log.w("RuinaHD", "export logs failed", e);
                    jsCall("window.Ruina&&window.Ruina.onLogExportResult&&window.Ruina.onLogExportResult(false,'日志导出失败')");
                }
            } else {
                jsCall("window.Ruina&&window.Ruina.onLogExportResult&&window.Ruina.onLogExportResult(false,'已取消导出')");
            }
            pendingLogText = null;
            return;
        }
        if (requestCode == REQ_IMPORT_SAVES) {
            if (resultCode != RESULT_OK || data == null || data.getData() == null) return;
            Uri uri = data.getData();
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                if (in == null) throw new IllegalStateException("no input stream");
                String text = new String(readLimited(in, 20 * 1024 * 1024), StandardCharsets.UTF_8);
                jsCall("window.Ruina&&window.Ruina.receiveImportedSaves&&window.Ruina.receiveImportedSaves(" + JSONObject.quote(text) + ")");
            } catch (Exception e) {
                Log.w("RuinaHD", "import read failed", e);
                jsCall("window.Ruina&&window.Ruina.onSaveImportResult&&window.Ruina.onSaveImportResult(false,'导入文件读取失败')");
            }
        }
    }

    void dispatchStickKey(String key) {
        keyPress(key);
    }

    private void keyPress(String key) {
        if ("menu".equals(key)) {
            js("(function(){if(window.Ruina&&window.Ruina.setKbnavMode)window.Ruina.setKbnavMode(true);var b=document.getElementById('btn-menu'); if(b)b.click();})()");
            return;
        }
        String safe = key.replace("'", "");
        js("(function(){var e=new KeyboardEvent('keydown',{key:'" + safe +
            "',code:'" + safe + "',bubbles:true,cancelable:true});window.dispatchEvent(e);})()");
    }

    private void js(String code) {
        web.evaluateJavascript(code, null);
    }

    private void js(String code, ValueCallback<String> callback) {
        web.evaluateJavascript(code, callback);
    }

    private void bindDpadButton(TextView btn) {
        btn.setOnTouchListener((v, e) -> handleDpadTouch(v, e));
    }

    private String dpadKeyFor(View v) {
        if (v == dpadUp) return "ArrowUp";
        if (v == dpadLeft) return "ArrowLeft";
        if (v == dpadRight) return "ArrowRight";
        if (v == dpadDown) return "ArrowDown";
        return null;
    }

    private TextView resolveDpadDirectionAt(float rawX, float rawY) {
        TextView[] btns = new TextView[]{dpadUp, dpadLeft, dpadRight, dpadDown};
        TextView best = null;
        float bestDist = Float.MAX_VALUE;
        int[] loc = new int[2];
        int pad = dp(8);
        for (TextView b : btns) {
            if (b == null) continue;
            b.getLocationOnScreen(loc);
            float cx = loc[0] + b.getWidth() / 2f;
            float cy = loc[1] + b.getHeight() / 2f;
            float hw = b.getWidth() / 2f + pad;
            float hh = b.getHeight() / 2f + pad;
            if (rawX >= cx - hw && rawX <= cx + hw && rawY >= cy - hh && rawY <= cy + hh) {
                float dx = rawX - cx, dy = rawY - cy;
                float d = dx * dx + dy * dy;
                if (d < bestDist) { bestDist = d; best = b; }
            }
        }
        return best;
    }

    private void stopDirRunnableOnly() {
        if (dirRepeatRunnable != null) {
            uiHandler.removeCallbacks(dirRepeatRunnable);
            activeRepeats.remove(dirRepeatRunnable);
            dirRepeatRunnable = null;
        }
    }

    private void stopDirRepeat() {
        dirRepeatHeld = false;
        stopDirRunnableOnly();
        if (activeDirBtn != null) {
            activeDirBtn.setPressed(false);
            activeDirBtn.setAlpha(keyAlpha);
            activeDirBtn = null;
        }
        activeDirKey = "";
        lastDirKey = "";
    }

    private void startDirRepeat(TextView button) {
        if (button == null) return;
        String key = dpadKeyFor(button);
        if (key == null) return;
        if (activeDirBtn != null && activeDirBtn != button) {
            activeDirBtn.setPressed(false);
            activeDirBtn.setAlpha(keyAlpha);
        }
        stopDirRunnableOnly();
        activeDirBtn = button;
        activeDirKey = key;
        dirRepeatHeld = true;
        dirRepeatInterval = 120;
        boolean changedDir = !key.equals(lastDirKey);
        lastDirKey = key;
        button.setPressed(true);
        button.setAlpha(keyAlpha * 0.74f);
        if (vibrateKeys && changedDir) button.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
        keyPress(key);
        final Runnable r = new Runnable() {
            @Override public void run() {
                if (!dirRepeatHeld || activeDirBtn == null) {
                    activeRepeats.remove(this);
                    return;
                }
                keyPress(activeDirKey);
                if (vibrateKeys) activeDirBtn.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                if (fastMode == 1) {
                    dirRepeatInterval = Math.max(35, (long) (dirRepeatInterval * 0.82));
                } else {
                    dirRepeatInterval = 120;
                }
                uiHandler.postDelayed(this, dirRepeatInterval);
            }
        };
        dirRepeatRunnable = r;
        activeRepeats.add(r);
        uiHandler.postDelayed(r, 400);
    }

    private boolean handleDpadTouch(View v, android.view.MotionEvent e) {
        if (handleLayoutDrag(v, e, String.valueOf(v.getTag()))) return true;
        int action = e.getActionMasked();
        if (action == android.view.MotionEvent.ACTION_DOWN) {
            TextView target = resolveDpadDirectionAt(e.getRawX(), e.getRawY());
            if (target == null) target = (TextView) v;
            startDirRepeat(target);
            return true;
        }
        if (action == android.view.MotionEvent.ACTION_MOVE) {
            if (dirRepeatHeld) {
                TextView target = resolveDpadDirectionAt(e.getRawX(), e.getRawY());
                if (target != null && target != activeDirBtn) {
                    startDirRepeat(target);
                }
            }
            return true;
        }
        if (action == android.view.MotionEvent.ACTION_UP || action == android.view.MotionEvent.ACTION_CANCEL) {
            stopDirRepeat();
            return true;
        }
        return true;
    }

    private void enableAutoRepeat(TextView button, String key, long delayMs, long intervalMs) {
        final long minIntervalMs = 35;
        final Runnable[] repeater = new Runnable[1];
        final boolean[] held = new boolean[] { false };
        final long[] curInterval = new long[] { intervalMs };
        button.setLongClickable(false);
        button.setOnTouchListener((v, event) -> {
            if (handleLayoutDrag(v, event, key)) return true;
            int action = event.getActionMasked();
            if (action == android.view.MotionEvent.ACTION_DOWN) {
                held[0] = true;
                curInterval[0] = intervalMs;
                v.setPressed(true);
                v.setAlpha(keyAlpha * 0.74f);
                if (vibrateKeys) v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                if (vibrateKeys && !key.equals(lastDirKey)) v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                lastDirKey = key;
                keyPress(key);
                final Runnable r = new Runnable() {
                    @Override public void run() {
                        if (!held[0]) {
                            activeRepeats.remove(this);
                            return;
                        }
                        keyPress(key);
                        if (vibrateKeys) v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                        // 长按加速：逐次递减；关闭：匀速，不再加速
                        if (fastMode == 1) {
                            curInterval[0] = Math.max(minIntervalMs, (long) (curInterval[0] * 0.82));
                        } else {
                            curInterval[0] = intervalMs;
                        }
                        uiHandler.postDelayed(this, curInterval[0]);
                    }
                };
                repeater[0] = r;
                activeRepeats.add(r);
                uiHandler.postDelayed(r, delayMs);
                return true;
            }
            if (action == android.view.MotionEvent.ACTION_UP || action == android.view.MotionEvent.ACTION_CANCEL) {
                held[0] = false;
                v.setPressed(false);
                v.setAlpha(keyAlpha);
                if (repeater[0] != null) {
                    uiHandler.removeCallbacks(repeater[0]);
                    activeRepeats.remove(repeater[0]);
                    repeater[0] = null;
                }
                return true;
            }
            return false;
        });
    }

    private void stopAllRepeats() {
        stopDirRepeat();
        for (Runnable r : new ArrayList<>(activeRepeats)) uiHandler.removeCallbacks(r);
        activeRepeats.clear();
    }

    private int dp(int value) {
        return Math.max(1, Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()) * uiScale));
    }

    private void immersive() {
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override public void onWindowFocusChanged(boolean focus) { super.onWindowFocusChanged(focus); if (focus && web != null) immersive(); }
    @Override public void onBackPressed() { triggerAndroidBack(); }
    @Override protected void onPause() {
        activityResumed = false;
        uiHandler.removeCallbacks(launchUpdateCheckRunnable);
        if (!launchUpdateCheckDone && mainPageLoaded) uiHandler.postDelayed(launchUpdateFallback, 1500);
        uiHandler.removeCallbacks(periodicUpdateCheck);
        stopAllRepeats();
        if (web != null) web.onPause();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        activityResumed = true;
        if (web != null) web.onResume();
        if (!launchUpdateCheckDone) {
            scheduleLaunchUpdateCheck();
        } else {
            uiHandler.removeCallbacks(periodicUpdateCheck);
            uiHandler.postDelayed(periodicUpdateCheck, UPDATE_CHECK_INTERVAL_MS);
        }
    }
    @Override protected void onDestroy() {
        uiHandler.removeCallbacks(pagePoll);
        stopAllRepeats();
        if (web != null) { web.loadUrl("about:blank"); web.destroy(); }
        if (updateReceiver != null) { try { unregisterReceiver(updateReceiver); } catch (Exception e) {} updateReceiver = null; }
        super.onDestroy();
    }
}
