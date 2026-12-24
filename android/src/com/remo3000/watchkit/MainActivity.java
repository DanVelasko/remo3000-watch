package com.remo3000.watchkit;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.InputStream;

/**
 * REMO3000 Watch: the Watch Kit, full screen, as an app.
 *
 * The kit's pages are packed inside the app (assets/kit, made by build-web.mjs) and shown under a made-up
 * address that never leaves the watch. The kit keeps what you make in the app's own storage. There is no
 * account and no server. Links to anywhere else (Google Play, a web page) open outside, in the watch's own apps.
 * The crown arrives in the page as the F9 key by itself; Back is passed to the page as Escape.
 */
public class MainActivity extends Activity {
    static final String HOST = "watchkit.invalid";            // ".invalid" can never be a real site
    static final String START = "https://" + HOST + "/index.html?watch=1";
    WebView web;
    PermissionRequest waiting;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        web.setBackgroundColor(0xff000000);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String path = u.getPath(); if (path == null || path.equals("/")) path = "/index.html";
                if (path.contains("..")) return missing();
                try {
                    InputStream in = getAssets().open("kit" + path);
                    WebResourceResponse res = new WebResourceResponse(type(path), text(path) ? "utf-8" : null, in);
                    java.util.HashMap<String, String> h = new java.util.HashMap<>(); h.put("Cache-Control", "no-store"); res.setResponseHeaders(h);
                    return res;
                } catch (Exception e) { return missing(); }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try {
                    Intent i = "intent".equals(u.getScheme()) ? Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME) : new Intent(Intent.ACTION_VIEW, u);
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i);
                } catch (Exception e) { /* nothing on the watch opens it */ }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest r) {
                boolean mic = false;
                for (String x : r.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x)) mic = true;
                if (!mic || !HOST.equals(r.getOrigin().getHost())) { r.deny(); return; }
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) r.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
                else { waiting = r; requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, 1); }
            }
        });
        setContentView(web);
        web.requestFocus();
        if (saved == null) web.loadUrl(START); else web.restoreState(saved);
    }

    static WebResourceResponse missing() {
        WebResourceResponse r = new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
        r.setStatusCodeAndReasonPhrase(404, "Not Found"); return r;
    }
    static boolean text(String p) { return p.endsWith(".html") || p.endsWith(".js") || p.endsWith(".css") || p.endsWith(".json") || p.endsWith(".md") || p.endsWith(".svg"); }
    static String type(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".md")) return "text/markdown";
        if (p.endsWith(".mp4")) return "video/mp4";
        return "application/octet-stream";
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (waiting == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) waiting.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE }); else waiting.deny();
        waiting = null;
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("(function(){window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))})()", null);
    }

    @Override public void onWindowFocusChanged(boolean has) {
        super.onWindowFocusChanged(has);
        if (has) web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }
    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
}
