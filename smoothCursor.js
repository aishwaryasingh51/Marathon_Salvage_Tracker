const SMOOTHING_FACTOR = 0.15;
const INTERACTIVE = 'a, button, input, select, textarea, .result-item, .tracked-item, .loading-screen';

export function initCursor() {
    const primary = document.getElementById('cursor-primary');
    const secondary = document.getElementById('cursor-secondary');

    let mouse = { x: -100, y: -100 };
    let trail = { x: -100, y: -100 };
    let visible = false;

    document.addEventListener('mousemove', (e) => {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
        if (!visible) {
            trail.x = mouse.x;
            trail.y = mouse.y;
            visible = true;
            primary.style.opacity = '1';
            secondary.style.opacity = '1';
        }
    });

    document.addEventListener('mouseleave', () => {
        visible = false;
        primary.style.opacity = '0';
        secondary.style.opacity = '0';
    });

    document.addEventListener('mouseenter', () => {
        visible = true;
        primary.style.opacity = '1';
        secondary.style.opacity = '1';
    });

    document.addEventListener('mousedown', () => secondary.classList.add('cursor-click'));
    document.addEventListener('mouseup', () => secondary.classList.remove('cursor-click'));

    function animate() {
        trail.x += (mouse.x - trail.x) * SMOOTHING_FACTOR;
        trail.y += (mouse.y - trail.y) * SMOOTHING_FACTOR;

        primary.style.transform = `translate(${mouse.x}px, ${mouse.y}px) translate(-50%, -50%)`;
        secondary.style.transform = `translate(${trail.x}px, ${trail.y}px) translate(-50%, -50%)`;

        const el = document.elementFromPoint(mouse.x, mouse.y);
        const hovering = !!(el && el.closest(INTERACTIVE));
        secondary.classList.toggle('cursor-hover', hovering);

        requestAnimationFrame(animate);
    }

    animate();
}
