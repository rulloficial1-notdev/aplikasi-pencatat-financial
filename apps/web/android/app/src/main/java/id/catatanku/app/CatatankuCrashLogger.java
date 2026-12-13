package id.catatanku.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import java.io.PrintWriter;
import java.io.StringWriter;
import org.json.JSONObject;

/**
 * Penangkap crash uncaught exception native Android.
 * Menyimpan detail crash terakhir ke SharedPreferences agar bisa dikirim ke log admin
 * saat pengguna membuka kembali aplikasi.
 */
public final class CatatankuCrashLogger {
    private static final String PREFS_NAME = "catatanku_crash_prefs";
    private static final String KEY_LAST_CRASH = "last_crash_json";
    private static volatile boolean installed = false;

    private CatatankuCrashLogger() {}

    public static void install(final Context context) {
        if (installed || context == null) return;
        installed = true;
        final Context appCtx = context.getApplicationContext();
        final Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();

        Thread.setDefaultUncaughtExceptionHandler((thread, throwable) -> {
            try {
                StringWriter sw = new StringWriter();
                throwable.printStackTrace(new PrintWriter(sw));
                String stack = sw.toString();
                if (stack.length() > 900) {
                    stack = stack.substring(0, 900);
                }
                JSONObject obj = new JSONObject();
                obj.put("message", throwable.getClass().getSimpleName() + ": " + String.valueOf(throwable.getMessage()));
                obj.put("stack", stack);
                obj.put("thread", thread != null ? thread.getName() : "unknown");
                obj.put("device", Build.MANUFACTURER + " " + Build.MODEL + " (SDK " + Build.VERSION.SDK_INT + ")");
                obj.put("ts", System.currentTimeMillis());

                SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                prefs.edit().putString(KEY_LAST_CRASH, obj.toString()).commit();
            } catch (Exception ignored) {
                // Abaikan error saat logging crash
            }
            if (previous != null) {
                previous.uncaughtException(thread, throwable);
            }
        });
    }

    public static String consumeLastCrashJson(Context context) {
        if (context == null) return "";
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_LAST_CRASH, "");
        if (raw != null && !raw.isEmpty()) {
            prefs.edit().remove(KEY_LAST_CRASH).apply();
            return raw;
        }
        return "";
    }
}
