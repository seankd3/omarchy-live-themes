// Kanagawa's dictation popup: a capsule of sumi glass edged in one paper-gold
// hairline, holding the voice as Hokusai's wave cut in woodblock: a pale
// foam-blue band under a paper-white crest, the deep Prussian body below it,
// and foam clawing off the crest where the voice peaks. The newest sound
// rises at the right; the oldest lies calm at the left, under a vermilion
// seal set where Hokusai set the print's title, which breathes while it
// records. While the words are worked out the sea lies calm and the seal
// becomes an enso, brushed round in carp gold, over and over.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(560, 130)

    readonly property color lacquer: "#16161d"
    readonly property color prussian: "#223249"
    readonly property color wave: "#2d4f67"
    readonly property color foam: "#7fb4ca"
    readonly property color carp: "#e6c384"
    readonly property color seal: "#c34043"

    draw: function (ctx) {
        const w = box.width, h = box.height;
        const t = time, a = appear, v = level;
        const tau = Math.PI * 2;
        const x0 = 22, y0 = 25, pw = w - 44, ph = h - 50, r = ph / 2;
        const cy = y0 + r;

        const capsule = () => {
            ctx.beginPath();
            ctx.roundedRect(x0, y0, pw, ph, r, r);
        };

        // The sumi glass, a touch of indigo at its foot, with a soft shadow
        // under it and one paper-gold hairline.
        for (let k = 4; k > 0; k--) {
            const e = k * 2.5;
            ctx.beginPath();
            ctx.roundedRect(x0 - e, y0 - e + 4, pw + 2 * e, ph + 2 * e, r + e, r + e);
            ctx.fillStyle = tint("#000000", 0.06 * a);
            ctx.fill();
        }
        const glass = ctx.createLinearGradient(0, y0, 0, y0 + ph);
        glass.addColorStop(0, tint(background, 0.95 * a));
        glass.addColorStop(1, tint(lacquer, 0.95 * a));
        capsule();
        ctx.fillStyle = glass;
        ctx.fill();

        // The sea, across the whole capsule.
        const span = pw * (0.4 + 0.6 * a), right = x0 + pw;
        const n = 40, per = Math.floor(samples / n);
        const raw = [];
        for (let j = 0; j <= n; j++) {
            let s = 0;
            if (thinking)
                s = 0.12 + 0.06 * Math.sin(j * 0.35 - t * 1.6);
            else
                for (let k = 0; k < per; k++) s = Math.max(s, voice(samples - 1 - (n - j) * per - k));
            raw.push(s);
        }
        const crest = [];
        for (let j = 0; j <= n; j++) {
            const s = (raw[Math.max(j - 1, 0)] + 2 * raw[j] + raw[Math.min(j + 1, n)]) / 4 * Math.min(1, j / (n * 0.35));
            const calm = Math.sin(j / n * tau * 1.5 + t * 1.2) * 1.5;
            crest.push(cy + 14 - Math.min(1, s * 1.3) * (ph * 0.55) + calm);
        }
        const at = j => right - span + span * j / n;
        // The crest `drop` px down, as one smooth curve through the points.
        const line = drop => {
            ctx.moveTo(at(0), crest[0] + drop);
            for (let j = 1; j <= n; j++)
                ctx.quadraticCurveTo(at(j - 1), crest[j - 1] + drop, (at(j - 1) + at(j)) / 2, (crest[j - 1] + crest[j]) / 2 + drop);
            ctx.lineTo(at(n), crest[n] + drop);
        };
        const body = drop => {
            ctx.beginPath();
            line(drop);
            ctx.lineTo(at(n), y0 + ph);
            ctx.lineTo(at(0), y0 + ph);
            ctx.closePath();
        };

        ctx.save();
        capsule();
        ctx.clip();
        // The pale band under the crest, then the deep body below it.
        body(0);
        ctx.fillStyle = tint(foam, 0.55 * a);
        ctx.fill();
        body(5);
        const deep = ctx.createLinearGradient(0, cy - r * 0.6, 0, y0 + ph);
        deep.addColorStop(0, tint(wave, 0.95 * a));
        deep.addColorStop(1, tint(prussian, 0.95 * a));
        ctx.fillStyle = deep;
        ctx.fill();
        // A second contour cut into the body, as the woodblock carves it.
        ctx.beginPath();
        line(13);
        ctx.strokeStyle = tint(foam, 0.35 * a);
        ctx.lineWidth = 1;
        ctx.stroke();

        // The crest in paper white, faded in from the oldest sound.
        const ink = ctx.createLinearGradient(at(0), 0, at(n), 0);
        ink.addColorStop(0, tint(foreground, 0));
        ink.addColorStop(0.25, tint(foreground, 0.85 * a));
        ink.addColorStop(1, tint(foreground, 0.95 * a));
        ctx.beginPath();
        line(0);
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Foam claws off each peak of the crest, curling forward over the
        // trough ahead as Hokusai's do.
        if (!thinking)
            for (let j = 2; j < n; j++) {
                if (crest[j] > cy - 2 || crest[j] > crest[j - 1] || crest[j] > crest[j + 1])
                    continue;
                for (let f = 0; f < 4; f++) {
                    ctx.beginPath();
                    ctx.arc(at(j) + 3 + f * 3.6, crest[j] - 3 - 3.2 * Math.sin(f * 0.9), 2.1 - f * 0.4, 0, tau);
                    ctx.fillStyle = tint(foreground, (0.95 - f * 0.18) * a);
                    ctx.fill();
                }
            }
        ctx.restore();

        // The seal: vermilion while it records, breathing with the voice; an
        // enso brushed round in carp gold while it thinks.
        const sx = x0 + r * 0.85, sy = cy - 6;
        if (thinking) {
            const p = (t * 0.6) % 1, er = 13, steps = 36;
            const start = -Math.PI / 2 + 0.3;
            for (let i = 0; i < steps * p; i++) {
                ctx.beginPath();
                ctx.arc(sx, sy, er, start + tau * 0.9 * i / steps, start + tau * 0.9 * (i + 1) / steps);
                ctx.strokeStyle = tint(carp, (0.95 - 0.5 * i / steps) * a);
                ctx.lineWidth = 4 - 3 * i / steps;
                ctx.stroke();
            }
        } else {
            const s = 9 + 1.5 * v;
            ctx.beginPath();
            ctx.roundedRect(sx - s, sy - s, 2 * s, 2 * s, 2, 2);
            ctx.fillStyle = tint(seal, (0.75 + 0.25 * v) * a);
            ctx.fill();
            // Its carving: a paper border and two strokes cut in it.
            ctx.beginPath();
            ctx.roundedRect(sx - s + 2.5, sy - s + 2.5, 2 * s - 5, 2 * s - 5, 1, 1);
            ctx.moveTo(sx - s + 6, sy - 1.5);
            ctx.lineTo(sx + s - 6, sy - 1.5);
            ctx.moveTo(sx, sy - s + 6);
            ctx.lineTo(sx, sy + s - 6);
            ctx.strokeStyle = tint(foreground, 0.8 * a);
            ctx.lineWidth = 1;
            ctx.stroke();
        }

        capsule();
        ctx.strokeStyle = tint(accent, (0.55 + 0.35 * v) * a);
        ctx.lineWidth = 1;
        ctx.stroke();
    }
}
