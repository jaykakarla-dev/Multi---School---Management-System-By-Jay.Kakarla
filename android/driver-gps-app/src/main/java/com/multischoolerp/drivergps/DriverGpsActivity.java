package com.multischoolerp.drivergps;

import android.Manifest;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Handler;
import android.os.Looper;
import android.widget.ArrayAdapter;
import android.widget.Spinner;
import java.util.ArrayList;
import android.graphics.Color;
import android.os.Bundle;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import com.multischoolerp.core.ErpApiClient;
import com.multischoolerp.core.SessionStore;
import com.multischoolerp.core.CampusUi;
import org.json.JSONObject;

public class DriverGpsActivity extends AppCompatActivity {
    private SessionStore session;
    private TextView telemetryStatusTv;
    private final ArrayList<String> deviceCodes = new ArrayList<>();
    private LocationListener pending;
    private Button shareButton;
    private boolean sharing;
    private final Handler handler = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        session = new SessionStore(this);

        CampusUi ui = new CampusUi(this);
        ui.header("Driver portal");
        TextView routeName = ui.text("Loading route…",26,Color.WHITE,true);
        TextView vehicle = ui.text(session.getFullName(),14,0xFFE3EEE7,false);
        LinearLayout banner = ui.spotlight("Assigned route",routeName,vehicle);
        if (banner.getChildCount() > 1) ((android.widget.ImageView)banner.getChildAt(1)).setImageResource(com.multischoolerp.core.R.drawable.atlas_journey);
        ui.section("Location sharing");
        LinearLayout controls = ui.panel();
        controls.addView(ui.text("Route",14,ui.ink,true));
        Spinner route = new Spinner(this);
        route.setContentDescription("Assigned route");
        route.setMinimumHeight(ui.dp(48));
        controls.addView(route);
        ui.gap(controls,8);
        telemetryStatusTv = ui.text("Ready to share your location",14,ui.muted,false);
        telemetryStatusTv.setAccessibilityLiveRegion(android.view.View.ACCESSIBILITY_LIVE_REGION_POLITE);
        controls.addView(telemetryStatusTv); ui.gap(controls,12);
        shareButton = ui.button("Start live sharing while open",true);
        shareButton.setOnClickListener(v->{
            if(sharing){stopLocation();telemetryStatusTv.setText("Sharing stopped.");}
            else locate(route.getSelectedItemPosition(),"tracking");
        });
        controls.addView(shareButton); ui.gap(controls,8);
        Button once = ui.button("Share current location once",false);
        once.setOnClickListener(v->locate(route.getSelectedItemPosition(),"en_route"));
        controls.addView(once); ui.body.addView(controls);
        ui.section("Safety");
        ui.item(ui.body,"Send SOS alert","Notify the school with your current location",com.multischoolerp.core.R.drawable.atlas_alert,()->
            new androidx.appcompat.app.AlertDialog.Builder(this).setTitle("Send an SOS alert?")
                .setMessage("Your current location will be sent to the school.")
                .setNegativeButton("Cancel",null).setPositiveButton("Send SOS",(dialog,which)->locate(route.getSelectedItemPosition(),"sos_alert")).show());
        ui.portal(DriverGpsActivity.class,"Route",()->route.performClick());
        new Thread(() -> {
            try {
                var result = session.request("/api/v1/transport/routes", "GET", null);
                if (!result.isOk() || result.json == null) throw new Exception("Assigned routes unavailable. Check your sign-in.");
                var rows = result.json.getJSONArray("routes");
                var labels = new ArrayList<String>(); var codes = new ArrayList<String>();
                var names = new ArrayList<String>(); var vehicles = new ArrayList<String>();
                for (int i=0;i<rows.length();i++) {
                    var item=rows.getJSONObject(i); if(item.isNull("gps_device_code") || item.optInt("driver_user_id")!=session.getUserId()) continue;
                    names.add(item.getString("route_name")); vehicles.add(item.getString("vehicle_number")); codes.add(item.getString("gps_device_code")); labels.add(item.getString("route_name")+" · "+item.getString("vehicle_number"));
                }
                runOnUiThread(()->{deviceCodes.addAll(codes);route.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,labels));
                    if(labels.isEmpty()) { routeName.setText("No assigned route"); telemetryStatusTv.setText("Contact your transport administrator."); }
                    else { routeName.setText(names.get(0)); vehicle.setText(vehicles.get(0)+" · "+session.getFullName()); }
                    route.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener(){
                        public void onNothingSelected(android.widget.AdapterView<?> parent) {}
                        public void onItemSelected(android.widget.AdapterView<?> parent,android.view.View view,int position,long id) {
                            routeName.setText(names.get(position)); vehicle.setText(vehicles.get(position)+" · "+session.getFullName());
                            if(sharing){stopLocation();telemetryStatusTv.setText("Route changed. Start sharing for the selected route.");}
                        }
                    });});
            } catch(Exception ex){runOnUiThread(()->{routeName.setText("Route unavailable"); telemetryStatusTv.setText(ex.getMessage());});}
        }).start();
    }

    private void stopLocation() {
        if(pending != null) ((LocationManager)getSystemService(LOCATION_SERVICE)).removeUpdates(pending);
        pending=null; sharing=false; handler.removeCallbacksAndMessages(null);
        if(shareButton!=null) shareButton.setText("Start live sharing while open");
    }
    @Override protected void onStop(){ stopLocation(); super.onStop(); }

    private void locate(int index,String status) {
        if(index<0 || index>=deviceCodes.size()){telemetryStatusTv.setText("Select an assigned route.");return;}
        if(checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)!=PackageManager.PERMISSION_GRANTED &&
           checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)!=PackageManager.PERMISSION_GRANTED){
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},10);
            telemetryStatusTv.setText("Allow location, then tap the action again.");return;
        }
        stopLocation();
        LocationManager manager=(LocationManager)getSystemService(LOCATION_SERVICE);
        String provider=checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED && manager.isProviderEnabled(LocationManager.GPS_PROVIDER)
            ? LocationManager.GPS_PROVIDER : LocationManager.NETWORK_PROVIDER;
        if(!manager.isProviderEnabled(provider)){telemetryStatusTv.setText("Turn on device location to share a position.");return;}
        String device=deviceCodes.get(index);
        sharing="tracking".equals(status);
        if (sharing) shareButton.setText("Stop live sharing");
        pending=new LocationListener(){
            public void onLocationChanged(Location location){
                handler.removeCallbacksAndMessages(null);
                if(sharing) sendPing(device,"en_route",location);
                else {stopLocation();sendPing(device,status,location);}
            }
            public void onStatusChanged(String provider,int status,Bundle extras){}
            public void onProviderEnabled(String provider){}
            public void onProviderDisabled(String provider){stopLocation();telemetryStatusTv.setText("Device location is disabled.");}
        };
        telemetryStatusTv.setText("Waiting for the device location…");
        manager.requestLocationUpdates(provider,sharing ? 15000L : 0L,0,pending,Looper.getMainLooper());
        handler.postDelayed(()->{stopLocation();telemetryStatusTv.setText("No location fix received. Try again outdoors.");},30000);
    }

    private void sendPing(String deviceCode,String tripStatus,Location fix) {
        double lat=fix.getLatitude(), lng=fix.getLongitude();
        telemetryStatusTv.setText("Transmitting GPS (" + String.format("%.5f, %.5f", lat, lng) + ")...");
        new Thread(() -> {
            try {
                JSONObject body = new JSONObject();
                body.put("deviceCode", deviceCode);
                body.put("latitude", lat);
                body.put("longitude", lng);
                if(fix.hasSpeed()) body.put("speedKmh", Math.min(200,fix.getSpeed()*3.6));
                if(fix.hasBearing()) body.put("headingDeg", Math.round(fix.getBearing()));
                body.put("tripStatus", tripStatus);
                ErpApiClient.ApiResult res = session.request("/api/v1/gps/ingest", "POST", body);
                runOnUiThread(() -> {
                    if (res.isOk()) {
                        telemetryStatusTv.setTextColor(Color.parseColor("#059669"));
                        telemetryStatusTv.setText("Synced OK (" + tripStatus + "): " + String.format("%.5f, %.5f", lat, lng));
                    } else {
                        telemetryStatusTv.setTextColor(Color.parseColor("#DC2626"));
                        telemetryStatusTv.setText("Location could not be sent. Check your school connection and try again.");
                    }
                });
            } catch (Exception ex) {
                runOnUiThread(() -> telemetryStatusTv.setText("Error: " + ex.getMessage()));
            }
        }).start();
    }
}
