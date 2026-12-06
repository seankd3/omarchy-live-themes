// Optical Prism's dictation popup: a collimated white beam enters an
// equilateral crystal prism from the left and fans out into a 7-band spectrum
// on the right, fanning wider and brighter as you speak.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(560, 160)

    readonly property var bands: ["#ff6b78", "#ff9a5c", "#ffd66b", "#5ce6a0", "#72e5ff", "#6fa8ff", "#c290ff"]

    draw: function (ctx) {
        const cx = box.width / 2 - 20, cy = box.height / 2 + 6;
        const t = time, a = appear, v = level;
        const size = 46 * (0.65 + 0.35 * a);

        // Soft dark backdrop plate so the beam reads over any window.
        let bg = ctx.createRadialGradient(cx + 20, cy, 12, cx + 20, cy, 240 * a);
        bg.addColorStop(0, tint(background, 0.90 * a));
        bg.addColorStop(0.75, tint(background, 0.50 * a));
        bg.addColorStop(1, tint(background, 0));
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, box.width, box.height);

        // Incoming white collimated beam from the left.
        const bx0 = cx - 220 * a, by0 = cy + 28;
        const hitX = cx - size * 0.45, hitY = cy - 4;
        ctx.beginPath();
        ctx.moveTo(bx0, by0);
        ctx.lineTo(hitX, hitY);
        light(ctx, foreground, 2.2 + 2.4 * v, (0.65 + 0.35 * v) * a);

        // Seven dispersed spectral rays fanning right from the exit face.
        const exX = cx + size * 0.42, exY = cy - 6;
        for (let i = 0; i < bands.length; i++) {
            const frac = i / (bands.length - 1) - 0.5;
            const s = thinking
                ? 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(t * 5 - i * 0.7), 2)
                : voice(Math.max(0, samples - 1 - i * 4));
            const spread = (42 + 34 * (0.4 * v + 0.6 * s)) * a;
            const endX = exX + (195 + 35 * s) * a;
            const endY = exY + frac * spread * 2.1 + 14;
            let grad = ctx.createLinearGradient(exX, exY, endX, endY);
            grad.addColorStop(0, tint(bands[i], (0.55 + 0.45 * s) * a));
            grad.addColorStop(1, tint(bands[i], 0));
            ctx.beginPath();
            ctx.moveTo(exX, exY + frac * 12);
            ctx.lineTo(endX, endY);
            light(ctx, grad, 2.0 + 2.0 * s, 1);
        }

        // Equilateral crystal prism triangle.
        const h = size * 0.866;
        ctx.beginPath();
        ctx.moveTo(cx, cy - h * 0.68);
        ctx.lineTo(cx + size * 0.68, cy + h * 0.48);
        ctx.lineTo(cx - size * 0.68, cy + h * 0.48);
        ctx.closePath();
        ctx.fillStyle = tint(accent, 0.14 * a);
        ctx.fill();
        light(ctx, foreground, 2.0, (0.75 + 0.25 * v) * a);
    }
}
