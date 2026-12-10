// UI wiring only. All logic lives in lib.js (globalThis.MST).
import { initCursor, setCursorEnabled } from './smoothCursor.js';

const MST = globalThis.MST;
const RARITY_COLORS = {
    Standard: 'var(--rarity-standard)',
    Enhanced: 'var(--rarity-enhanced)',
    Deluxe: 'var(--rarity-deluxe)',
    Superior: 'var(--rarity-superior)',
    Prestige: 'var(--rarity-prestige)',
    Contraband: 'var(--rarity-contraband)'
};
const DATA_URL = 'data/salvage.json';
const TOAST_MS = 6000;
const CONFIRM_MS = 4000;

const $ = (id) => document.getElementById(id);
const coarse = () => window.matchMedia('(pointer: coarse)').matches;
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Tiny DOM builder. Text always goes through textContent. */
function h(tag, opts, kids) {
    const e = document.createElement(tag);
    opts = opts || {};
    if (opts.cls) e.className = opts.cls;
    if (opts.text != null) e.textContent = opts.text;
    if (opts.attrs) Object.keys(opts.attrs).forEach((k) => e.setAttribute(k, opts.attrs[k]));
    if (opts.data) Object.keys(opts.data).forEach((k) => { e.dataset[k] = opts.data[k]; });
    (kids || []).forEach((k) => k && e.appendChild(k));
    return e;
}

let data = null;
let idx = null;
let store = null;
let state = MST.defaultState();
let detailsId = null;
const filters = { query: '', rarities: [], factions: [], maps: [], trackedOnly: false, showRetired: false };

/* ---------- storage / state ---------- */
function persist() {
    const ok = store ? store.save(state) : false;
    $('storageNote').hidden = ok;
}

function announce(msg) {
    const r = $('liveRegion');
    r.textContent = '';
    setTimeout(() => { r.textContent = msg; }, 20);
}

/** Apply a new list. undoMsg => show UNDO toast restoring the previous list. */
function commit(newList, say, undoMsg) {
    const prev = state.list;
    if (newList === prev) return;
    state.list = newList;
    persist();
    render();
    announce(say);
    if (undoMsg) {
        // restore only what this action removed; later edits (e.g. +1 LOOTED) stay intact
        const removed = MST.removedEntries(prev, newList);
        showToast(undoMsg, () => { state.list = MST.restoreRemoved(state.list, removed); persist(); render(); announce('Restored'); });
    }
}

const nameOf = (id) => (idx.byId.get(id) ? idx.byId.get(id).name : id);

function track(id) { commit(MST.trackItem(state.list, id), 'Tracked ' + nameOf(id)); }
function untrack(id) { commit(MST.untrackItem(state.list, id), 'Removed ' + nameOf(id), 'REMOVED ' + nameOf(id).toUpperCase()); }

/* ---------- toast ---------- */
let toastTimer = null;
let toastAction = null;
function showToast(msg, undo) {
    clearTimeout(toastTimer);
    toastAction = undo || null;
    $('toastMsg').textContent = msg;
    $('toastUndo').hidden = !undo;
    $('toast').hidden = false;
    toastTimer = setTimeout(hideToast, TOAST_MS);
}
function hideToast() { $('toast').hidden = true; toastAction = null; clearTimeout(toastTimer); }

/* ---------- focus preservation across re-renders ---------- */
function withFocus(fn) {
    const a = document.activeElement;
    const key = a && a.dataset && a.dataset.key;
    const scrolls = [$('searchResults'), $('zonesContainer')].map((e) => e.scrollTop);
    fn();
    $('searchResults').scrollTop = scrolls[0];
    $('zonesContainer').scrollTop = scrolls[1];
    if (key) {
        const n = document.querySelector('[data-key="' + CSS.escape(key) + '"]');
        if (n && n !== document.activeElement) n.focus({ preventScroll: true });
    }
}

function render() {
    withFocus(() => { renderResults(); renderZones(); });
    renderDetailsAction();
    $('searchResults').dispatchEvent(new Event('scroll')); // refresh custom scrollbar
}

/* ---------- search results ---------- */
function rarityDot(color, small) {
    const d = h('span', { cls: 'rarity-dot' });
    d.style.backgroundColor = color;
    d.style.color = color;
    if (small) { d.style.boxShadow = 'none'; d.style.margin = '0'; }
    return d;
}

function expeditionTag() { return h('span', { cls: 'tag tag-exp', text: 'EXPEDITION' }); }
function unverifiedTag() { return h('span', { cls: 'tag tag-exp', text: 'UNVERIFIED' }); }

function renderResults() {
    const box = $('searchResults');
    box.textContent = '';
    const items = MST.filterItems(data, filters, state.list);
    $('resultCount').textContent = items.length + '/' + data.items.filter((i) => i.status !== 'retired' || filters.showRetired).length;
    if (!items.length) {
        box.appendChild(h('div', { cls: 'no-results', text: 'No salvage found.' }));
        return;
    }
    items.forEach((it) => {
        const tracked = !!state.list[it.id];
        const done = tracked && MST.isComplete(state.list[it.id]);
        const color = RARITY_COLORS[it.rarity] || '#fff';
        const btn = h('button', {
            cls: 'result-item' + (tracked ? ' added' : '') + (done ? ' done' : '') + (it.status === 'retired' ? ' retired' : ''),
            attrs: { type: 'button', 'aria-pressed': String(tracked) },
            data: { id: it.id, key: 'res:' + it.id }
        }, [
            h('div', { cls: 'item-details' }, [
                h('div', { cls: 'item-name', text: it.name }),
                h('div', { cls: 'item-faction', text: (it.factions && it.factions.length ? it.factions.join(', ') : 'Unknown Faction') + (it.status === 'retired' ? ' // RETIRED' : '') })
            ]),
            MST.isUnverified(it) ? unverifiedTag() : null,
            rarityDot(color)
        ]);
        btn.setAttribute('aria-label', it.name + ', ' + it.rarity + (tracked ? ', tracked. Activate to untrack' : '. Activate to track'));
        box.appendChild(btn);
    });
}

/* ---------- zone cards ---------- */
function row(r) {
    const { item, entry } = r;
    const color = RARITY_COLORS[item.rarity] || '#fff';
    const open = openRows.has(item.id);
    const wrap = h('div', { cls: 'salvage-row' + (r.complete ? ' complete' : '') + (open ? ' open' : ''), data: { id: item.id } });
    wrap.style.setProperty('--rc', color);

    const where = (item.sources || []).join(', ');
    const main = h('button', {
        cls: 'row-main',
        attrs: { type: 'button', 'aria-expanded': String(open), 'aria-label': (coarse() ? 'Controls for ' : 'Remove ') + item.name + ', ' + entry.have + ' of ' + entry.target },
        data: { id: item.id, key: 'row:' + item.id, act: 'row' }
    }, [
        h('span', { cls: 'row-top' }, [
            rarityDot(color, true),
            h('span', { cls: 'row-name', text: (r.complete ? '✓ ' : '') + item.name }),
            MST.isUnverified(item) ? unverifiedTag() : null,
            h('span', { cls: 'row-qty', text: entry.have + '/' + entry.target })
        ]),
        where ? h('span', { cls: 'row-where', text: where }) : null,
        r.also && r.also.length ? h('span', { cls: 'row-where', text: 'ALSO: ' + r.also.join(', ') }) : null
    ]);

    const btn = (label, act, extra, aria) => h('button', {
        cls: 'qty-btn' + (extra ? ' ' + extra : ''), text: label,
        attrs: { type: 'button', 'aria-label': aria || label },
        data: { act, id: item.id, key: act + ':' + item.id }
    });
    const controls = h('div', { cls: 'row-controls' }, [
        h('span', { cls: 'ctl-label', text: 'TARGET' }),
        btn('−', 'tminus', '', 'Decrease target for ' + item.name),
        btn('+', 'tplus', '', 'Increase target for ' + item.name),
        btn('+1 LOOTED', 'loot', 'loot', 'Looted one ' + item.name),
        btn('−1', 'unloot', '', 'Undo one looted ' + item.name),
        btn('REMOVE', 'remove', 'remove-btn', 'Remove ' + item.name)
    ]);
    wrap.appendChild(main);
    wrap.appendChild(controls);
    return wrap;
}

function groupEl(g) {
    return h('div', { cls: 'zone-group' }, [
        h('h4', { cls: 'zone-group-title' + (g.anywhere ? ' anywhere' : ''), text: g.label }),
        h('div', { cls: 'tracked-items-list' }, g.items.map(row))
    ]);
}

function cardEl(c) {
    const isGlobal = c.kind === 'global';
    const head = h('div', { cls: 'zone-header' }, [
        h('h3', { text: isGlobal ? 'GLOBAL / CONTAINERS' : c.map.name }),
        h('span', { cls: 'zone-head-right' }, [
            c.top ? h('span', { cls: 'badge-drop', text: '#1 DROP' }) : null,
            h('span', { cls: 'zone-count', text: c.incomplete + ' LEFT // ' + c.remaining + ' QTY' })
        ])
    ]);
    const card = h('div', { cls: 'zone-card' + (c.top ? ' top' : '') + (isGlobal ? ' global' : '') }, [head].concat(c.groups.map(groupEl)));
    if (c.kind === 'map' && c.map.accent) card.style.setProperty('--map-accent', c.map.accent);
    return card;
}

const openRows = new Set(); // touch: rows whose controls are expanded

function renderZones() {
    const tracked = Object.keys(state.list).length;
    const total = $('totalItemsCount');
    total.textContent = tracked + ' Item' + (tracked !== 1 ? 's' : '') + ' Tracked';
    $('trackerTools').hidden = tracked === 0;
    const ranked = MST.rankMaps(state.list, data);

    const note = $('unknownNote');
    note.textContent = '';
    note.hidden = ranked.unknown.length === 0;
    if (ranked.unknown.length) {
        note.appendChild(document.createTextNode(ranked.unknown.length + ' ITEM' + (ranked.unknown.length > 1 ? 'S' : '') + ' NO LONGER IN DATABASE '));
        const f = h('button', { cls: 'link-btn', text: '[FORGET]', attrs: { type: 'button', 'aria-label': 'Forget items no longer in database' }, data: { act: 'forget', key: 'forget' } });
        note.appendChild(f);
    }

    const box = $('zonesContainer');
    box.textContent = '';
    const known = ranked.cards.length + (ranked.global ? 1 : 0);
    if (!known) {
        const empty = h('div', { cls: 'tracker-empty', attrs: { style: 'grid-column: 1 / -1;' } }, [
            h('h3', { text: tracked ? 'Nothing to route' : 'No items tracked' }),
            h('p', { text: tracked ? 'Your saved items are not in the current database.' : 'Search and click items on the left to start finding the best farming zones.' })
        ]);
        box.appendChild(empty);
        return;
    }
    ranked.cards.forEach((c) => box.appendChild(cardEl(c)));
    if (ranked.global) box.appendChild(cardEl(ranked.global));
}

/* ---------- details ---------- */
function showDetails(id, openSheet) {
    const it = idx.byId.get(id);
    if (!it) return;
    detailsId = id;
    const body = $('detailsBody');
    body.textContent = '';
    const color = RARITY_COLORS[it.rarity] || '#fff';
    const title = h('div', { cls: 'det-title' }, [rarityDot(color, true), h('strong', { text: it.name }), h('span', { cls: 'det-rarity', text: it.rarity.toUpperCase() })]);
    title.querySelector('.det-rarity').style.color = color;
    if (it.expedition) title.appendChild(expeditionTag());
    if (MST.isUnverified(it)) title.appendChild(unverifiedTag());
    if (it.status === 'retired') title.appendChild(h('span', { cls: 'tag', text: 'RETIRED' }));
    const locs = (it.locations || []).map((l) => {
        const m = idx.maps.get(l.map);
        return (m ? m.name : l.map).toUpperCase() + ': ' + (l.zones && l.zones.length ? l.zones.join(', ') : 'ANYWHERE');
    });
    const field = (k, v) => h('div', { cls: 'det-field' }, [h('span', { cls: 'det-k', text: k }), h('span', { cls: 'det-v', text: v })]);
    body.appendChild(title);
    body.appendChild(h('div', { cls: 'det-grid' }, [
        field('PRICE', it.price == null ? '—' : it.price.toLocaleString('en-GB') + ' CREDITS'),
        field('FACTIONS', it.factions && it.factions.length ? it.factions.join(', ') : '—'),
        field('LOCATIONS', locs.length ? locs.join(' | ') : 'NONE (SEE SOURCES)'),
        field('SOURCES', it.sources && it.sources.length ? it.sources.join(', ') : '—')
    ]));
    if (it.description) body.appendChild(h('p', { cls: 'det-desc', text: it.description }));
    if (MST.isUnverified(it)) body.appendChild(h('p', { cls: 'det-desc', text: 'Not yet confirmed against an item-level source' }));
    const p = $('detailsPanel');
    p.classList.remove('empty');
    if (openSheet) p.classList.add('open');
    renderDetailsAction();
}

function renderDetailsAction() {
    const b = $('detailsAction');
    if (!detailsId || !idx) { b.hidden = true; return; }
    const t = !!state.list[detailsId];
    b.hidden = false;
    b.textContent = t ? 'UNTRACK' : 'TRACK';
    b.classList.toggle('danger', t);
}

function closeDetails() { $('detailsPanel').classList.remove('open'); }

/* ---------- filters ---------- */
function toggleIn(arr, v) { const i = arr.indexOf(v); if (i === -1) arr.push(v); else arr.splice(i, 1); }

function buildFilters() {
    const bar = $('filterBar');
    bar.textContent = '';
    const opts = MST.filterOptions(data);
    const chip = (label, pressed, onClick) => {
        const c = h('button', { cls: 'chip', text: label, attrs: { type: 'button', 'aria-pressed': String(pressed) } });
        c.addEventListener('click', () => { onClick(c); updateFilterCount(); render(); });
        return c;
    };
    const group = (title, chips) => bar.appendChild(h('div', { cls: 'chip-group' }, [h('span', { cls: 'chip-title', text: title })].concat(chips)));
    const arrChip = (arr, v, label) => chip(label.toUpperCase(), false, (c) => { toggleIn(arr, v); c.setAttribute('aria-pressed', String(arr.includes(v))); });
    group('RARITY', opts.rarities.map((r) => arrChip(filters.rarities, r, r)));
    if (opts.factions.length) group('FACTION', opts.factions.map((f) => arrChip(filters.factions, f, f)));
    group('MAP', opts.maps.map((m) => arrChip(filters.maps, m.id, m.name)));
    group('VIEW', [
        chip('TRACKED ONLY', false, (c) => { filters.trackedOnly = !filters.trackedOnly; c.setAttribute('aria-pressed', String(filters.trackedOnly)); }),
        chip('SHOW RETIRED', false, (c) => { filters.showRetired = !filters.showRetired; c.setAttribute('aria-pressed', String(filters.showRetired)); })
    ]);
}

function updateFilterCount() {
    const n = filters.rarities.length + filters.factions.length + filters.maps.length + (filters.trackedOnly ? 1 : 0) + (filters.showRetired ? 1 : 0);
    $('filterCount').textContent = n ? '(' + n + ')' : '';
}

/* ---------- settings / share ---------- */
function applySettingsUI() {
    $('optSquad').checked = state.settings.squadShare;
    $('optIntro').checked = state.settings.bootIntro;
    $('optCursor').checked = state.settings.customCursor;
    setCursorEnabled(state.settings.customCursor);
    $('shareBlock').hidden = !state.settings.squadShare;
}

function openModal(id, trigger, focusEl) {
    $(id).hidden = false;
    const f = focusEl || $(id).querySelector('input, button');
    if (f) f.focus();
    if (trigger) trigger.setAttribute('aria-expanded', 'true');
}
function closeSettings() {
    if ($('settingsPanel').hidden) return false;
    $('settingsPanel').hidden = true;
    $('settingsBtn').setAttribute('aria-expanded', 'false');
    $('settingsBtn').focus();
    return true;
}

let pendingImport = null;
function offerImport(list, label) {
    pendingImport = list;
    const n = Object.keys(list).length;
    $('sharePromptText').textContent = label + ': ' + n + ' ITEM' + (n !== 1 ? 'S' : '') + '. REPLACE YOUR LIST, MERGE INTO IT, OR IGNORE?';
    openModal('sharePrompt', null, $('shareMerge'));
}
function resolveImport(mode) {
    $('sharePrompt').hidden = true;
    const list = pendingImport;
    pendingImport = null;
    if (location.hash.indexOf('list=') !== -1) history.replaceState(null, '', location.pathname + location.search);
    if (!list || mode === 'ignore') return;
    commit(MST.applyShare(state.list, list, mode), 'List ' + (mode === 'replace' ? 'replaced' : 'merged'), 'LIST ' + mode.toUpperCase() + 'D');
}
function checkShareHash() {
    if (!data || introActive || location.hash.indexOf('list=') === -1) return;
    const r = MST.parseShareHash(location.hash);
    if (r && r.ok) offerImport(r.list, 'SHARED LIST');
    else { showToast('SHARE LINK INVALID OR CORRUPT'); history.replaceState(null, '', location.pathname + location.search); }
}

async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (e) {
        const t = h('textarea', { attrs: { 'aria-hidden': 'true' } });
        t.value = text; t.style.cssText = 'position:fixed;opacity:0';
        document.body.appendChild(t); t.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (e2) { /* ignore */ }
        t.remove();
        return ok;
    }
}

function setupSettings() {
    $('settingsBtn').addEventListener('click', () => { if ($('settingsPanel').hidden) openModal('settingsPanel', $('settingsBtn')); else closeSettings(); });
    $('settingsClose').addEventListener('click', closeSettings);
    $('optSquad').addEventListener('change', (e) => { state.settings.squadShare = e.target.checked; persist(); applySettingsUI(); });
    $('optIntro').addEventListener('change', (e) => { state.settings.bootIntro = e.target.checked; persist(); });
    $('optCursor').addEventListener('change', (e) => { state.settings.customCursor = e.target.checked; persist(); applySettingsUI(); });
    $('replayBootBtn').addEventListener('click', () => { closeSettings(); startIntro(true); });
    $('copyLinkBtn').addEventListener('click', async () => {
        if (!Object.keys(state.list).length) return showToast('LIST IS EMPTY');
        const url = MST.shareUrl(state.list, location.origin, location.pathname);
        showToast((await copyText(url)) ? 'SHARE LINK COPIED' : 'COPY FAILED');
    });
    $('exportBtn').addEventListener('click', () => {
        const blob = new Blob([MST.exportJSON(state)], { type: 'application/json' });
        const a = h('a', { attrs: { download: 'marathon-salvage-list.json', href: URL.createObjectURL(blob) } });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    $('importBtn').addEventListener('click', () => $('importFile').click());
    $('importFile').addEventListener('change', async (e) => {
        const f = e.target.files[0];
        e.target.value = '';
        if (!f) return;
        if (f.size > 1e6) return showToast('FILE TOO LARGE');
        const r = MST.parseImportJSON(await f.text());
        if (r.ok) { closeSettings(); offerImport(r.list, 'IMPORTED FILE'); } else showToast('IMPORT FAILED: ' + r.error.toUpperCase());
    });
    $('shareReplace').addEventListener('click', () => resolveImport('replace'));
    $('shareMerge').addEventListener('click', () => resolveImport('merge'));
    $('shareIgnore').addEventListener('click', () => resolveImport('ignore'));
}

/* ---------- two-step confirm buttons ---------- */
function confirmButton(btn, label, action) {
    let timer = null;
    const disarm = () => { clearInterval(timer); timer = null; btn.textContent = label; btn.classList.remove('armed'); };
    btn.addEventListener('click', () => {
        if (timer) { disarm(); action(); return; }
        let left = Math.round(CONFIRM_MS / 1000);
        const paint = () => { btn.textContent = 'CONFIRM? (' + left + 'S)'; };
        paint();
        btn.classList.add('armed');
        timer = setInterval(() => { left -= 1; if (left <= 0) disarm(); else paint(); }, 1000);
    });
}

/* ---------- intro ---------- */
let introActive = false;
let introTimer = null;
function endIntro() {
    if (!introActive) return;
    introActive = false;
    clearTimeout(introTimer);
    const screen = $('loadingScreen'), video = $('loadingVideo');
    screen.classList.add('hidden');
    $('appContainer').classList.remove('hidden-app');
    if (video) { try { video.pause(); } catch (e) { /* ignore */ } }
    checkShareHash();
}
function startIntro(force) {
    const video = $('loadingVideo');
    if (!video || reducedMotion() || (!force && !state.settings.bootIntro)) {
        introActive = true; // so endIntro runs its reveal once
        endIntro();
        return;
    }
    introActive = true;
    const app = $('appContainer');
    $('loadingScreen').classList.remove('hidden');
    if (force) app.classList.add('hidden-app'); // re-trigger the glitch-in reveal
    try {
        const src = video.querySelector('source');
        if (src && !src.getAttribute('src') && src.dataset.src) { src.setAttribute('src', src.dataset.src); video.load(); } // download only when the intro really plays
        video.currentTime = 0; const p = video.play(); if (p && p.catch) p.catch(endIntro); } catch (e) { endIntro(); return; }
    clearTimeout(introTimer);
    introTimer = setTimeout(endIntro, 6000); // failsafe: max 6s
}
function setupIntro() {
    const video = $('loadingVideo');
    if (video) {
        video.addEventListener('ended', endIntro);
        video.addEventListener('error', endIntro);
        const src = video.querySelector('source');
        if (src) src.addEventListener('error', endIntro); // <source> errors do not bubble to the video
    }
    $('loadingScreen').addEventListener('click', endIntro);
    document.addEventListener('keydown', (e) => {
        if (introActive && (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); endIntro(); }
    }, true);
}

/* ---------- events ---------- */
function setupEvents() {
    const search = $('searchInput');
    search.addEventListener('input', () => { filters.query = search.value; render(); });

    // results: click toggles on mouse; on touch it opens details with a TRACK/UNTRACK button
    const results = $('searchResults');
    results.addEventListener('click', (e) => {
        const b = e.target.closest('.result-item');
        if (!b) return;
        const id = b.dataset.id;
        if (coarse()) { showDetails(id, true); return; }
        if (state.list[id]) untrack(id); else track(id);
    });
    const hover = (e) => {
        const b = e.target.closest && e.target.closest('.result-item, .row-main');
        if (b && !coarse()) showDetails(b.dataset.id, false);
    };
    ['#searchResults', '#zonesContainer'].forEach((s) => {
        const c = document.querySelector(s);
        c.addEventListener('mouseover', hover);
        c.addEventListener('focusin', (e) => {
            const b = e.target.closest && e.target.closest('.result-item, .row-main');
            if (b) showDetails(b.dataset.id, false);
        });
    });

    $('zonesContainer').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-act]');
        if (!b) return;
        const id = b.dataset.id, act = b.dataset.act, l = state.list;
        if (act === 'row') {
            if (coarse()) {
                if (openRows.has(id)) openRows.delete(id); else openRows.add(id);
                render();
            } else untrack(id);
        } else if (act === 'remove') { openRows.delete(id); untrack(id); }
        else if (act === 'tplus') commit(MST.adjustTarget(l, id, 1), 'Target ' + nameOf(id) + ' ' + (l[id].target + 1));
        else if (act === 'tminus') commit(MST.adjustTarget(l, id, -1), 'Target ' + nameOf(id) + ' ' + Math.max(1, l[id].target - 1));
        else if (act === 'loot') commit(MST.addHave(l, id, 1), 'Looted ' + nameOf(id) + (l[id].have + 1 >= l[id].target ? ', complete' : ''));
        else if (act === 'unloot') commit(MST.addHave(l, id, -1), 'Looted count reduced for ' + nameOf(id));
    });
    // the unknown-note FORGET button lives in the tracker tools bar
    $('unknownNote').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-act="forget"]');
        if (!b) return;
        let n = state.list;
        MST.unknownIds(n, data).forEach((u) => { n = MST.untrackItem(n, u); });
        commit(n, 'Forgot unknown items', 'FORGOT UNKNOWN ITEMS');
    });

    confirmButton($('clearCompletedBtn'), 'CLEAR COMPLETED', () => {
        const n = MST.clearCompleted(state.list);
        if (Object.keys(n).length === Object.keys(state.list).length) return showToast('NOTHING COMPLETED YET');
        commit(n, 'Cleared completed items', 'CLEARED COMPLETED');
    });
    confirmButton($('clearAllBtn'), 'CLEAR ALL', () => commit({}, 'Cleared all items', 'CLEARED ALL ITEMS'));

    $('toastUndo').addEventListener('click', () => { const a = toastAction; hideToast(); if (a) a(); });
    $('detailsClose').addEventListener('click', closeDetails);
    $('detailsAction').addEventListener('click', () => {
        if (!detailsId) return;
        if (state.list[detailsId]) untrack(detailsId); else track(detailsId);
    });
    $('filterToggle').addEventListener('click', () => {
        const t = $('filterToggle');
        const open = t.getAttribute('aria-expanded') !== 'true';
        t.setAttribute('aria-expanded', String(open));
        $('filterBar').hidden = !open;
    });
    if (window.matchMedia('(max-width: 819px), (max-height: 900px)').matches) {
        $('filterToggle').setAttribute('aria-expanded', 'false');
        $('filterBar').hidden = true;
    }

    document.addEventListener('keydown', (e) => {
        if (introActive) return;
        const tag = (e.target.tagName || '').toLowerCase();
        const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
        if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            search.focus();
            search.select();
        } else if (e.key === 'Escape') {
            if (!$('sharePrompt').hidden) resolveImport('ignore');
            else if (closeSettings()) { /* closed */ }
            else if ($('detailsPanel').classList.contains('open')) closeDetails();
            else if (search.value) { search.value = ''; filters.query = ''; render(); }
            else if (!$('toast').hidden) hideToast();
        }
    });
    window.addEventListener('hashchange', checkShareHash);
}

/* ---------- boot ---------- */
async function init() {
    try { store = MST.createStore(window.localStorage, null); } catch (e) { store = MST.createStore(null, null); }
    state = store.load(); // settings are needed before the intro; list migration happens once data is known
    setupIntro();
    startIntro(false);

    try {
        const res = await fetch(DATA_URL);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        data = await res.json();
        const problems = MST.validateData(data);
        if (problems.length) console.warn('salvage.json validation problems:', problems);
        idx = MST.buildIndex(data);
        try { store = MST.createStore(window.localStorage, data); } catch (e) { store = MST.createStore(null, data); }
        state = store.load(); // now migrates the legacy key if needed (old key is left untouched)
    } catch (err) {
        console.error('Failed to load salvage data:', err);
        $('zonesContainer').textContent = '';
        $('zonesContainer').appendChild(h('div', { cls: 'tracker-empty', attrs: { style: 'grid-column: 1 / -1;' } }, [
            h('h3', { text: 'Data Load Error' }), h('p', { text: 'Could not load ' + DATA_URL + '.' })
        ]));
        return;
    }
    $('dataVersion').textContent = MST.versionLabel(data);
    buildFilters();
    applySettingsUI();
    setupSettings();
    setupEvents();
    render();
    persist();
    checkShareHash();
}

initCursor();
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

/* Custom scrollbar for results container so cursor tracks during drag */
function initCustomScrollbar() {
    const container = $('searchResults');
    const thumb = $('scrollbarThumb');
    const scrollbar = $('customScrollbar');

    function updateThumb() {
        const ratio = container.clientHeight / container.scrollHeight;
        if (ratio >= 1) { scrollbar.style.opacity = '0'; return; }
        scrollbar.style.opacity = '1';
        const trackHeight = scrollbar.clientHeight;
        const thumbHeight = Math.max(ratio * trackHeight, 30);
        const thumbTop = (container.scrollTop / container.scrollHeight) * trackHeight;
        thumb.style.height = thumbHeight + 'px';
        thumb.style.top = thumbTop + 'px';
    }
    container.addEventListener('scroll', updateThumb);
    new ResizeObserver(updateThumb).observe(container);

    let isDragging = false, startY = 0, startScrollTop = 0;
    thumb.addEventListener('mousedown', (e) => {
        isDragging = true; startY = e.clientY; startScrollTop = container.scrollTop; e.preventDefault();
    });
    document.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        container.scrollTop = startScrollTop + (e.clientY - startY) * (container.scrollHeight / container.clientHeight);
    });
    document.addEventListener('mouseup', () => { isDragging = false; });
    updateThumb();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initCustomScrollbar); else initCustomScrollbar();

/* ---------- PWA: service worker + install UX ---------- */
(function initPWA() {
    if ('serviceWorker' in navigator && !/[?&]nosw(&|=|$)/.test(location.search)) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW registration failed:', e));
        });
    }
    const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    if (standalone) return; // already installed: leave the install block hidden
    const run = () => {
        const block = document.getElementById('installBlock');
        const btn = document.getElementById('installBtn');
        const hint = document.getElementById('installHint');
        if (!block || !btn || !hint) return;
        let deferred = null;
        const isSafari = /^((?!chrome|chromium|android|crios|fxios).)*safari/i.test(navigator.userAgent);
        if (isSafari) { block.hidden = false; hint.hidden = false; }
        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferred = e;
            block.hidden = false; btn.hidden = false; hint.hidden = true;
        });
        btn.addEventListener('click', async () => {
            if (!deferred) return;
            const ev = deferred; deferred = null;
            btn.hidden = true;
            try { await ev.prompt(); await ev.userChoice; } catch (err) { /* ignore */ }
            block.hidden = true;
        });
        window.addEventListener('appinstalled', () => { block.hidden = true; });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
