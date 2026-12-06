// Drafting Table's dictation popup: an architectural vernier scale and
// oscillating technical drafting needle on a crisp vellum card with corner
// registration marks.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(540, 130)

    readonly property color vermilion: "#b83227"

    draw: function (ctx) {
        const cx = box.width / 2, cy = box.height / 2;
        const t = time, a = appear, v = level;
        const w = 440 * a, h = 76 * a;
        const x0 = cx - w / 2, y0 = cy - h / 2;

        // Warm vellum drafting slip with sharp cobalt hairline border.
        ctx.fillStyle = tint(background, 0.95 * a);
        ctx.fillRect(x0, y0, w, h);
        ctx.strokeStyle = tint(accent, 0.85 * a);
        ctx.lineWidth = 1.2;
        ctx.strokeRect(x0, y0, w, h);

        // Corner registration crosshairs.
        const m = 8;
        ctx.strokeStyle = tint(vermilion, 0.75 * a);
        ctx.beginPath();
        for (const [px, py] of [[x0, y0], [x0 + w, y0], [x0, y0 + h], [x0 + w, y0 + h]]) {
            ctx.moveTo(px - m, py); ctx.lineTo(px + m, py);
            ctx.moveTo(px, py - m); ctx.lineTo(px, py + m);
        }
        ctx.stroke();

        // Vernier millimeter scale ticks along bottom.
        const pad = 28;
        const span = Math.max(10, w - pad * 2);
        const ticks = 40;
        ctx.strokeStyle = tint(foreground, 0.35 * a);
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i <= ticks; i++) {
            const x = x0 + pad + (i / ticks) * span;
            const len = (i % 5 === 0) ? 12 : 6;
            ctx.moveTo(x, y0 + h - 8);
            ctx.lineTo(x, y0 + h - 8 - len);
        }
        ctx.stroke();

        // Live technical voice profile drawn in cobalt ink, vermilion pen head.
        ctx.beginPath();
        const pts = 64;
        for (let i = 0; i < pts; i++) {
            const u = i / (pts - 1);
            const x = x0 + pad + u * span;
            const s = thinking
                ? 0.25 * Math.sin(u * 18 - t * 8) * Math.sin(u * Math.PI)
                : (voice(Math.floor(u * (samples - 1))) - 0.1) * 1.4;
            const y = cy - 4 - s * 24 * a;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = tint(accent, 0.92 * a);
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Vermilion drafting cursor tracking peak loudness.
        const curX = x0 + pad + (thinking ? ((t * 0.6) % 1) : Math.min(1, v * 1.15)) * span;
        ctx.strokeStyle = tint(vermilion, 0.92 * a);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(curX, y0 + 10);
        ctx.lineTo(curX, y0 + h - 10);
        ctx.stroke();
    }
}
