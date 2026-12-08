package com.multischoolerp.core;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

public final class ErpApiClient {
    private ErpApiClient() {}

    public static class ApiResult {
        public final int status;
        public final String body;
        public final JSONObject json;

        public ApiResult(int status, String body) {
            this.status = status;
            this.body = body;
            JSONObject parsed = null;
            try {
                parsed = new JSONObject(body);
            } catch (Exception ignored) {}
            this.json = parsed;
        }

        public boolean isOk() {
            return status >= 200 && status < 300;
        }
    }

    public static ApiResult request(String baseUrl, String path, String method, String accessToken, int workspaceId, JSONObject payload) throws Exception {
        String fullUrl = baseUrl.replaceAll("/+$", "") + path;
        HttpURLConnection conn = (HttpURLConnection) new URL(fullUrl).openConnection();
        conn.setInstanceFollowRedirects(false);
        conn.setRequestMethod(method);
        conn.setConnectTimeout(8000);
        conn.setReadTimeout(10000);
        conn.setRequestProperty("Accept", "application/json");
        if (accessToken != null && !accessToken.isEmpty()) {
            conn.setRequestProperty("Authorization", "Bearer " + accessToken);
        }
        if (workspaceId > 0) {
            conn.setRequestProperty("X-Workspace-Id", String.valueOf(workspaceId));
        }
        if (payload != null) {
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            conn.setDoOutput(true);
            byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(bytes);
            }
        }

        int code = conn.getResponseCode();
        InputStream stream = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
        StringBuilder sb = new StringBuilder();
        if (stream != null) {
            try (BufferedReader br = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) {
                    sb.append(line).append('\n');
                }
            }
        }
        conn.disconnect();
        return new ApiResult(code, sb.toString().trim());
    }
}
