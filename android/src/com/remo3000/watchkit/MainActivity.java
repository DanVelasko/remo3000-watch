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
 * address that never leaves the watch. Until you connect, the kit keeps what you make in the app's own storage, with
 * no account and no server. Links to anywhere else (Google Play, a web page) open outside, in the watch's own apps.
 * The crown arrives in the page as the F9 key by itself; Back is passed to the page as Escape.
 *
 * Connecting to a computer: the kit's Settings can ask for a scan (ScanActivity). The code the kit shows on a
 * computer holds that kit's address and key. After you say yes, this app shows that kit instead of its own, and
 * remembers it. If the computer can't be reached, it goes back to the kit inside the watch.
 */
public class MainActivity extends Activity {
    static final String HOST = "watchkit.invalid";            // ".invalid" can never be a real site
    static final String START = "https://" + HOST + "/index.html?watch=1";
    WebView web;
    PermissionRequest waiting;
    AppBall ball;                  // the app ball, drawn by the app over the page while the apps page shows
    void js(String code) { web.evaluateJavascript(code, null); }
    String[] waitingWeb;
    volatile String carried = "";

    /** What the kit's page may ask of the watch: a scan, and going back to the kit inside the watch. Nothing else. */
    class Bridge {
        @android.webkit.JavascriptInterface public void scan() {
            runOnUiThread(new Runnable() { @Override public void run() { startActivityForResult(new Intent(MainActivity.this, ScanActivity.class), 7); } });
        }
        /** The camera, for an app: the picture comes back to the page as a "watchphoto" event holding a JPEG data address. */
        @android.webkit.JavascriptInterface public void photo() {
            runOnUiThread(new Runnable() { @Override public void run() { startActivityForResult(new Intent(MainActivity.this, ScanActivity.class).putExtra("photo", true), 8); } });
        }
        /** The same as a scan, with the address typed instead: it is still shown and asked about before anything loads. */
        @android.webkit.JavascriptInterface public void connect(final String address) {
            runOnUiThread(new Runnable() { @Override public void run() { ask(address); } });
        }
        /** Text onto the watch's clipboard, for pasting anywhere (the apps' Kit.copy). */
        @android.webkit.JavascriptInterface public void copy(final String text) {
            runOnUiThread(new Runnable() { @Override public void run() {
                android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                if (cm != null) cm.setPrimaryClip(android.content.ClipData.newPlainText("Watch Kit", text == null ? "" : text));
            } });
        }
        /** Whether the watch has a speech service to turn talk into text ("1" or ""). */
        @android.webkit.JavascriptInterface public String canListen() { return android.speech.SpeechRecognizer.isRecognitionAvailable(MainActivity.this) ? "1" : ""; }
        /** Listens once with the watch's own speech service; the page hears "watchspeech" events: partial, final, error. */
        @android.webkit.JavascriptInterface public void listen() {
            runOnUiThread(new Runnable() { @Override public void run() {
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, 2); return; }
                hear();
            } });
        }
        /** Keeps listening, phrase after phrase with no pause between, until stopListening: "watchspeech" events partial, phrase, then final. */
        @android.webkit.JavascriptInterface public void listenOn() {
            runOnUiThread(new Runnable() { @Override public void run() {
                keepOn = true;
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, 2); return; }
                hush(true); hear();
            } });
        }
        @android.webkit.JavascriptInterface public void stopListening() {
            runOnUiThread(new Runnable() { @Override public void run() {
                boolean was = keepOn; keepOn = false;
                if (ear != null) try { ear.stopListening(); } catch (Exception e) { }
                if (was) { hush(false); web.postDelayed(new Runnable() { @Override public void run() { if (!keepOn) heard("final", ""); } }, 700); }   // the last words get a moment to arrive
            } });
        }
        /** What is on the watch's clipboard now (to check a copy landed). */
        @android.webkit.JavascriptInterface public String clip() {
            try {
                android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                android.content.ClipData d = cm == null ? null : cm.getPrimaryClip();
                return d == null || d.getItemCount() == 0 ? "" : String.valueOf(d.getItemAt(0).coerceToText(MainActivity.this));
            } catch (Exception e) { return ""; }
        }
        /** Text to another app on the watch: the watch's own "send to" list. */
        @android.webkit.JavascriptInterface public void share(final String text) {
            runOnUiThread(new Runnable() { @Override public void run() {
                try { startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text == null ? "" : text), "Send")); } catch (Exception e) { }
            } });
        }
        /** The app ball, drawn by the app: the page hands it the places and the picture, covers it while a sheet is up, closes it on leaving. */
        @android.webkit.JavascriptInterface public boolean ballOpen(final String json) { runOnUiThread(new Runnable() { public void run() { ball.open(json); } }); return true; }
        @android.webkit.JavascriptInterface public void ballUpdate(final String json) { runOnUiThread(new Runnable() { public void run() { ball.update(json); } }); }
        @android.webkit.JavascriptInterface public void ballCover(final boolean on) { runOnUiThread(new Runnable() { public void run() { ball.cover(on); } }); }
        @android.webkit.JavascriptInterface public void ballClose() { runOnUiThread(new Runnable() { public void run() { ball.close(); } }); }
        /** This build's number. */
        /** An app asked for while away from the computer: kept here, and handed over when the watch next connects to it. */
        @android.webkit.JavascriptInterface public void wish(String json) {
            try { org.json.JSONArray l = new org.json.JSONArray(prefs().getString("wishes", "[]")); l.put(new org.json.JSONObject(json)); prefs().edit().putString("wishes", l.toString()).apply(); } catch (Exception e) { }
        }
        @android.webkit.JavascriptInterface public String wishes() { return prefs().getString("wishes", "[]"); }
        @android.webkit.JavascriptInterface public void clearWishes() { prefs().edit().remove("wishes").apply(); }
        @android.webkit.JavascriptInterface public String version() {
            try { return String.valueOf(getPackageManager().getPackageInfo(getPackageName(), 0).versionCode); } catch (Exception e) { return ""; }
        }
        /** Fetches the newest build from the kit's site and hands it to the watch to install. The page hears "watchupdate" events. */
        @android.webkit.JavascriptInterface public void update() {
            // Android lets an app hand over an update only once its owner has allowed it, per app: open that switch, rather than fail later
            if (!getPackageManager().canRequestPackageInstalls()) {
                say("allow", 0, null);
                runOnUiThread(new Runnable() { @Override public void run() {
                    try { startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))); } catch (Exception e) { }
                } });
                return;
            }
            if (updating) return; updating = true;
            new Thread(new Runnable() { @Override public void run() { try { fetchUpdate(); } catch (Throwable e) { say("failed", 0, e.getClass().getSimpleName()); } updating = false; } }).start();
        }
        /** What was made in the kit inside the watch, once, for the kit you just connected to (so it comes along to your account). */
        @android.webkit.JavascriptInterface public String carry() { String c = carried; carried = ""; if (c.length() > 0) prefs().edit().putString("carried", c).apply(); return c; }
        @android.webkit.JavascriptInterface public void disconnect() {
            runOnUiThread(new Runnable() { @Override public void run() { prefs().edit().remove("link").apply(); web.loadUrl(START); } });
        }
    }
    android.speech.SpeechRecognizer ear;
    boolean keepOn;                 // listening on and on (listenOn), until stopListening
    Intent earAsk;
    /** While it keeps listening, the speech service's start and stop chimes are silenced, or they would sound every few seconds. */
    void hush(boolean on) {
        try {
            android.media.AudioManager am = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
            int how = on ? android.media.AudioManager.ADJUST_MUTE : android.media.AudioManager.ADJUST_UNMUTE;
            am.adjustStreamVolume(android.media.AudioManager.STREAM_MUSIC, how, 0); am.adjustStreamVolume(android.media.AudioManager.STREAM_SYSTEM, how, 0);
        } catch (Exception e) { }
    }
    void again() { if (keepOn && ear != null && earAsk != null) try { ear.startListening(earAsk); } catch (Exception e) { hear(); } }
    void heard(final String kind, final String text) {
        web.evaluateJavascript("window.dispatchEvent(new CustomEvent('watchspeech',{detail:{kind:'" + kind + "',text:" + org.json.JSONObject.quote(text == null ? "" : text) + "}}))", null);
    }
    static String first(Bundle b) {
        java.util.ArrayList<String> l = b == null ? null : b.getStringArrayList(android.speech.SpeechRecognizer.RESULTS_RECOGNITION);
        return l == null || l.isEmpty() ? "" : l.get(0);
    }
    void hear() {
        if (!android.speech.SpeechRecognizer.isRecognitionAvailable(this)) { heard("error", "This watch has no speech service"); return; }
        try {
            if (ear != null) { ear.destroy(); ear = null; }
            ear = android.speech.SpeechRecognizer.createSpeechRecognizer(this);
            ear.setRecognitionListener(new android.speech.RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle b) { heard("ready", ""); }
                @Override public void onBeginningOfSpeech() { }
                @Override public void onRmsChanged(float v) { }
                @Override public void onBufferReceived(byte[] b) { }
                @Override public void onEndOfSpeech() { }
                @Override public void onEvent(int t, Bundle b) { }
                @Override public void onPartialResults(Bundle b) { String t = first(b); if (t.length() > 0) heard("partial", t); }
                @Override public void onResults(Bundle b) { if (keepOn) { String t = first(b); if (t.length() > 0) heard("phrase", t); again(); } else heard("final", first(b)); }
                @Override public void onError(int e) {
                    if (keepOn && (e == android.speech.SpeechRecognizer.ERROR_NO_MATCH || e == android.speech.SpeechRecognizer.ERROR_SPEECH_TIMEOUT || e == android.speech.SpeechRecognizer.ERROR_CLIENT)) { again(); return; }   // a pause is not the end
                    if (keepOn && e == android.speech.SpeechRecognizer.ERROR_RECOGNIZER_BUSY) { web.postDelayed(new Runnable() { @Override public void run() { if (keepOn) { try { ear.cancel(); } catch (Exception x) { } again(); } } }, 120); return; }
                    if (keepOn) { keepOn = false; hush(false); }
                    heard("error", e == android.speech.SpeechRecognizer.ERROR_NO_MATCH || e == android.speech.SpeechRecognizer.ERROR_SPEECH_TIMEOUT ? "Didn't hear anything"
                        : e == android.speech.SpeechRecognizer.ERROR_NETWORK || e == android.speech.SpeechRecognizer.ERROR_NETWORK_TIMEOUT || e == android.speech.SpeechRecognizer.ERROR_SERVER ? "The speech service needs the internet"
                        : e == android.speech.SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "The microphone was not allowed" : "The speech service stopped (" + e + ")");
                }
            });
            Intent i = new Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            i.putExtra(android.speech.RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
            // ask the service to wait through long pauses before it calls a phrase finished (it may not honour this)
            i.putExtra("android.speech.extras.SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS", 8000L);
            i.putExtra("android.speech.extras.SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS", 8000L);
            i.putExtra("android.speech.extras.SPEECH_INPUT_MINIMUM_LENGTH_MILLIS", 20000L);
            earAsk = i;
            ear.startListening(i);
        } catch (Exception e) { heard("error", "The speech service could not start"); }
    }
    static final String SITE = "https://remo3000.com/watch/";
    volatile boolean updating;
    void say(final String state, final int pct, final String why) {
        runOnUiThread(new Runnable() { @Override public void run() {
            web.evaluateJavascript("window.dispatchEvent(new CustomEvent('watchupdate',{detail:{state:'" + state + "',pct:" + pct + ",why:'" + (why == null ? "" : why.replaceAll("[^A-Za-z0-9 .]", "")) + "'}}))", null);
        } });
    }
    java.net.HttpURLConnection get(String address) throws Exception {
        java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(address).openConnection();
        c.setConnectTimeout(15000); c.setReadTimeout(30000); c.setUseCaches(false);
        if (c.getResponseCode() != 200) throw new java.io.IOException("the site answered " + c.getResponseCode());
        return c;
    }
    void fetchUpdate() throws Exception {
        int mine = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
        java.net.HttpURLConnection v = get(SITE + "version.txt?t=" + System.currentTimeMillis());
        java.io.BufferedReader r = new java.io.BufferedReader(new java.io.InputStreamReader(v.getInputStream()));
        String line = r.readLine(); r.close();
        int newest = Integer.parseInt(line == null ? "0" : line.trim().split("\\s+")[0]);
        if (newest <= mine) { say("current", 0, null); return; }
        say("loading", 0, null);
        java.net.HttpURLConnection c = get(SITE + "remo3000-watch.apk?v=" + newest);
        long total = c.getContentLength(), got = 0; int last = -1;
        android.content.pm.PackageInstaller pi = getPackageManager().getPackageInstaller();
        android.content.pm.PackageInstaller.SessionParams sp = new android.content.pm.PackageInstaller.SessionParams(android.content.pm.PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        sp.setAppPackageName(getPackageName());
        int id = pi.createSession(sp);
        android.content.pm.PackageInstaller.Session session = pi.openSession(id);
        try {
            java.io.InputStream in = c.getInputStream(); java.io.OutputStream out = session.openWrite("kit", 0, total > 0 ? total : -1);
            byte[] buf = new byte[65536]; int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n); got += n;
                int pct = total > 0 ? (int) (got * 100 / total) : 0; if (pct != last) { last = pct; say("loading", pct, null); }
            }
            session.fsync(out); out.close(); in.close();
            Intent back = new Intent(this, MainActivity.class).setAction("kit.INSTALL");
            int flags = android.app.PendingIntent.FLAG_UPDATE_CURRENT | (android.os.Build.VERSION.SDK_INT >= 31 ? 0x02000000 : 0);       // mutable, where that must be said
            session.commit(android.app.PendingIntent.getActivity(this, 9, back, flags).getIntentSender());
            say("ready", 100, null);
        } catch (Exception e) { session.abandon(); throw e; }
    }
    /** The watch's answer to an install: it wants a tap from the person, or it is done, or it failed. */
    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (i == null || !"kit.INSTALL".equals(i.getAction())) return;
        int status = i.getIntExtra(android.content.pm.PackageInstaller.EXTRA_STATUS, android.content.pm.PackageInstaller.STATUS_FAILURE);
        if (status == android.content.pm.PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = (Intent) i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) try { startActivity(confirm); } catch (Exception e) { say("failed", 0, "the watch would not open its installer"); }
        } else if (status == android.content.pm.PackageInstaller.STATUS_SUCCESS) say("done", 100, null);
        else say("failed", 0, i.getStringExtra(android.content.pm.PackageInstaller.EXTRA_STATUS_MESSAGE));
    }
    android.content.SharedPreferences prefs() { return getSharedPreferences("kit", MODE_PRIVATE); }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code == 8) {
            String url = "";
            try {
                if (result == RESULT_OK && data != null) {
                    java.io.File f = new java.io.File(data.getStringExtra("photo"));
                    byte[] all = new byte[(int) f.length()]; java.io.FileInputStream in = new java.io.FileInputStream(f);
                    int at = 0, n; while (at < all.length && (n = in.read(all, at, all.length - at)) > 0) at += n; in.close(); f.delete();
                    url = "data:image/jpeg;base64," + android.util.Base64.encodeToString(all, android.util.Base64.NO_WRAP);
                }
            } catch (Exception e) { }
            web.evaluateJavascript("window.dispatchEvent(new CustomEvent('watchphoto',{detail:'" + url + "'}))", null);
            return;
        }
        if (code != 7 || result != RESULT_OK || data == null) return;
        ask(data.getStringExtra("text"));
    }
    void ask(String text) {
        Uri first = text == null ? null : Uri.parse(text.trim());
        if (first == null || first.getHost() == null || !("http".equals(first.getScheme()) || "https".equals(first.getScheme()))) {
            android.widget.Toast.makeText(this, "That is not a Watch Kit address", android.widget.Toast.LENGTH_LONG).show(); return;
        }
        if (!"1".equals(first.getQueryParameter("watch"))) first = first.buildUpon().appendQueryParameter("watch", "1").build();   // a typed address: the watch's view of it
        final Uri u = first;
        new android.app.AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
            .setTitle("Connect to this computer?")
            .setMessage(u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : "") + "\n\nThis watch will show the kit from there, with what you made here.")
            .setNegativeButton("No", null)
            .setPositiveButton("Connect", new android.content.DialogInterface.OnClickListener() {
                @Override public void onClick(android.content.DialogInterface d, int which) { prefs().edit().putString("link", u.toString()).apply(); follow(u.toString()); }
            }).show();
    }

    /** Goes to the connected kit. Leaving the kit inside the watch, it first asks that page for what was made there. */
    void follow(final String to) {
        Uri at = web.getUrl() == null ? null : Uri.parse(web.getUrl());
        carried = "";
        if (at == null || !HOST.equals(at.getHost())) { web.loadUrl(to); return; }
        web.evaluateJavascript("window.WKSync?JSON.stringify(WKSync.pack()):''", new android.webkit.ValueCallback<String>() {
            @Override public void onReceiveValue(String v) {
                try { Object o = new org.json.JSONTokener(v == null ? "" : v).nextValue(); if (o instanceof String && !o.equals(prefs().getString("carried", ""))) carried = (String) o; } catch (Exception e) { }
                web.loadUrl(to);
            }
        });
    }

    /** The computer's kit didn't answer: say so, and show the kit inside the watch (the link is kept for next time). */
    void fallBack(Uri failed) {
        if (failed == null || HOST.equals(failed.getHost())) return;
        android.widget.Toast.makeText(this, "Can't reach the computer. Showing the kit inside the watch.", android.widget.Toast.LENGTH_LONG).show();
        web.loadUrl(START);
    }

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
            @Override public void onReceivedError(WebView v, WebResourceRequest r, android.webkit.WebResourceError e) { if (r.isForMainFrame()) fallBack(r.getUrl()); }
            @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) { if (r.isForMainFrame()) fallBack(r.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                Uri at = Uri.parse(v.getUrl() == null ? START : v.getUrl());                       // inside a connected kit, its own pages stay here
                if (!HOST.equals(at.getHost()) && at.getHost() != null && at.getHost().equals(u.getHost()) && at.getPort() == u.getPort()) return false;
                try {
                    Intent i = "intent".equals(u.getScheme()) ? Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME) : new Intent(Intent.ACTION_VIEW, u);
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i);
                } catch (Exception e) { /* nothing on the watch opens it */ }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest r) {
                // the kit inside the watch may use the microphone (voice) and the camera (text scan); nothing else may
                java.util.ArrayList<String> web = new java.util.ArrayList<>(), need = new java.util.ArrayList<>();
                for (String x : r.getResources()) {
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x)) { web.add(x); need.add(Manifest.permission.RECORD_AUDIO); }
                    else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x)) { web.add(x); need.add(Manifest.permission.CAMERA); }
                }
                if (web.isEmpty() || !HOST.equals(r.getOrigin().getHost())) { r.deny(); return; }
                boolean have = true; for (String p : need) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) have = false;
                if (have) r.grant(web.toArray(new String[0]));
                else { waiting = r; waitingWeb = web.toArray(new String[0]); requestPermissions(need.toArray(new String[0]), 1); }
            }
        });
        web.addJavascriptInterface(new Bridge(), "WatchKitApp");
        android.widget.FrameLayout root = new android.widget.FrameLayout(this);
        root.addView(web, new android.widget.FrameLayout.LayoutParams(-1, -1));
        ball = new AppBall(this, root);
        setContentView(root);
        web.requestFocus();
        if (saved != null) web.restoreState(saved); else { web.loadUrl(prefs().getString("link", START)); intro(); }
    }

    /** The opening: REMO's clip plays over everything while the page loads underneath, then fades away. A tap skips it. */
    void intro() {
        final android.widget.FrameLayout over = new android.widget.FrameLayout(this);
        over.setBackgroundColor(0xff000000); over.setClickable(true);
        final android.view.TextureView tv = new android.view.TextureView(this);
        over.addView(tv, new android.widget.FrameLayout.LayoutParams(-1, -1));
        addContentView(over, new android.view.ViewGroup.LayoutParams(-1, -1));
        final android.media.MediaPlayer[] mp = { null }; final boolean[] gone = { false };
        final Runnable end = new Runnable() { @Override public void run() {
            if (gone[0]) return; gone[0] = true;
            over.animate().alpha(0f).setDuration(350).withEndAction(new Runnable() { @Override public void run() {
                try { if (mp[0] != null) mp[0].release(); } catch (Exception e) { }
                mp[0] = null; android.view.ViewParent par = over.getParent(); if (par instanceof android.view.ViewGroup) ((android.view.ViewGroup) par).removeView(over);
            } });
        } };
        over.setOnClickListener(new android.view.View.OnClickListener() { @Override public void onClick(android.view.View v) { end.run(); } });
        over.postDelayed(end, 9000);                                       // whatever happens, the kit is never left behind it
        tv.setSurfaceTextureListener(new android.view.TextureView.SurfaceTextureListener() {
            @Override public void onSurfaceTextureAvailable(android.graphics.SurfaceTexture st, int w, int h) {
                try {
                    android.media.MediaPlayer m = mp[0] = new android.media.MediaPlayer();
                    android.content.res.AssetFileDescriptor fd = getResources().openRawResourceFd(R.raw.intro);
                    m.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength()); fd.close();
                    m.setSurface(new android.view.Surface(st)); m.setVolume(0f, 0f);
                    final int vw = w, vh = h;
                    m.setOnPreparedListener(new android.media.MediaPlayer.OnPreparedListener() { @Override public void onPrepared(android.media.MediaPlayer q) {
                        float a = q.getVideoHeight() == 0 ? 1f : (float) q.getVideoWidth() / q.getVideoHeight(), sx = Math.min(1f, a * vh / vw), sy = Math.min(1f, vw / a / vh);
                        android.graphics.Matrix mx = new android.graphics.Matrix(); mx.setScale(sx, sy, vw / 2f, vh / 2f); tv.setTransform(mx);   // whole picture, its own shape
                        q.start();
                    } });
                    m.setOnCompletionListener(new android.media.MediaPlayer.OnCompletionListener() { @Override public void onCompletion(android.media.MediaPlayer q) { end.run(); } });
                    m.setOnErrorListener(new android.media.MediaPlayer.OnErrorListener() { @Override public boolean onError(android.media.MediaPlayer q, int x, int y) { end.run(); return true; } });
                    m.prepareAsync();
                } catch (Exception e) { end.run(); }
            }
            @Override public void onSurfaceTextureSizeChanged(android.graphics.SurfaceTexture st, int w, int h) { }
            @Override public boolean onSurfaceTextureDestroyed(android.graphics.SurfaceTexture st) { return true; }
            @Override public void onSurfaceTextureUpdated(android.graphics.SurfaceTexture st) { }
        });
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
        if (p.endsWith(".wasm")) return "application/wasm";
        return "application/octet-stream";
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (code == 2) { if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) hear(); else heard("error", "The microphone was not allowed"); return; }
        if (waiting == null) return;
        boolean all = results.length > 0; for (int g : results) if (g != PackageManager.PERMISSION_GRANTED) all = false;
        if (all) waiting.grant(waitingWeb); else waiting.deny();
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
    @Override protected void onPause() {
        super.onPause();
        if (keepOn) { keepOn = false; hush(false); if (ear != null) try { ear.cancel(); } catch (Exception e) { } heard("final", ""); }   // the chimes come back if the app is left mid-listen
        web.onPause();
    }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
}
