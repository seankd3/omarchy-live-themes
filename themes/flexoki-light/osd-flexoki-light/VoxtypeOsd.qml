// Flexoki Light's dictation popup: a capsule of vellum lying on the desk,
// Flexoki paper ruled off with one base-200 hairline. At its left, the
// wallpaper's orb as its ordered stipple, inked deepest to the top left;
// the voice inks it further, and while transcribing its shadow turns round
// it. Along a base-300 rule the voice is written as a fountain-pen trace,
// drying from black ink to fresh cobalt at the nib, with an amber
// highlighter laid under its loudest words. Transcribing, the trace calms to
// a slow line and the highlighter sweeps along it, reading it back.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(560, 120)

    readonly property real x0: 16
    readonly property real h: 76
    readonly property real y0: (box.height - h) / 2
    readonly property real w: box.width - 2 * x0
    readonly property real cy: y0 + h / 2
    readonly property real ox: x0 + h / 2
    readonly property real orbR: 24
    readonly property real ruleStart: ox + orbR + 22
    readonly property real ruleEnd: x0 + w - h / 2

    // The orb's stipple: the points of a 2 px grid inside a unit disc, each
    // with its sphere normal and its 4 x 4 Bayer threshold, as the
    // wallpaper's orb is dithered.
    readonly property var stipple: {
        const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
        const dots = [];
        for (let gy = -orbR; gy <= orbR; gy += 2) {
            for (let gx = -orbR; gx <= orbR; gx += 2) {
                const x = gx / orbR, y = gy / orbR, r2 = x * x + y * y;
                if (r2 > 1) continue;
                const k = ((gx / 2) & 3) + 4 * ((gy / 2) & 3);
                dots.push({ x: gx, y: gy, nx: x, ny: y, nz: Math.sqrt(1 - r2), need: (bayer[k] + 0.5) / 16 });
            }
        }
        return dots;
    }

    function capsule(ctx, dx, dy) {
        ctx.beginPath();
        ctx.roundedRect(x0 + dx, y0 + dy, w, h, h / 2, h / 2);
    }

    // The card, its shadow on the desk and the rule hold still.
    still: function (ctx) {
        for (let k = 4; k > 0; k--) {
            capsule(ctx, k * 0.6, k * 1.4);
            ctx.fillStyle = tint("#403e3c", 0.03);
            ctx.fill();
        }
        capsule(ctx, 0, 0);
        const paper = ctx.createLinearGradient(0, y0, 0, y0 + h);
        paper.addColorStop(0, "#fffcf0");
        paper.addColorStop(1, "#faf7ea");
        ctx.fillStyle = paper;
        ctx.fill();
        ctx.beginPath();
        ctx.roundedRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1, h / 2 - 0.5, h / 2 - 0.5);
        ctx.strokeStyle = "#cecdc3";
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(ruleStart, cy + 0.5);
        ctx.lineTo(ruleEnd, cy + 0.5);
        ctx.strokeStyle = "#dad8ce";
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    draw: function (ctx) {
        const t = time, v = level;
        ctx.globalAlpha = appear;

        // The orb, lit from below and to the right; transcribing, the light turns
        // round it.
        const turn = thinking ? t * 1.6 : 0;
        const lx = 0.35 * Math.cos(turn) - 0.6 * Math.sin(turn);
        const ly = 0.35 * Math.sin(turn) + 0.6 * Math.cos(turn);
        const gain = thinking ? 0.95 : 0.8 + 0.45 * v;
        ctx.fillStyle = "#100f0f";
        for (const d of stipple) {
            const lit = Math.max(0, d.nx * lx + d.ny * ly + d.nz * 0.74);
            if ((1 - lit) * gain < d.need) continue;
            ctx.fillRect(ox + d.x - 0.85, cy + d.y - 0.85, 1.7, 1.7);
        }

        // The trace: the last 110 frames, oldest at the left.
        const n = 110, dx = (ruleEnd - ruleStart) / (n - 1), A = 27;
        const env = [];
        for (let j = 0; j < n; j++) {
            const at = samples - n + j;
            env.push(thinking ? 0.1 : (voice(at - 1) + 2 * voice(at) + voice(at + 1 < samples ? at + 1 : at)) / 4);
        }

        // The amber highlighter: under the loudest words while speaking,
        // sweeping along the line while transcribing.
        ctx.fillStyle = tint("#d0a215", 0.22);
        if (thinking) {
            const sweep = (t * 0.55) % 1.25;
            const a = ruleStart + (ruleEnd - ruleStart) * Math.max(0, sweep - 0.35), b = ruleStart + (ruleEnd - ruleStart) * Math.min(1, sweep);
            if (b > a) {
                ctx.beginPath();
                ctx.roundedRect(a, cy - 7, b - a, 14, 3, 3);
                ctx.fill();
            }
        } else {
            ctx.beginPath();
            for (let j = 0; j < n; j++) ctx.lineTo(ruleStart + j * dx, cy - Math.max(env[j] - 0.05, 0) * A * 0.85);
            for (let j = n - 1; j >= 0; j--) ctx.lineTo(ruleStart + j * dx, cy + Math.max(env[j] - 0.05, 0) * A * 0.85);
            ctx.closePath();
            ctx.fill();
        }

        // The pen, its ink drying behind it.
        const ink = ctx.createLinearGradient(ruleStart, 0, ruleEnd, 0);
        ink.addColorStop(0, tint("#403e3c", 0));
        ink.addColorStop(0.25, "#100f0f");
        ink.addColorStop(0.8, "#100f0f");
        ink.addColorStop(1, "#205ea6");
        ctx.beginPath();
        let y = cy;
        for (let j = 0; j < n; j++) {
            const wave = thinking ? Math.sin(j * 0.18 - t * 3) : Math.sin(j * 0.85 - t * 9);
            y = cy - env[j] * A * wave;
            if (j === 0) ctx.moveTo(ruleStart, y);
            else ctx.lineTo(ruleStart + j * dx, y);
        }
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // The nib: a point of fresh cobalt.
        ctx.beginPath();
        ctx.arc(ruleEnd, y, 3, 0, Math.PI * 2);
        ctx.fillStyle = "#205ea6";
        ctx.fill();
        ctx.globalAlpha = 1;
    }
}
