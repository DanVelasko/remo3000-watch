/* Watch Kit — make the hosted page.   node build-web.mjs [folder]   (default: dist/)

   Puts everything a plain web host needs into one folder: the simulator (public/), the apps (apps/), the list of
   apps (apps.json) and the agent briefing (briefing.md = AGENTS.md + WATCH.md). On such a host there is no
   server.mjs: public/web.js answers the kit's API from inside the page and keeps things in the browser. */
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

/* --no-vendor leaves out each app's vendor/ folder (big libraries an app carries, like Text scan's reader): for a host
   whose rules stop them running anyway. */
const ARGS = process.argv.slice(2), NO_VENDOR = ARGS.includes('--no-vendor')
const ROOT = dirname(fileURLToPath(import.meta.url)), OUT = resolve(ARGS.filter(a => !a.startsWith('--'))[0] || join(ROOT, 'dist'))
if (OUT === ROOT || ROOT.startsWith(OUT)) { console.error('choose a folder of its own'); process.exit(1) }
await rm(OUT, { recursive: true, force: true }); await mkdir(OUT, { recursive: true })
await cp(join(ROOT, 'public'), OUT, { recursive: true })
const apps = []
for (const d of await readdir(join(ROOT, 'apps'), { withFileTypes: true })) {
  if (!d.isDirectory() || !/^[a-z0-9-]{1,40}$/.test(d.name)) continue
  const dir = join(ROOT, 'apps', d.name); try { await stat(join(dir, 'index.html')) } catch { continue }
  await cp(dir, join(OUT, 'apps', d.name), { recursive: true, filter: f => !(NO_VENDOR && /[\\/]vendor$/.test(f)) })
  let meta = {}; try { meta = JSON.parse(await readFile(join(dir, 'app.json'), 'utf8')) } catch { }
  let icon = true; try { await stat(join(dir, 'icon.svg')) } catch { icon = false }
  apps.push({ id: d.name, name: String(meta.name || d.name), note: String(meta.note || ''), order: +meta.order || 99, icon })
}
apps.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
await writeFile(join(OUT, 'apps.json'), JSON.stringify(apps, null, 2))
const parts = await Promise.all(['AGENTS.md', 'WATCH.md'].map(f => readFile(join(ROOT, f), 'utf8')))
await writeFile(join(OUT, 'briefing.md'), parts.join('\n\n---\n\n'))
/* A web host (or the network in front of it) may keep scripts and styles for hours. Each build stamps their
   addresses with a number made from the files themselves, so a new build is fetched at once. */
const all = []
async function walk(dir) { for (const d of await readdir(dir, { withFileTypes: true })) { const f = join(dir, d.name); if (d.isDirectory()) await walk(f); else all.push(f) } }
await walk(OUT); all.sort()
const h = createHash('sha256'); for (const f of all) h.update(await readFile(f))
const v = h.digest('hex').slice(0, 8)
for (const f of all.filter(f => f.endsWith('.html'))) {
  const t = await readFile(f, 'utf8')
  await writeFile(f, t.replace(/((?:src|href)=")((?:\.\.\/\.\.\/)?(?:web|kit|tools|app|live|account|qr|ball)\.(?:js|css))(")/g, (m, a, u, b) => a + u + '?v=' + v + b))
}
console.log('hosted page: ' + OUT + ' (' + apps.length + ' apps)')
