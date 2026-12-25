/* Watch Kit — the "connect your watch" box on the hosted pages: the QR code, then an account.   WKAccount.mount(box, { kit: address of the kit, or null when this is it }) */
(function () {
  'use strict'
  var L = window.WKLive
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] }) }
  function mount(box, opt) {
    var view = '', timer = 0, scanned = false, code = null, busy = false, note = '', closed = false
    opt = opt || {}
    function el(s) { return box.querySelector(s) }
    function say(t, bad) { var s = el('.wka-say'); if (s) { s.textContent = t || ''; s.classList.toggle('bad', !!bad) } }
    function openKit() { return opt.kit ? '<a class="wka-b main" href="' + opt.kit + '">Open my watch kit</a>' : '' }
    function form(kind, title, text) {
      var up = kind === 'signup'
      box.innerHTML = '<div class="wka-one"><b class="wka-t">' + title + '</b><p>' + text + '</p><form class="wka-f">' +
        '<label>Username or email<input name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="200" required></label>' +
        '<label>Password<input name="password" type="password" autocomplete="' + (up ? 'new-password' : 'current-password') + '" maxlength="200" required></label>' +
        (up ? '<small>At least 8 characters. Keep it somewhere safe: a forgotten password can’t be reset.</small>' : '') +
        '<button class="wka-b main">' + (up ? 'Create account' : 'Log in') + '</button><p class="wka-say" role="status"></p></form>' +
        '<button class="wka-l" data-go="' + (up ? 'login' : 'signup') + '">' + (up ? 'I already have an account' : 'Create an account instead') + '</button>' +
        (scanned ? '' : '<button class="wka-l" data-go="code">Back to the code</button>') + '</div>'
      el('form').onsubmit = function (e) {
        e.preventDefault(); if (busy) return; busy = true
        var f = e.target, b = f.querySelector('button'); b.disabled = true; say(up ? 'Creating…' : 'Logging in…')
        L[kind](f.username.value.trim(), f.password.value).then(function () { busy = false; scanned = false; go('in') }, function (er) { busy = false; b.disabled = false; say(er.message, true) })
      }
      var u = el('input'); if (u && !matchMedia('(pointer:coarse)').matches) u.focus({ preventScroll: true })
    }
    function showCode() {
      box.innerHTML = '<div class="wka-two"><div class="wka-qr" aria-label="Code for the watch to scan"><span>Loading…</span></div><div><b class="wka-t">' + (L.me.name ? 'Connect a watch' : 'Connect your watch') + '</b>' +
        '<ol><li>On the watch, open <b>Settings</b>, then <b>Connect to a computer</b>.</li><li>Tap <b>Scan</b> and point the watch at this code.</li><li>' + (L.me.name ? 'It joins your account, <b>' + esc(L.me.name) + '</b>.' : 'Create a username and password here, to keep what you make.') + '</li></ol><p class="wka-say" role="status"></p>' +
        (L.me.name ? '<button class="wka-l" data-go="in">Back</button>' : '<button class="wka-l" data-go="login">Log in</button><button class="wka-l" data-go="signup">Create an account without a watch</button>') + '</div></div>'
      fresh()
    }
    /* on the watch's own screen, the first time: the code and nothing else to read */
    function frontCode() {
      box.innerHTML = '<div class="wka-front"><div class="wka-qr" aria-label="Code for the watch to scan"></div><b class="wka-t">Scan with your REMO watch</b><p class="wka-say" role="status"></p><div class="wka-links">' +
        (L.me.name ? '' : '<button class="wka-l" data-go="login">Log in</button>') + '<button class="wka-l" data-do="skip">Look around first</button></div></div>'
      fresh()
    }
    function fresh() {
      clearTimeout(timer)
      L.code().then(function (c) {
        if (view !== 'code') return
        code = c.code; var url = location.origin + '/w/' + c.code
        el('.wka-qr').innerHTML = window.WKQR.svg(url, 300, 'L'); el('.wka-qr').setAttribute('data-url', url); say('')
        timer = setTimeout(fresh, Math.max(60, c.secs - 45) * 1000)
      }, function (e) { if (view === 'code') { el('.wka-qr').innerHTML = '<span>No code</span>'; say(e.message, true); timer = setTimeout(fresh, 30000) } })
    }
    function account() {
      var n = L.me.watches.length
      box.innerHTML = '<div class="wka-one"><b class="wka-t">Logged in as ' + esc(L.me.name) + '</b><p>' + (note || (n ? (n > 1 ? n + ' watches are' : 'Your watch is') + ' connected. ' : '') + 'What you make in the watch kit is kept in this account, on every screen you log in on.') + '</p><p class="wka-say" role="status"></p><div class="wka-row">' + openKit() +
        '<button class="wka-b" data-go="code">Connect a watch</button><button class="wka-b" data-do="logout">Log out</button></div><a class="wka-l" href="/account/">Password, Face ID and passkeys</a><button class="wka-l" data-go="remove">Delete my account</button></div>'
      note = ''
    }
    function remove() {
      box.innerHTML = '<div class="wka-one"><b class="wka-t">Delete ' + esc(L.me.name) + '?</b><p>This deletes the account and everything kept in it, for good. What is in this browser stays.</p><form class="wka-f"><input type="text" name="username" autocomplete="username" value="' + esc(L.me.name) + '" hidden><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button class="wka-b">Delete for good</button><p class="wka-say" role="status"></p></form><button class="wka-l" data-go="in">Keep it</button></div>'
      el('form').onsubmit = function (e) { e.preventDefault(); var b = e.target.querySelector('button'); b.disabled = true; L.remove(e.target.password.value).then(function () { go('code') }, function (er) { b.disabled = false; say(er.message, true) }) }
    }
    function finish() { if (closed) return; closed = true; clearTimeout(timer); if (note && window.WK) window.WK.toast('Your watch is connected'); opt.done() }
    function go(v) {
      if (closed) return
      clearTimeout(timer)
      if (v === 'in' && !L.me.name) v = 'code'
      view = v
      if (opt.front && v === 'in') return finish()
      if (opt.front && v === 'code') return frontCode()
      if (v === 'code') showCode()
      else if (v === 'signup') form('signup', scanned ? 'Your watch is connected' : 'Create an account', scanned ? 'Now choose a username and password. The watch is logged in with it too, and what you make is kept there.' : 'It keeps what you make in the watch kit, and you can change it from any screen you log in on.')
      else if (v === 'login') form('login', 'Log in', scanned ? 'Your watch is connected. It joins the account you log in with.' : 'Your watch kit, as you left it.')
      else if (v === 'remove') remove()
      else account()
    }
    box.classList.add('wka')
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-go],[data-do]'); if (!b) return
      if (b.getAttribute('data-do') === 'skip') { opt.skip(); return finish() }
      if (b.getAttribute('data-do') === 'logout') { b.disabled = true; (window.WKSync ? window.WKSync.leave() : L.logout()).then(function (r) { if (r !== false) go('code'); else b.disabled = false }, function (er) { b.disabled = false; say(er.message, true) }); return }
      go(b.getAttribute('data-go'))
    })
    L.on(function (m) {
      if (closed) return
      if (m.type === 'claimed') {                           // the watch just scanned the code on this screen, or on another of yours
        try { localStorage.setItem('wk.follow', 'true') } catch (e) { }
        if (L.me.name) { if (view === 'code') { note = 'Your watch is connected and logged in. On it, turn on Mirror to your Mac, or Let your Mac drive.'; go('in') } }
        else { scanned = true; if (view !== 'login') go('signup'); else say('Your watch is connected. Log in and it joins you.') }
      }
      if (m.type === 'me' && !busy && ((view === 'in') !== !!L.me.name) && view !== 'code' && view !== 'remove') go(L.me.name ? 'in' : 'code')
      if (m.type === 'watches' && view === 'in' && !el('[disabled]')) account()
    })
    if (opt.stream) L.listen('viewer')
    L.ready.then(function () { if (!L.here) { box.innerHTML = '<div class="wka-one"><b class="wka-t">Connect your watch</b><p>Accounts are not answering right now. Reload the page in a minute.</p></div>'; return } scanned = !L.me.name && !!L.me.paired; go(scanned ? 'signup' : L.me.name && !opt.front ? 'in' : 'code') })
  }
  window.WKAccount = { mount: mount }
})()
