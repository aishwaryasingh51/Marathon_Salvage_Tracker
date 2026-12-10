const test = require('node:test');
const assert = require('node:assert');
const MST = require('../lib.js');
const data = require('../data/salvage.json');

const clone = (o) => JSON.parse(JSON.stringify(o));
const mini = () => ({
    schema: 2, game_version: '1.3.0', update_name: 'Test',
    maps: [
        { id: 'perimeter', name: 'Perimeter', zones: ['The Burrows', 'The Reservoir'] },
        { id: 'outpost', name: 'Outpost', zones: ['Airfield'] }
    ],
    sources: ['Locked Room', 'Tool Cart'],
    items: [
        { id: 'a', name: 'Alpha', aliases: ['Old Alpha'], rarity: 'Standard', factions: ['Traxus'], price: 10, description: '', locations: [{ map: 'perimeter', zones: ['The Burrows'] }], sources: ['Tool Cart'], expedition: false, status: 'active', verified_by: [] },
        { id: 'b', name: 'Beta', aliases: [], rarity: 'Prestige', factions: ['Mida'], price: null, description: '', locations: [{ map: 'perimeter', zones: ['The Burrows', 'The Reservoir'] }, { map: 'outpost', zones: [] }], sources: [], expedition: false, status: 'active', verified_by: [] },
        { id: 'c', name: 'Gamma', aliases: [], rarity: 'Deluxe', factions: [], price: 5, description: '', locations: [{ map: 'outpost', zones: ['Airfield'] }], sources: [], expedition: false, status: 'retired', verified_by: [] },
        { id: 'd', name: 'Delta', aliases: [], rarity: 'Enhanced', factions: ['Traxus'], price: 1, description: '', locations: [], sources: ['Locked Room', 'Tool Cart'], expedition: true, status: 'active', verified_by: [] },
        { id: 'e', name: 'Epsilon', aliases: [], rarity: 'Enhanced', factions: [], price: 1, description: '', locations: [{ map: 'outpost', zones: [] }], sources: [], expedition: false, status: 'active', verified_by: [] }
    ]
});
const L = (o) => { const l = {}; Object.keys(o).forEach((k) => (l[k] = { target: o[k][0], have: o[k][1] })); return l; };

test('migration: names and aliases map to ids, unknown kept', () => {
    const d = mini();
    const r = MST.migrateLegacyNames(['Alpha', 'old alpha', 'Beta', 'Mystery Thing', 42, ''], d);
    assert.deepStrictEqual(Object.keys(r.list).sort(), ['a', 'b', 'mystery-thing']);
    assert.deepStrictEqual(r.list.a, { target: 1, have: 0 });
    assert.deepStrictEqual(r.unknown, ['Mystery Thing']);
    assert.deepStrictEqual(MST.unknownIds(r.list, d), ['mystery-thing']);
    assert.deepStrictEqual(MST.migrateLegacyNames('nope', d).list, {});
});

test('migration on real seed data covers every legacy name', () => {
    const legacy = require('../marathon_salvage.json').map((r) => r['Salvage Name']);
    const r = MST.migrateLegacyNames(legacy, data);
    assert.strictEqual(r.unknown.length, 0);
    assert.strictEqual(Object.keys(r.list).length, 38);
});

test('store: migrates legacy key once, leaves it untouched, survives broken storage', () => {
    const d = mini();
    const mem = { marathon_salvage_tracked: JSON.stringify(['Alpha', 'Ghost']) };
    const storage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; } };
    const st = MST.createStore(storage, d).load();
    assert.deepStrictEqual(Object.keys(st.list).sort(), ['a', 'ghost']);
    assert.strictEqual(mem.marathon_salvage_tracked, JSON.stringify(['Alpha', 'Ghost']));
    assert.ok(mem.marathon_salvage_v2);
    assert.deepStrictEqual(MST.createStore(storage, d).load().list, st.list);
    const bad = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
    const s2 = MST.createStore(bad, d);
    assert.deepStrictEqual(s2.load().list, {});
    assert.strictEqual(s2.save(MST.defaultState()), false);
    assert.strictEqual(MST.createStore(null, d).load().schema, 2);
});

test('normalizeState sanitises junk and keeps unknown ids', () => {
    const st = MST.normalizeState({ list: { zzz: { target: -4, have: 'x' }, a: { target: 3, have: 1 }, bad: 5 }, settings: { squadShare: true, bootIntro: 'no' } });
    assert.deepStrictEqual(st.list.zzz, { target: 1, have: 0 });
    assert.deepStrictEqual(st.list.a, { target: 3, have: 1 });
    assert.ok(!('bad' in st.list));
    assert.strictEqual(st.settings.squadShare, true);
    assert.strictEqual(st.settings.bootIntro, true);
    assert.strictEqual(MST.defaultState().settings.squadShare, false);
});

test('quantities and completion', () => {
    let l = MST.trackItem({}, 'a');
    assert.deepStrictEqual(l.a, { target: 1, have: 0 });
    assert.strictEqual(MST.trackItem(l, 'a'), l);
    l = MST.adjustTarget(l, 'a', 4);
    assert.strictEqual(l.a.target, 5);
    l = MST.adjustTarget(l, 'a', -100);
    assert.strictEqual(l.a.target, 1);
    l = MST.addHave(l, 'a', 1);
    assert.ok(MST.isComplete(l.a));
    l = MST.setTarget(l, 'a', 5);
    l = MST.addHave(l, 'a', 1);
    assert.strictEqual(l.a.have, 2);
    assert.ok(!MST.isComplete(l.a));
    assert.strictEqual(MST.remaining(l.a), 3);
    assert.strictEqual(MST.addHave(l, 'a', -50).a.have, 0);
    assert.strictEqual(MST.addHave(l, 'a', 5000).a.have, 999);
    const m = MST.clearCompleted(L({ a: [1, 1], b: [3, 1] }));
    assert.deepStrictEqual(Object.keys(m), ['b']);
    assert.deepStrictEqual(MST.untrackItem(l, 'a'), {});
    assert.strictEqual(MST.addHave({}, 'zz', 1).zz, undefined);
});

test('ranking: incomplete count, then remaining, #1 pick', () => {
    const d = mini();
    // perimeter: a,b ; outpost: b,e
    let r = MST.rankMaps(L({ a: [1, 0], b: [1, 0], e: [4, 0] }), d);
    assert.deepStrictEqual(r.cards.map((c) => c.map.id), ['outpost', 'perimeter']); // equal count 2, outpost remaining 5 > 2
    assert.strictEqual(r.cards[0].top, true);
    assert.strictEqual(r.cards[1].top, false);
    // complete e: outpost incomplete 1 -> perimeter wins
    r = MST.rankMaps(L({ a: [1, 0], b: [1, 0], e: [4, 4] }), d);
    assert.deepStrictEqual(r.cards.map((c) => c.map.id), ['perimeter', 'outpost']);
    assert.strictEqual(r.cards[0].incomplete, 2);
    assert.strictEqual(r.cards[1].incomplete, 1);
    assert.strictEqual(r.cards[1].total, 2);
    // everything complete: no #1
    r = MST.rankMaps(L({ a: [1, 1] }), d);
    assert.strictEqual(r.cards[0].top, false);
    // empty list -> no cards
    r = MST.rankMaps({}, d);
    assert.strictEqual(r.cards.length, 0);
    assert.strictEqual(r.global, null);
});

test('zone grouping incl. ANYWHERE ON MAP and labels', () => {
    const d = mini();
    const r = MST.rankMaps(L({ a: [1, 0], b: [1, 0] }), d);
    const per = r.cards.find((c) => c.map.id === 'perimeter');
    assert.deepStrictEqual(per.groups.map((g) => g.label), ['PERIMETER // THE BURROWS (2)']);
    const out = r.cards.find((c) => c.map.id === 'outpost');
    assert.strictEqual(out.groups.length, 1);
    assert.strictEqual(out.groups[0].anywhere, true);
    assert.strictEqual(out.groups[0].label, 'OUTPOST // ANYWHERE ON MAP (1)');
    assert.strictEqual(MST.ANYWHERE, 'ANYWHERE ON MAP');
});

test('GLOBAL card groups by source and never drops items', () => {
    const d = mini();
    const r = MST.rankMaps(L({ d: [2, 0], a: [1, 0], ghost: [1, 0] }), d);
    assert.ok(r.global);
    assert.deepStrictEqual(r.global.groups.map((g) => g.zone), ['Locked Room', 'Tool Cart']);
    assert.ok(r.global.groups.every((g) => g.items.some((x) => x.item.id === 'd')));
    assert.strictEqual(r.global.total, 1);
    assert.strictEqual(r.global.remaining, 2);
    assert.deepStrictEqual(r.unknown, ['ghost']);
    // item with no location and no source still shows
    d.items.push({ id: 'z', name: 'Zed', rarity: 'Standard', price: null, status: 'active', locations: [], sources: [] });
    const r2 = MST.rankMaps(L({ z: [1, 0] }), d);
    assert.strictEqual(r2.global.groups[0].zone, 'OTHER');
});

test('filter combinations', () => {
    const d = mini();
    const ids = (f, list) => MST.filterItems(d, f, list).map((i) => i.id);
    assert.deepStrictEqual(ids({}), ['a', 'b', 'd', 'e']); // retired hidden
    assert.deepStrictEqual(ids({ showRetired: true }), ['a', 'b', 'c', 'd', 'e']);
    assert.deepStrictEqual(ids({ rarities: ['Prestige', 'Standard'] }), ['a', 'b']);
    assert.deepStrictEqual(ids({ factions: ['Traxus'] }), ['a', 'd']);
    assert.deepStrictEqual(ids({ maps: ['outpost'] }), ['b', 'e']);
    assert.deepStrictEqual(ids({ maps: ['outpost'], rarities: ['Prestige'] }), ['b']);
    assert.deepStrictEqual(ids({ query: 'burrows' }), ['a', 'b']); // zone text
    assert.deepStrictEqual(ids({ query: 'tool cart' }), ['a', 'd']); // source text
    assert.deepStrictEqual(ids({ query: 'old alpha' }), ['a']); // alias
    assert.deepStrictEqual(ids({ query: 'traxus', maps: ['perimeter'] }), ['a']);
    assert.deepStrictEqual(ids({ trackedOnly: true }, L({ b: [1, 0], c: [1, 0] })), ['b']);
    assert.deepStrictEqual(ids({ trackedOnly: true, showRetired: true }, L({ b: [1, 0], c: [1, 0] })), ['b', 'c']);
    assert.deepStrictEqual(ids({ query: 'zzz' }), []);
    const o = MST.filterOptions(d);
    assert.deepStrictEqual(o.factions, ['Mida', 'Traxus']);
    assert.deepStrictEqual(o.maps.map((m) => m.id), ['perimeter', 'outpost']);
});

test('share encode/decode round trip and bad input', () => {
    const l = L({ 'carbon-wire': [5, 2], 'alien-alloy': [1, 0] });
    const enc = MST.encodeShare(l);
    assert.ok(!/[ ,:]/.test(enc));
    const dec = MST.decodeShare(enc);
    assert.ok(dec.ok);
    assert.deepStrictEqual(dec.list, l);
    assert.deepStrictEqual(MST.parseShareHash('#list=' + enc).list, l);
    assert.strictEqual(MST.parseShareHash('#other'), null);
    ['', null, undefined, '%E0%A4%A', 'a', 'a:1', 'a:x:1', 'A:1:1', 'a:1:1,,b:1:1', 'a:1:1,b', 'a:1000000:0'].forEach((bad) => {
        assert.strictEqual(MST.decodeShare(bad).ok, false, String(bad));
    });
    assert.strictEqual(MST.decodeShare(encodeURIComponent('a:0:9')).list.a.target, 1); // clamped
    assert.strictEqual(MST.shareUrl(l, 'https://x.io', '/p/'), 'https://x.io/p/#list=' + enc);
});

test('apply share replace/merge and JSON import', () => {
    const cur = L({ a: [2, 1], b: [1, 0] });
    const inc = L({ a: [5, 0], c: [1, 1] });
    assert.deepStrictEqual(MST.applyShare(cur, inc, 'replace'), inc);
    const m = MST.applyShare(cur, inc, 'merge');
    assert.deepStrictEqual(m.a, { target: 5, have: 1 });
    assert.deepStrictEqual(Object.keys(m).sort(), ['a', 'b', 'c']);
    const ex = MST.exportJSON({ list: cur });
    assert.deepStrictEqual(MST.parseImportJSON(ex).list, cur);
    assert.strictEqual(MST.parseImportJSON('{oops').ok, false);
    assert.strictEqual(MST.parseImportJSON('{"list":{}}').ok, false);
});

test('version label', () => {
    assert.strictEqual(MST.versionLabel({ game_version: '1.3.0', update_name: 'Symbiosis' }), 'DATA // 1.3.0 SYMBIOSIS');
    assert.strictEqual(MST.versionLabel({ game_version: 'legacy' }), 'DATA // LEGACY');
});

test('validator passes on seed data', () => {
    assert.deepStrictEqual(MST.validateData(data), []);
    assert.deepStrictEqual(MST.validateData(mini()), []);
});

test('validator rejects crafted bad files', () => {
    const bad = (mut, re) => {
        const d = mini(); mut(d);
        const e = MST.validateData(d);
        assert.ok(e.length > 0, 'expected errors for ' + re);
        assert.ok(e.some((m) => re.test(m)), re + ' not in ' + JSON.stringify(e));
    };
    bad((d) => { d.items[1].id = 'a'; }, /duplicate id/);
    bad((d) => { d.items[0].id = 'Not A Slug'; }, /slug/);
    bad((d) => { d.items[1].name = 'alpha'; }, /duplicate name/);
    bad((d) => { d.items[1].aliases = ['Alpha']; }, /collides/);
    bad((d) => { d.items[1].aliases = ['a']; }, /collides with an id/);
    bad((d) => { d.items[1].aliases = ['Old Alpha']; }, /already used/);
    bad((d) => { d.items[0].locations[0].map = 'nowhere'; }, /not in maps/);
    bad((d) => { d.items[0].sources = ['Ghost Crate']; }, /top-level sources/);
    bad((d) => { d.items[0].rarity = 'Mythic'; }, /rarity/);
    bad((d) => { d.items[0].price = '10'; }, /price/);
    bad((d) => { d.items[0].price = undefined; }, /price/);
    bad((d) => { d.items[0].status = 'gone'; }, /status/);
    bad((d) => { d.schema = 1; }, /schema/);
    assert.ok(MST.validateData(null).length);
    assert.ok(MST.validateData({ schema: 2 }).length);
});

test('validator CLI exits non-zero on bad file, zero on good', () => {
    const { spawnSync } = require('node:child_process');
    const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
    const script = path.join(__dirname, '..', 'tools', 'validate-data.js');
    const ok = spawnSync(process.execPath, [script, path.join(__dirname, '..', 'data', 'salvage.json')]);
    assert.strictEqual(ok.status, 0);
    const d = clone(data); d.items[0].rarity = 'Nope';
    const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mst-')), 'bad.json');
    fs.writeFileSync(tmp, JSON.stringify(d));
    const r = spawnSync(process.execPath, [script, tmp]);
    assert.notStrictEqual(r.status, 0);
    assert.match(r.stderr.toString(), /rarity/);
    assert.notStrictEqual(spawnSync(process.execPath, [script, '/no/such/file.json']).status, 0);
});

test('converter parses Source strings', () => {
    const { parseSource } = require('../tools/convert-legacy.js');
    const r = parseSource('Dire Marsh (Complex, Maintenance), Outpost (Airfield), Lockdown Zone, Locked Room (Superior)');
    assert.deepStrictEqual(r.locations, [{ map: 'dire-marsh', zones: ['Complex', 'Maintenance'] }, { map: 'outpost', zones: ['Airfield'] }]);
    assert.deepStrictEqual(r.sources, ['Lockdown Zone', 'Locked Room (Superior)']);
    assert.deepStrictEqual(parseSource('Cryo Archive, Locked Room (Prestige)').locations, [{ map: 'cryo-archive', zones: [] }]);
});

test('undo restores only the removed entry, keeping later edits', () => {
    const before = L({ a: [1, 0], b: [5, 0] });
    const after = MST.untrackItem(before, 'a');
    const removed = MST.removedEntries(before, after);
    assert.deepStrictEqual(Object.keys(removed), ['a']);
    let cur = after;
    for (let i = 0; i < 3; i++) cur = MST.addHave(cur, 'b', 1);
    const restored = MST.restoreRemoved(cur, removed);
    assert.deepStrictEqual(restored.a, { target: 1, have: 0 });
    assert.deepStrictEqual(restored.b, { target: 5, have: 3 });
    // clear-all then re-track one: undo does not overwrite it
    const removedAll = MST.removedEntries(before, {});
    const cur2 = MST.addHave(MST.trackItem({}, 'b'), 'b', 1);
    const r2 = MST.restoreRemoved(cur2, removedAll);
    assert.deepStrictEqual(r2.b, { target: 1, have: 1 });
    assert.deepStrictEqual(r2.a, { target: 1, have: 0 });
});

test('prototype hardening: __proto__ in import, constructor/toString in share merge', () => {
    const r = MST.parseImportJSON('{"list":{"__proto__":{"target":3,"have":1},"constructor":{"target":2,"have":0},"Bad Id":{"target":1,"have":0},"a":{"target":2,"have":1}}}');
    assert.strictEqual(r.ok, true);
    assert.deepStrictEqual(Object.keys(r.list), ['a']);
    assert.strictEqual(Object.getPrototypeOf(r.list), Object.prototype);
    assert.strictEqual({}.target, undefined);
    const st = MST.normalizeState(JSON.parse('{"list":{"__proto__":{"target":9,"have":9}}}'));
    assert.deepStrictEqual(Object.keys(st.list), []);
    const m = MST.applyShare({ a: { target: 1, have: 0 } }, { constructor: { target: 2, have: 1 }, toString: { target: 3, have: 2 } }, 'merge');
    assert.deepStrictEqual(m.constructor, { target: 2, have: 1 });
    assert.deepStrictEqual(m.toString, { target: 3, have: 2 });
    assert.strictEqual(Object.getPrototypeOf(m), Object.prototype);
    assert.strictEqual(MST.decodeShare('constructor:1:1').ok, false);
});

test('isUnverified: empty or missing verified_by', () => {
    assert.strictEqual(MST.isUnverified({ verified_by: [] }), true);
    assert.strictEqual(MST.isUnverified({}), true);
    assert.strictEqual(MST.isUnverified({ verified_by: ['https://x'] }), false);
});

test('items whose locations are all unknown maps land in GLOBAL', () => {
    const d = mini();
    d.items.push({ id: 'z', name: 'Zeta', aliases: [], rarity: 'Standard', factions: [], price: 1, description: '', locations: [{ map: 'gone-map', zones: [] }], sources: ['Tool Cart'], expedition: false, status: 'active', verified_by: [] });
    const r = MST.rankMaps(L({ z: [1, 0] }), d);
    assert.strictEqual(r.cards.length, 0);
    assert.strictEqual(r.global.total, 1);
    assert.strictEqual(r.global.groups[0].items[0].item.id, 'z');
});

test('multi-zone item appears once per map card, under the zone shared with other tracked items', () => {
    const d = mini();
    let per = MST.rankMaps(L({ b: [1, 0] }), d).cards.find((c) => c.map.id === 'perimeter');
    assert.strictEqual(per.groups.length, 1);
    assert.deepStrictEqual(per.groups[0].items.map((r) => r.item.id), ['b']);
    assert.deepStrictEqual(per.groups[0].items[0].also, ['The Reservoir']);
    per = MST.rankMaps(L({ a: [1, 0], b: [1, 0] }), d).cards.find((c) => c.map.id === 'perimeter');
    assert.strictEqual(per.groups.length, 1);
    assert.strictEqual(per.groups[0].zone, 'The Burrows');
    assert.deepStrictEqual(per.groups[0].items.map((r) => r.item.id), ['a', 'b']);
    assert.strictEqual(per.groups[0].items[0].also, undefined);
    const mk = (id, name) => ({ id, name, aliases: [], rarity: 'Standard', factions: [], price: 1, description: '', locations: [{ map: 'perimeter', zones: ['The Reservoir'] }], sources: [], expedition: false, status: 'active', verified_by: [] });
    d.items.push(mk('f', 'Zeta'), mk('g', 'Eta'));
    per = MST.rankMaps(L({ b: [1, 0], f: [1, 0], g: [1, 0] }), d).cards.find((c) => c.map.id === 'perimeter');
    assert.deepStrictEqual(per.groups.map((g) => g.zone), ['The Reservoir']);
    assert.strictEqual(per.groups[0].items.length, 3);
});

test('multi-zone items are not double counted in card or group counts', () => {
    const d = mini();
    const per = MST.rankMaps(L({ a: [1, 0], b: [3, 1] }), d).cards.find((c) => c.map.id === 'perimeter');
    assert.strictEqual(per.incomplete, 2);
    assert.strictEqual(per.remaining, 1 + 2);
    assert.strictEqual(per.total, 2);
    assert.strictEqual(per.groups.reduce((n, g) => n + g.items.length, 0), 2);
    assert.ok(per.groups.every((g) => g.label.endsWith('(' + g.items.length + ')')));
});

test('throttle detection: median and isThrottled', () => {
    const sixty = Array(24).fill(16.7);
    const thirty = Array(24).fill(33.3);
    assert.strictEqual(MST.median([3, 1, 2]), 2);
    assert.strictEqual(MST.median([1, 2, 3, 4]), 2.5);
    assert.strictEqual(MST.median([]), 0);
    assert.strictEqual(MST.isThrottled(sixty), false);
    assert.strictEqual(MST.isThrottled(thirty), true);
    // idle gaps over 100ms are ignored, so they cannot flip the verdict either way
    const gaps = sixty.slice(0, 14).concat([500, 800, 2000, 150, 400, 1200, 300, 250, 900, 700]);
    assert.strictEqual(MST.isThrottled(gaps), false);
    assert.strictEqual(MST.isThrottled([500, 900]), false);
    assert.strictEqual(MST.isThrottled(Array(12).fill(22), MST.RECOVER_MEDIAN_MS), true);
});

test('settings: customCursor defaults on and normalizes', () => {
    assert.strictEqual(MST.defaultState().settings.customCursor, true);
    assert.strictEqual(MST.normalizeState({ settings: {} }).settings.customCursor, true);
    assert.strictEqual(MST.normalizeState({ settings: { customCursor: false } }).settings.customCursor, false);
});
