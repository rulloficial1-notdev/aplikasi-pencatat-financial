package id.catatanku.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.widget.RemoteViews;

public class CatatankuWidgetProvider extends AppWidgetProvider {
    private static final String PREFS_NAME = "catatanku_widget_prefs";
    private static final String KEY_TOTAL_BALANCE = "totalBalanceText";
    private static final String KEY_TODAY_SUMMARY = "todaySummaryText";

    public static void saveAndUpdateWidgets(
        Context context,
        String totalBalanceText,
        String todaySummaryText
    ) {
        if (context == null) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs
            .edit()
            .putString(KEY_TOTAL_BALANCE, totalBalanceText != null ? totalBalanceText : "Rp 0")
            .putString(
                KEY_TODAY_SUMMARY,
                todaySummaryText != null ? todaySummaryText : "Hari ini: +Rp 0  |  -Rp 0"
            )
            .apply();

        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, CatatankuWidgetProvider.class));
        for (int appWidgetId : ids) {
            updateAppWidget(context, manager, appWidgetId);
        }
    }

    private static PendingIntent createLaunchIntent(Context context, String action, int requestCode) {
        Intent intent = new Intent(context, MainActivity.class);
        if (action != null) {
            intent.setAction(action);
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }

    static void updateAppWidget(Context context, AppWidgetManager manager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String balance = prefs.getString(KEY_TOTAL_BALANCE, "Rp 0");
        String summary = prefs.getString(KEY_TODAY_SUMMARY, "Hari ini: +Rp 0  |  -Rp 0");

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_catatanku);
        views.setTextViewText(R.id.widget_total_balance, balance);
        views.setTextViewText(R.id.widget_today_summary, summary);

        views.setOnClickPendingIntent(R.id.widget_root, createLaunchIntent(context, null, 2001));
        views.setOnClickPendingIntent(
            R.id.widget_btn_expense,
            createLaunchIntent(context, "id.catatanku.app.QUICK_EXPENSE", 2002)
        );
        views.setOnClickPendingIntent(
            R.id.widget_btn_income,
            createLaunchIntent(context, "id.catatanku.app.QUICK_INCOME", 2003)
        );

        manager.updateAppWidget(appWidgetId, views);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }
}
