#!/usr/bin/env node
/* Watch Kit: a command line for the watch. It talks to the kit running on this computer (server.mjs), which passes
   each command to the connected watch (or to the simulator, when no watch is connected and the kit's page is open).

     node watch.mjs <command>          KIT=http://localhost:4400 by default

   Nothing here needs a picture: `look` prints what is on the screen as labelled boxes. */
const KIT = (process.env.KIT || 'http://localhost:4400').replace(/\/$/, '')
const [cmd, ...args] = process.argv.slice(2)
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function api(method, path, data) {
  let r
  try { r = await fetch(KIT + path, { method, headers: data ? { 'Content-Type': 'application/json' } : {}, body: data ? JSON.stringify(data) : undefined }) }
  catch { fail(`The kit is not running at ${KIT}. Start it with: node server.mjs`) }
  const t = await r.text(); try { return JSON.parse(t) } catch { return t }
}
function fail(why) { console.error(why); process.exit(1) }
const where = s => !s ? 'nothing reported yet' : [s.app ? `app ${s.app}` : s.sheet ? `${s.sheet}${s.name ? ' ' + s.name : ''}` : `page ${s.page}`, s.app || s.sheet ? `(over page ${s.page})` : '', s.orbs ? 'orbs open' : ''].filter(Boolean).join(' ')
const ago = t => { const s = Math.round((Date.now() - t) / 1000); return s < 2 ? 'just now' : s < 90 ? s + ' s ago' : Math.round(s / 60) + ' min ago' }
async function drive(c, quiet) {
  const r = await api('POST', '/api/drive', c)
  if (!r.ok && /no answer/.test(r.why || '')) {      // the watch may have done it and lost the reply: say what it shows now
    const s = await api('GET', '/api/state'); console.log(`no reply from the watch; it now shows: ${where(s)}${s && s.t ? ` (${ago(s.t)})` : ''}`); return { ok: false, state: s }
  }
  if (!r.ok) fail('Not done: ' + (r.why || 'no answer'))
  if (!quiet) console.log(`ok${r.why ? ' · ' + r.why : ''} → ${where(r.state)}`)
  return r
}
async function layout() {
  const now = await api('POST', '/api/drive', { do: 'look' })          // asked for now; an older kit on the watch can't, so fall back to the last one it sent
  if (now && now.ok && now.layout) return now.layout
  await sleep(600)
  const l = await api('GET', '/api/layout'); if (!l || !l.elements) fail('The watch has not sent its screen yet. Turn on Settings › Connect to a computer › Mirror to your Mac on the watch.')
  return l
}
function show(l) {
  console.log(`${l.screen}  ${l.size.join('x')}  from ${l.from}, ${ago(l.t)}${l.win ? `  window ${l.win.join('x')}` : ''}`)
  for (const e of l.elements) console.log(`  ${String(e.label).padEnd(34)} ${String(e.x).padStart(4)},${String(e.y).padEnd(4)} ${e.w}x${e.h}${e.text ? '  "' + e.text + '"' : ''}`)
}
const HELP = `Watch Kit command line. KIT=${KIT}

  See
    status                 which watches are connected, and what the watch shows
    look                   the screen as labelled boxes (label, left,top, width x height)
    apps                   every app: id, name, built or blank, hidden
    asks                   apps the wearer asked for (in their words) that are not built yet
    log [n]                the last n things that happened (default 20)
    follow                 new log lines as they happen (Ctrl-C to stop)

  Move
    go <clock|apps|log>    turn to a page            settings   open the Settings app
    setting <name>         open one setting: internet link mirror drive data sound display store about …
    open <app>             open a built app          note <app>  open an app's note instead
    back                   close what is open, or go one page back
    crown                  press the side button

  Touch
    tap <label>            tap the middle of a box that \`look\` lists (the start of its label is enough)
    tap <x> <y>            tap a point, each 0 to 1 across and down the screen
    type <text>            type into the open text field
    spin <dx> <dy>         turn the app sphere (1 is half a turn)
    wireframe <on|off>     draw the labelled boxes on the watch itself
    reload                 load the kit's pages again on the watch (after you change them)

Commands that move or touch need Settings › Connect to a computer › Let your Mac drive on, on the watch.`
const run = {
  async status() {
    const [w, s] = await Promise.all([api('GET', '/api/watches'), api('GET', '/api/state')])
    console.log(w.length ? w.map(x => `watch connected ${ago(x.since)}, drive ${x.drive ? 'allowed' : 'off'}`).join('\n') : 'no watch connected (commands go to the simulator if its page is open)')
    console.log('showing: ' + where(s) + (s && s.t ? `  (${ago(s.t)})` : ''))
  },
  async look() { show(await layout()) },
  async asks() { const l = (await api('GET', '/api/apps')).filter(a => !a.built && !a.hidden && a.note); if (!l.length) return console.log('nothing waiting to be built'); for (const a of l) console.log(`${a.id}  "${a.name || ''}"\n  ${a.note.replace(/\n/g, '\n  ')}\n  → build it at apps/${a.id}/index.html (+ icon.svg, app.json)\n`) },
  async apps() { for (const a of await api('GET', '/api/apps')) console.log(`${a.id.padEnd(14)} ${(a.name || '(no name)').padEnd(18)} ${a.hidden ? 'removed' : a.built ? 'built' : a.note ? 'asked for' : 'blank'}`) },
  async log() { for (const e of (await api('GET', '/api/log?limit=' + (+args[0] || 20)))) line(e) },
  async follow() {
    let after = Date.now()
    for (;;) { for (const e of await api('GET', '/api/log?limit=200&after=' + after)) { line(e); after = Math.max(after, e.t) } await sleep(1000) }
  },
  async go() { if (!args[0]) fail('go where? clock, apps or log'); await drive({ do: 'go', page: args[0] }) },
  async settings() { await drive({ do: 'go', page: 'settings' }) },
  async setting() { if (!args[0]) fail('which setting?'); await drive({ do: 'setting', name: args[0] }) },
  async open() { if (!args[0]) fail('which app? see: apps'); await drive({ do: 'launch', app: args[0] }) },
  async note() { if (!args[0]) fail('which app? see: apps'); await drive({ do: 'open', app: args[0] }) },
  async back() { await drive({ do: 'back' }) },
  async crown() { await drive({ do: 'crown' }) },
  async type() { await drive({ do: 'type', text: args.join(' ') }) },
  async spin() { await drive({ do: 'spin', dx: +args[0] || 0, dy: +args[1] || 0 }) },
  async wireframe() { await drive({ do: 'wireframe', on: args[0] !== 'off' }) },
  async reload() { await drive({ do: 'reload' }); console.log('give it a few seconds, then: status') },
  async tap() {
    let x, y
    if (args.length === 2 && !isNaN(+args[0]) && !isNaN(+args[1])) { x = +args[0]; y = +args[1] }
    else {
      const want = args.join(' ').toLowerCase(), l = await layout()
      const hit = l.elements.filter(e => String(e.label).toLowerCase() === want)[0] || l.elements.filter(e => String(e.label).toLowerCase().startsWith(want))[0] || l.elements.filter(e => String(e.label).toLowerCase().includes(want))[0]
      if (!hit) fail(`Nothing on the screen is labelled "${args.join(' ')}". See: look`)
      x = (hit.x + hit.w / 2) / l.size[0]; y = (hit.y + hit.h / 2) / l.size[1]
      console.log(`tapping ${hit.label}`)
    }
    await drive({ do: 'tap', x, y })
  },
}
function line(e) {
  const d = new Date(e.t), rest = Object.entries(e).filter(([k]) => !['t', 'kind', 'what', 'from', 'cmd'].includes(k)).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' ')
  console.log(`${d.toTimeString().slice(0, 8)} ${String(e.from || '').padEnd(9)} ${String(e.kind || '').padEnd(10)} ${e.what || ''}${rest ? '  ' + rest : ''}`)
}
if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') console.log(HELP)
else if (!run[cmd]) fail(`Unknown command: ${cmd}\n\n${HELP}`)
else await run[cmd]()
