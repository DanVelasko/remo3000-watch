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
    final Map<DecodeHintType, Object> hints = new EnumMap<>(DecodeHintType.class);

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        hints.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
        hints.put(DecodeHintType.POSSIBLE_FORMATS, Collections.singletonList(BarcodeFormat.QR_CODE));
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xff000000);
        view = new TextureView(this);
        view.setSurfaceTextureListener(this);
        view.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { next(); } });
        root.addView(view, new FrameLayout.LayoutParams(-1, -1));
        TextView hint = new TextView(this);
        hint.setText("Point at the code on your computer\nTap to change camera");
        hint.setTextColor(0xffffffff); hint.setTextSize(13); hint.setGravity(Gravity.CENTER);
        hint.setShadowLayer(6, 0, 0, 0xff000000);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM);
        lp.bottomMargin = 56;
        root.addView(hint, lp);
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

    void next() { int n = Camera.getNumberOfCameras(); if (n < 2) return; close(); camId = (camId + 1) % n; open(); }

    void open() {
        if (cam != null || done || checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) return;
        try {
            cam = Camera.open(camId);
            Camera.Parameters p = cam.getParameters();
            Camera.Size best = null;                                   // nearest to 640 x 480: plenty for a code, quick to read
            for (Camera.Size s : p.getSupportedPreviewSizes())
                if (best == null || Math.abs(s.width * s.height - 640 * 480) < Math.abs(best.width * best.height - 640 * 480)) best = s;
            if (best != null) p.setPreviewSize(best.width, best.height);
            List<String> focus = p.getSupportedFocusModes();
            if (focus != null && focus.contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE)) p.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
            cam.setParameters(p);
            Camera.Size s = cam.getParameters().getPreviewSize(); w = s.width; h = s.height;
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
        worker.post(new Runnable() { @Override public void run() {
            String text = null;
            try {
                Result r = new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(new PlanarYUVLuminanceSource(data, fw, fh, 0, 0, fw, fh, false))), hints);
                text = r.getText();
            } catch (Exception e) { /* no code in this frame */ }
            final String found = text;
            runOnUiThread(new Runnable() { @Override public void run() {
                if (done) return;
                if (found != null) { done = true; setResult(RESULT_OK, new Intent().putExtra("text", found)); finish(); }
                else if (cam == c) try { c.addCallbackBuffer(data); } catch (Exception e) { }
            } });
        } });
    }

    @Override public void onSurfaceTextureAvailable(SurfaceTexture s, int width, int height) { open(); }
    @Override public void onSurfaceTextureSizeChanged(SurfaceTexture s, int width, int height) { }
    @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture s) { close(); return true; }
    @Override public void onSurfaceTextureUpdated(SurfaceTexture s) { }
}
