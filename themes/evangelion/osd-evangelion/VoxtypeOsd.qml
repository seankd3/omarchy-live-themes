// Evangelion's dictation popup: a strip of the backdrop's honeycomb over
// hazard stripes, on Unit-01's violet. The voice lights the cells orange, the
// newest in the middle and older spreading out, with now and then a cell in
// Unit-01's green; loud speech throws octagonal AT field rings out across it.
// While the words are worked out MAGI deliberates: the strip's three thirds,
// Melchior, Balthasar and Casper, burn red in turn, each settling green once
// it has voted, and the rings pulse on their own.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(620, 150)

    readonly property color green: "#7dff4a"
    readonly property color red: "#ff2a1a"
    readonly property real cell: 10      // hexagon radius
    readonly property int columns: 36
    readonly property int rows: 3

    function hash(n) {
        const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
        return x - Math.floor(x);
    }

    // A flat-topped hexagon of radius `r` at (x, y), added to the path.
    function hexagon(ctx, x, y, r) {
        ctx.moveTo(x + r, y);
        for (let k = 1; k < 6; k++)
            ctx.lineTo(x + r * Math.cos(k * Math.PI / 3), y + r * Math.sin(k * Math.PI / 3));
        ctx.closePath();
    }

    // An octagon at (x, y), flat on every side, `rx` from its centre to its
    // left and right sides and `ry` to its top and bottom: regular while the
    // two are equal, drawn out sideways when `rx` is the larger.
    function octagon(ctx, x, y, rx, ry) {
        const c = Math.min(rx, ry) * (2 - Math.SQRT2);
        ctx.moveTo(x + rx, y - ry + c);
        ctx.lineTo(x + rx - c, y - ry);
        ctx.lineTo(x - rx + c, y - ry);
        ctx.lineTo(x - rx, y - ry + c);
        ctx.lineTo(x - rx, y + ry - c);
        ctx.lineTo(x - rx + c, y + ry);
        ctx.lineTo(x + rx - c, y + ry);
        ctx.lineTo(x + rx, y + ry - c);
        ctx.closePath();
    }

    readonly property real dx: cell * 1.5
    readonly property real dy: cell * Math.sqrt(3)
    readonly property real w: (columns - 1) * dx
    readonly property real x0: (box.width - w) / 2
    readonly property real cy: box.height / 2
    readonly property rect pane: Qt.rect(x0 - 28, cy - 48, w + 56, 96)
    readonly property real cellCy: pane.y + (pane.height - 9) / 2
    readonly property real firstRow: cellCy - dy * (rows - 1) / 2 - dy / 4

    function cellAt(c, r) {
        return [x0 + c * dx, firstRow + r * dy + (c % 2 ? dy / 2 : 0)];
    }

    // Chamfered NERV console silhouette path.
    function chamferPane(ctx, p, cut) {
        ctx.moveTo(p.x + cut, p.y);
        ctx.lineTo(p.x + p.width - cut, p.y);
        ctx.lineTo(p.x + p.width, p.y + cut);
        ctx.lineTo(p.x + p.width, p.y + p.height - cut);
        ctx.lineTo(p.x + p.width - cut, p.y + p.height);
        ctx.lineTo(p.x + cut, p.y + p.height);
        ctx.lineTo(p.x, p.y + p.height - cut);
        ctx.lineTo(p.x, p.y + cut);
        ctx.closePath();
    }

    // A dark chamfered pane between two orange rules, hazard stripes under it,
    // NERV end brackets, and the honeycomb's outlines.
    still: function (ctx) {
        const p = pane, cut = 9;
        ctx.save();
        ctx.beginPath();
        chamferPane(ctx, p, cut);
        ctx.fillStyle = tint(background, 0.92);
        ctx.fill();
        ctx.clip();

        // Subtle Unit-01 purple subterranean glow behind the honeycomb.
        let grad = ctx.createRadialGradient(box.width / 2, cellCy, 10, box.width / 2, cellCy, p.width * 0.55);
        grad.addColorStop(0, "rgba(102, 51, 217, 0.14)");
        grad.addColorStop(1, "rgba(102, 51, 217, 0.0)");
        ctx.fillStyle = grad;
        ctx.fillRect(p.x, p.y, p.width, p.height);

        // Hazard strip along the bottom edge, clipped to the chamfered silhouette.
        ctx.save();
        ctx.beginPath();
        ctx.rect(p.x, p.y + p.height - 9, p.width, 9);
        ctx.clip();
        ctx.beginPath();
        for (let x = p.x - 16; x < p.x + p.width + 16; x += 16) {
            ctx.moveTo(x, p.y + p.height);
            ctx.lineTo(x + 9, p.y + p.height - 9);
            ctx.lineTo(x + 17, p.y + p.height - 9);
            ctx.lineTo(x + 8, p.y + p.height);
            ctx.closePath();
        }
        ctx.fillStyle = tint(accent, 0.82);
        ctx.fill();
        ctx.restore();
        ctx.restore();

        // Faint honeycomb lattice.
        ctx.beginPath();
        for (let c = 0; c < columns; c++)
            for (let r = 0; r < rows; r++) {
                const [x, y] = cellAt(c, r);
                hexagon(ctx, x, y, cell - 1.5);
            }
        ctx.strokeStyle = tint(accent, 0.22);
        ctx.lineWidth = 1;
        ctx.stroke();

        // Outer chamfered NERV console frame + hazard divider rule.
        ctx.beginPath();
        chamferPane(ctx, p, cut);
        ctx.strokeStyle = tint(accent, 0.35);
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(p.x + cut, p.y);
        ctx.lineTo(p.x + p.width - cut, p.y);
        ctx.moveTo(p.x, p.y + p.height - 9);
        ctx.lineTo(p.x + p.width, p.y + p.height - 9);
        light(ctx, accent, 1.2, 0.85);

        // Left & right chamfered NERV end-caps.
        ctx.beginPath();
        for (const side of [-1, 1]) {
            const ex = side < 0 ? p.x : p.x + p.width;
            const ix = ex - side * cut;
            ctx.moveTo(ix, p.y);
            ctx.lineTo(ex, p.y + cut);
            ctx.lineTo(ex, p.y + p.height - 9);
        }
        light(ctx, accent, 1.5, 0.9);
    }

    draw: function (ctx) {
        const t = time, a = appear;
        const shown = Math.floor(columns / 2 * a);

        // The cells the voice reaches, lit in four steps of brightness and
        // drawn a step at a time.
        let lit = [[], [], []]; // orange, green, red
        for (let c = 0; c < columns; c++) {
            const k = Math.abs(c - (columns - 1) / 2);
            if (k > shown + 0.5) continue;
            const s = thinking ? 0 : voice(samples - 1 - Math.floor(k * 3.5));
            for (let r = 0; r < rows; r++) {
                const reach = Math.abs(r - (rows - 1) / 2 + (c % 2 ? 0.5 : 0) - 0.25);
                let e = Math.max(0, Math.min(1, s * 2.4 - reach * 0.7));
                let kind = hash(c * 13 + r + Math.floor(t * 3)) < 0.06 ? 1 : 0;
                if (thinking) {
                    // The core voting now, and how far into its turn.
                    const turn = t * 1.4, core = Math.floor(c / (columns / 3));
                    const now = Math.floor(turn) % 3, into = turn % 1;
                    const voted = (core - now + 3) % 3 === 2;
                    e = core === now ? 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin((k * 0.6 - into * 9))), 4) : voted ? 0.22 : 0;
                    kind = core === now ? 2 : 1;
                }
                if (e > 0.05) lit[kind].push(cellAt(c, r).concat([Math.ceil(e * 4) / 4]));
            }
        }
        const tones = [accent, green, red];
        for (let kind = 0; kind < 3; kind++) {
            for (const e of [0.25, 0.5, 0.75, 1]) {
                const cells = lit[kind].filter(c => c[2] === e);
                if (!cells.length) continue;
                ctx.beginPath();
                for (const [x, y] of cells) hexagon(ctx, x, y, cell - 1.5);
                ctx.fillStyle = tint(tones[kind], 0.65 * e * a);
                ctx.fill();
                light(ctx, tones[kind], 1.2, (0.4 + 0.6 * e) * a);
            }
        }

        // In thinking mode, shift the top/bottom rails and end-caps into a
        // pulsing NERV crimson alert glow so the whole instrument reads as MAGI
        // processing.
        if (thinking) {
            const p = pane, cut = 9;
            const pulse = 0.55 + 0.45 * Math.sin(t * 7);
            ctx.beginPath();
            ctx.moveTo(p.x + cut, p.y);
            ctx.lineTo(p.x + p.width - cut, p.y);
            ctx.moveTo(p.x, p.y + p.height - 9);
            ctx.lineTo(p.x + p.width, p.y + p.height - 9);
            for (const side of [-1, 1]) {
                const ex = side < 0 ? p.x : p.x + p.width;
                ctx.moveTo(ex - side * cut, p.y);
                ctx.lineTo(ex, p.y + cut);
                ctx.lineTo(ex, p.y + p.height - 9);
            }
            light(ctx, red, 1.5, pulse * a);
        }

        // AT field rings: thrown out by loud speech, or steadily while
        // thinking; each spreads to the pane's ends and fades. Once a ring
        // is as tall as the pane it draws out sideways, so it stays a whole
        // octagon (cut by the pane, a wide one showed only its two sides,
        // which read as dividers).
        const strength = thinking ? 1 : Math.min(1, level * 2);
        if (strength < 0.15) return;
        const beat = thinking ? 0.7 : 0.45;
        for (let k = 0; k < 3; k++) {
            const phase = (t / beat + k / 3) % 1;
            const r = 13 + phase * w / 2;
            ctx.beginPath();
            octagon(ctx, box.width / 2, cellCy, r, Math.min(r, 34));
            light(ctx, thinking ? red : accent, 1.4, (1 - phase) * strength * a);
        }
    }
}
