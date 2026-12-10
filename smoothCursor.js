const SMOOTHING_FACTOR = 0.15;
const SETTLE_DISTANCE = 0.1; // px; below this the trail is considered settled
const INTERACTIVE = 'a, button, input, select, textarea, label, [role="button"], .result-item, .row-main, .chip, .loading-screen';

const MST = globalThis.MST;
const { isThrottled, DETECT_FRAMES, PROBE_FRAMES, PROBE_INTERVAL_MS, IDLE_GAP_MS, RECOVER_MEDIAN_MS, WARMUP_FRAMES } = MST;

// User setting (Settings > Custom cursor). script.js drives it via setCursorEnabled().
let userEnabled = true;
let controller = null;
export function setCursorEnabled(on) {
    userEnabled = !!on;
    if (controller) controller.sync();
}

// Custom cursor is disabled entirely for touch (coarse pointer) and reduced motion.
function cursorDisabled() {
    return window.matchMedia('(pointer: coarse)').matches ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function initCursor() {
    const primary = document.getElementById('cursor-primary');
    const secondary = document.getElementById('cursor-secondary');
    const root = document.documentElement;
    if (!primary || !secondary) return;

    const mouse = { x: -100, y: -100 };
    const trail = { x: -100, y: -100 };
    let visible = false;
    let running = false;
    let enabled = false;
    let fallback = false; // throttled display: native cursor shown, custom one hidden
    let lastTs = null;
    let skip = 0;
    let deltas = [];
    let probing = false;
    let probeToken = 0;
    let lastProbe = -Infinity;
    let lastX = NaN;
    let lastY = NaN;

    function onMove(e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        if (fallback) { maybeProbe(false); return; }
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        if (!visible) {
            trail.x = mouse.x;
            trail.y = mouse.y;
            visible = true;
            primary.style.opacity = '1';
            secondary.style.opacity = '1';
        }
        // Primary dot follows the pointer with zero frame lag.
        primary.style.transform = `translate3d(${mouse.x}px, ${mouse.y}px, 0) translate(-50%, -50%)`;
        start();
    }
    function onLeave() {
        visible = false;
        primary.style.opacity = '0';
        secondary.style.opacity = '0';
    }
    function onEnter() {
        visible = true;
        primary.style.opacity = '1';
        secondary.style.opacity = '1';
    }
    // Hover state via event delegation instead of polling elementFromPoint every frame.
    function onOver(e) {
        secondary.classList.toggle('cursor-hover', !!(e.target.closest && e.target.closest(INTERACTIVE)));
    }
    function onOut(e) {
        if (!e.relatedTarget) secondary.classList.remove('cursor-hover');
    }
    const onDown = () => secondary.classList.add('cursor-click');
    const onUp = () => secondary.classList.remove('cursor-click');

    function hideBoth() {
        primary.style.opacity = '0';
        secondary.style.opacity = '0';
        visible = false;
    }
    function enterFallback() {
        fallback = true;
        running = false;
        root.classList.remove('custom-cursor-on');
        hideBoth();
    }
    function leaveFallback() {
        fallback = false;
        root.classList.add('custom-cursor-on');
    }
    // Median frame delta of a short rAF run decides whether to restore the custom cursor.
    function maybeProbe(force) {
        if (probing || !fallback || document.hidden) return;
        const now = performance.now();
        if (!force && now - lastProbe < PROBE_INTERVAL_MS) return;
        lastProbe = now;
        probing = true;
        const token = ++probeToken;
        const d = [];
        let prev = null;
        let warm = WARMUP_FRAMES;
        const step = (ts) => {
            if (token !== probeToken) return;
            if (prev !== null) {
                const dt = ts - prev;
                if (warm > 0) warm--; else if (dt <= IDLE_GAP_MS) d.push(dt);
            }
            prev = ts;
            if (d.length < PROBE_FRAMES && !document.hidden) { requestAnimationFrame(step); return; }
            probing = false;
            if (document.hidden) return;
            if (d.length >= PROBE_FRAMES / 2 && !isThrottled(d, RECOVER_MEDIAN_MS) && enabled) leaveFallback();
        };
        requestAnimationFrame(step);
    }
    function onVisibility() {
        if (document.hidden) { probeToken++; probing = false; } else if (fallback) maybeProbe(true);
    }

    function frame(ts) {
        if (fallback) { running = false; return; }
        // Throttle detection: collect active frame deltas, ignoring warm-up frames and idle gaps.
        if (lastTs !== null) {
            const dt = ts - lastTs;
            if (skip > 0) skip--;
            else if (dt <= IDLE_GAP_MS) deltas.push(dt);
        }
        lastTs = ts;
        if (deltas.length >= DETECT_FRAMES) {
            const throttled = isThrottled(deltas);
            deltas = [];
            if (throttled) { enterFallback(); return; }
        }
        trail.x += (mouse.x - trail.x) * SMOOTHING_FACTOR;
        trail.y += (mouse.y - trail.y) * SMOOTHING_FACTOR;
        const settled = Math.abs(mouse.x - trail.x) < SETTLE_DISTANCE && Math.abs(mouse.y - trail.y) < SETTLE_DISTANCE;
        if (settled) { trail.x = mouse.x; trail.y = mouse.y; }

        // Only the trailing ring is written per frame, and only when its position changed.
        if (trail.x !== lastX || trail.y !== lastY) {
            lastX = trail.x; lastY = trail.y;
            secondary.style.transform = `translate3d(${trail.x}px, ${trail.y}px, 0) translate(-50%, -50%)`;
        }

        if (settled || !enabled) { running = false; return; } // loop stops until next pointermove
        requestAnimationFrame(frame);
    }
    function start() {
        if (running || !enabled) return;
        running = true;
        lastTs = null; skip = WARMUP_FRAMES; // frames right after a restart are not representative
        requestAnimationFrame(frame);
    }

    const el = document.documentElement;
    function enable() {
        if (enabled) return;
        enabled = true;
        fallback = false;
        deltas = [];
        root.classList.add('custom-cursor-on');
        document.addEventListener('visibilitychange', onVisibility);
        document.addEventListener('pointermove', onMove, { passive: true });
        el.addEventListener('mouseleave', onLeave);
        el.addEventListener('mouseenter', onEnter);
        document.addEventListener('mouseover', onOver);
        document.addEventListener('mouseout', onOut);
        document.addEventListener('mousedown', onDown);
        document.addEventListener('mouseup', onUp);
    }
    function disable() {
        enabled = false;
        fallback = false;
        probeToken++; probing = false;
        root.classList.remove('custom-cursor-on');
        document.removeEventListener('visibilitychange', onVisibility);
        document.removeEventListener('pointermove', onMove);
        el.removeEventListener('mouseleave', onLeave);
        el.removeEventListener('mouseenter', onEnter);
        document.removeEventListener('mouseover', onOver);
        document.removeEventListener('mouseout', onOut);
        document.removeEventListener('mousedown', onDown);
        document.removeEventListener('mouseup', onUp);
        hideBoth();
    }
    function sync() { if (!userEnabled || cursorDisabled()) disable(); else enable(); }
    controller = { sync };

    sync();
    ['(pointer: coarse)', '(prefers-reduced-motion: reduce)'].forEach((q) => {
        const mq = window.matchMedia(q);
        if (mq.addEventListener) mq.addEventListener('change', sync);
    });
}
