# Marathon Salvage Tracker — Project Guide

## Overview

Marathon Salvage Tracker is a static web application (HTML, CSS, JS) designed to be hosted on **GitHub Pages**. It helps players of the game Marathon identify the best farming zones by tracking which salvage materials they need and showing which maps contain the most overlap.

The app is inspired by the design in `Marathon Salvage Source.png`.

---

## Project Structure

```
Marathon_Salvage_Tracker/
├── index.html                  # Main HTML entry point
├── style.css                   # All styling (vanilla CSS, dark theme, glassmorphism)
├── script.js                   # All application logic (search, tracking, ranking, persistence)
├── marathon_salvage.json       # Salvage item database (generated from .xlsx)
├── marathon_salvage.xlsx       # Original source data (Excel spreadsheet)
├── Marathon Salvage Source.png  # UI design inspiration reference image
├── marathon_transition.webm    # Transition animation asset
└── claude.md                   # This file — project documentation
```

---

## Tech Stack

- **HTML5** — semantic structure, single `index.html` page
- **Vanilla CSS** — no frameworks; uses CSS variables for theming
- **Vanilla JavaScript** — no frameworks; uses `fetch`, `localStorage`, DOM APIs
- **Google Fonts** — `Space Grotesk`, `JetBrains Mono`, `Orbitron` (mimicking the official Marathon UI fonts)
- **Hosting** — designed for GitHub Pages (fully static, no server needed)

---

## Data Model

### Source: `marathon_salvage.json`

Generated from `marathon_salvage.xlsx` via a one-time Python conversion:
```bash
python3 -c "import pandas as pd; df = pd.read_excel('marathon_salvage.xlsx'); df.to_json('marathon_salvage.json', orient='records')"
```

Each record has these fields:

| Field           | Type   | Example                                                          |
|-----------------|--------|------------------------------------------------------------------|
| `Salvage Name`  | string | `"Alien Alloy"`                                                  |
| `Rarity`        | string | `"Prestige"` (one of: Standard, Enhanced, Deluxe, Superior, Prestige) |
| `Faction`       | string | `"Traxus, Mida, Sekiguchi"`                                     |
| `Source`         | string | `"Cryo Archive, Locked Room (Prestige)"`                         |
| `Price`          | number | `2500`                                                           |
| `Description`   | string | `"An unusual material with metallic and biological properties."` |

### If the Excel file is updated

Re-run the conversion command above to regenerate `marathon_salvage.json`. The app reads from the JSON file at runtime.

---

## Core Application Logic

### Maps (Zones)

There are exactly **4 maps** used for zone ranking:

```javascript
const MAPS = ["Perimeter", "Dire Marsh", "Outpost", "Cryo Archive"];
```

### Zone Matching

An item is considered available on a map if the map name appears as a substring in the item's `Source` field (case-insensitive). For example:
- Source `"Perimeter (Station), Munitions Crate"` → matches **Perimeter**
- Source `"Dire Marsh (Complex, Maintenance), Outpost (Airfield)"` → matches **Dire Marsh** and **Outpost**

### Best Zones Ranking

Zone cards are sorted in **descending order** by the number of tracked items found on that map. Zones with 0 tracked items are **hidden entirely** — they only appear when at least one tracked item is found there.

### Location Display (getLocationForMap)

When an item appears inside a zone card, it extracts sub-locations directly relevant to that map to avoid redundancy (e.g., inside "Perimeter", it shows `Station` rather than `Perimeter (Station)`).

The logic splits the item's location strings into:
1. **Specific Zones**: Content inside parentheses exactly following the current map name. These map-specific zones are highlighted in the item's **rarity color** with a slightly larger font (`0.85rem` with `font-weight: 500`) to stand out instantly so players know exactly where to go. 
2. **Global Sources**: Any loose locations that don't belong to a specific map name (e.g., `Munitions Crate`, `Lockdown Zone`). These are styled strictly in standard gray secondary text.

These elements are stacked beneath the item name inside the tracker component.

### Search

The search input filters items by matching against:
- `Salvage Name`
- `Faction`
- `Rarity`

All matching is case-insensitive substring matching.

### Adding Items

- Click a search result to add it to the tracked list
- Already-tracked items appear dimmed with a ✓ checkmark and are not re-addable
- Adding an item triggers zone re-ranking and re-rendering

### Removing Items

- Click a tracked item **inside any zone card** to remove it globally from all zones
- A red "✕ Remove" overlay appears on hover to indicate the action
- To re-add a removed item, search for it again in the left pane

---

## Persistence (localStorage)

Tracked items are persisted using `localStorage` under the key `marathon_salvage_tracked`. The stored value is a JSON array of salvage name strings.

- **Save**: On every add/remove, the current list of tracked item names is written to localStorage
- **Load**: On page init (after JSON data loads), saved names are matched back to full item objects from the dataset
- **Durability**: Survives page reloads, browser restarts, and computer restarts

---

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

When adding new features or modifying this project, keep these principles in mind:

- **No build tools**: This is a pure static site. Do not introduce npm, bundlers, or frameworks.
- **Data changes**: If the salvage data changes, re-export `marathon_salvage.json` from the xlsx file.
- **New maps**: Add new map names to the `MAPS` array in `script.js`. The ranking and source-parsing logic will handle them automatically.
- **New rarities**: Add new rarity entries to both `RARITY_COLORS` in `script.js` and the corresponding `--rarity-*` CSS variable in `style.css`.
- **Keep this file updated**: This `claude.md` must be updated whenever new features, logic changes, or structural modifications are made to the project.
