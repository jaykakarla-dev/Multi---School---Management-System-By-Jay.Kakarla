package com.multischoolerp.drivergps;

import com.multischoolerp.core.SchoolLoginActivity;

public class DriverLoginActivity extends SchoolLoginActivity {
    protected String portalRole() { return "driver"; }
    protected String portalTitle() { return "Driver GPS"; }
    protected Class<?> dashboard() { return DriverGpsActivity.class; }
}
