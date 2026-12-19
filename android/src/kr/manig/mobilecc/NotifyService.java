package kr.manig.mobilecc;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

/** Keeps an SSE connection to /api/events and turns Claude hook events into notifications. */
public class NotifyService extends Service {
    static final String CH_STATUS = "status";
    static final String CH_ALERT = "alerts";
    static final String ACTION_STOP = "kr.manig.mobilecc.STOP";
    static final int ID_STATUS = 1;

    /** True while MainActivity is on screen: skip alerts you'd see anyway. */
    static volatile boolean appVisible = false;

    volatile boolean running;
    volatile HttpURLConnection conn;
    Thread worker;
    long lastId = 0;
    boolean connected = false;

    static void start(Context c) {
        c.getSharedPreferences("mcc", MODE_PRIVATE).edit().putBoolean("notify", true).apply();
        c.startForegroundService(new Intent(c, NotifyService.class));
    }

    @Override
    public IBinder onBind(Intent i) { return null; }

    @Override
    public void onCreate() {
        super.onCreate();
        NotificationManager nm = getSystemService(NotificationManager.class);
        NotificationChannel st = new NotificationChannel(CH_STATUS, "연결 상태", NotificationManager.IMPORTANCE_MIN);
        st.setShowBadge(false);
        nm.createNotificationChannel(st);
        NotificationChannel al = new NotificationChannel(CH_ALERT, "세션 알림", NotificationManager.IMPORTANCE_HIGH);
        al.enableVibration(true);
        nm.createNotificationChannel(al);
        lastId = getSharedPreferences("mcc", MODE_PRIVATE).getLong("lastId", 0);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            getSharedPreferences("mcc", MODE_PRIVATE).edit().putBoolean("notify", false).apply();
            stopSelf();
            return START_NOT_STICKY;
        }
        Notification n = statusNotification("연결 중…");
        if (Build.VERSION.SDK_INT >= 34)
            startForeground(ID_STATUS, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else
            startForeground(ID_STATUS, n);
        if (worker == null) {
            running = true;
            worker = new Thread(this::loop, "mcc-sse");
            worker.start();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        HttpURLConnection c = conn;
        if (c != null) c.disconnect();
        if (worker != null) worker.interrupt();
        super.onDestroy();
    }

    void loop() {
        PowerManager pm = getSystemService(PowerManager.class);
        long backoff = 2000;
        while (running) {
            try {
                listen();
                backoff = 2000;
            } catch (Exception e) {
                // network gone, Tailscale off, server restarting...
            }
            if (!running) break;
            setStatus(false);
            try { Thread.sleep(backoff); } catch (InterruptedException e) { break; }
            backoff = Math.min(backoff * 2, pm.isInteractive() ? 15000 : 60000);
        }
    }

    void listen() throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(MainActivity.BASE + "/api/events").openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(60000);  // server pings every 20s
        c.setRequestProperty("Accept", "text/event-stream");
        if (lastId > 0) c.setRequestProperty("Last-Event-ID", Long.toString(lastId));
        conn = c;
        try {
            if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
            setStatus(true);
            BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"));
            StringBuilder data = new StringBuilder();
            String line;
            while (running && (line = r.readLine()) != null) {
                if (line.isEmpty()) {
                    if (data.length() > 0) handle(data.toString());
                    data.setLength(0);
                } else if (line.startsWith("data:")) {
                    data.append(line.substring(5).trim());
                }
            }
        } finally {
            c.disconnect();
            conn = null;
        }
    }

    void handle(String json) {
        try {
            JSONObject ev = new JSONObject(json);
            long id = ev.optLong("id");
            if (id < lastId) lastId = 0;  // server restarted
            lastId = id;
            getSharedPreferences("mcc", MODE_PRIVATE).edit().putLong("lastId", lastId).apply();
            if (appVisible) return;
            String session = ev.optString("session");
            boolean perm = "permission".equals(ev.optString("kind"));
            String title = perm ? session + " · 승인 필요" : session + " · 작업 완료";
            String text = ev.optString("message");
            if (text.isEmpty()) text = perm ? "Claude가 권한 승인을 기다리고 있어요" : "Claude가 입력을 기다리고 있어요";

            Intent open = new Intent(this, MainActivity.class)
                    .setAction("open:" + session)
                    .putExtra("session", session)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent pi = PendingIntent.getActivity(this, session.hashCode(), open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification n = new Notification.Builder(this, CH_ALERT)
                    .setSmallIcon(android.R.drawable.stat_notify_chat)
                    .setContentTitle(title)
                    .setContentText(text)
                    .setStyle(new Notification.BigTextStyle().bigText(text))
                    .setContentIntent(pi)
                    .setAutoCancel(true)
                    .setCategory(Notification.CATEGORY_MESSAGE)
                    .build();
            // one notification per session; a newer event replaces the older one
            getSystemService(NotificationManager.class).notify("s:" + session, 2, n);
        } catch (Exception ignored) {}
    }

    void setStatus(boolean ok) {
        if (ok == connected) return;
        connected = ok;
        getSystemService(NotificationManager.class)
                .notify(ID_STATUS, statusNotification(ok ? "세션 알림 대기 중" : "연결 끊김 · 재시도 중"));
    }

    Notification statusNotification(String text) {
        PendingIntent open = PendingIntent.getActivity(this, 0,
                new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stop = PendingIntent.getService(this, 1,
                new Intent(this, NotifyService.class).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, CH_STATUS)
                .setSmallIcon(android.R.drawable.stat_notify_sync_noanim)
                .setContentTitle("Domus")
                .setContentText(text)
                .setContentIntent(open)
                .setOngoing(true)
                .addAction(new Notification.Action.Builder(null, "알림 끄기", stop).build())
                .build();
    }
}
