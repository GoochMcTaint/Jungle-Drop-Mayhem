package game.droprumble;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Only in the version from GitHub: the update button in Options. Google Play updates its version itself and allows no other way. */
class Extras {
    private static final String APK = "https://api.github.com/repos/GoochMcTaint/Drop-Rumble-Download/contents/Drop-Rumble.apk";
    private final Activity app;
    private final WebView web;

    Extras(Activity app, WebView web) { this.app = app; this.web = web; web.addJavascriptInterface(this, "DroidUpdate"); }

    @JavascriptInterface public void update() { new Thread() { @Override public void run() { fetch(); } }.start(); }

    // Percent done, 101 once the installer has the file, or -1 and what went wrong.
    private void tell(final int percent, final String error) {
        app.runOnUiThread(new Runnable() { @Override public void run() { web.evaluateJavascript("droidUpdate(" + percent + ",'" + error + "')", null); } });
    }
    // Downloads the newest APK straight into the phone's installer. Android itself refuses one that is damaged or signed by anybody else.
    private void fetch() {
        PackageInstaller installer = app.getPackageManager().getPackageInstaller(); int id = -1;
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
            Intent back = new Intent(app, MainActivity.class).setAction("installed");
            session.commit(PendingIntent.getActivity(app, 0, back, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? 0x02000000 : 0)).getIntentSender()); // FLAG_MUTABLE: the installer adds its answer
            session.close();
        } catch (IOException | RuntimeException e) {
            if (id >= 0) try { installer.abandonSession(id); } catch (RuntimeException x) { /* gone already */ }
            tell(-1, "The download did not finish. Check your internet connection and try again.");
        }
    }
    // The installer's answer: first that it needs to ask the player, then how it went. After an update the app is closed, so only failures get here.
    void onIntent(Intent i) {
        if (!"installed".equals(i.getAction())) return;
        int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) { app.startActivity((Intent) i.getParcelableExtra(Intent.EXTRA_INTENT)); tell(101, ""); }
        else if (status != PackageInstaller.STATUS_SUCCESS) tell(-1, status == PackageInstaller.STATUS_FAILURE_ABORTED ? "The update was not installed." : "Your phone could not install the update.");
    }
}
