// Miasma's dictation popup: a capsule of smoked olive glass, a lichen
// hairline round it and a low ochre warmth along its foot. An ember at the
// left smoulders with the voice. The voice is one soft body of haze mirrored
// about a still line, the newest sound in the middle and older sound out to
// either side, moss olive at its core and warm ochre at its crest. While the
// words are worked out the ember breathes slowly, the body settles into a
// slow swell and a drift of amber haze rolls across the glass.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(540, 130)

    readonly property color char_: "#121212"
    readonly property color smoke: "#2c2c26"
    readonly property color moss: "#78824b"
    readonly property color lichen: "#a3ad6b"
    readonly property color ochre: "#b36d43"
    readonly property color amber: "#c9a554"
    readonly property color bone: "#c2c2b0"

    readonly property real x0: 22
    readonly property real y0: 25
    readonly property real pw: box.width - 44
    readonly property real ph: box.height - 50
    readonly property real r: ph / 2
    readonly property real cx: box.width / 2 + r * 0.35
    readonly property real cy: y0 + r

    function capsule(ctx, inset) {
        ctx.beginPath();
        ctx.roundedRect(x0 + inset, y0 + inset, pw - 2 * inset, ph - 2 * inset, r - inset, r - inset);
    }

    // The glass, its hairline and the warmth along its foot hold still, so
    // they are painted once.
    still: function (ctx) {
        for (let k = 5; k > 0; k--) {
            const e = k * 2.5;
            ctx.beginPath();
            ctx.roundedRect(x0 - e, y0 - e + 5, pw + 2 * e, ph + 2 * e, r + e, r + e);
            ctx.fillStyle = tint(char_, 0.07);
            ctx.fill();
        }

        capsule(ctx, 0);
        let glass = ctx.createLinearGradient(0, y0, 0, y0 + ph);
        glass.addColorStop(0, tint(smoke, 0.94));
        glass.addColorStop(0.55, tint(background, 0.94));
        glass.addColorStop(1, tint(char_, 0.94));
        ctx.fillStyle = glass;
        ctx.fill();

        ctx.save();
        capsule(ctx, 0);
        ctx.clip();
        let foot = ctx.createRadialGradient(cx, y0 + ph + r * 0.6, 0, cx, y0 + ph + r * 0.6, pw * 0.55);
        foot.addColorStop(0, tint(ochre, 0.16));
        foot.addColorStop(1, tint(ochre, 0));
        ctx.fillStyle = foot;
        ctx.fillRect(x0, y0, pw, ph);
        ctx.restore();

        capsule(ctx, 0.5);
        let rim = ctx.createLinearGradient(0, y0, 0, y0 + ph);
        rim.addColorStop(0, tint(lichen, 0.5));
        rim.addColorStop(1, tint(moss, 0.32));
        ctx.strokeStyle = rim;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, y0, pw, r * 0.6);
        ctx.clip();
        capsule(ctx, 1.5);
        let sheen = ctx.createLinearGradient(0, y0, 0, y0 + r * 0.6);
        sheen.addColorStop(0, tint(bone, 0.14));
        sheen.addColorStop(1, tint(bone, 0));
        ctx.strokeStyle = sheen;
        ctx.stroke();
        ctx.restore();
    }

    draw: function (ctx) {
        const t = time, a = appear;

        // Thinking: a drift of amber haze rolls across the glass, held
        // inside the capsule.
        if (thinking) {
            const drift = x0 + pw * (0.5 + 0.45 * Math.sin(t * 0.7));
            let haze = ctx.createRadialGradient(drift, cy + 4, 0, drift, cy + 4, 170);
            haze.addColorStop(0, tint(amber, 0.12 * a));
            haze.addColorStop(0.5, tint(ochre, 0.06 * a));
            haze.addColorStop(1, tint(ochre, 0));
            ctx.save();
            capsule(ctx, 1);
            ctx.clip();
            ctx.globalCompositeOperation = "lighter";
            ctx.fillStyle = haze;
            ctx.fillRect(x0, y0, pw, ph);
            ctx.restore();
        }

        // The ember at the left: smouldering with the voice, breathing slowly
        // while it thinks.
        const ex = x0 + r * 0.8;
        const heat = thinking ? 0.55 + 0.3 * Math.sin(t * 2.0) : 0.5 + 0.5 * level;
        const glowR = 9 + 10 * heat;
        let glow = ctx.createRadialGradient(ex, cy, 0, ex, cy, glowR * 2);
        glow.addColorStop(0, tint(amber, 0.8 * heat * a));
        glow.addColorStop(0.35, tint(ochre, 0.35 * heat * a));
        glow.addColorStop(1, tint(ochre, 0));
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(ex, cy, glowR * 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = tint(Qt.tint(ochre, Qt.rgba(amber.r, amber.g, amber.b, heat)), a);
        ctx.beginPath();
        ctx.arc(ex, cy, 3.6, 0, Math.PI * 2);
        ctx.fill();

        // The body of haze: n points either side of the middle, each the
        // loudest of the frames it covers, smoothed with its neighbours and
        // tapered to nothing at the ends, so it always closes.
        const span = (pw / 2 - r * 1.25) * (0.4 + 0.6 * a);
        const n = 40, step = span / n, per = Math.floor(samples / n);
        let raw = [];
        for (let j = 0; j <= n; j++) {
            let s = 0;
            if (thinking)
                s = 0.14 + 0.07 * Math.sin(j * 0.3 - t * 1.6);
            else
                for (let k = 0; k < per; k++) s = Math.max(s, voice(samples - 1 - j * per - k));
            raw.push(s);
        }
        let amp = [];
        for (let j = 0; j <= n; j++) {
            const s = (raw[Math.max(j - 1, 0)] + 2 * raw[j] + raw[Math.min(j + 1, n)]) / 4;
            const taper = 1 - Math.pow(j / n, 2.2);
            amp.push((1 + (r - 10) * Math.min(1, s * 1.3)) * taper);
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
        let body = ctx.createLinearGradient(0, cy - r + 9, 0, cy + r - 9);
        body.addColorStop(0, tint(ochre, 0.85 * a));
        body.addColorStop(0.3, tint(moss, 0.6 * a));
        body.addColorStop(0.5, tint(moss, 0.3 * a));
        body.addColorStop(0.7, tint(moss, 0.6 * a));
        body.addColorStop(1, tint(ochre, 0.85 * a));
        ctx.fillStyle = body;
        ctx.fill();
        ctx.beginPath();
        half(1);
        half(-1);
        light(ctx, thinking ? amber : Qt.tint(lichen, Qt.rgba(amber.r, amber.g, amber.b, 0.35)), 1, 0.55 * a);

        // The still line, fading out to either end.
        let line = ctx.createLinearGradient(at(-n), 0, at(n), 0);
        line.addColorStop(0, tint(bone, 0));
        line.addColorStop(0.5, tint(bone, 0.32 * a));
        line.addColorStop(1, tint(bone, 0));
        ctx.beginPath();
        ctx.moveTo(at(-n), cy);
        ctx.lineTo(at(n), cy);
        ctx.strokeStyle = line;
        ctx.lineWidth = 1;
        ctx.stroke();
    }
}
