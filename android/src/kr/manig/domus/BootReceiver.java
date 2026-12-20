package kr.manig.domus;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        if (c.getSharedPreferences("mcc", Context.MODE_PRIVATE).getBoolean("notify", false)) {
            try { NotifyService.start(c); } catch (Exception ignored) {}
        }
    }
}
