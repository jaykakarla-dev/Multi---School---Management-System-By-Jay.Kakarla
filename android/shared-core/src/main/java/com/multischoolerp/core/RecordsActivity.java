package com.multischoolerp.core;

import android.os.Bundle;
import android.widget.*;
import androidx.appcompat.app.AppCompatActivity;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Iterator;

public abstract class RecordsActivity extends AppCompatActivity {
    protected abstract Class<?> dashboard();
    private CampusUi ui;
    private SessionStore session;
    private LinearLayout list;
    private TextView status;
    private String endpoint;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        session = new SessionStore(this);
        ui = new CampusUi(this);
        endpoint = getIntent().getStringExtra("endpoint");
        String title = getIntent().getStringExtra("title");
        ui.header(title == null ? "School records" : title);
        status = ui.text("",14,ui.muted,false);
        status.setAccessibilityLiveRegion(android.view.View.ACCESSIBILITY_LIVE_REGION_POLITE);
        ui.body.addView(status); ui.gap(ui.body,10); list=ui.column(); ui.body.addView(list);
        ui.portal(dashboard(),"Back",this::finish);
        load();
    }
    private void load() {
        list.removeAllViews(); status.setText("Loading records…");
        new Thread(()->{
            try {
                var result=session.request(endpoint == null ? "/api/v1/students" : endpoint,"GET",null);
                runOnUiThread(()->{
                    if(isFinishing() || isDestroyed()) return;
                    if(result.isOk() && result.json != null) render(result.json);
                    else unavailable(result.status==403 ? "Your role cannot view these records." : "School records could not be loaded.");
                });
            } catch(Exception error) {runOnUiThread(()->{if(!isFinishing() && !isDestroyed())unavailable("Could not reach your school.");});}
        }).start();
    }
    private void unavailable(String message) {
        status.setText(message); Button retry=ui.button("Try again",false);
        retry.setOnClickListener(v->load()); list.addView(retry);
    }
    private void render(JSONObject data) {
        JSONArray rows=null;
        Iterator<String> keys=data.keys();
        while(keys.hasNext() && rows==null) rows=data.optJSONArray(keys.next());
        if(rows==null){
            String summary=UiFactory.describeRecord(data);
            status.setText(summary.isEmpty() ? "No record details available." : "Record details");
            if(!summary.isEmpty()) list.addView(ui.text(summary,16,ui.ink,false));
            return;
        }
        status.setText(rows.length()==0 ? "No records available." : rows.length()+(rows.length()==1 ? " record" : " records"));
        for(int i=0;i<rows.length();i++){
            JSONObject row=rows.optJSONObject(i);
            if(row==null) continue;
            String heading="Record "+(i+1);
            for(String key:new String[]{"title","full_name","name","vehicle_number","person_name","subject_name","route_name"})
                if(!row.isNull(key) && !row.optString(key).isEmpty()){ heading=row.optString(key); break; }
            LinearLayout card=ui.panel(); card.addView(ui.text(heading,16,ui.ink,true));
            String details=UiFactory.describeRecord(row);
            if(!details.isEmpty()){ui.gap(card,6); card.addView(ui.text(details,14,ui.muted,false));}
            list.addView(card); ui.gap(list,8);
        }
    }
}
