package com.multischoolerp.core;

import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.widget.*;
import androidx.appcompat.app.AppCompatActivity;
import org.json.JSONObject;
import java.net.URI;

public abstract class SchoolLoginActivity extends AppCompatActivity {
    protected abstract String portalRole();
    protected abstract String portalTitle();
    protected abstract Class<?> dashboard();

    private boolean permits(String role) {
        if ("family".equals(portalRole())) return "student".equals(role) || "parent".equals(role);
        if ("driver".equals(portalRole())) return "driver".equals(role);
        return "staff".equals(role) || "teacher".equals(role) || "school_admin".equals(role) || "super_admin".equals(role);
    }

    private void openDashboard() { startActivity(new Intent(this, dashboard())); finish(); }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        SessionStore session = new SessionStore(this);
        Uri link = getIntent().getData();
        String requested = link != null && ("multischool-" + portalRole()).equals(link.getScheme()) && "connect".equals(link.getHost()) ? link.getQueryParameter("school") : null;
        if (requested == null && session.isLoggedIn() && permits(session.getUserType())) { openDashboard(); return; }
        CampusUi ui = new CampusUi(this);
        ui.scroll.setFitsSystemWindows(true);
        ui.header("Campus Atlas");
        ui.spotlight("School sign-in",ui.text(portalTitle(),28,Color.WHITE,true),
                ui.text("Use your school account to continue.",14,0xFFE3EEE7,false));
        ui.gap(ui.body,18);
        LinearLayout form = ui.panel(); ui.body.addView(form);
        EditText address = ui.field(form,"School address","https://school.example",InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        address.setText(requested != null ? requested : session.getSchoolAddress());
        EditText email = ui.field(form,"School email","name@school.edu",InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        EditText password = ui.field(form,"Password","Enter password",InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        TextView status = ui.text("",14,ui.muted,false);
        status.setAccessibilityLiveRegion(android.view.View.ACCESSIBILITY_LIVE_REGION_POLITE);
        form.addView(status); ui.gap(form,8);
        Button submit = ui.button("Sign in",true);
        form.addView(submit); ui.gap(ui.body,16);
        ui.body.addView(ui.text(getString(R.string.developer_credit),13,ui.muted,false));
        setContentView(ui.scroll);
        password.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_DONE);
        password.setOnEditorActionListener((view,action,event)->{
            if(action!=android.view.inputmethod.EditorInfo.IME_ACTION_DONE) return false;
            submit.performClick(); return true;
        });
        submit.setOnClickListener(v -> {
            ((android.view.inputmethod.InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(password.getWindowToken(),0);
            final String target = address.getText().toString().trim(), account = email.getText().toString().trim(), secret = password.getText().toString();
            if (account.isEmpty() || secret.isEmpty()) {status.setText("Enter your school email and password.");return;}
            submit.setEnabled(false); status.setText("Connecting to school…");
            new Thread(() -> {
                try {
                    URI uri = new URI(target);
                    String host = uri.getHost();
                    boolean development = host != null && (host.equals("localhost") || host.equals("10.0.2.2") || host.equals("127.0.0.1"));
                    if (host == null || uri.getUserInfo() != null || uri.getQuery()!=null || uri.getFragment()!=null ||
                        !("https".equals(uri.getScheme()) || development && "http".equals(uri.getScheme()))) throw new Exception("Enter the HTTPS address supplied by your school.");
                    String path = uri.getPath() == null ? "" : uri.getPath();
                    String origin = new URI(uri.getScheme(), null,host,uri.getPort(),null,null,null).toASCIIString();
                    int expected = 0;
                    if (path.matches("/sites/[a-z0-9-]+(/downloads)?/?")) {
                        ErpApiClient.ApiResult info = ErpApiClient.request(origin,"/api/v1/public/websites/" + path.split("/")[2],"GET",null,0,null);
                        if (!info.isOk() || info.json == null || info.json.optJSONObject("website") == null) throw new Exception("School website unavailable.");
                        expected = info.json.getJSONObject("website").optInt("school_id",0);
                        if (expected <= 0) throw new Exception("This website is not assigned to a school.");
                    } else if (path.matches("/schools/[a-z0-9-]+/downloads/?")) {
                        var directory=ErpApiClient.request(origin,"/api/v1/public/schools","GET",null,0,null);
                        if(directory.json==null || !directory.isOk()) throw new Exception("School directory unavailable.");
                        var schools=directory.json.getJSONArray("schools");
                        for(int i=0;i<schools.length();i++){var school=schools.getJSONObject(i);if(school.getString("slug").equals(path.split("/")[2])) expected=school.getInt("id");}
                        if(expected<=0) throw new Exception("School unavailable.");
                    } else if (!path.isEmpty() && !"/".equals(path)) throw new Exception("Use the school setup link or the server address.");
                    JSONObject body = new JSONObject().put("email",account).put("password",secret);
                    ErpApiClient.ApiResult result = ErpApiClient.request(origin,"/api/v1/auth/login","POST",null,0,body);
                    if (!result.isOk() || result.json == null) throw new Exception(result.json == null ? "School server unavailable." : result.json.optString("error","Sign-in failed."));
                    JSONObject user = result.json.getJSONObject("user");
                    String role = user.getString("userType");
                    if (!permits(role)) throw new Exception("Use the app assigned to your account role.");
                    final String refresh = result.json.optString("refreshToken");
                    if (expected > 0 && user.optInt("schoolId") != expected) {
                        var bindings=user.getJSONArray("workspaces"); int binding=0;
                        for(int i=0;i<bindings.length();i++){var ws=bindings.getJSONObject(i);if(ws.optInt("schoolId")==expected){binding=ws.getInt("workspaceId");break;}}
                        if(binding==0) throw new Exception("This account belongs to another school.");
                        var switched=ErpApiClient.request(origin,"/api/v1/auth/switch-workspace","POST",result.json.getString("accessToken"),0,new JSONObject().put("workspaceId",binding));
                        if(!switched.isOk() || switched.json==null) throw new Exception("School workspace unavailable.");
                        result=switched;user=result.json.getJSONObject("user");
                    }
                    final JSONObject activeUser=user;
                    final String token = result.json.getString("accessToken");
                    runOnUiThread(() -> { if(isFinishing() || isDestroyed()) return; session.setServerUrl(origin); session.setSchoolAddress(target); session.saveLogin(token,refresh,activeUser); openDashboard(); });
                } catch (Exception error) { runOnUiThread(() -> { if(isFinishing() || isDestroyed()) return; submit.setEnabled(true); status.setText(error.getMessage()); }); }
            }).start();
        });
    }
}
