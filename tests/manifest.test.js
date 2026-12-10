const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const m = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'manifest.webmanifest'), 'utf8'));
const relative = (u) => typeof u === 'string' && !u.startsWith('/') && !/^[a-z]+:/i.test(u);

test('manifest required fields', () => {
    assert.strictEqual(m.name, 'Marathon Salvage Tracker');
    assert.strictEqual(m.short_name, 'Salvage');
    assert.strictEqual(m.display, 'standalone');
    assert.strictEqual(m.background_color, '#050505');
    assert.strictEqual(m.theme_color, '#050505');
    assert.ok(m.description && m.description.length > 0);
});

test('start_url and scope are relative', () => {
    assert.ok(relative(m.start_url));
    assert.ok(relative(m.scope));
});

test('icons: 4 entries, relative, with sizes and purposes', () => {
    assert.strictEqual(m.icons.length, 4);
    const by = Object.fromEntries(m.icons.map((i) => [i.src, i]));
    for (const i of m.icons) { assert.ok(relative(i.src)); assert.strictEqual(i.type, 'image/png'); assert.match(i.sizes, /^\d+x\d+$/); }
    assert.strictEqual(by['icons/icon-192.png'].sizes, '192x192');
    assert.strictEqual(by['icons/icon-512.png'].sizes, '512x512');
    assert.strictEqual(by['icons/icon-maskable-512.png'].purpose, 'maskable');
    assert.strictEqual(by['icons/apple-touch-icon-180.png'].sizes, '180x180');
});

test('index.html links the manifest and apple touch icon', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    assert.match(html, /rel="manifest" href="manifest\.webmanifest"/);
    assert.match(html, /rel="apple-touch-icon" href="icons\/apple-touch-icon-180\.png"/);
});
