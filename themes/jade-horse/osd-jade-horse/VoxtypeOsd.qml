// Jade Horse's dictation popup: a capsule of polished deep jade, lit from
// inside, two mineral veins in it and a bronze-gold hairline round it. A bi
// disc is set at its left, the ring glowing from within as the voice rises.
// The voice is one ink stroke mirrored about a gold thread, the newest sound
// in the middle, pale celadon at its crest. While the words are worked out,
// light travels round the ring, the stroke settles into a slow swell and a
// gold sheen passes through the stone.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(560, 130)

    readonly property color deep: "#0a1713"     // darker_background
    readonly property color stone: "#203b31"    // lighter_background
    readonly property color celadon: "#8bcbb1"  // accent
    readonly property color pale: "#a7dfc5"     // bright_green
    readonly property color vein: "#64887b"     // stock muted
    readonly property color bronze: "#d2ab8d"   // orange
    readonly property color gold: "#dce1ac"     // bright_yellow

    readonly property real x0: 20
    readonly property real y0: 22
    readonly property real pw: box.width - 40
    readonly property real ph: box.height - 44
    readonly property real r: ph / 2
    readonly property real cy: y0 + r
    readonly property real bx: x0 + r
    readonly property real ring: r * 0.58

    function capsule(ctx, inset) {
        ctx.beginPath();
        ctx.roundedRect(x0 + inset, y0 + inset, pw - 2 * inset, ph - 2 * inset, r - inset, r - inset);
    }

    // The stone, its veins, its rims and the bi disc's carving hold still,
    // so they are painted once.
    still: function (ctx) {
        capsule(ctx, 0);
        const body = ctx.createLinearGradient(0, y0, 0, y0 + ph);
        body.addColorStop(0, tint(stone, 0.95));
        body.addColorStop(1, tint(deep, 0.95));
        ctx.fillStyle = body;
        ctx.fill();

        ctx.save();
        capsule(ctx, 0);
        ctx.clip();
        // Light from inside the stone, low in the middle.
        const inner = ctx.createRadialGradient(x0 + pw * 0.55, y0 + ph, 0, x0 + pw * 0.55, y0 + ph, pw * 0.5);
        inner.addColorStop(0, tint(celadon, 0.16));
        inner.addColorStop(1, tint(celadon, 0));
        ctx.fillStyle = inner;
        ctx.fillRect(x0, y0, pw, ph);
        const veins = [[0.08, 0.15, 0.32, 0.95, 0.58, 0.05, 0.96, 0.75], [0.22, 1.0, 0.44, 0.35, 0.72, 0.95, 0.92, 0.0]];
        ctx.lineWidth = 1;
        ctx.strokeStyle = tint(vein, 0.28);
        for (const l of veins) {
            ctx.beginPath();
            ctx.moveTo(x0 + l[0] * pw, y0 + l[1] * ph);
            ctx.bezierCurveTo(x0 + l[2] * pw, y0 + l[3] * ph, x0 + l[4] * pw, y0 + l[5] * ph, x0 + l[6] * pw, y0 + l[7] * ph);
            ctx.stroke();
        }
        ctx.restore();

        // A bronze-gold hairline, and the polished top catching the light.
        capsule(ctx, 0.5);
        ctx.strokeStyle = tint(bronze, 0.5);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, y0, pw, r * 0.7);
        ctx.clip();
        capsule(ctx, 1.5);
        const rim = ctx.createLinearGradient(0, y0, 0, y0 + r * 0.7);
        rim.addColorStop(0, tint(pale, 0.35));
        rim.addColorStop(1, tint(pale, 0));
        ctx.strokeStyle = rim;
        ctx.stroke();
        ctx.restore();

        // The bi disc: a ring of jade, its hole sunk into the stone.
        ctx.beginPath();
        ctx.arc(bx, cy, ring, 0, Math.PI * 2);
        const disc = ctx.createLinearGradient(bx - ring, cy - ring, bx + ring, cy + ring);
        disc.addColorStop(0, tint(pale, 0.9));
        disc.addColorStop(0.55, tint(celadon, 0.75));
        disc.addColorStop(1, tint("#3f7a64", 0.85));
        ctx.strokeStyle = disc;
        ctx.lineWidth = ring * 0.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(bx, cy, ring * 0.74, 0, Math.PI * 2);
        ctx.strokeStyle = tint(deep, 0.7);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(bx, cy, ring * 1.33, 0, Math.PI * 2);
        ctx.strokeStyle = tint(bronze, 0.35);
        ctx.stroke();
    }

    draw: function (ctx) {
        const t = time, a = appear, tau = Math.PI * 2;
        const swell = thinking ? 0.5 + 0.5 * Math.sin(t * 2.4) : level;

        // Thinking: a gold sheen passes slowly through the stone.
        if (thinking) {
            const at = x0 + pw * (0.5 + 0.5 * Math.sin(t * 0.8));
            const sheen = ctx.createLinearGradient(at - 130, 0, at + 130, 0);
            sheen.addColorStop(0, tint(gold, 0));
            sheen.addColorStop(0.5, tint(gold, 0.10 * a));
            sheen.addColorStop(1, tint(gold, 0));
            ctx.save();
            capsule(ctx, 1);
            ctx.clip();
            ctx.globalCompositeOperation = "lighter";
            ctx.fillStyle = sheen;
            ctx.fillRect(x0, y0, pw, ph);
            ctx.restore();
        }

        // The ring glows from within with the voice; light travels round it
        // while the words are worked out.
        const glow = ctx.createRadialGradient(bx, cy, ring * 0.4, bx, cy, ring * 1.8);
        glow.addColorStop(0, tint(celadon, (0.12 + 0.4 * swell) * a));
        glow.addColorStop(1, tint(celadon, 0));
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(bx, cy, ring * 1.8, 0, tau);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        if (thinking) {
            ctx.beginPath();
            ctx.arc(bx, cy, ring, t * 2.4, t * 2.4 + 1.1);
            light(ctx, gold, 2.5, 0.8 * a);
        }

        // The stroke: n points either side of its middle, each the loudest of
        // the frames it covers, smoothed with its neighbours and tapered to
        // nothing at the ends, so it always closes.
        const left = bx + ring * 1.33 + 16, right = x0 + pw - r * 0.6;
        const cx = (left + right) / 2;
        const n = 36, step = (right - left) / 2 / n * (0.4 + 0.6 * a), per = Math.floor(samples / n);
        let raw = [];
        for (let j = 0; j <= n; j++) {
            let s = 0;
            if (thinking)
                s = 0.14 + 0.08 * Math.sin(j * 0.35 - t * 2.0);
            else
                for (let k = 0; k < per; k++) s = Math.max(s, voice(samples - 1 - j * per - k));
            raw.push(s);
        }
        let amp = [];
        for (let j = 0; j <= n; j++) {
            const s = (raw[Math.max(j - 1, 0)] + 2 * raw[j] + raw[Math.min(j + 1, n)]) / 4;
            amp.push((1 + (r - 12) * Math.min(1, s * 1.3)) * (1 - Math.pow(j / n, 2.5)));
        }
        const at = i => cx + i * step;
        const hi = i => amp[Math.abs(i)];
        const half = sign => {
            ctx.moveTo(at(-n), cy);
            for (let i = -n + 1; i <= n; i++)
                ctx.quadraticCurveTo(at(i - 1), cy - sign * hi(i - 1), (at(i - 1) + at(i)) / 2, cy - sign * (hi(i - 1) + hi(i)) / 2);
            ctx.lineTo(at(n), cy);
        };
        ctx.beginPath();
        half(1);
        half(-1);
        const ink = ctx.createLinearGradient(0, cy - r, 0, cy + r);
        ink.addColorStop(0, tint(pale, 0.85 * a));
        ink.addColorStop(0.5, tint(stone, 0.4 * a));
        ink.addColorStop(1, tint(pale, 0.85 * a));
        ctx.fillStyle = ink;
        ctx.fill();
        ctx.beginPath();
        half(1);
        half(-1);
        light(ctx, celadon, 1, 0.6 * a);

        // The gold thread the stroke is mirrored about, fading to either end.
        const thread = ctx.createLinearGradient(at(-n), 0, at(n), 0);
        thread.addColorStop(0, tint(bronze, 0));
        thread.addColorStop(0.5, tint(bronze, (0.55 + 0.35 * swell) * a));
        thread.addColorStop(1, tint(bronze, 0));
        ctx.beginPath();
        ctx.moveTo(at(-n), cy);
        ctx.lineTo(at(n), cy);
        ctx.strokeStyle = thread;
        ctx.lineWidth = 1;
        ctx.stroke();
    }
}
