<div align="center">

# MARATHON SALVAGE TRACKER

**Clinical, zero-build salvage & route-ranking tracker updated for Marathon Update 1.3.0 (Symbiosis).**

[![Update 1.3.0 Symbiosis](https://img.shields.io/badge/Update_1.3.0-Symbiosis-e6ff00?style=for-the-badge&labelColor=050505)](data/SOURCES.md)
[![54 Items](https://img.shields.io/badge/54_Items-Sourced-e6ff00?style=for-the-badge&labelColor=050505)](data/salvage.json)
[![Zero Build Vanilla JS](https://img.shields.io/badge/Zero_Build-Vanilla_JS-1a1a1a?style=for-the-badge&labelColor=050505)](#technical-stack)
[![Launch Tracker](https://img.shields.io/badge/Launch_Tracker-Live_App-ff2a2a?style=for-the-badge&labelColor=050505)](https://aishwaryasingh51.github.io/Marathon_Salvage_Tracker/)

<br>

![Marathon Salvage Tracker desktop interface showing Dire Marsh #1 DROP, Perimeter with completed Carbon Wire, and the Compiler Ganglion Contraband telemetry bar](docs/screenshots/desktop-tracker.png)

</div>

---

## Mobile Companion

Run the tracker on your phone alongside your session (`<820px` stacked layout, `44px` touch targets, and a slide-up item intel sheet).

<table>
  <tr>
    <td align="center" valign="top">
      <img src="docs/screenshots/mobile-search.png" width="290" alt="Mobile search view with DATA // 1.3.0 SYMBIOSIS stamp and expanded Rarity, Faction, Map, and View filter chips">
      <br>
      <sub><b>Search &amp; Filters</b> — <code>DATA // 1.3.0 SYMBIOSIS</code> stamp, instant search, and multi-select filter chips.</sub>
    </td>
    <td align="center" valign="top">
      <img src="docs/screenshots/mobile-zones.png" width="290" alt="Mobile Best Zones view with Dire Marsh #1 DROP, expanded 44px touch controls, and Compiler Ganglion bottom sheet">
      <br>
      <sub><b>Best Zones &amp; Intel Sheet</b> — <code>#1 DROP</code> ranking, 44px tap-to-expand controls, and live Contraband readout.</sub>
    </td>
  </tr>
</table>

---

## What Changed for Update 1.3.0 (Symbiosis)

- **54 Salvage Items across 6 Rarities (each linking to item-level source pages):** `Standard`, `Enhanced`, `Deluxe`, `Superior`, `Prestige`, and the new `Contraband` red tier (`Compiler Ganglion`).
- **4 Color-Accented Maps + `GLOBAL / CONTAINERS`:** Ranked route cards for **Perimeter**, **Dire Marsh**, **Outpost**, and **Cryo Archive**, plus a dedicated `GLOBAL / CONTAINERS` card for roaming and activity drops (`UESC Incursion`, `UESC Intercept`, `UESC Supply Drop`, `Priority Hostiles`, `Compiler`).
- **Lossless v1 → v2 Migration:** All **38/38** legacy items from v1 `localStorage` (`marathon_salvage_tracked`) auto-migrate to `marathon_salvage_v2` with their target/looted structure intact, leaving the legacy key untouched.
- **Map & POI Honesty:** Perimeter Reborn POIs (*The Burrows*, *The Reservoir*) and Cryo Archive sectors (*Index*, *Steerage*, *Preservation*, *Biostock*, *Cargo*, *Revival*) are registered in [`data/salvage.json`](data/salvage.json). *The Burrows* and *The Reservoir* currently have no item-specific drop mappings yet, reflecting Update 1.3.0's shift toward broader map-wide pools (see [`data/SOURCES.md`](data/SOURCES.md)).

---

## Features

- **Best Zones Route Brief & `#1 DROP` Ranking:** Maps are ranked by incomplete tracked item count, then remaining quantity needed, with a `#1 DROP` badge on the top zone. Items group by sub-zone (`ANYWHERE ON MAP` fallback) or by container source in `GLOBAL / CONTAINERS`, framed with per-map sector accent colors; multi-zone items render once per map card under their primary zone with `ALSO: <zones>` (zero duplicate controls).
- **Quantities, Loot Progress & Safe Undo:** 1-click tracking starts at target `1`; use `TARGET` `-`/`+` steppers up to `999` and `+1 LOOTED` / `-1` ticks to log extraction progress. Hover `[X] PURGE` on desktop or tap-to-expand `REMOVE` on touch, backed by a scoped 6-second `UNDO` toast, `CLEAR COMPLETED`, and a 2-click armed 4-second `CLEAR ALL`.
- **Instant Search & Brutalist Filters:** Press `/` to jump to search (`Esc` to clear), matching item names, aliases, factions, rarities, zones, and sources. Combine with multi-select `Rarity`, `Faction`, and `Map` chips plus `TRACKED ONLY` and `SHOW RETIRED`.
- **Item Intel Readout:** Inspect any item in the desktop telemetry bar or mobile bottom sheet for `Credits`, `Factions`, `Locations`, `Sources`, `Description`, and Expedition eligibility (`EXPEDITION` tag). Items without `verified_by` provenance URLs display an `UNVERIFIED` badge.
- **Phone-First, Keyboard & Motion-Safe:** Responsive `<820px` stacked layout with `44px` touch targets, automatic custom-cursor disable on touch or reduced motion, focus preservation across re-renders, `aria-live` status announcements, and `prefers-reduced-motion` support that skips the boot video and glitch reveal.
- **Settings (`⚙`), Boot Intro & Optional Squad Share:** Toggle `PLAY BOOT INTRO` or trigger `REPLAY BOOT` anytime. `SQUAD SHARE` is **OFF by default** in Settings — enabling it reveals `COPY SHARE LINK` (`#list=...`), `EXPORT JSON`, and `IMPORT JSON`. Opening an incoming shared link always prompts `Replace`, `Merge`, or `Ignore`.

---

## Quick Start & Keyboard Shortcuts

1. **Search or Filter:** Press `/` and type a salvage name, zone, source, or faction — or open `FILTERS` to narrow by rarity, faction, or map.
2. **Track & Set Targets:** Click an item to add it (or tap to inspect first on touch), then set your needed quantity with `TARGET` `-`/`+`.
3. **Follow `#1 DROP`:** Check **Best Zones** to see which map clears the most remaining items in one run.
4. **Tick Progress:** Hit `+1 LOOTED` as you extract; completed items mark `✓` and stop counting toward active drop priority; clear finished rows anytime with `CLEAR COMPLETED`.

| Key | Action |
| --- | --- |
| `/` | Focus search input |
| `Esc` | Skip boot intro; dismiss share prompt (Ignore), close settings or mobile intel sheet, or clear search |
| `Tab` / `Enter` / `Space` | Navigate controls, toggle items, or skip the boot intro |

---

## Data Registry, Credits & Local Development

- **Registry & Sources:** [`data/salvage.json`](data/salvage.json) (schema v2), [`docs/SCHEMA.md`](docs/SCHEMA.md), and [`data/SOURCES.md`](data/SOURCES.md)
- **Validator:** [`tools/validate-data.js`](tools/validate-data.js)
- **Tests:** [`tests/lib.test.js`](tests/lib.test.js)

Run the test suite, validate the salvage registry, or serve locally (HTTP is required for `fetch`):

```bash
node --test tests/
node tools/validate-data.js data/salvage.json
python3 -m http.server 8765
```

### Data & Reference Credits

All item descriptions and the v2 JSON structure are original work synthesized and cross-checked across these references without bulk copying:

- [Bungie Official Update 1.3.0 (Symbiosis) Patch Notes](https://www.bungie.net/7/en/News/article/marathon_update_1_3_0)
- [TauCeti.GG Salvage Database](https://tauceti.gg/db/salvage)
- [MarathonMeta.GG Salvage Table](https://marathonmeta.gg/salvage)
- [MetaForge Salvage Database](https://metaforge.app/marathon/database/salvage/page/1)

---

## Design Philosophy & Technical Stack

| Layer | Implementation |
| --- | --- |
| **Palette & Geometry** | `#050505` deep black, `#e6ff00` acid primary, `#ff2a2a` purge red, `0px` corners, bracketed technical borders |
| **Typography** | `Space Grotesk`, `Orbitron`, and `JetBrains Mono` |
| **Frontend** | Vanilla HTML5, CSS3, and ES6 JavaScript (`lib.js` pure logic + `script.js` UI wiring) |
| **Storage & Hosting** | Browser `localStorage` (`marathon_salvage_v2` with automatic v1 migration), zero-build GitHub Pages |

---

Inspired by [marathonthegame.com](https://marathonthegame.com/). Fan-made community tool — not affiliated with Bungie.
