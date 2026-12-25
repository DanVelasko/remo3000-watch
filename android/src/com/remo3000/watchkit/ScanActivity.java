package com.remo3000.watchkit;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.SurfaceTexture;
import android.hardware.Camera;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.view.Gravity;
import android.view.TextureView;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.Result;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;

import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/**
 * Reads one QR code with the watch's camera and hands its text back (extra "text"). The picture never leaves the
 * watch: each camera frame is read here (ZXing) and thrown away. Tap the picture to change camera; Back cancels.
 */
@SuppressWarnings("deprecation")
public class ScanActivity extends Activity implements TextureView.SurfaceTextureListener, Camera.PreviewCallback {
    TextureView view;
    Camera cam;
    int camId = 0, w, h;
    HandlerThread thread;
    Handler bg;
    volatile boolean done;
    TextView hint;
    boolean photo;                 // taking a picture for an app (Text scan), not reading a code
    volatile boolean want;
    int deg;
    int frames;
    long focusedAt;
    final Map<DecodeHintType, Object> hints = new EnumMap<>(DecodeHintType.class);

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        photo = getIntent().getBooleanExtra("photo", false);
        hints.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
        hints.put(DecodeHintType.POSSIBLE_FORMATS, Collections.singletonList(BarcodeFormat.QR_CODE));
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xff000000);
        view = new TextureView(this);
        view.setSurfaceTextureListener(this);
        view.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { next(); } });
        root.addView(view, new FrameLayout.LayoutParams(-1, -1));
        hint = new TextView(this);
        hint.setText(photo ? "Point at the text" : "Point at the code on your computer\nTap to change camera");
        hint.setTextColor(0xffffffff); hint.setTextSize(13); hint.setGravity(Gravity.CENTER);
        hint.setShadowLayer(6, 0, 0, 0xff000000);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM);
        lp.bottomMargin = 56;
        root.addView(hint, lp);
        TextView turn = new TextView(this);                            // for a camera that reports the wrong way up: a quarter turn, remembered
        turn.setText("Turn"); turn.setTextColor(0xff000000); turn.setTextSize(13); turn.setGravity(Gravity.CENTER);
        turn.setPadding(34, 16, 34, 16);
        android.graphics.drawable.GradientDrawable pill = new android.graphics.drawable.GradientDrawable(); pill.setColor(0xffffffff); pill.setCornerRadius(999);
        turn.setBackground(pill);
        turn.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) {
            android.content.SharedPreferences sp = getSharedPreferences("kit", MODE_PRIVATE);
            sp.edit().putInt("turn" + camId, (sp.getInt("turn" + camId, 0) + 1) % 4).apply();
            if (cam != null) try { aim(); } catch (Exception e) { }
        } });
        FrameLayout.LayoutParams tp = new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.CENTER_HORIZONTAL);
        tp.topMargin = 40;
        root.addView(turn, tp);
        if (photo) {                                                   // the shutter: a white ring at the bottom
            View snap = new View(this);
            android.graphics.drawable.GradientDrawable ring = new android.graphics.drawable.GradientDrawable();
            ring.setShape(android.graphics.drawable.GradientDrawable.OVAL); ring.setColor(0x55ffffff); ring.setStroke(8, 0xffffffff);
            snap.setBackground(ring);
            snap.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { want = true; hint.setText("Hold still"); } });
            FrameLayout.LayoutParams sp = new FrameLayout.LayoutParams(124, 124, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
            sp.bottomMargin = 28; root.addView(snap, sp);
            lp.bottomMargin = 0; lp.gravity = Gravity.CENTER; hint.setLayoutParams(lp);
        }
        setContentView(root);
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[] { Manifest.permission.CAMERA }, 1);
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) { if (view.isAvailable()) open(); }
        else { Toast.makeText(this, "The camera was not allowed", Toast.LENGTH_SHORT).show(); finish(); }
    }

    @Override protected void onResume() {
        super.onResume();
        thread = new HandlerThread("scan"); thread.start(); bg = new Handler(thread.getLooper());
        if (view.isAvailable()) open();
    }
    @Override protected void onPause() { super.onPause(); close(); if (thread != null) { thread.quitSafely(); thread = null; } }

    /** Turns the picture upright and keeps its shape: the camera's own angle, the screen's, and any quarter turns asked for. */
    void aim() {
        Camera.CameraInfo info = new Camera.CameraInfo();
        Camera.getCameraInfo(camId, info);
        int screen = getWindowManager().getDefaultDisplay().getRotation() * 90;
        int deg = info.facing == Camera.CameraInfo.CAMERA_FACING_FRONT ? (360 - (info.orientation + screen) % 360) % 360 : (info.orientation - screen + 360) % 360;
        deg = (deg + 90 * getSharedPreferences("kit", MODE_PRIVATE).getInt("turn" + camId, 0)) % 360;
        this.deg = deg;
        cam.setDisplayOrientation(deg);
        float vw = view.getWidth(), vh = view.getHeight();
        if (vw <= 0 || vh <= 0 || w <= 0 || h <= 0) return;
        float shape = deg % 180 == 90 ? (float) h / w : (float) w / h;          // the picture's width over its height, once turned
        android.graphics.Matrix m = new android.graphics.Matrix();              // fill the screen, cropping the overflow, never stretching
        if (shape > vw / vh) m.setScale(shape * vh / vw, 1, vw / 2, vh / 2); else m.setScale(1, (vw / shape) / vh, vw / 2, vh / 2);
        view.setTransform(m);
    }

    void next() { int n = Camera.getNumberOfCameras(); if (n < 2) return; close(); camId = (camId + 1) % n; open(); }

    void open() {
        if (cam != null || done || checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) return;
        try {
            cam = Camera.open(camId);
            Camera.Parameters p = cam.getParameters();
            Camera.Size best = null;                                   // nearest to 1280 x 720: enough detail to read a code off a screen
            for (Camera.Size s : p.getSupportedPreviewSizes())
                if (best == null || Math.abs(s.width * s.height - 1280 * 720) < Math.abs(best.width * best.height - 1280 * 720)) best = s;
            if (best != null) p.setPreviewSize(best.width, best.height);
            List<String> focus = p.getSupportedFocusModes();
            if (focus != null && focus.contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE)) p.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
            else if (focus != null && focus.contains(Camera.Parameters.FOCUS_MODE_AUTO)) p.setFocusMode(Camera.Parameters.FOCUS_MODE_AUTO);
            cam.setParameters(p);
            Camera.Size s = cam.getParameters().getPreviewSize(); w = s.width; h = s.height;
            aim();
            cam.setPreviewTexture(view.getSurfaceTexture());
            cam.addCallbackBuffer(new byte[w * h * 3 / 2]);
            cam.setPreviewCallbackWithBuffer(this);
            cam.startPreview();
        } catch (Exception e) {
            close();
            Toast.makeText(this, "The camera could not start", Toast.LENGTH_SHORT).show(); finish();
        }
    }
    void close() {
        if (cam == null) return;
        try { cam.setPreviewCallbackWithBuffer(null); cam.stopPreview(); } catch (Exception e) { }
        try { cam.release(); } catch (Exception e) { }
        cam = null;
    }

    @Override public void onPreviewFrame(final byte[] data, final Camera c) {
        final Handler worker = bg; final int fw = w, fh = h;
        if (done || worker == null || data == null || data.length < fw * fh) return;
        if (photo) {
            if (!want) { try { c.addCallbackBuffer(data); } catch (Exception e) { } return; }
            done = true; final int turn = deg;
            worker.post(new Runnable() { @Override public void run() {
                String path = null;
                try {                                                           // the frame, as a JPEG, turned the way it was shown
                    java.io.ByteArrayOutputStream raw = new java.io.ByteArrayOutputStream();
                    new android.graphics.YuvImage(data, android.graphics.ImageFormat.NV21, fw, fh, null).compressToJpeg(new android.graphics.Rect(0, 0, fw, fh), 92, raw);
                    android.graphics.Bitmap b = android.graphics.BitmapFactory.decodeByteArray(raw.toByteArray(), 0, raw.size());
                    if (turn != 0) { android.graphics.Matrix m = new android.graphics.Matrix(); m.postRotate(turn); b = android.graphics.Bitmap.createBitmap(b, 0, 0, b.getWidth(), b.getHeight(), m, true); }
                    java.io.File f = new java.io.File(getCacheDir(), "shot.jpg");
                    java.io.FileOutputStream out = new java.io.FileOutputStream(f);
                    b.compress(android.graphics.Bitmap.CompressFormat.JPEG, 90, out); out.close();
                    path = f.getPath();
                } catch (Throwable e) { }
                final String got = path;
                runOnUiThread(new Runnable() { @Override public void run() {
                    if (got != null) setResult(RESULT_OK, new Intent().putExtra("photo", got));
                    finish();
                } });
            } });
            return;
        }
        worker.post(new Runnable() { @Override public void run() {
            final String found = read(data, fw, fh, hints);
            runOnUiThread(new Runnable() { @Override public void run() {
                if (done) return;
                if (found != null) { done = true; setResult(RESULT_OK, new Intent().putExtra("text", found)); finish(); }
                else if (cam == c) {
                    frames++;
                    hint.setText("Looking" + "...".substring(0, 1 + frames % 3) + "\nHold the code in the middle, a hand's width away");
                    try {                                                       // a camera that only focuses when asked: ask every second and a half
                        if (Camera.Parameters.FOCUS_MODE_AUTO.equals(c.getParameters().getFocusMode()) && System.currentTimeMillis() - focusedAt > 1500) { focusedAt = System.currentTimeMillis(); c.autoFocus(null); }
                    } catch (Exception e) { }
                    try { c.addCallbackBuffer(data); } catch (Exception e) { }
                }
            } });
        } });
    }

    /**
     * One camera frame (its brightness plane) → the code's text, or null. Tried several ways, because a code on a screen
     * is hard on a small camera: the whole frame and its middle, two ways of telling dark from light, and light-on-dark.
     */
    static String read(byte[] data, int w, int h, Map<DecodeHintType, Object> hints) {
        int side = Math.min(w, h) * 3 / 4;
        PlanarYUVLuminanceSource[] views = {
            new PlanarYUVLuminanceSource(data, w, h, 0, 0, w, h, false),
            new PlanarYUVLuminanceSource(data, w, h, (w - side) / 2, (h - side) / 2, side, side, false),
        };
        for (PlanarYUVLuminanceSource v : views) for (int inv = 0; inv < 2; inv++) for (int bin = 0; bin < 2; bin++) {
            try {
                com.google.zxing.LuminanceSource src = inv == 0 ? v : v.invert();
                BinaryBitmap bmp = new BinaryBitmap(bin == 0 ? new HybridBinarizer(src) : new com.google.zxing.common.GlobalHistogramBinarizer(src));
                Result r = new QRCodeReader().decode(bmp, hints);
                if (r != null && r.getText() != null) return r.getText();
            } catch (Exception e) { /* not this way */ }
        }
        return null;
    }

    @Override public void onSurfaceTextureAvailable(SurfaceTexture s, int width, int height) { open(); }
    @Override public void onSurfaceTextureSizeChanged(SurfaceTexture s, int width, int height) { }
    @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture s) { close(); return true; }
    @Override public void onSurfaceTextureUpdated(SurfaceTexture s) { }
}
