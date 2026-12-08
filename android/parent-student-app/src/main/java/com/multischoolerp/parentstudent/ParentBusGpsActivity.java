package com.multischoolerp.parentstudent;

import android.os.Bundle;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import com.multischoolerp.core.ErpApiClient;
import com.multischoolerp.core.SessionStore;
import com.multischoolerp.core.UiFactory;
import com.multischoolerp.core.CampusUi;
import org.json.JSONArray;
import org.json.JSONObject;

public class ParentBusGpsActivity extends AppCompatActivity {
    private CampusUi ui;
    private SessionStore session;
    private LinearLayout container;
    private TextView statusTv;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        session = new SessionStore(this);

        ui = new CampusUi(this);
        ui.header("School bus");
        statusTv = ui.text("",14,ui.muted,false);
        statusTv.setAccessibilityLiveRegion(android.view.View.ACCESSIBILITY_LIVE_REGION_POLITE);
        ui.body.addView(statusTv); ui.gap(ui.body,10);
        Button refreshBtn = ui.button("Refresh location",false);
        refreshBtn.setOnClickListener(v->loadLiveGps()); ui.body.addView(refreshBtn); ui.gap(ui.body,12);
        container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        ui.body.addView(container);

        ui.portal(ParentDashboardActivity.class, "Back", () -> finish());

        loadLiveGps();
    }

    private void loadLiveGps() {
        statusTv.setText("Updating bus locations…");
        new Thread(() -> {
            try {
                ErpApiClient.ApiResult gpsRes = session.request("/api/v1/gps/live", "GET", null);
                ErpApiClient.ApiResult routeRes = session.request("/api/v1/transport/routes", "GET", null);

                runOnUiThread(() -> {
                    container.removeAllViews();
                    if (!gpsRes.isOk() || gpsRes.json == null) {
                        statusTv.setText("Bus locations are unavailable. Try refreshing.");
                        return;
                    }
                    JSONArray vehicles = gpsRes.json.optJSONArray("vehicles");
                    JSONArray routes = routeRes.json != null ? routeRes.json.optJSONArray("routes") : null;
                    int count = vehicles != null ? vehicles.length() : 0;
                    statusTv.setText("Tracking " + count + " live school vehicle(s)");

                    if (vehicles != null) {
                        for (int i = 0; i < vehicles.length(); i++) {
                            JSONObject v = vehicles.optJSONObject(i);
                            if (v == null) continue;
                            LinearLayout card = ui.panel();
                            card.addView(UiFactory.makeBadge(this, v.optString("trip_status", "en_route").toUpperCase(), "#10B981", "#FFFFFF"));
                            TextView vt = UiFactory.makeTitle(this, v.optString("vehicle_number") + " — " + v.optString("route_name", "Campus Bus"), 16, ui.ink);
                            vt.setPadding(0, UiFactory.dp(this, 8), 0, 0);
                            card.addView(vt);
                            card.addView(UiFactory.makeSubtitle(this,
                                    "Driver: " + (v.isNull("driver_name") ? "Unassigned" : v.optString("driver_name"))
                                            + "\nNext Stop: " + (v.isNull("next_stop") ? "Not reported" : v.optString("next_stop")) + (v.isNull("eta_minutes") ? "" : " (ETA " + v.optInt("eta_minutes") + " min)")
                                            + "\nSpeed: " + (v.isNull("speed_kmh") ? "Not reported" : v.optDouble("speed_kmh")+" km/h") + " • Coords: "
                                            + (v.isNull("latitude") || v.isNull("longitude") ? "Awaiting fix" : v.optString("latitude")+", "+v.optString("longitude")),
                                    ui.muted));
                            double lat=v.optDouble("latitude"), lon=v.optDouble("longitude");
                            if (Double.isFinite(lat) && Double.isFinite(lon) && Math.abs(lat)<=90 && Math.abs(lon)<=180) {
                                Button map=ui.button("Open street map",false);
                                map.setOnClickListener(t->{
                                    android.content.Intent open=new android.content.Intent(android.content.Intent.ACTION_VIEW,
                                            android.net.Uri.parse("https://www.openstreetmap.org/?mlat="+lat+"&mlon="+lon+"#map=16/"+lat+"/"+lon));
                                    try{startActivity(open);}catch(android.content.ActivityNotFoundException ex){statusTv.setText("No map browser available.");}
                                });
                                card.addView(map);
                            }
                            container.addView(card); ui.gap(container,8);
                        }
                    }

                    if (routes != null) {
                        for (int i = 0; i < routes.length(); i++) {
                            JSONObject r = routes.optJSONObject(i);
                            if (r == null) continue;
                            LinearLayout rCard = ui.panel();
                            rCard.addView(UiFactory.makeTitle(this, r.optString("route_name"), 15, ui.ink));
                            JSONArray stops = r.optJSONArray("stops");
                            StringBuilder sb = new StringBuilder();
                            if (stops != null) {
                                for (int s = 0; s < stops.length(); s++) {
                                    if (s > 0) sb.append("  →  ");
                                    sb.append(stops.optString(s));
                                }
                            }
                            rCard.addView(UiFactory.makeSubtitle(this,
                                    "Driver Phone: " + (r.isNull("driver_phone") ? "Not provided" : r.optString("driver_phone")) + "\nStops: " + sb.toString(),
                                    ui.muted));
                            container.addView(rCard); ui.gap(container,8);
                        }
                    }
                });
            } catch (Exception ex) {
                runOnUiThread(() -> statusTv.setText("Error: " + ex.getMessage()));
            }
        }).start();
    }
}
