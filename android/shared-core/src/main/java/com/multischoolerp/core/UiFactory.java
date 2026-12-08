package com.multischoolerp.core;

import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.widget.TextView;

public final class UiFactory {
    private UiFactory() {}

    public static int dp(Context ctx, int value) {
        return Math.round(value * ctx.getResources().getDisplayMetrics().density);
    }

    public static TextView makeTitle(Context ctx, String text, int sizeSp, int color) {
        TextView tv = new TextView(ctx);
        tv.setText(text);
        tv.setTextSize(sizeSp);
        tv.setTextColor(color);
        tv.setTypeface(null, Typeface.BOLD);
        return tv;
    }

    public static TextView makeSubtitle(Context ctx, String text, int color) {
        TextView tv = new TextView(ctx);
        tv.setText(text);
        tv.setTextSize(12);
        tv.setTextColor(color);
        tv.setPadding(0, dp(ctx, 4), 0, 0);
        return tv;
    }

    public static TextView makeBadge(Context ctx, String text, String hexBg, String hexFg) {
        TextView tv = new TextView(ctx);
        tv.setText(text);
        tv.setTextSize(11);
        tv.setTextColor(Color.parseColor(hexFg));
        tv.setTypeface(null, Typeface.BOLD);
        tv.setPadding(dp(ctx, 10), dp(ctx, 4), dp(ctx, 10), dp(ctx, 4));
        GradientDrawable gd = new GradientDrawable();
        gd.setColor(Color.parseColor(hexBg));
        gd.setCornerRadius(dp(ctx, 14));
        tv.setBackground(gd);
        return tv;
    }

    public static String describeRecord(org.json.JSONObject item) {
        StringBuilder text = new StringBuilder();
        for (String key : new String[]{"status","class_name","section","subject_name","route_name","vehicle_number","heading","description","message","due_date","amount_due","amount_paid","recorded_at","date","location","email"}) {
            if (item.isNull(key) || item.optString(key).trim().isEmpty()) continue;
            if (text.length()>0) text.append("\n");
            String label=key.replace('_',' ');
            text.append(Character.toUpperCase(label.charAt(0))).append(label.substring(1)).append(" · ").append(item.optString(key));
        }
        return text.toString();
    }
}
