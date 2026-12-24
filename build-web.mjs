/* Watch Kit — make the hosted page.   node build-web.mjs [folder]   (default: dist/)

   Puts everything a plain web host needs into one folder: the simulator (public/), the apps (apps/), the list of
   apps (apps.json) and the agent briefing (briefing.md = AGENTS.md + WATCH.md). On such a host there is no
   server.mjs: public/web.js answers the kit's API from inside the page and keeps things in the browser. */
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(fileURLToPath(import.meta.url)), OUT = resolve(process.argv[2] || join(ROOT, 'dist'))
if (OUT === ROOT || ROOT.startsWith(OUT)) { console.error('choose a folder of its own'); process.exit(1) }
await rm(OUT, { recursive: true, force: true }); await mkdir(OUT, { recursive: true })
await cp(join(ROOT, 'public'), OUT, { recursive: true })
const apps = []
for (const d of await readdir(join(ROOT, 'apps'), { withFileTypes: true })) {
  if (!d.isDirectory() || !/^[a-z0-9-]{1,40}$/.test(d.name)) continue
  const dir = join(ROOT, 'apps', d.name); try { await stat(join(dir, 'index.html')) } catch { continue }
  await cp(dir, join(OUT, 'apps', d.name), { recursive: true })
  let meta = {}; try { meta = JSON.parse(await readFile(join(dir, 'app.json'), 'utf8')) } catch { }
  let icon = true; try { await stat(join(dir, 'icon.svg')) } catch { icon = false }
  apps.push({ id: d.name, name: String(meta.name || d.name), note: String(meta.note || ''), order: +meta.order || 99, icon })
}
apps.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
await writeFile(join(OUT, 'apps.json'), JSON.stringify(apps, null, 2))
const parts = await Promise.all(['AGENTS.md', 'WATCH.md'].map(f => readFile(join(ROOT, f), 'utf8')))
await writeFile(join(OUT, 'briefing.md'), parts.join('\n\n---\n\n'))
console.log('hosted page: ' + OUT + ' (' + apps.length + ' apps)')
