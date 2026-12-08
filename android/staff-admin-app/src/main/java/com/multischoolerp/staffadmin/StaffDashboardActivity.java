package com.multischoolerp.staffadmin;

import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.widget.LinearLayout;
import androidx.appcompat.app.AppCompatActivity;
import com.multischoolerp.core.SessionStore;
import com.multischoolerp.core.CampusUi;

public class StaffDashboardActivity extends AppCompatActivity {
    private static final String[][] MODULES_16 = {
        {"Daily attendance", "/api/v1/attendance", "Student & faculty attendance", "Teaching and attendance"},
        {"ZKTeco Biometric Devices", "/api/v1/devices", "Sync status & terminals", "Teaching and attendance"},
        {"Gradebook & Exams", "/api/v1/exams", "Online tests, marks & grades", "Teaching and attendance"},
        {"Leave Approvals (HR)", "/api/v1/hr/overview", "Staff leave records and status", "Teaching and attendance"},
        {"Faculty Timetable", "/api/v1/academics/timetable", "Daily class slots & rooms", "Teaching and attendance"},
        {"School notices", "/api/v1/communication/notices", "Messages and circulars", "School community"},
        {"Parent messages", "/api/v1/communication/chat", "Direct parent threads", "School community"},
        {"Student directory", "/api/v1/students", "Student profiles and school records", "School community"},
        {"Admissions Pipeline", "/api/v1/admissions", "Demo site & walk-in leads", "School community"},
        {"Fee Invoices & Dues", "/api/v1/fees/invoices", "UPI collections & reminders", "School operations"},
        {"LMS & Online Classes", "/api/v1/lms/materials", "Study material & live links", "School operations"},
        {"Library Loans", "/api/v1/library", "Books catalog & issuing", "School operations"},
        {"Inventory & Barcodes", "/api/v1/inventory", "Stock, assets & maintenance", "School operations"},
        {"Hostel Allotments", "/api/v1/hostel", "Rooms & residential wardens", "School operations"},
        {"Live Fleet GPS", "/api/v1/gps/live", "Monitor campus bus locations", "School operations"},
        {"School reports", "/api/v1/reports", "View & export module reports", "School operations"},
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        SessionStore session = new SessionStore(this);

        CampusUi ui = new CampusUi(this);
        ui.header("Staff workspace");
        ui.spotlight(session.getWorkspaceName(),ui.text(session.getFullName(),26,Color.WHITE,true),
                ui.text(session.getRoleName(),14,0xFFE3EEE7,false));
        LinearLayout shortcuts = ui.row();
        if(session.allowsModule(MODULES_16[0][1]) || session.allowsModule(MODULES_16[2][1])) {
            ui.section("Classroom tools");
            for(int index : new int[]{0,2}) {
                String[] module=MODULES_16[index];
                if(session.allowsModule(module[1]))
                    ui.shortcut(shortcuts,module[0],CampusUi.moduleIcon(module[1]),()->openModule(module));
            }
            ui.body.addView(shortcuts);
        }
        android.widget.TextView firstSection = null;
        String lastGroup = "";
        for (String[] module : MODULES_16) {
            if (module==MODULES_16[0] || module==MODULES_16[2] || !session.allowsModule(module[1])) continue;
            String group = module[3];
            if (!group.equals(lastGroup)) {
                android.widget.TextView heading = ui.section(group);
                if (firstSection == null) firstSection = heading;
                lastGroup = group;
            }
            ui.item(ui.body,module[0],module[2],CampusUi.moduleIcon(module[1]),()->openModule(module));
        }
        if (firstSection == null && shortcuts.getChildCount()==0) ui.body.addView(ui.text("No modules assigned to this workspace.",16,ui.muted,false));
        final android.widget.TextView start = firstSection;
        ui.portal(StaffDashboardActivity.class,"Modules",()->ui.scroll.smoothScrollTo(0,start==null ? 0 : start.getTop()));
    }
    private void openModule(String[] module) {
        Intent intent = new Intent(this,StaffModuleActivity.class);
        intent.putExtra("title",module[0]); intent.putExtra("endpoint",module[1]);
        startActivity(intent);
    }
}
