# Changelog

## 0.3.0

- **Station Clock**, a card for native dashboards: the same clock. Its settings are Face, Mountains, Numbers and Second hand. The second hand sweeps and waits at twelve, as on the screensaver. It is off by default: it redraws the card all the time, which uses more power and can slow a small device. Without it, the card draws only once a minute. Automatic wears the Day face on a light dashboard and the Night face on a dark one.
- The screensaver hasn't changed.
- The plugin now asks for the **dashboard.card** permission, which lets it bring the card.
- Needs Kiosk Satellite 2026.12.3 or newer.

## 0.2.0

- **Face: Automatic**, the default for new installs: the Day face by day, and the Night face when the room goes dark, with a two-second cross-fade while the hands keep moving. An existing install keeps the face it has until you choose Automatic.
- With Automatic, the light sensor decides, at 5 lux like the stock Clock, or a time window (22:00 to 07:00) if you prefer. A tablet without a light sensor uses the window. The settings are in the new **Night** group.
- At night the corner widgets and At a Glance row take the Night face's own grey, so they sit as quietly as its markings. The colour is a setting.
- The clock now asks for the **host.read** permission, to read the light sensor and which screensaver is on screen. It reads nothing else.
- Needs Kiosk Satellite 2026.11.6 or newer.

## 0.1.3

- The clock page draws its face with DOM calls instead of writing it as HTML, so no setting can ever become markup. The face looks exactly as before.

## 0.1.2

- The clock page now checks its settings itself: a hand colour is used only when it is written as `#RRGGBB`, and the face only when it is Night or Day; anything else falls back to the face's own colours. Kiosk Satellite already passed only checked settings, so this hardens the page rather than fixing anything that could happen in the app.

## 0.1.1

- Needs Kiosk Satellite 2026.10.23 or newer.
- README: Installation (from Community Plugins, by address, or from a ZIP) and Data sections.

## 0.1.0

- First release: the station clock with its stop-to-go movement, the face drawn as SVG, the optional Alpine ridge, hour numbers, custom hand colours, size and slow drift.
