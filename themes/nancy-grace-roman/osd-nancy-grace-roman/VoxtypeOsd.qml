// Nancy Grace Roman's dictation popup: a capsule of twilight glass, night at its foot
// and deep periwinkle at its top, a pearl sheen across its upper half and a
// rim lit periwinkle through orchid to peach. Inside, the voice is an aurora:
// three ribbons of light, periwinkle, orchid and peach, mirrored about the
// middle, the newest sound in the centre and older sound out to either side,
// each ribbon rippling at its own pace, with motes of starlight caught on
// its crest. A four-pointed star at the left glows peach while it records.
// While the words are worked out the aurora settles into one slow, serene
// swell, a pulse of light breathes out from its middle, and the star turns
// slowly, periwinkle.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(540, 130)

    readonly property color night: "#030610"
    readonly property color twilight: "#131a3a"
    readonly property color orchid: "#c89dc1"
    readonly property color peach: "#ffcead"
    readonly property color pearl: "#dfeaf0"

    readonly property real x0: 22
    readonly property real y0: 25
    readonly property real pw: box.width - 44
    readonly property real ph: box.height - 50

    function capsule(ctx) {
        ctx.beginPath();
        ctx.roundedRect(x0, y0, pw, ph, ph / 2, ph / 2);
    }

    function hash(n) {
        const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
        return x - Math.floor(x);
    }

    // A four-pointed star of light at (x, y), `s` px to a point.
    function star(ctx, x, y, s, turn, color, alpha) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(turn);
        let glow = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 1.6);
        glow.addColorStop(0, tint(color, 0.5 * alpha));
        glow.addColorStop(1, tint(color, 0));
        ctx.fillStyle = glow;
        ctx.fillRect(-s * 1.6, -s * 1.6, s * 3.2, s * 3.2);
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.quadraticCurveTo(0, 0, s, 0);
        ctx.quadraticCurveTo(0, 0, 0, s);
        ctx.quadraticCurveTo(0, 0, -s, 0);
        ctx.quadraticCurveTo(0, 0, 0, -s);
        let body = ctx.createRadialGradient(0, 0, 0, 0, 0, s);
        body.addColorStop(0, tint(pearl, alpha));
        body.addColorStop(0.35, tint(color, alpha));
        body.addColorStop(1, tint(color, 0.6 * alpha));
        ctx.fillStyle = body;
        ctx.fill();
        ctx.restore();
    }

    // The glass holds still, so it is painted once.
    still: function (ctx) {
        const r = ph / 2, cy = y0 + r;
        // A soft shadow under it, so it lifts off any window.
        for (let k = 4; k > 0; k--) {
            const e = k * 2.5;
            ctx.beginPath();
            ctx.roundedRect(x0 - e, y0 - e + 4, pw + 2 * e, ph + 2 * e, r + e, r + e);
            ctx.fillStyle = tint("#000000", 0.07);
            ctx.fill();
        }
        let glass = ctx.createLinearGradient(0, y0, 0, y0 + ph);
        glass.addColorStop(0, tint(twilight, 0.94));
        glass.addColorStop(1, tint(night, 0.94));
        capsule(ctx);
        ctx.fillStyle = glass;
        ctx.fill();
        ctx.save();
        capsule(ctx);
        ctx.clip();
        let sheen = ctx.createLinearGradient(0, y0, 0, cy);
        sheen.addColorStop(0, tint(pearl, 0.08));
        sheen.addColorStop(1, tint(pearl, 0));
        ctx.fillStyle = sheen;
        ctx.fillRect(x0, y0, pw, r);
        ctx.restore();
    }

    draw: function (ctx) {
        const t = time, a = appear, v = level, tau = Math.PI * 2;
        const r = ph / 2, cy = y0 + r;
        const left = x0 + r * 1.55, right = x0 + pw - r * 0.7, cx = (left + right) / 2;
        const half = (right - left) / 2 * (0.5 + 0.5 * a);

        // The voice at u, 0 in the middle to 1 at either end: the newest
        // sound in the middle, older sound outward, its peaks smoothed.
        const n = 30, per = Math.floor(samples / n), env = [];
        for (let j = 0; j <= n; j++) {
            let s = 0;
            for (let k = 0; k < per; k++)
                s = Math.max(s, voice(samples - 1 - j * per - k));
            env.push(s);
        }
        const loud = u => {
            const f = Math.min(u, 0.999) * n, j = Math.floor(f), g = f - j;
            return env[j] * (1 - g) + env[j + 1] * g;
        };

        // Each ribbon: its height at x, fading to a thread at its ends.
        const ribbon = (phase, speed, gain) => x => {
            const u = Math.abs(x - cx) / half;
            const taper = Math.pow(Math.max(0, 1 - u * u), 1.4);
            const wave = 0.5 + 0.5 * Math.sin(x * 0.045 * speed - t * 2.2 * speed + phase);
            const s = thinking ? 0.16 + 0.1 * Math.sin(t * 1.2 + phase) : Math.min(1, loud(u) * 1.5);
            return (1.5 + (r - 8) * (0.12 + s * 0.88) * (0.55 + 0.45 * wave) * gain) * taper;
        };
        const lights = [
            { ink: accent, f: ribbon(0.0, 1.0, 1.0), alpha: 0.42 },
            { ink: orchid, f: ribbon(2.1, 0.8, 0.8), alpha: 0.3 },
            { ink: peach, f: ribbon(4.2, 1.25, 0.55), alpha: 0.26 },
        ];

        ctx.save();
        capsule(ctx);
        ctx.clip();
        ctx.globalCompositeOperation = "lighter";
        const step = 3, inks = [accent, orchid, peach];
        for (let i = 0; i < lights.length; i++) {
            const l = lights[i];
            let fill = ctx.createLinearGradient(0, cy - r, 0, cy + r);
            fill.addColorStop(0, tint(l.ink, 0));
            fill.addColorStop(0.35, tint(l.ink, l.alpha * 0.7 * a));
            fill.addColorStop(0.5, tint(l.ink, l.alpha * a));
            fill.addColorStop(0.65, tint(l.ink, l.alpha * 0.7 * a));
            fill.addColorStop(1, tint(l.ink, 0));
            ctx.beginPath();
            ctx.moveTo(cx - half, cy);
            for (let x = cx - half; x <= cx + half; x += step)
                ctx.lineTo(x, cy - l.f(x));
            for (let x = cx + half; x >= cx - half; x -= step)
                ctx.lineTo(x, cy + l.f(x));
            ctx.closePath();
            ctx.fillStyle = fill;
            ctx.fill();
            // Its crest, a fine line of light shifting along it through all
            // three, as an aurora's edge does.
            let crest = ctx.createLinearGradient(cx - half, 0, cx + half, 0);
            for (let k = 0; k < 5; k++)
                crest.addColorStop(k / 4, tint(inks[(i + k) % 3], 1));
            ctx.beginPath();
            ctx.moveTo(cx - half, cy);
            for (let x = cx - half; x <= cx + half; x += step)
                ctx.lineTo(x, cy - l.f(x));
            ctx.globalCompositeOperation = "source-over";
            light(ctx, crest, 1, 0.45 * a);
            ctx.globalCompositeOperation = "lighter";
        }

        if (thinking) {
            // A pulse of light breathing out from the middle, every 2.4 s.
            const p = (t / 2.4) % 1, pr = 8 + p * half;
            let pulse = ctx.createRadialGradient(cx, cy, pr * 0.6, cx, cy, pr);
            pulse.addColorStop(0, tint(pearl, 0));
            pulse.addColorStop(0.85, tint(pearl, 0.22 * (1 - p) * a));
            pulse.addColorStop(1, tint(pearl, 0));
            ctx.fillStyle = pulse;
            ctx.fillRect(cx - pr, cy - pr, pr * 2, pr * 2);
            let heart = ctx.createRadialGradient(cx, cy, 0, cx, cy, 26);
            heart.addColorStop(0, tint(pearl, (0.35 + 0.15 * Math.sin(t * 2.6)) * a));
            heart.addColorStop(1, tint(accent, 0));
            ctx.fillStyle = heart;
            ctx.fillRect(cx - 26, cy - 26, 52, 52);
        } else {
            // Motes of starlight caught on the aurora's crest.
            for (let i = 0; i < 14; i++) {
                const seed = hash(i);
                const x = cx - half + ((seed * 7.3 + t * (0.04 + 0.05 * hash(i + 9))) % 1) * half * 2;
                const y = cy - lights[0].f(x) * (0.7 + 0.5 * hash(i + 3)) * (hash(i + 5) > 0.5 ? 1 : -1);
                const tw = 0.4 + 0.6 * Math.pow(0.5 + 0.5 * Math.sin(t * 4 + seed * 40), 2);
                let m = ctx.createRadialGradient(x, y, 0, x, y, 4);
                m.addColorStop(0, tint(pearl, tw * 0.9 * a));
                m.addColorStop(1, tint(pearl, 0));
                ctx.fillStyle = m;
                ctx.fillRect(x - 4, y - 4, 8, 8);
            }
        }
        ctx.restore();

        // The star at the left: peach and breathing with the voice while it
        // records; periwinkle, turning slowly, while it thinks.
        const sx = x0 + r * 0.8;
        if (thinking)
            star(ctx, sx, cy, 10 + 1.5 * Math.sin(t * 2.6), t * 0.8, accent, 0.9 * a);
        else
            star(ctx, sx, cy, 9 + 5 * v + 0.8 * Math.sin(t * 3), 0, peach, (0.75 + 0.25 * v) * a);

        // The rim, periwinkle through orchid to peach, brighter as you speak.
        let rim = ctx.createLinearGradient(x0, 0, x0 + pw, 0);
        rim.addColorStop(0, tint(accent, 1));
        rim.addColorStop(0.55, tint(orchid, 1));
        rim.addColorStop(1, tint(peach, 1));
        capsule(ctx);
        light(ctx, rim, 1.1, (0.45 + 0.4 * v) * a);
    }
}
