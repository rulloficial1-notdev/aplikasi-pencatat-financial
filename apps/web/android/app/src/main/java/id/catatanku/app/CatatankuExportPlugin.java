package id.catatanku.app;

import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import androidx.core.app.NotificationCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "CatatankuExport")
public class CatatankuExportPlugin extends Plugin {
    private static final int UPDATE_NOTIFICATION_ID = 950;
    private static final String APK_MIME_TYPE = "application/vnd.android.package-archive";

    private final ExecutorService downloadExecutor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean cancelRequested = new AtomicBoolean(false);
    private final AtomicBoolean downloadRunning = new AtomicBoolean(false);
    private volatile String lastDownloadedApkPath = null;

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        try {
            Context ctx = getContext();
            PackageInfo info = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            long versionCode =
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? info.getLongVersionCode()
                    : info.versionCode;
            String versionName = info.versionName != null ? info.versionName : "2.0.5";

            JSObject ret = new JSObject();
            ret.put("versionName", versionName);
            ret.put("versionCode", versionCode);
            call.resolve(ret);
        } catch (Exception err) {
            JSObject ret = new JSObject();
            ret.put("versionName", "2.0.5");
            ret.put("versionCode", 7);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void saveToDownloads(PluginCall call) {
        String fileName = call.getString("fileName", "");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        String base64Data = call.getString("base64Data", "");

        if (fileName == null || fileName.trim().isEmpty() || base64Data == null || base64Data.isEmpty()) {
            call.reject("Nama file atau isi ekspor kosong.");
            return;
        }

        byte[] bytes;
        try {
            bytes = Base64.decode(base64Data, Base64.DEFAULT);
        } catch (IllegalArgumentException err) {
            call.reject("Data file ekspor tidak valid.", err);
            return;
        }

        try {
            String uriStr = writeBytesToPublicDownloads(getContext(), fileName, mimeType, bytes);
            JSObject ret = new JSObject();
            ret.put("saved", true);
            ret.put("uri", uriStr);
            ret.put("displayPath", "Download/" + fileName);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("Gagal menyimpan file ke folder Download: " + err.getMessage(), err);
        }
    }

    @PluginMethod
    public void cancelApkDownload(PluginCall call) {
        cancelRequested.set(true);
        JSObject ret = new JSObject();
        ret.put("cancelling", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void installLastApk(PluginCall call) {
        String customPath = call.getString("localPath", lastDownloadedApkPath);
        if (customPath == null || customPath.trim().isEmpty()) {
            call.reject("File APK unduhan tidak ditemukan.");
            return;
        }
        File apkFile = new File(customPath);
        if (!apkFile.exists()) {
            call.reject("File APK tidak tersedia di penyimpanan perangkat.");
            return;
        }
        try {
            boolean launched = launchApkInstaller(getContext(), apkFile);
            JSObject ret = new JSObject();
            ret.put("launched", launched);
            ret.put("needsInstallPermission", !launched);
            call.resolve(ret);
        } catch (Exception err) {
            call.reject("Gagal membuka installer APK: " + err.getMessage(), err);
        }
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        String urlStr = call.getString("url", "");
        String fileName = call.getString("fileName", "catatanku-id-update.apk");
        String versionLabel = call.getString("versionName", "baru");

        if (urlStr == null || urlStr.trim().isEmpty()) {
            call.reject("URL unduhan APK tidak valid.");
            return;
        }
        if (!downloadRunning.compareAndSet(false, true)) {
            call.reject("Unduhan pembaruan sedang berjalan di latar belakang.");
            return;
        }

        cancelRequested.set(false);
        Context appContext = getContext().getApplicationContext();
        CatatankuTtsPlugin.createChannels(appContext);

        JSObject started = new JSObject();
        started.put("started", true);
        started.put("fileName", fileName);
        call.resolve(started);

        downloadExecutor.execute(() -> {
            File cacheDir = new File(appContext.getCacheDir(), "updates");
            if (!cacheDir.exists()) {
                //noinspection ResultOfMethodCallIgnored
                cacheDir.mkdirs();
            }
            File localApkFile = new File(cacheDir, fileName);
            HttpURLConnection conn = null;

            try {
                showProgressNotification(
                    appContext,
                    "Mengunduh Catatanku ID v" + versionLabel,
                    "Menyiapkan unduhan (0%)",
                    0,
                    true
                );
                emitDownloadEvent("downloading", 0, 0, 0, "Download/" + fileName, null, null);

                conn = openFollowingRedirects(urlStr, 5);
                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    throw new Exception("Server mengembalikan kode HTTP " + status);
                }

                long totalBytes = conn.getContentLengthLong();
                long downloadedBytes = 0;
                int lastReportedPercent = -1;
                long lastNotifyTime = 0;

                try (
                    InputStream in = conn.getInputStream();
                    FileOutputStream out = new FileOutputStream(localApkFile)
                ) {
                    byte[] buffer = new byte[16 * 1024];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (cancelRequested.get()) {
                            throw new InterruptedException("Unduhan dibatalkan oleh pengguna.");
                        }
                        out.write(buffer, 0, read);
                        downloadedBytes += read;

                        int percent = totalBytes > 0
                            ? (int) Math.min(100, (downloadedBytes * 100L) / totalBytes)
                            : -1;
                        long now = System.currentTimeMillis();
                        boolean shouldUpdate =
                            (percent >= 0 && percent != lastReportedPercent && (percent - lastReportedPercent >= 2 || now - lastNotifyTime >= 450))
                                || (percent < 0 && now - lastNotifyTime >= 600);

                        if (shouldUpdate) {
                            lastReportedPercent = percent;
                            lastNotifyTime = now;
                            int shownPct = Math.max(0, percent);
                            String progressText = totalBytes > 0
                                ? "Progres unduhan: " + shownPct + "%"
                                : "Mengunduh... (" + (downloadedBytes / 1024) + " KB)";
                            showProgressNotification(
                                appContext,
                                "Mengunduh Catatanku ID v" + versionLabel,
                                progressText,
                                shownPct,
                                totalBytes <= 0
                            );
                            emitDownloadEvent(
                                "downloading",
                                shownPct,
                                downloadedBytes,
                                Math.max(0, totalBytes),
                                "Download/" + fileName,
                                null,
                                null
                            );
                        }
                    }
                    out.flush();
                }

                // Best-effort copy of completed APK to public Download/ folder (never block install from cacheDir)
                boolean copiedToDownloads = false;
                try {
                    copyFileToPublicDownloads(appContext, localApkFile, fileName, APK_MIME_TYPE);
                    copiedToDownloads = true;
                } catch (Exception ignored) {
                    // APK remains safely available in app cacheDir for FileProvider installer
                }
                lastDownloadedApkPath = localApkFile.getAbsolutePath();
                String savedLocation = copiedToDownloads ? "Download/" + fileName : "Penyimpanan aplikasi";

                showCompletedNotification(
                    appContext,
                    localApkFile,
                    "Unduhan Selesai — Ketuk untuk Memasang",
                    copiedToDownloads ? fileName + " tersimpan di Download/" : fileName + " siap dipasang"
                );

                emitDownloadEvent(
                    "completed",
                    100,
                    downloadedBytes,
                    totalBytes > 0 ? totalBytes : downloadedBytes,
                    savedLocation,
                    localApkFile.getAbsolutePath(),
                    null
                );

                // Trigger APK installation automatically on main UI
                if (getActivity() != null) {
                    getActivity().runOnUiThread(() -> {
                        try {
                            launchApkInstaller(getContext(), localApkFile);
                        } catch (Exception ignored) {
                            // User can still tap the completed notification
                        }
                    });
                }
            } catch (InterruptedException cancelled) {
                //noinspection ResultOfMethodCallIgnored
                localApkFile.delete();
                cancelProgressNotification(appContext);
                emitDownloadEvent("cancelled", 0, 0, 0, "Download/" + fileName, null, "Unduhan dibatalkan.");
            } catch (Exception err) {
                //noinspection ResultOfMethodCallIgnored
                localApkFile.delete();
                String msg = err.getMessage() != null ? err.getMessage() : "Gagal mengunduh file APK.";
                showErrorNotification(appContext, "Unduhan Pembaruan Gagal", msg);
                emitDownloadEvent("error", 0, 0, 0, "Download/" + fileName, null, msg);
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
                downloadRunning.set(false);
                cancelRequested.set(false);
            }
        });
    }

    private HttpURLConnection openFollowingRedirects(String urlStr, int maxRedirects) throws Exception {
        String current = urlStr;
        for (int i = 0; i <= maxRedirects; i++) {
            HttpURLConnection conn = (HttpURLConnection) new URL(current).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", "CatatankuID-Android");
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                || code == HttpURLConnection.HTTP_MOVED_TEMP
                || code == HttpURLConnection.HTTP_SEE_OTHER
                || code == 307
                || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.isEmpty()) {
                    throw new Exception("Redirect URL unduhan kosong.");
                }
                current = new URL(new URL(current), loc).toString();
                continue;
            }
            return conn;
        }
        throw new Exception("Terlalu banyak pengalihan URL saat mengunduh APK.");
    }

    private void emitDownloadEvent(
        String status,
        int percent,
        long downloadedBytes,
        long totalBytes,
        String displayPath,
        String localPath,
        String error
    ) {
        JSObject data = new JSObject();
        data.put("status", status);
        data.put("percent", percent);
        data.put("downloadedBytes", downloadedBytes);
        data.put("totalBytes", totalBytes);
        data.put("displayPath", displayPath);
        if (localPath != null) data.put("localPath", localPath);
        if (error != null) data.put("error", error);
        notifyListeners("updateDownloadProgress", data);
    }

    private String writeBytesToPublicDownloads(
        Context ctx,
        String fileName,
        String mimeType,
        byte[] bytes
    ) throws Exception {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver resolver = ctx.getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
            values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
            values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            values.put(MediaStore.Downloads.IS_PENDING, 1);

            Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) {
                throw new Exception("Gagal membuat file di folder Download.");
            }
            try (OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) {
                    resolver.delete(uri, null, null);
                    throw new Exception("Gagal membuka stream folder Download.");
                }
                out.write(bytes);
                out.flush();
            } catch (Exception writeErr) {
                resolver.delete(uri, null, null);
                throw writeErr;
            }

            ContentValues doneValues = new ContentValues();
            doneValues.put(MediaStore.Downloads.IS_PENDING, 0);
            resolver.update(uri, doneValues, null, null);
            return uri.toString();
        }

        File downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        if (!downloadsDir.exists() && !downloadsDir.mkdirs()) {
            throw new Exception("Folder Download tidak dapat diakses.");
        }
        File outFile = new File(downloadsDir, fileName);
        try (FileOutputStream fos = new FileOutputStream(outFile)) {
            fos.write(bytes);
            fos.flush();
        }
        return outFile.toURI().toString();
    }

    private void copyFileToPublicDownloads(
        Context ctx,
        File sourceFile,
        String fileName,
        String mimeType
    ) throws Exception {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver resolver = ctx.getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
            values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
            values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            values.put(MediaStore.Downloads.IS_PENDING, 1);

            Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) {
                throw new Exception("Gagal membuat file APK di folder Download.");
            }
            try (
                InputStream in = new FileInputStream(sourceFile);
                OutputStream out = resolver.openOutputStream(uri)
            ) {
                if (out == null) {
                    resolver.delete(uri, null, null);
                    throw new Exception("Gagal menulis file APK ke folder Download.");
                }
                byte[] buf = new byte[16 * 1024];
                int len;
                while ((len = in.read(buf)) != -1) {
                    out.write(buf, 0, len);
                }
                out.flush();
            } catch (Exception writeErr) {
                resolver.delete(uri, null, null);
                throw writeErr;
            }

            ContentValues doneValues = new ContentValues();
            doneValues.put(MediaStore.Downloads.IS_PENDING, 0);
            resolver.update(uri, doneValues, null, null);
            return;
        }

        File downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        if (!downloadsDir.exists() && !downloadsDir.mkdirs()) {
            throw new Exception("Folder Download tidak dapat diakses.");
        }
        File outFile = new File(downloadsDir, fileName);
        try (
            InputStream in = new FileInputStream(sourceFile);
            FileOutputStream out = new FileOutputStream(outFile)
        ) {
            byte[] buf = new byte[16 * 1024];
            int len;
            while ((len = in.read(buf)) != -1) {
                out.write(buf, 0, len);
            }
            out.flush();
        }
    }

    private Intent buildInstallIntent(Context ctx, File apkFile) {
        Uri apkUri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apkFile);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(apkUri, APK_MIME_TYPE);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        return intent;
    }

    private boolean launchApkInstaller(Context ctx, File apkFile) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.getPackageManager().canRequestPackageInstalls()) {
            Intent settingsIntent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + ctx.getPackageName())
            );
            settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(settingsIntent);
            return false;
        }
        Intent installIntent = buildInstallIntent(ctx, apkFile);
        ctx.startActivity(installIntent);
        return true;
    }

    private void showProgressNotification(
        Context ctx,
        String title,
        String text,
        int percent,
        boolean indeterminate
    ) {
        NotificationManager manager = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        NotificationCompat.Builder builder = new NotificationCompat.Builder(
            ctx,
            CatatankuTtsPlugin.CHANNEL_UPDATE_PROGRESS
        )
            .setSmallIcon(R.drawable.ic_stat_catatanku)
            .setColor(0xFF1E3A5F)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setProgress(100, percent, indeterminate);
        manager.notify(UPDATE_NOTIFICATION_ID, builder.build());
    }

    private void showCompletedNotification(
        Context ctx,
        File apkFile,
        String title,
        String text
    ) {
        NotificationManager manager = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;

        Intent installIntent = buildInstallIntent(ctx, apkFile);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pendingIntent = PendingIntent.getActivity(ctx, UPDATE_NOTIFICATION_ID, installIntent, flags);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(
            ctx,
            CatatankuTtsPlugin.CHANNEL_CUSTOM_AUDIO
        )
            .setSmallIcon(R.drawable.ic_stat_catatanku)
            .setColor(0xFF1E3A5F)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setAutoCancel(true)
            .setOngoing(false)
            .setProgress(0, 0, false)
            .setContentIntent(pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_HIGH);
        manager.notify(UPDATE_NOTIFICATION_ID, builder.build());
    }

    private void showErrorNotification(Context ctx, String title, String text) {
        NotificationManager manager = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        NotificationCompat.Builder builder = new NotificationCompat.Builder(
            ctx,
            CatatankuTtsPlugin.CHANNEL_UPDATE_PROGRESS
        )
            .setSmallIcon(R.drawable.ic_stat_catatanku)
            .setColor(0xFF1E3A5F)
            .setContentTitle(title)
            .setContentText(text)
            .setAutoCancel(true)
            .setOngoing(false)
            .setProgress(0, 0, false);
        manager.notify(UPDATE_NOTIFICATION_ID, builder.build());
    }

    private void cancelProgressNotification(Context ctx) {
        NotificationManager manager = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.cancel(UPDATE_NOTIFICATION_ID);
        }
    }

    @Override
    protected void handleOnDestroy() {
        cancelRequested.set(true);
        downloadExecutor.shutdownNow();
        super.handleOnDestroy();
    }
}
