// Ferrofluid's dictation popup: a dark liquid-chrome sphere whose perimeter
// erupts into smooth Rosensweig magnetic spikes with the voice, ringed by a
// cool chrome highlight and tungsten induction pulse while thinking.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(460, 180)

    readonly property color tungsten: "#ff9e44"

    draw: function (ctx) {
        const cx = box.width / 2, cy = box.height / 2;
        const t = time, a = appear, v = level;
        const tau = Math.PI * 2;
        const baseR = 44 * (0.65 + 0.35 * a);
        const spikes = 22;

        // Soft magnetic halo behind the ferrofluid drop.
        let halo = ctx.createRadialGradient(cx, cy, baseR * 0.5, cx, cy, baseR * 2.1);
        halo.addColorStop(0, tint(accent, (0.22 + 0.35 * v) * a));
        halo.addColorStop(1, tint(accent, 0));
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR * 2.1, 0, tau);
        ctx.fill();

        // Spiky ferrofluid silhouette driven by live voice samples.
        ctx.beginPath();
        const steps = 128;
        for (let i = 0; i <= steps; i++) {
            const ang = (i / steps) * tau;
            const sIdx = Math.floor(((i % steps) / steps) * (samples - 1));
            const s = thinking ? 0.25 + 0.25 * Math.sin(ang * 3 - t * 6) : voice(sIdx);
            const crown = Math.pow(0.5 + 0.5 * Math.sin(ang * spikes + t * 2.2), 2.4);
            const r = baseR + crown * (6 + 26 * (0.4 * v + 0.6 * s)) * a;
            const x = cx + Math.cos(ang) * r;
            const y = cy + Math.sin(ang) * r;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.closePath();

        let body = ctx.createRadialGradient(cx - baseR * 0.32, cy - baseR * 0.35, 4, cx, cy, baseR * 1.45);
        body.addColorStop(0, tint(foreground, 0.52 * a));
        body.addColorStop(0.28, tint(accent, 0.32 * a));
        body.addColorStop(0.62, tint(background, 0.96 * a));
        body.addColorStop(1, tint(background, 0.98 * a));
        ctx.fillStyle = body;
        ctx.fill();

        light(ctx, thinking ? tungsten : accent, 2.0, (0.65 + 0.35 * v) * a);

        // Inner chrome specular crescent.
        ctx.beginPath();
        ctx.arc(cx, cy, baseR * 0.68, -Math.PI * 0.82, -Math.PI * 0.22);
        light(ctx, foreground, 1.8, 0.65 * a);
    }
}
