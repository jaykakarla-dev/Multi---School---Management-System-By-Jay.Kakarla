package com.multischoolerp.core;

import android.app.Application;
import android.content.Context;
import androidx.appcompat.app.AppCompatDelegate;
import androidx.appcompat.app.AlertDialog;

public class CampusApplication extends Application {
    private static final int[] MODES = {AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM,
            AppCompatDelegate.MODE_NIGHT_NO, AppCompatDelegate.MODE_NIGHT_YES};
    private static int choice(Context context) {
        int saved = context.getSharedPreferences("atlas_appearance",MODE_PRIVATE).getInt("mode",0);
        return saved >= 0 && saved < MODES.length ? saved : 0;
    }
    @Override public void onCreate() {
        super.onCreate();
        AppCompatDelegate.setDefaultNightMode(MODES[choice(this)]);
    }
    static void chooseTheme(Context context) {
        new AlertDialog.Builder(context).setTitle("Appearance")
            .setSingleChoiceItems(new String[]{"Use device setting","Light","Dark"},choice(context),(dialog,index)->{
                context.getSharedPreferences("atlas_appearance",MODE_PRIVATE).edit().putInt("mode",index).apply();
                dialog.dismiss();
                AppCompatDelegate.setDefaultNightMode(MODES[index]);
            }).setNegativeButton("Cancel",null).show();
    }
}
