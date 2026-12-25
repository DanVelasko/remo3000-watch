/* Watch Kit — the hosted page's stand-in for the kit's server.

   When the kit runs on your own computer (node server.mjs), the server answers this file's address with an empty
   script and none of this runs. When the kit is put on a plain web host (see build-web.mjs), there is no server:
   this file answers the same API from inside the page and keeps everything in this browser's own storage
   (localStorage, under "wkweb."). With an account (live.js), what you make is also kept there and follows you.

   What works hosted: the apps and their notes, the clock's orbs, each app's saved things, the log, the wireframe,
   the briefing, and once a watch has scanned the page's code, the live link to it (mirror and drive). What needs the
   kit on your own computer: voice notes that last after the tab is closed. */
(function () {
  'use strict'
  window.WK_WEB = true
  var real = window.fetch.bind(window), P = 'wkweb.'
  function get(k, d) { try { var v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v) } catch (e) { return d } }
  function set(k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); return true } catch (e) { return false } }
  function answer(data, status, type) {
    return new Response(type ? data : JSON.stringify(data, null, 2), { status: status || 200, headers: { 'Content-Type': type || 'application/json' } })
  }
  var L = window.WKLive && window.WKLive.here !== undefined ? window.WKLive : null
  var layout = null, state = null, sounds = {}, manifest = null
  function starters() {
    if (manifest) return Promise.resolve(manifest)
    return real('apps.json', { cache: 'no-store' }).then(function (r) { return r.json() }).then(function (m) { manifest = Array.isArray(m) ? m : []; return manifest }, function () { manifest = []; return manifest })
  }
  /* the apps: the starter apps the page shipped with, then blank ones, then whatever was added here */
  function apps() {
    return starters().then(function (m) {
      var list = get('apps', null), fresh = !list, changed = fresh; if (fresh) list = []
      m.forEach(function (s) { if (!list.some(function (a) { return a.id === s.id })) { list.push({ id: s.id, name: s.name, note: s.note || '', voice: [], updated: null }); changed = true } })
      if (fresh) for (var i = 1; i <= 14; i++) list.push({ id: 'app' + i, name: '', note: '', voice: [], updated: null })
      if (changed) set('apps', list)
      return list
    })
  }
  function withBuilt(list) {
    return list.map(function (a) {
      var s = (manifest || []).filter(function (x) { return x.id === a.id })[0], o = {}; for (var k in a) o[k] = a[k]
      o.built = !!s; o.icon = !!(s && s.icon); return o
    })
  }
  function addLog(e) {
    var ev = { t: Date.now() }; for (var k in e) ev[k] = e[k]
    var l = get('log', []); l.push(ev); if (l.length > 300) l = l.slice(-300); set('log', l); return ev
  }
  function asked(list) {
    var rows = list.map(function (a) { var o = {}; for (var k in a) o[k] = a[k]; if (/^Starter app\./.test(o.note || '')) o.note = ''; return o }).filter(function (a) { return a.note || a.wire }).map(function (a) {
      return '### ' + (a.name || a.id) + ' (`apps/' + a.id + '/index.html`)\n\n' + (a.note ? '- What it should be: ' + a.note.replace(/\s*\n\s*/g, ' ') + '\n' : '') +
        (a.wire ? '- Notes on its wireframe: ' + a.wire.replace(/\s*\n\s*/g, ' ') + '\n' : '')
    })
    return rows.length ? '\n\n---\n\n# What the person asked for\n\n' + rows.join('\n') : ''
  }

  function handle(path, method, query, body) {
    var m
    if (path === 'apps' && method === 'GET') return apps().then(function (l) { return answer(withBuilt(l)) })
    if (path === 'apps' && method === 'POST') return apps().then(function (l) {
      var n = 1; while (l.some(function (a) { return a.id === 'app' + n })) n++
      var a = { id: 'app' + n, name: '', note: '', voice: [], updated: Date.now() }; l.push(a); set('apps', l); addLog({ kind: 'app', what: 'added', app: a.id }); return answer(a)
    })
    if ((m = path.match(/^apps\/([a-z0-9-]+)$/)) && method === 'PUT') return Promise.all([apps(), body.text()]).then(function (r) {
      var a = r[0].filter(function (x) { return x.id === m[1] })[0]; if (!a) return answer({ error: 'no such app' }, 404)
      var j = {}; try { j = JSON.parse(r[1] || '{}') } catch (e) { }
      if (typeof j.name === 'string') a.name = j.name.slice(0, 60)
      if (typeof j.note === 'string') a.note = j.note.slice(0, 20000)
      if (typeof j.wire === 'string') a.wire = j.wire.slice(0, 20000)
      if (typeof j.hidden === 'boolean') a.hidden = j.hidden
      a.updated = Date.now(); set('apps', r[0]); addLog({ kind: 'note', what: 'saved', app: a.id, name: a.name, note: a.note }); return answer(a)
    })
    if ((m = path.match(/^apps\/([a-z0-9-]+)\/voice$/)) && method === 'POST') return Promise.all([apps(), body.blob()]).then(function (r) {
      var a = r[0].filter(function (x) { return x.id === m[1] })[0]; if (!a) return answer({ error: 'no such app' }, 404)
      var url = URL.createObjectURL(r[1])                                 // kept for this tab only: there is nowhere to put the recording
      a.voice.push({ file: url, bytes: r[1].size, at: Date.now(), transcript: null, here: true }); a.updated = Date.now()
      addLog({ kind: 'voice', what: 'recorded', app: a.id, bytes: r[1].size }); sounds[a.id] = a.voice.slice(); return answer(a)
    })
    if (path === 'home' && method === 'GET') return Promise.resolve(answer(get('home', { slots: [null, null, null, null, null, null, null, null, null, null, null, null] })))
    if (path === 'home' && method === 'PUT') return body.text().then(function (t) {
      var j = {}; try { j = JSON.parse(t || '{}') } catch (e) { }
      var slots = []; for (var i = 0; i < 12; i++) slots.push(/^[a-z0-9-]{1,40}$/.test((j.slots || [])[i] || '') ? j.slots[i] : null)
      set('home', { slots: slots }); return answer({ slots: slots })
    })
    if ((m = path.match(/^store\/([a-z0-9-]+)$/)) && method === 'GET') return Promise.resolve(answer(get('store.' + m[1], {})))
    if (m && method === 'PUT') return body.text().then(function (t) {
      var j = null; try { j = JSON.parse(t || '{}') } catch (e) { }
      if (!j || typeof j !== 'object' || Array.isArray(j)) return answer({ error: 'send one JSON object' }, 400)
      return set('store.' + m[1], j) ? answer({ ok: true }) : answer({ error: 'this browser\u2019s storage is full' }, 507)
    })
    if (path === 'log' && method === 'GET') { var after = +(query.get('after') || 0), lim = +(query.get('limit') || 200); return Promise.resolve(answer(get('log', []).filter(function (e) { return e.t > after }).slice(-lim))) }
    if (path === 'log' && method === 'POST') return body.text().then(function (t) { var j = {}; try { j = JSON.parse(t || '{}') } catch (e) { } if (!j.from) j.from = 'watch'; return answer(addLog(j)) })
    if (path === 'log/clear') { set('log', []); return Promise.resolve(answer({ ok: true })) }
    if (path === 'layout' && method === 'POST') return body.text().then(function (t) { try { layout = JSON.parse(t) } catch (e) { } return answer({ ok: true }) })
    if (path === 'layout') return Promise.resolve(answer(layout))
    if (L && L.me.linked && (path === 'state' || path === 'drive' || path === 'drive/done')) return (method === 'POST' ? body.text() : Promise.resolve(null)).then(function (t) {
      return L.call(path, t == null ? undefined : JSON.parse(t || '{}')).then(function (j) { return answer(j) }, function (e) { return answer(e.answer && 'ok' in e.answer ? e.answer : { ok: false, why: e.message }, e.status || 503) })
    })
    if (path === 'watches' && L && L.me.linked) return Promise.resolve(answer(L.me.watches))
    if (path === 'state' && method === 'POST') return body.text().then(function (t) { try { state = JSON.parse(t) } catch (e) { } return answer({ ok: true }) })
    if (path === 'state') return Promise.resolve(answer(state))
    if (path === 'watches') return Promise.resolve(answer([]))
    if (path === 'drive') return Promise.resolve(answer({ ok: false, why: 'no watch is connected: scan the code on the REMO Watch page with it' }, 409))
    if (path === 'drive/done') return Promise.resolve(answer({ ok: true }))
    if (path === 'briefing') return Promise.all([real('briefing.md', { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : '' }, function () { return '' }), apps()]).then(function (r) {
      return answer(r[0] + asked(r[1]), 200, 'text/markdown; charset=utf-8')
    })
    if (path === 'ping') return real('apps.json?' + Math.random(), { cache: 'no-store' }).then(function () { return answer({ t: Date.now() }) })
    if (path === 'speed') return real('logo.png?' + Math.random(), { cache: 'no-store' })       // a real download, so the speed is real
    return Promise.resolve(answer({ error: 'not found' }, 404))
  }

  window.fetch = function (input, init) {
    var url; try { url = new URL(typeof input === 'string' ? input : input.url, location.href) } catch (e) { return real(input, init) }
    var m = url.origin === location.origin && url.pathname.match(/\/api\/(.*)$/)
    if (!m) return real(input, init)
    init = init || {}
    var b = init.body, body = {
      text: function () { return b == null ? Promise.resolve('') : typeof b === 'string' ? Promise.resolve(b) : new Response(b).text() },
      blob: function () { return b instanceof Blob ? Promise.resolve(b) : new Response(b == null ? '' : b).blob() }
    }
    try { var made = handle(m[1].replace(/\/$/, ''), String(init.method || 'GET').toUpperCase(), url.searchParams, body); if (init.method && init.method !== 'GET') made.then(syncSoon, function () { }); return made } catch (e) { return Promise.resolve(answer({ error: String(e && e.message || e) }, 500)) }
  }
  /* ---- the account: what is made here, one item at a time (an app, the clock's apps, the ball's places, an app's
     saved things). Each item's newest change wins. "synced" is what the account and this browser last agreed on. ---- */
  function kitGet(k) { try { return JSON.parse(localStorage.getItem('wk.' + k)) } catch (e) { return null } }
  function blank(a) { return !a.name && !a.note && !a.wire && !a.hidden }
  function starter(a) { return (manifest || []).some(function (s) { return s.id === a.id && s.name === a.name && (s.note || '') === (a.note || '') && !a.wire && !a.hidden }) }
  function pack() {
    var o = {}, h = get('home', null), places = kitGet('ballPlaces'), i
    ;(get('apps', null) || []).forEach(function (a) { if (!blank(a) && !starter(a)) o['app.' + a.id] = { name: a.name || '', note: a.note || '', wire: a.wire || '', hidden: !!a.hidden } })
    if (h && (h.slots || []).some(Boolean)) o.home = { slots: h.slots }
    if (places && Object.keys(places).length) o.ball = { places: places, gone: kitGet('ballGone') || [] }
    for (i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf(P + 'store.') === 0) { var v = get(k.slice(P.length), null); if (v && Object.keys(v).length) o[k.slice(P.length)] = v } }
    return o
  }
  function put(k, v, at) {                                                 // an item from elsewhere, into this browser
    if (k === 'home') return set('home', { slots: v.slots || [] })
    if (k === 'ball') { try { localStorage.setItem('wk.ballPlaces', JSON.stringify(v.places || {})); localStorage.setItem('wk.ballGone', JSON.stringify(v.gone || [])) } catch (e) { } return }
    if (k.indexOf('store.') === 0) return set(k, v)
    var id = k.slice(4), list = get('apps', []), a = list.filter(function (x) { return x.id === id })[0]
    if (!a) { a = { id: id, voice: [] }; list.push(a) }
    var born = !v.name && !v.note && !v.wire && !v.hidden && (manifest || []).filter(function (s) { return s.id === id })[0]; if (born) v = { name: born.name, note: born.note }      // a starter app put back as it came
    a.name = String(v.name || ''); a.note = String(v.note || ''); a.wire = String(v.wire || ''); a.hidden = !!v.hidden; a.updated = at || Date.now(); set('apps', list)
  }
  function both(a, b) {                                                    // two copies of an app's saved things, from before they knew of each other
    var o = {}, k; for (k in a) o[k] = a[k]
    for (k in b) if (Array.isArray(a[k]) && Array.isArray(b[k])) { var seen = b[k].map(function (x) { return JSON.stringify(x) }); o[k] = b[k].concat(a[k].filter(function (x) { return seen.indexOf(JSON.stringify(x)) < 0 })) } else o[k] = b[k]
    return o
  }
  /* items made somewhere else join the ones here; where both have something, neither is lost */
  function join(items, theirsWin) {
    var mine = pack(), taken = {}
    ;(get('apps', []) || []).forEach(function (a) { taken[a.id] = 1 }); Object.keys(items).forEach(function (k) { if (k.indexOf('app.') === 0) taken[k.slice(4)] = 1 })
    Object.keys(items).forEach(function (k) {
      var v = items[k].v, at = items[k].at
      if (!v || typeof v !== 'object') return
      if (!(k in mine) || JSON.stringify(mine[k]) === JSON.stringify(v)) return put(k, v, at)
      if (k.indexOf('store.') === 0) return put(k, theirsWin ? both(mine[k], v) : both(v, mine[k]), at)
      if (k.indexOf('app.') !== 0) { if (theirsWin) put(k, v, at); return }
      var n = 1; while (taken['app' + n]) n++; taken['app' + n] = 1
      if (theirsWin) { put('app.app' + n, mine[k]); put(k, v, at) } else put('app.app' + n, v, at)
    })
  }
  var syncT = 0, pushing = false, joined = false, esNow = null, trouble = ''
  function toKit(m) { if (esNow && esNow.onmessage) esNow.onmessage({ data: JSON.stringify(m) }) }
  function syncSoon() { clearTimeout(syncT); syncT = setTimeout(push, 700) }
  function push() {
    if (!L || !L.me.name || !joined || pushing) return Promise.resolve()
    var now = pack(), synced = get('synced', {}), t = Date.now(), sent = [], old = {}
    Object.keys(now).forEach(function (k) { if (JSON.stringify(now[k]) !== synced[k]) sent.push({ k: k, v: now[k], at: t }) })
    Object.keys(synced).forEach(function (k) { if (!(k in now) && synced[k] !== '{}') { var e = k.indexOf('app.') === 0 ? { name: '', note: '', wire: '', hidden: false } : k === 'home' ? { slots: [] } : k === 'ball' ? { places: {}, gone: [] } : {}; if (JSON.stringify(e) !== synced[k]) sent.push({ k: k, v: e, at: t }) } })
    if (!sent.length) return Promise.resolve()
    pushing = true
    return L.call('items', { items: sent, by: L.id }).then(function () {
      var s = get('synced', {}); sent.forEach(function (i) { s[i.k] = JSON.stringify(i.v) }); set('synced', s); pushing = false; trouble = ''
    }, function (e) { pushing = false; if (trouble !== e.message) { trouble = e.message; toKit({ type: 'say', text: e.message }) } if (e.status !== 413) { clearTimeout(syncT); syncT = setTimeout(push, 15000) } throw e })
  }
  function take(items) {                                                   // news from the account
    var now = pack(), synced = get('synced', {}), any = false
    Object.keys(items).forEach(function (k) {
      var j = JSON.stringify(items[k].v); if (synced[k] === j) return
      if (k in now && JSON.stringify(now[k]) !== synced[k] && JSON.stringify(now[k]) !== j) return       // changed here since: this one is newer, and goes up
      put(k, items[k].v, items[k].at); synced[k] = j; any = true
    })
    set('synced', synced); if (any) { toKit({ type: 'apps' }); var h = get('home', null); if (h) toKit({ type: 'home', slots: h.slots }) }
  }
  function forget() { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(P) === 0 || k === 'wk.ballPlaces' || k === 'wk.ballGone') localStorage.removeItem(k) }) }
  function begin() {                                                       // logged in: bring the two together
    joined = false; if (!L || !L.me.name) return Promise.resolve()
    var name = L.me.name
    return Promise.all([L.call('items'), apps()]).then(function (r) {
      if (L.me.name !== name) return
      var items = r[0].items || {}, was = get('acct', null)
      if (was === name) take(items)
      else { if (was) { forget(); apps() } else join(items, true); var s = {}; Object.keys(items).forEach(function (k) { s[k] = JSON.stringify(items[k].v) }); if (was) Object.keys(items).forEach(function (k) { put(k, items[k].v, items[k].at) }); set('synced', s); set('acct', name); toKit({ type: 'apps' }); var h = get('home', null); if (h) toKit({ type: 'home', slots: h.slots }) }
      joined = true; return push()
    }).catch(function () { if (!joined) setTimeout(begin, 10000) })
  }
  window.WKSync = {
    pack: function () { var o = pack(), r = {}; for (var k in o) r[k] = { v: o[k] }; return r },
    /* log out: what is here has to be safely in the account first, because it leaves this browser */
    leave: function () {
      return push().then(function () { return true }, function () { return confirm('Your last changes could not be saved to your account. Log out anyway and lose them?') }).then(function (ok) {
        if (!ok) return false
        joined = false; return L.logout().then(function () { forget(); setTimeout(function () { location.reload() }, 50); return true })
      })
    }
  }
  if (L) {
    /* what was made in the kit inside the watch comes along, once, the apps asked for there included (so kit.js need not hand those over again) */
    var came = ''; try { var A = window.WatchKitApp; came = A && A.carry && A.carry() || ''; if (came) { came = JSON.parse(came); if (A.clearWishes) A.clearWishes() } } catch (e) { came = '' }
    var carried = came ? apps().then(function () { join(came, false); toKit({ type: 'apps' }) }) : Promise.resolve()
    carried.catch(function () { }).then(function () { return L.ready }).catch(function () { }).then(begin).then(function () { L.on(function (m) { if (m.type === 'me') begin() }) })
    L.on(function (m) { if (m.type === 'items' && m.by !== L.id && joined) take(m.items || {}) })
    setInterval(function () { if (!document.hidden) push().catch(function () { }) }, 5000)
    addEventListener('visibilitychange', function () { if (document.hidden) push().catch(function () { }); else if (L.here) L.look().then(function () { if (L.me.name && joined) L.call('items').then(function (r) { take(r.items || {}) }, function () { }) }) })
  }
  /* the live link: the real one once a watch is linked; until then the page is told once that no watch is connected */
  window.EventSource = function (url) {
    var me = this, q = new URL(url, location.href).searchParams, gone = false; esNow = me; me.readyState = 1; me.close = function () { me.readyState = 2; gone = true }
    function hello() { if (gone) return; if (me.onopen) me.onopen({}); if (me.onmessage) me.onmessage({ data: JSON.stringify({ type: 'hello', role: 'viewer', state: null, watches: [] }) }) }
    if (!L) { setTimeout(hello, 0); return }
    L.on(function (m) { if (gone) return; if (m.type === 'open') { if (me.onopen) me.onopen({}) } else if (m.type === 'closed') { if (me.onerror) me.onerror({}) } else if (m.type === 'me') { if (!L.me.linked) hello(); if (me.onmessage) me.onmessage({ data: '{"type":"linked"}' }) } else if (/^(hello|watches|state|drive|claimed)$/.test(m.type) && me.onmessage) me.onmessage({ data: JSON.stringify(m) }) })
    L.ready.then(function () { if (gone) return; if (!L.me.linked) hello(); L.listen(q.get('role') || 'viewer', q.get('drive') === '1'); if (L.scanned || L.scanFailed) { me.onmessage && me.onmessage({ data: JSON.stringify({ type: 'scanned', ok: !!L.scanned, why: L.scanFailed || '' }) }); L.scanned = false; L.scanFailed = '' } })
  }
})()
