// Watch Kit — a tiny local server for the watch simulator. No dependencies: Node 18 or newer.
//
//   node server.mjs            → http://localhost:4400 (this computer only)
//   node server.mjs --lan      → also reachable from the watch on the same Wi-Fi (see README)
//
// It serves the simulator (public/), the apps your agent builds (apps/), and a small JSON API that
// both the watch screen and your coding agent use. Everything is kept in data/ as plain files.
import { createServer } from 'node:http'
import { readFile, writeFile, appendFile, mkdir, stat, readdir } from 'node:fs/promises'
import { join, extname, normalize, dirname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { networkInterfaces } from 'node:os'
import { randomBytes, timingSafeEqual } from 'node:crypto'

const ROOT = dirname(fileURLToPath(import.meta.url))
const DATA = join(ROOT, 'data'), AUDIO = join(DATA, 'audio'), APPS = join(ROOT, 'apps')
const HOME_FILE = join(DATA, 'home.json'), STORE = join(DATA, 'store')
const APPS_FILE = join(DATA, 'apps.json'), LOG_FILE = join(DATA, 'log.jsonl'), LAYOUT_FILE = join(DATA, 'layout.json')
const LAN = process.argv.includes('--lan')
const PORT = +(process.env.PORT || 4400)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'audio/webm', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.md': 'text/plain; charset=utf-8' }

await mkdir(AUDIO, { recursive: true }); await mkdir(APPS, { recursive: true })

/* The apps on the sphere. Every folder in apps/ with an index.html is an app (its name and note come from its
   app.json); the starter apps ship that way. Blank ones (app1…) wait for a note. Each gets a note (what it should
   be), voice notes, and once an agent has built it, apps/<id>/index.html. */
async function appFolders() {
  const out = []
  for (const d of await readdir(APPS, { withFileTypes: true }).catch(() => [])) {
    if (!d.isDirectory() || !/^[a-z0-9-]{1,40}$/.test(d.name) || !(await built(d.name))) continue
    let meta = {}; try { meta = JSON.parse(await readFile(join(APPS, d.name, 'app.json'), 'utf8')) } catch { }
    out.push({ id: d.name, name: String(meta.name || d.name).slice(0, 60), note: String(meta.note || '').slice(0, 20000), order: +meta.order || 99 })
  }
  return out.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
}
async function loadApps() {
  let apps = null; try { apps = JSON.parse(await readFile(APPS_FILE, 'utf8')) } catch { }
  const fresh = !apps; if (fresh) apps = []
  let changed = fresh
  for (const f of await appFolders()) if (!apps.some(a => a.id === f.id)) { apps.push({ id: f.id, name: f.name, note: f.note, voice: [], updated: null }); changed = true }
  if (fresh) for (let i = 1; i <= 14; i++) apps.push({ id: 'app' + i, name: '', note: '', voice: [], updated: null })
  if (changed) await saveApps(apps)
  return apps
}
async function saveApps(apps) { await mkdir(AUDIO, { recursive: true }); await writeFile(APPS_FILE, JSON.stringify(apps, null, 2)) }
async function built(id) { try { await stat(join(APPS, id, 'index.html')); return true } catch { return false } }
async function has(id, file) { try { await stat(join(APPS, id, file)); return true } catch { return false } }
async function withBuilt(apps) { return Promise.all(apps.map(async a => ({ ...a, built: await built(a.id), icon: await has(a.id, 'icon.svg') }))) }

async function log(event) {
  const e = { t: Date.now(), ...event }
  await mkdir(DATA, { recursive: true }); await appendFile(LOG_FILE, JSON.stringify(e) + '\n'); broadcast({ type: 'log', event: e }); return e
}

/* the live link's listeners (see /api/events) */
const clients = new Set(), pending = new Map()
let lastState = null
function sendTo(c, msg) { try { c.res.write('data: ' + JSON.stringify(msg) + '\n\n') } catch { } }
function broadcast(msg, only) { for (const c of clients) if (!only || only(c)) sendTo(c, msg) }
function watchList() { return [...clients].filter(c => c.role === 'watch').map(c => ({ since: c.since, drive: c.drive })) }
setInterval(() => { for (const c of clients) { try { c.res.write(': keep-alive\n\n') } catch { } } }, 20000)
async function readLog(after = 0, limit = 200) {
  let text = ''; try { text = await readFile(LOG_FILE, 'utf8') } catch { }
  return text.split('\n').filter(Boolean).map(l => { try { return JSON.parse(l) } catch { return null } }).filter(e => e && e.t > after).slice(-limit)
}

function body(req, max = 20 * 1024 * 1024) {
  return new Promise((ok, no) => { const parts = []; let n = 0
    req.on('data', c => { n += c.length; if (n > max) { no(new Error('too big')); req.destroy() } else parts.push(c) })
    req.on('end', () => ok(Buffer.concat(parts))); req.on('error', no) })
}
function send(res, code, data, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' })
  res.end(type === 'application/json' ? JSON.stringify(data, null, 2) : data)
}
/* what the person has asked for so far, as the last part of the briefing */
function asked(apps) {
  const rows = apps.map(a => ({ ...a, note: /^Starter app\./.test(a.note || '') ? '' : a.note })).filter(a => a.note || a.wire || (a.voice && a.voice.length)).map(a => '### ' + (a.name || a.id) + ' (`apps/' + a.id + '/index.html`)\n\n' +
    (a.note ? '- What it should be: ' + a.note.replace(/\s*\n\s*/g, ' ') + '\n' : '') + (a.wire ? '- Notes on its wireframe: ' + a.wire.replace(/\s*\n\s*/g, ' ') + '\n' : '') +
    (a.voice && a.voice.length ? '- Voice notes: ' + a.voice.map(v => 'data/' + v.file + (v.transcript ? ' ("' + v.transcript + '")' : '')).join(', ') + '\n' : ''))
  return rows.length ? '\n\n---\n\n# What the person asked for\n\n' + rows.join('\n') : ''
}
const safeId = id => /^[a-z0-9-]{1,40}$/.test(id || '') ? id : null

/* ---- connecting a watch ----
   The kit answers only this computer until you ask it to connect a watch ("Connect a watch" on the page, or
   --lan). Then it also listens on this computer's Wi-Fi address, and anything that is not this computer must carry
   the key: it comes in the address the QR code holds (?key=…) and is then kept by the watch as a cookie. The key
   and the choice are kept in data/pair.json, so a watch stays connected across restarts. "Stop" forgets the key. */
const PAIR = join(DATA, 'pair.json')
let pair = { on: false, key: '' }
try { pair = { ...pair, ...JSON.parse(await readFile(PAIR, 'utf8')) } } catch { }
const lanAddrs = () => { const out = []; for (const list of Object.values(networkInterfaces())) for (const n of list || []) if (n.family === 'IPv4' && !n.internal) out.push(n.address); return out }
const isLocal = req => { const a = req.socket.remoteAddress || ''; return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1' }
const pairUrls = () => pair.on && pair.key ? lanAddrs().map(a => 'http://' + a + ':' + PORT + '/?watch=1&key=' + pair.key) : []
const extra = new Map()                                   // Wi-Fi address → its listener
async function savePair() { await mkdir(DATA, { recursive: true }); await writeFile(PAIR, JSON.stringify(pair)) }
function syncLan() {
  if (LAN) return                                         // --lan already listens everywhere
  const want = pair.on ? lanAddrs() : []
  for (const [a, sv] of extra) if (!want.includes(a)) { sv.close(); if (sv.closeAllConnections) sv.closeAllConnections(); extra.delete(a) }
  for (const a of want) if (!extra.has(a)) { const sv = createServer(handle); sv.on('error', () => extra.delete(a)); sv.listen(PORT, a); extra.set(a, sv) }
}

const server = createServer(handle)
async function handle(req, res) {
  try {
    const url = new URL(req.url, 'http://x'), p = url.pathname
    const local = isLocal(req)
    if (!local) {                                         // a watch (or anything else on the Wi-Fi): the key, or nothing
      const k = url.searchParams.get('key') || (/(?:^|;\s*)wkkey=([a-f0-9]+)/.exec(req.headers.cookie || '') || [])[1] || ''
      if (!pair.on || !pair.key || k.length !== pair.key.length || !timingSafeEqual(Buffer.from(k), Buffer.from(pair.key)))
        return send(res, 403, 'This kit is not open to this device. On the computer, choose "Connect a watch" and scan the code it shows.', 'text/plain')
      if (url.searchParams.get('key')) res.setHeader('Set-Cookie', 'wkkey=' + pair.key + '; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly')
    }
    if (p === '/api/pair') {
      if (!local) return send(res, 403, { error: 'only from the computer the kit runs on' })
      if (req.method === 'POST') {
        const b = await body(req, 1e4).then(x => JSON.parse(x.toString() || '{}')).catch(() => ({}))
        if (b.on) { pair.on = true; if (!pair.key) pair.key = randomBytes(12).toString('hex') } else { pair.on = false; pair.key = '' }
        await savePair(); syncLan()
      }
      return send(res, 200, { on: pair.on, urls: pairUrls(), lan: lanAddrs().length > 0 })
    }
    /* ---- the API ---- */
    if (p === '/api/apps' && req.method === 'GET') return send(res, 200, await withBuilt(await loadApps()))
    if (p === '/api/apps' && req.method === 'POST') {                      // a new blank app on the sphere
      const apps = await loadApps(); let n = 1; while (apps.some(a => a.id === 'app' + n)) n++
      const a = { id: 'app' + n, name: '', note: '', voice: [], updated: Date.now() }; apps.push(a); await saveApps(apps)
      await log({ kind: 'app', what: 'added', app: a.id }); return send(res, 200, a)
    }
    let m = p.match(/^\/api\/apps\/([a-z0-9-]+)$/)
    if (m && req.method === 'PUT') {                                        // its name and note
      const id = safeId(m[1]), apps = await loadApps(), a = apps.find(x => x.id === id)
      if (!a) return send(res, 404, { error: 'no such app' })
      const j = JSON.parse((await body(req)).toString() || '{}')
      if (typeof j.name === 'string') a.name = j.name.slice(0, 60)
      if (typeof j.note === 'string') a.note = j.note.slice(0, 20000)
      if (typeof j.wire === 'string') a.wire = j.wire.slice(0, 20000)       // notes on its wireframe: what to change
      if (typeof j.hidden === 'boolean') a.hidden = j.hidden                // taken off the sphere (its files stay)
      a.updated = Date.now(); await saveApps(apps); await log({ kind: 'note', what: 'saved', app: id, name: a.name, note: a.note })
      return send(res, 200, a)
    }
    m = p.match(/^\/api\/apps\/([a-z0-9-]+)\/voice$/)
    if (m && req.method === 'POST') {                                       // a voice note: the recording itself as the body
      const id = safeId(m[1]), apps = await loadApps(), a = apps.find(x => x.id === id)
      if (!a) return send(res, 404, { error: 'no such app' })
      const type = String(req.headers['content-type'] || 'audio/webm'), ext = /mp4|m4a|aac/.test(type) ? '.m4a' : /ogg/.test(type) ? '.ogg' : /wav/.test(type) ? '.wav' : '.webm'
      const file = id + '-' + Date.now() + ext, buf = await body(req)
      await writeFile(join(AUDIO, file), buf)
      a.voice.push({ file: 'audio/' + file, bytes: buf.length, at: Date.now(), transcript: null }); a.updated = Date.now(); await saveApps(apps)
      await log({ kind: 'voice', what: 'recorded', app: id, file: 'data/audio/' + file, bytes: buf.length })
      return send(res, 200, a)
    }
    /* the clock face's twelve places for apps (one per hour) */
    if (p === '/api/home' && req.method === 'GET') { try { return send(res, 200, JSON.parse(await readFile(HOME_FILE, 'utf8'))) } catch { return send(res, 200, { slots: Array(12).fill(null) }) } }
    if (p === '/api/home' && req.method === 'PUT') {
      const j = JSON.parse((await body(req, 65536)).toString() || '{}'), slots = Array.from({ length: 12 }, (_, i) => safeId((j.slots || [])[i]) || null)
      await mkdir(DATA, { recursive: true }); await writeFile(HOME_FILE, JSON.stringify({ slots }, null, 2)); broadcast({ type: 'home', slots }); return send(res, 200, { slots })
    }
    /* a small place for each app to keep things: one JSON object per app (data/store/<app>.json) */
    m = p.match(/^\/api\/store\/([a-z0-9-]+)$/)
    if (m && req.method === 'GET') { try { return send(res, 200, JSON.parse(await readFile(join(STORE, m[1] + '.json'), 'utf8'))) } catch { return send(res, 200, {}) } }
    if (m && req.method === 'PUT') {
      const j = JSON.parse((await body(req, 1024 * 1024)).toString() || '{}'); if (!j || typeof j !== 'object' || Array.isArray(j)) return send(res, 400, { error: 'send one JSON object' })
      await mkdir(STORE, { recursive: true }); await writeFile(join(STORE, m[1] + '.json'), JSON.stringify(j, null, 2)); return send(res, 200, { ok: true })
    }
    if (p === '/api/log' && req.method === 'GET') return send(res, 200, await readLog(+(url.searchParams.get('after') || 0), +(url.searchParams.get('limit') || 200)))
    if (p === '/api/log' && req.method === 'POST') { const j = JSON.parse((await body(req, 65536)).toString() || '{}'); return send(res, 200, await log({ ...j, from: j.from || 'watch' })) }
    /* the wireframe: what is on the watch screen right now, as boxes with labels, so an agent can see it without a picture */
    if (p === '/api/layout' && req.method === 'POST') { await mkdir(DATA, { recursive: true }); await writeFile(LAYOUT_FILE, (await body(req, 262144)).toString()); return send(res, 200, { ok: true }) }
    if (p === '/api/layout' && req.method === 'GET') { try { return send(res, 200, JSON.parse(await readFile(LAYOUT_FILE, 'utf8'))) } catch { return send(res, 200, null) } }
    if (p === '/api/log/clear' && req.method === 'POST') { await writeFile(LOG_FILE, ''); broadcast({ type: 'log-cleared' }); return send(res, 200, { ok: true }) }

    /* ---- the live link: one event stream (Server-Sent Events) that every open screen keeps, the real watch and the
       simulator alike. Through it the watch's state is mirrored to the computer, the computer (or an agent) drives
       the watch, and new log lines arrive without asking. ---- */
    if (p === '/api/events' && req.method === 'GET') {
      const role = url.searchParams.get('role') === 'watch' ? 'watch' : 'viewer'
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' })
      const c = { res, role, since: Date.now(), drive: url.searchParams.get('drive') === '1' }
      clients.add(c); res.write('retry: 2000\n\n'); sendTo(c, { type: 'hello', role, state: lastState, watches: watchList() })
      broadcast({ type: 'watches', watches: watchList() })
      req.on('close', () => { clients.delete(c); broadcast({ type: 'watches', watches: watchList() }) })
      return
    }
    if (p === '/api/state' && req.method === 'POST') {                       // the watch says what it shows (a few hundred bytes, no pictures)
      lastState = { ...JSON.parse((await body(req, 65536)).toString() || '{}'), t: Date.now() }
      broadcast({ type: 'state', state: lastState }, x => x.role === 'viewer'); return send(res, 200, { ok: true })
    }
    if (p === '/api/state' && req.method === 'GET') return send(res, 200, lastState)
    if (p === '/api/watches' && req.method === 'GET') return send(res, 200, watchList())
    /* drive: {do: tap|go|open|back|type|spin|wireframe, …}; goes to every watch that has "Let the computer drive" on,
       and waits up to 5 s for the first one's answer */
    if (p === '/api/drive' && req.method === 'POST') {
      const cmd = JSON.parse((await body(req, 65536)).toString() || '{}'), id = Math.random().toString(36).slice(2)
      const drivers = [...clients].filter(x => x.role === 'watch' && x.drive)
      if (!drivers.length) return send(res, 409, { ok: false, why: [...clients].some(x => x.role === 'watch') ? 'the watch has "Let the computer drive" off' : 'no watch is connected' })
      const answer = new Promise(ok => { pending.set(id, ok); setTimeout(() => { if (pending.delete(id)) ok({ ok: false, why: 'no answer from the watch in 5 s' }) }, 5000) })
      drivers.forEach(x => sendTo(x, { type: 'drive', id, cmd }))
      if (cmd.do !== 'look') await log({ kind: 'drive', what: cmd.do, from: 'computer', cmd })
      return send(res, 200, await answer)
    }
    if (p === '/api/drive/done' && req.method === 'POST') {
      const j = JSON.parse((await body(req, 65536)).toString() || '{}'), ok = pending.get(j.id)
      if (ok) { pending.delete(j.id); ok(j) } return send(res, 200, { ok: true })
    }
    /* the Internet page's checks: a round trip, and a download of a set size */
    /* the agent briefing: the agent's instructions and the watch's facts, as one page of Markdown */
    if (p === '/api/briefing' && req.method === 'GET') {
      const parts = await Promise.all(['AGENTS.md', 'WATCH.md'].map(f => readFile(join(ROOT, f), 'utf8').catch(() => '')))
      res.writeHead(200, { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(parts.join('\n\n---\n\n') + asked(await loadApps()))
    }
    if (p === '/api/ping') return send(res, 200, { t: Date.now() })
    if (p === '/api/speed') {
      const kb = Math.max(16, Math.min(2048, +(url.searchParams.get('kb') || 256)))
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'Content-Length': kb * 1024 })
      return res.end(Buffer.alloc(kb * 1024, 120))
    }

    if (p === '/web.js') return send(res, 200, '/* running from the kit\'s own server: the hosted page\'s stand-in for it is not needed */', 'text/javascript; charset=utf-8')
    /* ---- files: the simulator, the built apps, and the voice notes ---- */
    let file, base
    if (p.startsWith('/apps/')) { base = APPS; file = join(base, normalize(decodeURIComponent(p.slice(6)))) }
    else if (p.startsWith('/audio/')) { base = AUDIO; file = join(base, normalize(decodeURIComponent(p.slice(7)))) }
    else { base = join(ROOT, 'public'); file = join(base, normalize(p === '/' ? 'index.html' : decodeURIComponent(p.slice(1)))) }
    if (!file.startsWith(base + sep)) return send(res, 400, 'bad path', 'text/plain')     // each route reads only its own folder
    if (file.endsWith('/')) file += 'index.html'
    try { if ((await stat(file)).isDirectory()) file = join(file, 'index.html') } catch { }
    const data = await readFile(file)
    const head = { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' }
    const rg = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || '').trim())       // Safari only plays a video it can ask for in parts
    if (rg && (rg[1] || rg[2])) {
      let from = rg[1] === '' ? Math.max(0, data.length - +rg[2]) : +rg[1], to = rg[1] === '' || rg[2] === '' ? data.length - 1 : Math.min(+rg[2], data.length - 1)
      if (from > to || from >= data.length) { res.writeHead(416, { 'Content-Range': 'bytes */' + data.length }); return res.end() }
      res.writeHead(206, { ...head, 'Content-Range': 'bytes ' + from + '-' + to + '/' + data.length, 'Content-Length': to - from + 1 }); return res.end(data.subarray(from, to + 1))
    }
    res.writeHead(200, head); res.end(data)
  } catch (e) {
    if (e && e.code === 'ENOENT') return send(res, 404, 'not found', 'text/plain')
    send(res, 500, { error: String(e && e.message || e) })
  }
}
server.listen(PORT, LAN ? '0.0.0.0' : '127.0.0.1', async () => {
  console.log('Watch Kit: http://localhost:' + PORT)
  if (LAN && !pair.on) { pair.on = true; if (!pair.key) pair.key = randomBytes(12).toString('hex'); await savePair() }
  syncLan()
  for (const u of pairUrls()) console.log('  on the watch (same Wi-Fi): ' + u)
  console.log('  apps: ' + (await readdir(APPS)).length + ' built · notes in data/apps.json · log in data/log.jsonl')
})
