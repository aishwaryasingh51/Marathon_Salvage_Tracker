# Salvage data schema (v2)

Single source of truth: `data/salvage.json`. Hand-edited. No build step.

```json
{
  "schema": 2,
  "game_version": "1.3.0",
  "update_name": "Symbiosis",
  "updated": "2026-12-10",
  "maps": [
    { "id": "perimeter", "name": "Perimeter", "accent": "#b6ff3b",
      "zones": ["The Burrows", "The Reservoir", "..."] }
  ],
  "sources": ["Locked Room", "Tool Cart", "..."],
  "items": [
    {
      "id": "carbon-wire",
      "name": "Carbon Wire",
      "aliases": [],
      "rarity": "Enhanced",
      "factions": ["Traxus"],
      "price": 120,
      "description": "…",
      "locations": [ { "map": "perimeter", "zones": ["The Burrows"] } ],
      "sources": ["Locked Room"],
      "expedition": false,
      "status": "active",
      "verified_by": ["https://…"]
    }
  ]
}
```

Field rules:
- `id`: lowercase kebab slug of the name, unique, never changes once published. Saved lists key on it.
- `aliases`: old names (from the legacy 38-item list or renames), so old saved lists migrate.
- `rarity`: one of Standard, Enhanced, Deluxe, Superior, Prestige (add a new one only if 1.3.0 really adds one).
- `factions`: array, may be empty.
- `price`: number or null if unknown. `description`: string or "".
- `locations`: map-specific drops. `map` must be a `maps[].id`. `zones` may be empty (meaning "anywhere on that map").
- `sources`: non-map container/activity sources (each must be in top-level `sources`). Items with no `locations` show in a GLOBAL card.
- `expedition`: true if obtainable in the Expedition PvE mode.
- `status`: "active" or "retired" (retired items stay so old lists migrate cleanly, hidden from search by default).
- `verified_by`: URLs that confirm this item's 1.3.0 data. Empty only for legacy entries we could not reconfirm.
