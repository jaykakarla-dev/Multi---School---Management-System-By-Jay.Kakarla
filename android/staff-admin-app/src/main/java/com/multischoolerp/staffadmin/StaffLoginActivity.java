package com.multischoolerp.staffadmin;

import com.multischoolerp.core.SchoolLoginActivity;

public class StaffLoginActivity extends SchoolLoginActivity {
    protected String portalRole() { return "staff"; }
    protected String portalTitle() { return "Staff workspace"; }
    protected Class<?> dashboard() { return StaffDashboardActivity.class; }
}
