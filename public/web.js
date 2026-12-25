/* Watch Kit — the hosted page's stand-in for the kit's server.

   When the kit runs on your own computer (node server.mjs), the server answers this file's address with an empty
   script and none of this runs. When the kit is put on a plain web host (see build-web.mjs), there is no server:
   this file answers the same API from inside the page and keeps everything in this browser's own storage
   (localStorage, under "wkweb."). Nothing is sent anywhere.

   What works hosted: the apps and their notes, the clock's orbs, each app's saved things, the log, the wireframe,
   the briefing. What needs the kit on your own computer: the live link to a real watch (mirror and drive), and
   voice notes that last after the tab is closed. */
(function () {
  'use strict'
  window.WK_WEB = true
  var real = window.fetch.bind(window), P = 'wkweb.'
  function get(k, d) { try { var v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v) } catch (e) { return d } }
  function set(k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); return true } catch (e) { return false } }
  function answer(data, status, type) {
    return new Response(type ? data : JSON.stringify(data, null, 2), { status: status || 200, headers: { 'Content-Type': type || 'application/json' } })
  }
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
    if (path === 'state' && method === 'POST') return body.text().then(function (t) { try { state = JSON.parse(t) } catch (e) { } return answer({ ok: true }) })
    if (path === 'state') return Promise.resolve(answer(state))
    if (path === 'watches') return Promise.resolve(answer([]))
    if (path === 'drive') return Promise.resolve(answer({ ok: false, why: 'no watch is connected: the live link needs the kit running on your own computer' }, 409))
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
    try { return handle(m[1].replace(/\/$/, ''), String(init.method || 'GET').toUpperCase(), url.searchParams, body) } catch (e) { return Promise.resolve(answer({ error: String(e && e.message || e) }, 500)) }
  }
  /* no live link here: the page is told once that no watch is connected, and that is all */
  window.EventSource = function () {
    var es = this; es.readyState = 1; es.close = function () { es.readyState = 2 }
    setTimeout(function () {
      if (es.onopen) es.onopen({})
      if (es.onmessage) es.onmessage({ data: JSON.stringify({ type: 'hello', role: 'viewer', state: null, watches: [] }) })
    }, 0)
  }
})()
