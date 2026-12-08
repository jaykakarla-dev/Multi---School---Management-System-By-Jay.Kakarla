package com.multischoolerp.parentstudent;

import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import com.multischoolerp.core.ErpApiClient;
import com.multischoolerp.core.SessionStore;
import com.multischoolerp.core.CampusUi;
import org.json.JSONArray;
import org.json.JSONObject;

public class ParentDashboardActivity extends AppCompatActivity {
    private static final String[][] MODULES_14 = {
        {"Attendance & Biometrics", "/api/v1/attendance", "Daily check-in & ZKTeco logs"},
        {"Leave Letters & Requests", "ACTIVITY:LEAVE", "Send leave letter & check school approval"},
        {"Live Bus GPS Tracking", "ACTIVITY:GPS", "Real-time bus map coordinates, stops & ETA"},
        {"Homework & Assignments", "/api/v1/lms/materials", "Pending tasks & study files"},
        {"Class Timetable", "/api/v1/academics/timetable", "Weekly schedule & rooms"},
        {"Fees and receipts", "/api/v1/fees/invoices", "School invoices and payment records"},
        {"Exam Reports & Marks", "/api/v1/exams", "Grades, online tests & cards"},
        {"Certificates (TC/Bonafide)", "/api/v1/certificates", "Official issued certificates"},
        {"Notices & Circulars", "/api/v1/communication/notices", "School alerts & circulars"},
        {"Parent-Teacher Chat", "/api/v1/communication/chat", "Direct teacher messaging"},
        {"Child 360 Profile", "/api/v1/students", "Student academic & medical info"},
        {"Library Catalog", "/api/v1/library", "Available books & loans"},
        {"LMS Online Classes", "/api/v1/lms/materials", "Live links & PDF study guides"},
        {"Reports & Analytics", "/api/v1/reports", "View & export academic reports"},
    };

    private TextView kidNameTv;
    private TextView kidMetaTv;
    private TextView busStatTv;
    private TextView busSubTv;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        SessionStore session = new SessionStore(this);

        CampusUi ui = new CampusUi(this);
        ui.header("Family portal");
        kidNameTv = ui.text("Student profile",26,Color.WHITE,true);
        kidMetaTv = ui.text("Loading school details…",14,0xFFE3EEE7,false);
        ui.spotlight("Student profile",kidNameTv,kidMetaTv);

        if (session.allowsModule("ACTIVITY:GPS")) {
            ui.section("School transport");
            LinearLayout bus = ui.panel();
            LinearLayout line = ui.row();
            line.addView(ui.icon(com.multischoolerp.core.R.drawable.atlas_bus,25,ui.accent));
            busStatTv = ui.text("Checking bus location…",16,ui.ink,true);
            busStatTv.setPadding(ui.dp(10),0,0,0);
            ui.grow(line,busStatTv);
            line.addView(ui.icon(com.multischoolerp.core.R.drawable.atlas_arrow,16,ui.muted));
            bus.addView(line); ui.gap(bus,8);
            busSubTv = ui.text("View route and stops",14,ui.muted,false);
            bus.addView(busSubTv);
            ui.tap(bus,ui.paper,ui.border,16,()->startActivity(new Intent(this,ParentBusGpsActivity.class)));
            ui.body.addView(bus);
        }

        TextView secTitle = ui.section("Your services");
        for (String[] mod : MODULES_14) {
            if (!session.allowsModule(mod[1])) continue;
            ui.item(ui.body,mod[0],mod[2],CampusUi.moduleIcon(mod[1]),()-> {
                if ("ACTIVITY:LEAVE".equals(mod[1])) startActivity(new Intent(this,ParentLeaveActivity.class));
                else if ("ACTIVITY:GPS".equals(mod[1])) startActivity(new Intent(this,ParentBusGpsActivity.class));
                else {
                    Intent i = new Intent(this,ParentModuleActivity.class);
                    i.putExtra("title",mod[0]); i.putExtra("endpoint",mod[1]); startActivity(i);
                }
            });
        }
        ui.portal(ParentDashboardActivity.class,"Services",()->ui.scroll.smoothScrollTo(0,secTitle.getTop()));
        hydrateLiveSummary(session);
    }

    private void hydrateLiveSummary(SessionStore session) {
        new Thread(() -> {
            try {
                ErpApiClient.ApiResult stuRes = session.request("/api/v1/students", "GET", null);
                ErpApiClient.ApiResult gpsRes = busStatTv == null ? null : session.request("/api/v1/gps/live", "GET", null);

                runOnUiThread(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    if (busStatTv != null) busStatTv.setText("No bus position available");
                    kidNameTv.setText("No linked student"); kidMetaTv.setText(session.getWorkspaceName());
                    if (stuRes.isOk() && stuRes.json != null) {
                        JSONArray arr = stuRes.json.optJSONArray("students");
                        if (arr != null && arr.length() > 0) {
                            JSONObject kid = arr.optJSONObject(0);
                            if (kid != null) {
                                String fn = kid.optString("full_name", session.getFullName());
                                kidNameTv.setText(fn);
                                kidMetaTv.setText(kid.optString("class_name", "") + " " + kid.optString("section", "") + " • Adm " + kid.optString("admission_no", ""));
                            }
                        }
                    }
                    if (gpsRes != null && gpsRes.isOk() && gpsRes.json != null) {
                        JSONArray vs = gpsRes.json.optJSONArray("vehicles");
                        if (vs != null && vs.length() > 0) {
                            JSONObject v = vs.optJSONObject(0);
                            if (v != null) {
                                busStatTv.setText(v.optString("vehicle_number", "Bus") + (v.isNull("eta_minutes") ? " · ETA unavailable" : " · ETA " + v.optInt("eta_minutes") + " min"));
                                java.util.ArrayList<String> details = new java.util.ArrayList<>();
                                if(!v.isNull("next_stop") && !v.optString("next_stop").trim().isEmpty()) details.add("Next stop: "+v.optString("next_stop"));
                                if(!v.isNull("speed_kmh")) details.add(String.format(java.util.Locale.getDefault(),"%.0f km/h",v.optDouble("speed_kmh")));
                                busSubTv.setText(details.isEmpty() ? "View route and stops" : String.join(" · ",details));
                            }
                        }
                    }
                });
            } catch (Exception ignored) { runOnUiThread(() -> {kidNameTv.setText("Student profile unavailable"); kidMetaTv.setText(session.getWorkspaceName()); if(busStatTv!=null)busStatTv.setText("Bus service unavailable");});
            }
        }).start();
    }
}
