package id.catatanku.app;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int NOTIFICATION_PERMISSION_REQUEST_CODE = 1001;
    private static final String ACTION_QUICK_EXPENSE = "id.catatanku.app.QUICK_EXPENSE";
    private static final String ACTION_QUICK_INCOME = "id.catatanku.app.QUICK_INCOME";

    private void handleShortcutIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (ACTION_QUICK_EXPENSE.equals(action)) {
            CatatankuSecurityPlugin.dispatchShortcutAction("expense");
        } else if (ACTION_QUICK_INCOME.equals(action)) {
            CatatankuSecurityPlugin.dispatchShortcutAction("income");
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(CatatankuTtsPlugin.class);
        registerPlugin(CatatankuExportPlugin.class);
        registerPlugin(CatatankuSecurityPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        CatatankuCrashLogger.install(this);
        CatatankuTtsPlugin.createChannels(this);
        handleShortcutIntent(getIntent());

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (
                ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
                PackageManager.PERMISSION_GRANTED
            ) {
                ActivityCompat.requestPermissions(
                    this,
                    new String[] { Manifest.permission.POST_NOTIFICATIONS },
                    NOTIFICATION_PERMISSION_REQUEST_CODE
                );
            }
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShortcutIntent(intent);
    }
}
