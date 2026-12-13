package id.catatanku.app;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

@CapacitorPlugin(name = "CatatankuTts")
public class CatatankuTtsPlugin extends Plugin implements TextToSpeech.OnInitListener {
    public static final String CHANNEL_CUSTOM_AUDIO = "catatanku_custom_audio_v1";
    public static final String CHANNEL_DING_SOUND = "catatanku_ding_sound_v1";
    public static final String CHANNEL_TTS_SILENT = "catatanku_tts_silent";
    public static final String CHANNEL_STANDARD_SOUND = "catatanku_standard_sound";
    public static final String CHANNEL_PUSH_SILENT = "catatanku_push_silent";
    public static final String CHANNEL_UPDATE_PROGRESS = "catatanku_update_progress_v1";

    private TextToSpeech textToSpeech;
    private boolean ttsReady = false;
    private String pendingText = null;
    private float pendingRate = 1.0f;
    private float pendingVolume = 1.0f;
    private String pendingLang = "id-ID";

    public static void createChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || context == null) {
            return;
        }
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) {
            return;
        }

        // 0. Custom bundled audio channel (sound_notifikasi.mp3 in res/raw) - works even when app is closed
        NotificationChannel customAudioChannel = new NotificationChannel(
            CHANNEL_CUSTOM_AUDIO,
            "Suara Custom Catatanku ID",
            NotificationManager.IMPORTANCE_HIGH
        );
        customAudioChannel.setDescription("Notifikasi Catatanku ID dengan suara custom sound_notifikasi.mp3");
        Uri customSoundUri = Uri.parse(
            ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + context.getPackageName() + "/" + R.raw.sound_notifikasi
        );
        AudioAttributes customAudioAttrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        customAudioChannel.setSound(customSoundUri, customAudioAttrs);
        customAudioChannel.enableVibration(true);
        manager.createNotificationChannel(customAudioChannel);

        // 0b. Ding notification channel (ding_notifikasi.mp3 in res/raw) for transactions & inbox/other notifications
        NotificationChannel dingChannel = new NotificationChannel(
            CHANNEL_DING_SOUND,
            "Notifikasi Transaksi & Pesan",
            NotificationManager.IMPORTANCE_HIGH
        );
        dingChannel.setDescription("Suara ding untuk notifikasi transaksi dan pesan masuk Catatanku ID");
        Uri dingSoundUri = Uri.parse(
            ContentResolver.SCHEME_ANDROID_RESOURCE + "://" + context.getPackageName() + "/" + R.raw.ding_notifikasi
        );
        dingChannel.setSound(dingSoundUri, customAudioAttrs);
        dingChannel.enableVibration(true);
        manager.createNotificationChannel(dingChannel);

        // 1. Silent channel for TTS mode (no default Android "ting" sound)
        NotificationChannel ttsChannel = new NotificationChannel(
            CHANNEL_TTS_SILENT,
            "Pengingat Suara Bacaan (TTS)",
            NotificationManager.IMPORTANCE_HIGH
        );
        ttsChannel.setDescription("Notifikasi pengingat Catatanku ID tanpa bunyi ting bawaan agar dibacakan oleh suara TTS");
        ttsChannel.setSound(null, null);
        ttsChannel.enableVibration(true);
        manager.createNotificationChannel(ttsChannel);

        // 2. Standard sound channel for users who prefer standard notification tone
        NotificationChannel standardChannel = new NotificationChannel(
            CHANNEL_STANDARD_SOUND,
            "Pengingat Suara Standar",
            NotificationManager.IMPORTANCE_HIGH
        );
        standardChannel.setDescription("Notifikasi pengingat Catatanku ID dengan suara notifikasi standar");
        Uri defaultSound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        AudioAttributes audioAttrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        standardChannel.setSound(defaultSound, audioAttrs);
        standardChannel.enableVibration(true);
        manager.createNotificationChannel(standardChannel);

        // 3. Silent push channel for incoming push notifications when TTS mode is active
        NotificationChannel pushSilentChannel = new NotificationChannel(
            CHANNEL_PUSH_SILENT,
            "Notifikasi Push (Mode TTS)",
            NotificationManager.IMPORTANCE_HIGH
        );
        pushSilentChannel.setDescription("Notifikasi push Catatanku ID tanpa bunyi ting bawaan");
        pushSilentChannel.setSound(null, null);
        pushSilentChannel.enableVibration(true);
        manager.createNotificationChannel(pushSilentChannel);

        // 4. Silent progress channel for background APK update downloads
        NotificationChannel updateChannel = new NotificationChannel(
            CHANNEL_UPDATE_PROGRESS,
            "Progres Unduhan Update",
            NotificationManager.IMPORTANCE_LOW
        );
        updateChannel.setDescription("Menampilkan progres pengunduhan pembaruan APK Catatanku ID");
        updateChannel.setSound(null, null);
        updateChannel.enableVibration(false);
        manager.createNotificationChannel(updateChannel);
    }

    @Override
    public void load() {
        createChannels(getContext());
        ensureTtsInitialized();
    }

    private void ensureTtsInitialized() {
        if (textToSpeech == null && getContext() != null) {
            textToSpeech = new TextToSpeech(getContext().getApplicationContext(), this);
        }
    }

    @Override
    public void onInit(int status) {
        if (status == TextToSpeech.SUCCESS && textToSpeech != null) {
            ttsReady = true;
            configureLanguage(pendingLang);
            if (pendingText != null && !pendingText.isEmpty()) {
                String textToSpeak = pendingText;
                float rate = pendingRate;
                float volume = pendingVolume;
                String lang = pendingLang;
                pendingText = null;
                speakInternal(textToSpeak, rate, volume, lang);
            }
        } else {
            ttsReady = false;
        }
    }

    private void configureLanguage(String langTag) {
        if (textToSpeech == null) return;
        Locale locale = (langTag != null && !langTag.isEmpty())
            ? Locale.forLanguageTag(langTag)
            : new Locale("id", "ID");
        int result = textToSpeech.setLanguage(locale);
        if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
            textToSpeech.setLanguage(new Locale("id", "ID"));
        }
    }

    private void speakInternal(String text, float rate, float volume, String lang) {
        if (textToSpeech == null || !ttsReady || text == null || text.trim().isEmpty()) {
            return;
        }
        configureLanguage(lang);
        float clampedRate = Math.max(0.5f, Math.min(2.0f, rate));
        float clampedVolume = Math.max(0.0f, Math.min(1.0f, volume));
        textToSpeech.setSpeechRate(clampedRate);
        textToSpeech.stop();

        Bundle params = new Bundle();
        params.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, clampedVolume);
        textToSpeech.speak(
            text.trim(),
            TextToSpeech.QUEUE_FLUSH,
            params,
            "catatanku_tts_" + System.currentTimeMillis()
        );
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        Float rateObj = call.getFloat("rate", 1.0f);
        Float volumeObj = call.getFloat("volume", 1.0f);
        String lang = call.getString("lang", "id-ID");

        float rate = rateObj != null ? rateObj : 1.0f;
        float volume = volumeObj != null ? volumeObj : 1.0f;

        if (text == null || text.trim().isEmpty()) {
            JSObject ret = new JSObject();
            ret.put("spoken", false);
            call.resolve(ret);
            return;
        }

        ensureTtsInitialized();
        if (ttsReady) {
            speakInternal(text, rate, volume, lang);
        } else {
            pendingText = text;
            pendingRate = rate;
            pendingVolume = volume;
            pendingLang = lang;
        }

        JSObject ret = new JSObject();
        ret.put("spoken", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        pendingText = null;
        if (textToSpeech != null) {
            textToSpeech.stop();
        }
        JSObject ret = new JSObject();
        ret.put("stopped", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void ensureNotificationChannels(PluginCall call) {
        createChannels(getContext());
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void getNotificationDiagnostics(PluginCall call) {
        Context ctx = getContext();
        JSObject ret = new JSObject();
        ret.put("sdkInt", Build.VERSION.SDK_INT);

        boolean notificationsEnabled = ctx != null && NotificationManagerCompat.from(ctx).areNotificationsEnabled();
        ret.put("notificationsEnabled", notificationsEnabled);

        boolean canScheduleExactAlarms = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && ctx != null) {
            AlarmManager alarmManager = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            canScheduleExactAlarms = alarmManager != null && alarmManager.canScheduleExactAlarms();
        }
        ret.put("canScheduleExactAlarms", canScheduleExactAlarms);

        boolean ignoringBatteryOptimizations = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && ctx != null) {
            PowerManager powerManager = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            ignoringBatteryOptimizations =
                powerManager != null && powerManager.isIgnoringBatteryOptimizations(ctx.getPackageName());
        }
        ret.put("ignoringBatteryOptimizations", ignoringBatteryOptimizations);
        call.resolve(ret);
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve(new JSObject().put("opened", false));
            return;
        }
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                intent.setData(Uri.parse("package:" + ctx.getPackageName()));
            } else {
                intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.parse("package:" + ctx.getPackageName()));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            call.resolve(new JSObject().put("opened", true));
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                fallback.setData(Uri.parse("package:" + ctx.getPackageName()));
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
                call.resolve(new JSObject().put("opened", true));
            } catch (Exception ignored) {
                call.resolve(new JSObject().put("opened", false));
            }
        }
    }

    @PluginMethod
    public void openBatteryOptimizationSettings(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve(new JSObject().put("opened", false));
            return;
        }
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            } else {
                intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.parse("package:" + ctx.getPackageName()));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            call.resolve(new JSObject().put("opened", true));
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                fallback.setData(Uri.parse("package:" + ctx.getPackageName()));
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
                call.resolve(new JSObject().put("opened", true));
            } catch (Exception ignored) {
                call.resolve(new JSObject().put("opened", false));
            }
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (textToSpeech != null) {
            textToSpeech.stop();
            textToSpeech.shutdown();
            textToSpeech = null;
        }
        ttsReady = false;
        super.handleOnDestroy();
    }
}
