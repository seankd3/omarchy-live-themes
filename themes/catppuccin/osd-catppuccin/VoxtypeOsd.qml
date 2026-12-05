// Catppuccin's dictation popup: a cozy capsule of Mocha velvet glass, Mantle
// at its foot and Base at its top, a rosewater sheen across its upper half
// and a rim lit lavender through mauve to pink. Inside, the voice is three
// soft ribbons of light, sapphire, lavender and mauve, flowing over each
// other: the newest sound in the middle and older sound out to either side,
// each ribbon swaying at its own pace. A pink lamp at the left glows while
// it records. While the words are worked out the lamp turns peach, the
// ribbons settle into a slow tide and a rosewater shimmer drifts through
// them.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(540, 130)

    readonly property color mantle: "#181825"
    readonly property color lavender: "#b4befe"
    readonly property color sapphire: "#74c7ec"
    readonly property color pink: "#f5c2e7"
    readonly property color red: "#f38ba8"
    readonly property color peach: "#fab387"
    readonly property color rosewater: "#f5e0dc"

    draw: function (ctx) {
        const w = box.width, h = box.height;
        const t = time, a = appear;
        const x0 = 22, y0 = 25, pw = w - 44, ph = h - 50, r = ph / 2;
        const cx = w / 2, cy = y0 + r;

        const capsule = () => {
            ctx.beginPath();
            ctx.roundedRect(x0, y0, pw, ph, r, r);
        };

        // The velvet glass, so it reads over any window.
        capsule();
        let glass = ctx.createLinearGradient(0, y0, 0, y0 + ph);
        glass.addColorStop(0, tint(Qt.lighter(background, 1.3), 0.93 * a));
        glass.addColorStop(1, tint(mantle, 0.93 * a));
        ctx.fillStyle = glass;
        ctx.fill();
        ctx.save();
        capsule();
        ctx.clip();
        let sheen = ctx.createLinearGradient(0, y0, 0, cy);
        sheen.addColorStop(0, tint(rosewater, 0.09 * a));
        sheen.addColorStop(1, tint(rosewater, 0));
        ctx.fillStyle = sheen;
        ctx.fillRect(x0, y0, pw, r);
        ctx.restore();

        // The rim, lavender through mauve to pink, brighter as you speak.
        let rim = ctx.createLinearGradient(x0, 0, x0 + pw, 0);
        rim.addColorStop(0, tint(lavender, 1));
        rim.addColorStop(0.5, tint(accent, 1));
        rim.addColorStop(1, tint(pink, 1));
        capsule();
        light(ctx, rim, 1.2, (0.5 + 0.35 * level) * a);

        // The lamp at the left: pink while it records, breathing with the
        // voice; peach while it thinks.
        const dot = x0 + r * 0.72, glowR = 4 + 2.5 * (thinking ? 0.5 + 0.5 * Math.sin(t * 3) : level);
        const lamp = thinking ? peach : red;
        let halo = ctx.createRadialGradient(dot, cy, 0, dot, cy, glowR * 3);
        halo.addColorStop(0, tint(lamp, 0.9 * a));
        halo.addColorStop(0.3, tint(lamp, 0.5 * a));
        halo.addColorStop(1, tint(lamp, 0));
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(dot, cy, glowR * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = tint(Qt.lighter(lamp, 1.1), a);
        ctx.beginPath();
        ctx.arc(dot, cy, 3.2, 0, Math.PI * 2);
        ctx.fill();

        // The voice's envelope: n points either side of the middle, each the
        // loudest of the frames it covers, smoothed with its neighbours and
        // tapered to nothing at the ends.
        const span = (pw / 2 - r * 1.35) * (0.4 + 0.6 * a);
        const n = 36, step = span / n, per = Math.floor(samples / n);
        let raw = [];
        for (let j = 0; j <= n; j++) {
            let s = 0;
            if (thinking)
                s = 0.36 + 0.1 * Math.sin(t * 1.6 - j * 0.12);
            else
                for (let k = 0; k < per; k++) s = Math.max(s, voice(samples - 1 - j * per - k));
            raw.push(s);
        }
        let amp = [];
        for (let j = 0; j <= n; j++) {
            const s = (raw[Math.max(j - 1, 0)] + 2 * raw[j] + raw[Math.min(j + 1, n)]) / 4;
            const taper = 1 - Math.pow(j / n, 2.2);
            amp.push((1.8 + (r - 8) * Math.min(1, s * 1.6)) * taper);
        }
        const at = i => cx + i * step;

        // The ribbons: each the envelope swayed by its own slow wave, its
        // upper and lower edges out of step, so they fold over each other.
        const ribbons = [
            { ink: sapphire, k: 0.22, speed: 1.7, phase: 0.0, size: 0.8 },
            { ink: lavender, k: 0.17, speed: -1.3, phase: 2.1, size: 1.0 },
            { ink: accent,   k: 0.27, speed: 2.2, phase: 4.2, size: 0.9 },
        ];
        ctx.globalCompositeOperation = "lighter";
        for (const b of ribbons) {
            const edge = (i, sign) => {
                const wave = 0.6 + 0.4 * Math.sin(i * b.k + t * b.speed + b.phase + (sign > 0 ? 0 : 1.3));
                return cy - sign * amp[Math.abs(i)] * b.size * wave;
            };
            ctx.beginPath();
            ctx.moveTo(at(-n), cy);
            for (let i = -n + 1; i <= n; i++)
                ctx.quadraticCurveTo(at(i - 1), edge(i - 1, 1), (at(i - 1) + at(i)) / 2, (edge(i - 1, 1) + edge(i, 1)) / 2);
            ctx.lineTo(at(n), cy);
            for (let i = n - 1; i >= -n; i--)
                ctx.quadraticCurveTo(at(i + 1), edge(i + 1, -1), (at(i + 1) + at(i)) / 2, (edge(i + 1, -1) + edge(i, -1)) / 2);
            ctx.closePath();
            let fill = ctx.createLinearGradient(0, cy - r, 0, cy + r);
            fill.addColorStop(0, tint(b.ink, 0.04 * a));
            fill.addColorStop(0.5, tint(b.ink, 0.3 * a));
            fill.addColorStop(1, tint(b.ink, 0.04 * a));
            ctx.fillStyle = fill;
            ctx.fill();
            ctx.strokeStyle = tint(b.ink, 0.22 * a);
            ctx.lineWidth = 1;
            ctx.stroke();
        }

        // Thinking: a rosewater shimmer drifts along the ribbons and back,
        // as tall as they are where it is.
        if (thinking) {
            const run = 0.5 - 0.5 * Math.cos(t * 1.6);
            const gx = at(-n) + 2 * span * run, tall = amp[Math.round(Math.abs(2 * run - 1) * n)] + 2;
            let glint = ctx.createLinearGradient(gx - 36, 0, gx + 36, 0);
            glint.addColorStop(0, tint(pink, 0));
            glint.addColorStop(0.5, tint(rosewater, 0.55 * a));
            glint.addColorStop(1, tint(pink, 0));
            ctx.fillStyle = glint;
            ctx.beginPath();
            ctx.ellipse(gx - 36, cy - tall, 72, 2 * tall);
            ctx.fill();
        }
        ctx.globalCompositeOperation = "source-over";
    }
}
