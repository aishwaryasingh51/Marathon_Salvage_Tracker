# Marathon Salvage Tracker — Project Guide

## Overview

Marathon Salvage Tracker is a static web application (HTML, CSS, JS) designed to be hosted on **GitHub Pages**. It helps players of the game Marathon identify the best farming zones by tracking which salvage materials they need and showing which maps contain the most overlap.

The app is inspired by the design in `Marathon Salvage Source.png`.

---

## Project Structure

```
index.html            # entry; loads lib.js (classic) then script.js (module)
lib.js                # ALL pure logic, no DOM: globalThis.MST + module.exports
script.js             # UI wiring only (rendering, events, intro, settings)
features.css          # all v2 styles (loaded after style.css; style.css is the base look)
style.css             # base brutalist theme
smoothCursor.js/.css  # custom cursor (rAF stops when settled; off on touch/reduced motion)
data/salvage.json     # schema v2 data (see docs/SCHEMA.md); hand-edited
tools/validate-data.js   # node tools/validate-data.js [file]  (exit 1 + messages if invalid)
tools/convert-legacy.js  # one-off: marathon_salvage.json -> data/salvage.json
tests/*.test.js       # node:test suites
manifest.webmanifest  # PWA manifest (relative URLs only)
sw.js                 # service worker (site root)
icons/                # icon-192/512, icon-maskable-512, apple-touch-icon-180 (PNG)
marathon_salvage.json/.xlsx  # legacy, unused
```

No npm, no bundler. Tests: `node --test tests/`. Validate data: `node tools/validate-data.js data/salvage.json`.
Run locally: `python3 -m http.server 8765` (fetch needs HTTP).

## Data and persistence

- Data: `data/salvage.json`, schema v2 (docs/SCHEMA.md). Items keyed by kebab `id`; `locations` (map + zones) and `sources` (containers). Items with no `locations` appear in the GLOBAL card. Header shows `DATA // <game_version> <update_name>`.
- Storage key `marathon_salvage_v2`: `{schema:2, list:{<id>:{target,have}}, settings:{squadShare:false,bootIntro:true,sound:false,customCursor:true}}`.
- Migration: on first load the old key `marathon_salvage_tracked` (names) is matched by name/alias to ids (target 1, have 0). The old key is never modified. Unknown ids stay in storage; a note shows "N items no longer in database" with a FORGET button.
- All storage access is try/catch with an in-memory fallback.

## Features (logic in lib.js, wired in script.js)

Quantities (-/+ target, +1 looted; complete when have >= target, excluded from ranking); clicking a tracked result untracks it; every removal has a 6s UNDO toast that re-inserts only the removed entries (later edits such as +1 LOOTED are kept); items with empty `verified_by` show an `UNVERIFIED` tag (results, zone rows, details, where details also says it is not yet confirmed); items whose locations are all unknown maps appear in GLOBAL; CLEAR COMPLETED / CLEAR ALL (2-step, 4s); map cards ranked by incomplete count then remaining qty with a `#1 DROP` badge, items grouped by zone (`ANYWHERE ON MAP` fallback); GLOBAL / CONTAINERS card grouped by source; filter bar (rarity, faction, map, tracked only, show retired) combined with search (also matches zone/source/alias); details footer bar (desktop) / bottom sheet (mobile); settings gear (Squad share off by default, boot intro, replay boot); share link `#list=id:target:have,...` always prompts REPLACE/MERGE/IGNORE; export/import JSON; intro skippable (click/Esc/Enter/Space), 6s failsafe, skipped under prefers-reduced-motion; `/` focuses search, Esc closes/clears; aria-live announcements; item text is only set via textContent. Touch: tapping a tracked row opens its controls incl. REMOVE; below 820px panes stack and the body scrolls.

## PWA (installable web app)

- Files: `manifest.webmanifest`, `sw.js`, `icons/*.png`, registration + install button logic at the end of `script.js`, install block (`#installBlock`) in the settings panel, safe-area CSS at the end of `features.css`.
- All URLs are relative: the site lives at a GitHub Pages subpath (`/Marathon_Salvage_Tracker/`) and at localhost root.
- Caching (`sw.js`): precache of the app shell, item by item (a missing file never breaks install). Navigations, `data/salvage.json` and all .js/.css/.webmanifest files are network-first with cache fallback (a deploy lands whole when online, no old-script/new-page mix); images and media are stale-while-revalidate; cross-origin (Google Fonts) is never touched; range requests and 206 responses are never cached; the `.webm` intro is not precached (cached only if a full 200 is fetched). Offline with nothing cached shows a tiny inline page.
- **Cache bump rule:** change `CACHE` in `sw.js` (currently `mst-v3`; bump to the next number) whenever the PRECACHE list changes. Old `mst-*` caches are deleted on activate.
- `?nosw` in the URL skips registration (debugging).
- **Kill switch:** if the worker ever misbehaves, ship an `sw.js` containing only: `self.addEventListener('install',()=>self.skipWaiting()); self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())await caches.delete(k);await self.registration.unregister();for(const c of await self.clients.matchAll())c.navigate(c.url);})()));` Browsers re-fetch sw.js, so clients self-clean on next visit; then remove the registration code from `script.js`.
- Install UX: Chromium shows INSTALL APP after `beforeinstallprompt`; Safari shows a Share -> Add to Dock/Home Screen hint; hidden when already standalone.

## Custom cursor

- `smoothCursor.css` hides the native cursor only under `html.custom-cursor-on`; without that class the native cursor shows. The class is set by `smoothCursor.js` only while the custom cursor is actually running.
- Off entirely for coarse pointer, reduced motion, or the Settings toggle **CUSTOM CURSOR** (`settings.customCursor`, default on; `setCursorEnabled()` is called from `script.js`).
- Throttle fallback (Safari Low Power Mode caps rAF/pointer events near 30fps): during movement the rAF loop collects frame deltas (first 3 frames after each loop restart and gaps over 100ms ignored). Over 24 frames, median delta over 25ms (about 40fps or less) switches to FALLBACK: `custom-cursor-on` removed, dot and ring hidden, loop stopped.
- Recovery: in fallback, pointermove (at most once per 5s) or `visibilitychange` to visible runs a 12-frame rAF probe; median at most 20ms restores the custom cursor. Pure helpers `median`, `isThrottled` and the constants live in `lib.js` (tested).
- Thresholds are hysteresis: 25ms to drop (30fps = 33ms, 60fps = 17ms, so clear of both) and 20ms to recover, so borderline displays do not flap.

## Rarity Color System

Rarity colors are defined as CSS custom properties and referenced in both CSS and JS:

| Rarity    | CSS Variable           | Hex Value  | Visual    |
|-----------|------------------------|------------|-----------|
| Standard  | `--rarity-standard`    | `#A0A0A0`  | Grey      |
| Enhanced  | `--rarity-enhanced`    | `#3fb950`  | Green     |
| Deluxe    | `--rarity-deluxe`      | `#58a6ff`  | Blue      |
| Superior  | `--rarity-superior`    | `#bc8cff`  | Purple    |
| Prestige  | `--rarity-prestige`    | `#ead61a`  | Yellow    |

These colors are applied to:
- Rarity dots in search results (left pane)
- Item border and text color in zone cards (right pane)

---

## Design System

### Theme (Brutalist Sci-Fi)

Directly inspired by the official *Marathon* website (`marathonthegame.com`), the app uses a raw, brutalist sci-fi appearance:
- **Background**: Deep black `#050505` overlaid with a static dotted radial grid (`radial-gradient`), simulating a terminal or military dashboard.
- **Panels & Elements**: Flat `#0a0a0a` backgrounds. Zero border-radius. Borders are sharp and high-contrast (`#2a2a2a`).
- **Typography**: Heavily relies on uppercase lettering (`text-transform: uppercase`) and wide kerning (`letter-spacing: 0.03em`) for a strict, clinical feel. To mimic the official `Shapiro` and `Fraktion Mono` fonts used by Bungie without expensive licensing, we use a curated Google Font stack:
  - **`Space Grotesk`**: Used globally for general text and headers to mimic brutalist geometry.
  - **`Orbitron`**: Used for primary header accents (`h1`, `h2`) and hostile overlay interactions (like `[X] PURGE`).
  - **`JetBrains Mono`**: Used flawlessly for all technical data points, counters, factions, and input fields.
- **Accents**: 
  - Primary: Uses a neon yellow-green `(--accent-primary: #e6ff00)` for active search borders, headers, and UI trimming. This sharply juxtaposes the dark backgrounds.
  - Danger: Uses a stark red `(--accent-danger: #ff2a2a)` for the main 'Salvage Tracker' title and hostile hover states (`[X] PURGE`).

### Layout

- Two-pane horizontal layout (flexbox)
- **Left pane** (`aside.search-pane`): Fixed width 320px — search input + scrollable results list. Features a stark neon accent line along the left edge.
- **Right pane** (`main.tracker-pane`): Flex-grow — header with item count + responsive CSS grid of zone cards (`minmax(320px, 1fr)`). Features bracketed borders (`::after`) on cards to simulate technical readouts.

### Initial Loading Sequence

Upon page load, a seamless screen overlay is shown containing the `marathon_transition.webm` file playing asynchronously.
- The UI sits at a `0` opacity stage underneath the video wrapper via `.hidden-app`.
- Once the `<video>` element emits an `ended` event (or via failsafe clicks or a 6-second timeout), the video fully fades out and `.hidden-app` is stripped away.
- When the app is revealed, a cascading sequence of CSS Keyframes (`@keyframes glitch-in`) forces the UI elements to violently stutter and glitch into existence.
- Using staggered classes (`.delay-1` through `.delay-4`), the panes, headers, search components, and active map zones rapidly clip, scale, and filter-flash in sequence.

### Micro-Interactions

- **Search results**: Hovering highlights the border sharply (`border-color: var(--text-secondary)`). Fast, flat transitions (no scaling).
- **Tracked items**: Hovering instantly swaps the background to stark red (`#ff2a2a`) and reveals a `[X] PURGE` textual overly via `::before`. Zero rounded transitions; very hostile and brutalist.

---

## Hosting on GitHub Pages

This app is fully static. To deploy:

1. Push all files to a GitHub repository
2. Go to **Settings → Pages**
3. Set source to the branch containing `index.html` (e.g. `main`, root directory)
4. The site will be available at `https://<username>.github.io/<repo-name>/`

No build step is required.

---

## Local Development

To run locally:

```bash
cd /Users/Jimmy/Documents/Marathon_Salvage_Tracker
python3 -m http.server 8000
```

Then open `http://localhost:8000` in a browser.

> **Note**: Opening `index.html` directly via `file://` will not work because `fetch()` requires HTTP to load the JSON data.

---

## Key DOM Element IDs

| ID                | Element                  | Purpose                              |
|-------------------|--------------------------|--------------------------------------|
| `searchInput`     | `<input>`                | Search box for filtering salvage     |
| `searchResults`   | `<div>`                  | Container for search result items    |
| `zonesContainer`  | `<div>`                  | Container for dynamically-rendered zone cards |
| `totalItemsCount` | `<div>`                  | Displays "N Items Tracked" counter   |

---

## Future Considerations

- No build tools: do not introduce npm, bundlers or frameworks.
- New data goes in `data/salvage.json`; run the validator and tests before committing.
- New rarities: add to `RARITIES` in lib.js, `RARITY_COLORS` in script.js and a `--rarity-*` var.
- Keep this file updated when structure or behaviour changes.
- Map cards list each tracked item once (under the zone shared by most incomplete items, other zones shown as "ALSO:"); EXPEDITION tag is shown in the details panel only.
