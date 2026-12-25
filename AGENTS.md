# For the coding agent

You are building apps for a 480 × 480 watch. The person has said what each app should be, by typing or by voice, in the Watch Kit simulator. Your job is to read those notes and build the apps.

## Start the simulator

`node server.mjs` serves everything at http://localhost:4400. If it is already running, don't start a second one.

## Read what they asked for

- `GET /api/apps` (or `data/apps.json`) lists every app: `id`, `name`, `note` (what it should be, in their words), `wire` (their notes on the app's wireframe: what to change in an app that exists), `voice` (recordings), and `built` (whether `apps/<id>/index.html` exists). The starter apps (`voice`, `notes`, `timer`, `stopwatch`, `calc`, `counter`, `flashlight`, `draw`, `dice`, `template`) are already built; change them only if asked.
- Voice notes are audio files at `data/audio/<file>`, usually WebM/Opus. If you can't transcribe audio, ask the person to type that note instead. Don't guess what a recording says. If you do transcribe one, write the text into that voice entry's `transcript` field in `data/apps.json`.
- `GET /api/briefing` is this file, WATCH.md, and then everything they have asked for so far, as one page.
- They may also paste a picture with red lines drawn on it (the kit's Redline tool). The red marks point at what they mean; they are not part of the design.
- An app with no note and no voice note hasn't been asked for yet. Leave it.
- **Add an app, by voice.** On the watch, tapping an empty sphere and choosing **Add an app** starts listening at once; what the wearer says becomes that app's `note` (and its first words its `name`). The app then sits on the ball with a `!` until it is built. `node watch.mjs asks` lists every app waiting like this, in their words; the log shows `app asked` the moment one arrives. Build it at `apps/<id>/index.html` with an `icon.svg` and `app.json`; the `!` becomes its icon and it opens on the watch straight away. If the watch was away from this computer when they asked, it keeps the request and hands it over the next time it connects.
- **Whose apps.** Apps you build live on this computer and go only to watches paired with it (the pairing key). Nothing here is sent to anyone else's watch, and nobody else's computer can send apps to this one.

## Build an app

- Each app is a single page: `apps/<id>/index.html`, with any other files it needs beside it in `apps/<id>/`. Start from `apps/template/index.html`, and read one or two of the other starter apps first: they show the kit's style in about forty lines each.
- Optional, beside it: `icon.svg` (drawn on the app's ball; a 24 × 24 line icon with stroke `#20252b`) and `app.json` (`{"name", "note", "order"}`), which names a new folder the first time the kit sees it.
- It opens full screen on the watch inside the simulator. The kit puts a back button over the top-left, so leave that spot free.
- Design for the real screen (see WATCH.md):
  - 480 × 480 pixels, about 360 × 360 CSS pixels, with rounded corners of about 43%. Keep content inside the curve and nothing important in the corners.
  - Match the kit's look: link `/kit.css` and use its pieces (`.scroll` for a page with safe margins, `.title`, `.row` pills, `.edge` for the main button along the bottom, `.big`, `.chip`, `.sw` switches). Colours are the variables at the top of `public/kit.css`.
  - The browser is **Chrome 101**: no `dvh`, `:has()` or `color-mix()`. Plain modern JavaScript is fine.
  - Use a true black background (the screen is AMOLED) and large tap targets (at least 44 px).
  - Animate only `transform` and `opacity`; the watch's GPU is slow.
- The app can use the kit's API:
  - Add `<script src="/app.js"></script>` for `Kit`: `Kit.load()` and `Kit.save(object)` keep one JSON object per app (`GET`/`PUT /api/store/<id>`), `Kit.log(what, extra)` adds a line to the watch log, `Kit.buzz(ms)` vibrates, `Kit.speech.listen({partial, done, error})` turns speech into text.
  - `POST /api/log` with JSON `{kind, what, …}` adds a line to the watch log.
  - `GET /api/apps` reads the notes.
  - `GET`/`PUT /api/home` is the clock's twelve orbs: `{slots: [appId or null × 12]}`, 1 o'clock first.
- Once `apps/<id>/index.html` exists, the app's ball turns white on the sphere and a tap opens it (holding it opens its note).

## See what's on the screen

- `GET /api/layout` returns the wireframe: the current screen's name, its size, and every labelled part as `{label, x, y, w, h}` in watch pixels.
- `GET /api/log?after=<t>` returns what has happened since time `t` (milliseconds): taps, notes opened and saved, recordings, apps opened. Use it to see what the person did in the simulator.
- `GET /api/state` returns what the real watch shows (its page, open note or setting, open app), when it has **Mirror to your Mac** on. `GET /api/watches` says which watches are connected and whether they allow driving.
- `GET /api/events` is all of it live (Server-Sent Events: `state`, `log`, `watches`).

## Drive the watch

When the watch has **Settings › Connect to a computer › Let your Mac drive** on, `POST /api/drive` with one command. The answer comes back once the watch has done it: `{ok, why, state}`.

| Command | Does |
|---|---|
| `{"do":"tap","x":0.5,"y":0.9}` | taps there (0–1 across and down the screen) |
| `{"do":"go","page":"settings"}` | turns to a page: `clock`, `apps`, `log` (`settings` opens the Settings app) |
| `{"do":"open","app":"app3"}` | opens that app's note |
| `{"do":"launch","app":"timer"}` | opens a built app |
| `{"do":"setting","name":"internet"}` | opens a setting: `internet`, `mirror`, `drive`, `mic`, `display`, `device`, `data`, `storage`, `play`, `dev`, `about` |
| `{"do":"type","text":"…"}` | types into the field that has focus (or the open note) |
| `{"do":"back"}`, `{"do":"crown"}` | back; the crown |
| `{"do":"spin","dx":0.2,"dy":0}` | turns the app sphere |
| `{"do":"wireframe","on":true}` | outlines the labelled parts |

To tap something by name, read `GET /api/layout`, find its `label`, and tap the middle of its box (`x = (box.x + box.w/2) / size[0]`). If no watch allows driving, the answer is `409` with the reason. Don't drive the watch unless the person asked you to.
- In your own pages, give the parts you care about a `data-wf="name"` attribute. The simulator's **Wireframe** switch outlines them, but `/api/layout` only reports the kit's own screen, not the inside of an app.

## Keep to the kit

The make and model of the watch are not part of this kit, on purpose. You don't need them: everything that matters is in WATCH.md. Don't look for them, don't ask the person for them, and don't add code that reads or reports the device's name.


Change `server.mjs` or the files in `public/` only if the person asks you to. Apps go in `apps/`. Never delete anything in `data/`: those are their notes and recordings.

## Connecting a real watch

`POST /api/pair {"on": true}` (from this computer only) makes the kit answer on the Wi-Fi and returns `urls`: the address a watch opens, with its key. The page shows it as a QR code (`public/qr.js`), which the watch app scans (`android/`, Settings › Connect to a computer). Requests that don't come from this computer need that key (`?key=` once, then a cookie). `{"on": false}` closes it. State is in `data/pair.json`.

`PUT /api/apps/<id> {"hidden": true}` takes a built app off the sphere (its files stay); `false` puts it back.

## Text scan, the camera and the clipboard

`apps/scan` opens the camera, reads the words in a picture on the device (Tesseract, in `apps/scan/vendor/`, about 11 MB) and copies the marked ones. In the watch app the kit's own pages may use the camera and microphone; `Kit.copy(text)` puts text on the watch's clipboard. A camera needs https, localhost or the watch app. Big libraries an app carries go in its `vendor/` folder (`build-web.mjs --no-vendor` leaves them out).

## The command line: `node watch.mjs`

The quickest way to see and move the watch (or the simulator, when no watch is connected). It needs the kit running (`node server.mjs`) and, to move or touch, **Let your Mac drive** on.

| Command | What it does |
|---|---|
| `status` | which watches are connected, and what the watch shows |
| `look` | the screen as labelled boxes: label, left,top, width x height, and the window's size |
| `apps` | every app: id, name, built / blank / removed |
| `asks` | apps asked for on the watch, in the wearer's words, not built yet |
| `log [n]`, `follow` | the last n things that happened; new ones as they happen |
| `go clock\|apps\|log`, `settings`, `setting <name>` | turn to a page, open the Settings app, open one setting |
| `open <app>`, `note <app>` | open a built app, or its note |
| `back`, `crown` | close what is open or go a page back; press the side button |
| `tap <label>` or `tap <x> <y>` | tap a box `look` lists (the start of its label is enough), or a point from 0 to 1 |
| `type <text>`, `spin <dx> <dy>`, `wireframe on\|off` | type into the open field, turn the sphere, draw the boxes on the watch |
| `reload` | load the kit's pages again on the watch, after you change them |

A good loop: `look`, act, `look` again. `look` shows the kit's own screens; inside an app it shows only the app's frame, so have the app report with `Kit.log(...)` and read it with `log`. A connected watch loads `apps/` live from this computer, so an app edit shows on the next `open`; a change to the kit's own pages needs `reload`.

## Update

The **Update** sphere opens one banner, "Update REMO". In the watch app a tap asks the kit's site for `version.txt` (a build number), and if it is newer, downloads `remo3000-watch.apk` and hands it to the watch, which asks the person to tap Install. Nothing else is sent. To publish a build: put the APK and a `version.txt` holding its number (the first number in `android/VERSION`) side by side on the site.
