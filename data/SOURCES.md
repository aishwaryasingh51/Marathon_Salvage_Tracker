# Marathon Salvage Data Sources (Update 1.3.0 — Symbiosis)

This registry (`data/salvage.json`) tracks all 54 verified salvage items for **Marathon Update 1.3.0 (Symbiosis)** using the v2 schema (`docs/SCHEMA.md`). All 54 items carry exact HTTP-200 item/table provenance URLs in their `verified_by` arrays (zero bare homepage URLs).

## Reference Sources Consulted

All item records, faction alignments, map/zone drop tables, container sources, and rarity tiers were cross-checked across multiple independent references:

- **Bungie Official Update 1.3.0 (Symbiosis) Patch Notes** (`https://www.bungie.net/7/en/News/article/marathon_update_1_3_0`) — Official Update 1.3.0 release notes, Perimeter Reborn POIs, Cryo Archive sectors, and Expedition mode rules.
- **TauCeti.GG Salvage Database & Symbiosis Overview** (`https://tauceti.gg/db/salvage`, `https://tauceti.gg/symbiosis`) — Per-item salvage pages (`/db/salvage/<slug>`), map/zone drop tables, container sources, faction unlock mappings, and confirmation of roaming Compiler encounters in Update 1.3.0.
- **MarathonMeta.GG Salvage Table** (`https://marathonmeta.gg/salvage`) — Complete 1.3.0 salvage table, rarity tiers, credit values, and faction mappings.
- **MetaForge Salvage Database** (`https://metaforge.app/marathon/database/salvage/page/1`) — Item-level cross-reference (`/marathon/database/item/<slug>`).

## Editorial & Schema Notes

1. **Original Data & Synthesis**: All descriptions and the v2 JSON structure are original work written in clinical Marathon tone, synthesized and cross-checked across the sources above without bulk copying.
2. **Update 1.3.0 Drop Shift & Lossless Legacy Migration**: Update 1.3.0 (December 8, 2026) shifted salvage drops away from narrow POI-only spawns toward broader map-wide zone tables and trimmed some redundant item types without publishing an itemized removal list. All 38 legacy items from `marathon_salvage.json` remain `"status": "active"` with their exact legacy names so existing saved lists migrate losslessly, while Perimeter Reborn POIs (*The Burrows*, *The Reservoir*) and Cryo Archive sectors (*Index*, *Steerage*, *Preservation*, *Biostock*, *Cargo*, *Revival*) are added to `maps`.
3. **Hyphatic Gel Omission**: *Hyphatic Gel* is intentionally omitted from the salvage registry because it is **Prestige Ammo** for the Biotoxic Disinjector rather than Salvage.
4. **Contraband Rarity Tier**: *Compiler Ganglion* uses the confirmed **Contraband** (red UI) rarity tier above Prestige, verified Contraband salvage dropped by roaming **Compiler** encounters in Update 1.3.0.
5. **Expedition Eligibility Flags**: Item `expedition` flags reflect Update 1.3.0 surface-map and roaming-activity eligibility inferred from Bungie patch notes rather than a per-item community drop flag (shown in the item intel panel only).
