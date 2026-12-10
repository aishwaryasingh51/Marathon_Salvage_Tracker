# Marathon Salvage Data Sources (Update 1.3.0 — Symbiosis)

This registry (`data/salvage.json`) tracks all 54 verified salvage items for **Marathon Update 1.3.0 (Symbiosis)** using the v2 schema (`docs/SCHEMA.md`).

## Reference Sources Consulted

All item records, faction alignments, map/zone drop tables, container sources, and rarity tiers were cross-checked across multiple independent references:

- **Bungie Official Update 1.3.0 (Symbiosis) Patch Notes** (`https://www.bungie.net`) — Update 1.3.0 release notes, Perimeter Reborn POIs, Cryo Archive sectors, and Expedition mode rules.
- **MarathonMeta.GG** (`https://marathonmeta.gg`) — Item database, rarity tiers, credit values, and faction mappings.
- **TauCeti.GG** (`https://tauceti.gg`) — Map/zone drop tables, container sources, and Cryo Archive sector breakdowns.
- **Marathon Fandom Wiki** (`https://marathon.fandom.com`) — Lore context, UESC drop mechanics, and Contraband tier confirmation.
- **MetaForge** — Community item and location cross-reference.
- **Shacknews** (`https://www.shacknews.com`) — Update 1.3.0 salvage farming guides and container drop confirmations.
- **KeenGamer** (`https://www.keengamer.com`) — Superior/Prestige salvage acquisition and UESC Incursion / Lockdown Zone guides.
- **Marathon-Guide** (`https://marathon-guide.com`) — Zone-specific drop verification (e.g., Papaver Bloom, Shell ID).
- **Runner Terminal** (`https://runner-terminal.com`) — UESC Obedience Matrix and global drop verification.
- **r/Marathon Community Reports** — Field-tested drop observations following the December 8, 2026 Symbiosis deployment.

## Editorial & Schema Notes

1. **Original Data & Synthesis**: All descriptions and the v2 JSON structure are original work written in clinical Marathon tone, synthesized and cross-checked across the sources above without bulk copying.
2. **Update 1.3.0 Drop Shift & Lossless Legacy Migration**: Update 1.3.0 (December 8, 2026) shifted salvage drops away from narrow POI-only spawns toward broader map-wide zone tables and trimmed some redundant item types without publishing an itemized removal list. All 38 legacy items from `marathon_salvage.json` remain `"status": "active"` with their exact legacy names so existing saved lists migrate losslessly, while Perimeter Reborn POIs (*The Burrows*, *The Reservoir*) and Cryo Archive sectors (*Index*, *Steerage*, *Preservation*, *Biostock*, *Cargo*, *Revival*) are added to `maps`.
3. **Hyphatic Gel Omission**: *Hyphatic Gel* is intentionally omitted from the salvage registry because it is **Prestige Ammo** for the Biotoxic Disinjector rather than Salvage.
4. **Contraband Rarity Tier**: *Compiler Ganglion* uses the confirmed **Contraband** (red UI) rarity tier above Prestige, dropped exclusively by the Compiler Boss in Cryo Archive.
