package com.remo3000.watchkit;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.util.Base64;
import android.util.TypedValue;
import android.view.Choreographer;
import android.view.MotionEvent;
import android.view.VelocityTracker;
import android.view.View;
import android.view.ViewConfiguration;
import android.widget.FrameLayout;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The app ball, drawn by the app: the page's canvas version is slow on the watch, so here the same ball is a native
 * view. The spheres are one picture (handed over once by the page) drawn by the graphics chip, a touch is Android's
 * own (VelocityTracker for the flick), and the spin runs on the display's frame clock, slowing by time, not frames.
 *
 * The page (public/ball.js) keeps the places, what is in them, and the sheets for adding, changing and removing; it
 * hands this the places and the picture (ballOpen, ballUpdate), covers it while a sheet is up (ballCover), and
 * closes it when it leaves the app ball (ballClose). A drag turns the surface under the finger, a flick keeps it
 * spinning, a tap brings a sphere to the middle with a white ring and its name, a second tap opens it (osBallTap),
 * a hold is the page's Change / Remove (osBallHold). Touches that start in the strips at the sides are left to the
 * page, which turns the page with them. Main thread.
 */
class AppBall extends View implements Choreographer.FrameCallback {
    static final float FRICTION_PER_S = 2.14f;     // the page's 0.965 a frame at 60 frames a second, by time
    static final long HOLD_MS = 600;

    final MainActivity a;
    final FrameLayout parent;
    final Paint black = new Paint(Paint.ANTI_ALIAS_FLAG), art = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG);
    final Paint ring = new Paint(Paint.ANTI_ALIAS_FLAG), pill = new Paint(Paint.ANTI_ALIAS_FLAG), text = new Paint(Paint.ANTI_ALIAS_FLAG);
    final RectF box = new RectF();

    boolean open;
    Bitmap pic; boolean sphere;
    float edge = 0.13f, camera = 3.2f, radius = 0.4f, bubble = 0.16f, empty = 0.78f, iconSize = 0.8f;
    final java.util.HashMap<String, Bitmap> icons = new java.util.HashMap<>();
    final java.util.HashMap<String, Integer> iconWas = new java.util.HashMap<>();   // the picture each was decoded from (its hash)
    Bitmap[] ic = new Bitmap[0];
    int n; float[] px = new float[0], py = new float[0], pz = new float[0]; int[] place = new int[0]; boolean[] filled = new boolean[0]; String[] label = new String[0];
    /* each frame: where each bubble is */
    float[] sx = new float[0], sy = new float[0], sr = new float[0], sz = new float[0]; Integer[] order = new Integer[0];

    float[] M = {1, 0, 0, 0, 1, 0, 0, 0, 1};
    float wx, wy;                                   // the spin: radians a second, about the horizontal and the vertical
    boolean ticking; long lastFrame;
    int sel = -1;
    /* gliding a tapped bubble to the middle */
    float[] gM0, gAxis; float gAngle; long gStart, gMs;

    VelocityTracker vt; float lastX, lastY, downX, downY; boolean down, moved, held; long downAt;
    final Runnable holdCheck = new Runnable() { public void run() {
        if (!down || moved) return;
        int i = under(downX, downY); if (i < 0) return;
        held = true; sel = i; invalidate();
        a.js("window.osBallHold && window.osBallHold(" + place[i] + ")");
    } };

    AppBall(MainActivity a, FrameLayout parent) {
        super(a);
        this.a = a; this.parent = parent;
        setBackgroundColor(Color.BLACK);
        black.setColor(Color.BLACK);
        ring.setStyle(Paint.Style.STROKE); ring.setColor(Color.WHITE); ring.setStrokeWidth(dp(2));
        pill.setColor(Color.BLACK);
        text.setColor(Color.rgb(243, 251, 255)); text.setTextAlign(Paint.Align.CENTER); text.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
    }
    float dp(float v) { return TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    /* ---- from the page ---- */
    void open(String json) {
        take(json, true);
        if (getParent() == null) parent.addView(this, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        open = true; setVisibility(VISIBLE); invalidate();
        wx = 0; wy = -ARRIVE; tick();
    }
    static final float ARRIVE = 0.8f;
    void update(String json) { take(json, false); invalidate(); }
    void cover(boolean on) { if (open) setVisibility(on ? GONE : VISIBLE); }
    void close() {
        open = false; ticking = false; wx = wy = 0; gM0 = null; sel = -1;
        Choreographer.getInstance().removeFrameCallback(this);
        setVisibility(GONE);
        if (getParent() != null) parent.removeView(this);
    }
    void take(String json, boolean fresh) {
        try {
            JSONObject o = new JSONObject(json);
            sphere = "sphere".equals(o.optString("look"));
            camera = (float) o.optDouble("camera", 3.2); radius = (float) o.optDouble("radius", 0.4); edge = (float) o.optDouble("edge", 0.13);
            bubble = (float) o.optDouble("bubble", 0.16); empty = (float) o.optDouble("empty", 0.78);
            String img = o.optString("img", "");
            int comma = img.indexOf(',');
            if (comma > 0 && (fresh || pic == null)) { byte[] b = Base64.decode(img.substring(comma + 1), Base64.DEFAULT); pic = BitmapFactory.decodeByteArray(b, 0, b.length); }
            iconSize = (float) o.optDouble("icon", 0.8);
            JSONObject ics = o.optJSONObject("icons");
            java.util.HashSet<String> seen = new java.util.HashSet<>();
            if (ics != null) for (java.util.Iterator<String> it = ics.keys(); it.hasNext(); ) {
                String id = it.next(), src = ics.optString(id, ""); seen.add(id);
                Integer was = iconWas.get(id);
                if (was != null && was == src.hashCode() && icons.containsKey(id)) continue;
                int c = src.indexOf(',');
                if (c < 0) continue;
                byte[] b = Base64.decode(src.substring(c + 1), Base64.DEFAULT);
                Bitmap bm = BitmapFactory.decodeByteArray(b, 0, b.length);
                if (bm != null) { icons.put(id, bm); iconWas.put(id, src.hashCode()); }
            }
            icons.keySet().retainAll(seen); iconWas.keySet().retainAll(seen);
            JSONArray a = o.getJSONArray("nodes");
            int m = a.length();
            if (m != n) { px = new float[m]; py = new float[m]; pz = new float[m]; place = new int[m]; filled = new boolean[m]; label = new String[m];
                sx = new float[m]; sy = new float[m]; sr = new float[m]; sz = new float[m]; order = new Integer[m]; ic = new Bitmap[m]; }
            n = m;
            for (int i = 0; i < m; i++) {
                JSONObject p = a.getJSONObject(i);
                px[i] = (float) p.optDouble("x"); py[i] = (float) p.optDouble("y"); pz[i] = (float) p.optDouble("z");
                place[i] = p.optInt("i", i); filled[i] = p.optBoolean("filled"); label[i] = p.optString("label", "");
                String k = p.optString("ic", ""); ic[i] = k.isEmpty() ? null : icons.get(k);
                order[i] = i;
            }
            if (fresh) { M = new float[]{1, 0, 0, 0, 1, 0, 0, 0, 1}; sel = -1; }
        } catch (Exception e) { }
    }

    /* ---- the turn ---- */
    static float[] mul(float[] x, float[] y) {
        float[] o = new float[9];
        for (int r = 0; r < 3; r++) for (int c = 0; c < 3; c++) o[r * 3 + c] = x[r * 3] * y[c] + x[r * 3 + 1] * y[3 + c] + x[r * 3 + 2] * y[6 + c];
        return o;
    }
    /** As the page: by ay about the vertical, then ax about the horizontal. */
    void turn(float ay, float ax) {
        float cy = (float) Math.cos(ay), sy0 = (float) Math.sin(ay), cx = (float) Math.cos(ax), sx0 = (float) Math.sin(ax);
        float[] Ry = {cy, 0, sy0, 0, 1, 0, -sy0, 0, cy}, Rx = {1, 0, 0, 0, cx, -sx0, 0, sx0, cx};
        M = mul(Rx, mul(Ry, M));
    }
    static float[] about(float[] ax, float a) {               // Rodrigues: a turn by a about the unit axis ax
        float c = (float) Math.cos(a), s = (float) Math.sin(a), k = 1 - c, x = ax[0], y = ax[1], z = ax[2];
        return new float[]{c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k};
    }
    void center(int i) {
        wx = wy = 0;
        float vx = M[0] * px[i] + M[1] * py[i] + M[2] * pz[i], vy = M[3] * px[i] + M[4] * py[i] + M[5] * pz[i], vz = M[6] * px[i] + M[7] * py[i] + M[8] * pz[i];
        float len = (float) Math.hypot(vy, vx), ang = (float) Math.atan2(len, vz);
        if (ang < 0.002f) { invalidate(); return; }
        gAxis = len < 1e-6f ? new float[]{0, 1, 0} : new float[]{vy / len, -vx / len, 0};   // v × (0, 0, 1): toward the eye
        gM0 = M.clone(); gAngle = ang; gStart = System.nanoTime(); gMs = (long) (450 + 400 * ang / Math.PI);
        tick();
    }
    void tick() { if (!ticking) { ticking = true; lastFrame = 0; Choreographer.getInstance().postFrameCallback(this); } }
    @Override public void doFrame(long nanos) {
        ticking = false;
        if (!open) return;
        float dt = lastFrame == 0 ? 1 / 60f : Math.min(0.05f, (nanos - lastFrame) / 1e9f);
        lastFrame = nanos;
        boolean more = false;
        if (gM0 != null) {
            float t = Math.min(1, (nanos - gStart) / 1e6f / gMs), e = t < 0.5f ? 4 * t * t * t : 1 - (float) Math.pow(-2 * t + 2, 3) / 2;
            M = mul(about(gAxis, gAngle * e), gM0);
            if (t >= 1) gM0 = null; else more = true;
        } else if (!down && (Math.abs(wx) > 0.02f || Math.abs(wy) > 0.02f)) {
            turn(wy * dt, wx * dt);
            float f = (float) Math.exp(-FRICTION_PER_S * dt); wx *= f; wy *= f;
            more = true;
        }
        invalidate();
        if (more) { ticking = true; Choreographer.getInstance().postFrameCallback(this); }
    }

    /* ---- drawing: back to front, each bubble its picture, lit by its depth (as the page) ---- */
    @Override protected void onDraw(Canvas g) {
        if (!open || n == 0) return;
        float W = getWidth(), H = getHeight(), S = Math.min(W, H), R = S * radius, B = S * bubble;
        for (int i = 0; i < n; i++) {
            float x = M[0] * px[i] + M[1] * py[i] + M[2] * pz[i], y = M[3] * px[i] + M[4] * py[i] + M[5] * pz[i], z = M[6] * px[i] + M[7] * py[i] + M[8] * pz[i];
            float k = camera / (camera - z);
            sx[i] = W / 2 + x * R * k; sy[i] = H / 2 - y * R * k; sz[i] = z;
            sr[i] = B / 2 * k * (0.55f + 0.45f * (z + 1) / 2);
        }
        java.util.Arrays.sort(order, new java.util.Comparator<Integer>() { public int compare(Integer p, Integer q) { return Float.compare(sz[p], sz[q]); } });
        for (int j = 0; j < n; j++) {
            int i = order[j];
            float r = Math.max(1, sr[i]), depth = (sz[i] + 1) / 2;
            float lit = (float) Math.pow(Math.max(0, depth), 1.25) * (filled[i] ? 1 : empty);
            g.drawCircle(sx[i], sy[i], r, black);                        // a bubble hides the ones behind it
            if (pic != null) {
                art.setAlpha(Math.round(255 * (sphere ? 0.22f + 0.78f * lit : 0.2f + 0.8f * lit)));
                box.set(sx[i] - r, sy[i] - r, sx[i] + r, sy[i] + r);
                g.drawBitmap(pic, null, box, art);
            }
            if (ic[i] != null && r > 3) {                                // its icon, on top, fading as the bubble does
                float s = r * iconSize;
                art.setAlpha(Math.round(255 * (0.25f + 0.75f * lit)));
                box.set(sx[i] - s, sy[i] - s, sx[i] + s, sy[i] + s);
                g.drawBitmap(ic[i], null, box, art);
            }
        }
        if (sel >= 0 && sel < n) {                                        // the tapped one: a ring, and its name at the top
            g.drawCircle(sx[sel], sy[sel], sr[sel] + dp(2.5f), ring);
            text.setTextSize(S * 0.042f);
            float tw = text.measureText(label[sel]), ph = S * 0.042f * 1.9f, pw = tw + S * 0.042f * 1.6f, cy = H * 0.13f;
            box.set(W / 2 - pw / 2, cy - ph / 2, W / 2 + pw / 2, cy + ph / 2);
            g.drawRoundRect(box, ph / 2, ph / 2, pill);
            g.drawText(label[sel], W / 2, cy - (text.descent() + text.ascent()) / 2, text);
        }
    }

    /** The front-most bubble under a point, or -1. */
    int under(float x, float y) {
        float slop = dp(4);
        for (int j = n - 1; j >= 0; j--) {
            int i = order[j];
            if (sz[i] > -0.2f && Math.hypot(x - sx[i], y - sy[i]) <= sr[i] + slop) return i;
        }
        return -1;
    }

    @Override public boolean onTouchEvent(MotionEvent e) {
        if (!open) return false;
        if (e.getActionMasked() == MotionEvent.ACTION_DOWN && (e.getX() < getWidth() * edge || e.getX() > getWidth() * (1 - edge))) return false;   // the sides belong to the page
        float R = Math.min(getWidth(), getHeight()) * radius;
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                down = true; moved = false; held = false; downAt = e.getEventTime(); gM0 = null; wx = wy = 0;
                downX = lastX = e.getX(); downY = lastY = e.getY();
                if (vt != null) vt.recycle();
                vt = VelocityTracker.obtain(); vt.addMovement(e);
                postDelayed(holdCheck, HOLD_MS);
                return true;
            case MotionEvent.ACTION_MOVE: {
                if (vt != null) vt.addMovement(e);
                if (!moved && Math.hypot(e.getX() - downX, e.getY() - downY) > ViewConfiguration.get(getContext()).getScaledTouchSlop() * 0.6f) { moved = true; removeCallbacks(holdCheck); }
                if (!moved) return true;
                turn((e.getX() - lastX) / R, (e.getY() - lastY) / R);    // the surface under the finger follows the finger
                lastX = e.getX(); lastY = e.getY();
                invalidate();
                return true;
            }
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL: {
                down = false; removeCallbacks(holdCheck);
                if (held) return true;
                if (moved) {
                    if (vt != null) { vt.addMovement(e); vt.computeCurrentVelocity(1000); wy = vt.getXVelocity() / R; wx = vt.getYVelocity() / R; }
                    float cap = 40; wx = Math.max(-cap, Math.min(cap, wx)); wy = Math.max(-cap, Math.min(cap, wy));   // only a guard: the fastest real flick (~8 m/s on a 480 px screen) is well under it
                    tick();
                } else if (e.getActionMasked() == MotionEvent.ACTION_UP) {
                    int i = under(e.getX(), e.getY());
                    if (i < 0) { if (sel >= 0) { sel = -1; invalidate(); } }
                    else if (sel != i) { sel = i; center(i); }
                    else a.js("window.osBallTap && window.osBallTap(" + place[i] + ")");   // a second tap: open it (or fill it)
                }
                if (vt != null) { vt.recycle(); vt = null; }
                return true;
            }
        }
        return true;
    }
}
