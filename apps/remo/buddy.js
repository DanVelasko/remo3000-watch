/* The little REMO: walks, jumps, naps, can be picked up, thrown and dropped. remoBuddy({ src, src2, floor(), size, quiet }) */
function remoBuddy(o) {
  if (window.__buddy || !document.body) return
  const CW = 240, CH = 364, COLS = 10, FEET = 0.952, MOUTH = 0.585, HAND = [0.775, 0.733], calm = matchMedia('(prefers-reduced-motion:reduce)').matches
  const run = (a, b) => Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => a + (b > a ? i : -i)), rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)]
  const STAND = 53, STROLL = { a: run(54, 70), loop: run(71, 89), i: 0, b: run(90, 99) }, BLINK = [100, 101, 102, 103, 103, 103, 104, 105, 106], STEP = 0.0087
  const AIR = run(120, 133), WIND = run(148, 162), REL = run(163, 171), BACK = run(172, 180), THROW = [0.84, 0.74]
  const TALK = run(181, 203)
  const X2 = 400, SIT_DOWN = run(400, 411), SITS = run(412, 422), SIT_UP = run(423, 431), F_UP = run(432, 440), FLOAT = run(441, 453), F_DOWN = run(454, 466), NAP = run(467, 481), ZZZ = run(482, 492), WAKE = run(493, 505)
  const GLOW_IN = run(506, 514), GLOW = run(515, 526), GLOW_OUT = run(527, 536), PULSE_IN = run(537, 546), PULSE = run(547, 558), PULSE_OUT = run(559, 569)
  const POINTS = [[run(570, 588), run(589, 592), run(593, 605)], [run(606, 614), run(615, 625), run(626, 634)]], TRIP = run(635, 643)
  const airPic = v => 130 + Math.round(Math.min(1, Math.abs(v)) * 3), FLAT = 646, SINK = f => f >= 645 && f <= 654 ? 0.035 : f >= 655 && f <= 659 ? 0.013 : 0
  const css = document.createElement('style'); css.textContent = `
.bud{position:fixed;left:0;top:0;z-index:1;pointer-events:none;will-change:transform}.bud canvas{display:block;width:100%;height:100%;transform-origin:50% 95%}
.bud button{all:unset;position:absolute;left:22%;right:22%;top:10%;bottom:4%;pointer-events:auto;cursor:grab;touch-action:none;border-radius:40%;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.bud button:focus-visible{outline:2px solid #fff;outline-offset:3px}.bud.aloft{z-index:2}.budshade.aloft{z-index:2}.bud.held{z-index:4}.bud.held button{cursor:grabbing}
.budshade{position:fixed;left:0;top:0;z-index:0;width:96px;height:16px;margin:-8px 0 0 -48px;border-radius:50%;background:radial-gradient(closest-side,rgba(0,0,0,.62),rgba(10,10,12,.34) 55%,transparent);pointer-events:none}
.budsky{position:fixed;inset:0;width:100%;height:100%;z-index:6;pointer-events:none}
.budsay{position:fixed;left:0;top:0;z-index:5;width:max-content;max-width:min(330px,calc(100vw - 24px));padding:12px 16px 13px;border:2px solid #34e0ff;border-radius:14px;background:rgba(6,16,27,.97);color:#eafcff;font:22px/1.15 "V",monospace;text-align:left;box-shadow:0 0 22px rgba(52,224,255,.35);visibility:hidden;opacity:0;pointer-events:none;transition:opacity .12s}
.budsay.on{visibility:visible;opacity:1}.budsay.talk{pointer-events:auto}.budsay::after{content:"";position:absolute;left:var(--tip,50%);bottom:-9px;width:13px;height:13px;margin-left:-7px;background:#06101b;border:solid #34e0ff;border-width:0 2px 2px 0;transform:rotate(45deg)}
.budsay.r::after,.budsay.l::after{bottom:auto;top:calc(50% - 7px);margin:0}.budsay.r::after{left:-9px;transform:rotate(135deg)}.budsay.l::after{left:auto;right:-9px;transform:rotate(-45deg)}
.budsay.u::after{bottom:auto;top:-9px;transform:rotate(225deg)}
.budsay div{max-height:38vh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere}
.budsay form{all:unset;display:none;margin-top:10px;border-top:1px solid rgba(52,224,255,.35);padding-top:9px}.budsay.talk form{display:flex}
.budsay input{all:unset;flex:1;min-width:230px;box-sizing:border-box;font:22px/1.15 "V",monospace;color:#fff;caret-color:#34e0ff;padding:2px 0}.budsay input::placeholder{color:rgba(150,220,240,.75)}
.budsr{position:fixed;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}`
  const el = (tag, cls, to) => { const e = document.createElement(tag); if (cls) e.className = cls; (to || document.body).append(e); return e }
  document.head.append(css)
  const shade = el('div', 'budshade'), box = el('div', 'bud'), cv = el('canvas', '', box), btn = el('button', '', box), sky = el('canvas', 'budsky'), say = el('div', 'budsay'), said = el('div', '', say), form = el('form', '', say), inp = el('input', '', form), sr = el('div', 'budsr')
  cv.width = CW; cv.height = CH; btn.type = 'button'; btn.setAttribute('aria-label', 'Talk to REMO'); sr.setAttribute('aria-live', 'polite'); said.setAttribute('aria-hidden', 'true')
  inp.placeholder = 'Say something…'; inp.setAttribute('aria-label', 'Say something to REMO'); inp.maxLength = 500; inp.autocomplete = 'off'
  const c = cv.getContext('2d'), g = sky.getContext('2d'), pic = new Image(), pic2 = new Image()
  let two = false, S = 170, x = -90, up = 0, face = 1, frame = STAND, drawn = '', now = 0, job = 0, anim = null, floor = 0, sits = 0, vx = 0, vy = 0, held = null, ready = false, on = false, base = 0, offAt = 0
  const W = () => S * CW / CH, size = () => { S = o.size || Math.round(Math.max(118, Math.min(200, innerHeight * 0.23))); box.style.width = W() + 'px'; box.style.height = S + 'px'; floor = innerHeight - (o.floor ? o.floor() : 26); const d = Math.min(2, devicePixelRatio || 1); sky.width = innerWidth * d; sky.height = innerHeight * d; g.setTransform(d, 0, 0, d, 0, 0); if (ready) x = keep(x) }
  const edge = () => W() * 0.36 + 8, lo = () => on ? top.l : edge(), hi = () => on ? top.r : innerWidth - edge(), keep = v => Math.max(lo(), Math.min(hi(), v))
      let top = { l: 0, r: 0, h: 0, id: '' }
  const mk = (b, id) => { const m = W() * 0.2; return { l: Math.max(edge(), b.l + m), r: Math.min(innerWidth - edge(), b.r - m), h: floor - b.y, id } }
  const ledges = () => {
    const L = []; if (o.ledges) for (const b of o.ledges()) L.push(mk(b, b.id)); else { const i = document.querySelector('h1 img'), b = i && i.getBoundingClientRect(); if (b && b.width) L.push(mk({ l: b.left, r: b.right, y: b.top + b.height * 0.03 }, 'h1')) }
    return L.filter(t => t.h > S * 0.5 && t.r > t.l && (!o.ledges || floor - t.h > S * 1.05))
  }
  const look = () => { const L = ledges(), t = on ? L.find(t => t.id === top.id) : L[0]; if (!t) return false; top = t; return true }
  const under = (from, only) => ledges().find(t => (!only || t.id === only) && from >= t.h - 1 && up <= t.h && x > t.l - 20 && x < t.r + 20)
  const at = (fx, fy) => [x + (fx - 0.5) * W() * face, floor - up + (fy - FEET) * S]
  const waits = new Set(), STOP = {}, PACE = 0.82
  const each = (me, f) => new Promise((ok, no) => { const w = (dt, raw) => { if (me !== job) { waits.delete(w); no(STOP) } else if (f(dt, raw) === false) { waits.delete(w); ok() } }; waits.add(w) })
  const wait = (me, ms) => { let t = 0; return each(me, dt => (t += dt) < ms) }
  let next = 0, melts = 0, how = 1
  const TALL = {}; for (const [a, l] of [[134, '813 775 747 728 682 643 643 671 714 756 791 805 816'], [432, '808 794 769 739 717 717 736 802 830'], [454, '808 811 816 813 791 761 736 728 723 750 786 805 811'], [635, '802 780 750 690 635'], [645, '533 476 558 555 490 448 451 503 572 624 638 690 715 690'], [663, '805 835 791 717 731 758 813 816']]) l.split(' ').forEach((h, i) => { TALL[a + i] = +h })
  const soft = (a, b, q, w = 1) => { frame = a; next = b; melts = q; how = w }
  const play = (me, list, fps, f, fade) => { let t = 0; return each(me, dt => { t += dt; const q = t * fps / 1000, i = Math.floor(q); frame = list[Math.min(i, list.length - 1)]; if (fade && i < list.length - 1) soft(frame, list[i + 1], q - i, fade); if (f) f(Math.min(1, q / list.length), dt); return i < list.length }) }
  const loop = (L, t, ms, back, sharp) => { const n = L.length, p = t / ms, i = Math.floor(p), w = back ? 2 * n - 2 : n, k = j => { j %= w; return L[j < n ? j : w - j] }; frame = k(i); if (!sharp) soft(frame, k(i + 1), p - i) }
  const seq = (me, list, fade, f) => { let t = 0, i = 0, all = 0; const sum = list.reduce((a, l) => a + l[1], 0); return each(me, (dt, raw) => { t += raw; all += raw; while (i < list.length && t >= list[i][1]) t -= list[i++][1]; const l = list[Math.min(i, list.length - 1)]; frame = l[0]; if (fade && i < list.length - 1) soft(frame, list[i + 1][0], t / l[1], 2); if (f) f(Math.min(1, all / sum)); return i < list.length }) }
  const stand = () => { frame = STAND }
  const walk = async (me, to, speed = 62) => {
    to = keep(to); const from = x, way = Math.abs(to - x); if (way < 2) return stand(); face = to < x ? -1 : 1
    const w = STROLL, n = w.loop.length, ease = (w.a.length + w.b.length) / 2, rest = (n - w.i) % n, turns = Math.max(0, Math.round((way / S / STEP - ease - rest) / n))
    const pics = [...w.a], go = w.a.map((_, i) => (i + 0.5) / w.a.length); for (let i = 0; i < rest + turns * n; i++) { pics.push(w.loop[(w.i + i) % n]); go.push(1) } w.b.forEach((f, i) => { pics.push(f); go.push(1 - (i + 0.5) / w.b.length) })
    const all = go.reduce((a, b) => a + b); let at = 0, done = 0
    await play(me, pics, Math.max(24, speed / 170 / STEP), p => { const q = p * pics.length; while (at < Math.floor(q)) done += go[at++]; x = from + (to - from) * Math.min(1, (done + (q - at) * (go[at] || 0)) / all) }); x = to; stand()
  }
    const duck = (me, k = 1) => seq(me, [[432, 45], [433, 60], [434, 70], [435, 80], [436, 95], [437, 110]].map(l => [l[0], l[1] * k]), true)
  const land = (me, k = 1) => { squash = Math.max(squash, 0.09 * k); return seq(me, [[135, 22], [136, 24], [137, 28], [138, 34], [139, 50], [140, 70], [141, 60], [142, 55], [143, 55], [144, 60], [145, 65], [146, 70]], true) }
  const jump = async (me, to, h, k) => {
    await duck(me, k); const from = x, U = 170 + 40 * h / S + Math.abs(to - from) * 0.22, D = U * 1.5; let t = 0; squash = -0.13
    await each(me, (dt, raw) => { t += raw; const u = Math.min(1, t / U), d = Math.max(0, Math.min(1, (t - U) / D)); up = base + h * (d ? 1 - d * d : 1 - (1 - u) * (1 - u)); x = from + (to - from) * Math.min(1, t / (U + D)); frame = airPic(d || 1 - u); return t < U + D })
    x = to; up = base; await land(me); stand()
  }
  const leap = (me, to) => { to = keep(to); face = to < x ? -1 : 1; return jump(me, to, S * 0.36, 0.6) }
  const hop = me => jump(me, x, S * 0.55)
  const power = async me => { if (!two) return hop(me); await play(me, PULSE_IN, 14, null, 1); const t0 = now; await each(me, () => { loop(PULSE, now - t0, 85); return now - t0 < 1700 }); squash = -0.06; burst(...at(0.5, 0.55), 1.5); await play(me, PULSE_OUT, 16, null, 1); stand() }
  const point = async me => { if (!two) return; const [a, h, b] = pick(POINTS); await play(me, a, 18, null, 1); const t0 = now
    await each(me, () => { loop(h, now - t0, 170, true); return now - t0 < 1800 }); await play(me, b, 16, null, 1); stand() }
  const getUp = async me => { await seq(me, [[647, 90], [648, 130], [649, 140], [650, 210], [651, 160], [652, 100], [653, 85], [654, 80], [655, 80], [656, 100], [657, 130], [658, 90], [141, 60], [142, 55], [143, 55], [663, 60], [664, 70], [665, 60], [666, 70], [667, 65], [668, 60], [669, 60], [670, 70]], true); stand() }
  const trip = async me => { if (!two) return hop(me); const from = x, to = keep(x + face * S * 0.3)
    await seq(me, [[635, 60], [636, 75], [637, 85], [638, 85], [639, 95]], true); await seq(me, [[640, 40], [641, 50], [642, 95], [643, 55], [644, 28]], false, q => { x = from + (to - from) * q })
    squash = 0.2; await seq(me, [[645, 60], [FLAT, 90]]); await getUp(me); if (Math.random() < 0.6) speak(pick(['I’m OK!', 'Nobody saw that.', 'Totally meant to do that.'])) }
    const PALM = [0.26, 0.37]
  const juggle = async me => {
    const room = Math.min(S * 1.9, floor - up - S - 24); if (!two || calm || room < S * 0.7) return hop(me)
    const g2 = 2200, orb = { live: 1, r: 0, x: 0, y: 0, tail: [], keep: 1 }; orbs.push(orb)
    const throwUp = (h, pics) => {
      const [ax, ay] = [orb.x, orb.y], v = Math.sqrt(2 * g2 * h), [, by] = at(...PALM), T = v / g2 + Math.sqrt(2 * Math.max(1, h - (ay - by)) / g2); let t = 0
      return each(me, (dt, raw) => { t = Math.min(T, t + raw / 1000); const q = t / T, [bx] = at(...PALM); orb.x = ax + (bx - ax) * q; orb.y = ay - v * t + g2 * t * t / 2; pics(q, t); return q < 1 })
    }
    try {
      await play(me, WIND, 26); await play(me, REL.slice(0, 2), 20, q => { [orb.x, orb.y] = at(...THROW); orb.r = 6.5 * q })
      const L = [...REL.slice(2), ...BACK, ...run(575, 588)]; await throwUp(room, q => { const p = q * (L.length - 1), i = Math.floor(p); if (i >= REL.length - 2 + BACK.length && i < L.length - 1) soft(L[i], L[i + 1], p - i); else frame = L[i] })
      for (let n = Math.random() < 0.5 ? 1 : 2; n >= 0; n--) {
        squash = 0.05; let t = 0; await each(me, (dt, raw) => { t += raw; [orb.x, orb.y] = at(...PALM); orb.y += Math.sin(Math.min(1, t / 170) * Math.PI) * S * 0.03; loop(POINTS[0][1], t, 170, true); return t < (n ? 170 : 260) })
        if (n) { squash = -0.04; await throwUp(Math.min(room, S * rnd(0.7, 1.1)), (q, t) => loop(POINTS[0][1], t * 1000, 170, true)) }
      }
    } finally { orb.live = 0 }
    burst(orb.x, orb.y, 0.8); await play(me, POINTS[0][2], 17, null, 1); stand()
  }
  const rest = async me => { if (!two) return hop(me); const edge = on ? S * 0.07 : 0, dur = rnd(6000, 11000); await play(me, SIT_DOWN, 16, p => { up = base - edge * p }); sits = 1
    try { const t0 = now; await each(me, () => { loop(SITS, now - t0, 110, false, true); return now - t0 < dur }) } finally { sits = 0 }
    await play(me, SIT_UP, 16, p => { up = base - edge * (1 - p) }); up = base; stand() }
  const float = async me => { if (!two) return hop(me); await play(me, F_UP, 20, null, 2); const t0 = now, dur = rnd(2500, 4500)
    await each(me, () => { const q = Math.min(1, (now - t0) / dur), e = Math.min(1, q * 4, (1 - q) * 4); loop(FLOAT, now - t0, 95, false, true); up = base + e * e * (3 - 2 * e) * S * (0.2 + 0.025 * Math.sin((now - t0) / 330)); return q < 1 }); up = base; await play(me, F_DOWN, 20, null, 2); stand() }
  let asleep = 0
  const nap = async me => { if (!two) return hop(me); await play(me, NAP, 10, null, 1); asleep = 1; speak('Zzz…')
    try { const t0 = now, dur = rnd(9000, 16000); await each(me, () => { loop(ZZZ, now - t0, 160, true); return now - t0 < dur }) } finally { asleep = 0 }
    await play(me, WAKE, 16, null, 1); stand() }
  const hopOff = async me => { const d = x - lo() < hi() - x ? -1 : 1, high = o.desk && top.h > S * 2.2; await walk(me, d < 0 ? lo() : hi(), 74); face = d; await duck(me, 0.7); squash = -0.13; vx = d * 170; vy = 620; await fall(me, true, '', high) }
    let arriving = null, leaving = false, blue = 0, melt = 0
  const throwIn = (sx, sy) => {
    const G = 1900, h = 1 / 120, R = 12, mid = floor + (0.58 - FEET) * S, m = Math.min(innerWidth * 0.12, 180), aim = rnd(0, 6.283), spot = rnd(m, innerWidth - m); let best = null
    for (let n = 0; n < 700; n++) {
      const a = rnd(0, 6.283), v = Math.max(900, innerWidth) * rnd(0.7, 2.2); let X = sx, Y = sy, u = Math.cos(a) * v, w = Math.sin(a) * v, t = 0, sides = 0, seen = false; const way = [[X, Y]], hits = []
      while (t < 2.4) {
        t += h; w += G * h; X += u * h; Y += w * h
        if (X < R || X > innerWidth - R) { X = X < R ? R : innerWidth - R; u *= -0.82; w *= 0.96; if (t > 0.12) { sides++; seen = seen || Y > 60 && Y < mid - S } hits.push([way.length, X, Y]) }
        if (Y < R) { Y = R; w = Math.abs(w) * 0.8; hits.push([way.length, X, Y]) }
        if (Y > floor - R && w > 0) { Y = floor - R; break }
        way.push([X, Y])
      }
      if (t >= 2.4) continue
      hits.push([way.length, X, Y]); const bad = (seen ? 0 : 10) + Math.max(0, sides - 2) * 2 + (1 - Math.cos(a - aim)) * 3 + Math.abs(X - spot) / innerWidth * 4 + (X < m || X > innerWidth - m ? 4 : 0) + Math.max(0, 0.75 - t) * 6 + Math.max(0, t - 1.6) * 6
      if (!best || bad < best.bad) best = { bad, way, hits, X, u, a }
    }
    const up2 = floor - R - mid, w0 = Math.sqrt(2 * G * Math.max(1, up2)), T = w0 / G, to = keep(best.X + Math.max(-60, Math.min(60, best.u * T * 0.5)))
    for (let t = h; t < T; t += h) best.way.push([best.X + (to - best.X) * t / T, floor - R - w0 * t + G * t * t / 2]); best.way.push([to, mid]); return { ...best, to, mid, h }
  }
  const shootIn = async me => {
    x = keep(innerWidth * 0.6); if (calm) return
    const d = o.dot && o.dot(), p = o.panel && o.panel(), [sx, sy] = d || (p ? [p.x + p.w - 39, p.y + 39] : [x, 40]), W1 = throwIn(sx, sy), orb = { live: 1, r: 4, x: sx, y: sy, tail: [], keep: 1 }
    const over = (ms, f) => { const t0 = now; return each(me, () => { const q = Math.min(1, (now - t0) / ms); f(q); return q < 1 }) }
    orb.way = W1.a; arriving = orb; melt = blue = 1; box.style.opacity = shade.style.opacity = '0'; cv.style.transformOrigin = '50% 58%'; btn.style.pointerEvents = 'none'; x = W1.to; frame = STAND; orbs.push(orb); rings.push({ x: sx, y: sy, t: 0, k: 0.7 })
    const t0 = now; let hit = 0
    await each(me, () => {
      const e = Math.max(0, now - t0), f = (e + 120 * (1 - Math.exp(-e / 90))) / 1000 / W1.h, k = Math.floor(f); while (hit < W1.hits.length && k >= W1.hits[hit][0]) { burst(W1.hits[hit][1], W1.hits[hit][2], 0.45); hit++ }
      const a = W1.way[Math.min(k, W1.way.length - 1)], b = W1.way[Math.min(k + 1, W1.way.length - 1)]; orb.x = a[0] + (b[0] - a[0]) * (f - k); orb.y = a[1] + (b[1] - a[1]) * (f - k); orb.r = Math.min(12, 5 + f * 0.12); if (k >= W1.way.length - 1) { [orb.x, orb.y] = [W1.to, W1.mid]; return false }
    })
    await over(280, q => { const e = 1 - (1 - q) * (1 - q); melt = 1 - e; orb.r = q < 0.35 ? 12 + 9 * q / 0.35 : 21 * (1 - (q - 0.35) / 0.65); box.style.opacity = String(Math.min(1, e * 1.3)); shade.style.opacity = String(e * 0.9) })
    melt = 0; orb.live = 0; arriving = null; box.style.opacity = ''; put = ''; btn.style.pointerEvents = ''
    await over(550, q => { blue = 1 - q * q * (3 - 2 * q) }); blue = 0; drawn = drawnKey = ''; cv.style.transformOrigin = ''
    if (thinking) await each(me, () => thinking)
  }
  const climb = async (me, near) => {
    const want = near === undefined ? x : near, d = t => Math.abs(Math.max(t.l, Math.min(t.r, want)) - want), t = ledges().filter(t => t.h > up + S * 0.6 && t.id !== (on ? top.id : '')).sort((a, b) => d(a) - d(b))[0]
    if (!t || on) return hop(me)
    await walk(me, Math.max(t.l + 10, Math.min(t.r - 10, x)), 74); const now2 = ledges().find(q => q.id === t.id); if (!now2) return; const rise = now2.h - up
    if (rise < S * 1.3 || !two) { await duck(me, 0.8); squash = -0.13; vx = 0; vy = Math.sqrt(2 * RISE * (rise + S * 0.25)); await fall(me, false, t.id) }
    else { await play(me, F_UP, 20, null, 2); const t0 = now; await each(me, dt => { up += dt * 0.42 * Math.min(1, (now - t0 + 60) / 400); loop(FLOAT, now - t0, 95, false, true); const c = ledges().find(q => q.id === t.id); return !!c && up < c.h + 8 }); vx = vy = 0; await fall(me, false, t.id, true) }
  }
  const follow = async me => {
    const [cx, cy] = o.chase(), tx = keep(cx), far = Math.abs(tx - x), over = floor - up - S - cy
    if (on && (cx < top.l - W() || cx > top.r + W())) return hopOff(me)
    if (far > S * 2.4 && !on) return leap(me, x + Math.sign(tx - x) * Math.min(far, S * 2.4))
    if (far > W() * 0.7) return walk(me, tx, 105)
    face = cx < x ? -1 : 1; const r = Math.random()
    if (r < 0.3 && over > S * 0.4) return point(me)
    if (r < 0.42 && !on && over > S * 1.5 && ledges().some(t => t.h > S * 0.6 && cx > t.l - S && cx < t.r + S)) return climb(me, cx)
    if (r < 0.52) return hop(me)
    if (r < 0.58) return float(me)
    await wait(me, 500)
  }
    const leave = async me => {
    const mid = arriving && melt === 1 && [arriving.x, arriving.y]
    hush(); on = false; base = 0; held = null; shots.length = 0; orbs.length = 0; vx = vy = 0; box.classList.remove('held'); btn.style.pointerEvents = 'none'; cv.style.transformOrigin = '50% 58%'
    const over = (ms, f) => { const t0 = now; return each(me, () => { const q = Math.min(1, (now - t0) / ms); f(q); return q < 1 }) }, where = () => o.dot && o.dot() || [x, -80]
    if (!sits && !(up > 0)) stand()
    const b0 = blue, m0 = melt; if (!calm && !mid) await over(150, q => { blue = Math.max(b0, q * 0.85) })
    const [cx, cy] = mid || at(0.5, 0.58), orb = { live: 1, r: 0, x: cx, y: cy, tail: [], keep: 1 }; if (!calm) orbs.push(orb)
    if (mid) orb.r = 12; else await over(calm ? 250 : 210, q => { melt = Math.max(m0, q * q * (3 - 2 * q)); blue = 0.85 + 0.15 * q; orb.r = q < 0.6 ? 20 * Math.sin(q / 0.6 * Math.PI / 2) : 20 - 8 * (q - 0.6) / 0.4; box.style.opacity = String(1 - melt); shade.style.opacity = String(0.6 * (1 - melt)) })
    box.style.opacity = shade.style.opacity = '0'
    if (calm) { if (o.merge) o.merge(0, 0) } else {
      let [tx, ty] = where(); const d0 = Math.hypot(tx - cx, ty - cy) || 1, ux = (tx - cx) / d0, uy = (ty - cy) / d0
      await over(70, q => { const k = Math.sin(q * Math.PI / 2) * 10; orb.x = cx - ux * k; orb.y = cy - uy * k; orb.r = 12 + 2 * q })
      const ax = orb.x, ay = orb.y, bow = Math.min(120, d0 * 0.16) * (ux < 0 ? 1 : -1); let px = ax, py = ay, dx = ux, dy = uy
      await over(230 + Math.min(200, d0 * 0.16), q => {
        [tx, ty] = where(); const e = q * q * (0.4 + 0.6 * q), i = 1 - e, mx = (ax + tx) / 2 - uy * bow, my = (ay + ty) / 2 + ux * bow; px = orb.x; py = orb.y
        orb.x = i * i * ax + 2 * i * e * mx + e * e * tx; orb.y = i * i * ay + 2 * i * e * my + e * e * ty; orb.r = 14 - 5.25 * e
        const v = Math.hypot(orb.x - px, orb.y - py); if (v > 0.5) { dx = (orb.x - px) / v; dy = (orb.y - py) / v }
      })
      orb.r = 0; if (o.merge) o.merge(dx, dy); burst(tx, ty, 0.7); await wait(me, 750); orb.live = 0
    }
    if (o.gone) o.gone(); await wait(me, 1e9)
  }
  const shots = []
  const shoot = async me => {
    while (shots.length) {
      const [tx, ty, quick] = shots[0], far = tx - x
      if (!calm && !quick && Math.abs(far) > Math.max(340, innerWidth * 0.36)) await leap(me, tx - Math.sign(far) * 220)
      face = tx < x ? -1 : 1; shots.shift()
      const orb = { live: 1, r: 0, x: 0, y: 0, tail: [], keep: 1 }; orbs.push(orb)
      try { await play(me, calm ? [STAND] : quick ? WIND.slice(-5) : WIND, quick ? 18 : 26); await play(me, calm ? [REL[1]] : REL.slice(0, 2), 20, p => { [orb.x, orb.y] = at(...THROW); orb.r = 6 * p }) } catch (e) { orb.live = 0; throw e }
      fly(orb, tx, ty); await play(me, calm ? [STAND] : [...REL.slice(2), ...BACK], 24); stand(); if (!shots.length) await wait(me, 500)
    }
  }
  const orbs = [], rings = [], bits = []
    const fly = (orb, tx, ty) => { const a = [orb.x, orb.y], far = Math.hypot(tx - a[0], ty - a[1]); orb.keep = 0; orb.t = 0; orb.ms = calm ? 1 : 170 + Math.min(330, far * 0.3); orb.go = q => { orb.x = a[0] + (tx - a[0]) * q; orb.y = a[1] + (ty - a[1]) * q }; orb.hit = () => { orb.x = tx; orb.y = ty; B.hits.push([Math.round(tx), Math.round(ty)]); B.hits.splice(0, B.hits.length - 20); burst(tx, ty, 1) } }
  const burst = (bx, by, k) => { for (let i = 0; i < 3; i++) rings.push({ x: bx, y: by, t: -i * 110, k }); if (!calm) for (let i = 0; i < 12 * k; i++) { const a = rnd(0, 6.3), v = rnd(50, 190) * k; bits.push({ x: bx, y: by, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: 0, s: pick([2, 3, 4]), c: pick(['#fff', '#34e0ff', '#ffc35a']) }) } }
  let dirty = false
  const glow = (cx, cy, r, a = 1) => { const q = g.createRadialGradient(cx, cy, 0, cx, cy, r * 3.6); q.addColorStop(0, 'rgba(52,224,255,' + 0.55 * a + ')'); q.addColorStop(1, 'rgba(52,224,255,0)'); g.fillStyle = q; g.beginPath(); g.arc(cx, cy, r * 3.6, 0, 7); g.fill(); const h = g.createRadialGradient(cx, cy, 0, cx, cy, r); h.addColorStop(0, 'rgba(255,255,255,' + a + ')'); h.addColorStop(0.8, 'rgba(52,224,255,' + 0.95 * a + ')'); h.addColorStop(1, 'rgba(52,224,255,' + 0.35 * a + ')'); g.fillStyle = h; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill() }
  const draw = dt => {
    if (!orbs.length && !rings.length && !bits.length) { if (dirty) { g.clearRect(0, 0, innerWidth, innerHeight); dirty = false } return }
    dirty = true; g.clearRect(0, 0, innerWidth, innerHeight); g.lineCap = g.lineJoin = 'round'
    for (const b of orbs) {
      if (b.go) { b.t += dt; const q = Math.min(1, b.t / b.ms); b.go(q * q * (3 - 2 * q) * 0.35 + q * 0.65); if (q >= 1) { b.hit(); b.go = null; b.fade = 700 } } else if (b.fade) b.fade -= dt
      if (b.r) b.tail.push([b.x, b.y, now]); while (b.tail.length && now - b.tail[0][2] > 380) b.tail.shift()
      if (b.live) for (const [w, a, col] of [[12, 0.13, '52,224,255'], [5, 0.3, '52,224,255'], [1.8, 1, '255,255,255']]) for (let i = 1; i < b.tail.length; i++) { const f = i / b.tail.length; g.strokeStyle = 'rgba(' + col + ',' + a * f * f + ')'; g.lineWidth = w; g.beginPath(); g.moveTo(b.tail[i - 1][0], b.tail[i - 1][1]); g.lineTo(b.tail[i][0], b.tail[i][1]); g.stroke() }
      if (b.live) glow(b.x, b.y, (b.r || 0.1) * (1 + 0.12 * Math.sin(now / 90)), b.fade === undefined ? 1 : Math.max(0, b.fade / 700))
    }
    for (const r of rings) { r.t += dt; if (r.t < 0) continue; const q = r.t / 620; if (q < 1) { g.strokeStyle = 'rgba(52,224,255,' + (1 - q) * 0.75 + ')'; g.lineWidth = 2; g.beginPath(); g.arc(r.x, r.y, 8 + q * 40 * r.k, 0, 7); g.stroke() } }
    for (const b of bits) { b.t += dt; b.vy += 320 * dt / 1000; b.x += b.vx * dt / 1000; b.y += b.vy * dt / 1000; g.globalAlpha = Math.max(0, 1 - b.t / 650); g.fillStyle = b.c; g.fillRect(Math.round(b.x), Math.round(b.y), b.s, b.s) } g.globalAlpha = 1
    for (const [a, gone] of [[orbs, b => !b.live || (b.fade !== undefined && b.fade <= 0)], [rings, r => r.t > 620], [bits, b => b.t > 650]]) for (let i = a.length; i--;) if (gone(a[i])) a.splice(i, 1)
  }
  let talkFrom = 0, talkTill = 0, text = '', shown = 0, until = 0, chat = false, asking = false, pokes = 0, pokeAt = 0, last = ''
  const speak = (t, ms) => { if (o.desk || o.quiet) return; text = String(t); talkFrom = now; talkTill = calm || /^Zz/.test(text) ? 0 : now + text.length * 24 + 700; shown = calm ? text.length : 0; until = now + (ms || 2600 + text.length * 62); said.textContent = calm ? text : ''; sr.textContent = text; say.classList.add('on'); B.said = text }
  const hush = () => { say.classList.remove('on', 'talk'); chat = asking = false; inp.blur(); text = ''; side = 0 }
  const line = () => {
    const h = new Date().getHours(), when = h < 5 ? 'It’s late. You should sleep. I don’t have to.' : h < 12 ? 'Good morning. I already did my stretches.' : h < 18 ? 'Good afternoon. I’ve been pacing.' : 'Good evening. Nice and quiet down here.'
    const l = [when, 'Tap anywhere. I never miss.', 'Pick me up. I land on my feet. Mostly.', 'You type it, I’ll cheer for it.', 'This floor never stops moving. Great for the legs.', 'I’ve been practicing my orb. Watch this.', 'The hair is real. Don’t touch it.', 'Where are we going today?', 'Three thousand what? Nobody knows.',
      'I live in your watch now.', 'Throw me. Go on.', 'Flick me at the wall. I bounce.']
    let t; do t = pick(l); while (t === last); return last = t
  }
    const mouth = () => [...at(0.79, MOUTH), face]
  const bubbled = () => !!(o.bubble && o.bubble())
  const poke = () => {
    if (o.desk && o.tap) { pokes = 0; o.tap(mouth()); const t0 = now; return doing(async me => { stand(); await each(me, () => bubbled() || now - t0 < 1500) }) }
    pokes = now - pokeAt < 2500 ? pokes + 1 : 1; pokeAt = now
    if (asleep) { speak(pick(['Huh? I’m up!', 'Five more minutes…', 'I wasn’t sleeping.'])); return doing(async me => stand()) }
    if (document.documentElement.dataset.remoTalk === '1' && pokes < 4) { if (chat) return hush(); speak(line(), 60000); chat = true; say.classList.add('talk'); if (!matchMedia('(pointer:coarse)').matches) setTimeout(() => inp.focus({ preventScroll: true }), 60); return doing(async me => { stand(); await each(me, () => chat) }) }
    speak(pokes > 7 ? 'OK. You asked for it.' : pokes > 5 ? 'I’m warning you.' : pokes > 3 ? 'Hey. That tickles.' : line())
    doing(pokes > 7 ? async me => { pokes = 0; await power(me) } : /Watch this/.test(text) ? async me => { await wait(me, 1400); await juggle(me) } : pokes > 3 || Math.random() < 0.4 ? hop : async me => { stand(); await wait(me, 1800) })
  }
  form.addEventListener('submit', e => { e.preventDefault(); const t = inp.value.trim(); if (!t || asking) return; inp.value = ''; asking = true; speak('…', 90000); document.documentElement.dataset.remoAsk = t; document.dispatchEvent(new Event('remo-ask')) })
  document.addEventListener('remo-answer', () => { const t = document.documentElement.dataset.remoAnswer || ''; delete document.documentElement.dataset.remoAnswer; if (!asking || !t) return; asking = false; speak(t, 60000) })
  say.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { hush(); btn.focus() } })
    const G = 2400, VT = 3800, MID = 0.46
  let ang = 0, spin = 0, squash = 0, tossing = false, grip = [0, 0], handX = 0, handV = 0
  const low = () => S * (MID - Math.hypot(MID * Math.cos(ang), 0.25 * Math.sin(ang))), lean = () => Math.atan2(Math.sin(ang), Math.cos(ang))
  const grab = e => {
    held.on = true; held.ox = x - (held.x - held.dx); held.oy = up - (floor - held.y - held.dy); held.tx = e.clientX; held.ty = e.clientY; grip = [held.dx, MID * S - held.dy];
    box.classList.add('held'); on = false; base = 0; vx = vy = 0; hush(); shots.length = 0; doing(async me => { await each(me, () => { if (two) loop(FLOAT, now, 95, false, true); else frame = AIR[6] }) })
  }
  btn.addEventListener('pointerdown', e => { if (e.button) return; held = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: e.clientX - x, dy: floor - up - e.clientY, on: false, way: [[e.timeStamp, e.clientX, e.clientY]] }; btn.setPointerCapture(e.pointerId); if (!on && up > 4) grab(e) })
  btn.addEventListener('pointermove', e => {
    if (!held || e.pointerId !== held.id) return
    const all = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const q of all.length ? all : [e]) held.way.push([q.timeStamp, q.clientX, q.clientY]); if (held.way.length > 120) held.way.splice(0, 60)
    if (!held.on) { if (Math.hypot(e.clientX - held.x, e.clientY - held.y) < 7) return; grab(e) }
    held.tx = e.clientX; held.ty = e.clientY; carry()
  })
  const carry = () => { x = keep(held.tx - held.dx + held.ox); up = Math.max(0, Math.min(innerHeight - S * 0.5, floor - held.ty - held.dy + held.oy)) }
  const flick = (way, t1) => {
    const L = way.filter(w => t1 - w[0] < 80); if (L.length < 2 || t1 - L[L.length - 1][0] > 60) return [0, 0]
    let n = 0, t = 0, X = 0, Y = 0; for (const w of L) { const k = Math.exp((w[0] - t1) / 40); n += k; t += k * w[0]; X += k * w[1]; Y += k * w[2] } t /= n; X /= n; Y /= n
    let d = 0, a = 0, b = 0; for (const w of L) { const k = Math.exp((w[0] - t1) / 40), q = w[0] - t; d += k * q * q; a += k * q * (w[1] - X); b += k * q * (w[2] - Y) }
    if (d < 1) return [0, 0]; a *= 1000 / d; b *= -1000 / d; const m = Math.min(1, 5000 / (Math.hypot(a, b) || 1)); return [a * m, b * m]
  }
  let dragged = false
  const drop = e => {
    if (!held || e.pointerId !== held.id) return; const h = held; held = null; box.classList.remove('held'); dragged = h.on; if (!h.on) return
    [vx, vy] = e.type === 'pointerup' ? flick(h.way, e.timeStamp) : [0, 0]
    const [a, b] = grip, C = Math.cos(ang), N = Math.sin(ang); x += a - (a * C - b * N); up += a * N + b * C - b; grip = [0, 0]
    spin = calm ? 0 : Math.max(-9, Math.min(9, spin * 0.6 + vx * 0.0026)); doing(dropped)
  }
  const dropped = async me => {
    frame = AIR[6]
    const t = Math.hypot(vx, vy) < 250 && ledges().find(t => x > t.l - 20 && x < t.r + 20 && up < t.h && up > t.h - S * 0.45); if (t) { vx = vy = spin = 0; await each(me, dt => (up += dt * 0.6) < t.h + 6) }
    if (await toss(me) === 'hard') return speak(pick(['Ow.', 'I’m OK!', 'Nobody saw that.']))
    if (on) speak(pick(['Nice view from up here.', 'King of the letters.', 'Don’t look down.'])); else if (Math.random() < 0.5) speak(pick(['Again!', 'I meant to do that.', 'Ten out of ten.']))
  }
  const toss = async me => {
    on = false; base = 0; let hard = false, hits = 0, flat = false
    await each(me, ms => {
      const L = ledges(), n = Math.max(1, Math.ceil(ms / 4)), h = ms / 1000 / n, l = edge(), r = innerWidth - l, roof = floor - S * 0.95
      for (let i = 0; i < n; i++) {
        const from = up + low()
        if (on && (x < top.l - 20 || x > top.r + 20)) { on = flat = false; base = 0 }
        if (flat) { const f = (hard ? 1500 : 2100) * h; vx = Math.abs(vx) <= f ? 0 : vx - Math.sign(vx) * f; x += vx * h }
        else { const v = Math.hypot(vx, vy), ax = -G * vx * v / VT / VT, ay = -G - G * vy * v / VT / VT; x += vx * h + ax * h * h / 2; up += vy * h + ay * h * h / 2; vx += ax * h; vy += ay * h }
        if (x < l && vx < 0 || x > r && vx > 0) { const hit = Math.abs(vx); x = x < l ? l : r; vx *= -0.55; vy *= 0.92; spin = -spin * 0.5; if (!flat) squash = Math.max(squash, Math.min(0.1, hit / 16000)) }
        if (up > roof && vy > 0) { up = Math.max(roof, Math.min(up, from)); vy *= -0.45 }
        if (vy < 0 || hits) { const w = hits ? 15 : 7; spin += (-w * w * lean() - 1.7 * w * spin) * h } ang += spin * h
        if (flat) { up = base - low(); continue }
        const to = up + low(), t = vy < 0 && L.filter(t => from >= t.h - 1 && to <= t.h && x > t.l - 20 && x < t.r + 20).sort((a, b) => b.h - a.h)[0]
        if (vy >= 0 || !t && to > 0) continue
        const hit = -vy; if (t) { top = t; on = true; base = t.h; offAt = now + rnd(10000, 16000) } else { on = false; base = 0 }
        if (!hits++ && two && hit * hit > 2 * G * S * 1.55) hard = true
        up = base - low(); vy = hit > 220 ? hit * (hard ? 0.24 : 0.36) : 0; vx *= hard ? 0.75 : 0.82; spin *= 0.5; squash = Math.max(squash, Math.min(0.2, hit / 7000)); flat = !vy
      }
      if (Math.abs(vx) > 60) face = vx < 0 ? -1 : 1
      frame = hard ? FLAT : flat ? 137 : airPic(vy / 1100)
      return !(flat && Math.abs(vx) < 15 && Math.abs(lean()) < 0.05)
    })
    tossing = false; up = base; vx = vy = spin = 0; if (hard) await getUp(me); else await land(me, 0.4); stand(); return hard ? 'hard' : ''
  }
  const RISE = 3000, DROP = 1700
  const fall = async (me, past, only, glide) => {
    on = false; base = 0; let peak = up; glide = glide && two; const t0 = now
    await each(me, (_, dt) => {
      const from = up; peak = Math.max(peak, up); vy -= (vy > 0 ? RISE : DROP) * dt / 1000; if (glide && vy < -250) vy = -250; up += vy * dt / 1000; x += vx * dt / 1000; const k = keep(x); if (k !== x) { x = k; vx *= -0.5 } if (glide && vy < -60) loop(FLOAT, now - t0, 95, false, true); else frame = airPic(vy / 620)
      if (!past && vy < 0) { const t = under(from, only); if (t) { top = t; on = true; base = t.h; offAt = now + rnd(10000, 16000); return false } }
      return up > 0
    })
    up = base; vx = vy = 0; x = keep(x); const hard = !glide && two && peak - base > S * 1.6; if (hard) { squash = 0.2; await seq(me, [[645, 60], [FLAT, 90]]); await getUp(me) } else if (glide) await play(me, F_DOWN, 20, null, 2); else await land(me); stand(); return hard ? 'hard' : ''
  }
  btn.addEventListener('pointerup', drop); btn.addEventListener('pointercancel', drop)
  btn.addEventListener('click', e => { if (dragged) { dragged = false; return } poke() })
  addEventListener('click', e => {
    if (!ready || o.desk || box.contains(e.target) || say.contains(e.target) || (!e.clientX && !e.clientY)) return
    if (chat) hush()
    shots.push([e.clientX, e.clientY]); if (shots.length > 4) shots.shift(); if (!shooting) doing(shoot)
  }, true)
  let shooting = false
  const doing = async f => { if (leaving || arriving && f !== leave) return; leaving = f === leave; const me = ++job, woke = asleep && !held; asleep = 0; shooting = f === shoot; const flew = tossing; tossing = f === dropped; try { if (woke && !leaving) { await play(me, WAKE, 20, null, 1); stand() } if (up > base && !held && f !== dropped && !leaving) { if (!flew) vx = vy = 0; await fall(me) } if (f !== enter && !leaving && !held && keep(x) !== x) await walk(me, keep(x), shooting ? 420 : 200); await f(me); if (me === job) { shooting = false; day(me) } } catch (e) { if (e !== STOP) throw e } }
  const day = async me => {
    try {
      for (;;) {
        if (bubbled() && !(o.chase && o.chase())) { stand(); await each(me, () => bubbled() && !(o.chase && o.chase())); continue }
        stand(); const w0 = now, wl = rnd(1200, 3200); await each(me, () => now - w0 < wl && !(o.chase && o.chase())); if (calm) { await wait(me, 1e9); continue }
        if (o.chase && o.chase()) { await follow(me); continue }
        if (on && now > offAt) { await hopOff(me); continue }
        if (o.ledges && !on && Math.random() < 0.16) { await climb(me); continue }
        const r = Math.random()
        if (r < 0.5) await walk(me, rnd(lo(), hi()), Math.random() < 0.3 ? 64 : rnd(38, 52)); else if (r < 0.58) await leap(me, x + (x > (lo() + hi()) / 2 ? -1 : 1) * rnd(160, 320)); else if (r < 0.67) await juggle(me); else if (r < 0.73) await hop(me); else if (r < 0.8) await rest(me); else if (r < 0.85) await float(me); else if (r < 0.89) await nap(me); else if (r < 0.93) await point(me); else if (r < 0.955) await trip(me); else if (r < 0.985 && o.desk && two) { shots.push([rnd(innerWidth * 0.1, innerWidth * 0.9), rnd(innerHeight * 0.15, innerHeight * 0.55)]); await shoot(me) } else await power(me)
      }
    } catch (e) { if (e !== STOP) throw e }
  }
  let was = 0, drawnKey = '', put = '', side = 0, aloft = false, blinkAt = 0, gl = 0, thinking = false, chased = false
  const tick = t => {
    requestAnimationFrame(tick); const dt = Math.max(0, Math.min(50, t - was || 16)); was = t; now = t
    next = 0; for (const w of [...waits]) w(leaving || shooting || tossing ? dt : dt * PACE, dt)
    const ch = !!(o.chase && o.chase()); if (ch !== chased) { chased = ch; if (ch && !held && !tossing) doing(async () => {}) }
    if (on) { if (look()) { if (top.h !== base) { up += top.h - base; base = top.h; x = keep(x) } } else if (o.ledges && !held) { on = false; base = 0; doing(async () => {}) } }
    if (held && held.on) { const q = Math.exp(-dt / 45); held.ox *= q; held.oy *= q; carry()
      const h = Math.max(4, dt) / 1000, v = (x - handX) / h, was = handV; handX = x; handV += (v - handV) * Math.min(1, h * 30); const a = Math.max(-14000, Math.min(14000, (handV - was) / h)), R = S * 0.6
      if (Math.abs(handV) > 60) face = handV < 0 ? -1 : 1
      if (!calm) for (let i = 0; i < 4; i++) { spin += (a * 0.5 / R * Math.cos(ang) - G / R * Math.sin(ang) - 6 * spin + handV * 0.004) * h / 4; ang += spin * h / 4; if (Math.abs(ang) > 1) { ang = Math.sign(ang); spin = 0 } }
    } else if (!tossing && ang) { ang = lean() * Math.exp(-dt / 70); if (Math.abs(ang) < 0.004) ang = 0 }
    squash *= Math.exp(-dt / 80); if (Math.abs(squash) < 0.002) squash = 0
    const high = on || up > 0; if (high !== aloft) { aloft = high; box.classList.toggle('aloft', high) } shade.classList.toggle('aloft', on)
    const still = frame === STAND || sits, k = still && !calm ? 1 + Math.sin(t / (sits ? 620 : 380)) * 0.009 : 1 - squash
    let pic1 = frame, nx = next, mq = melts
    if (!blinkAt) blinkAt = t + rnd(1500, 4000)
    gl = Math.max(0, Math.min(1, gl + ((asking || thinking) && two ? 1 : -1) * dt / 700))
    if (frame === STAND && gl > 0 && two) { const L = gl >= 1 ? GLOW : asking || thinking ? GLOW_IN : GLOW_OUT, p = gl >= 1 ? t / 130 % GLOW.length : (L === GLOW_IN ? gl : 1 - gl) * (L.length - 1), i = Math.floor(p); pic1 = L[i]; nx = L[gl >= 1 ? (i + 1) % L.length : Math.min(L.length - 1, i + 1)]; mq = p - i }
    else if (frame === STAND && now < talkTill) pic1 = TALK[Math.floor((now - talkFrom) / 85) % TALK.length]
    else if (frame === STAND && !calm) { const b = Math.floor((t - blinkAt) / 42); if (b >= BLINK.length) blinkAt = t + rnd(2500, 6500); else if (b >= 0) pic1 = BLINK[b] } else if (t > blinkAt) blinkAt = t + rnd(400, 1500)
    const in2 = pic1 >= X2 || (pic1 >= 107 && pic1 <= 180); if (in2 && !two) pic1 = STAND
    let grow = 1, sink = SINK(pic1)
    if (nx && how === 2 && pic1 === frame && nx === next) { const a = TALL[pic1], b = TALL[nx]; sink += (SINK(nx) - sink) * mq; if (a && b && two) { if (mq >= 0.5) pic1 = nx; grow = (a + (b - a) * mq) / TALL[pic1] } nx = 0 }
    if (nx && (!two || mq < 0.04 || nx === pic1)) nx = 0; const key = nx ? pic1 + '>' + nx + mq.toFixed(1) : pic1
    if (drawnKey !== key || blue) {
      drawn = pic1; drawnKey = key; c.clearRect(0, 0, CW, CH)
      const blit = (n, a) => { const s2 = two && (n >= X2 || (n >= 107 && n <= 180)), k = !s2 ? n : n >= X2 ? n - X2 : 273 + n - 107; c.globalAlpha = a; c.drawImage(s2 ? pic2 : pic, k % COLS * CW, Math.floor(k / COLS) * CH, CW, CH, 0, 0, CW, CH) }
      blit(pic1, nx ? 1 - mq : 1); if (nx) { c.globalCompositeOperation = 'lighter'; blit(nx, mq) } c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'
      if (blue) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(52,224,255,' + blue + ')'; c.fillRect(0, 0, CW, CH); c.globalCompositeOperation = 'source-over' }
    }
    const sm = 1 - 0.86 * melt; const gx = grip[0], gy = (0.95 - FEET + MID) * -S + grip[1], hung = held && held.on; cv.style.transform = (sink ? 'translateY(' + (-sink * S).toFixed(1) + 'px) ' : '') + (ang ? 'translate(' + (hung ? gx : 0).toFixed(1) + 'px,' + (hung ? gy : (0.95 - FEET + MID) * -S).toFixed(1) + 'px) rotate(' + ang.toFixed(4) + 'rad) translate(' + (hung ? -gx : 0).toFixed(1) + 'px,' + (hung ? -gy : (0.95 - FEET + MID) * S).toFixed(1) + 'px) ' : '') + 'scale(' + face * (2 - k) * sm + ',' + k * sm * grow + ')'
    const p = 'translate(' + (x - W() / 2).toFixed(1) + 'px,' + (floor - up - FEET * S).toFixed(1) + 'px)'; if (p !== put) { box.style.transform = put = p; if (o.tell && !melt) o.tell([x - W() * 0.28, floor - up - FEET * S + S * 0.1, W() * 0.56, S * 0.86]); shade.style.transform = 'translate(' + x.toFixed(1) + 'px,' + (floor - base - 1) + 'px) scale(' + (S / 170 / (1 + (up - base) / S)).toFixed(3) + ')'; shade.style.opacity = melt === 1 ? '0' : Math.max(0.15, 1 - (up - base) / S).toFixed(2) }
    if (text) {
      if (shown < text.length) { shown = Math.min(text.length, shown + dt / 24); said.textContent = text.slice(0, Math.floor(shown)); said.scrollTop = 1e6 }
      const w = say.offsetWidth, h = say.offsetHeight, off = W() * 0.4 + 14
      const fits = d => d > 0 ? x + off + w < innerWidth - 12 : x - off - w > 12; if (!side || !fits(side)) side = fits(1) && (x < innerWidth / 2 || !fits(-1)) ? 1 : fits(-1) ? -1 : 0
      const bx = side > 0 ? x + off : side < 0 ? x - off - w : Math.max(12, Math.min(innerWidth - w - 12, x - w / 2)), over = floor - up - S * 0.97 - h - 8, below = !side && over < 12, by = below ? floor - up + 16 : Math.max(12, side ? Math.min(innerHeight - h - 12, floor - up - S * 0.62 - h / 2) : over)
      say.classList.toggle('r', side > 0); say.classList.toggle('l', side < 0); say.classList.toggle('u', below)
      say.style.transform = 'translate(' + Math.round(bx) + 'px,' + Math.round(by) + 'px)'; say.style.setProperty('--tip', Math.max(20, Math.min(w - 20, x - bx)) + 'px')
      if (now > until && !asking && document.activeElement !== inp) hush()
    }
    draw(dt)
  }
  const enter = async me => { if (o.desk) return shootIn(me); if (o.drop) { x = innerWidth / 2; up = innerHeight * 1.05; vx = vy = 0; return doing(dropped) } if (!calm) { x = -W() / 2; await walk(me, Math.min(innerWidth * 0.24, 360), 95) } let met = false; try { met = sessionStorage.buddy; sessionStorage.buddy = 1 } catch { } if (!met) { speak(o.app ? 'Hi, I’m REMO. Tap me, or tap anywhere.' : 'Hi, I’m REMO. Click me, or click anywhere.'); await hop(me); if (!o.app) { for (let i = 0; i < 40 && !two; i++) await wait(me, 100); await point(me) } } }
      let shotGap = 0; const gapNext = () => 5 + Math.floor(Math.random() * 6)
  const shootAt = (tx, ty) => { if (!ready || held || leaving || arriving || tossing || (o.chase && o.chase())) return; if (!shotGap) shotGap = gapNext(); if (--shotGap > 0) return; shots.push([tx, ty, 1]); if (shots.length > 4) shots.shift(); if (!shooting) doing(shoot) }
  const B = window.__buddy = { hits: [], said: '', get at() { return { x, up, base, on, frame, drawn, asleep, two, glow: gl, face, floor, S, held: !!held, ang, vx, vy, tossing, chat, asking, ready, blue, melt, orb: arriving && [arriving.x, arriving.y, arriving.way] } }, speak, poke, shootAt, mouth, think: v => { thinking = !!v; if (thinking && !held && !(o.chase && o.chase())) doing(async me => { stand(); await each(me, () => thinking) }) }, talk: n => { const ms = Math.min(7000, n * 24 + 700); talkFrom = now; talkTill = now + ms; if (!held && !asleep) doing(async me => { stand(); await wait(me, ms) }) }, bye: () => ready ? doing(leave) : o.gone && o.gone(), go: n => doing({ hop, power, juggle, rest, float, nap, point, trip, hopOff, climb, leap: me => leap(me, innerWidth - x), walk: me => walk(me, innerWidth - x), march: me => walk(me, innerWidth - x, 80) }[n]) }
  pic.onload = () => {
    size(); addEventListener('resize', size)
    B.come = () => { if (ready) return; now = was = performance.now(); ready = true; if (calm) x = keep(innerWidth * 0.2); requestAnimationFrame(tick); doing(enter) }
    if (o.wait && !o.wait()) c.drawImage(pic, 0, 0, CW, CH, 0, 0, CW, CH); else B.come()
    if (o.src2) { pic2.onload = () => { two = true }; pic2.src = o.src2 }
  }
  pic.src = o.src
}
