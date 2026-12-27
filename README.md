<p align="center"><img src="assets/icon.png" width="128" alt="Alpine Clock icon"></p>

<p align="center"><a href="https://ko-fi.com/missingfoss"><img src="https://img.shields.io/badge/Ko--fi-support-FF5E5B?logo=kofi&logoColor=white" alt="Support on Ko-fi"></a></p>

# Alpine Clock

A station-style clock for [Kiosk Satellite](https://github.com/jxlarrea/kiosk-satellite), as a screensaver and as a card on native dashboards. The second hand sweeps the dial in 58.5 seconds and waits at twelve for the minute, the stop-to-go movement railway clocks have used since 1944; then the minute and hour hands step on together. An optional Alpine ridge runs across the lower half of the face.

<!-- screenshots:start -->
## Screenshots

<p align="center"><img src="docs/screenshots/night.webp" alt="Alpine Clock at 10:08. Every setting at its default"><br><sub>Every setting at its default</sub></p>

<table>
<tr><td width="50%" valign="top"><img src="docs/screenshots/day.webp" alt="Alpine Clock at 10:08. Face: Day"><br><sub>Face: Day</sub></td><td width="50%" valign="top"><img src="docs/screenshots/night-quarters.webp" alt="Alpine Clock at 10:08. Numbers: 12 · 3 · 6 · 9"><br><sub>Numbers: 12 · 3 · 6 · 9</sub></td></tr>
<tr><td width="50%" valign="top"><img src="docs/screenshots/day-all-hours.webp" alt="Alpine Clock at 10:08. Face: Day · Numbers: All hours"><br><sub>Face: Day · Numbers: All hours</sub></td><td width="50%" valign="top"><img src="docs/screenshots/night-no-mountains.webp" alt="Alpine Clock at 10:08. Mountains: off"><br><sub>Mountains: off</sub></td></tr>
<tr><td width="50%" valign="top"><img src="docs/screenshots/custom-hands.webp" alt="Alpine Clock at 10:08. Custom hand colours: on · Hour hand: #F2D16B · Minute hand: #F2D16B · Second hand: #4FC3F7"><br><sub>Custom hand colours: on · Hour hand: #F2D16B · Minute hand: #F2D16B · Second hand: #4FC3F7</sub></td><td width="50%" valign="top"><img src="docs/screenshots/stop-to-go.webp" alt="Alpine Clock, animated. Every setting at its default"><br><sub>Every setting at its default</sub></td></tr>
<tr><td colspan="2" align="center"><img src="docs/screenshots/small-screen.webp" width="480" alt="Alpine Clock at 10:08. 960 × 480 screen · Every setting at its default"><br><sub>960 × 480 screen · Every setting at its default</sub></td></tr>
</table>

All at 10:08, with Slow drift off and Face: Night unless shown; every other setting at its default. Regenerate with `python3 tools/screenshots.py`.
<!-- screenshots:end -->

## Requirements

Android 7.0 or newer, on any device where Kiosk Satellite can show a screensaver. (An Echo Dot running Kiosk Satellite has no screen, so no screensaver.) Kiosk Satellite 2026.12.3 or newer.

## Settings

Under **Plugin Manager → Alpine Clock**:

- **Face**: Automatic (the default for a new install: the Day face by day, the Night face at night, with a two-second cross-fade between them), Night (dark) or Day (light). The screen around the clock stays black. An install from before Automatic keeps the face it had;
- **Mountains**: the Alpine ridge across the lower half of the face, on by default;
- **Numbers**: none (the default), 12 · 3 · 6 · 9, or all hours, in place of those hours' marks. The minute dots stay;
- **Custom hand colours**: off, the hands follow the face. On, choose the **Hour hand**, **Minute hand** and **Second hand** colours;
- **Size**: how much of the screen's shorter side the clock fills;
- **Slow drift**: moves the clock a little each minute, round a small circle once an hour.

Under **Night**, shown with **Face: Automatic**:

- **Decide by**: **Light sensor** (night at or below **Dark below**, 5 lux by default, and day again above it by a quarter, as the stock Clock does) or **Time window** (**From** 22:00 **To** 07:00 by default). A tablet without a light sensor uses the time window;
- **Night: widgets colour**: the corner widgets and At a Glance row at night, the Night face's own grey (#9AA29D) by default. By day they keep their own colours.

Kiosk Satellite's own Night mode belongs to its Clock screensaver alone, by design: it isn't reported to plugin screensavers, so **Decide by** is what decides.

Choose **Alpine Clock** under **Screensaver → Screensaver mode**. The clock follows the tablet's time and stores nothing. The face is drawn once; between minutes only the second hand moves, as a CSS animation. The numbers use the system font, so no font is shipped.

### The dashboard card

On a native dashboard, choose **Add card** and pick **Station Clock**. It is added 6 columns wide and 3 rows high, and the clock is as large as the card allows. Each card has its own settings, apart from the screensaver's:

- **Face**: Automatic (the default: Day on a light dashboard, Night on a dark one), Day or Night;
- **Mountains**: on by default;
- **Numbers**: none (the default), 12 · 3 · 6 · 9, or all hours;
- **Second hand (uses more power)**: off by default. Without it, the card draws once a minute. With it, the card redraws all the time it is on screen, which uses more power and can slow a small device.

A tap does what the card's own **Tap** setting says. The numbers use the system font from Kiosk Satellite 2026.12.37, and the font of the dashboard's skin before that.

## Installation

### Community Plugins (Recommended)

Alpine Clock is listed in [Community Plugins](https://kiosksatellite.com/plugins/). Use the button below to open it in your Kiosk Satellite and install it.

[![Install in Kiosk Satellite](https://kiosksatellite.com/img/badges/plugin-add.svg)](https://kiosksatellite.com/redirect/plugin/?repository=missing-foss/alpine-clock)

Or search for `Alpine Clock` in **Settings > Plugin Manager > Browse plugins** in Kiosk Satellite.

### Manual

1. Open **Settings > Plugin Manager** in Kiosk Satellite and turn on **Enable Plugins**.
2. Choose **Add plugin**, paste `https://github.com/missing-foss/alpine-clock` and choose **Preview**.
3. Review the plugin and choose **Trust and install**.

### From a ZIP

For testing, build the ZIP (below) and use **Plugin Manager → Developer Tools → Install from ZIP**. Each CI run also keeps the package as its `alpine-clock-plugin` artifact; the downloaded file installs as it is, without unzipping.

## Data

Alpine Clock sends no data anywhere and makes no network request. Besides its own files, it reads the light sensor and which screensaver is on screen, for Face: Automatic; that is why it asks for the **host.read** permission. It reads nothing else through it.

## Develop

You need Python 3, JDK 17 or newer, Node.js 18 or newer, and an Android SDK with a platform and build-tools (`ANDROID_HOME` set).

```sh
python3 tools/test.py                            # every test
python3 tools/build.py --android-platform 35     # dist/alpine-clock-<version>.zip
```

The build also writes the ZIP's SBOM beside it, `alpine-clock-<version>.zip.cdx.json` (CycloneDX 1.7, by `tools/sbom.py`), and `SHA256SUMS` over both. Nothing third-party goes into the ZIP, so the SBOM lists the plugin alone, with the ZIP's SHA-256. It fails if the ZIP gains an entry that `tools/sbom.py` doesn't name as the plugin's own (each file by name): a new file has to be looked at there, and listed in the SBOM if it isn't the plugin's own.

`tools/test.py` runs:

- the plugin against the SDK without a device;
- the movement (`assets/clock/movement.js`), the face's geometry (`assets/clock/face.js`) and the card's template (`assets/cards/clock.json`) in Node;
- the build tools' own tests.

`tools/screenshots.py` renders the Screenshots above from `assets/clock/` at a fixed time, and rewrites their captions from the settings each shot uses. It needs Chromium (or Chrome) and ffmpeg with libwebp; run it again when the face changes.

The card is `assets/cards/clock.json`, a template Kiosk Satellite draws itself. `node tools/card.js` writes it from `face.js`; run it again when the face changes, or the tests fail.

The screensaver is `assets/clock/`: an HTML page, with `movement.js` turning the time into the hands' angles and `face.js` drawing the face as SVG. The Java plugin publishes the page with its settings, and with Face: Automatic decides when it is night (`NightRule.java`).

The icon's source is `art/icon.svg`. Render it with `rsvg-convert -w 256 -h 256 art/icon.svg -o assets/icon.png`.

## Support

Alpine Clock is free. If it keeps good time on your wall and you'd like to support its development, you can on [Ko-fi](https://ko-fi.com/missingfoss).

## Licence

[Apache-2.0](LICENSE), as the plugin template and SDK it builds on.
