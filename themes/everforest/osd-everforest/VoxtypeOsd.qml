// Everforest's dictation popup: a slate-moss pill with a soft rounded bevel,
// holding a fern frond whose leaflets grow with the voice, the newest at its
// tip, over a soft light that breathes with it, sage warming to Everforest's
// amber as the voice rises. While the words are worked out the frond rests,
// the light breathes slowly, and fireflies drift round it.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(560, 140)

    readonly property color sage: "#a7c080"
    readonly property color teal: "#83c092"
    readonly property color firefly: "#dde59a"
    readonly property color moss: "#3a454a"
    readonly property color amber: "#dbbc7f"

    // Colour `a` turned `k` of the way to `b`, at opacity `o`.
    function blend(a, b, k, o) {
        const p = Qt.lighter(a, 1), q = Qt.lighter(b, 1);
        return Qt.rgba(p.r + (q.r - p.r) * k, p.g + (q.g - p.g) * k, p.b + (q.b - p.b) * k, o);
    }

    draw: function (ctx) {
        const t = time, a = appear, v = level;
        const tau = Math.PI * 2;
        const h = 84, y0 = (box.height - h) / 2, cy = y0 + h / 2;
        const w = (box.width - 40) * (0.4 + 0.6 * a);
        const x0 = (box.width - w) / 2;

        // A soft shadow under the pill, then its slate-moss body.
        ctx.globalAlpha = a;
        for (let k = 6; k > 0; k--) {
            const e = k * 2.5;
            ctx.beginPath();
            ctx.roundedRect(x0 - e, y0 - e + 5, w + 2 * e, h + 2 * e, h / 2 + e, h / 2 + e);
            ctx.fillStyle = tint("#000000", 0.05);
            ctx.fill();
        }
        const body = ctx.createLinearGradient(0, y0, 0, y0 + h);
        body.addColorStop(0, tint(moss, 0.97));
        body.addColorStop(1, tint(background, 0.97));
        ctx.beginPath();
        ctx.roundedRect(x0, y0, w, h, h / 2, h / 2);
        ctx.fillStyle = body;
        ctx.fill();

        // The bevel: a parchment glint along the top, a sage rim that warms
        // with the voice.
        ctx.beginPath();
        ctx.roundedRect(x0 + 2, y0 + 2, w - 4, h - 4, h / 2 - 2, h / 2 - 2);
        ctx.strokeStyle = tint(foreground, 0.10);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.beginPath();
        ctx.roundedRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1, h / 2, h / 2);
        ctx.strokeStyle = tint(sage, 0.40 + 0.45 * v);
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // The breath: a soft light along the frond, brighter and warmer with
        // the voice, slow and even while thinking.
        const breath = thinking ? 0.35 + 0.25 * Math.sin(t * 1.6) : v;
        const warm = 0.6 * breath;
        ctx.save();
        ctx.beginPath();
        ctx.roundedRect(x0, y0, w, h, h / 2, h / 2);
        ctx.clip();
        ctx.translate(box.width / 2, cy);
        ctx.scale(1, 0.3);
        const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.5);
        glow.addColorStop(0, blend(sage, amber, warm, 0.10 + 0.18 * breath));
        glow.addColorStop(1, blend(sage, amber, warm, 0));
        ctx.beginPath();
        ctx.arc(0, 0, w * 0.5, 0, tau);
        ctx.fillStyle = glow;
        ctx.fill();
        ctx.restore();
        ctx.globalAlpha = 1;

        // The stem, swaying a little.
        const sx0 = x0 + h * 0.55, sx1 = x0 + w - h * 0.55;
        const sway = x => Math.sin((x - sx0) / (sx1 - sx0) * tau + t * 0.8) * 3;
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
            const x = sx0 + (sx1 - sx0) * i / 40;
            if (i === 0)
                ctx.moveTo(x, cy + sway(x));
            else
                ctx.lineTo(x, cy + sway(x));
        }
        ctx.strokeStyle = tint(foreground, 0.55 * a);
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Leaflets either side, leaning toward the tip; each one's length is
        // the voice at its age, the newest at the right.
        const n = 18;
        for (let j = 0; j < n; j++) {
            const x = sx0 + (sx1 - sx0) * (j + 0.5) / n;
            const y = cy + sway(x);
            const age = (n - 1 - j) * 5;
            const s = thinking ? 0.22 + 0.10 * Math.sin(t * 2 + j * 0.5) : Math.max(voice(samples - 1 - age), voice(samples - 2 - age));
            const side = j % 2 ? 1 : -1;
            const len = (10 + 34 * s) * a;
            const ang = 1.05 - 0.25 * s;
            const dx = Math.cos(ang) * len, dy = side * Math.sin(ang) * len;
            const nx = -dy * 0.36, ny = dx * 0.36;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.quadraticCurveTo(x + dx * 0.5 + nx, y + dy * 0.5 + ny, x + dx, y + dy);
            ctx.quadraticCurveTo(x + dx * 0.5 - nx, y + dy * 0.5 - ny, x, y);
            ctx.fillStyle = blend(j % 3 === 0 ? teal : sage, amber, 0.45 * s * s, (0.45 + 0.55 * s) * a);
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + dx * 0.85, y + dy * 0.85);
            ctx.strokeStyle = tint(foreground, 0.25 * a);
            ctx.lineWidth = 0.8;
            ctx.stroke();
        }

        // Thinking: fireflies drift round the frond, each pulsing on its own.
        if (thinking) {
            for (let k = 0; k < 7; k++) {
                const px = box.width / 2 + Math.cos(t * 0.5 + k * 0.9) * w * 0.44;
                const py = cy + Math.sin(t * 1.1 + k * 2.1) * h * 0.38;
                const glow = 0.5 + 0.5 * Math.sin(t * 3 + k * 1.7);
                const g = ctx.createRadialGradient(px, py, 0, px, py, 10);
                g.addColorStop(0, tint(firefly, 0.9 * glow * a));
                g.addColorStop(1, tint(firefly, 0));
                ctx.beginPath();
                ctx.arc(px, py, 10, 0, tau);
                ctx.fillStyle = g;
                ctx.fill();
            }
        }
    }
}
