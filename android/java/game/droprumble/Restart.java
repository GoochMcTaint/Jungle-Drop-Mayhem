package game.droprumble;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.os.Process;

/** Closes a game that has locked up and opens it again. It has a process of its own, because the game's is the one that has to go. */
public class Restart extends Activity {
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        Process.killProcess(getIntent().getIntExtra("pid", 0));
        startActivity(Intent.makeRestartActivityTask(new ComponentName(this, MainActivity.class)));
        finish(); System.exit(0);
    }
}
