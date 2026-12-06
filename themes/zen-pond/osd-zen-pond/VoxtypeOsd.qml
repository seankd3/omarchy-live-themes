// Zen Pond's dictation popup: concentric water rings spreading outward from a
// warm koi-gold center droplet as you speak, with gentle jade ripple trails.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(480, 160)

    readonly property color koi: "#f0a352"

    draw: function (ctx) {
        const cx = box.width / 2, cy = box.height / 2;
        const t = time, a = appear, v = level;
        const tau = Math.PI * 2;

        // Soft dark pool backing for legibility over bright apps.
        let pool = ctx.createRadialGradient(cx, cy, 10, cx, cy, 190 * a);
        pool.addColorStop(0, tint(background, 0.88 * a));
        pool.addColorStop(0.7, tint(background, 0.45 * a));
        pool.addColorStop(1, tint(background, 0));
        ctx.fillStyle = pool;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 195 * a, 68 * a, 0, 0, tau);
        ctx.fill();

        // Five concentric expanding ripple ellipses driven by voice amplitude.
        for (let i = 0; i < 5; i++) {
            const phase = (t * (thinking ? 0.9 : 0.65) + i / 5) % 1;
            const s = thinking ? 0.45 : voice(Math.max(0, samples - 1 - i * 8));
            const rx = (22 + phase * (135 + 45 * s)) * a;
            const ry = rx * 0.36;
            const fade = Math.sin(phase * Math.PI) * (0.28 + 0.72 * (0.4 * v + 0.6 * s)) * a;
            ctx.beginPath();
            ctx.ellipse(cx, cy, rx, ry, 0, 0, tau);
            light(ctx, i === 0 ? koi : accent, 1.8 * (1 - 0.5 * phase), fade);
        }

        // Center koi-gold droplet pulsing with voice.
        const r = (9 + 10 * v) * a;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, tau);
        ctx.fillStyle = tint(koi, (0.75 + 0.25 * v) * a);
        ctx.fill();
        light(ctx, foreground, 1.4, (0.55 + 0.45 * v) * a);
    }
}
