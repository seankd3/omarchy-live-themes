// Tektronix's dictation popup: a recessed CRT oscilloscope graticule with a
// blazing P31 phosphor live voice trace and amber trigger sweep while thinking.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(560, 150)

    readonly property color amber: "#ffb84d"

    draw: function (ctx) {
        const cx = box.width / 2, cy = box.height / 2;
        const t = time, a = appear, v = level;
        const w = 460 * a, h = 96 * a;
        const x0 = cx - w / 2, y0 = cy - h / 2;

        // Dark P31 CRT glass screen with rounded corners.
        ctx.fillStyle = tint(background, 0.93 * a);
        ctx.fillRect(x0, y0, w, h);

        // 10x4 oscilloscope graticule inside screen.
        ctx.strokeStyle = tint(accent, 0.16 * a);
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 1; i < 10; i++) {
            const x = x0 + (i / 10) * w;
            ctx.moveTo(x, y0); ctx.lineTo(x, y0 + h);
        }
        for (let j = 1; j < 4; j++) {
            const y = y0 + (j / 4) * h;
            ctx.moveTo(x0, y); ctx.lineTo(x0 + w, y);
        }
        ctx.stroke();

        // Outer instrument bezel.
        ctx.strokeStyle = tint(accent, 0.72 * a);
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x0, y0, w, h);

        // Live P31 phosphor oscilloscope trace.
        const pts = 80;
        ctx.beginPath();
        for (let i = 0; i < pts; i++) {
            const u = i / (pts - 1);
            const x = x0 + 8 + u * Math.max(10, w - 16);
            const s = thinking
                ? Math.sin(u * Math.PI * 6 - t * 9) * 0.45 * Math.sin(u * Math.PI)
                : (voice(Math.floor(u * (samples - 1))) * 2 - 0.35) * Math.sin(u * Math.PI * 8 + t * 14);
            const y = cy - s * (h * 0.38);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        light(ctx, thinking ? amber : accent, 2.2 + 1.2 * v, (0.75 + 0.25 * v) * a);

        // Amber trigger sweep dot when thinking.
        if (thinking) {
            const sx = x0 + ((t * 1.1) % 1) * w;
            ctx.beginPath();
            ctx.moveTo(sx, y0 + 2);
            ctx.lineTo(sx, y0 + h - 2);
            light(ctx, amber, 2.0, 0.75 * a);
        }
    }
}
