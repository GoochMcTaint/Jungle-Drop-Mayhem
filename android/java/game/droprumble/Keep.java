package game.droprumble;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;

/** Runs while the player is in a lobby. Without it Android freezes the app soon after it is minimized, and the lobby closes. */
public class Keep extends Service {
    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent i, int flags, int id) {
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("lobby", "Open lobby", NotificationManager.IMPORTANCE_LOW));
            b = new Notification.Builder(this, "lobby");
        } else b = new Notification.Builder(this);
        Intent back = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        b.setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("Your lobby is still open").setContentText("Tap to go back to the game").setOngoing(true)
            .setContentIntent(PendingIntent.getActivity(this, 1, back, PendingIntent.FLAG_IMMUTABLE));
        try { startForeground(1, b.build()); } catch (RuntimeException e) { stopSelf(); } // refused: then the lobby lasts as long as Android lets it
        return START_NOT_STICKY;
    }

    @Override public void onTaskRemoved(Intent i) { stopSelf(); } // the app was swiped away
}
