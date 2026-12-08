package com.multischoolerp.core;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;

public class SessionStore {
    private static final String PREFS = "ms_erp_session";
    private final SharedPreferences prefs;

    public SessionStore(Context context) {
        this.prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public String getServerUrl() {
        return prefs.getString("server_url", "http://10.0.2.2:4000");
    }

    public String getSchoolAddress() { return prefs.getString("school_address", prefs.getString("server_url", "")); }
    public void setSchoolAddress(String address) { prefs.edit().putString("school_address", address).apply(); }

    public void setServerUrl(String url) {
        prefs.edit().putString("server_url", url.trim()).apply();
    }

    private static final Object ROTATION = new Object();

    public ErpApiClient.ApiResult request(String path, String method, JSONObject payload) throws Exception {
        String origin = getServerUrl(), token = getAccessToken();
        int workspace = getWorkspaceId();
        ErpApiClient.ApiResult response = ErpApiClient.request(origin,path,method,token,workspace,payload);
        if (response.status != 401) return response;
        synchronized (ROTATION) {
            if (!origin.equals(getServerUrl()) || !isLoggedIn()) return response;
            if (token.equals(getAccessToken())) {
                String refresh = prefs.getString("refresh_token","");
                if (refresh.isEmpty()) return response;
                ErpApiClient.ApiResult rotated=ErpApiClient.request(origin,"/api/v1/auth/refresh","POST",null,workspace,new JSONObject().put("refreshToken",refresh));
                if (!rotated.isOk() || rotated.json==null) return response;
                if (!refresh.equals(prefs.getString("refresh_token",""))) return response;
                saveLogin(rotated.json.getString("accessToken"),rotated.json.getString("refreshToken"),rotated.json.getJSONObject("user"));
            }
            token = getAccessToken();
        }
        return ErpApiClient.request(origin,path,method,token,workspace,payload);
    }

    public void saveLogin(String token, String refreshToken, JSONObject user) {
        JSONObject activeWs = user.optJSONObject("activeWorkspace");
        JSONArray workspaces = user.optJSONArray("workspaces");
        prefs.edit()
                .putString("access_token", token)
                .putString("refresh_token", refreshToken)
                .putInt("user_id", user.optInt("userId", 0))
                .putString("full_name", user.optString("fullName", "ERP User"))
                .putString("email", user.optString("email", ""))
                .putString("user_type", user.optString("userType", ""))
                .putInt("workspace_id", user.optInt("activeWorkspaceId", 0))
                .putString("workspace_name", activeWs != null ? activeWs.optString("workspaceName", "Workspace") : "Workspace")
                .putString("role_name", activeWs != null ? activeWs.optString("roleName", "") : "")
                .putString("workspaces_json", workspaces != null ? workspaces.toString() : "[]")
                .apply();
    }

    public void clear() {
        String url = getServerUrl();
        String address = getSchoolAddress();
        prefs.edit().clear().putString("school_address",address).putString("server_url", url).apply();
    }

    public boolean allowsModule(String endpoint) {
        if ("super_admin".equals(getUserType()) || "ACTIVITY:LEAVE".equals(endpoint)) return true;
        String[] parts = endpoint.split("/");
        String key = "ACTIVITY:GPS".equals(endpoint) ? "gps" : parts.length > 3 ? parts[3] : "";
        if (key.equals("academics") || key.equals("certificates")) key = "exams";
        if (key.equals("admissions")) key = "students";
        try {
            JSONArray workspaces = new JSONArray(getWorkspacesJson());
            for (int i=0;i<workspaces.length();i++) {
                JSONObject ws=workspaces.getJSONObject(i);
                if (ws.optInt("workspaceId") != getWorkspaceId()) continue;
                JSONObject perms=ws.optJSONObject("permissions");
                if (perms==null) return false;
                JSONObject rule = perms.optJSONObject(key), all = perms.optJSONObject("*");
                return (rule != null && rule.optBoolean("view")) || (all != null && all.optBoolean("view"));
            }
        } catch (org.json.JSONException ignored) {}
        return false;
    }

    public String getAccessToken() { return prefs.getString("access_token", ""); }
    public int getUserId() { return prefs.getInt("user_id", 0); }
    public String getFullName() { return prefs.getString("full_name", ""); }
    public String getEmail() { return prefs.getString("email", ""); }
    public String getUserType() { return prefs.getString("user_type", ""); }
    public int getWorkspaceId() { return prefs.getInt("workspace_id", 0); }
    public String getWorkspaceName() { return prefs.getString("workspace_name", ""); }
    public String getRoleName() { return prefs.getString("role_name", ""); }
    public String getWorkspacesJson() { return prefs.getString("workspaces_json", "[]"); }
    public boolean isLoggedIn() { return !getAccessToken().isEmpty(); }
}
