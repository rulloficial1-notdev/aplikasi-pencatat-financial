package id.catatanku.app;

import android.app.Notification;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Listener notifikasi bank & e-wallet (opsional, diaktifkan eksplisit oleh user di Pengaturan Android).
 * Menyimpan teks notifikasi transaksi ke SharedPreferences agar bisa direview sebagai draf 1-ketuk di app.
 */
public class CatatankuNotificationListener extends NotificationListenerService {
    private static final String PREFS_NAME = "catatanku_bank_drafts_prefs";
    private static final String KEY_DRAFTS = "pending_drafts_json";
    private static final int MAX_PENDING = 20;

    private static boolean looksLikeTransactionNotification(String pkg, String title, String text) {
        if (pkg == null || pkg.startsWith("com.catatanku.") || "android".equals(pkg) || "com.android.systemui".equals(pkg)) {
            return false;
        }
        String combined = (title + " " + text).toLowerCase(Locale.ROOT);
        if (combined.length() < 12) return false;
        if (combined.contains("otp") || combined.contains("kode rahasia") || combined.contains("verifikasi")) {
            return false;
        }
        boolean hasMoney = combined.contains("rp") || combined.contains("idr");
        boolean hasVerb =
            combined.contains("pembayaran") ||
            combined.contains("qris") ||
            combined.contains("transfer") ||
            combined.contains("masuk") ||
            combined.contains("keluar") ||
            combined.contains("berhasil") ||
            combined.contains("debit") ||
            combined.contains("transaksi") ||
            combined.contains("top up");
        return hasMoney && hasVerb;
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null || sbn.getNotification() == null) return;
        Bundle extras = sbn.getNotification().extras;
        if (extras == null) return;
        CharSequence titleSeq = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence textSeq = extras.getCharSequence(Notification.EXTRA_TEXT);
        CharSequence bigSeq = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);

        String title = titleSeq != null ? titleSeq.toString().trim() : "";
        String body = bigSeq != null ? bigSeq.toString().trim() : (textSeq != null ? textSeq.toString().trim() : "");
        String pkg = sbn.getPackageName() != null ? sbn.getPackageName() : "";
        if (!looksLikeTransactionNotification(pkg, title, body)) {
            return;
        }

        try {
            SharedPreferences prefs = getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_DRAFTS, "[]");
            JSONArray arr = new JSONArray(raw);
            long now = System.currentTimeMillis();

            // Hindari duplikasi notifikasi berulang dalam 10 detik terakhir
            for (int i = Math.max(0, arr.length() - 5); i < arr.length(); i++) {
                JSONObject prev = arr.optJSONObject(i);
                if (prev != null && body.equals(prev.optString("body")) && Math.abs(now - prev.optLong("ts")) < 10_000L) {
                    return;
                }
            }

            JSONObject item = new JSONObject();
            item.put("id", "bk-" + now);
            item.put("title", title);
            item.put("body", body);
            item.put("pkg", pkg);
            item.put("ts", now);
            arr.put(item);

            JSONArray trimmed = new JSONArray();
            int start = Math.max(0, arr.length() - MAX_PENDING);
            for (int i = start; i < arr.length(); i++) {
                trimmed.put(arr.get(i));
            }
            prefs.edit().putString(KEY_DRAFTS, trimmed.toString()).apply();
        } catch (Exception ignored) {
            // Abaikan error penyimpanan lokal
        }
    }

    public static boolean isEnabled(Context context) {
        if (context == null) return false;
        String flat = Settings.Secure.getString(context.getContentResolver(), "enabled_notification_listeners");
        if (flat == null || flat.isEmpty()) return false;
        ComponentName cn = new ComponentName(context, CatatankuNotificationListener.class);
        return flat.contains(cn.flattenToString()) || flat.contains(cn.flattenToShortString());
    }

    public static void openSettings(Context context) {
        if (context == null) return;
        Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(intent);
    }

    public static String consumeDraftsJson(Context context) {
        if (context == null) return "[]";
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_DRAFTS, "[]");
        prefs.edit().putString(KEY_DRAFTS, "[]").apply();
        return raw != null ? raw : "[]";
    }
}
