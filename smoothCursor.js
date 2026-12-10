const SMOOTHING_FACTOR = 0.15;
const SETTLE_DISTANCE = 0.1; // px; below this the trail is considered settled
const INTERACTIVE = 'a, button, input, select, textarea, label, [role="button"], .result-item, .row-main, .chip, .loading-screen';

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
    let lastX = NaN;
    let lastY = NaN;

    function onMove(e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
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

    function frame() {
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
        requestAnimationFrame(frame);
    }

    const el = document.documentElement;
    function enable() {
        if (enabled) return;
        enabled = true;
        root.classList.remove('no-custom-cursor');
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
        root.classList.add('no-custom-cursor');
        document.removeEventListener('pointermove', onMove);
        el.removeEventListener('mouseleave', onLeave);
        el.removeEventListener('mouseenter', onEnter);
        document.removeEventListener('mouseover', onOver);
        document.removeEventListener('mouseout', onOut);
        document.removeEventListener('mousedown', onDown);
        document.removeEventListener('mouseup', onUp);
        primary.style.opacity = '0';
        secondary.style.opacity = '0';
        visible = false;
    }
    function sync() { if (cursorDisabled()) disable(); else enable(); }

    sync();
    ['(pointer: coarse)', '(prefers-reduced-motion: reduce)'].forEach((q) => {
        const mq = window.matchMedia(q);
        if (mq.addEventListener) mq.addEventListener('change', sync);
    });
}
