// Lupine's dictation popup: a capsule of daylight glass, white over a cool
// cobalt shadow. On the left, a lupine spike whose florets open from its foot
// up with the voice, cobalt at the foot and violet at the tip, as the flower
// blooms; on the right, the voice as a lupine wave, cobalt into violet,
// mirrored about a fine centre line. While transcribing, the wave rests to a
// slow swell and a light runs along it.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(540, 112)

    readonly property color cobalt: "#3264eb"
    readonly property color indigo: "#4a2fd0"
    readonly property color violet: "#8a4ad7"

    draw: function (ctx) {
        const t = time, a = appear, v = level;
        const h = 64, y0 = (box.height - h) / 2, cy = y0 + h / 2, r = h / 2;
        const w = (box.width - 32) * (0.6 + 0.4 * a);
        const x0 = (box.width - w) / 2;
        ctx.globalAlpha = a;

        // A soft cobalt shadow cast down-right, then the capsule: white
        // glass, a breath cooler at its foot, ruled in faint cobalt.
        ctx.beginPath();
        ctx.roundedRect(x0 + 3, y0 + 5, w, h, r, r);
        ctx.fillStyle = tint(cobalt, 0.12);
        ctx.fill();
        ctx.beginPath();
        ctx.roundedRect(x0, y0, w, h, r, r);
        const glass = ctx.createLinearGradient(0, y0, 0, y0 + h);
        glass.addColorStop(0, tint("#ffffff", 0.97));
        glass.addColorStop(1, tint("#eef2fd", 0.94));
        ctx.fillStyle = glass;
        ctx.fill();
        ctx.strokeStyle = tint(cobalt, 0.32);
        ctx.lineWidth = 1;
        ctx.stroke();

        // The lupine spike: whorls of florets in pairs, widest at the foot,
        // each opening as the voice reaches its height.
        const sx = x0 + r + 8, foot = cy + 22, whorls = 7;
        const open = thinking ? 0.55 + 0.45 * Math.sin(t * 3) : Math.min(1, v * 1.5);
        ctx.fillStyle = tint(indigo, 0.45);
        ctx.fillRect(sx - 0.75, foot - 44, 1.5, 50);
        for (let j = 0; j < whorls; j++) {
            const f = j / (whorls - 1);
            const lit = Math.max(0, Math.min(1, (open - f * 0.85) * 4));
            const k = f * lit;
            ctx.fillStyle = Qt.rgba(cobalt.r + (violet.r - cobalt.r) * k, cobalt.g + (violet.g - cobalt.g) * k,
                                    cobalt.b + (violet.b - cobalt.b) * k, 0.22 + 0.78 * lit);
            const rx = 4.4 - 2.2 * f, ry = 3.2 - 1.2 * f, y = foot - j * 7.2;
            for (const side of j === whorls - 1 ? [0] : [-1, 1]) {
                ctx.beginPath();
                ctx.ellipse(sx + side * (rx + 0.6) - rx, y - ry, rx * 2, ry * 2);
                ctx.fill();
            }
        }

        // The wave: the last second of voice as one smooth mirrored ribbon.
        const left = sx + 30, right = x0 + w - r, span = right - left, n = 48;
        const amp = function (j) {
            const edge = Math.min(1, Math.min(j, n - j) / 6);
            const lvl = thinking ? 0.22 + 0.1 * Math.sin(t * 2.4 + j * 0.35) : Math.max(voice(osd.samples - n * 2 + j * 2), voice(osd.samples - n * 2 + j * 2 + 1));
            return (1.5 + 22 * lvl) * edge;
        };
        const ys = [];
        for (let j = 0; j <= n; j++) ys.push(amp(j));
        // One edge of the ribbon (s = -1 above, 1 below), smooth through
        // the midpoints between samples.
        const edge = function (s, from, to) {
            const step = from < to ? 1 : -1, at = j => left + span * j / n;
            ctx.lineTo(at(from), cy + s * ys[from]);
            for (let j = from; j !== to; j += step) {
                const m = j + step;
                ctx.quadraticCurveTo(at(j), cy + s * ys[j], (at(j) + at(m)) / 2, cy + s * (ys[j] + ys[m]) / 2);
            }
            ctx.lineTo(at(to), cy + s * ys[to]);
        };
        const wave = ctx.createLinearGradient(left, 0, right, 0);
        wave.addColorStop(0, cobalt);
        wave.addColorStop(0.55, indigo);
        wave.addColorStop(1, violet);
        ctx.beginPath();
        edge(-1, 0, n);
        edge(1, n, 0);
        ctx.closePath();
        ctx.fillStyle = wave;
        ctx.globalAlpha = a * 0.3;
        ctx.fill();
        ctx.globalAlpha = a;
        ctx.strokeStyle = wave;
        ctx.lineWidth = 1.75;
        for (const s of [-1, 1]) {
            ctx.beginPath();
            edge(s, 0, n);
            ctx.stroke();
        }
        ctx.fillStyle = tint(indigo, 0.35);
        ctx.fillRect(left, cy - 0.5, span, 1);

        if (thinking) {
            const at = left + ((t * 0.6) % 1) * span;
            const glint = ctx.createRadialGradient(at, cy, 0, at, cy, 26);
            glint.addColorStop(0, tint("#ffffff", 0.95));
            glint.addColorStop(1, tint("#ffffff", 0));
            ctx.fillStyle = glint;
            ctx.fillRect(at - 26, cy - 26, 52, 52);
        }
        ctx.globalAlpha = 1;
    }
}
