#!/usr/bin/env node
// Converts legacy marathon_salvage.json (38 records) into schema v2 data/salvage.json.
// Usage: node tools/convert-legacy.js [in] [out]
const fs = require('fs');
const path = require('path');
const MST = require('../lib.js');

const MAPS = [
    { name: 'Perimeter', accent: '#b6ff3b' },
    { name: 'Dire Marsh', accent: '#3fb950' },
    { name: 'Outpost', accent: '#58a6ff' },
    { name: 'Cryo Archive', accent: '#bc8cff' }
].map((m) => Object.assign({ id: MST.slugify(m.name), zones: [] }, m));

// Split on commas that are not inside parentheses.
function splitTop(str) {
    const parts = [];
    let cur = '', depth = 0;
    for (const c of str || '') {
        if (c === '(') depth++;
        if (c === ')') depth--;
        if (c === ',' && depth === 0) { parts.push(cur.trim()); cur = ''; } else cur += c;
    }
    if (cur.trim()) parts.push(cur.trim());
    return parts.filter(Boolean);
}

function parseSource(str) {
    const locations = [], sources = [];
    splitTop(str).forEach((part) => {
        const map = MAPS.find((m) => part.toLowerCase() === m.name.toLowerCase() || part.toLowerCase().startsWith(m.name.toLowerCase() + ' ('));
        if (!map) { sources.push(part); return; }
        const inner = /\((.*)\)\s*$/.exec(part);
        const zones = inner ? inner[1].split(',').map((z) => z.trim()).filter(Boolean) : [];
        let loc = locations.find((l) => l.map === map.id);
        if (!loc) locations.push(loc = { map: map.id, zones: [] });
        zones.forEach((z) => { if (!loc.zones.includes(z)) loc.zones.push(z); if (!map.zones.includes(z)) map.zones.push(z); });
    });
    return { locations, sources };
}

function convert(legacy) {
    const allSources = new Set();
    const items = legacy.map((r) => {
        const { locations, sources } = parseSource(r.Source);
        sources.forEach((s) => allSources.add(s));
        return {
            id: MST.slugify(r['Salvage Name']),
            name: r['Salvage Name'],
            aliases: [],
            rarity: r.Rarity,
            factions: (r.Faction || '').split(',').map((f) => f.trim()).filter(Boolean),
            price: typeof r.Price === 'number' ? r.Price : null,
            description: r.Description || '',
            locations,
            sources,
            expedition: false,
            status: 'active',
            verified_by: []
        };
    });
    return {
        schema: 2,
        game_version: 'legacy',
        update_name: '',
        updated: new Date().toISOString().slice(0, 10),
        maps: MAPS,
        sources: Array.from(allSources).sort(),
        items
    };
}

if (require.main === module) {
    const root = path.join(__dirname, '..');
    const inFile = process.argv[2] || path.join(root, 'marathon_salvage.json');
    const outFile = process.argv[3] || path.join(root, 'data', 'salvage.json');
    const out = convert(JSON.parse(fs.readFileSync(inFile, 'utf8')));
    const errs = MST.validateData(out);
    if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, JSON.stringify(out, null, 2) + '\n');
    console.log('wrote ' + outFile + ' (' + out.items.length + ' items)');
}
module.exports = { convert, parseSource, splitTop };
