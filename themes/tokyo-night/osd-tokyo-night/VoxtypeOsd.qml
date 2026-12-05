// Tokyo Night's dictation popup: a capsule of indigo glass traced by a neon
// tube, blue through violet to cyan. Inside, the voice is one smooth closed
// envelope, the newest sound in the middle and older sound out to either
// side, its upper half lit and its lower half the same shape reflected dim in
// the wet street. A red light at the left glows while it records. While the
// words are worked out the light turns violet, the envelope settles into a
// slow swell and a violet glint runs along it, as a train's lights do.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(540, 130)

    readonly property color violet: "#bb9af7"
    readonly property color cyan: "#7dcfff"
    readonly property color red: "#f7768e"

    draw: function (ctx) {
        const w = box.width, h = box.height;
        const t = time, a = appear;
        const x0 = 22, y0 = 25, pw = w - 44, ph = h - 50, r = ph / 2;
        const cx = w / 2, cy = y0 + r;

        const capsule = () => {
            ctx.beginPath();
            ctx.roundedRect(x0, y0, pw, ph, r, r);
        };

        // The indigo glass, a touch lighter at the top where it catches the
        // sky, so it reads over any window.
        capsule();
        let glass = ctx.createLinearGradient(0, y0, 0, y0 + ph);
        glass.addColorStop(0, tint(Qt.lighter(background, 1.45), 0.92 * a));
        glass.addColorStop(1, tint(background, 0.92 * a));
        ctx.fillStyle = glass;
        ctx.fill();

        // The neon tube round it.
        let tube = ctx.createLinearGradient(x0, 0, x0 + pw, 0);
        tube.addColorStop(0, tint(accent, 1));
        tube.addColorStop(0.55, tint(violet, 1));
        tube.addColorStop(1, tint(cyan, 1));
        capsule();
        light(ctx, tube, 1.3, (0.6 + 0.4 * level) * a);

        // The light at the left: red while it records, breathing with the
        // voice; violet while it thinks.
        const dot = x0 + r * 0.72, glowR = 4 + 2.5 * (thinking ? 0.5 + 0.5 * Math.sin(t * 4) : level);
        let halo = ctx.createRadialGradient(dot, cy, 0, dot, cy, glowR * 3);
        const lamp = thinking ? violet : red;
        halo.addColorStop(0, tint(lamp, 0.95 * a));
        halo.addColorStop(0.3, tint(lamp, 0.55 * a));
        halo.addColorStop(1, tint(lamp, 0));
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(dot, cy, glowR * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = tint(Qt.lighter(lamp, 1.15), a);
        ctx.beginPath();
        ctx.arc(dot, cy, 3.2, 0, Math.PI * 2);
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
                s = 0.2 + 0.12 * Math.sin(j * 0.45 - t * 3.2);
            else
                for (let k = 0; k < per; k++) s = Math.max(s, voice(samples - 1 - j * per - k));
            raw.push(s);
        }
        let amp = [];
        for (let j = 0; j <= n; j++) {
            const s = (raw[Math.max(j - 1, 0)] + 2 * raw[j] + raw[Math.min(j + 1, n)]) / 4;
            const taper = 1 - Math.pow(j / n, 2.5);
            amp.push((1.5 + (r - 7) * Math.min(1, s * 1.3)) * taper);
        }
        // x along the envelope from its left end (i = -n) to its right (n).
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

        // Its reflection in the wet street, then the envelope itself.
        ctx.beginPath();
        half(-1);
        let wet = ctx.createLinearGradient(0, cy, 0, cy + r);
        wet.addColorStop(0, tint(violet, 0.42 * a));
        wet.addColorStop(1, tint(violet, 0.04 * a));
        ctx.fillStyle = wet;
        ctx.fill();

        ctx.beginPath();
        half(1);
        let lit = ctx.createLinearGradient(0, cy - r, 0, cy);
        lit.addColorStop(0, tint(cyan, 0.95 * a));
        lit.addColorStop(0.55, tint(accent, 0.85 * a));
        lit.addColorStop(1, tint(violet, 0.6 * a));
        ctx.fillStyle = lit;
        ctx.fill();
        ctx.beginPath();
        half(1);
        light(ctx, thinking ? violet : cyan, 1.1, 0.7 * a);

        // The street line, fading out to either end.
        let street = ctx.createLinearGradient(at(-n), 0, at(n), 0);
        street.addColorStop(0, tint(accent, 0));
        street.addColorStop(0.5, tint(accent, 0.5 * a));
        street.addColorStop(1, tint(accent, 0));
        ctx.beginPath();
        ctx.moveTo(at(-n), cy + 0.5);
        ctx.lineTo(at(n), cy + 0.5);
        ctx.strokeStyle = street;
        ctx.lineWidth = 1;
        ctx.stroke();

        // Thinking: a violet glint runs along the envelope and back.
        if (thinking) {
            const run = 0.5 - 0.5 * Math.cos(t * 2.2);
            const gx = at(-n) + 2 * span * run;
            let glint = ctx.createRadialGradient(gx, cy - 4, 0, gx, cy - 4, 40);
            glint.addColorStop(0, tint("#ffffff", 0.95 * a));
            glint.addColorStop(0.3, tint(violet, 0.8 * a));
            glint.addColorStop(1, tint(violet, 0));
            ctx.save();
            ctx.beginPath();
            half(1);
            half(-1);
            ctx.clip();
            ctx.globalCompositeOperation = "lighter";
            ctx.fillStyle = glint;
            ctx.fillRect(gx - 40, cy - r, 80, 2 * r);
            ctx.restore();
        }
    }
}
