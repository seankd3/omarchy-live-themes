// The Matrix's dictation popup: a strip of the rain, hanging from a phosphor
// line. The voice pulls the streams down, the newest in the middle and older
// spreading out to the ends, each led by a white-hot glyph; while the words
// are worked out the rain falls on its own through the whole strip.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(600, 150)

    readonly property int columns: 40
    readonly property int rows: 8
    readonly property real cellW: 13
    readonly property real cellH: 15

    function hash(n) {
        const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
        return x - Math.floor(x);
    }

    // A glyph: clean orthogonal and angular katakana-inspired strokes picked
    // by `seed` on a 3 by 3 lattice in the cell at (x, y).
    readonly property var strokes: [
        [0, 0, 2, 0], [0, 1, 2, 1], [0, 2, 2, 2],
        [0, 0, 1, 0], [1, 0, 2, 0], [0, 1, 1, 1], [1, 1, 2, 1], [0, 2, 1, 2],
        [0, 0, 0, 1], [0, 1, 0, 2], [1, 0, 1, 2], [2, 0, 2, 1], [2, 1, 2, 2],
        [2, 0, 1, 1], [1, 1, 0, 2]
    ]
    function glyph(ctx, x, y, seed) {
        const sx = (cellW - 4.4) / 2, sy = (cellH - 4.4) / 2;
        let drawn = 0;
        for (let k = 0; k < strokes.length; k++) {
            if (hash(seed * 17.0 + k) < 0.74 && !(drawn < 2 && k > 11)) continue;
            const s = strokes[k];
            ctx.moveTo(x + 2.2 + s[0] * sx, y + 2.2 + s[1] * sy);
            ctx.lineTo(x + 2.2 + s[2] * sx, y + 2.2 + s[3] * sy);
            drawn++;
            if (drawn >= 4) break;
        }
    }

    readonly property real w: columns * cellW
    readonly property real x0: (box.width - w) / 2
    readonly property real y0: 22

    // A dark pane under the rain, so it reads over any window, fading out at
    // its ends and, over its last row, at its bottom; on it, a sparse, quiet
    // wall of code.
    stillKey: Math.floor(time * 4)
    still: function (ctx) {
        const h = rows * cellH;
        let pane = ctx.createLinearGradient(x0 - 20, 0, x0 + w + 20, 0);
        pane.addColorStop(0, tint(background, 0));
        pane.addColorStop(0.08, tint(background, 0.92));
        pane.addColorStop(0.92, tint(background, 0.92));
        pane.addColorStop(1, tint(background, 0));
        ctx.fillStyle = pane;
        ctx.fillRect(x0 - 20, y0 - 8, w + 40, h + 16);
        let foot = ctx.createLinearGradient(0, y0 + h - cellH, 0, y0 + h + 8);
        foot.addColorStop(0, "rgba(0, 0, 0, 0)");
        foot.addColorStop(1, "rgba(0, 0, 0, 1)");
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = foot;
        ctx.fillRect(x0 - 20, y0 + h - cellH, w + 40, cellH + 8);
        ctx.globalCompositeOperation = "source-over";
        ctx.beginPath();
        for (let c = 0; c < columns; c++) {
            for (let r = 0; r < rows; r++) {
                if (hash(c * 13.7 + r * 29.3) < 0.36) continue;
                glyph(ctx, x0 + c * cellW, y0 + r * cellH, c * 31 + r * 7 + Math.floor(stillKey / 4 * 0.7 + hash(c * 5 + r)) * 101);
            }
        }
        ctx.strokeStyle = tint(accent, 0.055);
        ctx.lineWidth = 1.0;
        ctx.stroke();
    }

    draw: function (ctx) {
        const t = time, a = appear;
        const h = rows * cellH;

        // How far down each stream reaches, and the row of its head.
        const reach = [];
        for (let c = 0; c < columns; c++) {
            if (thinking) {
                const speed = 6 + 6 * hash(c * 3.1);
                reach.push(((t * speed + hash(c) * rows * 2) % (rows * 2)) - 2);
            } else {
                const k = Math.abs(c - (columns - 1) / 2);
                const s = voice(samples - 1 - Math.floor(k * 4));
                reach.push(Math.min(rows, Math.round(s * rows * 1.2 + (hash(c * 7.7) < 0.3 ? 1 : 0))) - 1);
            }
        }

        // Subtle emerald phosphor bloom behind each active head cell.
        ctx.globalCompositeOperation = "lighter";
        for (let c = 0; c < columns; c++) {
            const r = Math.floor(reach[c]);
            if (r < 0 || r >= rows) continue;
            const hx = x0 + (c + 0.5) * cellW;
            const hy = y0 + (r + 0.5) * cellH;
            let bloom = ctx.createRadialGradient(hx, hy, 0, hx, hy, 16);
            bloom.addColorStop(0, tint(accent, 0.34 * a));
            bloom.addColorStop(1, tint(accent, 0));
            ctx.fillStyle = bloom;
            ctx.fillRect(hx - 16, hy - 16, 32, 32);
        }
        ctx.globalCompositeOperation = "source-over";

        // The tails, a row at a time so each row fades a step further from
        // its head, as plain strokes (a halo on every glyph costs more than it
        // shows), the two just behind the head still pale with its heat; then
        // the heads, white-hot and lit.
        for (let back = rows - 1; back >= 1; back--) {
            ctx.beginPath();
            for (let c = 0; c < columns; c++) {
                const r = Math.floor(reach[c]) - back;
                if (r < 0 || r >= rows || (thinking && back > 4)) continue;
                glyph(ctx, x0 + c * cellW, y0 + r * cellH, c * 31 + r * 7 + Math.floor(t * 9 + hash(c) * 50) % 6);
            }
            const ink = back <= 2 ? Qt.tint(accent, Qt.rgba(foreground.r, foreground.g, foreground.b, 0.6 / back)) : accent;
            ctx.strokeStyle = tint(ink, Math.pow(0.76, back) * (thinking ? 0.72 : 1) * a);
            ctx.lineWidth = 1.3;
            ctx.stroke();
        }
        ctx.beginPath();
        for (let c = 0; c < columns; c++) {
            const r = Math.floor(reach[c]);
            if (r < 0 || r >= rows) continue;
            glyph(ctx, x0 + c * cellW, y0 + r * cellH, c * 31 + r * 7 + Math.floor(t * 14 + c));
        }
        light(ctx, Qt.tint(foreground, "#b8ffffff"), 1.35, a);

        // The phosphor line the rain hangs from, with a sleek tapering drip
        // of light running along it matching the backdrop's top bar.
        const lx0 = x0 - 16, lx1 = x0 + w + 16;
        ctx.beginPath();
        ctx.moveTo(lx0, y0 - 6);
        ctx.lineTo(lx1, y0 - 6);
        light(ctx, accent, 1, 0.8 * a);

        const span = lx1 - lx0;
        const pos = span * ((t * (thinking ? 0.85 : 0.35)) % 1);
        const d = lx0 + pos;
        const edgeFade = Math.min(1, pos / 20) * Math.min(1, (span - pos) / 20);
        if (edgeFade > 0.02) {
            ctx.beginPath();
            ctx.moveTo(Math.max(lx0, d - 54), y0 - 6);
            ctx.lineTo(d, y0 - 6);
            light(ctx, accent, 1.3, 0.55 * a * edgeFade);

            ctx.beginPath();
            ctx.moveTo(Math.max(lx0, d - 24), y0 - 6);
            ctx.lineTo(d, y0 - 6);
            light(ctx, accent, 1.6, 0.85 * a * edgeFade);

            ctx.beginPath();
            ctx.moveTo(Math.max(lx0, d - 8), y0 - 6);
            ctx.lineTo(d, y0 - 6);
            light(ctx, Qt.tint(foreground, "#a0ffffff"), 1.8, a * edgeFade);
        }
    }
}
