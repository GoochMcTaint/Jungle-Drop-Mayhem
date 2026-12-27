package game.droprumble;

import android.app.Activity;
import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;
import java.util.Collections;
import java.util.List;

/** The whole game is one page in assets. This shows it full screen, below any camera cutout, and passes on the back button. */
public class MainActivity extends Activity {
    private WebView web;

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
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    @Override public void onBackPressed() {
        web.evaluateJavascript("globalThis.goBack ? goBack() : false", new ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) { if (!"true".equals(handled)) moveTaskToBack(true); }
        });
    }
}
