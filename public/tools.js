/* Watch Kit — REMO's tools (the little REMO floating in the corner of the simulator).

   Click him and a menu opens:
     Redline         draw red over whatever is on the screen; Snap copies the picture, lines and all, to paste into the
                     chat with your agent. The lines then go and Redline turns off. Shift draws a straight line,
                     Cmd/Ctrl+Z takes one back, Enter snaps, Escape leaves.
     Apps            the panel becomes a board: every app as one watch frame. Click a frame for that app's whole
                     wireframe and a place for notes about it. The notes are kept with the app, join the agent
                     briefing, and "Copy for chat" copies that one app's wireframe and notes.
     Wireframe       outlines the labelled parts on the watch
     Privacy         what happens to what you make here
     Agent briefing  the panel becomes the briefing (see kit.js)

   Not shown on the watch itself. Needs kit.js (window.WK). */
(function () {
  'use strict'
  var WK = window.WK; if (!WK || document.body.classList.contains('on-watch')) return

  /* ---- Connect a watch: the kit opens to the Wi-Fi and shows a code that holds its address and key ---- */
  ;(function () {
    var box = document.getElementById('pairBox'), btn = document.getElementById('bPair'), out = document.getElementById('pairOut')
    if (!box) return
    if (window.WK_WEB && document.getElementById('brandHome')) document.getElementById('brandHome').href = '/'      // on a website, its own front page
    if (window.WK_WEB) {                                   // the web copy has no server to connect to: its code opens this same page on the watch
      var u = new URL('./?watch=1', location.href).href, open = false
      var draw = function () {
        btn.textContent = open ? 'Hide the code' : 'Open on a watch'; out.hidden = !open
        if (open && !out.firstChild) {
          out.innerHTML = '<div class="code">' + window.WKQR.svg(u, 300, 'L') + '</div><div class="how"><b>Scan this with the watch</b>In the REMO3000 Watch app: Settings, then Connect to a computer. Any other code scanner opens it in the watch\u2019s browser.<span id="pairApp"></span> This is the web copy: to mirror and drive a watch from your computer, <a href="https://github.com/DanVelasko/remo3000-watch" target="_blank" rel="noopener">run the kit there</a>.<code>' + WK.esc(u) + '</code></div>'
          fetch('../remo3000-watch.apk', { method: 'HEAD' }).then(function (r) { if (r.ok) document.getElementById('pairApp').innerHTML = ' No app yet? <a href="../remo3000-watch.apk">Get it for the watch</a>.' }).catch(function () { })
        }
      }
      btn.onclick = function () { open = !open; draw() }
      if (new URLSearchParams(location.search).get('connect') === '1') { open = true; setTimeout(function () { out.scrollIntoView({ block: 'center' }) }, 600) }
      draw(); return
    }
    function show(r) {
      var u = r && r.on && r.urls && r.urls[0]
      btn.textContent = r && r.on ? 'Stop connecting watches' : 'Connect a watch'
      out.hidden = !(r && r.on)
      if (!r || !r.on) return
      out.innerHTML = u ? '<div class="code">' + window.WKQR.svg(u, 300, 'L') + '</div><div class="how"><b>Scan this with the watch</b>In the REMO3000 Watch app: Settings, then Connect to a computer. Any other code scanner works too, or type the address into the watch\u2019s browser. Same Wi-Fi as this computer.<code>' + WK.esc(u) + '</code></div>'
        : '<div class="how"><b>No Wi-Fi address</b>This computer is not on a network a watch can reach. Join Wi-Fi, then try again.</div>'
    }
    function ask(body) { return fetch('api/pair', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}).then(function (r) { return r.ok ? r.json() : null }).catch(function () { return null }) }
    var state = null
    ask().then(function (r) { state = r; if (!r) box.hidden = true; else show(r) })
    btn.onclick = function () { ask({ on: !(state && state.on) }).then(function (r) { state = r; show(r) }) }
  })()
  function $(id) { return document.getElementById(id) }
  var esc = WK.esc
  var IC = {
    pencil: '<path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19z"/><path d="M14.5 6l3.5 3.5"/>',
    frames: '<rect x="3.5" y="3.5" width="7" height="7" rx="2.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="2.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="2.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="2.6"/>',
    outline: '<rect x="4" y="4" width="16" height="16" rx="5" stroke-dasharray="3 3"/><path d="M8.5 9.5h7M8.5 14.5h4"/>',
    shield: '<path d="M12 3.5l7 2.5v5.5c0 4.2-2.9 7.4-7 9-4.1-1.6-7-4.8-7-9V6z"/><path d="M9.3 12l1.9 1.9 3.6-3.8"/>',
    brief: '<path d="M6 3.5h9l3.5 3.5v13.5H6z"/><path d="M9 10h6.5M9 13.5h6.5M9 17h4"/>',
    undo: '<path d="M8 7L4 11l4 4"/><path d="M4 11h10a5 5 0 0 1 0 10h-3"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    back: '<path d="M14.5 5.5L8 12l6.5 6.5"/>', copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M5 15.5V6.5A1.5 1.5 0 0 1 6.5 5h9"/>'
  }
  function ic(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + IC[n] + '</svg>' }
  ;[].forEach.call(document.querySelectorAll('[data-ic]'), function (s) { s.innerHTML = ic(s.getAttribute('data-ic')) })

  /* ---------- the menu ---------- */
  var remo = $('remo')
  function menu(open) { remo.classList.toggle('open', open == null ? !remo.classList.contains('open') : open) }
  $('remoBtn').onclick = function (e) { e.stopPropagation(); menu() }
  document.addEventListener('pointerdown', function (e) { if (!remo.contains(e.target)) menu(false) })
  $('miRed').onclick = function () { menu(false); redline(true) }
  $('swApps').onclick = function () { var on = !$('swApps').classList.contains('on'); WK.panelMode(on ? 'apps' : ''); if (on) reveal() }
  $('swBrief').addEventListener('click', function () { if ($('swBrief').classList.contains('on')) reveal() })
  $('swWire').onclick = function () { WK.wire(); wireSync() }
  function wireSync() { $('swWire').classList.toggle('on', document.body.classList.contains('wf')) }
  new MutationObserver(wireSync).observe(document.body, { attributes: true, attributeFilter: ['class'] }); wireSync()
  function reveal() { var p = $('panel').getBoundingClientRect(); if (p.top > innerHeight - 160 || p.bottom < 160) $('panel').scrollIntoView({ behavior: 'smooth', block: 'start' }) }

  /* the hosted page: its name, and a word about what it is the first time */
  if (window.WK_WEB) {
    document.title = 'REMO3000 Watch'
    var sub = document.querySelector('.brand .sub'); if (sub) sub.firstChild.nodeValue = 'Watch '
    var live = $('pane-live'), q = live.querySelector('p.quiet'), grp = live.querySelector('.group')
    if (q) q.innerHTML = 'This is the hosted simulator. Connecting a real watch (mirroring it, driving it) needs the kit running on your own computer: <a href="https://github.com/DanVelasko/remo3000-watch" target="_blank" rel="noopener">get it on GitHub</a>.'
    if (grp) grp.style.display = 'none'
    if (!WK.store.get('webOk', false)) {
      var n = document.createElement('div'); n.className = 'notice no-snap'
      n.innerHTML = '<span><b>REMO3000 Watch is a shared, open project.</b> What you make on this page helps build programs for everyone to use. To keep your work to yourself, run it on your own computer instead. <a href="privacy.html" target="_blank" rel="noopener">Privacy</a></span><button class="btn accent">OK</button>'
      document.body.appendChild(n); n.querySelector('button').onclick = function () { WK.store.set('webOk', true); n.remove() }
    }
  }

  /* ---------- a picture of the page ----------
     The page is drawn again from its own parts: a copy of it, with its styles, is laid out inside an SVG picture and
     painted onto a canvas. Canvases in it become pictures first; an app inside the watch (its own page) is drawn the
     same way first and goes in as a picture. No screen-capture permission is needed. */
  var urls = {}
  function dataUrl(src) {
    if (/^data:/.test(src)) return Promise.resolve(src)
    if (urls[src]) return urls[src]
    return (urls[src] = fetch(src).then(function (r) { return r.blob() }).then(function (b) {
      return new Promise(function (ok) { var f = new FileReader(); f.onload = function () { ok(f.result) }; f.onerror = function () { ok('') }; f.readAsDataURL(b) })
    }).catch(function () { return '' }))
  }
  function styles(doc) {
    var out = ''
    ;[].forEach.call(doc.styleSheets, function (s) { try { [].forEach.call(s.cssRules, function (r) { out += r.cssText + '\n' }) } catch (e) { } })
    return out
  }
  function paint(doc, w, h, shots) {
    var body = doc.body.cloneNode(true), was = doc.body.querySelectorAll('*'), now = body.querySelectorAll('*'), jobs = [], drop = [], i
    for (i = 0; i < was.length; i++) (function (el, cl) {
      var tag = el.tagName
      if (tag === 'SCRIPT' || el.classList.contains('no-snap')) { drop.push(cl); return }
      if (tag === 'CANVAS') {
        var img = doc.createElement('img'); img.className = el.className; if (el.id) img.id = el.id
        img.setAttribute('style', (el.getAttribute('style') || '') + ';width:' + el.clientWidth + 'px;height:' + el.clientHeight + 'px')
        try { img.setAttribute('src', el.toDataURL()) } catch (e) { }
        cl.parentNode.replaceChild(img, cl); return
      }
      if (tag === 'IFRAME') {                                           // its own page, already drawn (below), goes in as a picture
        var cs = getComputedStyle(el), shot = shots && shots.get(el), d = doc.createElement(shot ? 'img' : 'div'); d.className = el.className
        d.setAttribute('style', 'display:block;border:0;background:#000;position:' + cs.position + ';left:' + cs.left + ';top:' + cs.top + ';width:' + el.clientWidth + 'px;height:' + el.clientHeight +
          'px;transform:' + cs.transform + ';transform-origin:' + cs.transformOrigin)
        if (shot) d.setAttribute('src', shot)
        cl.parentNode.replaceChild(d, cl); return
      }
      if (tag === 'IMG') { var s = el.currentSrc || el.src; if (s) jobs.push(dataUrl(s).then(function (u) { cl.setAttribute('src', u) })) }
      if (tag === 'TEXTAREA') cl.textContent = el.value
      if (tag === 'INPUT') cl.setAttribute('value', el.value)
      if (el.scrollTop > 0 && el.firstElementChild && cl.firstElementChild)
        cl.firstElementChild.style.marginTop = (parseFloat(getComputedStyle(el.firstElementChild).marginTop) - el.scrollTop) + 'px'
    })(was[i], now[i])
    drop.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n) })
    var st = doc.createElement('style'); st.textContent = styles(doc); body.insertBefore(st, body.firstChild)
    body.style.cssText += ';margin:0;width:' + w + 'px;height:' + h + 'px;overflow:hidden'
    return Promise.all(jobs).then(function () {
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '"><foreignObject x="0" y="0" width="' + w + '" height="' + h + '">' +
        new XMLSerializer().serializeToString(body) + '</foreignObject></svg>'
      return new Promise(function (ok, no) {
        var im = new Image(); im.onload = function () { ok(im) }; im.onerror = function () { no(new Error('the picture could not be drawn')) }
        im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
      })
    })
  }
  /* the whole window as a canvas, k pixels to the point */
  function picture() {
    var W = innerWidth, H = innerHeight, k = Math.min(2, window.devicePixelRatio || 1)
    var c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k)
    var g = c.getContext('2d'); g.scale(k, k)
    var frames = [].filter.call(document.querySelectorAll('iframe'), function (f) {
      var r = f.getBoundingClientRect(); if (r.width < 4 || r.right < 0 || r.bottom < 0 || r.left > W || r.top > H) return false
      for (var p = f; p && p !== document.body; p = p.parentElement) { var cs = getComputedStyle(p); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false }
      try { return !!(f.contentDocument && f.contentDocument.body && f.contentDocument.body.childNodes.length) } catch (e) { return false }
    })
    var shots = new Map()
    return frames.reduce(function (p, f) {
      return p.then(function () { return paint(f.contentDocument, f.clientWidth, f.clientHeight) }).then(function (fi) {
        var fc = document.createElement('canvas'); fc.width = Math.round(f.clientWidth * k); fc.height = Math.round(f.clientHeight * k)
        fc.getContext('2d').drawImage(fi, 0, 0, fc.width, fc.height); shots.set(f, fc.toDataURL())
      }).catch(function () { })
    }, Promise.resolve()).then(function () { return paint(document, W, H, shots) }).then(function (im) {
      g.fillStyle = '#0a0c10'; g.fillRect(0, 0, W, H); g.drawImage(im, 0, 0, W, H)
      return { canvas: c, k: k }
    })
  }

  /* ---------- Redline ---------- */
  var RED = '#e5261f', red = { on: false, cv: null, bar: null, S: [], cur: null }
  function ink(g, P, w) {
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = RED; g.lineWidth = w
    if (P.length === 1) { g.beginPath(); g.arc(P[0][0], P[0][1], w, 0, 7); g.fill(); return }
    g.beginPath(); g.moveTo(P[0][0], P[0][1])
    for (var i = 1; i < P.length - 1; i++) g.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2)
    var e = P[P.length - 1]; g.lineTo(e[0], e[1]); g.stroke()
  }
  function redDraw() {
    var cv = red.cv, k = Math.min(2, window.devicePixelRatio || 1), w = Math.round(innerWidth * k), h = Math.round(innerHeight * k)
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h }
    var g = cv.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight)
    red.S.forEach(function (P) { ink(g, P, 3.5) })
  }
  function redMake() {
    var cv = red.cv = document.createElement('canvas'); cv.className = 'red-cv no-snap'; document.body.appendChild(cv)
    var bar = red.bar = document.createElement('div'); bar.className = 'red-bar no-snap'; document.body.appendChild(bar)
    bar.innerHTML = '<i></i><b title="Hold Shift for a straight line">Redline</b><button data-rl="undo" title="Take back the last line (Cmd/Ctrl+Z)">' + ic('undo') + '</button>' +
      '<button data-rl="clear" title="Clear the lines">Clear</button><button data-rl="snap" class="snap" title="Copy the picture, lines and all (Enter)">Snap</button><button data-rl="off" title="Leave Redline (Esc)">' + ic('x') + '</button>'
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-rl]'), k = b && b.getAttribute('data-rl')
      if (k === 'undo') { red.S.pop(); redDraw() } else if (k === 'clear') { red.S = []; redDraw() } else if (k === 'snap') snap(); else if (k === 'off') redline(false)
    })
    cv.addEventListener('pointerdown', function (e) {
      e.preventDefault(); if (e.button > 0 || red.cur) return
      try { cv.setPointerCapture(e.pointerId) } catch (er) { }
      red.cur = { id: e.pointerId, P: [[e.clientX, e.clientY]], all: [[e.clientX, e.clientY]] }; red.S.push(red.cur.P); redDraw()
    })
    cv.addEventListener('pointermove', function (e) {
      var c = red.cur; if (!c || e.pointerId !== c.id) return
      var L = e.getCoalescedEvents ? e.getCoalescedEvents() : []
      ;(L.length ? L : [e]).forEach(function (q) { var p = c.all[c.all.length - 1]; if (Math.hypot(q.clientX - p[0], q.clientY - p[1]) > 1.5) c.all.push([q.clientX, q.clientY]) })
      redHold(e.shiftKey); redDraw()
    })
    ;['pointerup', 'pointercancel'].forEach(function (k) { cv.addEventListener(k, function (e) { if (red.cur && e.pointerId === red.cur.id) { red.cur = null; redDraw() } }) })
    cv.addEventListener('wheel', function (e) { e.preventDefault() }, { passive: false }); cv.addEventListener('contextmenu', function (e) { e.preventDefault() })
    addEventListener('resize', function () { if (red.on) { red.S = []; red.cur = null; redDraw() } })       // what is under the lines has moved
    addEventListener('keydown', function (e) {
      if (!red.on) return
      if (e.key === 'Shift' && red.cur) { redHold(true); redDraw(); return }
      var z = (e.metaKey || e.ctrlKey) && String(e.key).toLowerCase() === 'z'
      if (e.key === 'Escape') redline(false); else if (e.key === 'Enter') snap(); else if (z) { red.S.pop(); redDraw() } else return
      e.preventDefault(); e.stopImmediatePropagation()
    }, true)
    addEventListener('keyup', function (e) { if (red.on && e.key === 'Shift' && red.cur) { redHold(false); redDraw() } }, true)
  }
  /* Shift: straight from where the line began to where the pointer is */
  function redHold(shift) { var c = red.cur; if (!c) return; var P = shift ? [c.all[0], c.all[c.all.length - 1]] : c.all; red.S[red.S.length - 1] = c.P = P.slice() }
  function redline(v) {
    if (!red.cv) redMake(); if (v === red.on) return
    red.on = v; red.S = []; red.cur = null; document.body.classList.toggle('redlining', v); redDraw()
    if (v) try { if (document.activeElement) document.activeElement.blur() } catch (e) { }
    WK.log('redline', v ? 'on' : 'off')
  }
  /* what goes in the picture: the watch, anything a line touches, and the panel when a line is on it */
  function frame() {
    var d = document.querySelector('.device').getBoundingClientRect(), x0 = d.left - 28, y0 = d.top - 28, x1 = d.right + 28, y1 = d.bottom + 28
    var p = $('panel').getBoundingClientRect(), onPanel = false
    red.S.forEach(function (P) { P.forEach(function (q) {
      x0 = Math.min(x0, q[0] - 16); y0 = Math.min(y0, q[1] - 16); x1 = Math.max(x1, q[0] + 16); y1 = Math.max(y1, q[1] + 16)
      if (q[0] >= p.left && q[0] <= p.right && q[1] >= p.top && q[1] <= p.bottom) onPanel = true
    }) })
    if (onPanel) { x0 = Math.min(x0, p.left - 12); y0 = Math.min(y0, p.top - 12); x1 = Math.max(x1, p.right + 12); y1 = Math.max(y1, p.bottom + 12) }
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(innerWidth, x1); y1 = Math.min(innerHeight, y1)
    return [x0, y0, x1 - x0, y1 - y0]
  }
  function snap() {
    if (!red.on) return
    var S = red.S.slice(), f = frame(), fl = document.createElement('div'); fl.className = 'red-flash no-snap'; document.body.appendChild(fl); setTimeout(function () { fl.remove() }, 380)
    var made = picture().then(function (pic) {
      var k = pic.k, o = document.createElement('canvas'); o.width = Math.max(1, Math.round(f[2] * k)); o.height = Math.max(1, Math.round(f[3] * k))
      var g = o.getContext('2d'); g.drawImage(pic.canvas, -Math.round(f[0] * k), -Math.round(f[1] * k))
      g.setTransform(k, 0, 0, k, -f[0] * k, -f[1] * k); S.forEach(function (P) { ink(g, P, 3.5) })
      return new Promise(function (ok, no) { o.toBlob(function (b) { b ? ok(b) : no(new Error('no picture')) }, 'image/png') })
    })
    redline(false)
    var copied = null
    try { if (navigator.clipboard && window.ClipboardItem) copied = navigator.clipboard.write([new ClipboardItem({ 'image/png': made })]) } catch (e) { }
    if (!copied) copied = made.then(function () { throw new Error('no clipboard') })
    copied.catch(function () { })
    made.then(function (blob) {
      copied.then(function () { card(blob, true) }, function () { card(blob, false) })
      WK.log('redline', 'snap', { lines: S.length, bytes: blob.size })
    }, function () { WK.toast('The picture could not be taken') })
    return made
  }
  /* the little card by REMO after a snap: the picture, and whether it is on the clipboard */
  var cardT = 0
  function card(blob, copied) {
    var old = document.querySelector('.snap-card'); if (old) old.remove()
    var url = URL.createObjectURL(blob), c = document.createElement('div'); c.className = 'snap-card no-snap'
    c.innerHTML = '<img alt="" src="' + url + '"><div><b>' + (copied ? 'Copied' : 'Picture ready') + '</b><small>' + (copied ? 'Paste it into your chat' : 'This browser didn\u2019t allow the copy. Save it instead') +
      '</small><a class="btn" download="redline.png" href="' + url + '">Save</a></div>'
    document.body.appendChild(c); clearTimeout(cardT); cardT = setTimeout(function () { c.remove(); URL.revokeObjectURL(url) }, copied ? 7000 : 20000)
  }

  /* ---------- the apps board ---------- */
  var one = null, saveT = 0
  function shown(a) { return a.built || a.name || a.note || a.wire || (a.voice && a.voice.length) }
  function frameHtml(a, px) {
    var s = px / 360
    return '<div class="frame" style="width:' + px + 'px;height:' + px + 'px">' + (a.built
      ? '<iframe tabindex="-1" title="' + esc(a.name || a.id) + '" src="apps/' + a.id + '/index.html" style="transform:scale(' + s.toFixed(4) + ')"></iframe>'
      : '<div class="unbuilt"><b>' + esc(a.name || 'New app') + '</b><small>Not built yet</small></div>') + '<div class="over"></div></div>'
  }
  function boardList() {
    one = null; $('board').classList.remove('one')
    var list = WK.apps().filter(shown)
    $('boardList').innerHTML = '<div class="board-head"><b>Apps</b><small>' + list.length + ' on the watch \u00b7 click one for its wireframe</small></div><div class="grid">' +
      list.map(function (a) { return '<button class="tile" data-app="' + a.id + '">' + frameHtml(a, 98) + '<span>' + esc(a.name || a.id) + '</span>' + (a.wire ? '<i title="Has notes"></i>' : '') + '</button>' }).join('') + '</div>' +
      (list.length ? '' : '<p class="quiet">No apps yet. Tap a ball on the watch and say what it should be.</p>')
    ;[].forEach.call($('boardList').querySelectorAll('.tile'), function (t) { t.onclick = function () { boardOne(t.getAttribute('data-app')) } })
  }
  /* the labelled parts of an app's page, for its wireframe */
  function parts(doc) {
    var out = [], took = [], els = doc.querySelectorAll('[data-wf], button, input, textarea, select, canvas, a, .title, .big, .row, .pill, .heard, h1, h2, h3, p')
    for (var i = 0; i < els.length; i++) {
      var el = els[i]; if (took.some(function (t) { return t !== el && t.contains(el) })) continue
      var r = el.getBoundingClientRect(), cs = doc.defaultView.getComputedStyle(el)
      if (r.width < 3 || r.height < 3 || r.right < 1 || r.bottom < 1 || r.left > 359 || r.top > 359 || cs.display === 'none' || cs.visibility === 'hidden') continue
      var tag = el.tagName, txt = (el.getAttribute('data-wf') || el.getAttribute('placeholder') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30)
      var kind = el.hasAttribute('data-wf') ? '' : /BUTTON|A/.test(tag) || el.classList.contains('row') || el.classList.contains('pill') ? 'button' : /INPUT|TEXTAREA|SELECT/.test(tag) ? 'field' : tag === 'CANVAS' ? 'canvas' : 'text'
      if (kind === 'button' || kind === 'field') took.push(el)
      out.push({ label: (kind ? kind + (txt ? ': ' : '') : '') + txt, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) })
    }
    return out
  }
  function wireText(a, P) {
    return 'App: ' + (a.name || a.id) + ' (' + (a.built ? 'apps/' + a.id + '/index.html' : 'not built yet, id ' + a.id) + ')\n' +
      (a.note ? 'What it should be: ' + a.note.trim() + '\n' : '') +
      (P && P.length ? '\nWireframe (360 \u00d7 360 screen; x,y then width\u00d7height):\n' + P.map(function (p) { return '- ' + p.label + '  ' + p.x + ',' + p.y + '  ' + p.w + '\u00d7' + p.h }).join('\n') + '\n' : '') +
      '\nNotes on this wireframe:\n' + ((a.wire || '').trim() || '(none yet)') + '\n'
  }
  function boardOne(id) {
    var a = WK.apps().filter(function (x) { return x.id === id })[0]; if (!a) return boardList()
    one = { app: a, parts: [] }; $('board').classList.add('one')
    $('boardOne').innerHTML = '<div class="board-head"><button class="iconbtn" id="bBack" aria-label="Back to all apps">' + ic('back') + '</button><div><b>' + esc(a.name || a.id) + '</b><small>' +
      (a.built ? 'apps/' + esc(a.id) + '/index.html' : 'Not built yet') + '</small></div></div>' +
      '<div class="one-top">' + frameHtml(a, 196) + '<div class="partlist" id="partList">' + (a.built ? 'Reading the screen\u2026' : 'Its wireframe appears here once your agent has built it.') + '</div></div>' +
      (a.note ? '<p class="quiet asked"><b>Asked for:</b> ' + esc(a.note) + '</p>' : '') +
      '<textarea id="wireNote" placeholder="Notes on this wireframe: what should change, and what should it do?">' + esc(a.wire || '') + '</textarea>' +
      '<div class="btnrow"><button class="btn accent" id="bCopyOne">' + ic('copy') + 'Copy for chat</button><button class="btn" id="bOpenOne">' + (a.built ? 'Open on the watch' : 'Open its note') + '</button><span class="saved" id="wireSaved"></span></div>'
    $('bBack').onclick = function () { saveNow(); boardList() }
    var fr = $('boardOne').querySelector('iframe'), over = $('boardOne').querySelector('.over')
    if (fr) fr.onload = function () { setTimeout(function () {
      if (!one || one.app !== a) return
      try { one.parts = parts(fr.contentDocument) } catch (e) { one.parts = [] }
      var s = 196 / 360
      over.innerHTML = one.parts.map(function (p, i) { return '<i style="left:' + (p.x * s).toFixed(1) + 'px;top:' + (p.y * s).toFixed(1) + 'px;width:' + (p.w * s).toFixed(1) + 'px;height:' + (p.h * s).toFixed(1) + 'px"><u>' + (i + 1) + '</u></i>' }).join('')
      $('partList').innerHTML = one.parts.map(function (p, i) { return '<div><u>' + (i + 1) + '</u>' + esc(p.label || 'part') + '</div>' }).join('') || 'Nothing labelled on this screen.'
    }, 450) }
    $('wireNote').oninput = function () { a.wire = $('wireNote').value; $('wireSaved').textContent = ''; clearTimeout(saveT); saveT = setTimeout(saveNow, 700) }
    $('bCopyOne').onclick = function () {
      saveNow(); var t = wireText(a, one.parts)
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { $('wireSaved').textContent = 'Copied. Paste it into your chat' }, function () { $('wireSaved').textContent = 'This browser didn\u2019t allow the copy' })
    }
    $('bOpenOne').onclick = function () { WK.open(a) }
  }
  function saveNow() {
    clearTimeout(saveT); if (!one) return
    var a = one.app, el = $('wireNote'); if (!el || el.value === one.sent) return
    one.sent = el.value
    WK.api('PUT', 'api/apps/' + a.id, { wire: el.value }).then(function () { if ($('wireSaved')) $('wireSaved').textContent = 'Saved'; WK.fresh(); WK.loadApps() }).catch(function () { if ($('wireSaved')) $('wireSaved').textContent = 'Not saved' })
  }
  window.WKTools = {
    board: function (on) { if (on) { if (!one) boardList() } else { saveNow(); one = null; $('boardList').innerHTML = ''; $('boardOne').innerHTML = '' } },
    changed: function () { if ($('panel').classList.contains('appsboard') && !one) boardList() },
    redline: redline, snap: snap, picture: picture, text: wireText
  }
  if ($('panel').classList.contains('appsboard')) boardList()
})()
