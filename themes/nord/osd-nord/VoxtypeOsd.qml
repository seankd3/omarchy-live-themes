// Nord's dictation popup: a capsule of frosted Polar Night glass, a Frost
// hairline round it and snow caught along its top. Inside, the voice is one
// smooth envelope mirrored about a still line, the newest sound in the
// middle and older sound out to either side, ice cyan at its crest and
// glacier blue toward the line. A frost light at the left breathes with the
// voice. While the words are worked out the envelope settles into a slow
// swell, the light turns Aurora green, and a faint aurora, green into
// violet, drifts across the glass.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(540, 130)

    readonly property color glacier: "#81a1c1" // nord9
    readonly property color snow: "#eceff4"    // nord6
    readonly property color moss: "#a3be8c"    // nord14
    readonly property color heather: "#b48ead" // nord15

    readonly property real x0: 22
    readonly property real y0: 25
    readonly property real pw: box.width - 44
    readonly property real ph: box.height - 50
    readonly property real r: ph / 2
    readonly property real cx: box.width / 2
    readonly property real cy: y0 + r

    function capsule(ctx, inset) {
        ctx.beginPath();
        ctx.roundedRect(x0 + inset, y0 + inset, pw - 2 * inset, ph - 2 * inset, r - inset, r - inset);
    }

    // The glass, its hairline and the snow along its top hold still, so they
    // are painted once.
    still: function (ctx) {
        capsule(ctx, 0);
        let glass = ctx.createLinearGradient(0, y0, 0, y0 + ph);
        glass.addColorStop(0, tint(Qt.lighter(background, 1.28), 0.93));
        glass.addColorStop(1, tint(background, 0.93));
        ctx.fillStyle = glass;
        ctx.fill();

        capsule(ctx, 0.5);
        ctx.strokeStyle = tint(glacier, 0.6);
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, y0, pw, r * 0.7);
        ctx.clip();
        capsule(ctx, 1.5);
        let rim = ctx.createLinearGradient(0, y0, 0, y0 + r * 0.7);
        rim.addColorStop(0, tint(snow, 0.3));
        rim.addColorStop(1, tint(snow, 0));
        ctx.strokeStyle = rim;
        ctx.stroke();
        ctx.restore();
    }

    draw: function (ctx) {
        const t = time, a = appear;

        // Thinking: a faint aurora drifts across the glass, green into
        // violet, held inside the capsule.
        if (thinking) {
            const drift = x0 + pw * (0.5 + 0.5 * Math.sin(t * 0.9));
            let veil = ctx.createLinearGradient(drift - 150, 0, drift + 150, 0);
            veil.addColorStop(0, tint(moss, 0));
            veil.addColorStop(0.4, tint(moss, 0.16 * a));
            veil.addColorStop(0.7, tint(heather, 0.12 * a));
            veil.addColorStop(1, tint(heather, 0));
            ctx.save();
            capsule(ctx, 1);
            ctx.clip();
            ctx.globalCompositeOperation = "lighter";
            ctx.fillStyle = veil;
            ctx.fillRect(x0, y0, pw, ph);
            ctx.restore();
        }

        // The frost light at the left: ice cyan, breathing with the voice;
        // Aurora green, breathing slowly, while it thinks.
        const dot = x0 + r * 0.72, lamp = thinking ? moss : accent;
        const glowR = 4 + 2.5 * (thinking ? 0.5 + 0.5 * Math.sin(t * 2.4) : level);
        let halo = ctx.createRadialGradient(dot, cy, 0, dot, cy, glowR * 3);
        halo.addColorStop(0, tint(lamp, 0.85 * a));
        halo.addColorStop(0.3, tint(lamp, 0.4 * a));
        halo.addColorStop(1, tint(lamp, 0));
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(dot, cy, glowR * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = tint(Qt.lighter(lamp, 1.12), a);
        ctx.beginPath();
        ctx.arc(dot, cy, 3, 0, Math.PI * 2);
        ctx.fill();

        // The envelope: n points either side of the middle, each the loudest
        // of the frames it covers, smoothed with its neighbours and tapered to
        // nothing at the ends, so it always closes.
        const span = (pw / 2 - r * 1.35) * (0.4 + 0.6 * a);
        const n = 40, step = span / n, per = Math.floor(samples / n);
        let raw = [];
        for (let j = 0; j <= n; j++) {
            let s = 0;
            if (thinking)
                s = 0.16 + 0.08 * Math.sin(j * 0.35 - t * 2.0);
            else
                for (let k = 0; k < per; k++) s = Math.max(s, voice(samples - 1 - j * per - k));
            raw.push(s);
        }
        let amp = [];
        for (let j = 0; j <= n; j++) {
            const s = (raw[Math.max(j - 1, 0)] + 2 * raw[j] + raw[Math.min(j + 1, n)]) / 4;
            const taper = 1 - Math.pow(j / n, 2.5);
            amp.push((1 + (r - 9) * Math.min(1, s * 1.3)) * taper);
        }
        const at = i => cx + i * step;
        const hi = i => amp[Math.abs(i)];
        const half = sign => {
            ctx.moveTo(at(-n), cy);
            for (let i = -n + 1; i <= n; i++) {
                const xm = (at(i - 1) + at(i)) / 2, ym = cy - sign * (hi(i - 1) + hi(i)) / 2;
                ctx.quadraticCurveTo(at(i - 1), cy - sign * hi(i - 1), xm, ym);
            }
            ctx.lineTo(at(n), cy);
        };

        ctx.beginPath();
        half(1);
        half(-1);
        let body = ctx.createLinearGradient(0, cy - r, 0, cy + r);
        body.addColorStop(0, tint(accent, 0.85 * a));
        body.addColorStop(0.5, tint(glacier, 0.3 * a));
        body.addColorStop(1, tint(accent, 0.85 * a));
        ctx.fillStyle = body;
        ctx.fill();
        ctx.beginPath();
        half(1);
        half(-1);
        light(ctx, thinking ? Qt.tint(accent, Qt.rgba(moss.r, moss.g, moss.b, 0.4)) : accent, 1, 0.6 * a);

        // The still line, fading out to either end.
        let line = ctx.createLinearGradient(at(-n), 0, at(n), 0);
        line.addColorStop(0, tint(snow, 0));
        line.addColorStop(0.5, tint(snow, 0.45 * a));
        line.addColorStop(1, tint(snow, 0));
        ctx.beginPath();
        ctx.moveTo(at(-n), cy);
        ctx.lineTo(at(n), cy);
        ctx.strokeStyle = line;
        ctx.lineWidth = 1;
        ctx.stroke();
    }
}
