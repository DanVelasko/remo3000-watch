/* Watch Kit — accounts and the live link on the hosted page (remo3000.com). window.WKLive.

   A computer shows a QR code (code), the watch scans it (claim), and the two are linked: the watch can then be
   mirrored and driven. An account (signup, login) keeps what you make and brings it to every screen you log in on.
   The sign-in is a cookie this script cannot read. On your own computer (node server.mjs) and inside the watch app
   there is no such server, and none of this runs: WKLive.here is false. */
(function () {
  'use strict'
  var BASE = '/watch/live/', real = window.fetch.bind(window), RealES = window.EventSource, listeners = [], es = null, role = 'viewer', drive = false, retry = 0, wantStream = false
  var can = /^https?:$/.test(location.protocol) && location.hostname !== 'watchkit.invalid' && !!RealES
  var L = window.WKLive = { here: false, me: { name: null, linked: false, join: false, watches: [] }, id: Math.random().toString(36).slice(2, 12) }
  function say(m) { listeners.slice().forEach(function (f) { try { f(m) } catch (e) { setTimeout(function () { throw e }) } }) }
  function call(path, body) {
    return real(BASE + path, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) {
      return r.json().catch(function () { return {} }).then(function (j) { if (!r.ok) { var e = new Error(j && (j.error || j.why) || 'Could not reach the site. Try again.'); e.status = r.status; e.answer = j; throw e } return j })
    }, function () { throw new Error('Could not reach the site. Try again.') })
  }
  function look() {
    return call('me').then(function (m) {
      L.here = true
      if (m.join) return call('join', {}).then(function () { return call('me') }, function () { return m })                 // the computer made an account: this watch goes with it
      return m
    }).then(function (m) {
      var was = L.me; L.me = m; if (was.name !== m.name || was.linked !== m.linked) { if (wantStream) stream(); say({ type: 'me' }) } return m
    }, function (e) { if (!e.status) L.offline = true; return L.me })
  }
  /* the one stream this page keeps: the other screens' news */
  function stream() {
    clearTimeout(retry); if (es) { es.close(); es = null }
    if (!L.me.linked) return
    var mine = es = new RealES(BASE + 'events?role=' + role + (drive ? '&drive=1' : ''))
    mine.onopen = function () { say({ type: 'open' }) }
    mine.onerror = function () { say({ type: 'closed' }); if (mine.readyState === 2 && mine === es) { es = null; retry = setTimeout(function () { look().then(function () { if (!es && wantStream) stream() }) }, 5000) } }
    mine.onmessage = function (e) {
      var m; try { m = JSON.parse(e.data) } catch (er) { return }
      if (m.type === 'hello' || m.type === 'watches') L.me.watches = m.watches || []
      say(m); if (m.type === 'signin') look()
    }
  }
  L.on = function (f) { listeners.push(f) }
  L.listen = function (r, d) { role = r; drive = !!d; wantStream = true; stream() }
  L.call = call; L.look = look
  L.code = function () { return call('new', {}).then(function (c) { return look().then(function () { return c }) }) }
  L.claim = function (code) { return call('claim', { code: code }).then(look) }
  /* the site's own account page does the rest: Face ID, passkeys and codes. It comes back here afterwards. */
  function away(q) { location.href = '/account/?' + q + 'next=' + encodeURIComponent(location.pathname); return new Promise(function () { }) }
  L.signup = function (n, p) { return call('signup', { name: n, password: p }).then(function () { return away('safe=1&') }) }
  L.login = function (n, p) { return call('login', { name: n, password: p }).then(function (r) { return r.need ? away('') : look() }) }
  L.logout = function () { return call('logout', {}).then(look) }
  L.remove = function (p) { return call('delete', { password: p }).then(look) }
  L.ready = can ? look() : Promise.resolve(L.me)

  /* A watch that came here by scanning: the address holds the code. It is used once and taken out of the address. */
  var q = new URLSearchParams(location.search), code = q.get('pair')
  if (can && code) {
    q.delete('pair'); try { history.replaceState(null, '', location.pathname + '?' + q) } catch (e) { }
    var seen = ''; try { seen = localStorage.getItem('wk.lastPair') } catch (e) { }
    if (seen !== code) {                                    // the watch app opens the scanned address again at every start: an old code is not news
      L.ready = L.ready.then(function () { return L.claim(code) }).then(function (m) { try { localStorage.setItem('wk.lastPair', code) } catch (e) { } L.scanned = true; return m }, function (e) { L.scanFailed = e.message; return L.me })
    }
  }
})()
