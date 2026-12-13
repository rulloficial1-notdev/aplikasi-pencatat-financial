package id.catatanku.app;

import android.content.Context;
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
import java.lang.ref.WeakReference;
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
}
