/* Watch Kit — the watch's interface and the simulator around it. One file, no build step, no libraries.
   Written for the watch's Chrome 101 (plain ES2020).

   The same page runs in two roles:
     watch    on the real watch (or ?role=watch): it can mirror itself to the computer and be driven by it
     viewer   the simulator on a computer: it can follow the real watch and drive it
   They talk through the kit's server: one Server-Sent Events stream (/api/events) plus small POSTs. Nothing here
   sends pictures; the mirror sends what the screen shows (page, open app, sphere's turn) as a few hundred bytes. */
(function () {
  'use strict'
  var VERSION = '1.20'
  var $ = function (id) { return document.getElementById(id) }
  var qs = new URLSearchParams(location.search)
  var ON_WATCH = qs.get('watch') === '1' || (Math.min(innerWidth, innerHeight) <= 520 && Math.abs(innerWidth - innerHeight) < 80)
  var ROLE = qs.get('role') || (ON_WATCH ? 'watch' : 'viewer')
  document.body.classList.add(ON_WATCH ? 'on-watch' : 'desk')
  var watch = $('watch')
  $('kitVersion').textContent = VERSION
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('wk.' + k); return v == null ? d : JSON.parse(v) } catch (e) { return d } },
    set: function (k, v) { try { localStorage.setItem('wk.' + k, JSON.stringify(v)) } catch (e) { } }
  }
  var applying = false                                   // true while a viewer copies the watch's state (no logging, no echo)

  /* ---------- icons (24 × 24, stroked) ---------- */
  var I = {
    back: '<path d="M15 5l-7 7 7 7"/>',
    down: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8"/>',
    wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.3" r="1.3" fill="currentColor" stroke="none"/>',
    cast: '<rect x="3" y="4" width="18" height="12.5" rx="2"/><path d="M8 20.5h8M12 16.5v4"/>',
    hand: '<path d="M8.5 12.5V6a1.5 1.5 0 0 1 3 0v5.5M11.5 5V4a1.5 1.5 0 0 1 3 0v7.5M14.5 6a1.5 1.5 0 0 1 3 0v7c0 4.2-2.6 7-6.6 7-2.9 0-4.4-1.4-5.9-4l-1.9-3.4a1.5 1.5 0 0 1 2.6-1.5l1.3 1.9"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    touch: '<circle cx="12" cy="12" r="2.6"/><circle cx="12" cy="12" r="7.2"/>',
    chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9.5 2.5V6M14.5 2.5V6M9.5 18v3.5M14.5 18v3.5M2.5 9.5H6M2.5 14.5H6M18 9.5h3.5M18 14.5h3.5"/>',
    data: '<path d="M7.5 4v15M7.5 19l-3-3M7.5 19l3-3M16.5 20V5M16.5 5l-3 3M16.5 5l3 3"/>',
    box: '<path d="M4 7.5L12 3.5l8 4v9l-8 4-8-4z"/><path d="M4 7.5l8 4 8-4M12 11.5v9"/>',
    code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.8 4.5l-3.6 15"/>',
    info: '<circle cx="12" cy="12" r="8.8"/><path d="M12 11v5.6"/><circle cx="12" cy="7.9" r="1.2" fill="currentColor" stroke="none"/>',
    play: '<path d="M8.5 5.5l10 6.5-10 6.5z" fill="currentColor"/>',
    stop: '<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor"/>',
    open: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    store: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
    eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    scan: '<path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5M4 12h16"/>',
    gauge: '<path d="M4.5 17a8.5 8.5 0 1 1 15 0"/><path d="M12 13l3.5-4"/>'
  }
  function svg(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + I[n] + '</svg>' }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] }) }
  $('sheetBack').innerHTML = svg('back'); $('appBack').innerHTML = svg('back')

  /* ---------- talking to the kit's server (every byte counted, for Settings › Data use) ---------- */
  var used = { api: 0, mirror: 0, voice: 0, tests: 0, live: 0 }, usedStart = Date.now()
  function count(kind, n) { used[kind] = (used[kind] || 0) + n; if (cur.kind === 'setting' && cur.name === 'data') refreshSheet() }
  function api(method, path, data, type, kind) {
    var body = data == null ? undefined : type ? data : JSON.stringify(data)
    var size = body == null ? 0 : body.size != null ? body.size : body.length
    return fetch(path, { method: method, headers: body == null ? {} : { 'Content-Type': type || 'application/json' }, body: body }).then(function (r) {
      return r.text().then(function (t) { count(kind || 'api', size + t.length + 350); var j; try { j = JSON.parse(t) } catch (e) { j = t } if (!r.ok && j && typeof j === 'object') j._status = r.status; return j })
    })
  }
  function log(kind, what, extra) {
    if (applying) return
    var e = { kind: kind, what: what, from: ROLE === 'watch' ? 'watch' : 'simulator' }; for (var k in extra || {}) e[k] = extra[k]
    api('POST', 'api/log', e).catch(function () { })
    if (window.WK_WEB) { var mine = { t: Date.now() }; for (var k2 in e) mine[k2] = e[k2]; events.push(mine); if (events.length > 300) events.shift(); logSoon() }   // no server to send it back
  }
  function kb(n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB' : (n / 1048576).toFixed(1) + ' MB' }
  function cellular() { var c = navigator.connection; return !!(c && c.type === 'cellular') }

  var toastT = 0
  function toast(msg) { var t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on') }, 1800) }

  /* ---------- the clock ---------- */
  function tick() { var d = new Date(); $('clock').textContent = d.getHours() % 12 === 0 ? '12' + ':' + ('0' + d.getMinutes()).slice(-2) : (d.getHours() % 12) + ':' + ('0' + d.getMinutes()).slice(-2) }
  tick(); setInterval(tick, 5000)

  /* ---------- pages: Clock · Apps · Log · Settings, swiped sideways ---------- */
  var PAGES = ['clock', 'apps', 'log'], page = 0
  function go(i) {
    if (i === 'settings') { go(1); return renderSettings() }               // Settings is an app on the sphere now
    if (typeof i === 'string') i = PAGES.indexOf(i)
    i = Math.max(0, Math.min(PAGES.length - 1, i)); if (i === page) return
    page = i; $('pager').style.transform = 'translateX(' + (-i * 100 / PAGES.length) + '%)'
    var d = $('dots').children; for (var k = 0; k < d.length; k++) d[k].classList.toggle('on', k === i)
    $('dots').classList.toggle('lift', i === 1); $('dots').classList.toggle('hide', i === 0); $('clock').classList.toggle('dim', i === 0); if (i !== 0) orbsShow(false)
    log('page', 'open', { page: PAGES[i] })
    if (i === 0) drawFace(); if (i === 1) wake()
    setTimeout(function () { edgeScaleAll(); stateSoon(); layoutSoon() }, 400)
  }
  function swipeable(el, edgeOnly) {
    var s = null
    el.addEventListener('pointerdown', function (e) {
      var r = watch.getBoundingClientRect(), x = (e.clientX - r.left) / r.width
      if (edgeOnly && x > 0.13 && x < 0.87) { s = null; return }
      s = { x: e.clientX, y: e.clientY, t: Date.now(), edge: edgeOnly }
    })
    el.addEventListener('pointerup', function (e) {
      if (!s) return; var dx = e.clientX - s.x, dy = e.clientY - s.y, ok = Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4 && Date.now() - s.t < 700; s = null
      if (ok) { dragGone = true; go(page + (dx < 0 ? 1 : -1)) }
    })
  }
  var dragGone = false
  swipeable($('pLog')); swipeable($('pApps'), true); swipeable($('pClock'))
  $('dots').addEventListener('click', function (e) { var i = [].indexOf.call(this.children, e.target); if (i >= 0) go(i) })
  function crown() { if (cur.kind) back(); else go((page + 1) % PAGES.length) }
  $('crown').addEventListener('click', function () { if (driving()) return sendDrive({ do: 'crown' }); crown() })
  addEventListener('keydown', function (e) {
    if (/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) { if (e.key === 'Escape') document.activeElement.blur(); return }
    if (e.key === 'F9') { e.preventDefault(); crown() }                    // the watch's crown arrives as F9
    else if (e.key === 'ArrowRight') go(page + 1)
    else if (e.key === 'ArrowLeft') go(page - 1)
    else if (e.key === 'Escape' || e.key === 'Backspace') back()
  })

  /* rows in a scrolling list shrink and fade toward the top and bottom edge, so the list follows the screen's curve */
  function edgeScale(sc) {
    var r = sc.getBoundingClientRect(); if (!r.height) return
    var mid = r.top + r.height / 2, half = r.height / 2, rows = sc.querySelectorAll('.row')
    for (var i = 0; i < rows.length; i++) {
      var b = rows[i].getBoundingClientRect(), d = Math.abs(b.top + b.height / 2 - mid) / half
      var k = d < 0.5 ? 1 : Math.max(0.74, 1 - (d - 0.5) * 0.55), o = d < 0.62 ? 1 : Math.max(0.2, 1 - (d - 0.62) * 1.9)
      rows[i].style.transform = k === 1 ? '' : 'scale(' + k.toFixed(3) + ')'; rows[i].style.opacity = o === 1 ? '' : o.toFixed(2)
    }
  }
  function edgeScaleAll() { ['logScroll', 'sheetScroll'].forEach(function (id) { edgeScale($(id)) }) }
  ;['logScroll', 'sheetScroll'].forEach(function (id) {
    var raf = 0; $(id).addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(function () { raf = 0; edgeScale($(id)); stateSoon() }) }, { passive: true })
  })

  /* ---------- the app sphere: the apps are balls on the outside of a globe of small dots, so it reads as a sphere
     from any side. Drag spins it; it coasts and keeps turning slowly. Tap an app: it opens (its note, if it isn't
     built yet). Hold an app: its note. ---------- */
  var apps = [], balls = [], rotX = -0.3, rotY = 0.5, vx = 0, vy = 0.004, drag = null, raf = 0, S = $('sphere')
  var globe = $('globe'), gg = globe.getContext('2d'), GP = [], gdpr = Math.min(2, window.devicePixelRatio || 1)
  ;(function () { var n = 170; for (var i = 0; i < n; i++) { var y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), th = i * Math.PI * (3 - Math.sqrt(5)); GP.push([Math.cos(th) * r, y, Math.sin(th) * r]) } })()
  var PLACES = 42, shownName = null
  function sphereR() { return Math.min(watch.clientWidth, watch.clientHeight) * 0.39 }
  function globeSize() { globe.width = Math.round(watch.clientWidth * gdpr); globe.height = Math.round(watch.clientHeight * gdpr) }
/* The app ball (ball.js): sixty places on a sphere. In the watch app the app draws it (NAT); elsewhere a canvas does. */
  var ballApi = null, wantPlace = -1
  var NAT = window.WatchKitApp && window.WatchKitApp.ballOpen ? { open: function (j) { window.WatchKitApp.ballOpen(j) }, update: function (j) { window.WatchKitApp.ballUpdate(j) }, cover: function (on) { window.WatchKitApp.ballCover(!!on) } } : null
  function ballList() {
    var l = apps.filter(function (a) { return !a.hidden && (a.built || a.name || a.note || (a.voice && a.voice.length)) }).map(function (a) { return { id: a.id, label: a.name || 'New app', mine: true } })
    return l.concat([{ id: 'settings', label: 'Settings', mine: true }, { id: 'update', label: 'Update', mine: true }, { id: '+new', label: 'Add an app' }])
  }
  var ballPlaces = {
    get: function () {                                                   // the kept places, with any app not yet on the ball given the first free one
      var m = store.get('ballPlaces', null) || {}, gone = store.get('ballGone', []), list = ballList(), ok = {}, used = {}, k
      list.forEach(function (a) { ok[a.id] = a })
      for (k in m) { if (!ok[m[k].id] || m[k].id === '+new' || used[m[k].id]) delete m[k]; else used[m[k].id] = true }
      list.forEach(function (a) {
        if (!a.mine || used[a.id] || gone.indexOf(a.id) >= 0) return
        var i = wantPlace >= 0 && !m[wantPlace] ? wantPlace : 0; while (m[i]) i++
        if (i < 60) { m[i] = { id: a.id, label: a.label, mine: true }; used[a.id] = true; if (i === wantPlace) wantPlace = -1 }
      })
      store.set('ballPlaces', m); return m
    },
    set: function (m) {
      var was = store.get('ballPlaces', null) || {}, gone = store.get('ballGone', []), now = {}, k, fresh = -1
      for (k in m) { if (m[k].id === '+new') { fresh = +k; delete m[k] } else now[m[k].id] = true }
      for (k in was) if (!now[was[k].id] && gone.indexOf(was[k].id) < 0) gone.push(was[k].id)          // taken off: it stays off until put back
      gone = gone.filter(function (id) { return !now[id] })
      store.set('ballPlaces', m); store.set('ballGone', gone)
      if (fresh >= 0) { wantPlace = fresh; setTimeout(newApp, 50) }                                   // "New blank app": make one, and name it
    }
  }
  function iconPic(inner) { return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 36 36" fill="none" stroke="#111" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + inner + '</svg>') }
  var BANG = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path d="M24 9v20" stroke="#111" stroke-width="6" stroke-linecap="round"/><circle cx="24" cy="39" r="3.6" fill="#111"/></svg>')   // asked for, not built yet
  function ballIcons() {
    var m = { settings: iconPic(I.gear), update: iconPic(I.down) }
    apps.forEach(function (a) {
      if (a.icon) m[a.id] = 'apps/' + a.id + '/icon.svg'
      else if (!a.built) m[a.id] = BANG
      else if (a.name) m[a.id] = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><text x="24" y="33" text-anchor="middle" font-family="sans-serif" font-size="26" font-weight="600" fill="#111">' + esc(a.name.slice(0, 1).toUpperCase()) + '</text></svg>')
    })
    return m
  }
  function ballOpen(b) { if (b.id === 'settings') return renderSettings(); if (b.id === 'update') return openUpdate(); if (b.id === '+new') return newApp(); launch(byId(b.id)) }
  function mountBall() {
    ballApi = window.WatchBall.mount(S, ballList(), ballOpen, 'sphere', ballPlaces, NAT)
    ballApi.setIcons(ballIcons())
  }
  window.osBallTap = function (i) { if (ballApi && ballApi.tap) ballApi.tap(i) }
  window.osBallHold = function (i) { if (ballApi && ballApi.hold) ballApi.hold(i) }
  /* keeps the ball in step with what is showing: the app's own drawing is only up on the apps page, and covered by a sheet or an open app */
  function ballShow() {
    if (!window.WatchBall) return
    if (!NAT) { if (!ballApi) mountBall(); return }
    if (page === 1 && !ballApi) mountBall()
    if (page !== 1 && ballApi) { ballApi.destroy(); ballApi = null; window.WatchKitApp.ballClose() }
    if (ballApi) NAT.cover(!!cur.kind || $('appview').classList.contains('on'))
  }
  function build() {
    balls = []
    if (ballApi) { ballApi.destroy(); ballApi = null; if (NAT) window.WatchKitApp.ballClose() }
    ballShow()
  }
  function draw() {
    var W = watch.clientWidth, H = watch.clientHeight, R = sphereR(), cx = W / 2, cy = H * 0.46, u = Math.min(1, W / 480)
    var cX = Math.cos(rotX), sX = Math.sin(rotX), cY = Math.cos(rotY), sY = Math.sin(rotY), i, x, y, z, z0, f
    S.style.setProperty('--ball', Math.round(Math.min(W * 0.18, 0.64 * Math.sqrt(4 * Math.PI / Math.max(1, balls.length)) * R / u)) + 'px')
    var front = null, fz = 0.55
    for (i = 0; i < balls.length; i++) {
      var b = balls[i]; x = b.x * cY + b.z * sY; z0 = -b.x * sY + b.z * cY; y = b.y * cX - z0 * sX; z = b.y * sX + z0 * cX; f = (z + 1) / 2
      var k = 0.84 + 0.16 * f                                             // a little perspective: far balls sit nearer the middle
      b.el.style.transform = 'translate(' + (cx + x * R * k).toFixed(1) + 'px,' + (cy + y * R * k).toFixed(1) + 'px) scale(' + ((0.42 + 0.58 * f) * u).toFixed(3) + ')'
      if (z > fz && b.app.name && !b.el.classList.contains('blank')) { fz = z; front = b.app }
      var sh = Math.round((1 - f * f) * 5); if (sh !== b.sh) { b.sh = sh; b.el.setAttribute('data-s', sh) } b.el.style.zIndex = String(Math.round(f * 100)); b.el.style.pointerEvents = f < 0.45 ? 'none' : ''
    }
    var nm = front ? front.name : ''; if (nm !== shownName) { shownName = nm; $('sphereName').textContent = nm; $('sphereName').classList.toggle('on', !!nm) }   // the name of the app facing you
  }
  function tickSphere() {
    raf = 0
    if (!drag) { rotY += vy; rotX += vx; vy *= 0.985; vx *= 0.94; if (Math.abs(vy) < 0.0016) vy = vy < 0 ? -0.0016 : 0.0016 }
    rotX = Math.max(-1.1, Math.min(1.1, rotX)); draw()
    if (page === 1 && !cur.kind && !document.hidden && (drag || Date.now() < awake || Math.abs(vy) > 0.0017 || Math.abs(vx) > 0.0005)) kick()   // it rests a few seconds after the last touch
  }
  var awake = 0
  function kick() { if (!raf) raf = requestAnimationFrame(tickSphere) }
  function wake() { awake = Date.now() + 6000; kick() }
  document.addEventListener('visibilitychange', kick)
  function ballAt(el) { for (var i = 0; i < balls.length; i++) if (balls[i].el === el || balls[i].el.contains(el)) return balls[i].app; return null }
  function launch(a) { if (!a) return; if (a.spare) return newApp(); if (a.sys) return a.id === 'update' ? openUpdate() : renderSettings(); if (a.built && !a.hidden) openApp(a.id); else openNote(a) }
  S.addEventListener('pointerdown', function (e) {
    if (ballApi) return                                                   // the ball takes its own touches
    var r = watch.getBoundingClientRect(), x = (e.clientX - r.left) / r.width
    if (x < 0.13 || x > 0.87) return                                      // the edges turn the page
    try { S.setPointerCapture(e.pointerId) } catch (er) { }
    var d = drag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, el: e.target, held: false }
    d.hold = setTimeout(function () { if (drag === d && !d.moved) { var a = ballAt(d.el); if (a) { d.held = true; openNote(a) } } }, 520)
  })
  S.addEventListener('pointermove', function (e) {
    if (!drag) return
    var dx = e.clientX - drag.lx, dy = e.clientY - drag.ly; drag.lx = e.clientX; drag.ly = e.clientY
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) { drag.moved = true; clearTimeout(drag.hold) }
    if (drag.moved) { var R = sphereR(); rotY += dx / R; rotX -= dy / R; vy = dx / R; vx = -dy / R; draw(); stateSoon(true) }
  })
  S.addEventListener('pointerup', function () {
    var d = drag; drag = null; if (!d) return; clearTimeout(d.hold)
    if (d.held) return
    if (d.moved) { $('sphereHint').style.opacity = 0; store.set('spun', true); log('apps', 'spun'); wake(); stateSoon(); return }
    var a = ballAt(d.el); if (a) launch(a); else wake()
  })
  S.addEventListener('pointercancel', function () { if (drag) clearTimeout(drag.hold); drag = null; wake() })
  if (store.get('spun', false)) $('sphereHint').style.opacity = 0

  /* ---------- the clock: a plain white analogue face (numerals 1–12 facing outward, pointed hands, a white dot).
     Tap the face and twelve orbs open round the edge, one per hour: an empty one takes an app, a full one opens
     it (hold it to change or remove). Tap the middle to close them. ---------- */
  var face = $('face'), fg = face.getContext('2d'), orbsOn = false, home = { slots: [] }, faceT = 0
  var BLADE = [[0, 0.15], [0.055, 0.15], [0.165, 0.75], [0.22, 1], [0.75, 1], [0.81, 0.82], [0.94, 0.27], [1, 0.12]], NEEDLE = [[0, 0.35], [0.03, 1], [0.96, 1], [1, 0.12]]
  function drawFace() {
    var W = watch.clientWidth, H = watch.clientHeight, Sz = Math.min(W, H), dpr = Math.min(2, window.devicePixelRatio || 1)
    if (face.width !== Math.round(W * dpr) || face.height !== Math.round(H * dpr)) { face.width = Math.round(W * dpr); face.height = Math.round(H * dpr) }
    fg.setTransform(dpr, 0, 0, dpr, 0, 0); fg.clearRect(0, 0, W, H); fg.fillStyle = '#fff'
    var d = new Date(), sec = d.getSeconds() + d.getMilliseconds() / 1000, min = d.getMinutes() + sec / 60, hr = d.getHours() % 12 + min / 60
    if (!orbsOn) {
      fg.save(); fg.translate(W / 2, H / 2); fg.font = Math.round(Sz * 0.072) + 'px "Times New Roman", Times, "Noto Serif", serif'; fg.textAlign = 'center'; fg.textBaseline = 'middle'
      for (var n = 1; n <= 12; n++) { fg.save(); fg.rotate(n * Math.PI / 6); fg.fillText(String(n), 0, -Sz * 0.437); fg.restore() }
      fg.restore()
    }
    function hand(a, r0, r1, w, shape) {
      fg.save(); fg.translate(W / 2, H / 2); fg.rotate(a); fg.beginPath(); var i
      for (i = 0; i < shape.length; i++) fg.lineTo(shape[i][1] * w / 2, -(r0 + shape[i][0] * (r1 - r0)) * Sz)
      for (i = shape.length - 1; i >= 0; i--) fg.lineTo(-shape[i][1] * w / 2, -(r0 + shape[i][0] * (r1 - r0)) * Sz)
      fg.closePath(); fg.fill(); fg.restore()
    }
    var k = orbsOn ? 0.78 : 1                                            // the hands draw in a little while the orbs are out
    hand(hr / 12 * 6.2832, 0.031, 0.24 * k, Sz * 0.023, BLADE); hand(min / 60 * 6.2832, 0.027, 0.40 * k, Sz * 0.023, BLADE)
    hand(sec / 60 * 6.2832, 0.028, 0.405 * k, Math.max(1.6, Sz * 0.0073), NEEDLE)
    fg.beginPath(); fg.arc(W / 2, H / 2, Sz * 0.02, 0, 6.2832); fg.fill()
  }
  setInterval(function () { if (page === 0 && !cur.kind && !document.hidden && !$('appview').classList.contains('on')) drawFace() }, 200)
  function orbsBuild() {
    var box = $('orbs'), html = ''
    for (var h = 1; h <= 12; h++) {
      var a = byId(home.slots[h - 1]), ang = h * Math.PI / 6, x = 50 + Math.sin(ang) * 39.5, y = 50 - Math.cos(ang) * 39.5
      html += '<button class="orb' + (a ? ' full' : '') + '" data-h="' + h + '" data-wf="orb:' + h + (a ? ' ' + (a.name || a.id) : ' empty') + '" style="left:' + x.toFixed(2) + '%;top:' + y.toFixed(2) + '%;transition-delay:' + (h * 18) + 'ms">' +
        (a ? (a.icon ? '<img alt="" draggable="false" src="apps/' + a.id + '/icon.svg">' : esc((a.name || a.id).slice(0, 9))) : svg('plus')) + '</button>'
    }
    box.innerHTML = html
  }
  function orbsShow(on) {
    if (on === orbsOn) return; orbsOn = on; if (on) orbsBuild()
    requestAnimationFrame(function () { $('orbs').classList.toggle('on', on) }); drawFace()
    if (!applying) log('clock', on ? 'orbs open' : 'orbs closed'); stateSoon(); setTimeout(layoutSoon, 500)
  }
  var fDown = null
  face.addEventListener('pointerdown', function (e) { fDown = { x: e.clientX, y: e.clientY } })
  face.addEventListener('pointerup', function (e) { var d = fDown; fDown = null; if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10) orbsShow(!orbsOn) })
  var orbHold = null
  $('orbs').addEventListener('pointerdown', function (e) {
    var b = e.target.closest('.orb'); if (!b) return; var h = +b.getAttribute('data-h')
    orbHold = { h: h, held: false, t: setTimeout(function () { if (orbHold && orbHold.h === h) { orbHold.held = true; pick(h) } }, 520) }
  })
  $('orbs').addEventListener('click', function (e) {
    var b = e.target.closest('.orb'); if (!b) return; var h = +b.getAttribute('data-h'), o = orbHold; orbHold = null
    if (o) { clearTimeout(o.t); if (o.held) return }
    var a = byId(home.slots[h - 1]); if (a) launch(a); else pick(h)
  })
  function pick(h) {
    var has = byId(home.slots[h - 1]), list = apps.filter(function (a) { return a.built || a.name })
    openSheet('pick', h, '<div class="title">' + (has ? 'Change ' + h + ' o\u2019clock' : 'Add an app') + '</div><div class="sub">at ' + h + ' o\u2019clock on the clock</div>' +
      list.map(function (a) { return '<button class="row" data-app="' + a.id + '" data-wf="choice:' + a.id + '"><span class="ic">' + (a.icon ? '<img alt="" src="apps/' + a.id + '/icon.svg" style="width:20px;height:20px;filter:invert(1)">' : svg('plus')) + '</span><span class="tx"><b>' + esc(a.name || a.id) + '</b><small>' + (a.built ? 'Opens the app' : 'Opens its note') + '</small></span></button>' }).join('') +
      (has ? '<button class="row" data-app="" data-wf="choice:remove"><span class="ic">' + svg('trash') + '</span><span class="tx"><b>Remove</b><small>Leave this place empty</small></span></button>' : '') +
      (list.length ? '' : '<div class="empty">No apps yet</div>'))
    log('clock', 'choosing', { hour: h })
    ;[].forEach.call($('sheetScroll').querySelectorAll('[data-app]'), function (b) { b.onclick = function () {
      home.slots[h - 1] = b.getAttribute('data-app') || null
      api('PUT', 'api/home', { slots: home.slots }).catch(function () { }); log('clock', home.slots[h - 1] ? 'app added' : 'app removed', { hour: h, app: home.slots[h - 1] })
      closeSheet(); orbsOn = false; orbsShow(true)
    } })
  }
  function loadHome() { return api('GET', 'api/home').then(function (j) { if (j && Array.isArray(j.slots)) { home = j; if (orbsOn) orbsBuild() } }).catch(function () { }) }

  function loadApps() { return api('GET', 'api/apps').then(function (a) { if (Array.isArray(a)) { var same = JSON.stringify(a) === JSON.stringify(apps); apps = a; if (!same) { build(); if (window.WKTools) window.WKTools.changed() } } layoutSoon() }).catch(function () { }) }
  function newApp() { api('POST', 'api/apps').then(function (a) { return loadApps().then(function () { openAsk(byId(a.id)) }) }) }

  /* ADD AN APP: say what it should be. It starts listening at once; the words become the app's note, which is what an
     agent on the computer reads and builds from (AGENTS.md). Until it is built the app shows "!" on the ball. */
  var ask = null
  function askName(t) { var w = t.replace(/[^\w\s'-]/g, ' ').trim().split(/\s+/).slice(0, 3).join(' '); return w ? (w.charAt(0).toUpperCase() + w.slice(1)).slice(0, 24) : '' }
  function openAsk(a) {
    if (!a) return
    var ear = window.WatchKitApp && WatchKitApp.listenOn ? 'watch' : (window.SpeechRecognition || window.webkitSpeechRecognition) ? 'browser' : ''
    openSheet('ask', a.id,
      '<div class="ask-bang" data-wf="icon:new app">!</div>' +
      '<div class="say" id="askSay">' + (ear ? 'Listening… say what this app should do' : 'Type what this app should do') + '</div>' +
      '<textarea class="note-text ask-text" id="askText" placeholder="What should this app do?" data-wf="field:what it should do"></textarea>',
      { text: 'Done', icon: 'check', go: function () { askDone(true) } })
    ask = { app: a, said: '', ear: ear, rec: null, hear: null }
    var box = $('askText'), show = function (now) { box.value = ask.said + (now ? (ask.said ? ' ' : '') + now : ''); box.scrollTop = box.scrollHeight }
    var add = function (t) { if (t) ask.said += (ask.said ? ' ' : '') + t; show('') }
    box.addEventListener('input', function () { ask.said = box.value })                       // typing works too, and fixes a misheard word
    if (ear === 'watch') {
      ask.hear = function (e) { var d = e.detail || {}; if (!ask) return
        if (d.kind === 'partial') show(d.text); else if (d.kind === 'phrase') add(d.text)
        else if (d.kind === 'error') { $('askSay') && ($('askSay').textContent = d.text || 'Could not listen. Type it instead') } }
      window.addEventListener('watchspeech', ask.hear); try { WatchKitApp.listenOn() } catch (e) { }
    } else if (ear === 'browser') {
      try {
        var SR = window.SpeechRecognition || window.webkitSpeechRecognition, r = ask.rec = new SR(); r.continuous = true; r.interimResults = true
        r.onresult = function (e) { var live = ''; for (var i = e.resultIndex; i < e.results.length; i++) { if (e.results[i].isFinal) add(e.results[i][0].transcript.trim()); else live += e.results[i][0].transcript } if (live) show(live) }
        r.onerror = function () { $('askSay') && ($('askSay').textContent = 'Could not listen. Type it instead') }
        r.onend = function () { if (ask && ask.rec === r) try { r.start() } catch (e) { } }
        r.start()
      } catch (e) { }
    }
    log('app', 'asking', { app: a.id, ear: ear || 'typed' })
  }
  function askStop() {
    if (!ask) return
    if (ask.hear) { window.removeEventListener('watchspeech', ask.hear); try { WatchKitApp.stopListening() } catch (e) { } }
    if (ask.rec) { var r = ask.rec; ask.rec = null; try { r.stop() } catch (e) { } }
  }
  function askDone(close) {
    if (!ask) return
    var a = ask.app, text = ($('askText') ? $('askText').value : ask.said).trim(); askStop(); ask = null
    if (close) closeSheet()
    if (!text) return                                                                         // nothing said: the sphere stays empty
    var name = askName(text); a.name = name; a.note = text
    api('PUT', 'api/apps/' + a.id, { name: name, note: text }).then(function () {
      log('app', 'asked', { app: a.id, name: name, text: text })                              // the agent's cue: an app to build
      if (INSIDE && APP && APP.wish) try { APP.wish(JSON.stringify({ name: name, text: text, at: Date.now() })) } catch (e) { }   // not connected: kept on the watch until it is
      toast(INSIDE ? 'Saved. It is sent when you connect' : LIVE ? 'Saved' : 'Sent to your computer'); loadApps()
    })
  }
  /* asked for while away from the computer: handed over the moment the watch connects to it */
  function wishesIn() {
    if (INSIDE || !APP || !APP.wishes) return
    var l = []; try { l = JSON.parse(APP.wishes() || '[]') } catch (e) { }
    if (!l.length) return
    var one = function (i) {
      if (i >= l.length) { try { APP.clearWishes() } catch (e) { } loadApps(); return toast(l.length + (l.length === 1 ? ' app' : ' apps') + ' sent to your computer') }
      api('POST', 'api/apps').then(function (a) { return api('PUT', 'api/apps/' + a.id, { name: l[i].name || '', note: l[i].text || '' }).then(function () { log('app', 'asked', { app: a.id, name: l[i].name, text: l[i].text, saidAt: l[i].at }) }) }).then(function () { one(i + 1) }, function () { })
    }
    one(0)
  }
  function byId(id) { for (var i = 0; i < apps.length; i++) if (apps[i].id === id) return apps[i] }
  $('newApp').addEventListener('click', newApp); $('bAdd').addEventListener('click', newApp)

  /* ---------- sheets: an app's note, or a settings page, sliding up over the pages ---------- */
  var cur = { kind: null }
  function openSheet(kind, name, html, edge) {
    cur = { kind: kind, name: name }
    $('sheetScroll').innerHTML = html; $('sheetScroll').scrollTop = 0
    var eb = $('sheetEdge'); if (edge) { eb.style.display = ''; eb.className = 'edge' + (edge.ghost ? ' ghost' : ''); eb.innerHTML = (edge.icon ? svg(edge.icon) : '') + esc(edge.text); eb.setAttribute('data-wf', 'button:' + edge.text.toLowerCase()); eb.onclick = edge.go } else { eb.style.display = 'none'; eb.onclick = null }
    $('sheet').classList.add('on'); $('clock').classList.remove('dim'); orbsShow(false)
    setTimeout(function () { edgeScale($('sheetScroll')); layoutSoon(); stateSoon() }, 60)
    setTimeout(function () { layoutSoon() }, 450)
  }
  function closeSheet() {
    if (ask) askDone(false)
    if (!cur.kind) return
    if (cur.kind === 'note') saveNote(true)
    stopRec(true); stopMicTest(); if (playing) { playing.pause(); playing = null }
    $('sheet').classList.remove('on'); $('clock').classList.toggle('dim', page === 0); log(cur.kind, 'close', cur.kind === 'note' ? { app: cur.name } : cur.kind === 'pick' ? { hour: cur.name } : { setting: cur.name })
    var was = cur.kind; cur = { kind: null }; wake(); stateSoon(); layoutSoon()
    if (was === 'setting') renderSettings()                                // back from one setting: the list again
  }
  function back() { if ($('appview').classList.contains('on')) return closeApp(); if (cur.kind) return closeSheet(); if (page > 0) go(page - 1) }
  $('sheetBack').addEventListener('click', back)

  /* the note: what should this app be? typed, or spoken (kept as a recording for the agent) */
  var noteApp = null, playing = null
  function openNote(a) {
    if (!a || a.sys || a.spare) return; noteApp = a
    var v = (a.voice || []).slice().reverse()
    openSheet('note', a.id,
      '<div class="sub">' + esc(a.id) + (a.built ? ' · <span class="chip good">built</span>' : a.note ? ' · <span class="chip">asked</span>' : '') + '</div>' +
      '<input class="note-name" id="nName" placeholder="Name this app" maxlength="60" data-wf="field:name" value="' + esc(a.name) + '">' +
      '<textarea class="note-text" id="nText" placeholder="What should this app be?" data-wf="field:what it should be">' + esc(a.note) + '</textarea>' +
      '<div class="mic"><span class="mictime" id="recTime"></span><button class="micbtn" id="recBtn" data-wf="button:record">' + svg('mic') + '</button><span class="mictime"></span></div>' +
      '<div class="say" id="nSay">' + (window.MediaRecorder ? 'Tap the mic to say it' : 'No recorder in this browser') + '</div>' +
      v.map(function (x, i) {
        var d = new Date(x.at)
        return '<div class="row static" data-wf="voice note"><button class="playbtn" data-file="' + esc(x.file) + '">' + svg('play') + '</button><div class="tx"><b>Voice note ' + (v.length - i) + '</b><small>' +
          kb(x.bytes) + ' · ' + d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + (x.transcript ? ' · ' + esc(x.transcript) : '') + '</small></div></div>'
      }).join('') +
      (a.built && !a.hidden ? '<button class="row" id="nOpen" data-wf="button:open app"><span class="ic">' + svg('open') + '</span><span class="tx"><b>Open the app</b><small>apps/' + esc(a.id) + '/index.html</small></span></button>' : '') +
      (a.hidden ? '<button class="row" id="nBack" data-wf="button:put back"><span class="ic">' + svg('plus') + '</span><span class="tx"><b>Put it back</b><small>Show this app on the sphere again</small></span></button>'
        : a.built || a.name || a.note ? '<button class="row" id="nGone" data-wf="button:remove"><span class="ic">' + svg('trash') + '</span><span class="tx"><b>Remove</b><small>' + (a.built ? 'Take it off the sphere. Its files stay' : 'Empty this sphere again') + '</small></span></button>' : ''),
      { text: 'Save', icon: 'check', go: function () { saveNote(false) } })
    log('note', 'open', { app: a.id })
    $('recBtn').onclick = toggleRec
    if ($('nOpen')) $('nOpen').onclick = function () { openApp(a.id) }
    if ($('nBack')) $('nBack').onclick = function () { noteApp = null; api('PUT', 'api/apps/' + a.id, { hidden: false }).then(function () { log('app', 'put back', { app: a.id }); toast('Back on the sphere'); closeSheet(); loadApps() }) }
    if ($('nGone')) $('nGone').onclick = function () {
      noteApp = null
      api('PUT', 'api/apps/' + a.id, a.built ? { hidden: true } : { name: '', note: '' }).then(function () { log('app', 'removed', { app: a.id }); toast('Removed'); closeSheet(); loadApps() })
    }
    ;[].forEach.call($('sheetScroll').querySelectorAll('.playbtn'), function (b) {
      b.onclick = function () {
        if (playing) { playing.pause(); var was = playing._btn; playing = null; was.innerHTML = svg('play'); if (was === b) return }
        var au = new Audio(/^(blob|data):/.test(b.getAttribute('data-file')) ? b.getAttribute('data-file') : b.getAttribute('data-file')); playing = au; au._btn = b; b.innerHTML = svg('stop')
        au.onended = function () { b.innerHTML = svg('play'); playing = null }; au.play().catch(function () { b.innerHTML = svg('play') })
      }
    })
  }
  function saveNote(quiet) {
    if (!noteApp || !$('nName')) return
    var name = $('nName').value.trim(), note = $('nText').value
    if (name === (noteApp.name || '') && note === (noteApp.note || '')) { if (!quiet) toast('Saved'); return }
    var a = noteApp; a.name = name; a.note = note
    api('PUT', 'api/apps/' + a.id, { name: name, note: note }).then(function () { if (!quiet) toast('Saved'); loadApps() })
  }

  var rec = null
  function stopRec(discard) { if (!rec) return; rec.discard = !!discard; try { rec.r.stop() } catch (e) { } }
  function toggleRec() {
    if (rec) return stopRec(false)
    var say = $('nSay')
    if (!navigator.mediaDevices || !window.MediaRecorder) { say.textContent = 'The microphone needs https or localhost'; return }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].filter(function (t) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t) })[0] || ''
      var r = new MediaRecorder(stream, type ? { mimeType: type } : undefined), parts = [], app = noteApp, t0 = Date.now()
      rec = { r: r, discard: false, timer: setInterval(function () { var s = Math.floor((Date.now() - t0) / 1000); if ($('recTime')) $('recTime').textContent = Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2) }, 250) }
      r.ondataavailable = function (e) { if (e.data && e.data.size) parts.push(e.data) }
      r.onstop = function () {
        stream.getTracks().forEach(function (t) { t.stop() }); clearInterval(rec.timer)
        var discard = rec.discard; rec = null
        if ($('recBtn')) { $('recBtn').classList.remove('rec'); $('recTime').textContent = '' }
        if (discard || !parts.length || !app) return
        var blob = new Blob(parts, { type: r.mimeType || 'audio/webm' })
        if ($('nSay')) $('nSay').textContent = 'Keeping it…'
        api('POST', 'api/apps/' + app.id + '/voice', blob, blob.type, 'voice').then(function (a) {
          toast('Voice note kept'); return loadApps().then(function () { if (cur.kind === 'note' && cur.name === a.id) openNote(byId(a.id)) })
        })
      }
      r.start(); $('recBtn').classList.add('rec'); say.textContent = 'Listening… tap again to stop'; log('voice', 'recording', { app: app.id })
    }).catch(function () { say.textContent = 'The microphone was not allowed' })
  }

  /* a built app, full screen */
  function openApp(id) { $('appFrame').src = 'apps/' + id + '/index.html?t=' + Date.now(); $('appview').classList.add('on'); $('appview').setAttribute('data-app', id); $('clock').classList.add('dim'); log('app', 'open', { app: id }); stateSoon(); layoutSoon() }
  function closeApp() { $('appview').classList.remove('on'); $('appFrame').src = 'about:blank'; $('appview').removeAttribute('data-app'); $('clock').classList.toggle('dim', page === 0 && !cur.kind); log('app', 'close'); stateSoon(); layoutSoon() }
  $('appBack').addEventListener('click', function () { closeApp() })

  /* ---------- 2. the log ---------- */
  var events = []
  function logLine(e) {
    var d = new Date(e.t), rest = []
    for (var k in e) if (['t', 'kind', 'what', 'from', 'cmd'].indexOf(k) < 0) rest.push(typeof e[k] === 'object' ? JSON.stringify(e[k]) : e[k])
    return { tm: ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ':' + ('0' + d.getSeconds()).slice(-2), kind: e.kind || '', what: (e.what || '') + (rest.length ? ' · ' + rest.join(' · ') : '') }
  }
  function renderLog() {
    var list = events.slice(-80).reverse()
    $('logList').innerHTML = list.length ? list.map(function (e) { var l = logLine(e); return '<div class="logrow"><span class="tm">' + l.tm + '</span><span class="chip">' + esc(l.kind) + '</span><span class="what">' + esc(l.what) + '</span></div>' }).join('') : '<div class="empty">Nothing yet</div>'
    if (!ON_WATCH) $('sideLog').innerHTML = events.slice(-200).reverse().map(function (e) {
      var l = logLine(e); return '<div class="ev"><span class="tm">' + l.tm + '</span> <span class="k">' + esc(l.kind) + '</span> ' + esc(l.what) + (e.from ? ' <span class="tm">· ' + esc(e.from) + '</span>' : '') + '</div>'
    }).join('')
  }
  var logT = 0
  function logSoon() { clearTimeout(logT); logT = setTimeout(renderLog, 120) }

  /* ---------- 3. settings: the base every program on this watch needs ---------- */
  var SET = [
    ['link', 'Connect to a computer', 'cast'], ['internet', 'Internet', 'wifi'],
    ['mic', 'Microphone', 'mic'], ['display', 'Display & touch', 'touch'], ['device', 'Device', 'chip'], ['data', 'Data use', 'data'],
    ['storage', 'Storage', 'box'], ['play', 'Google Play', 'store'], ['dev', 'For developers', 'code'], ['about', 'About', 'info']
  ]
  /* mirror and drive live inside Connect to a computer; each also has a page of its own, for the drive command "setting" */
  var MORE = [['mirror', 'Mirror to your Mac', 'cast'], ['drive', 'Let your Mac drive', 'hand']]
  function setNamed(name) { return SET.concat(MORE).filter(function (x) { return x[0] === name })[0] }
  /* Inside the REMO3000 Watch app (android/), the page can ask the watch to scan the code the kit shows on a computer */
  var APP = window.WatchKitApp || null, INSIDE = location.hostname === 'watchkit.invalid'
  setTimeout(wishesIn, 1500)
  /* Is this screen linked to a computer? On remo3000.com once its code was scanned; from a kit on a computer, always. */
  var LIVE = window.WK_WEB && window.WKLive || null
  function linked() { return !INSIDE && (LIVE ? !!(LIVE.me.name || LIVE.me.paired) : !window.WK_WEB) }
  function conn() { var c = navigator.connection || {}; return c.type && c.type !== 'unknown' ? (c.type === 'wifi' ? 'Wi-Fi' : c.type === 'cellular' ? 'Cellular' : c.type[0].toUpperCase() + c.type.slice(1)) : (c.effectiveType ? c.effectiveType.toUpperCase() : 'Unknown') }
  function uaInfo() {
    var ua = navigator.userAgent, ch = ua.match(/Chrome\/(\d+)/), an = ua.match(/Android ([\d.]+)/)
    return { browser: ch ? 'Chrome ' + ch[1] : /Safari/.test(ua) ? 'Safari' : /Firefox/.test(ua) ? 'Firefox' : 'Browser', system: an ? 'Android ' + an[1] : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : (navigator.platform || '—') }
  }
  function totalUsed() { var n = 0; for (var k in used) n += used[k]; return n }
  function sub(k) {
    if (k === 'link') return !linked() ? 'Scan the code on remo3000.com' : LIVE && LIVE.me.name ? 'Connected as ' + LIVE.me.name : 'Connected'
    if (k === 'internet') return (navigator.onLine ? 'Online' : 'Offline') + ' · ' + conn()
    if (k === 'mirror') return !store.get('mirror', false) ? 'Off' : mirrorPaused() ? 'Paused on cellular' : 'On'
    if (k === 'drive') return store.get('drive', false) ? 'On · ' + driveCount + ' done' : 'Off'
    if (k === 'mic') return window.MediaRecorder ? (window.isSecureContext ? 'Ready · test it' : 'Needs https') : 'Not available'
    if (k === 'display') return Math.round(watch.clientWidth * devicePixelRatio) + ' × ' + Math.round(watch.clientHeight * devicePixelRatio) + ' px'
    if (k === 'device') { var u = uaInfo(); return u.browser + ' · ' + u.system }
    if (k === 'data') return kb(totalUsed()) + ' this session'
    if (k === 'storage') return apps.length + ' apps · ' + apps.reduce(function (n, a) { return n + (a.voice || []).length }, 0) + ' voice notes'
    if (k === 'play') return /Android/.test(navigator.userAgent) ? 'Add apps from the Play Store' : 'Opens on the watch'
    if (k === 'dev') return 'Wireframe, the API'
    if (k === 'about') return 'Watch Kit ' + VERSION
  }
  function row(icon, title, small, attrs, right) {
    return '<button class="row" ' + (attrs || '') + '><span class="ic">' + svg(icon) + '</span><span class="tx"><b>' + esc(title) + '</b>' + (small != null ? '<small>' + esc(small) + '</small>' : '') + '</span>' + (right || '') + '</button>'
  }
  function info(title, val, wf) { return '<div class="row static plain"' + (wf ? ' data-wf="' + esc(wf) + '"' : '') + '><span class="tx"><b style="font-weight:500;color:var(--ink2)">' + esc(title) + '</b></span><span class="val">' + esc(val) + '</span></div>' }
  function swRow(id, title, small, on) { return '<button class="row" id="' + id + '" data-wf="switch:' + esc(title.toLowerCase()) + '"><span class="tx"><b>' + esc(title) + '</b>' + (small ? '<small>' + esc(small) + '</small>' : '') + '</span><span class="sw' + (on ? ' on' : '') + '"></span></button>' }
  function para(t) { return '<p style="color:var(--muted);font-size:12.5px;text-align:center;margin:10px 6px 6px;line-height:1.45">' + t + '</p>' }

  function renderSettings() {
    if (page !== 1) go(1)
    openSheet('settings', 'list', '<div class="title">Settings</div><div id="setList"></div>'); log('app', 'open', { app: 'settings' })
    $('setList').innerHTML = SET.map(function (s) { return row(s[2], s[1], sub(s[0]), 'data-set="' + s[0] + '" data-wf="setting:' + s[0] + '"') }).join('')
    ;[].forEach.call($('setList').querySelectorAll('[data-set]'), function (b) { b.onclick = function () { openSetting(b.getAttribute('data-set')) } })
  }
  /* Update: one banner. In the watch app a tap fetches the newest build and hands it to the watch to install. */
  var upSay = ''
  function openUpdate() {
    var can = !!(APP && APP.update), now = can && APP.version ? ' · this is build ' + APP.version() : ''
    openSheet('update', 'app', '<button class="up-banner" id="upGo" data-wf="button:update remo"><img alt="" src="remo.png"><span><b>Update REMO</b><i id="upSay">' + esc(upSay || (can ? 'Tap to get the newest version' + now : 'Updates happen in the watch app')) + '</i></span></button>')
    $('upGo').onclick = function () { if (!can) return toast('Open this on the watch'); upTell('Checking…'); log('update', 'asked'); try { APP.update() } catch (e) { upTell('Could not start') } }
  }
  function upTell(t) { upSay = t; if ($('upSay')) $('upSay').textContent = t }
  addEventListener('watchupdate', function (e) {
    var d = e.detail || {}
    upTell(d.state === 'allow' ? 'Turn on \u201cAllow from this source\u201d, go back, and tap again' : d.state === 'current' ? 'You have the newest version' : d.state === 'loading' ? 'Downloading… ' + (d.pct || 0) + '%' : d.state === 'ready' ? 'Tap Install when the watch asks' : d.state === 'done' ? 'Updated' : 'Could not update: ' + (d.why || 'try again'))
    if (d.state !== 'loading') log('update', d.state, d.why ? { why: d.why } : null)
  })
  function openSetting(name) { var s = setNamed(name); if (!s) return; log('setting', 'open', { setting: name }); renderSetting(name, true) }
  function refreshSheet() { if (cur.kind === 'setting') renderSetting(cur.name, false) }
  var net = { rtt: null, mbps: null, busy: false, confirm: false }, clearArm = false
  function renderSetting(name, fresh) {
    var keep = fresh ? 0 : $('sheetScroll').scrollTop, html = '', edge = null, s = setNamed(name)
    var head = '<div class="title">' + esc(s[1]) + '</div>'
    if (name === 'internet') {
      var on = navigator.onLine
      html = head + '<div class="big">' + (net.rtt != null ? net.rtt + '<small>ms</small>' : on ? '<span class="chip good">Online</span>' : '<span class="chip bad">Offline</span>') + '</div>' +
        info('Connection', conn(), 'value:connection') + info('Round trip', net.rtt != null ? net.rtt + ' ms' : '—', 'value:round trip') + info('Download', net.mbps != null ? net.mbps + ' Mbps' : '—', 'value:download') +
        info('Browser\u2019s guess', navigator.connection && navigator.connection.downlink ? navigator.connection.downlink + ' Mbps' : '—') + info('Kit server', location.host) +
        para(cellular() ? 'On cellular the download test uses 256 KB of data.' : 'The test pings the kit five times, then downloads 256 KB.')
      edge = { text: net.busy ? 'Testing…' : net.confirm ? 'Use 256 KB?' : 'Test', icon: 'gauge', go: testNet }
    } else if (name === 'mirror') {
      var m = store.get('mirror', false)
      html = head + swRow('swMirror', 'Mirror', 'Show this screen on your Mac', m) + swRow('swMirrorCell', 'Also on cellular', 'About 1 KB per change', store.get('mirrorCell', false)) +
        info('Status', !m ? 'Off' : mirrorPaused() ? 'Paused (cellular)' : live ? 'Sending' : 'Connecting…') + info('Sent this session', kb(used.mirror)) +
        para('Sends what the screen shows (the page, the open app, the sphere\u2019s turn) and never pictures. The computer draws it itself.')
    } else if (name === 'drive') {
      var dv = store.get('drive', false)
      html = head + swRow('swDrive2', 'Let your Mac drive', 'Taps, pages, typing', dv) + info('Status', !dv ? 'Off' : live ? 'Waiting for commands' : 'Connecting…') + info('Done this session', String(driveCount)) + info('Last', lastDrive || '—') +
        para('A computer that can reach the kit can tap, swipe, open apps and type here (POST /api/drive). Turn it on only on a network you trust.')
    } else if (name === 'mic') {
      html = head + '<div class="big" id="micLevel">' + (micTest ? 'Listening' : '—') + '</div><div class="meter"><i id="micBar"></i></div>' +
        info('Recorder', window.MediaRecorder ? 'Yes' : 'No') + info('Formats', window.MediaRecorder ? ['audio/webm', 'audio/mp4', 'audio/ogg'].filter(function (t) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t) }).map(function (t) { return t.split('/')[1] }).join(', ') || '—' : '—') +
        info('Secure page', window.isSecureContext ? 'Yes' : 'No (needs https)') + para('The test listens for 4 seconds, shows the level, then plays it back.')
      edge = { text: micTest ? 'Listening…' : 'Test', icon: 'mic', go: micTestStart }
    } else if (name === 'display') {
      var w = watch.clientWidth, h = watch.clientHeight
      html = head + info('Screen', w + ' × ' + h + ' CSS px') + info('Pixels', Math.round(w * devicePixelRatio) + ' × ' + Math.round(h * devicePixelRatio)) + info('Pixel ratio', String(+devicePixelRatio.toFixed(2))) +
        info('Corners', 'Rounded, about 43%') + info('Touch points', String(navigator.maxTouchPoints || 0)) +
        '<div class="touchpad" id="pad" data-wf="touch test"></div>' + para('Touch the pad: every finger shows as a dot.')
    } else if (name === 'device') {
      var u = uaInfo()
      html = head + info('Browser', u.browser) + info('System', u.system) + info('Cores', String(navigator.hardwareConcurrency || '—')) +
        info('Memory', navigator.deviceMemory ? navigator.deviceMemory + ' GB' : '—') + info('Battery', battery || '—') + info('Language', navigator.language) +
        info('Time zone', (Intl.DateTimeFormat().resolvedOptions().timeZone || '—').replace(/_/g, ' ')) + info('Role', ROLE === 'watch' ? 'Watch' : 'Simulator')
    } else if (name === 'data') {
      var mins = Math.max(1, Math.round((Date.now() - usedStart) / 60000))
      html = head + '<div class="big">' + kb(totalUsed()).replace(' ', '<small>') + '</small></div><div class="sub">in ' + mins + ' min · ' + conn() + '</div>' +
        info('Notes, apps, log', kb(used.api)) + info('Voice notes', kb(used.voice)) + info('Mirror', kb(used.mirror)) + info('Live link', kb(used.live)) + info('Tests', kb(used.tests)) +
        para('Pictures cost the most on cellular; voice and text barely register. WATCH.md › Data on cellular has the sizes.')
      edge = { text: 'Reset', ghost: true, go: function () { for (var k in used) used[k] = 0; usedStart = Date.now(); renderSetting('data') } }
    } else if (name === 'storage') {
      var built = apps.filter(function (a) { return a.built }).length, asked = apps.filter(function (a) { return a.note }).length
      html = head + info('Apps', String(apps.length)) + info('With a note', String(asked)) + info('Built', String(built)) + info('Voice notes', String(apps.reduce(function (n, a) { return n + (a.voice || []).length }, 0))) +
        info('Log lines shown', String(events.length)) + para('Notes and recordings live in the kit\u2019s data folder on the computer, not on the watch.')
      edge = { text: clearArm ? 'Tap again to clear' : 'Clear the log', icon: 'trash', ghost: !clearArm, go: function () {
        if (!clearArm) { clearArm = true; renderSetting('storage'); setTimeout(function () { clearArm = false; if (cur.name === 'storage') renderSetting('storage') }, 3000); return }
        clearArm = false; api('POST', 'api/log/clear').then(function () { toast('Log cleared') })
      } }
    } else if (name === 'play') {
      var droid = /Android/.test(navigator.userAgent)
      html = head + '<input class="note-name" id="playQ" placeholder="Search for an app" maxlength="60" data-wf="field:search play" style="font-size:17px;font-weight:500;margin-bottom:12px">' +
        row('store', 'Open Google Play', droid ? 'The Play Store on this watch' : 'play.google.com, in a new tab', 'id="playOpen" data-wf="button:open google play"') +
        row('box', 'My apps & updates', droid ? 'What is installed from Play' : 'On the watch only', 'id="playMine" data-wf="button:my play apps"') +
        para('The watch runs Android 8.1 with Google Play built in, but its home screen hides the Play Store icon. This opens it. Apps you install there live on the watch beside the kit; sign in with a Google account the first time.')
      edge = { text: 'Search Play', icon: 'store', go: function () { playGo($('playQ').value.trim()) } }
    } else if (name === 'dev') {
      html = head + swRow('swWire', 'Wireframe', 'Outline every labelled part', document.body.classList.contains('wf')) +
        info('Apps', 'GET /api/apps') + info('Log', 'GET /api/log') + info('Wireframe', 'GET /api/layout') + info('Screen state', 'GET /api/state') + info('Drive', 'POST /api/drive') + info('Live', 'GET /api/events') +
        para('Point your coding agent at this folder and say: Read AGENTS.md, then build the apps the notes ask for.')
    } else if (name === 'link') {
      /* Scan first, at the top; what a connection makes possible comes under it, and works once there is one */
      var on2 = linked(), who = LIVE && LIVE.me.name, off = on2 ? '' : ' off'
      html = head + '<button class="scan-go" id="linkScan" data-wf="button:scan">' + svg('scan') + (on2 ? 'Scan again' : 'Scan') + '</button>' +
        para(on2 ? (who ? '<b class="ok">Connected as ' + esc(who) + '</b>' : LIVE ? '<b class="ok">Connected</b><br>Now create your username and password on the computer. This watch is logged in with it too.' : '<b class="ok">Connected to ' + esc(location.host) + '</b>')
          : 'On your computer, go to <b>remo3000.com</b> and scan the QR code on the <b>REMO Watch</b> page.') +
        '<div class="needs' + off + '">' + swRow('swMirror', 'Mirror to your Mac', on2 ? (mirrorPaused() && store.get('mirror', false) ? 'Paused on cellular' : 'Shows this screen there') : 'After you scan', on2 && store.get('mirror', false)) +
        swRow('swDrive2', 'Let your Mac drive', on2 ? 'Taps, pages, typing' : 'After you scan', on2 && store.get('drive', false)) +
        (on2 && store.get('mirror', false) ? swRow('swMirrorCell', 'Mirror on cellular too', 'About 1 KB per change', store.get('mirrorCell', false)) : '') + '</div>' +
        (on2 && (APP || who) ? row('box', 'Disconnect', who ? 'Log this watch out' : 'Back to the kit inside the watch', 'id="linkOff" data-wf="button:disconnect"') : '') +
        (APP && APP.connect ? '<input class="note-name" id="linkAddr" placeholder="or type an address" inputmode="url" autocapitalize="none" autocorrect="off" spellcheck="false" data-wf="field:address" style="font-size:15px;font-weight:500;margin:14px 0 4px">' +
          row('open', 'Connect to that address', 'If the camera can\u2019t read the code', 'id="linkGo" data-wf="button:connect to address"') : '')
    } else if (name === 'about') {
      html = head + '<div class="big" style="font-size:30px;font-weight:600">Watch Kit</div><div class="sub">version ' + VERSION + '</div>' +
        para('A blank slate for the 4G watch: say what each app should be, and let your agent build it.') +
        info('Made for', '480 × 480 · Android 8.1') + info('Browser', 'Chrome 101') + info('Hardware notes', 'WATCH.md')
    }
    openSheet('setting', name, html, edge); $('sheetScroll').scrollTop = keep
    if ($('swMirror')) $('swMirror').onclick = function () { if (!linked()) return toast('Scan the code first'); setMirror(!store.get('mirror', false)) }
    if ($('swMirrorCell')) $('swMirrorCell').onclick = function () { store.set('mirrorCell', !store.get('mirrorCell', false)); refreshSheet(); stateSoon() }
    if ($('swDrive2')) $('swDrive2').onclick = function () { if (!linked()) return toast('Scan the code first'); setDrive(!store.get('drive', false)) }
    if ($('swWire')) $('swWire').onclick = function () { wire(); refreshSheet() }
    if ($('pad')) touchPad($('pad'))
    if ($('linkGo')) $('linkGo').onclick = function () { var v = $('linkAddr').value.trim(); if (!v) return toast('Type the address the kit shows'); if (!/^https?:\/\//i.test(v)) v = 'http://' + v; try { APP.connect(v) } catch (e) { toast('Could not connect') } }
    if ($('linkScan')) $('linkScan').onclick = function () { if (!APP) return toast('Scan with the watch itself'); try { APP.scan() } catch (e) { toast('The camera is not available') } }
    if ($('linkOff')) $('linkOff').onclick = function () {
      setMirror(false); setDrive(false)
      var out = LIVE && LIVE.me.linked ? (window.WKSync ? window.WKSync.leave() : LIVE.logout()) : Promise.resolve(true)
      out.then(function (ok) { if (ok !== false && APP) try { APP.disconnect() } catch (e) { } }, function (e) { toast(e.message) })
    }
    if ($('playOpen')) { $('playOpen').onclick = function () { playGo('') }; $('playMine').onclick = function () { playGo(null) }; $('playQ').onkeydown = function (e) { if (e.key === 'Enter') playGo($('playQ').value.trim()) } }
  }

  function testNet() {
    if (net.busy) return
    if (cellular() && !net.confirm) { net.confirm = true; refreshSheet(); return }
    net.confirm = false; net.busy = true; refreshSheet()
    var times = [], i = 0
    ;(function ping() {
      var t0 = performance.now()
      api('GET', 'api/ping?' + Math.random(), null, null, 'tests').then(function () {
        times.push(performance.now() - t0); i++
        if (i < 5) return ping()
        times.sort(function (a, b) { return a - b }); net.rtt = Math.round(times[2]); refreshSheet()
        var t1 = performance.now()
        return fetch('api/speed?kb=256&' + Math.random(), { cache: 'no-store' }).then(function (r) { return r.arrayBuffer() }).then(function (b) {
          count('tests', b.byteLength); var s = (performance.now() - t1) / 1000; net.mbps = +(b.byteLength * 8 / s / 1e6).toFixed(1)
          net.busy = false; refreshSheet(); log('internet', 'tested', { rtt: net.rtt, mbps: net.mbps, type: conn() })
        })
      }).catch(function () { net.busy = false; net.rtt = null; refreshSheet(); toast('No connection to the kit') })
    })()
  }

  /* Google Play: on Android the Play Store app itself (market: links); anywhere else, its website */
  function playGo(q) {
    var droid = /Android/.test(navigator.userAgent)
    log('play', q === null ? 'my apps' : q ? 'search' : 'open', q ? { q: q } : null)
    if (!droid) { if (q === null) return toast('That opens on the watch'); window.open(q ? 'https://play.google.com/store/search?c=apps&q=' + encodeURIComponent(q) : 'https://play.google.com/store/apps', '_blank', 'noopener'); return }
    location.href = q === null ? 'intent://play.google.com/store/myapps#Intent;scheme=https;package=com.android.vending;end' : q ? 'market://search?c=apps&q=' + encodeURIComponent(q) : 'intent://play.google.com/store#Intent;scheme=https;package=com.android.vending;end'
  }

  var micTest = null
  function stopMicTest() { if (!micTest) return; try { micTest.stop() } catch (e) { } micTest = null }
  function micTestStart() {
    if (micTest || !navigator.mediaDevices) return
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      var AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), an = ac.createAnalyser(), src = ac.createMediaStreamSource(stream), buf = new Uint8Array(512), parts = []
      an.fftSize = 512; src.connect(an)
      var r = window.MediaRecorder ? new MediaRecorder(stream) : null
      if (r) { r.ondataavailable = function (e) { if (e.data.size) parts.push(e.data) }; r.start() }
      var alive = true, peak = 0
      micTest = { stop: function () { alive = false; try { r && r.state !== 'inactive' && r.stop() } catch (e) { } stream.getTracks().forEach(function (t) { t.stop() }); try { ac.close() } catch (e) { } } }
      refreshSheet()
      ;(function meter() {
        if (!alive) return; an.getByteTimeDomainData(buf); var m = 0
        for (var i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i] - 128))
        peak = Math.max(peak, m); var p = Math.min(100, Math.round(m / 128 * 160))
        if ($('micBar')) $('micBar').style.width = p + '%'; if ($('micLevel')) $('micLevel').innerHTML = p + '<small>%</small>'
        requestAnimationFrame(meter)
      })()
      setTimeout(function () {
        if (!micTest) return
        if (r) r.onstop = function () { if (parts.length) { var au = new Audio(URL.createObjectURL(new Blob(parts, { type: r.mimeType }))); au.play().catch(function () { }) } }
        micTest.stop(); micTest = null; refreshSheet(); toast(peak > 8 ? 'Heard you · playing it back' : 'Very quiet · check the mic'); log('mic', 'tested', { peak: peak })
      }, 4000)
    }).catch(function () { toast('The microphone was not allowed') })
  }

  function touchPad(pad) {
    var dots = {}
    function at(e) { var r = pad.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
    pad.addEventListener('pointerdown', function (e) { try { pad.setPointerCapture(e.pointerId) } catch (er) { } var d = document.createElement('i'), p = at(e); d.style.left = p[0] + 'px'; d.style.top = p[1] + 'px'; pad.appendChild(d); dots[e.pointerId] = d })
    pad.addEventListener('pointermove', function (e) { var d = dots[e.pointerId]; if (!d) return; var p = at(e); d.style.left = p[0] + 'px'; d.style.top = p[1] + 'px' })
    function up(e) { var d = dots[e.pointerId]; if (d) { d.remove(); delete dots[e.pointerId] } }
    pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up)
  }
  var battery = ''
  if (navigator.getBattery) navigator.getBattery().then(function (b) {
    function upd() { battery = Math.round(b.level * 100) + '%' + (b.charging ? ', charging' : ''); if (cur.name === 'device') refreshSheet() }
    upd(); b.addEventListener('levelchange', upd); b.addEventListener('chargingchange', upd)
  }).catch(function () { })
  addEventListener('online', function () { refreshSheet() })
  addEventListener('offline', function () { refreshSheet() })

  /* ---------- the live link: mirror, drive, and the log as it happens ---------- */
  var es = null, live = false, watches = [], lastState = null, driveCount = 0, lastDrive = ''
  function connect() {
    if (es) es.close()
    var url = 'api/events?role=' + (ROLE === 'watch' ? 'watch' : 'viewer') + (ROLE === 'watch' && store.get('drive', false) ? '&drive=1' : '')
    es = new EventSource(url)
    es.onopen = function () { live = true; refreshSheet(); stateSoon() }
    es.onerror = function () { live = false }
    es.onmessage = function (e) {
      count('live', e.data.length + 6); var m; try { m = JSON.parse(e.data) } catch (er) { return }
      if (m.type === 'hello' || m.type === 'watches') { watches = m.watches || []; deskStatus() }
      if (m.type === 'hello' && m.state) lastState = m.state
      if (m.type === 'state') { lastState = m.state; if (ROLE !== 'watch' && store.get('follow', false)) follow(m.state) }
      if (m.type === 'log') { events.push(m.event); if (events.length > 300) events.shift(); logSoon(); if (/^(app|note|voice)$/.test(m.event.kind) && m.event.from !== (ROLE === 'watch' ? 'watch' : 'simulator')) loadApps() }
      if (m.type === 'apps') loadApps().then(function () { ballShow() })                       // the account's news, from another screen
      if (m.type === 'linked') { refreshSheet(); if (cur.kind === 'settings') renderSettings() }
      if (m.type === 'say') toast(m.text)
      if (m.type === 'claimed' && ROLE !== 'watch') { store.set('follow', true); if ($('swFollow')) $('swFollow').classList.add('on') }
      if (m.type === 'scanned') { if (m.ok) toast('Connected'); else toast(m.why); if (ROLE === 'watch') { renderSettings(); openSetting('link') } }
      if (m.type === 'log-cleared') { events = []; logSoon() }
      if (m.type === 'home') { home = { slots: m.slots }; if (orbsOn) orbsBuild() }
      if (m.type === 'drive' && ROLE === 'watch') doDrive(m.id, m.cmd)
    }
  }

  /* mirror: the watch sends its state when it changes (never the idle spin, which would send all the time) */
  function mirrorPaused() { return cellular() && !store.get('mirrorCell', false) }
  function mirrorOn() { return ROLE === 'watch' && store.get('mirror', false) && !mirrorPaused() }
  function setMirror(on) { store.set('mirror', on); log('mirror', on ? 'on' : 'off'); refreshSheet(); stateSoon() }
  function setDrive(on) { store.set('drive', on); log('drive', on ? 'allowed' : 'stopped'); connect(); refreshSheet() }
  function stateNow() {
    return { page: PAGES[page], sheet: cur.kind, name: cur.name || null, app: $('appview').getAttribute('data-app'), rotX: +rotX.toFixed(3), rotY: +rotY.toFixed(3),
      scroll: { log: $('logScroll').scrollTop, sheet: $('sheetScroll').scrollTop }, wf: document.body.classList.contains('wf'), orbs: orbsOn,
      note: cur.kind === 'note' && $('nText') ? { name: $('nName').value, text: $('nText').value } : null, size: [watch.clientWidth, watch.clientHeight] }
  }
  var stT = 0, stLast = '', stAt = 0
  function stateSoon(spinning) {
    if (!mirrorOn()) return
    clearTimeout(stT); var wait = spinning ? Math.max(0, 200 - (Date.now() - stAt)) : 120
    stT = setTimeout(function () {
      var s = stateNow(), j = JSON.stringify(s); if (j === stLast) return; stLast = j; stAt = Date.now()
      api('POST', 'api/state', s, null, 'mirror').catch(function () { })
    }, wait)
  }
  document.addEventListener('input', function () { stateSoon() })

  /* follow: the simulator draws what the watch shows */
  function follow(s) {
    if (!s) return; applying = true
    try {
      if (s.page && PAGES.indexOf(s.page) !== page) go(s.page)
      if (s.app) { if ($('appview').getAttribute('data-app') !== s.app) openApp(s.app) } else if ($('appview').classList.contains('on')) closeApp()
      if (!s.sheet && cur.kind) closeSheet()
      else if (s.sheet === 'note' && (cur.kind !== 'note' || cur.name !== s.name)) openNote(byId(s.name))
      else if (s.sheet === 'settings' && cur.kind !== 'settings') renderSettings()
      else if (s.sheet === 'setting' && (cur.kind !== 'setting' || cur.name !== s.name)) renderSetting(s.name, true)
      else if (s.sheet === 'pick' && (cur.kind !== 'pick' || cur.name !== s.name)) pick(s.name)
      if (s.note && $('nText') && document.activeElement !== $('nText')) { $('nName').value = s.note.name; $('nText').value = s.note.text }
      if (typeof s.rotX === 'number') { rotX = s.rotX; rotY = s.rotY; vx = 0; vy = 0.0012; draw() }
      if (s.scroll) { $('logScroll').scrollTop = s.scroll.log; $('sheetScroll').scrollTop = s.scroll.sheet }
      document.body.classList.toggle('wf', !!s.wf); if (s.page === 'clock' && !s.sheet) orbsShow(!!s.orbs)
    } finally { applying = false }
  }

  /* drive, the watch's side: do what the computer asks, and answer */
  function flashAt(x, y) { var m = document.createElement('div'); m.className = 'tapmark'; m.style.left = x + 'px'; m.style.top = y + 'px'; watch.appendChild(m); setTimeout(function () { m.remove() }, 600); $('driven').classList.add('on'); clearTimeout(flashAt.t); flashAt.t = setTimeout(function () { $('driven').classList.remove('on') }, 1500) }
  function doDrive(id, c) {
    var ok = true, why = ''
    try {
      var r = watch.getBoundingClientRect()
      if (c.do === 'tap') {
        var px = r.left + c.x * r.width, py = r.top + c.y * r.height, el = document.elementFromPoint(px, py)
        if (!el || !watch.contains(el)) { ok = false; why = 'nothing there' }
        else {
          flashAt(px - r.left, py - r.top)
          var o = { bubbles: true, cancelable: true, clientX: px, clientY: py, pointerId: 99, isPrimary: true, pointerType: 'touch' }
          el.dispatchEvent(new PointerEvent('pointerdown', o)); el.dispatchEvent(new PointerEvent('pointerup', o))
          if (/INPUT|TEXTAREA/.test(el.tagName)) el.focus(); else if (!S.contains(el)) el.click()
          why = (el.getAttribute('data-wf') || (el.closest && el.closest('[data-wf]') && el.closest('[data-wf]').getAttribute('data-wf')) || el.tagName.toLowerCase())
        }
      } else if (c.do === 'go') go(c.page)
      else if (c.do === 'crown') crown()
      else if (c.do === 'open') { var a = byId(c.app); if (!a) { ok = false; why = 'no such app' } else { if (page !== 1) go(1); openNote(a) } }
      else if (c.do === 'launch') { var la = byId(c.app); if (!la) { ok = false; why = 'no such app' } else if (!la.built) { ok = false; why = 'that app isn\u2019t built yet' } else openApp(la.id) }
      else if (c.do === 'setting') openSetting(c.name)
      else if (c.do === 'back') back()
      else if (c.do === 'type') {
        var f = document.activeElement; if (!f || !/INPUT|TEXTAREA/.test(f.tagName)) f = $('nText') || null
        if (!f) { ok = false; why = 'no text field open' } else { f.value += String(c.text || ''); f.dispatchEvent(new Event('input', { bubbles: true })) }
      } else if (c.do === 'spin') { rotY += (+c.dx || 0) * Math.PI; rotX -= (+c.dy || 0) * Math.PI; vy = 0.0012; vx = 0; draw(); wake() }
      else if (c.do === 'wireframe') wire(c.on)
      else if (c.do === 'look') { /* the answer carries the screen, below */ }
      else if (c.do === 'reload') setTimeout(function () { location.reload() }, 400)
      else { ok = false; why = 'unknown command: ' + c.do }
    } catch (e) { ok = false; why = String(e && e.message || e) }
    driveCount++; lastDrive = c.do + (why && ok ? ' · ' + why : ''); refreshSheet()
    setTimeout(function () { api('POST', 'api/drive/done', { id: id, ok: ok, why: why, state: stateNow(), layout: c.do === 'look' ? layoutNow() : undefined }).catch(function () { }); stateSoon() }, 60)
  }

  /* drive, the computer's side: clicks and drags on the simulated watch happen on the real one */
  function driving() { return ROLE !== 'watch' && store.get('driveReal', false) && watches.some(function (w) { return w.drive }) }
  function sendDrive(cmd) { api('POST', 'api/drive', cmd).then(function (r) { if (r && r.ok === false) toast(r.why || 'The watch didn\u2019t do it') }).catch(function () { toast('No connection') }) }
  var dd = null
  watch.addEventListener('pointerdown', function (e) { if (!driving()) return; e.stopPropagation(); e.preventDefault(); dd = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, t: 0 } }, true)
  watch.addEventListener('pointermove', function (e) {
    if (!dd || !driving()) return; e.stopPropagation()
    if (!dd.moved && Math.hypot(e.clientX - dd.x, e.clientY - dd.y) > 8) dd.moved = true
    if (dd.moved && Date.now() - dd.t > 150) { var r = watch.getBoundingClientRect(); sendDrive({ do: 'spin', dx: (e.clientX - dd.lx) / r.width, dy: (e.clientY - dd.ly) / r.height }); dd.lx = e.clientX; dd.ly = e.clientY; dd.t = Date.now() }
  }, true)
  watch.addEventListener('pointerup', function (e) {
    if (!dd || !driving()) return; e.stopPropagation(); var d = dd; dd = null; var r = watch.getBoundingClientRect()
    if (!d.moved) { flashAt(e.clientX - r.left, e.clientY - r.top); sendDrive({ do: 'tap', x: +((e.clientX - r.left) / r.width).toFixed(4), y: +((e.clientY - r.top) / r.height).toFixed(4) }) }
    else {
      var dx = e.clientX - d.x, dy = e.clientY - d.y, sx = (d.x - r.left) / r.width, at = lastState ? Math.max(0, PAGES.indexOf(lastState.page)) : 0
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4 && (sx < 0.13 || sx > 0.87 || (lastState && lastState.page !== 'apps'))) sendDrive({ do: 'go', page: PAGES[Math.max(0, Math.min(PAGES.length - 1, at + (dx < 0 ? 1 : -1)))] })
    }
  }, true)
  watch.addEventListener('click', function (e) { if (driving()) { e.stopPropagation(); e.preventDefault() } }, true)

  /* ---------- the wireframe: the labelled parts on top, kept at /api/layout ---------- */
  function wire(on) { document.body.classList.toggle('wf', on == null ? !document.body.classList.contains('wf') : !!on); log('wireframe', document.body.classList.contains('wf') ? 'on' : 'off'); layoutSoon(); stateSoon() }
  var lt = 0
  function layoutSoon() { clearTimeout(lt); lt = setTimeout(sendLayout, 350) }
  function layoutNow() {
    var w = watch.getBoundingClientRect(), out = [], top = $('appview').classList.contains('on') ? $('appview') : cur.kind ? $('sheet') : $('pager').children[page]
    var els = watch.querySelectorAll('[data-wf]')
    for (var i = 0; i < els.length; i++) {
      var el = els[i]; if (el !== watch && !top.contains(el) && el !== top) continue
      var r = el.getBoundingClientRect(); if (!r.width || !r.height || r.right <= w.left + 1 || r.left >= w.right - 1 || r.bottom <= w.top + 1 || r.top >= w.bottom - 1) continue
      var hidden = false, p = el; while (p && p !== watch) { if (getComputedStyle(p).display === 'none') { hidden = true; break } p = p.parentElement }
      if (!hidden) out.push({ label: el.getAttribute('data-wf'), x: Math.round(r.left - w.left), y: Math.round(r.top - w.top), w: Math.round(r.width), h: Math.round(r.height) })
    }
    return { t: Date.now(), from: ROLE === 'watch' ? 'watch' : 'simulator', screen: $('appview').classList.contains('on') ? 'app' : cur.kind ? cur.kind + ':' + cur.name : PAGES[page], size: [Math.round(w.width), Math.round(w.height)], win: [innerWidth, innerHeight], elements: out }
  }
  function sendLayout() {
    var l = layoutNow()
    if (!ON_WATCH) $('wireOut').textContent = 'screen: ' + l.screen + '   size: ' + l.size.join(' × ') + '\n\n' + l.elements.map(function (e) { return (e.label + '                              ').slice(0, 30) + ' ' + e.x + ',' + e.y + '  ' + e.w + '×' + e.h }).join('\n')
    if (ROLE === 'watch' ? !cellular() || store.get('mirrorCell', false) : !watches.length) api('POST', 'api/layout', l, null, ROLE === 'watch' ? 'mirror' : 'api').catch(function () { })
  }
  setInterval(function () { if (page === 1 && !cur.kind && !document.hidden && !ON_WATCH) sendLayout() }, 4000)   // the balls move

  /* ---------- the computer's panel ---------- */
  function deskStatus() {
    if (ON_WATCH) return
    var w = watches, el = $('watchStatus')
    el.innerHTML = w.length ? '<span class="dot good"></span>' + w.length + ' watch' + (w.length > 1 ? 'es' : '') + ' connected' + (w.some(function (x) { return x.drive }) ? ' · driving allowed' : ' · driving off on the watch') : '<span class="dot"></span>No watch connected'
  }
  if (!ON_WATCH) {
    [].forEach.call($('tabs').children, function (b) { b.onclick = function () {
      [].forEach.call($('tabs').children, function (x) { x.classList.toggle('on', x === b) })
      ;[].forEach.call(document.querySelectorAll('.pane'), function (p) { p.classList.toggle('on', p.id === 'pane-' + b.getAttribute('data-p')) })
      if (b.getAttribute('data-p') === 'wire') sendLayout()
    } })
    function swInit(id, key, after) { var b = $(id); b.classList.toggle('on', store.get(key, false)); b.onclick = function () { var v = !store.get(key, false); store.set(key, v); b.classList.toggle('on', v); if (after) after(v) } }
    swInit('swFollow', 'follow', function (v) { if (v && lastState) follow(lastState); if (v && !watches.length) toast('No watch connected yet') })
    swInit('swDrive', 'driveReal', function (v) { if (v && !watches.some(function (w) { return w.drive })) toast('On the watch, turn on "Let your Mac drive"') })
    /* the agent briefing: AGENTS.md and WATCH.md as one page (GET /api/briefing), shown in place of the tabs */
    var briefText = ''
    function inline(t) { return esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') }
    function md(src) {
      var out = '', list = false, table = false, para = []
      function flush() { if (para.length) { out += '<p>' + inline(para.join(' ')) + '</p>'; para = [] } if (list) { out += '</ul>'; list = false } if (table) { out += '</table>'; table = false } }
      src.split('\n').forEach(function (l) {
        var m
        if (/^\s*$/.test(l)) return flush()
        if (/^---+$/.test(l)) { flush(); out += '<hr>'; return }
        if ((m = l.match(/^(#{1,3}) (.*)/))) { flush(); out += '<h' + Math.min(2, m[1].length) + '>' + inline(m[2]) + '</h' + Math.min(2, m[1].length) + '>'; return }
        if (/^\|/.test(l)) {
          if (/^\|[\s|:-]+\|?$/.test(l)) return
          if (!table) { flush(); out += '<table>'; table = true }
          out += '<tr>' + l.replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(function (c) { return '<td>' + inline(c.trim()) + '</td>' }).join('') + '</tr>'; return
        }
        if ((m = l.match(/^\s*[-*] (.*)/))) { if (!list) { flush(); out += '<ul>'; list = true } out += '<li>' + inline(m[1]) + '</li>'; return }
        if (list && /^\s+\S/.test(l)) { out = out.replace(/<\/li>$/, ' ' + inline(l.trim()) + '</li>'); return }
        if ((m = l.match(/^> (.*)/))) { flush(); out += '<p><b>' + inline(m[1]) + '</b></p>'; return }
        if (list || table) flush()
        para.push(l.trim())
      })
      flush(); return out
    }
    function briefShow(on) {
      if (on) fetch('api/briefing').then(function (r) { return r.text() }).then(function (t) { briefText = t; $('briefBody').innerHTML = md(t); $('briefBody').scrollTop = 0 }).catch(function () { $('briefBody').textContent = 'Couldn\u2019t load the briefing' })
    }
    swInit('swBrief', 'brief', function (v) { if (v) panelMode('briefing'); else if (store.get('panel', '') === 'briefing') panelMode('') })
    $('bCopy').onclick = function () {
      var done = function () { $('bCopy').textContent = 'Copied'; setTimeout(function () { $('bCopy').textContent = 'Copy' }, 1600) }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(briefText).then(done, function () { toast('Couldn\u2019t copy: select the text instead') })
      else toast('Select the text to copy it')
    }
    /* the panel shows one thing at a time: its tabs, the agent briefing, or the apps board */
    function panelMode(m) {
      store.set('panel', m); $('panel').classList.toggle('briefing', m === 'briefing'); $('panel').classList.toggle('appsboard', m === 'apps')
      store.set('brief', m === 'briefing'); store.set('board', m === 'apps')
      $('swBrief').classList.toggle('on', m === 'briefing'); if ($('swApps')) $('swApps').classList.toggle('on', m === 'apps')
      briefShow(m === 'briefing'); if (window.WKTools) window.WKTools.board(m === 'apps')
    }
    window.WK = { api: api, apps: function () { return apps }, loadApps: loadApps, toast: toast, esc: esc, md: md, store: store, wire: wire, panelMode: panelMode, svg: svg, log: log,
      briefing: function () { return briefText ? Promise.resolve(briefText) : fetch('api/briefing').then(function (r) { return r.text() }).then(function (t) { briefText = t; return t }) },
      fresh: function () { briefText = '' },
      open: function (a) { if (a.built) openApp(a.id); else { if (page !== 1) go(1); openNote(a) } } }
    setTimeout(function () { panelMode(store.get('panel', '')) }, 0)
    $('bWire').onclick = function () { wire() }; $('bWire2').onclick = function () { wire() }
    $('bReload').onclick = function () { location.reload() }
    setInterval(loadApps, 15000)
  }

  addEventListener('resize', function () { draw(); drawFace(); edgeScaleAll(); layoutSoon() })
  $('clock').classList.add('dim'); $('dots').classList.add('hide');   var _os = openSheet, _cs = closeSheet, _oa = openApp, _ca = closeApp, _go = go
  openSheet = function () { var r = _os.apply(this, arguments); ballShow(); return r }
  closeSheet = function () { var r = _cs.apply(this, arguments); ballShow(); return r }
  openApp = function () { var r = _oa.apply(this, arguments); ballShow(); return r }
  closeApp = function () { var r = _ca.apply(this, arguments); ballShow(); return r }
  go = function () { var r = _go.apply(this, arguments); ballShow(); return r }
  loadApps().then(loadHome); drawFace()
  api('GET', 'api/log?limit=150').then(function (l) { if (Array.isArray(l)) { events = l.concat(events); renderLog() } })
  connect(); log('kit', 'started', { as: ROLE === 'watch' ? 'watch' : 'simulator', version: VERSION })
})()
