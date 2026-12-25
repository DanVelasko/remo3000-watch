/* Watch Kit — a small helper for apps (apps/<id>/index.html). Add <script src="../../app.js"></script> and use Kit:

     Kit.id                    this app's id (its folder's name)
     Kit.load()                → a promise of the object this app saved last ({} the first time)
     Kit.save(object)          keeps one JSON object for this app (data/store/<id>.json on the computer)
     Kit.log(what, extra)      adds a line to the watch's log
     Kit.buzz(ms or [pattern]) vibrates, where the device can
     Kit.copy(text)            → a promise of true once the text is on the clipboard (the watch's own, in the watch app)
     Kit.speech.available      whether this browser can turn speech into text
     Kit.speech.listen({ partial(text), done(text), error(why) })  → { stop() }
     Kit.esc(text)             text made safe to put into HTML                                              */
(function () {
  'use strict'
  var id = (location.pathname.match(/\/apps\/([a-z0-9-]+)\//) || [])[1] || 'app'
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition
  /* the kit's API sits two folders up from an app (apps/<id>/). On the hosted page there is no server: the kit's own
     page answers instead (web.js), so the call goes through it. */
  var doFetch = fetch.bind(window); try { if (parent !== window && parent.WK_WEB) doFetch = parent.fetch.bind(parent) } catch (e) { }
  function json(method, path, data) {
    path = new URL('../../' + path, location.href).href
    return doFetch(path, { method: method, headers: data ? { 'Content-Type': 'application/json' } : {}, body: data ? JSON.stringify(data) : undefined }).then(function (r) { return r.json() })
  }
  window.Kit = {
    id: id,
    load: function () { return json('GET', 'api/store/' + id).catch(function () { return {} }) },
    save: function (o) { return json('PUT', 'api/store/' + id, o).catch(function () { }) },
    log: function (what, extra) { var e = { kind: id, what: what, from: 'app' }; for (var k in extra || {}) e[k] = extra[k]; return json('POST', 'api/log', e).catch(function () { }) },
    copy: function (t) {
      t = String(t == null ? '' : t)
      try { var app = window.WatchKitApp || (parent !== window && parent.WatchKitApp); if (app && app.copy) { app.copy(t); return Promise.resolve(true) } } catch (e) { }
      function old() { try { var a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;left:-99px;top:0;opacity:0'; document.body.appendChild(a); a.focus(); a.select(); var ok = document.execCommand('copy'); a.remove(); return !!ok } catch (e) { return false } }
      if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(function () { return true }, old)
      return Promise.resolve(old())
    },
    buzz: function (p) { try { if (navigator.vibrate) navigator.vibrate(p) } catch (e) { } },
    esc: function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] }) },
    speech: {
      available: !!SR,
      listen: function (on) {
        on = on || {}
        if (!SR) { if (on.error) on.error('This browser has no speech recognition'); return { stop: function () { } } }
        var r = new SR(), said = '', ended = false
        r.lang = navigator.language || 'en-US'; r.interimResults = true; r.continuous = false
        r.onresult = function (e) {
          var t = ''; for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript
          said = t.trim(); if (on.partial) on.partial(said)
        }
        r.onerror = function (e) {
          if (ended) return; ended = true
          var why = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'The microphone was not allowed (it needs https or localhost)' : e.error === 'no-speech' ? 'Didn\u2019t hear anything' : e.error === 'network' ? 'Speech recognition needs the internet' : 'Speech recognition stopped: ' + e.error
          if (on.error) on.error(why)
        }
        r.onend = function () { if (ended) return; ended = true; if (on.done) on.done(said) }
        try { r.start() } catch (e) { if (on.error) on.error('Couldn\u2019t start listening') }
        return { stop: function () { try { r.stop() } catch (e) { } } }
      }
    }
  }
})()
