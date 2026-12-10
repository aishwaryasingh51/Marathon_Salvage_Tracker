/* Marathon Salvage Tracker - pure logic (no DOM).
 * Browser: globalThis.MST. Node: module.exports. */
(function () {
    'use strict';

    const SCHEMA = 2;
    const STORAGE_KEY = 'marathon_salvage_v2';
    const LEGACY_KEY = 'marathon_salvage_tracked';
    const RARITIES = ['Standard', 'Enhanced', 'Deluxe', 'Superior', 'Prestige', 'Contraband'];
    const STATUSES = ['active', 'retired'];
    const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
    const MAX_QTY = 999;
    const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    const SAFE_ID = /^[a-z0-9-]+$/;
    const BAD_KEYS = ['__proto__', 'constructor', 'prototype'];
    const safeId = (id) => typeof id === 'string' && SAFE_ID.test(id) && !BAD_KEYS.includes(id);
    const ANYWHERE = 'ANYWHERE ON MAP';
    const NO_SOURCE = 'OTHER';

    const DEFAULT_SETTINGS = Object.freeze({ squadShare: false, bootIntro: true, sound: false, customCursor: true });
    // Throttle detection (e.g. Safari Low Power Mode caps rAF near 30fps).
    const THROTTLE_MEDIAN_MS = 25, RECOVER_MEDIAN_MS = 20, IDLE_GAP_MS = 100, DETECT_FRAMES = 24, PROBE_FRAMES = 12, PROBE_INTERVAL_MS = 5000, WARMUP_FRAMES = 3;
    function median(arr) {
        if (!Array.isArray(arr) || !arr.length) return 0;
        const a = arr.slice().sort((x, y) => x - y), m = a.length >> 1;
        return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
    }
    // True when active frames run at ~40fps or slower. Idle gaps (>100ms) are ignored.
    function isThrottled(deltas, limit) {
        const d = (deltas || []).filter((x) => x > 0 && x <= IDLE_GAP_MS);
        if (!d.length) return false;
        return median(d) > (limit == null ? THROTTLE_MEDIAN_MS : limit);
    }

    function slugify(s) {
        return String(s == null ? '' : s).toLowerCase().replace(/&/g, ' and ')
            .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    }
    const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
    const clampInt = (n, lo, hi) => {
        n = Math.floor(Number(n));
        if (!Number.isFinite(n)) return lo;
        return Math.min(hi, Math.max(lo, n));
    };

    /* ---------- validation ---------- */
    function validateData(data) {
        const errors = [];
        const err = (m) => errors.push(m);
        if (!isObj(data)) return ['root: must be an object'];
        if (data.schema !== SCHEMA) err('schema: must be ' + SCHEMA);
        if (typeof data.game_version !== 'string' || !data.game_version) err('game_version: must be a non-empty string');
        if (!Array.isArray(data.maps)) err('maps: must be an array');
        if (!Array.isArray(data.sources)) err('sources: must be an array');
        if (!Array.isArray(data.items)) err('items: must be an array');
        if (errors.length) return errors;

        const mapIds = new Set();
        data.maps.forEach((m, i) => {
            if (!isObj(m) || typeof m.id !== 'string' || !SLUG_RE.test(m.id)) return err('maps[' + i + ']: id must be a slug');
            if (mapIds.has(m.id)) err('maps[' + i + ']: duplicate map id "' + m.id + '"');
            mapIds.add(m.id);
            if (typeof m.name !== 'string' || !m.name) err('maps[' + i + ']: name required');
            if (m.zones !== undefined && !Array.isArray(m.zones)) err('maps[' + i + ']: zones must be an array');
        });
        const sources = new Set();
        data.sources.forEach((s, i) => {
            if (typeof s !== 'string' || !s) return err('sources[' + i + ']: must be a non-empty string');
            if (sources.has(s)) err('sources[' + i + ']: duplicate source "' + s + '"');
            sources.add(s);
        });

        const ids = new Set(), names = new Set();
        const nameKeys = new Map(); // lowercase name/alias -> label
        data.items.forEach((it, i) => {
            const tag = 'items[' + i + (isObj(it) && it.id ? ' ' + it.id : '') + ']';
            if (!isObj(it)) return err(tag + ': must be an object');
            if (typeof it.id !== 'string' || !SLUG_RE.test(it.id)) err(tag + ': id must be a lowercase kebab slug');
            else if (ids.has(it.id)) err(tag + ': duplicate id "' + it.id + '"');
            else ids.add(it.id);
            if (typeof it.name !== 'string' || !it.name.trim()) err(tag + ': name required');
            else if (names.has(it.name.toLowerCase())) err(tag + ': duplicate name "' + it.name + '"');
            else names.add(it.name.toLowerCase());
            if (!RARITIES.includes(it.rarity)) err(tag + ': rarity "' + it.rarity + '" not in ' + RARITIES.join('/'));
            if (!(it.price === null || (typeof it.price === 'number' && Number.isFinite(it.price)))) err(tag + ': price must be a number or null');
            if (!STATUSES.includes(it.status)) err(tag + ': status must be active or retired');
            if (it.aliases !== undefined && !(Array.isArray(it.aliases) && it.aliases.every((a) => typeof a === 'string')))
                err(tag + ': aliases must be an array of strings');
            if (it.factions !== undefined && !(Array.isArray(it.factions) && it.factions.every((a) => typeof a === 'string')))
                err(tag + ': factions must be an array of strings');
            if (it.description !== undefined && typeof it.description !== 'string') err(tag + ': description must be a string');
            if (it.expedition !== undefined && typeof it.expedition !== 'boolean') err(tag + ': expedition must be boolean');
            if (it.verified_by !== undefined && !Array.isArray(it.verified_by)) err(tag + ': verified_by must be an array');
            if (it.locations !== undefined) {
                if (!Array.isArray(it.locations)) err(tag + ': locations must be an array');
                else it.locations.forEach((l, j) => {
                    if (!isObj(l) || !mapIds.has(l.map)) err(tag + ': locations[' + j + '].map "' + (isObj(l) ? l.map : l) + '" is not in maps');
                    else if (l.zones !== undefined && !(Array.isArray(l.zones) && l.zones.every((z) => typeof z === 'string')))
                        err(tag + ': locations[' + j + '].zones must be an array of strings');
                });
            }
            if (it.sources !== undefined) {
                if (!Array.isArray(it.sources)) err(tag + ': sources must be an array');
                else it.sources.forEach((s) => { if (!sources.has(s)) err(tag + ': source "' + s + '" is not in top-level sources'); });
            }
        });
        // alias collisions (second pass so every id/name is known)
        const nameSet = new Set(data.items.filter((x) => isObj(x) && typeof x.name === 'string').map((x) => x.name.toLowerCase()));
        data.items.forEach((it) => {
            if (!isObj(it) || !Array.isArray(it.aliases)) return;
            it.aliases.forEach((a) => {
                if (typeof a !== 'string') return;
                const k = a.toLowerCase();
                if (nameSet.has(k) && k !== String(it.name).toLowerCase()) err('item ' + it.id + ': alias "' + a + '" collides with another item name');
                else if (k === String(it.name).toLowerCase()) err('item ' + it.id + ': alias "' + a + '" equals its own name');
                else if (ids.has(a) || ids.has(slugify(a)) && slugify(a) !== it.id) err('item ' + it.id + ': alias "' + a + '" collides with an id');
                else if (a === it.id) err('item ' + it.id + ': alias equals its own id');
                if (nameKeys.has(k) && nameKeys.get(k) !== it.id) err('item ' + it.id + ': alias "' + a + '" already used by ' + nameKeys.get(k));
                nameKeys.set(k, it.id);
            });
        });
        return errors;
    }

    /* ---------- indexes ---------- */
    function buildIndex(data) {
        const byId = new Map(), byKey = new Map(), maps = new Map();
        (data.maps || []).forEach((m, i) => maps.set(m.id, Object.assign({ order: i }, m)));
        (data.items || []).forEach((it) => {
            byId.set(it.id, it);
            byKey.set(it.name.toLowerCase(), it.id);
        });
        (data.items || []).forEach((it) => (it.aliases || []).forEach((a) => {
            if (!byKey.has(a.toLowerCase())) byKey.set(a.toLowerCase(), it.id);
        }));
        return { byId, byKey, maps };
    }

    /* ---------- state / migration ---------- */
    function defaultState() {
        return { schema: SCHEMA, list: {}, settings: Object.assign({}, DEFAULT_SETTINGS) };
    }

    function sanitizeEntry(e) {
        if (!isObj(e)) return null;
        return { target: clampInt(e.target, 1, MAX_QTY), have: clampInt(e.have, 0, MAX_QTY) };
    }

    /** Coerce arbitrary parsed JSON into a valid state. Unknown ids are preserved. */
    function normalizeState(raw) {
        const st = defaultState();
        if (!isObj(raw)) return st;
        if (isObj(raw.list)) {
            Object.keys(raw.list).forEach((id) => {
                const e = hasOwn(raw.list, id) ? sanitizeEntry(raw.list[id]) : null;
                if (e && safeId(id)) st.list[id] = e;
            });
        }
        if (isObj(raw.settings)) {
            Object.keys(DEFAULT_SETTINGS).forEach((k) => {
                if (typeof raw.settings[k] === 'boolean') st.settings[k] = raw.settings[k];
            });
        }
        return st;
    }

    /** Old key held an array of names. Returns {list, unknown:[names kept under slug ids]}. */
    function migrateLegacyNames(names, data) {
        const idx = buildIndex(data);
        const list = {}, unknown = [];
        if (!Array.isArray(names)) return { list, unknown };
        names.forEach((n) => {
            if (typeof n !== 'string' || !n.trim()) return;
            let id = idx.byKey.get(n.trim().toLowerCase());
            if (!id) {
                id = slugify(n);
                if (!id) return;
                if (!idx.byId.has(id)) unknown.push(n);
            }
            if (!list[id]) list[id] = { target: 1, have: 0 };
        });
        return { list, unknown };
    }

    function unknownIds(list, data) {
        const idx = buildIndex(data);
        return Object.keys(list).filter((id) => !idx.byId.has(id));
    }

    /* ---------- storage (never throws) ---------- */
    function createStore(storage, data) {
        let mem = {};
        let usable = !!storage;
        const get = (k) => {
            if (usable) { try { return storage.getItem(k); } catch (e) { usable = false; } }
            return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null;
        };
        const set = (k, v) => {
            mem[k] = v;
            if (usable) { try { storage.setItem(k, v); return true; } catch (e) { usable = false; } }
            return false;
        };
        return {
            load() {
                const raw = get(STORAGE_KEY);
                if (raw != null) {
                    try { return normalizeState(JSON.parse(raw)); } catch (e) { /* fall through to fresh state */ }
                }
                const st = defaultState();
                const old = get(LEGACY_KEY);
                if (old != null && data) {
                    try { st.list = migrateLegacyNames(JSON.parse(old), data).list; } catch (e) { /* ignore */ }
                    set(STORAGE_KEY, JSON.stringify(st)); // legacy key is left untouched
                }
                return st;
            },
            save(state) { return set(STORAGE_KEY, JSON.stringify(state)); },
            get persistent() { return usable; }
        };
    }

    /* ---------- quantities ---------- */
    const isComplete = (e) => !!e && e.have >= e.target;
    const remaining = (e) => (e ? Math.max(0, e.target - e.have) : 0);

    // All mutators return a new list; the input is never modified.
    function trackItem(list, id) {
        if (list[id]) return list;
        return Object.assign({}, list, { [id]: { target: 1, have: 0 } });
    }
    function untrackItem(list, id) {
        if (!list[id]) return list;
        const n = Object.assign({}, list); delete n[id]; return n;
    }
    function setTarget(list, id, target) {
        if (!list[id]) return list;
        return Object.assign({}, list, { [id]: { target: clampInt(target, 1, MAX_QTY), have: list[id].have } });
    }
    function adjustTarget(list, id, delta) { return list[id] ? setTarget(list, id, list[id].target + delta) : list; }
    function addHave(list, id, delta) {
        if (!list[id]) return list;
        return Object.assign({}, list, { [id]: { target: list[id].target, have: clampInt(list[id].have + delta, 0, MAX_QTY) } });
    }
    function clearCompleted(list) {
        const n = {};
        Object.keys(list).forEach((id) => { if (!isComplete(list[id])) n[id] = list[id]; });
        return n;
    }

    /** Entries present in `before` but absent from `after` (what a removal took away). */
    function removedEntries(before, after) {
        const out = {};
        Object.keys(before).forEach((id) => { if (!hasOwn(after, id)) out[id] = before[id]; });
        return out;
    }
    /** Undo a removal: re-insert only the removed entries, never overwriting entries that exist now. */
    function restoreRemoved(current, removed) {
        const out = Object.assign({}, current);
        Object.keys(removed).forEach((id) => { if (!hasOwn(out, id)) out[id] = removed[id]; });
        return out;
    }
    /** True when no source has confirmed the item (empty/missing verified_by). */
    function isUnverified(item) { return !!item && !(Array.isArray(item.verified_by) && item.verified_by.length > 0); }

    /* ---------- ranking / zone grouping ---------- */
    function sortByName(a, b) { return a.item.name.localeCompare(b.item.name); }

    function trackedRows(list, data) {
        const idx = buildIndex(data);
        const rows = [];
        Object.keys(list).forEach((id) => {
            const item = idx.byId.get(id);
            if (item) rows.push({ item, entry: list[id], complete: isComplete(list[id]), remaining: remaining(list[id]) });
        });
        return rows;
    }

    function groupByZone(mapDef, rows) {
        const groups = new Map();
        const push = (label, row) => {
            if (!groups.has(label)) groups.set(label, []);
            groups.get(label).push(row);
        };
        // each item's zones on this map, in the item's own data order (null = anywhere)
        const zonesOf = (row) => {
            const zs = [];
            (row.item.locations || []).filter((l) => l.map === mapDef.id).forEach((loc) => {
                (loc.zones || []).forEach((z) => { if (zs.indexOf(z) === -1) zs.push(z); });
            });
            return zs;
        };
        const info = rows.map((row) => ({ row, zs: zonesOf(row) }));
        const shared = new Map(); // zone -> number of incomplete tracked items listing it
        info.forEach(({ row, zs }) => {
            if (!row.complete) zs.forEach((z) => shared.set(z, (shared.get(z) || 0) + 1));
        });
        info.forEach(({ row, zs }) => {
            if (!zs.length) return push(null, row);
            let best = zs[0];
            zs.forEach((z) => { if ((shared.get(z) || 0) > (shared.get(best) || 0)) best = z; });
            const also = zs.filter((z) => z !== best);
            push(best, also.length ? Object.assign({}, row, { also }) : row);
        });
        const zoneOrder = mapDef.zones || [];
        const labels = Array.from(groups.keys()).filter((z) => z !== null).sort((a, b) => {
            const ia = zoneOrder.indexOf(a), ib = zoneOrder.indexOf(b);
            if (ia !== -1 && ib !== -1) return ia - ib;
            if (ia !== -1) return -1;
            if (ib !== -1) return 1;
            return a.localeCompare(b);
        });
        if (groups.has(null)) labels.push(null);
        return labels.map((z) => {
            const items = groups.get(z).slice().sort(sortByName);
            const zone = z === null ? ANYWHERE : z;
            return { zone, anywhere: z === null, label: mapDef.name.toUpperCase() + ' // ' + zone.toUpperCase() + ' (' + items.length + ')', items };
        });
    }

    /** Returns {cards:[map cards ranked], global:card|null, unknown:[ids]}.
     *  Rank: incomplete tracked count desc, then total remaining qty desc, then data order. */
    function rankMaps(list, data) {
        const rows = trackedRows(list, data);
        const idx = buildIndex(data);
        const cards = [];
        (data.maps || []).forEach((m, order) => {
            const hits = rows.filter((r) => (r.item.locations || []).some((l) => l.map === m.id));
            if (!hits.length) return;
            const open = hits.filter((r) => !r.complete);
            cards.push({
                kind: 'map', map: m, order,
                total: hits.length,
                incomplete: open.length,
                remaining: open.reduce((s, r) => s + r.remaining, 0),
                groups: groupByZone(m, hits),
                top: false
            });
        });
        cards.sort((a, b) => b.incomplete - a.incomplete || b.remaining - a.remaining || a.order - b.order);
        if (cards.length && cards[0].incomplete > 0) cards[0].top = true;

        // no location, or every location points at a map we don't know: keep it visible in GLOBAL
        const globalRows = rows.filter((r) => !(r.item.locations || []).some((l) => idx.maps.has(l.map)));
        let global = null;
        if (globalRows.length) {
            const g = new Map();
            globalRows.forEach((r) => {
                const srcs = r.item.sources && r.item.sources.length ? r.item.sources : [NO_SOURCE];
                srcs.forEach((s) => { if (!g.has(s)) g.set(s, []); g.get(s).push(r); });
            });
            const open = globalRows.filter((r) => !r.complete);
            global = {
                kind: 'global', total: globalRows.length, incomplete: open.length,
                remaining: open.reduce((s, r) => s + r.remaining, 0),
                groups: Array.from(g.keys()).sort((a, b) => (a === NO_SOURCE) - (b === NO_SOURCE) || a.localeCompare(b)).map((s) => {
                    const items = g.get(s).slice().sort(sortByName);
                    return { zone: s, anywhere: false, label: s.toUpperCase() + ' (' + items.length + ')', items };
                })
            };
        }
        return { cards, global, unknown: unknownIds(list, data) };
    }

    /* ---------- filtering ---------- */
    function filterOptions(data) {
        const f = new Set();
        (data.items || []).forEach((i) => (i.factions || []).forEach((x) => f.add(x)));
        return {
            rarities: RARITIES.filter((r) => (data.items || []).some((i) => i.rarity === r)),
            factions: Array.from(f).sort(),
            maps: (data.maps || []).map((m) => ({ id: m.id, name: m.name }))
        };
    }

    function searchText(item, mapsById) {
        const parts = [item.name, item.rarity].concat(item.aliases || [], item.factions || [], item.sources || []);
        (item.locations || []).forEach((l) => {
            const m = mapsById.get(l.map);
            if (m) parts.push(m.name);
            (l.zones || []).forEach((z) => parts.push(z));
        });
        if (item.expedition) parts.push('expedition');
        return parts.join(' | ').toLowerCase();
    }

    /** f: {query, rarities[], factions[], maps[], trackedOnly, showRetired}. Empty arrays = no restriction. */
    function filterItems(data, f, list) {
        f = f || {};
        const idx = buildIndex(data);
        const terms = String(f.query || '').toLowerCase().split(/\s+/).filter(Boolean);
        const has = (arr) => Array.isArray(arr) && arr.length > 0;
        return (data.items || []).filter((it) => {
            if (it.status === 'retired' && !f.showRetired) return false;
            if (f.trackedOnly && !(list && list[it.id])) return false;
            if (has(f.rarities) && !f.rarities.includes(it.rarity)) return false;
            if (has(f.factions) && !(it.factions || []).some((x) => f.factions.includes(x))) return false;
            if (has(f.maps) && !(it.locations || []).some((l) => f.maps.includes(l.map))) return false;
            if (terms.length) {
                const hay = searchText(it, idx.maps);
                if (!terms.every((t) => hay.includes(t))) return false;
            }
            return true;
        });
    }

    /* ---------- sharing ---------- */
    function encodeShare(list) {
        const s = Object.keys(list).sort().map((id) => id + ':' + list[id].target + ':' + list[id].have).join(',');
        return encodeURIComponent(s);
    }

    /** Returns {ok:true, list} or {ok:false, error}. Strict: any malformed entry rejects the lot. */
    function decodeShare(str) {
        if (typeof str !== 'string' || !str) return { ok: false, error: 'empty' };
        let s;
        try { s = decodeURIComponent(str); } catch (e) { return { ok: false, error: 'bad encoding' }; }
        if (s.length > 20000) return { ok: false, error: 'too long' };
        const list = {};
        for (const part of s.split(',')) {
            const m = /^([a-z0-9]+(?:-[a-z0-9]+)*):(\d{1,3}):(\d{1,3})$/.exec(part);
            if (!m || !safeId(m[1])) return { ok: false, error: 'bad entry' };
            const e = sanitizeEntry({ target: +m[2], have: +m[3] });
            list[m[1]] = e;
        }
        return Object.keys(list).length ? { ok: true, list } : { ok: false, error: 'empty' };
    }

    function shareUrl(list, origin, pathname) { return origin + pathname + '#list=' + encodeShare(list); }

    function parseShareHash(hash) {
        const m = /^#?list=(.*)$/.exec(String(hash || ''));
        return m ? decodeShare(m[1]) : null;
    }

    /** mode: 'replace' | 'merge'. Merge keeps the larger target and larger have. */
    function applyShare(current, incoming, mode) {
        if (mode === 'replace') return Object.assign({}, incoming);
        const out = Object.assign({}, current);
        Object.keys(incoming).forEach((id) => {
            out[id] = hasOwn(out, id)
                ? { target: Math.max(out[id].target, incoming[id].target), have: Math.max(out[id].have, incoming[id].have) }
                : incoming[id];
        });
        return out;
    }

    function exportJSON(state) { return JSON.stringify({ schema: SCHEMA, list: state.list }, null, 2); }
    function parseImportJSON(text) {
        let o;
        try { o = JSON.parse(text); } catch (e) { return { ok: false, error: 'not JSON' }; }
        if (!isObj(o) || !isObj(o.list)) return { ok: false, error: 'no list' };
        const st = normalizeState({ list: o.list });
        return Object.keys(st.list).length ? { ok: true, list: st.list } : { ok: false, error: 'empty list' };
    }

    /* ---------- misc ---------- */
    function versionLabel(data) {
        if (!data || !data.game_version) return 'DATA // UNKNOWN';
        const v = String(data.game_version).toUpperCase();
        return 'DATA // ' + v + (data.update_name ? ' ' + String(data.update_name).toUpperCase() : '');
    }

    const api = {
        SCHEMA, STORAGE_KEY, LEGACY_KEY, median, isThrottled, THROTTLE_MEDIAN_MS, RECOVER_MEDIAN_MS, IDLE_GAP_MS, DETECT_FRAMES, PROBE_FRAMES, PROBE_INTERVAL_MS, WARMUP_FRAMES,
        RARITIES, STATUSES, MAX_QTY, ANYWHERE, DEFAULT_SETTINGS,
        slugify, validateData, buildIndex, defaultState, normalizeState, migrateLegacyNames, unknownIds,
        createStore, isComplete, remaining, trackItem, untrackItem, setTarget, adjustTarget, addHave, clearCompleted, removedEntries, restoreRemoved, isUnverified,
        rankMaps, groupByZone, filterOptions, filterItems, encodeShare, decodeShare, shareUrl, parseShareHash,
        applyShare, exportJSON, parseImportJSON, versionLabel
    };
    globalThis.MST = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
