/* Watch Kit — the app ball. Sixty places spread evenly over a sphere you can turn and flick; each place is a shaded
   white sphere, an app's icon on top, fading smoothly into the black towards the back. Tap one and it comes to the
   middle with a ring and its name; tap it again and it opens. An empty place, tapped twice, lists the apps to put
   there; an app, held, offers Change and Remove.

   WatchBall.mount(el, apps, open, look, places, nat): apps [{ id, label, mine }]; open(app) on the second tap;
   look 'sphere'; places { get(), set(map) } keeps { index: app }. Returns { destroy(), setIcons({ id: picture url }) }.

   nat: in the watch app the app draws the ball itself (android/…/AppBall.java), which is far smoother on the watch
   than a canvas. Then this draws nothing: it hands the app the places and the sphere's picture through
   nat.open(json) / nat.update(json), covers it with nat.cover(true|false) while a sheet is up, and the app hands
   back the place tapped a second time (tap(i)) or held (hold(i)). */
(function () {
  'use strict'
  var GOLDEN = Math.PI * (3 - Math.sqrt(5))       // 137.5°
  var FRICTION = 0.00214, CAMERA = 3.2           // spin decay per ms (0.965 a frame at 60 fps, but by the clock, so a slow screen spins as far); the eye sits 3.2 ball-radii away
  var EMPTY = 0.78, PLACES = 60, HOLD = 600, RADIUS = 0.42, EDGE = 0.13       // RADIUS: the ball across the screen; EDGE: the strips at the sides left for turning the page                    // the home ball's places; how long a hold is (ms)
  var ICON = 0.5                                  // an icon's picture across the bubble (it has its own margin and shadow)

    var BAKED = {}
  function baked(src) {
    var c = BAKED[src]; if (c) return c
    c = BAKED[src] = { img: null, data: null, then: [] }
    var im = new Image()
    im.onload = function () {
      var cv = document.createElement('canvas'); cv.width = cv.height = 128; cv.getContext('2d').drawImage(im, 0, 0, 128, 128)
      c.img = cv; try { c.data = cv.toDataURL('image/png') } catch (e) { }
      var t = c.then; c.then = []; t.forEach(function (f) { f() })
    }
    im.src = src
    return c
  }
  function preload(map) { Object.keys(map || {}).forEach(function (id) { baked(map[id]) }) }
  function mount(el, apps, open, look, places, nat) {
    el.innerHTML = ''
    el.style.position = 'absolute'; el.style.left = el.style.top = '0'; el.style.width = el.style.height = '100%'
    el.style.overflow = 'hidden'; el.style.touchAction = 'none'; el.style.background = '#000'
    var cv = document.createElement('canvas'); cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%'
    el.appendChild(cv)
    var g = cv.getContext('2d'), W, H, S, R, BUBBLE, N = places ? PLACES : Math.max(1, apps.length)
        /* Baked once into a round 160 px picture, cut to the bubble (so each frame is a plain drawImage per bubble, no
       clipping: the clip per bubble was what made sixty of them heavy). */
    var sun = new Image(), sunRound = null
    sun.onload = function () {
      sunRound = document.createElement('canvas'); sunRound.width = sunRound.height = 160
      var sg = sunRound.getContext('2d'), s2 = 80 * 1.18
      sg.beginPath(); sg.arc(80, 80, 80, 0, Math.PI * 2); sg.clip(); sg.drawImage(sun, 80 - s2, 80 - s2, s2 * 2, s2 * 2)
      draw()
    }
    if (look !== 'sphere') sun.src = 'sunflower.png'
        var ball = null
    if (look === 'sphere') {
      var svg = new Image()
      svg.onload = function () { ball = document.createElement('canvas'); ball.width = ball.height = 160; ball.getContext('2d').drawImage(svg, 0, 0, 160, 160); draw() }
      svg.src = 'sphere.svg'
    }
    /* Sized to the screen it's on, and again whenever that changes (so a canvas is never stretched). */
    function size() {
      var dpr = window.devicePixelRatio || 1
      W = el.clientWidth || innerWidth; H = el.clientHeight || innerHeight; S = Math.min(W, H); R = S * RADIUS
      BUBBLE = Math.min(S * 0.17, 0.78 * Math.sqrt(4 * Math.PI / N) * R)
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    size()
    function resized() { size(); draw() }
    addEventListener('resize', resized)

        var pts = []
    for (var i = 0; i < N; i++) {
      var y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), t = i * GOLDEN
      pts.push([r * Math.cos(t), y, r * Math.sin(t)])
    }
    pts.sort(function (a, b) { return b[2] - a[2] })
    var nodes
    if (!places) nodes = apps.map(function (a, k) { return { app: a, p: pts[k] } })
    else {
            var map = places.get()
      if (!map) { map = {}; apps.filter(function (a) { return a.mine }).forEach(function (a, k) { map[k] = { id: a.id, label: a.label, mine: true } }); places.set(map) }
      var byId = {}; apps.forEach(function (a) { byId[a.id] = a })
      nodes = pts.map(function (p, k) { var m = map[k]; return { i: k, p: p, app: m ? (byId[m.id] || m) : null } })
    }
    /* The icons: each baked once into a 128 px picture (as the sunflower and sphere are), so a frame stays light. */
    var icons = {}
    function setIcons(map) {
      map = map || {}
      Object.keys(icons).forEach(function (k) { if (!map[k]) delete icons[k] })
      Object.keys(map).forEach(function (id) {
        if (icons[id] && icons[id].src === map[id]) return
        var e = { src: map[id], img: null }; icons[id] = e
        var c = baked(map[id])
        if (c.img) { e.img = c.img; e.data = c.data; return }
        c.then.push(function () { if (icons[id] !== e) return; e.img = c.img; e.data = c.data; iconsChanged() })
      })
      iconsChanged()
    }
    function iconsChanged() { if (nat) { if (handed) hand('update') } else draw() }
    function keep() { var m = {}; nodes.forEach(function (n) { if (n.app) m[n.i] = { id: n.app.id, label: n.app.label, pkg: n.app.pkg, mine: n.app.mine } }); places.set(m); hand('update') }

    /* The ball's turn so far, as a 3×3 rotation, and how fast it's spinning (radians per frame, round y and x). */
    var M = [1, 0, 0, 0, 1, 0, 0, 0, 1], wx = 0, wy = 0, raf = 0, dragging = false, drawn = [], sel = null   // sel: the bubble tapped once
    var glide = 0                                               // the frame of a bubble gliding to the middle, while it does
    function turn(ay, ax) {                                     // spin by ay round the vertical axis, ax round the horizontal
      var cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax)
      var Ry = [cy, 0, sy, 0, 1, 0, -sy, 0, cy], Rx = [1, 0, 0, 0, cx, -sx, 0, sx, cx]
      M = mul(Rx, mul(Ry, M))
    }
    function mul(a, b) {
      var o = []
      for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) o.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c])
      return o
    }

    function draw() {
      g.clearRect(0, 0, W, H)
      var list = nodes.map(function (n) {
        var p = n.p, x = M[0] * p[0] + M[1] * p[1] + M[2] * p[2], y = M[3] * p[0] + M[4] * p[1] + M[5] * p[2], z = M[6] * p[0] + M[7] * p[1] + M[8] * p[2]
        var k = CAMERA / (CAMERA - z)                             // perspective: nearer is bigger
        return { n: n, z: z, x: W / 2 + x * R * k, y: H / 2 - y * R * k, r: BUBBLE / 2 * k * (0.55 + 0.45 * (z + 1) / 2) }
      })
      list.sort(function (a, b) { return a.z - b.z })            // back to front
      var picked = null
      list.forEach(function (b) {
        var depth = (b.z + 1) / 2                                 // 0 at the very back, 1 at the very front
                var lit = Math.pow(depth, 1.25) * (b.n.app ? 1 : EMPTY)
                g.globalAlpha = 1; g.fillStyle = '#000'
        g.beginPath(); g.arc(b.x, b.y, Math.max(1, b.r), 0, Math.PI * 2); g.fill()
        if (ball) {                                                     // his sphere, on the black, darker further back
          g.globalAlpha = 0.22 + 0.78 * lit
          g.drawImage(ball, b.x - b.r, b.y - b.r, b.r * 2, b.r * 2)
        } else if (look !== 'sphere' && sunRound && b.r > 3) {          // the sunflower, inside the outline, fading with depth too
          g.globalAlpha = 0.2 + 0.8 * lit
          g.drawImage(sunRound, b.x - b.r, b.y - b.r, b.r * 2, b.r * 2)
        }
        var ic = b.n.app && icons[b.n.app.id]                           // its icon, on top, fading with depth as the bubble does
        if (ic && ic.img && b.r > 3) {
          var s = b.r * ICON
          g.globalAlpha = 0.25 + 0.75 * lit
          g.drawImage(ic.img, b.x - s, b.y - s, s * 2, s * 2)
        }
                if (b.n === sel) picked = b
      })
      g.globalAlpha = 1
            if (picked) {
        var b = picked
        g.lineWidth = 2; g.strokeStyle = '#ffffff'; g.beginPath(); g.arc(b.x, b.y, b.r + 2.5, 0, Math.PI * 2); g.stroke()
        var label = b.n.app ? b.n.app.label || '' : 'Add an app', fs = Math.round(S * 0.042)
        g.font = '500 ' + fs + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
        var tw = g.measureText(label).width, ph = fs * 1.9, pw = tw + fs * 1.6, py = H * 0.2
        g.fillStyle = '#000'; g.beginPath()
        if (g.roundRect) g.roundRect(W / 2 - pw / 2, py - ph / 2, pw, ph, ph / 2); else g.rect(W / 2 - pw / 2, py - ph / 2, pw, ph)
        g.fill()
        g.fillStyle = '#f3fbff'; g.fillText(label, W / 2, py)
        g.textBaseline = 'alphabetic'
      }
      drawn = list
    }
    /* Bring node n to the very front: the turn about the axis at right angles to where it is now and straight ahead
       (Rodrigues' formula), eased in and out over 0.45–0.85 s. */
    function center(n) {
      cancelAnimationFrame(glide); glide = 0; wx = wy = 0
      var p = n.p, v = [M[0] * p[0] + M[1] * p[1] + M[2] * p[2], M[3] * p[0] + M[4] * p[1] + M[5] * p[2], M[6] * p[0] + M[7] * p[1] + M[8] * p[2]]
      var ax = [v[1], -v[0], 0], len = Math.hypot(ax[0], ax[1])                      // v × (0, 0, 1): turning v toward the eye
      var angle = Math.atan2(len, v[2])
      if (angle < 0.002) { draw(); return }
      if (len < 1e-6) ax = [0, 1, 0]; else ax = [ax[0] / len, ax[1] / len, 0]
      var M0 = M.slice(), ms = 450 + 400 * angle / Math.PI, t0 = performance.now()
      function turnBy(a) {
        var c = Math.cos(a), s = Math.sin(a), k = 1 - c, x = ax[0], y = ax[1], z = ax[2]
        return [c + x * x * k, x * y * k - z * s, x * z * k + y * s,
                y * x * k + z * s, c + y * y * k, y * z * k - x * s,
                z * x * k - y * s, z * y * k + x * s, c + z * z * k]
      }
      function step(now) {
        var t = Math.min(1, (now - t0) / ms), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2   // ease in-out
        M = mul(turnBy(angle * e), M0); draw()
        glide = t < 1 ? requestAnimationFrame(step) : 0
      }
      glide = requestAnimationFrame(step)
    }
        var spinAt = 0
    cv.spinNow = function () { return [wx, wy] }                    // read-only, for checking flicks in the simulator
    function spin(now) {
      raf = 0
      if (dragging) { spinAt = 0; return }
      now = now || performance.now()
      var dt = spinAt ? Math.min(50, now - spinAt) : 16; spinAt = now
      turn(wy * dt, wx * dt); var f = Math.exp(-FRICTION * dt); wx *= f; wy *= f
      draw()
      if (Math.abs(wx) > 0.00002 || Math.abs(wy) > 0.00002) raf = requestAnimationFrame(spin); else spinAt = 0
    }

    var last = null, start = null, moved = false, trail = []
    el.addEventListener('pointerdown', function (e) {
      var er = el.getBoundingClientRect(), ex = (e.clientX - er.left) / er.width; if (ex < EDGE || ex > 1 - EDGE) return     // the sides turn the page
      e.preventDefault(); try { el.setPointerCapture(e.pointerId) } catch (x) { }
      dragging = true; moved = false; wx = wy = 0; cancelAnimationFrame(glide); glide = 0   // a touch takes over from a glide
      last = { x: e.clientX, y: e.clientY, t: e.timeStamp }; start = { x: e.clientX, y: e.clientY }; trail = [last]
      held = false; clearTimeout(holdT)
      if (places) holdT = setTimeout(function () {                    // held still: an app's Change / Remove
        if (!dragging || moved) return
        var b = under(start.x, start.y); if (!b) return
        held = true; sel = b.n; draw(); if (b.n.app) menu(b.n); else pick(b.n)
      }, HOLD)
    })
    el.addEventListener('pointermove', function (e) {
      if (!dragging) return
      if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) { moved = true; clearTimeout(holdT) }
      if (!moved) return
      var ay = (e.clientX - last.x) / R, ax = (e.clientY - last.y) / R
      turn(ay, ax)                                              // the surface under the finger follows the finger
            var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null
      if (!evs || !evs.length) evs = [e]
      for (var q = 0; q < evs.length; q++) trail.push({ x: evs[q].clientX, y: evs[q].clientY, t: evs[q].timeStamp })
      last = { x: e.clientX, y: e.clientY, t: e.timeStamp }
      while (trail.length > 2 && last.t - trail[0].t > 100) trail.shift()
      if (!raf) raf = requestAnimationFrame(function () { raf = 0; draw() })
    })
    var held = false, holdT = 0
    function under(cx, cy) {                                      // the front-most bubble under a point
      var r = el.getBoundingClientRect(), x = cx - r.left, y = cy - r.top
      for (var i = drawn.length - 1; i >= 0; i--) {
        var b = drawn[i]
        if (b.z > -0.2 && (x - b.x) * (x - b.x) + (y - b.y) * (y - b.y) <= (b.r + 4) * (b.r + 4)) return b
      }
      return null
    }
    function up(e) {
      if (!dragging) return
      dragging = false; clearTimeout(holdT)
      if (held) return
      if (!moved) {                                               // a tap: the nearest bubble under the finger
        /* First tap picks it (ring and name); a second tap on the picked one opens it (an empty place: the list to
           fill it); a tap on nothing lets go. */
        var b = under(e.clientX, e.clientY)
        if (b) { if (sel !== b.n) { sel = b.n; center(b.n) } else if (b.n.app) open(b.n.app); else pick(b.n); return }
        if (sel) { sel = null; draw() }
        return
      }
      /* A flick: the speed of the last tenth of a second (not just the last move, which is often a slowing finger),
         and the spin always starts, even with a frame of the drag still to be drawn (that was swallowing it). */
      /* the finger's speed over its last 80 ms, by the touch's own clock: a big flick on a busy watch is as fast as
         it was, not mistaken for a finger that stopped (that's what made big flicks die and medium ones go) */
      if (e.timeStamp - last.t > 80) wx = wy = 0                // it really did stop before lifting: no flick
      else {
        var f = trail[0]; for (var q = 0; q < trail.length; q++) if (last.t - trail[q].t <= 80) { f = trail[q]; break }
        var dt = Math.max(8, last.t - f.t)
        wy = (last.x - f.x) / R / dt; wx = (last.y - f.y) / R / dt
      }
      cancelAnimationFrame(raf); spinAt = 0; raf = requestAnimationFrame(spin)
    }
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)

        var over = null
    function sheet() {
      if (nat) nat.cover(true)
      if (over) over.remove()
      over = document.createElement('div')
      over.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;background:rgba(0,0,0,.94);color:#fff;z-index:5;' +
        'display:flex;flex-direction:column;align-items:center;touch-action:pan-y'
      ;['pointerdown', 'pointermove', 'pointerup'].forEach(function (t) { over.addEventListener(t, function (e) { e.stopPropagation() }) })
      el.appendChild(over)
      return over
    }
    function shut() { if (over) { over.remove(); over = null } if (nat) { nat.cover(false); hand('update') } }
    function pill(parent, text, go, dim) {
      var p = document.createElement('div'); p.textContent = text
      p.style.cssText = 'flex:none;border:1px solid rgba(255,255,255,' + (dim ? '.35' : '.8') + ');border-radius:999px;padding:' + Math.round(S * 0.02) + 'px ' + Math.round(S * 0.05) + 'px;' +
        'font:500 ' + Math.round(S * 0.04) + 'px/1 system-ui,sans-serif;margin:' + Math.round(S * 0.012) + 'px 0'
      p.addEventListener('click', function (e) { e.stopPropagation(); go() }); parent.appendChild(p); return p
    }
    function pick(n) {
      var o = sheet()
      var head = document.createElement('div'); head.textContent = n.app ? 'Change ' + n.app.label : 'Add an app'
      head.style.cssText = 'flex:none;margin-top:' + Math.round(S * 0.08) + 'px;font:400 ' + Math.round(S * 0.055) + 'px/1 "Times New Roman",Times,serif'
      o.appendChild(head)
      var list = document.createElement('div')
      list.className = 'os-pad'; list.style.cssText = 'flex:1;width:70%;overflow-y:auto;margin:' + Math.round(S * 0.03) + 'px 0;-webkit-overflow-scrolling:touch'
      o.appendChild(list)
      var placed = {}; nodes.forEach(function (x) { if (x.app) placed[x.app.id] = true })
      apps.slice().sort(function (a, b) { return a.label.localeCompare(b.label) }).forEach(function (a) {
        var row = document.createElement('div'); row.textContent = a.label + (placed[a.id] ? '  ·' : '')
        row.style.cssText = 'padding:' + Math.round(S * 0.022) + 'px 0;text-align:center;font:400 ' + Math.round(S * 0.05) + 'px/1.1 "Times New Roman",Times,serif;' +
          'border-bottom:1px solid rgba(255,255,255,.12);opacity:' + (placed[a.id] ? '.5' : '1')
        row.addEventListener('click', function (e) { e.stopPropagation(); n.app = a; keep(); shut(); sel = n; draw() })
        list.appendChild(row)
      })
      pill(o, 'Cancel', shut, true).style.marginBottom = Math.round(S * 0.07) + 'px'
    }
    function menu(n) {
      var o = sheet(); o.style.justifyContent = 'center'
      var head = document.createElement('div'); head.textContent = n.app.label
      head.style.cssText = 'margin-bottom:' + Math.round(S * 0.03) + 'px;font:400 ' + Math.round(S * 0.06) + 'px/1 "Times New Roman",Times,serif'
      o.appendChild(head)
      pill(o, 'Change', function () { pick(n) })
      pill(o, 'Remove', function () { n.app = null; keep(); shut(); draw() })
      pill(o, 'Cancel', shut, true)
    }
    /* ---- the app draws it (nat): the places and the picture, handed over; taps come back ---- */
    function hand(how) {
      if (!nat) return
      var art = ball || sunRound
      if (!art) return
      var pics = {}
      Object.keys(icons).forEach(function (id) { var e = icons[id]; if (e.img) pics[id] = e.data || (e.data = e.img.toDataURL('image/png')) })
      var data = { look: look === 'sphere' ? 'sphere' : 'dots', img: art.toDataURL('image/png'), camera: CAMERA, radius: RADIUS, edge: EDGE, bubble: BUBBLE / S, empty: EMPTY, icon: ICON, icons: pics,
        nodes: nodes.map(function (n) { var id = n.app && n.app.id; return { i: n.i == null ? -1 : n.i, x: n.p[0], y: n.p[1], z: n.p[2], filled: !!n.app, label: n.app ? n.app.label || '' : 'Add an app', ic: id && pics[id] ? id : '' } }) }
      nat[how === 'update' ? 'update' : 'open'](JSON.stringify(data))
    }
    var handed = false
    if (nat) {
      cv.style.display = 'none'
      ;(function wait() { if (handed) return; if (ball || sunRound) { handed = true; hand('open') } else setTimeout(wait, 50) })()
      var at = function (i) { return nodes.filter(function (n) { return n.i === i })[0] || nodes[i] }
      return {
        destroy: function () { handed = true; if (over) shut(); el.innerHTML = '' },
        tap: function (i) { var n = at(i); if (!n) return; if (n.app) open(n.app); else if (places) pick(n) },
        hold: function (i) { var n = at(i); if (!n || !places) return; if (n.app) menu(n); else pick(n) },
        setIcons: setIcons,
      }
    }
    draw()
    /* the home ball arrives turning gently to the left and settles (as AppBall.java: 0.8 rad/s, the same friction) */
    if (places && !/[?&]thumb=1/.test(location.search)) { wy = -0.8 / 1000; wx = 0; spinAt = 0; raf = requestAnimationFrame(spin) }
    return { setIcons: setIcons, destroy: function () { clearTimeout(holdT); if (raf) cancelAnimationFrame(raf); cancelAnimationFrame(glide); removeEventListener('resize', resized); el.innerHTML = '' } }
  }

  window.WatchBall = { mount: mount, preload: preload }
})()
