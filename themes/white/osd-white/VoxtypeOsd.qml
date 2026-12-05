// White's dictation popup: a capsule of frosted crystal-white glass hung on
// a soft paper shadow, edged in a pale graphite hairline with daylight caught
// along its top. Inside, the voice is one ink envelope mirrored about a
// hairline rule, the newest sound in the middle and older sound out to either
// side. An ink dot at the left breathes with the voice. While the words are worked out the envelope
// settles into a slow swell, and a graphite hairline circles the dot. No
// colour, and no glow: ink on white.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(540, 130)

    readonly property color hairline: "#c8c8c8"

    readonly property real x0: 22
    readonly property real y0: 22
    readonly property real pw: box.width - 44
    readonly property real ph: box.height - 52
    readonly property real r: ph / 2
    readonly property real cx: box.width / 2
    readonly property real cy: y0 + r

    function capsule(ctx, inset) {
        ctx.beginPath();
        ctx.roundedRect(x0 + inset, y0 + inset, pw - 2 * inset, ph - 2 * inset, r - inset, r - inset);
    }

    // The shadow, the glass, its hairline and the daylight along its top hold
    // still, so they are painted once.
    still: function (ctx) {
        // A long soft paper shadow and a tight contact one under it.
        for (let k = 8; k > 0; k--) {
            const e = k * 1.6;
            ctx.beginPath();
            ctx.roundedRect(x0 - e * 0.5, y0 + 6 + e * 0.3, pw + e, ph + e * 0.6, r + e * 0.5, r + e * 0.5);
            ctx.fillStyle = tint(foreground, 0.012);
            ctx.fill();
        }
        ctx.beginPath();
        ctx.roundedRect(x0, y0 + 1.5, pw, ph, r, r);
        ctx.fillStyle = tint(foreground, 0.07);
        ctx.fill();

        capsule(ctx, 0);
        let glass = ctx.createLinearGradient(0, y0, 0, y0 + ph);
        glass.addColorStop(0, tint(background, 0.97));
        glass.addColorStop(1, tint("#f4f4f4", 0.95));
        ctx.fillStyle = glass;
        ctx.fill();

        capsule(ctx, 0.5);
        ctx.strokeStyle = hairline;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, y0, pw, r * 0.6);
        ctx.clip();
        capsule(ctx, 1.5);
        let rim = ctx.createLinearGradient(0, y0, 0, y0 + r * 0.6);
        rim.addColorStop(0, tint(background, 1));
        rim.addColorStop(1, tint(background, 0));
        ctx.strokeStyle = rim;
        ctx.stroke();
        ctx.restore();
    }

    draw: function (ctx) {
        const t = time, a = appear;

        // The ink dot at the left, breathing with the voice; while it
        // thinks, a graphite hairline circles it.
        const dot = x0 + r * 0.8;
        const dr = 3.6 + 1.8 * (thinking ? 0.5 + 0.5 * Math.sin(t * 2.4) : level);
        ctx.fillStyle = tint(foreground, 0.9 * a);
        ctx.beginPath();
        ctx.arc(dot, cy, dr, 0, Math.PI * 2);
        ctx.fill();
        if (thinking) {
            const turn = t * 3.2;
            ctx.beginPath();
            ctx.arc(dot, cy, 10, turn, turn + Math.PI * 1.2);
            ctx.strokeStyle = tint(accent, a);
            ctx.lineWidth = 1.2;
            ctx.stroke();
        }

        // The envelope: n points either side of the middle, each the loudest
        // of the frames it covers, smoothed with its neighbours and tapered to
        // nothing at the ends, so it always closes.
        const span = (pw / 2 - r * 1.45) * (0.4 + 0.6 * a);
        const n = 40, step = span / n, per = Math.floor(samples / n);
        let raw = [];
        for (let j = 0; j <= n; j++) {
            let s = 0;
            if (thinking)
                s = 0.08 + 0.05 * Math.sin(j * 0.35 - t * 2.0);
            else
                for (let k = 0; k < per; k++) s = Math.max(s, voice(samples - 1 - j * per - k));
            raw.push(s);
        }
        let amp = [];
        for (let j = 0; j <= n; j++) {
            const s = (raw[Math.max(j - 1, 0)] + 2 * raw[j] + raw[Math.min(j + 1, n)]) / 4;
            const taper = 1 - Math.pow(j / n, 2.5);
            amp.push((0.6 + (r - 12) * Math.min(1, s * 1.3)) * taper);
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

        // The hairline rule, fading out to either end, under the ink.
        let line = ctx.createLinearGradient(at(-n), 0, at(n), 0);
        line.addColorStop(0, tint(hairline, 0));
        line.addColorStop(0.5, tint(hairline, a));
        line.addColorStop(1, tint(hairline, 0));
        ctx.beginPath();
        ctx.moveTo(at(-n), cy + 0.5);
        ctx.lineTo(at(n), cy + 0.5);
        ctx.strokeStyle = line;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.beginPath();
        half(1);
        half(-1);
        ctx.fillStyle = tint(foreground, 0.88 * a);
        ctx.fill();
        ctx.strokeStyle = tint(foreground, 0.88 * a);
        ctx.lineWidth = 0.8;
        ctx.stroke();
    }
}
