/* Marathon Salvage Tracker service worker.
   BUMP CACHE when the precache list below changes (see claude.md, PWA section). */
const CACHE = 'mst-v3';
const PRECACHE = [
    './', 'index.html', 'style.css', 'features.css', 'smoothCursor.css', 'smoothCursor.js',
    'lib.js', 'script.js', 'data/salvage.json', 'manifest.webmanifest',
    'Marathon_Logo.png', 'Marathon_Logo_alpha.png', 'Marathon_Bungie_Icon.svg',
    'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon-180.png'
];
const OFFLINE_HTML = '<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title>' +
    '<body style="background:#050505;color:#e6ff00;font:16px monospace;display:grid;place-items:center;height:100vh;margin:0;text-align:center">' +
    '<div><h1>OFFLINE</h1><p>No connection and nothing cached yet. Reconnect and reload.</p></div>';

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        // One by one so a missing file (e.g. an icon not deployed yet) never breaks install.
        await Promise.all(PRECACHE.map((u) => cache.add(u).catch(() => {})));
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k.startsWith('mst-') && k !== CACHE).map((k) => caches.delete(k)));
        await self.clients.claim();
    })());
});

async function put(req, res) {
    if (res && res.ok && res.status !== 206 && res.type !== 'opaque') {
        try { (await caches.open(CACHE)).put(req, res.clone()); } catch (e) { /* ignore */ }
    }
}

async function networkFirst(req, fallbackKey) {
    try {
        const res = await fetch(req);
        await put(req, res);
        return res;
    } catch (e) {
        const hit = (await caches.match(req)) || (fallbackKey && (await caches.match(fallbackKey)));
        if (hit) return hit;
        if (req.mode === 'navigate') return new Response(OFFLINE_HTML, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        return Response.error();
    }
}

async function staleWhileRevalidate(req, event) {
    const hit = await caches.match(req);
    const net = fetch(req).then(async (res) => { await put(req, res); return res; }).catch(() => null);
    if (hit) { event.waitUntil(net); return hit; }
    return (await net) || Response.error();
}

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return; // never touch cross-origin (Google Fonts etc.)
    if (req.headers.has('range')) return; // media range requests go straight to the network
    if (req.mode === 'navigate') {
        event.respondWith(networkFirst(req, './'));
    } else if (url.pathname.endsWith('/data/salvage.json') || /\.(js|css|webmanifest)$/.test(url.pathname)) {
        event.respondWith(networkFirst(req));
    } else {
        event.respondWith(staleWhileRevalidate(req, event));
    }
});
