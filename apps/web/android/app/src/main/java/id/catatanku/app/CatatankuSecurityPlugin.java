package id.catatanku.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.util.Base64;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.Executor;

@CapacitorPlugin(name = "CatatankuSecurity")
public class CatatankuSecurityPlugin extends Plugin {
    private static volatile String pendingShortcutAction = null;
    private static WeakReference<CatatankuSecurityPlugin> activeInstance = new WeakReference<>(null);

    public static void dispatchShortcutAction(String action) {
        if (action == null || action.isEmpty()) {
            return;
        }
        pendingShortcutAction = action;
        CatatankuSecurityPlugin plugin = activeInstance.get();
        if (plugin != null) {
            JSObject payload = new JSObject();
            payload.put("action", action);
            plugin.notifyListeners("shortcutAction", payload, true);
        }
    }

    @Override
    public void load() {
        activeInstance = new WeakReference<>(this);
    }

    @Override
    protected void handleOnDestroy() {
        CatatankuSecurityPlugin current = activeInstance.get();
        if (current == this) {
            activeInstance.clear();
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void consumePendingShortcutAction(PluginCall call) {
        String action = pendingShortcutAction;
        pendingShortcutAction = null;
        JSObject ret = new JSObject();
        ret.put("action", action);
        call.resolve(ret);
    }

    @PluginMethod
    public void updateWidgetSummary(PluginCall call) {
        String totalBalanceText = call.getString("totalBalanceText", "Rp 0");
        String todaySummaryText = call.getString("todaySummaryText", "Hari ini: +Rp 0  |  -Rp 0");
        CatatankuWidgetProvider.saveAndUpdateWidgets(getContext(), totalBalanceText, todaySummaryText);
        call.resolve(new JSObject().put("updated", true));
    }

    /**
     * OCR offline struk memakai Google ML Kit (model Latin dibundel di APK, tanpa internet).
     * Baris teks dikelompokkan per baris visual (kiri ke kanan) agar nama item & harga
     * tetap berada di baris yang sama seperti di struk aslinya.
     */
    @PluginMethod
    public void recognizeReceiptText(PluginCall call) {
        String image = call.getString("image", "");
        if (image == null || image.isEmpty()) {
            call.reject("Foto struk kosong.");
            return;
        }
        int comma = image.indexOf(',');
        if (image.startsWith("data:") && comma > 0) {
            image = image.substring(comma + 1);
        }
        Bitmap bitmap;
        try {
            byte[] bytes = Base64.decode(image, Base64.DEFAULT);
            bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        } catch (Exception e) {
            call.reject("Format foto tidak valid.");
            return;
        }
        if (bitmap == null) {
            call.reject("Foto struk tidak bisa dibaca.");
            return;
        }

        final TextRecognizer recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        recognizer
            .process(InputImage.fromBitmap(bitmap, 0))
            .addOnSuccessListener(visionText -> {
                call.resolve(new JSObject().put("text", groupTextIntoRows(visionText)));
                recognizer.close();
            })
            .addOnFailureListener(e -> {
                call.reject("OCR gagal: " + e.getMessage());
                recognizer.close();
            });
    }

    private static final class OcrLine {
        final String text;
        final int left;
        final int centerY;
        final int height;

        OcrLine(String text, Rect box) {
            this.text = text;
            this.left = box.left;
            this.centerY = box.centerY();
            this.height = Math.max(1, box.height());
        }
    }

    private static String groupTextIntoRows(Text visionText) {
        List<OcrLine> lines = new ArrayList<>();
        for (Text.TextBlock block : visionText.getTextBlocks()) {
            for (Text.Line line : block.getLines()) {
                Rect box = line.getBoundingBox();
                if (box != null) {
                    lines.add(new OcrLine(line.getText(), box));
                }
            }
        }
        if (lines.isEmpty()) {
            return visionText.getText();
        }
        Collections.sort(lines, (a, b) -> Integer.compare(a.centerY, b.centerY));
        StringBuilder out = new StringBuilder();
        List<OcrLine> row = new ArrayList<>();
        int rowCenter = lines.get(0).centerY;
        int rowHeight = lines.get(0).height;
        for (OcrLine l : lines) {
            if (!row.isEmpty() && Math.abs(l.centerY - rowCenter) > Math.max(rowHeight, l.height) / 2) {
                appendRow(out, row);
                row.clear();
                rowCenter = l.centerY;
                rowHeight = l.height;
            }
            row.add(l);
        }
        appendRow(out, row);
        return out.toString().trim();
    }

    private static void appendRow(StringBuilder out, List<OcrLine> row) {
        if (row.isEmpty()) {
            return;
        }
        Collections.sort(row, (a, b) -> Integer.compare(a.left, b.left));
        for (int i = 0; i < row.size(); i++) {
            if (i > 0) {
                out.append(' ');
            }
            out.append(row.get(i).text);
        }
        out.append('\n');
    }

    @PluginMethod
    public void isBiometricAvailable(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve(new JSObject().put("available", false));
            return;
        }
        try {
            BiometricManager manager = BiometricManager.from(ctx);
            int res = manager.canAuthenticate(
                BiometricManager.Authenticators.BIOMETRIC_STRONG |
                BiometricManager.Authenticators.BIOMETRIC_WEAK
            );
            call.resolve(new JSObject().put("available", res == BiometricManager.BIOMETRIC_SUCCESS));
        } catch (Exception e) {
            call.resolve(new JSObject().put("available", false));
        }
    }

    @PluginMethod
    public void authenticateBiometric(PluginCall call) {
        FragmentActivity activity = getActivity();
        if (activity == null) {
            call.resolve(new JSObject().put("authenticated", false).put("error", "Activity tidak tersedia."));
            return;
        }

        final String title = call.getString("title", "Buka Catatanku ID");
        final String subtitle = call.getString("subtitle", "Gunakan sidik jari atau wajah untuk membuka kunci");
        final String negativeText = call.getString("negativeButtonText", "Pakai PIN");

        activity.runOnUiThread(() -> {
            try {
                Executor executor = ContextCompat.getMainExecutor(activity);
                BiometricPrompt prompt = new BiometricPrompt(
                    activity,
                    executor,
                    new BiometricPrompt.AuthenticationCallback() {
                        private boolean settled = false;

                        @Override
                        public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                            super.onAuthenticationSucceeded(result);
                            if (settled) return;
                            settled = true;
                            JSObject ret = new JSObject();
                            ret.put("authenticated", true);
                            call.resolve(ret);
                        }

                        @Override
                        public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                            super.onAuthenticationError(errorCode, errString);
                            if (settled) return;
                            settled = true;
                            JSObject ret = new JSObject();
                            ret.put("authenticated", false);
                            ret.put("error", errString.toString());
                            call.resolve(ret);
                        }

                        @Override
                        public void onAuthenticationFailed() {
                            super.onAuthenticationFailed();
                            // Pengguna bisa mencoba ulang sidik jari hingga sukses atau membatalkan
                        }
                    }
                );

                BiometricPrompt.PromptInfo promptInfo = new BiometricPrompt.PromptInfo.Builder()
                    .setTitle(title)
                    .setSubtitle(subtitle)
                    .setNegativeButtonText(negativeText)
                    .setAllowedAuthenticators(
                        BiometricManager.Authenticators.BIOMETRIC_STRONG |
                        BiometricManager.Authenticators.BIOMETRIC_WEAK
                    )
                    .build();

                prompt.authenticate(promptInfo);
            } catch (Exception e) {
                call.resolve(
                    new JSObject()
                        .put("authenticated", false)
                        .put("error", e.getMessage() != null ? e.getMessage() : "Gagal membuka biometrik.")
                );
            }
        });
    }

    @PluginMethod
    public void isBankListenerEnabled(PluginCall call) {
        call.resolve(new JSObject().put("enabled", CatatankuNotificationListener.isEnabled(getContext())));
    }

    @PluginMethod
    public void openBankListenerSettings(PluginCall call) {
        try {
            CatatankuNotificationListener.openSettings(getContext());
            call.resolve(new JSObject().put("opened", true));
        } catch (Exception e) {
            call.resolve(new JSObject().put("opened", false));
        }
    }

    @PluginMethod
    public void consumePendingBankDrafts(PluginCall call) {
        String rawJson = CatatankuNotificationListener.consumeDraftsJson(getContext());
        call.resolve(new JSObject().put("itemsJson", rawJson));
    }

    @PluginMethod
    public void consumeLastCrash(PluginCall call) {
        String rawJson = CatatankuCrashLogger.consumeLastCrashJson(getContext());
        call.resolve(new JSObject().put("crashJson", rawJson));
    }
}
