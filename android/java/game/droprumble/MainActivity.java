package game.droprumble;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.SystemClock;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Collections;
import java.util.List;

/** The whole game is one page in assets. This shows it full screen, below any camera cutout, and passes on the back button. */
public class MainActivity extends Activity {
    private static final String APK = "https://api.github.com/repos/GoochMcTaint/Drop-Rumble-Download/contents/Drop-Rumble.apk";
    private static final int PING = 4000, LOST = 12000; // milliseconds between looks at the page, and without an answer before it counts as locked up
    private WebView web;
    private final Handler clock = new Handler();
    private volatile String doing = "";
    private long heard;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this) {
            // The outer columns reach the edge of the screen: a drag there is not the back gesture. By name, for old platforms.
            @Override protected void onLayout(boolean changed, int l, int t, int r, int b) {
                super.onLayout(changed, l, t, r, b);
                if (Build.VERSION.SDK_INT >= 29) try {
                    View.class.getMethod("setSystemGestureExclusionRects", List.class).invoke(this, Collections.singletonList(new Rect(0, 0, r - l, b - t)));
                } catch (ReflectiveOperationException e) { /* the gesture stays */ }
            }
        };
        web.setBackgroundColor(0xff1a1238);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // progress is kept in localStorage
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true); // follow the page's viewport tag, as a browser does
        s.setTextZoom(100); // the layout is fitted to the screen already
        web.addJavascriptInterface(new Bridge(), "Droid"); // the page is the one in assets, and nothing else is ever loaded
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
    @Override protected void onPause() { clock.removeCallbacks(ping); web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); heard = SystemClock.uptimeMillis(); clock.postDelayed(ping, PING); }

    // A page that locks up never comes back by itself. If it stops answering, start the app again and tell the page what it was doing.
    private final Runnable ping = new Runnable() {
        @Override public void run() {
            if (SystemClock.uptimeMillis() - heard > LOST) {
                getPreferences(MODE_PRIVATE).edit().putString("stuck", doing).commit();
                startActivity(new Intent(MainActivity.this, Restart.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK).putExtra("pid", android.os.Process.myPid()));
                return;
            }
            web.evaluateJavascript("1", new ValueCallback<String>() { @Override public void onReceiveValue(String v) { heard = SystemClock.uptimeMillis(); } });
            clock.postDelayed(this, PING);
        }
    };

    /** What the page can call, as Droid. */
    private class Bridge {
        @JavascriptInterface public void doing(String what) { doing = what; }
        @JavascriptInterface public String stuck() {
            String s = getPreferences(MODE_PRIVATE).getString("stuck", ""); getPreferences(MODE_PRIVATE).edit().remove("stuck").apply(); return s;
        }
        @JavascriptInterface public void exit() { runOnUiThread(new Runnable() { @Override public void run() { finishAndRemoveTask(); } }); }
        @JavascriptInterface public void update() { new Thread() { @Override public void run() { fetch(); } }.start(); }
    }

    // Percent done, 101 once the installer has the file, or -1 and what went wrong.
    private void tell(final int percent, final String error) {
        runOnUiThread(new Runnable() { @Override public void run() { web.evaluateJavascript("droidUpdate(" + percent + ",'" + error + "')", null); } });
    }
    // Downloads the newest APK straight into the phone's installer. Android itself refuses one that is damaged or signed by anybody else.
    private void fetch() {
        PackageInstaller installer = getPackageManager().getPackageInstaller(); int id = -1;
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(APK).openConnection();
            c.setRequestProperty("Accept", "application/vnd.github.raw+json"); c.setConnectTimeout(15000); c.setReadTimeout(30000);
            if (c.getResponseCode() != 200) { tell(-1, "GitHub is not answering right now. Try again later."); return; }
            id = installer.createSession(new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL));
            PackageInstaller.Session session = installer.openSession(id);
            long size = c.getContentLength(), got = 0; int shown = -1; byte[] part = new byte[16384];
            InputStream in = c.getInputStream(); OutputStream out = session.openWrite("game", 0, -1);
            for (int n; (n = in.read(part)) > 0; ) {
                out.write(part, 0, n); got += n; int p = size > 0 ? (int) (got * 100 / size) : 0;
                if (p != shown) tell(shown = p, "");
            }
            session.fsync(out); out.close(); in.close();
            Intent back = new Intent(this, MainActivity.class).setAction("installed");
            session.commit(PendingIntent.getActivity(this, 0, back, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? 0x02000000 : 0)).getIntentSender()); // FLAG_MUTABLE: the installer adds its answer
            session.close();
        } catch (IOException | RuntimeException e) {
            if (id >= 0) try { installer.abandonSession(id); } catch (RuntimeException x) { /* gone already */ }
            tell(-1, "The download did not finish. Check your internet connection and try again.");
        }
    }
    // The installer's answer: first that it needs to ask the player, then how it went. After an update the app is closed, so only failures get here.
    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i); if (!"installed".equals(i.getAction())) return;
        int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) { startActivity((Intent) i.getParcelableExtra(Intent.EXTRA_INTENT)); tell(101, ""); }
        else if (status != PackageInstaller.STATUS_SUCCESS) tell(-1, status == PackageInstaller.STATUS_FAILURE_ABORTED ? "The update was not installed." : "Your phone could not install the update.");
    }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    @Override public void onBackPressed() {
        web.evaluateJavascript("globalThis.goBack ? goBack() : false", new ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) { if (!"true".equals(handled)) moveTaskToBack(true); }
        });
    }
}
