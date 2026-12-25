<p align="center"><img src="public/logo.png" alt="REMO3000" width="460"></p>

# Watch Kit

**A blank slate for the 4G square watch.** You say what each app should be, by typing or by voice, and your coding agent builds it. The kit comes with a simulator, a clock, eleven small starter apps to change and learn from, the settings every program on the watch needs, and a live link so your computer (or your agent) can see the watch's screen and drive it.

[WATCH.md](WATCH.md) describes the watch: its screen, its software, cellular, and its limits. The watch's make and model are left out on purpose, so neither you nor your agent needs them.

## Start

You need [Node.js](https://nodejs.org) 18 or newer. Nothing else gets installed.

- **Mac:** double-click `start.command`
- **Windows:** double-click `start.bat`
- **Anywhere:** `node server.mjs` (or `npm start`)

Then open http://localhost:4400. The watch sits on the left, with a panel beside it (**Live · Log · Wireframe**), and a little REMO floats in the lower right corner: click him for the tools.

There is also a hosted copy, **REMO3000 Watch**, at https://remo3000.com/watch/design/. It is a shared, open project: see [Privacy](#privacy) before you use it.

## On the watch

Three pages. Swipe sideways, tap the dots, or press the crown.

1. **Clock.** A plain white analogue face. Tap it and twelve orbs open round the edge, one per hour. Tap an empty orb to put one of your apps there; tap a full one to open it; hold one to change or remove it. Tap the middle to close them.
2. **Apps.** The app ball: sixty shaded white spheres on a ball you can turn and flick, fading into the black towards the back. Your apps sit on it with black icons. Tap one and it comes to the middle with a ring and its name; tap it again to open it. An empty sphere, tapped twice, lists the apps you can put there (or **New blank app**); hold an app to change or remove it. **Settings** and **Update** are on the ball too. In the watch app the ball is drawn by the app itself, which is much smoother.
3. **Log.** Everything that happened, newest first.
**Settings** (the gear on the sphere). The base for anything you build:

| Setting | What it does |
|---|---|
| **Internet** | Online or not, Wi-Fi or cellular, and a test that measures round trip and download speed (on cellular it asks first: the test uses 256 KB) |
| **Mirror to your Mac** | Shows the watch's screen in the simulator. Sends what the screen shows, never pictures, about 1 KB per change. Pauses on cellular unless you allow it |
| **Let your Mac drive** | Lets the simulator, or your agent, tap, swipe, open apps and type on the watch |
| **Microphone** | Records 4 seconds, shows the level, plays it back |
| **Display & touch** | Screen size, pixel ratio, and a pad that shows every finger |
| **Device** | Browser, Android version, cores, memory, battery, time zone |
| **Data use** | What this session sent and received, by kind |
| **Storage** | Apps, notes, voice notes; clear the log |
| **Google Play** | Opens the Play Store on the watch (its home screen hides the icon), or searches it, so you can add Android apps beside your own |
| **For developers** | The wireframe switch and the API |
| **About** | The version |

## The starter apps

Ten small apps come built, each a single short page in `apps/<name>/index.html`. Open one, change a line, reload.

| App | What it shows you |
|---|---|
| **Voice to text** | Tap the mic and talk; it keeps listening until you stop it. Copy, send or throw away the text; the gear sets the text size |
| **REMO** | The little REMO lives here: tap him, pick him up, throw him, drop him |
| **Notes** | A list, a text field, saving |
| **Timer**, **Stopwatch** | Time, the main button, vibration |
| **Calculator** | A grid of keys inside the screen's curve |
| **Counter** | The smallest app that remembers something |
| **Flashlight** | A full-screen colour |
| **Draw** | A big canvas: one finger draws, two pinch to zoom; pull tab with colours, thicknesses, eraser; undo and redo |n one finger |
| **Dice** | Animation |
| **Blank app** | The kit's pieces in one page: copy this folder to start your own |

Voice to text uses the browser's own speech recognition. It works in Chrome on a computer. On the watch it needs Google's speech service and the microphone, which only work over `https` or `localhost` (see below); if they aren't there, the app says so.

## REMO's tools

Click the little REMO in the lower right corner.

| Tool | What it does |
|---|---|
| **Redline** | Draw red over whatever is on the screen, then press **Snap**. The picture, lines and all, is copied to your clipboard: paste it into the chat with your agent to show exactly what you mean. The lines then go. Hold Shift for a straight line; Cmd/Ctrl+Z takes one back; Enter snaps; Escape leaves. |
| **Apps** | The panel becomes a board with every app as one watch frame. Click a frame for that app's whole wireframe, with each part numbered, and a box for notes on it: what should change, and what it should do. The notes are kept with the app. **Copy for chat** copies that app's wireframe and your notes. |
| **Wireframe** | Outlines the labelled parts on the watch. |
| **Privacy** | What happens to what you make. |
| **Agent briefing** | The panel becomes one page with everything a coding agent needs to know about the watch and the kit: the screen, the browser and its limits, how to build an app, how to see and drive the watch, what data costs, and, at the end, everything you have asked for (each app's note and wireframe notes). **Copy** puts it on the clipboard. An agent can fetch the same page at `GET /api/briefing`. |

The briefing never names the watch. The kit doesn't show the model anywhere, and doesn't pass it to your computer or your agent.

## Building the apps with your agent

Open this folder in your coding agent (Claude Code, Cursor, anything) and say:

> Read AGENTS.md and WATCH.md, then build the apps the notes ask for.

It reads each note and voice note and builds `apps/<id>/index.html`. The ball turns white and a tap opens it. Next time you start the kit, everything is where you left it.

## On the real watch

Put the watch and your computer on the same Wi-Fi, then start the kit so the watch can reach it:

```
node server.mjs --lan
```

It prints an address like `http://192.168.1.20:4400/?watch=1`. Open it in the watch's browser and the kit fills the screen. To see and drive the watch from your computer:

1. On the watch: **Settings › Connect to a computer › Mirror to your Mac** on, and **Settings › Connect to a computer › Let your Mac drive** on.
2. On the computer, in the **Live** panel: **Follow the real watch** on. Turn **Drive the real watch** on too, and your clicks on the simulator happen on the watch.

Things to know:
- The watch's browser only allows the microphone on `https` or `localhost`. Over plain Wi-Fi, typed notes work but recording doesn't. Record from the computer, or put the kit behind https (a tunnel, for example).
- With `--lan`, anyone on that Wi-Fi can read and write the notes. Driving only works while the watch has it switched on. Use it on a network you trust, and stop the kit when you're done.
- On a pay-per-MB SIM, pictures are what cost. The kit never sends pictures. See WATCH.md › Data on cellular.

## Privacy

Run on your own computer, the kit keeps everything in this folder (`data/`) and sends nothing anywhere.

The hosted copy at remo3000.com/watch/design is different on purpose: it is a shared, open project, and what is made there helps develop programs for communal use, in an open source way. As of this version it keeps your work in your own browser. The full text is in [public/privacy.html](public/privacy.html). If you don't want to take part, do what you are doing now: copy this repository and run it on your own device.

To host a copy yourself, `node build-web.mjs` puts a plain static site in `dist/`.

## The design

The look follows the round-watch guidance of Wear OS (Material 3 Expressive) and Apple's watchOS:
- true black and one accent colour;
- margins in percent, so nothing clips on the rounded screen;
- one screen-height per page;
- full-width pill rows that shrink toward the edge as they scroll;
- a main button that hugs the bottom edge;
- a small clock at the top;
- the app ball: sixty shaded white spheres with black icons, fading towards the back (`public/ball.js`, and `android/…/AppBall.java` in the watch app).

The styles are in `public/kit.css`. Change the colours at the top of the file.

## What's in here

| | |
|---|---|
| `start.command`, `start.bat` | double-click to start |
| `server.mjs` | the local server and its API (no dependencies) |
| `public/` | the watch interface and the simulator (`index.html`, `kit.css`, `kit.js`), REMO's tools (`tools.js`), `app.js` (a small helper for apps), `web.js` (stands in for the server on a hosted copy), `privacy.html` |
| `build-web.mjs` | makes the hosted page in `dist/` |
| `watch.mjs` | a command line for the watch: `node watch.mjs help` |
| `apps/` | the starter apps and the ones your agent builds, one folder each |
| `data/` | made on first start: your notes (`apps.json`), voice notes (`audio/`), the log (`log.jsonl`), the wireframe (`layout.json`), the clock's orbs (`home.json`), what each app saved (`store/`) |
| `WATCH.md` | the watch: hardware, software, cellular, data use, limits |
| `AGENTS.md` | instructions for your coding agent |

## Licence

MIT. See [LICENSE](LICENSE).

REMO3000 Watch is a product of [Vekero LLC](https://vekero.com/), one of its product lines alongside [Vectero](https://vekero.com/vectero).

## Connect a watch on remo3000.com, with an account

The REMO Watch page (remo3000.com/watch) shows a QR code. On the watch, open **Settings › Connect to a computer** and tap **Scan**. The two are linked: **Mirror to your Mac** and **Let your Mac drive** can now be turned on, on the watch. The page then asks for a username and a password; the watch is logged in with them too, and what you make (app names and notes, their places, what apps save) follows you to every screen you log in on. The accounts themselves are run by the website, not by this repository: a kit on your own computer has none and needs none.

## Connect a watch by scanning a code

On the computer, open the kit and press **Connect a watch** (Live tab). The kit starts answering on your Wi-Fi and shows a QR code holding its address and a key. On the watch, in the REMO3000 Watch app, open **Settings › Connect to a computer** and point the camera at the code. Say yes, and the watch shows the kit that runs on your computer: you can mirror it, drive it, and see apps the moment you change them. The app remembers the computer; **Use the kit inside the watch** goes back.

- Without the app, any QR scanner or typing the address into the watch's browser does the same.
- Only a device that carries the key gets in; everything else on the Wi-Fi is refused. **Stop connecting watches** closes it and throws the key away.
- The camera picture is read on the watch and never sent anywhere.
- `node server.mjs --lan` does the same from the start and prints the address.

## The kit as an app on the watch

`android/` turns the kit into a small Android app, **REMO3000 Watch**: the kit's pages are packed inside it, until you connect it, it has no account and talks to no server, and what you make stays in the app. It is a plain app, not a home screen, so the watch's own launcher and Settings stay as they are.

```
sh android/build.sh
```

That makes `android/remo3000-watch.apk` (needs a JDK 17 and the Android command-line tools; see the top of the script). A ready-built copy is at https://remo3000.com/watch/remo3000-watch.apk: open that address in the watch's browser and allow the install. After you change an app, build again and install over it.
