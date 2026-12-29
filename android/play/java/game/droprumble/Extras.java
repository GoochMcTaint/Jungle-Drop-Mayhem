package game.droprumble;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.DisplayCutout;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.RequestConfiguration;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

/** Only in the Google Play version: full-screen ads. When one may show is up to the page, see src/client/ads.js. */
class Extras {
    private static final long OLD = 55 * 60000, RETRY = 60000; // an ad is good for an hour. After a failure, wait a minute
    private final Activity app;
    private final WebView web;
    private final Handler clock = new Handler(Looper.getMainLooper());
    private final ConsentInformation consent;
    private volatile InterstitialAd ad;
    private volatile long loaded;
    private boolean started;

    Extras(final Activity app, WebView web) {
        this.app = app; this.web = web; web.addJavascriptInterface(this, "DroidAds");
        // From Android 15 on, an app is drawn under the camera cutout too. Keep the game below it.
        if (Build.VERSION.SDK_INT >= 35) ((View) web.getParent()).setOnApplyWindowInsetsListener((v, insets) -> {
            DisplayCutout c = insets.getDisplayCutout();
            v.setBackgroundColor(0xff1a1238);
            if (c == null) v.setPadding(0, 0, 0, 0); else v.setPadding(c.getSafeInsetLeft(), c.getSafeInsetTop(), c.getSafeInsetRight(), c.getSafeInsetBottom());
            return insets;
        });
        // Where the law asks for it, the player is asked about ads first. Google's form decides where that is.
        consent = UserMessagingPlatform.getConsentInformation(app);
        consent.requestConsentInfoUpdate(app, new ConsentRequestParameters.Builder().build(),
            () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(app, e -> start()), e -> start());
        start(); // answered on an earlier day
    }
    private void start() {
        if (started || !consent.canRequestAds()) return;
        started = true;
        MobileAds.setRequestConfiguration(new RequestConfiguration.Builder().setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_PG).build());
        new Thread(() -> MobileAds.initialize(app, s -> app.runOnUiThread(this::load))).start();
    }
    private void load() {
        ad = null;
        InterstitialAd.load(app, BuildConfig.INTERSTITIAL, new AdRequest.Builder().build(), new InterstitialAdLoadCallback() {
            @Override public void onAdLoaded(InterstitialAd a) { ad = a; loaded = SystemClock.elapsedRealtime(); }
            @Override public void onAdFailedToLoad(LoadAdError e) { clock.postDelayed(Extras.this::load, RETRY); }
        });
    }
    private void done(boolean shown) { web.evaluateJavascript("adDone(" + shown + ")", null); }

    @JavascriptInterface public boolean ready() {
        if (ad == null) return false;
        if (SystemClock.elapsedRealtime() - loaded < OLD) return true;
        ad = null; app.runOnUiThread(this::load); return false;
    }
    @JavascriptInterface public void show() {
        app.runOnUiThread(() -> {
            InterstitialAd a = ad; if (a == null) { done(false); return; }
            a.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override public void onAdDismissedFullScreenContent() { load(); done(true); }
                @Override public void onAdFailedToShowFullScreenContent(AdError e) { load(); done(false); }
            });
            a.show(app);
        });
    }
    // The player can change their answer about ads at any time, where they were asked.
    @JavascriptInterface public boolean asks() { return consent.getPrivacyOptionsRequirementStatus() == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED; }
    @JavascriptInterface public void choices() { app.runOnUiThread(() -> UserMessagingPlatform.showPrivacyOptionsForm(app, e -> { })); }
    @JavascriptInterface public void open(String url) { if (url.startsWith("https://")) app.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }

    void onIntent(Intent i) { }
}
