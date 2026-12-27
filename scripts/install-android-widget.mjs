import fs from 'node:fs/promises';
import path from 'node:path';

const appJava = 'android/app/src/main/java/com/waqti/app';
const res = 'android/app/src/main/res';
const manifestPath = 'android/app/src/main/AndroidManifest.xml';

await fs.mkdir(appJava, { recursive: true });
await fs.mkdir(path.join(res, 'layout'), { recursive: true });
await fs.mkdir(path.join(res, 'xml'), { recursive: true });
await fs.mkdir(path.join(res, 'values'), { recursive: true });

const mainActivity = [
'package com.waqti.app;',
'',
'import android.os.Bundle;',
'import com.getcapacitor.BridgeActivity;',
'',
'public class MainActivity extends BridgeActivity {',
'    @Override',
'    public void onCreate(Bundle savedInstanceState) {',
'        registerPlugin(WaqtiWidgetPlugin.class);',
'        super.onCreate(savedInstanceState);',
'    }',
'}'
].join('\n') + '\n';
await fs.writeFile(path.join(appJava, 'MainActivity.java'), mainActivity);

const plugin = [
'package com.waqti.app;',
'',
'import android.appwidget.AppWidgetManager;',
'import android.content.ComponentName;',
'import android.content.Context;',
'import android.content.SharedPreferences;',
'import android.app.Activity;',
'import android.view.WindowManager;',
'import com.getcapacitor.JSObject;',
'import com.getcapacitor.Plugin;',
'import com.getcapacitor.PluginCall;',
'import com.getcapacitor.PluginMethod;',
'import com.getcapacitor.annotation.CapacitorPlugin;',
'',
'@CapacitorPlugin(name = "WaqtiWidget")',
'public class WaqtiWidgetPlugin extends Plugin {',
'    @PluginMethod',
'    public void updateWidget(PluginCall call) {',
'        Context context = getContext();',
'        SharedPreferences preferences = context.getSharedPreferences("waqti_widget", Context.MODE_PRIVATE);',
'        preferences.edit()',
'            .putString("intention", safe(call.getString("intention")))',
'            .putString("taskOne", safe(call.getString("taskOne")))',
'            .putString("taskTwo", safe(call.getString("taskTwo")))',
'            .putString("taskThree", safe(call.getString("taskThree")))',
'            .apply();',
'        AppWidgetManager manager = AppWidgetManager.getInstance(context);',
'        ComponentName component = new ComponentName(context, WaqtiHomeWidget.class);',
'        int[] ids = manager.getAppWidgetIds(component);',
'        for (int id : ids) WaqtiHomeWidget.updateAppWidget(context, manager, id);',
'        JSObject result = new JSObject();',
'        result.put("updatedWidgets", ids.length);',
'        call.resolve(result);',
'    }',
'    @PluginMethod',
'    public void setKeepAwake(PluginCall call) {',
'        Activity activity = getActivity();',
'        if (activity == null) {',
'            call.reject("No active Android activity.");',
'            return;',
'        }',
'        boolean enabled = call.getBoolean("enabled", false);',
'        activity.runOnUiThread(() -> {',
'            if (enabled) activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);',
'            else activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);',
'            call.resolve();',
'        });',
'    }',
'    private String safe(String value) {',
'        if (value == null) return "";',
'        String trimmed = value.trim();',
'        return trimmed.length() > 72 ? trimmed.substring(0, 72) : trimmed;',
'    }',
'}'
].join('\n') + '\n';
await fs.writeFile(path.join(appJava, 'WaqtiWidgetPlugin.java'), plugin);

const provider = [
'package com.waqti.app;',
'',
'import android.app.PendingIntent;',
'import android.appwidget.AppWidgetManager;',
'import android.appwidget.AppWidgetProvider;',
'import android.content.Context;',
'import android.content.Intent;',
'import android.content.SharedPreferences;',
'import android.os.Build;',
'import android.widget.RemoteViews;',
'',
'public class WaqtiHomeWidget extends AppWidgetProvider {',
'    @Override',
'    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {',
'        for (int id : appWidgetIds) updateAppWidget(context, manager, id);',
'    }',
'    public static void updateAppWidget(Context context, AppWidgetManager manager, int widgetId) {',
'        SharedPreferences preferences = context.getSharedPreferences("waqti_widget", Context.MODE_PRIVATE);',
'        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.waqti_widget);',
'        views.setTextViewText(R.id.widget_intention, display(preferences.getString("intention", ""), "اجعل يومك ذا معنى"));',
'        views.setTextViewText(R.id.widget_task_one, display(preferences.getString("taskOne", ""), "مساحة لأولوياتك"));',
'        views.setTextViewText(R.id.widget_task_two, preferences.getString("taskTwo", ""));',
'        views.setTextViewText(R.id.widget_task_three, preferences.getString("taskThree", ""));',
'        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());',
'        if (launch != null) {',
'            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);',
'            int flags = PendingIntent.FLAG_UPDATE_CURRENT;',
'            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;',
'            views.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(context, widgetId, launch, flags));',
'        }',
'        manager.updateAppWidget(widgetId, views);',
'    }',
'    private static String display(String value, String fallback) {',
'        return value == null || value.trim().isEmpty() ? fallback : value;',
'    }',
'}'
].join('\n') + '\n';
await fs.writeFile(path.join(appJava, 'WaqtiHomeWidget.java'), provider);

const layout = [
'<?xml version="1.0" encoding="utf-8"?>',
'<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"',
'    android:id="@+id/widget_root"',
'    android:layout_width="match_parent"',
'    android:layout_height="match_parent"',
'    android:orientation="vertical"',
'    android:padding="14dp"',
'    android:background="#111A35">',
'    <LinearLayout android:layout_width="match_parent" android:layout_height="wrap_content" android:gravity="center_vertical" android:orientation="horizontal">',
'        <TextView android:layout_width="0dp" android:layout_height="wrap_content" android:layout_weight="1" android:text="وقتي" android:textColor="#A5F5E9" android:textSize="15sp" android:textStyle="bold" />',
'        <TextClock android:id="@+id/widget_clock" android:layout_width="wrap_content" android:layout_height="wrap_content" android:format12Hour="hh:mm" android:format24Hour="HH:mm" android:textColor="#F0FFFF" android:textSize="22sp" android:textStyle="bold" />',
'    </LinearLayout>',
'    <TextView android:id="@+id/widget_intention" android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="6dp" android:ellipsize="end" android:maxLines="1" android:text="اجعل يومك ذا معنى" android:textColor="#BBD6E0" android:textSize="11sp" />',
'    <TextView android:id="@+id/widget_task_one" android:layout_width="match_parent" android:layout_height="wrap_content" android:layout_marginTop="7dp" android:ellipsize="end" android:maxLines="1" android:text="مساحة لأولوياتك" android:textColor="#EAF8F8" android:textSize="12sp" android:textStyle="bold" />',
'    <TextView android:id="@+id/widget_task_two" android:layout_width="match_parent" android:layout_height="wrap_content" android:ellipsize="end" android:maxLines="1" android:textColor="#BDD4DF" android:textSize="11sp" />',
'    <TextView android:id="@+id/widget_task_three" android:layout_width="match_parent" android:layout_height="wrap_content" android:ellipsize="end" android:maxLines="1" android:textColor="#BDD4DF" android:textSize="11sp" />',
'</LinearLayout>'
].join('\n') + '\n';
await fs.writeFile(path.join(res, 'layout', 'waqti_widget.xml'), layout);

const widgetInfo = [
'<?xml version="1.0" encoding="utf-8"?>',
'<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"',
'    android:minWidth="250dp"',
'    android:minHeight="130dp"',
'    android:minResizeWidth="180dp"',
'    android:minResizeHeight="90dp"',
'    android:updatePeriodMillis="0"',
'    android:initialLayout="@layout/waqti_widget"',
'    android:resizeMode="horizontal|vertical"',
'    android:widgetCategory="home_screen"',
'    android:description="@string/waqti_widget_description" />'
].join('\n') + '\n';
await fs.writeFile(path.join(res, 'xml', 'waqti_widget_info.xml'), widgetInfo);

const stringsPath = path.join(res, 'values', 'strings.xml');
let strings = '';
try { strings = await fs.readFile(stringsPath, 'utf8'); } catch { strings = '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n</resources>\n'; }
if (!strings.includes('waqti_widget_description')) strings = strings.replace('</resources>', '    <string name="waqti_widget_description">ساعة وقتي ونيتك وأولوياتك اليومية</string>\n</resources>');
await fs.writeFile(stringsPath, strings);

let manifest = await fs.readFile(manifestPath, 'utf8');
const receiver = [
'        <receiver',
'            android:name="com.waqti.app.WaqtiHomeWidget"',
'            android:exported="true">',
'            <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter>',
'            <meta-data android:name="android.appwidget.provider" android:resource="@xml/waqti_widget_info" />',
'        </receiver>'
].join('\n') + '\n';
if (!manifest.includes('WaqtiHomeWidget')) manifest = manifest.replace('</application>', receiver + '    </application>');
if (!manifest.includes('android.permission.POST_NOTIFICATIONS')) manifest = manifest.replace('<application', '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />\n    <application');
if (!manifest.includes('android.permission.SCHEDULE_EXACT_ALARM')) manifest = manifest.replace('<application', '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />\n    <application');
await fs.writeFile(manifestPath, manifest);
console.log('WAQTI Android widget and notification permission installed.');
