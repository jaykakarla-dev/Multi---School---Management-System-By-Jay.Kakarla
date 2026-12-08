package com.multischoolerp.parentstudent;

import android.os.Bundle;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import com.multischoolerp.core.ErpApiClient;
import com.multischoolerp.core.SessionStore;
import com.multischoolerp.core.UiFactory;
import com.multischoolerp.core.CampusUi;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.List;

public class ParentLeaveActivity extends AppCompatActivity {
    private CampusUi ui;
    private SessionStore session;
    private final List<Integer> studentIds = new ArrayList<>();
    private final List<String> studentNames = new ArrayList<>();
    private Spinner studentSpinner;
    private Spinner typeSpinner;
    private TextView statusTv;
    private LinearLayout listBox;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        session = new SessionStore(this);

        ui = new CampusUi(this);
        ui.header("Request leave");
        statusTv = ui.text("",14,ui.muted,false);
        statusTv.setAccessibilityLiveRegion(android.view.View.ACCESSIBILITY_LIVE_REGION_POLITE);
        ui.body.addView(statusTv); ui.gap(ui.body,10);
        LinearLayout formCard = ui.panel();
        formCard.addView(ui.text("Student",14,ui.ink,true));
        studentSpinner = new Spinner(this); studentSpinner.setMinimumHeight(ui.dp(48));
        formCard.addView(studentSpinner);

        formCard.addView(ui.text("Leave type",14,ui.ink,true));
        typeSpinner = new Spinner(this); typeSpinner.setMinimumHeight(ui.dp(48));
        typeSpinner.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item,
                new String[]{"Sick", "Medical", "Family Event", "Travel", "Casual"}));
        formCard.addView(typeSpinner);

        String today = java.time.LocalDate.now().toString();
        EditText fromEt = ui.field(formCard,"From date","YYYY-MM-DD",android.text.InputType.TYPE_CLASS_DATETIME);
        fromEt.setText(today);
        EditText toEt = ui.field(formCard,"To date","YYYY-MM-DD",android.text.InputType.TYPE_CLASS_DATETIME);
        toEt.setText(today);
        EditText reasonEt = ui.field(formCard,"Reason","Short reason for leave",android.text.InputType.TYPE_CLASS_TEXT);
        EditText letterEt = ui.field(formCard,"Letter","Message to the school office",android.text.InputType.TYPE_CLASS_TEXT);
        letterEt.setSingleLine(false); letterEt.setMinLines(3); letterEt.setGravity(android.view.Gravity.TOP);
        ui.gap(formCard,12);
        Button submitBtn = ui.button("Send leave request",true);
        submitBtn.setOnClickListener(v -> {
            if (studentIds.isEmpty()) {
                statusTv.setText("No linked student profile found.");
                return;
            }
            int selected = studentSpinner.getSelectedItemPosition();
            if (selected < 0 || selected >= studentIds.size()) {statusTv.setText("Choose a student.");return;}
            try {
                if(java.time.LocalDate.parse(toEt.getText().toString()).isBefore(java.time.LocalDate.parse(fromEt.getText().toString()))) {
                    toEt.setError("Choose an end date on or after the start date.");return;
                }
            } catch(java.time.DateTimeException invalid) {statusTv.setText("Enter dates in YYYY-MM-DD format.");return;}
            if (reasonEt.getText().toString().trim().isEmpty()) {reasonEt.setError("Enter a reason.");return;}
            if (letterEt.getText().toString().trim().isEmpty()) {letterEt.setError("Enter a message.");return;}
            JSONObject body = new JSONObject();
            try {
                body.put("studentId",studentIds.get(selected)); body.put("leaveType",typeSpinner.getSelectedItem().toString());
                body.put("startDate",fromEt.getText().toString()); body.put("endDate",toEt.getText().toString());
                body.put("reason",reasonEt.getText().toString().trim()); body.put("letterBody",letterEt.getText().toString().trim());
            } catch(org.json.JSONException invalid){statusTv.setText("Check the request details.");return;}
            submitBtn.setEnabled(false);
            statusTv.setText("Sending leave letter...");
            new Thread(() -> {
                try {
                    ErpApiClient.ApiResult res = session.request("/api/v1/student-leaves", "POST", body);
                    runOnUiThread(() -> {
                        submitBtn.setEnabled(true);
                        if (res.isOk()) {
                            reasonEt.setText("");
                            letterEt.setText("");
                            statusTv.setText("Leave request sent to the school office.");
                            loadLeaves();
                        } else {
                            statusTv.setText("The school could not accept this request. Check the dates and details.");
                        }
                    });
                } catch (Exception ex) {
                    runOnUiThread(() -> {
                        submitBtn.setEnabled(true);
                        statusTv.setText("Network error: " + ex.getMessage());
                    });
                }
            }).start();
        });
        formCard.addView(submitBtn);
        ui.body.addView(formCard);

        listBox = new LinearLayout(this);
        listBox.setOrientation(LinearLayout.VERTICAL);
        ui.body.addView(listBox);

        ui.portal(ParentDashboardActivity.class, "Back", () -> finish());

        loadStudents();
        loadLeaves();
    }

    private void loadStudents() {
        new Thread(() -> {
            try {
                ErpApiClient.ApiResult res = session.request("/api/v1/students", "GET", null);
                runOnUiThread(() -> {
                    studentIds.clear();
                    studentNames.clear();
                    if (res.isOk() && res.json != null) {
                        JSONArray arr = res.json.optJSONArray("students");
                        if (arr != null) {
                            for (int i = 0; i < arr.length(); i++) {
                                JSONObject s = arr.optJSONObject(i);
                                if (s != null) {
                                    studentIds.add(s.optInt("id"));
                                    studentNames.add(s.optString("full_name") + " (" + s.optString("class_name") + ")");
                                }
                            }
                        }
                    }
                    studentSpinner.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, studentNames));
                });
            } catch (Exception error) {runOnUiThread(()->statusTv.setText("Student profiles could not be loaded."));}
        }).start();
    }

    private void loadLeaves() {
        new Thread(() -> {
            try {
                ErpApiClient.ApiResult res = session.request("/api/v1/student-leaves", "GET", null);
                runOnUiThread(() -> {
                    listBox.removeAllViews();
                    if (!res.isOk() || res.json == null) return;
                    JSONArray arr = res.json.optJSONArray("leaves");
                    if (arr == null) return;
                    ui.gap(listBox,16); listBox.addView(ui.text("Submitted requests · " + arr.length(),18,ui.ink,true)); ui.gap(listBox,8);
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject lv = arr.optJSONObject(i);
                        if (lv == null) continue;
                        LinearLayout card = ui.panel();
                        String st = lv.optString("status", "pending").toUpperCase();
                        String badgeColor = "APPROVED".equals(st) ? "#10B981" : ("REJECTED".equals(st) ? "#EF4444" : "#F59E0B");
                        card.addView(UiFactory.makeBadge(this, lv.optString("leave_type") + " • " + st, badgeColor, "#FFFFFF"));
                        TextView rt = UiFactory.makeTitle(this, lv.optString("student_name") + ": " + lv.optString("reason"), 14, ui.ink);
                        rt.setPadding(0, UiFactory.dp(this, 6), 0, 0);
                        card.addView(rt);
                        card.addView(UiFactory.makeSubtitle(this,
                                lv.optString("start_date").substring(0, Math.min(10, lv.optString("start_date").length()))
                                        + " -> " + lv.optString("end_date").substring(0, Math.min(10, lv.optString("end_date").length()))
                                        + "\n" + lv.optString("letter_body"),
                                ui.muted));
                        String rem = lv.optString("school_remarks", "");
                        if (!rem.isEmpty() && !"null".equals(rem)) {
                            card.addView(UiFactory.makeSubtitle(this, "School Note: " + rem, ui.accent));
                        }
                        listBox.addView(card); ui.gap(listBox,8);
                    }
                });
            } catch (Exception error) {runOnUiThread(()->statusTv.setText("Submitted requests could not be loaded."));}
        }).start();
    }
}
