package com.multischoolerp.core;

import android.app.Activity;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.*;
import androidx.appcompat.app.AlertDialog;

/** Shared native layout and interaction patterns for the three school apps. */
public final class CampusUi {
    public final Activity activity;
    public final int ink, muted, paper, border, accent, tint, canvas, hero;
    public final boolean dark;
    public final ScrollView scroll;
    public final LinearLayout body;

    public CampusUi(Activity activity) {
        this.activity = activity;
        dark = (activity.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        ink = color("#15241F", "#F2F4F4");
        muted = color("#50645B", "#B9C7CD");
        paper = color("#FFFFFF", "#20262C");
        border = color("#D7E2DC", "#3E4851");
        accent = color("#087359", "#FFB1B7");
        tint = color("#DDF3E9", "#482F38");
        canvas = color("#F4F7F6", "#171C21");
        hero = color("#D7F2E6", "#422F39");
        scroll = new ScrollView(activity);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(canvas);
        body = column();
        int width = activity.getResources().getConfiguration().screenWidthDp;
        int gutter = Math.max(18, (width - 690) / 2);
        body.setPadding(dp(gutter),dp(20),dp(gutter),dp(18));
        scroll.addView(body);
    }

    public int color(String light,String night) { return Color.parseColor(dark ? night : light); }
    public int dp(int value) { return UiFactory.dp(activity,value); }
    public LinearLayout column() {
        LinearLayout box = new LinearLayout(activity);
        box.setOrientation(LinearLayout.VERTICAL);
        return box;
    }
    public LinearLayout row() {
        LinearLayout box = new LinearLayout(activity);
        box.setGravity(Gravity.CENTER_VERTICAL);
        return box;
    }
    public TextView text(String value,int sp,int color,boolean bold) {
        TextView label = new TextView(activity);
        label.setText(value); label.setTextSize(sp); label.setTextColor(color);
        label.setTypeface(Typeface.create(bold ? "sans-serif-medium" : "sans-serif", Typeface.NORMAL));
        label.setIncludeFontPadding(false);
        return label;
    }
    private GradientDrawable shape(int fill,int stroke,int radius) {
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(fill); bg.setCornerRadius(dp(radius));
        if (stroke != 0) bg.setStroke(dp(1),stroke);
        return bg;
    }
    public void surface(View v,int fill,int stroke,int radius) { v.setBackground(shape(fill,stroke,radius)); }
    public void tap(View v,int fill,int stroke,int radius,Runnable action) {
        v.setBackground(new RippleDrawable(ColorStateList.valueOf(color("#270C573A","#37E08F87")),shape(fill,stroke,radius),null));
        v.setFocusable(true);
        v.setOnClickListener(ignored -> action.run());
    }
    public void gap(LinearLayout parent,int height) {
        parent.addView(new Space(activity),new LinearLayout.LayoutParams(1,dp(height)));
    }
    public void inset(View view,int x,int y) { view.setPadding(dp(x),dp(y),dp(x),dp(y)); }
    public void grow(LinearLayout parent,View v) { parent.addView(v,new LinearLayout.LayoutParams(0,-2,1)); }
    public ImageView icon(int resource,int size,int color) {
        ImageView image = new ImageView(activity);
        image.setImageResource(resource); image.setColorFilter(color);
        image.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        image.setLayoutParams(new LinearLayout.LayoutParams(dp(size),dp(size)));
        return image;
    }
    public void header(String title) {
        LinearLayout row = row();
        ImageView brand = new ImageView(activity);
        brand.setImageResource(R.drawable.campus_atlas);
        surface(brand,color("#E1F2E9","#D4E8DE"),0,12); inset(brand,5,5);
        brand.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        row.addView(brand,new LinearLayout.LayoutParams(dp(36),dp(36)));
        TextView heading = text(title,21,ink,true);
        heading.setPadding(dp(10),0,0,0);
        grow(row,heading);
        ImageButton appearance = new ImageButton(activity);
        appearance.setImageResource(R.drawable.atlas_appearance); appearance.setColorFilter(ink);
        appearance.setContentDescription("Appearance"); inset(appearance,12,12);
        tap(appearance,paper,border,14,()->CampusApplication.chooseTheme(activity));
        row.addView(appearance,new LinearLayout.LayoutParams(dp(48),dp(48)));
        body.addView(row); gap(body,16);
    }
    public LinearLayout panel() {
        LinearLayout box = column();
        inset(box,16,16); surface(box,paper,border,18);
        box.setElevation(dp(1));
        return box;
    }
    public LinearLayout spotlight(String label,TextView title,TextView detail) {
        LinearLayout band = row();
        GradientDrawable light = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{hero,color("#EAF7EF","#332E39"),color("#D0E8ED","#28363C")});
        light.setCornerRadius(dp(22)); light.setStroke(dp(1),color("#BEDDCE","#58404C"));
        band.setBackground(light); inset(band,18,19);
        title.setTextColor(ink); title.setLetterSpacing(-.025f);
        detail.setTextColor(muted);
        LinearLayout wording = column();
        TextView eyebrow = text(label,12,accent,true);
        eyebrow.setLetterSpacing(0.05f);
        wording.addView(eyebrow); gap(wording,8); wording.addView(title);
        gap(wording,6); wording.addView(detail); grow(band,wording);
        ImageView art = new ImageView(activity);
        art.setImageResource(R.drawable.atlas_campus);
        art.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        int width = activity.getResources().getConfiguration().screenWidthDp;
        if (width >= 345 && activity.getResources().getConfiguration().fontScale < 1.5f)
            band.addView(art,new LinearLayout.LayoutParams(dp(width >= 405 ? 106 : 74),dp(82)));
        body.addView(band);
        return band;
    }
    public TextView section(String name) {
        gap(body,20);
        TextView title = text(name,19,ink,true);
        body.addView(title); gap(body,10); return title;
    }
    public void item(LinearLayout list,String name,String detail,int mark,Runnable open) {
        LinearLayout r = row();
        inset(r,13,12); tap(r,paper,border,15,open);
        r.addView(tileIcon(mark));
        LinearLayout words = column(); words.setPadding(dp(12),0,dp(7),0);
        words.addView(text(name,16,ink,true));
        if (detail != null && !detail.isEmpty()) {gap(words,3); words.addView(text(detail,13,muted,false));}
        grow(r,words); r.addView(icon(R.drawable.atlas_arrow,16,muted));
        list.addView(r); gap(list,7);
    }
    private ImageView tileIcon(int mark) {
        int fill=tint, stroke=accent;
        if(mark==R.drawable.atlas_bus || mark==R.drawable.atlas_book) {
            fill=color("#E7F1F4","#253D42"); stroke=color("#2A6276","#AACEDB");
        } else if(mark==R.drawable.atlas_calendar || mark==R.drawable.atlas_coin) {
            fill=color("#FAEFD9","#453925"); stroke=color("#82541E","#EAC689");
        } else if(mark==R.drawable.atlas_alert) {
            fill=color("#FAE9E6","#543132"); stroke=color("#943A34","#F6B5AE");
        }
        ImageView image=icon(mark,38,stroke); surface(image,fill,0,11); inset(image,8,8); return image;
    }
    public void shortcut(LinearLayout strip,String label,int mark,Runnable open) {
        LinearLayout tile=column(); tap(tile,paper,border,16,open); inset(tile,12,12);
        tile.addView(tileIcon(mark)); gap(tile,10);
        tile.addView(text(label,16,ink,true));
        if(strip.getChildCount()>0) strip.addView(new Space(activity),new LinearLayout.LayoutParams(dp(8),1));
        strip.addView(tile,new LinearLayout.LayoutParams(0,LinearLayout.LayoutParams.WRAP_CONTENT,1));
    }
    public Button button(String label,boolean primary) {
        Button b = new Button(activity);
        b.setAllCaps(false); b.setText(label); b.setTextSize(15); b.setMinHeight(dp(48));
        b.setTextColor(primary ? (dark ? 0xFF381719 : Color.WHITE) : accent);
        b.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
        b.setStateListAnimator(null); b.setBackgroundTintList(null);
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33000000),
            shape(primary ? accent : paper,primary ? 0 : border,13),null));
        inset(b,12,10); return b;
    }
    public EditText field(LinearLayout parent,String label,String hint,int inputType) {
        gap(parent,12);
        TextView caption = text(label,14,ink,true);
        parent.addView(caption); gap(parent,5);
        EditText entry = new EditText(activity);
        entry.setId(View.generateViewId()); caption.setLabelFor(entry.getId());
        entry.setSingleLine(true); entry.setInputType(inputType); entry.setTextSize(16);
        entry.setTextColor(ink); entry.setHintTextColor(muted); entry.setHint(hint);
        entry.setMinHeight(dp(48)); inset(entry,12,8); surface(entry,paper,border,10);
        entry.setOnFocusChangeListener((v,focused)->surface(entry,paper,focused ? accent : border,10));
        parent.addView(entry); return entry;
    }

    public void portal(Class<?> dashboard,String sectionLabel,Runnable sectionAction) {
        LinearLayout frame = column();
        frame.setFitsSystemWindows(true); frame.setBackgroundColor(canvas);
        frame.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout bar = row();
        surface(bar,paper,border,22); bar.setElevation(dp(5)); inset(bar,5,4);
        LinearLayout.LayoutParams dock = new LinearLayout.LayoutParams(-1,-2);
        dock.setMargins(dp(12),dp(4),dp(12),dp(8)); frame.addView(bar,dock);
        Button home = nav(bar,"Home",R.drawable.atlas_home);
        int sectionIcon = "Route".equals(sectionLabel) ? R.drawable.atlas_compass :
                "Back".equals(sectionLabel) ? R.drawable.atlas_book : R.drawable.atlas_grid;
        Button section = nav(bar,sectionLabel,sectionIcon);
        Button accountBtn = nav(bar,"Account",R.drawable.atlas_user);
        boolean onHome = activity.getClass()==dashboard;
        // The middle control on detail screens is a Back action, not the active destination.
        select(home,onHome); select(section,false);
        home.setOnClickListener(v->{
            if(onHome){select(home,true); select(section,false); scroll.smoothScrollTo(0,0);}
            else activity.startActivity(new Intent(activity,dashboard).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP));
        });
        section.setOnClickListener(v->{
            if(onHome && !"Route".equals(sectionLabel)){select(home,false); select(section,true);}
            sectionAction.run();
        });
        scroll.setOnScrollChangeListener((View view,int x,int y,int oldX,int oldY)->{
            if(onHome && y==0){select(home,true); select(section,false);}
        });
        accountBtn.setOnClickListener(v->account()); activity.setContentView(frame);
    }
    private Button nav(LinearLayout bar,String label,int mark) {
        Button button = new Button(activity,null,android.R.attr.borderlessButtonStyle);
        button.setText(label); button.setAllCaps(false); button.setTextSize(12); button.setMinWidth(0);
        button.setMinHeight(dp(48)); button.setGravity(Gravity.CENTER);
        android.graphics.drawable.Drawable icon = activity.getDrawable(mark).mutate();
        icon.setBounds(0,0,dp(18),dp(18)); button.setCompoundDrawables(null,icon,null,null);
        button.setCompoundDrawablePadding(dp(2)); inset(button,2,4);
        bar.addView(button,new LinearLayout.LayoutParams(0,-2,1)); select(button,false); return button;
    }
    private void select(Button button,boolean selected) {
        button.setSelected(selected); int color = selected ? accent : muted;
        button.setTextColor(color); button.setCompoundDrawableTintList(ColorStateList.valueOf(color));
        button.setBackgroundTintList(null);
        button.setBackground(new RippleDrawable(ColorStateList.valueOf(0x225D7B67),shape(selected ? tint : paper,0,15),null));
    }

    public void account() {
        SessionStore session = new SessionStore(activity);
        new AlertDialog.Builder(activity).setTitle(session.getFullName())
            .setMessage(session.getEmail()+"\n"+session.getWorkspaceName()+"\n"+session.getRoleName()+"\n\n"+activity.getString(R.string.developer_credit))
            .setNegativeButton("Close",null).setPositiveButton("Sign out",(dialog,which)->{
                Intent launch = activity.getPackageManager().getLaunchIntentForPackage(activity.getPackageName());
                if (launch == null) return;
                session.clear();
                activity.startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK));
                activity.finish();
            }).show();
    }
    public static int moduleIcon(String endpoint) {
        if(endpoint.contains("gps") || endpoint.endsWith("GPS")) return R.drawable.atlas_bus;
        if(endpoint.contains("attendance") || endpoint.contains("timetable")) return R.drawable.atlas_calendar;
        if(endpoint.contains("communication") || endpoint.endsWith("LEAVE")) return R.drawable.atlas_letter;
        if(endpoint.contains("fees")) return R.drawable.atlas_coin;
        if(endpoint.contains("students") || endpoint.contains("admissions") || endpoint.contains("hr/")) return R.drawable.atlas_people;
        if(endpoint.contains("library") || endpoint.contains("lms") || endpoint.contains("exams")) return R.drawable.atlas_book;
        return R.drawable.atlas_file;
    }
}
