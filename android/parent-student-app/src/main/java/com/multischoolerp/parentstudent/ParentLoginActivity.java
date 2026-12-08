package com.multischoolerp.parentstudent;

import com.multischoolerp.core.SchoolLoginActivity;

public class ParentLoginActivity extends SchoolLoginActivity {
    protected String portalRole() { return "family"; }
    protected String portalTitle() { return "Family portal"; }
    protected Class<?> dashboard() { return ParentDashboardActivity.class; }
}
