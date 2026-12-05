// Vantablack's dictation popup: a capsule of smoked obsidian glass, lit as
// the slabs are, silver along its top and left and falling to graphite
// below. An aperture at its left is the microphone's eye. The voice is a row
// of hairlines mirrored about a still graphite line, the newest at the
// right in silver-white and the oldest fading to graphite at the left, like
// a precision meter. While the words are worked out the eye breathes slowly,
// the hairlines settle into a calm swell that rolls across, and one glint
// slides along the rim, as on the focused window's.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(520, 124)

    readonly property color white: "#ffffff"
    readonly property color silver: "#e0e1e4"
    readonly property color graphite: "#5c5d60"
    readonly property color obsidian: "#0d0d0e"

    readonly property real x0: 22
    readonly property real y0: 24
    readonly property real pw: box.width - 44
    readonly property real ph: box.height - 48
    readonly property real r: ph / 2
    readonly property real cy: y0 + r
    readonly property real eye: x0 + r
    readonly property real waveFrom: x0 + r * 2 + 4
    readonly property real waveTo: x0 + pw - r * 0.9

    function capsule(ctx, inset) {
        ctx.beginPath();
        ctx.roundedRect(x0 + inset, y0 + inset, pw - 2 * inset, ph - 2 * inset, r - inset, r - inset);
    }

    // The glass, its bevel and the eye's socket hold still, so they are
    // painted once.
    still: function (ctx) {
        // It drinks the light under it: a deep shadow that reaches below.
        for (let k = 6; k > 0; k--) {
            const e = k * 2.5;
            ctx.beginPath();
            ctx.roundedRect(x0 - e, y0 - e + 6, pw + 2 * e, ph + 2 * e, r + e, r + e);
            ctx.fillStyle = tint("#000000", 0.1);
            ctx.fill();
        }

        capsule(ctx, 0);
        const glass = ctx.createLinearGradient(0, y0, 0, y0 + ph);
        glass.addColorStop(0, tint(obsidian, 0.96));
        glass.addColorStop(0.5, tint("#000000", 0.96));
        glass.addColorStop(1, tint("#000000", 0.98));
        ctx.fillStyle = glass;
        ctx.fill();

        // The bevel: a razor hairline, silver where it faces the light at
        // the top left, graphite at the bottom right.
        capsule(ctx, 0.5);
        const rim = ctx.createLinearGradient(x0, y0, x0 + pw * 0.35, y0 + ph * 1.6);
        rim.addColorStop(0, tint(silver, 0.92));
        rim.addColorStop(0.55, tint(graphite, 0.5));
        rim.addColorStop(1, tint(graphite, 0.28));
        ctx.strokeStyle = rim;
        ctx.lineWidth = 1;
        ctx.stroke();

        // A faint inner edge a step in, so the glass has depth.
        capsule(ctx, 3);
        ctx.strokeStyle = tint(graphite, 0.16);
        ctx.stroke();

        // The sheen along the top: the light catching the glass's face.
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, y0, pw, r * 0.5);
        ctx.clip();
        capsule(ctx, 1.5);
        const sheen = ctx.createLinearGradient(0, y0, 0, y0 + r * 0.5);
        sheen.addColorStop(0, tint(white, 0.16));
        sheen.addColorStop(1, tint(white, 0));
        ctx.strokeStyle = sheen;
        ctx.stroke();
        ctx.restore();

        // The eye's socket: a thin graphite ring.
        ctx.beginPath();
        ctx.arc(eye, cy, 11, 0, Math.PI * 2);
        ctx.strokeStyle = tint(graphite, 0.7);
        ctx.lineWidth = 1;
        ctx.stroke();

        // The still line the voice is mirrored about, fading out to the left.
        const line = ctx.createLinearGradient(waveFrom, 0, waveTo, 0);
        line.addColorStop(0, tint(graphite, 0));
        line.addColorStop(1, tint(graphite, 0.55));
        ctx.beginPath();
        ctx.moveTo(waveFrom, cy);
        ctx.lineTo(waveTo, cy);
        ctx.strokeStyle = line;
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    draw: function (ctx) {
        const t = time, a = appear;

        // The eye: a silver pupil that opens with the voice, breathing
        // slowly while it thinks.
        const open = thinking ? 0.5 + 0.25 * Math.sin(t * 1.8) : 0.35 + 0.65 * level;
        const glow = ctx.createRadialGradient(eye, cy, 0, eye, cy, 10 + 8 * open);
        glow.addColorStop(0, tint(white, 0.55 * open * a));
        glow.addColorStop(0.4, tint(silver, 0.18 * open * a));
        glow.addColorStop(1, tint(silver, 0));
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(eye, cy, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = tint(white, (0.6 + 0.4 * open) * a);
        ctx.beginPath();
        ctx.arc(eye, cy, 2 + 2.2 * open, 0, Math.PI * 2);
        ctx.fill();

        // The hairlines: n across, the newest at the right, each the loudest
        // of the frames it covers; thinking, a calm swell rolls across them.
        const n = 56, per = Math.floor(samples / n);
        const span = (waveTo - waveFrom) * (0.5 + 0.5 * a), step = span / (n - 1);
        const reach = r - 12;
        ctx.beginPath();
        for (let j = 0; j < n; j++) {
            let s = 0;
            if (thinking) {
                const wave = 0.5 + 0.5 * Math.sin(j * 0.22 - t * 2.2);
                s = 0.06 + 0.16 * wave * wave * wave;
            } else {
                for (let k = 0; k < per; k++) s = Math.max(s, voice(samples - 1 - (n - 1 - j) * per - k));
            }
            const h = 1 + reach * Math.min(1, s * 1.4);
            const x = Math.round(waveTo - (n - 1 - j) * step) + 0.5;
            ctx.moveTo(x, cy - h);
            ctx.lineTo(x, cy + h);
        }
        const ink = ctx.createLinearGradient(waveTo - span, 0, waveTo, 0);
        ink.addColorStop(0, tint(graphite, 0));
        ink.addColorStop(0.45, tint(graphite, 0.8 * a));
        ink.addColorStop(1, tint(white, a));
        light(ctx, ink, 1.2, 0.95);

        // Thinking: one glint slides along the rim, top and bottom.
        if (thinking) {
            const g = x0 + pw * (((t / 2.4) % 1) * 1.3 - 0.15);
            const glint = ctx.createLinearGradient(g - 70, 0, g + 10, 0);
            glint.addColorStop(0, tint(white, 0));
            glint.addColorStop(0.85, tint(white, 0.9 * a));
            glint.addColorStop(1, tint(white, 0));
            capsule(ctx, 0.5);
            light(ctx, glint, 1, 1);
        }
    }
}
