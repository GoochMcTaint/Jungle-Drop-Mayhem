package game.droprumble;

import android.app.Activity;
import android.content.Intent;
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
import java.util.Collections;
import java.util.List;

/** The whole game is one page in assets. This shows it full screen, below any camera cutout, and passes on the back button. */
public class MainActivity extends Activity {
    private static final int PING = 4000, LOST = 12000; // milliseconds between looks at the page, and without an answer before it counts as locked up
    private WebView web;
    private Extras extras; // what only one of the two versions has: updates in the one from GitHub, ads in the one on Google Play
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
        extras = new Extras(this, web);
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
        // In a lobby, or no longer. Only the version from GitHub declares the service: elsewhere this does nothing.
        @JavascriptInterface public void lobby(final boolean open) {
            runOnUiThread(new Runnable() { @Override public void run() {
                Intent keep = new Intent(MainActivity.this, Keep.class);
                try { if (open) startService(keep); else stopService(keep); } catch (RuntimeException e) { /* in the background already */ }
            } });
        }
        @JavascriptInterface public void exit() { runOnUiThread(new Runnable() { @Override public void run() { finishAndRemoveTask(); } }); }
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); extras.onIntent(i); }
    @Override protected void onDestroy() { stopService(new Intent(this, Keep.class)); web.destroy(); super.onDestroy(); }

    @Override public void onBackPressed() {
        web.evaluateJavascript("globalThis.goBack ? goBack() : false", new ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) { if (!"true".equals(handled)) moveTaskToBack(true); }
        });
    }
}
