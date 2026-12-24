# The watch

Everything here was found by using and probing one of these watches in November and December 2026.

## Spec sheet

"Measured" means read on the watch itself while building this kit. "Maker" means the maker's published figure, not checked here.

| | | |
|---|---|---|
| **Screen** | 2.4 inch AMOLED, a rounded square | Maker |
| **Resolution** | 480 × 480 pixels; about 360 × 360 CSS pixels in the browser (pixel ratio about 1.33) | Measured |
| **Corners** | Radius about 43% of the width: content in the corners is cut off | Measured |
| **Touch** | Two fingers | Measured |
| **Processor** | Four cores | Measured |
| **Memory** | 3 GB (the browser reports about 2 GB to pages) | Maker / measured |
| **Storage** | 32 GB | Maker |
| **Camera** | 5 megapixels, on a hinge that turns about 190°: it can face you (video calls) or face outward (photos, scanning codes) | Maker |
| **Battery** | 1,350 mAh; a full charge in about 80 minutes | Maker |
| **Cellular** | 4G LTE, one SIM. FDD bands 2, 4, 5, 7, 12, 17, 28; TDD bands 34, 38, 39, 40, 41. No band 66, no band 71 | Measured |
| **Wi-Fi** | Yes | Measured |
| **Location** | GPS (several satellite systems) and a compass | Maker |
| **NFC** | Reads plain 13.56 MHz ID cards | Measured |
| **Buttons** | A turning crown (arrives in apps as the F9 key) and one side button (not delivered to apps) | Measured |
| **Microphone, speaker** | Both; the recorder makes AAC, about 4 KB a second of speech | Measured |
| **System** | Android 8.1, with Google Play | Measured |
| **Browser for web pages in apps** | Chrome 101 (WebView) | Measured |
| **Water** | IP67 according to one report | Not confirmed |

The make and model are left out on purpose, along with where it is sold. Nothing you build needs them.

## Hardware

- A square 4G Android watch with a rounded screen, a turning crown and one side button. Its make and model are left out of this kit on purpose; nothing you build needs them.
- **Processor and memory**: four cores, about 2 GB of memory.
- **Screen**: 480 × 480 pixels, a rounded square ("squircle") whose corner radius is about **43%** of its width. In the browser it is about **360 × 360 CSS pixels**. Anything placed in the corners gets cut off, so keep important things inside the curve.
- **Touch**: up to two fingers (pinch works).
- **Buttons**: the crown arrives in apps as the **F9** key. The other side button is not delivered to apps. The system treats it as Home and opens the built-in voice recorder. The crown is ignored while the screen is truly off, so it can't wake the watch from off.
- **NFC**: real, reads plain (unencrypted) 13.56 MHz ID cards.
- **Graphics are the limit.** Page code is fast (a frame in about 2–3 ms); the GPU is what stutters. Animate with CSS `transform` and `opacity` only, keep canvases small, and stop animating when nothing changes. Screen recording or mirroring roughly doubles the drawing cost.

## Software

- **Android 8.1**, with the **Chrome 101** WebView for in-app web pages. That means no `dvh` units, no `:has()`, no `color-mix()`. Plain ES2020 JavaScript, CSS grid/flex and WebGL 1 work.
- **Google Play** is there (Play Store, Play Services, Gboard, Maps), but the launcher hides the Play Store icon. Apps can still open it.
- **Sideloading APKs works.** Each update needs a manual **Install** tap on the watch.
- **No ADB, no developer options, no root.** The usual ways to turn them on were all tried and none work. So you can't change other apps, screen density or overscan. Build your own app or web pages instead.
- Fully turning the screen off brings up the PIN lock.

## Internet (4G and Wi-Fi)

- **LTE bands**: FDD 2, 4, 5, 7, 12, 17, 28 and TDD 34, 38, 39, 40, 41. **No band 66 and no band 71** (T-Mobile's 600 MHz indoor band), so T-Mobile-only SIMs can be weak indoors. If you choose a watch, ask for 66 and 71.
- **A SIM that works**: a multi-network IoT data SIM (Hologram) roaming on AT&T, T-Mobile and Verizon. On the watch, set the APN:
  - Name and APN: `hologram`; no username or password.
  - **APN protocol: IPv4**, and **APN roaming protocol: IPv4**. The default "IPv4/IPv6" connected but passed almost no data.
  - Mobile data **on**, data roaming **on**.

  Result: about 120–380 ms round trips and 5–9 Mbps on Verizon bands 2 and 4.
- Don't change **Network Mode** or the band list in the watch's service menu unless you know why; it can stop the SIM working.
- Android's "is mobile data connected" flag is false whenever Wi-Fi is connected, even with the Mobile data switch on. Don't read it as "mobile data is off".

## Microphone

- In the watch's browser the microphone needs `https` or `localhost`. Over plain `http` it is refused.
- The watch's own recorder records **AAC**. 13 seconds of speech is about 55 KB, which sends quickly even on 4G.

## Data on cellular

On a pay-per-MB SIM, pictures are what cost; voice and text barely register. Rough sizes:

| What | About |
|---|---|
| Streaming the watch's screen somewhere (screen mirroring) | ~40 MB an hour at one picture every 5 seconds. An animated screen changes all the time, so it never stops on its own. **Don't stream the screen over cellular.** |
| Showing a live picture from another computer on the watch | Several MB a minute while it moves |
| Installing an app update (an APK) | Several MB each (a small web-view app is about 9 MB). Download on Wi-Fi. |
| A web page with images, first load | 0.1–1 MB. Cache it and it's free after that. |
| A voice note (AAC) | ~4 KB a second of speech (13 seconds ≈ 55 KB) |
| Text, taps, a log line | A few KB |

Android tells an app it is on a metered (cellular) network with `ConnectivityManager.isActiveNetworkMetered()`; in a web page, `navigator.connection.type` is `"cellular"` on the watch's Chrome. Check it before anything heavy. IoT SIMs pause when their balance runs out, so turn on auto-refill, and use the SIM provider's dashboard to see real use.
