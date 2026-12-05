// Last Horizon's dictation popup: a capsule of smoked dusk glass with a
// horizon across it, a rose-ash hairline round it and the last light low
// along its foot. A sun sits half set on the horizon at the left. The voice
// is the sunset: a glow rising off the horizon, the newest sound in the
// middle and older sound out to either side, ember at the horizon cooling to
// rose and dusk violet at its crest, and its reflection lying dim on the
// water below. While the words are worked out the glow settles low and
// slow, the sun breathes, and a warm light drifts along the horizon.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(560, 130)

    // As backdrop.frag's ROSE, BRONZE, EMBER and DUSK.
    readonly property color rose: "#b59790"
    readonly property color bronze: "#db9e70"
    readonly property color ember: "#ff9961"
    readonly property color dusk: "#6b5e73"
    readonly property color night: "#060606"
    readonly property color smoke: "#1d191c"

    readonly property real x0: 22
    readonly property real y0: 24
    readonly property real pw: box.width - 44
    readonly property real ph: box.height - 48
    readonly property real r: ph / 2
    // The horizon, a little under the middle so the light has room to rise.
    readonly property real hy: y0 + ph * 0.6
    readonly property real sx: x0 + r * 0.95
    // The sunset's span, right of the sun: from x1 to x2.
    readonly property real x1: x0 + r * 1.85
    readonly property real x2: x0 + pw - r * 0.75

    function capsule(ctx, inset) {
        ctx.beginPath();
        ctx.roundedRect(x0 + inset, y0 + inset, pw - 2 * inset, ph - 2 * inset, r - inset, r - inset);
    }

    // The glass, its hairline, the last light along its foot and the horizon
    // hold still, so they are painted once.
    still: function (ctx) {
        for (let k = 5; k > 0; k--) {
            const e = k * 2.5;
            ctx.beginPath();
            ctx.roundedRect(x0 - e, y0 - e + 5, pw + 2 * e, ph + 2 * e, r + e, r + e);
            ctx.fillStyle = tint(night, 0.08);
            ctx.fill();
        }

        capsule(ctx, 0);
        const glass = ctx.createLinearGradient(0, y0, 0, y0 + ph);
        glass.addColorStop(0, tint(smoke, 0.94));
        glass.addColorStop(0.6, tint(background, 0.94));
        glass.addColorStop(1, tint(night, 0.95));
        ctx.fillStyle = glass;
        ctx.fill();

        // The last light, low on the horizon and fading up the sky.
        ctx.save();
        capsule(ctx, 0);
        ctx.clip();
        const dusklight = ctx.createLinearGradient(0, y0, 0, hy);
        dusklight.addColorStop(0, tint(dusk, 0));
        dusklight.addColorStop(0.7, tint(dusk, 0.07));
        dusklight.addColorStop(1, tint(rose, 0.12));
        ctx.fillStyle = dusklight;
        ctx.fillRect(x0, y0, pw, hy - y0);
        ctx.restore();

        // The horizon, fading out toward both ends.
        const line = ctx.createLinearGradient(x0 + r * 0.4, 0, x0 + pw - r * 0.4, 0);
        line.addColorStop(0, tint(rose, 0));
        line.addColorStop(0.15, tint(rose, 0.42));
        line.addColorStop(0.85, tint(rose, 0.42));
        line.addColorStop(1, tint(rose, 0));
        ctx.fillStyle = line;
        ctx.fillRect(x0 + r * 0.4, hy - 0.5, pw - r * 0.8, 1);

        // A rose-ash hairline, lit along its top where the twilight catches it.
        capsule(ctx, 0.5);
        const rim = ctx.createLinearGradient(0, y0, 0, y0 + ph);
        rim.addColorStop(0, tint(Qt.tint(rose, Qt.rgba(bronze.r, bronze.g, bronze.b, 0.4)), 0.62));
        rim.addColorStop(0.5, tint(rose, 0.24));
        rim.addColorStop(1, tint(dusk, 0.3));
        ctx.strokeStyle = rim;
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    draw: function (ctx) {
        const t = time, a = appear;

        ctx.save();
        capsule(ctx, 1);
        ctx.clip();
        ctx.globalCompositeOperation = "lighter";

        // Thinking: a warm light drifting slowly along the horizon and back.
        if (thinking) {
            const gx = x1 + (x2 - x1) * (0.5 + 0.45 * Math.sin(t * 0.8));
            ctx.save();
            ctx.translate(gx, hy);
            ctx.scale(1, 0.28);
            const drift = ctx.createRadialGradient(0, 0, 0, 0, 0, 110);
            drift.addColorStop(0, tint(bronze, 0.34 * a));
            drift.addColorStop(0.5, tint(rose, 0.1 * a));
            drift.addColorStop(1, tint(rose, 0));
            ctx.fillStyle = drift;
            ctx.fillRect(-110, -110, 220, 220);
            ctx.restore();
        }

        // The sun, half set: its glow swells with the voice and breathes
        // slowly while it thinks, and it lies on the water as a streak.
        const heat = thinking ? 0.55 + 0.25 * Math.sin(t * 1.6) : 0.45 + 0.55 * level;
        const halo = ctx.createRadialGradient(sx, hy, 0, sx, hy, 22 + 16 * heat);
        halo.addColorStop(0, tint(ember, 0.55 * heat * a));
        halo.addColorStop(0.4, tint(bronze, 0.22 * heat * a));
        halo.addColorStop(1, tint(rose, 0));
        ctx.fillStyle = halo;
        ctx.fillRect(sx - 40, y0, 80, ph);
        ctx.save();
        ctx.beginPath();
        ctx.rect(sx - 20, y0, 40, hy - y0);
        ctx.clip();
        ctx.beginPath();
        ctx.arc(sx, hy + 1, 9, 0, Math.PI * 2);
        ctx.fillStyle = tint(Qt.tint(ember, Qt.rgba(1, 0.86, 0.72, 0.35 * heat)), 0.9 * a);
        ctx.fill();
        ctx.restore();
        const streak = ctx.createLinearGradient(0, hy, 0, hy + 14);
        streak.addColorStop(0, tint(ember, 0.4 * heat * a));
        streak.addColorStop(1, tint(ember, 0));
        ctx.fillStyle = streak;
        ctx.fillRect(sx - 7, hy + 1.5, 14, 2);
        ctx.fillRect(sx - 4, hy + 5, 8, 1.5);
        ctx.fillRect(sx - 2, hy + 8, 4, 1);

        // The sunset: n points either side of the middle, each the loudest
        // of the frames it covers, smoothed with its neighbours and tapered
        // to nothing at the ends, so it always closes on the horizon.
        const mid = (x1 + x2) / 2;
        const span = (x2 - x1) / 2 * (0.4 + 0.6 * a);
        const n = 36, step = span / n, per = Math.floor(samples / n);
        const sky = hy - y0 - 8, sea = y0 + ph - hy - 9;
        const raw = [];
        for (let j = 0; j <= n; j++) {
            let s = 0;
            if (thinking)
                s = 0.16 + 0.08 * Math.sin(j * 0.28 - t * 1.4);
            else
                for (let k = 0; k < per; k++) s = Math.max(s, voice(samples - 1 - j * per - k));
            raw.push(s);
        }
        const amp = [];
        for (let j = 0; j <= n; j++) {
            const s = (raw[Math.max(j - 1, 0)] + 2 * raw[j] + raw[Math.min(j + 1, n)]) / 4;
            amp.push((1.5 + (sky - 1.5) * Math.min(1, s * 1.3)) * (1 - Math.pow(j / n, 2.2)));
        }
        const at = i => mid + i * step;
        const hi = i => amp[Math.abs(i)];
        const shape = scale => {
            ctx.beginPath();
            ctx.moveTo(at(-n), hy);
            for (let i = -n + 1; i <= n; i++)
                ctx.quadraticCurveTo(at(i - 1), hy - scale * hi(i - 1), (at(i - 1) + at(i)) / 2, hy - scale * (hi(i - 1) + hi(i)) / 2);
            ctx.lineTo(at(n), hy);
        };

        // Its reflection, dim on the water, then the glow itself.
        shape(-sea / sky);
        const water = ctx.createLinearGradient(0, hy, 0, hy + sea);
        water.addColorStop(0, tint(bronze, 0.26 * a));
        water.addColorStop(1, tint(dusk, 0.04 * a));
        ctx.fillStyle = water;
        ctx.fill();

        shape(1);
        const glow = ctx.createLinearGradient(0, hy, 0, hy - sky);
        glow.addColorStop(0, tint(ember, 0.62 * a));
        glow.addColorStop(0.22, tint(bronze, 0.42 * a));
        glow.addColorStop(0.55, tint(rose, 0.3 * a));
        glow.addColorStop(0.9, tint(dusk, 0.26 * a));
        ctx.fillStyle = glow;
        ctx.fill();
        ctx.restore();

        // Its crest, a line of light.
        shape(1);
        light(ctx, thinking ? rose : Qt.tint(rose, Qt.rgba(bronze.r, bronze.g, bronze.b, 0.5)), 1, 0.6 * a);
    }
}
