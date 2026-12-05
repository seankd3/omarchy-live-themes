// Retro 82's dictation popup: the front of a 1982 hi-fi deck, a capsule of
// smoked glass in a chrome bezel. In its middle a striped sunset sinks
// behind a graphic equaliser, LED segments climbing teal, amber and ember,
// mirrored about the middle with the newest voice there, a peak held over
// each column. A red lamp burns over REC while it records, and two small
// reels turn with the voice. While the words are worked out a slow wave
// rolls out from the middle through the columns, the sun breathes, and the
// reels spin up as if rewinding.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(560, 150)

    readonly property color teal: "#028391"
    readonly property color mint: "#8cbfb8"
    readonly property color ember: "#f85525"
    readonly property color gold: "#ffdb9e"
    readonly property color navy: "#0a2540"
    readonly property color deep: "#020c17"

    // The capsule, the equaliser's window, and the reels' window.
    readonly property rect plate: Qt.rect(12, 24, box.width - 24, box.height - 48)
    readonly property rect screen: Qt.rect(box.width / 2 - 152, plate.y + 15, 304, plate.height - 30)
    readonly property rect deck: Qt.rect(screen.x + screen.width + 22, plate.y + 29, 70, 44)
    // The record lamp, mirroring the reels about the middle.
    readonly property point lampAt: Qt.point(box.width - deck.x - deck.width / 2, plate.y + plate.height / 2 - 8)

    // The equaliser: columns each side of the middle, segments up each.
    readonly property int columns: 10
    readonly property int segments: 7
    readonly property real pitch: (screen.width - 16) / (columns * 2)
    readonly property real rise: (screen.height - 12) / segments
    property var peaks: new Array(columns * 2).fill(0)
    property real spin: 0
    property real lastTime: 0

    function capsule(ctx, r) {
        ctx.beginPath();
        ctx.roundedRect(r.x, r.y, r.width, r.height, r.height / 2, r.height / 2);
    }

    // Where column c (0 at the far left) stands, and segment k's colour,
    // from teal at its foot through amber to ember at its top.
    function columnX(c) {
        return screen.x + 8 + (c + 0.5) * pitch;
    }
    function segmentY(k) {
        return screen.y + screen.height - 6 - (k + 1) * rise;
    }
    function ink(k) {
        return k < 2 ? teal : k < 3 ? mint : k < 5 ? accent : ember;
    }

    // What holds still: the glass, its bezel, the sunset and the unlit
    // segments in their window, the reels' window, and the lamp's bezel.
    still: function (ctx) {
        const p = plate, s = screen;
        let g = ctx.createLinearGradient(0, p.y, 0, p.y + p.height);
        g.addColorStop(0, tint(navy, 0.95));
        g.addColorStop(1, tint(deep, 0.95));
        capsule(ctx, p);
        ctx.fillStyle = g;
        ctx.fill();
        // The chrome: bright where the light from above meets it, dark
        // under its middle, catching the light again along its foot.
        g = ctx.createLinearGradient(0, p.y, 0, p.y + p.height);
        g.addColorStop(0, tint("#ffffff", 0.75));
        g.addColorStop(0.35, tint(mint, 0.18));
        g.addColorStop(0.62, tint("#000000", 0.6));
        g.addColorStop(1, tint(gold, 0.45));
        capsule(ctx, Qt.rect(p.x + 1, p.y + 1, p.width - 2, p.height - 2));
        ctx.strokeStyle = g;
        ctx.lineWidth = 2;
        ctx.stroke();
        capsule(ctx, Qt.rect(p.x + 4, p.y + 4, p.width - 8, p.height - 8));
        ctx.strokeStyle = tint(accent, 0.22);
        ctx.lineWidth = 1;
        ctx.stroke();
        // The glass's sheen across its upper half.
        ctx.save();
        capsule(ctx, p);
        ctx.clip();
        g = ctx.createLinearGradient(0, p.y, 0, p.y + p.height * 0.5);
        g.addColorStop(0, tint("#ffffff", 0.1));
        g.addColorStop(1, tint("#ffffff", 0));
        ctx.fillStyle = g;
        ctx.fillRect(p.x, p.y, p.width, p.height * 0.5);
        ctx.restore();

        // The equaliser's window, sunk into the glass.
        ctx.beginPath();
        ctx.roundedRect(s.x, s.y, s.width, s.height, 6, 6);
        ctx.fillStyle = tint("#01070e", 0.96);
        ctx.fill();
        ctx.save();
        ctx.clip();
        // The sunset: a striped sun on the horizon, its cuts wider as it
        // sinks, over a teal horizon and the floor's lines under it.
        const hz = s.y + s.height - 12, cx = box.width / 2, sr = 42;
        g = ctx.createLinearGradient(0, hz - sr, 0, hz);
        g.addColorStop(0, tint(gold, 0.6));
        g.addColorStop(0.5, tint(accent, 0.55));
        g.addColorStop(1, tint(ember, 0.5));
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, hz, sr, Math.PI, 0);
        ctx.clip();
        ctx.fillStyle = g;
        let y = hz - sr;
        for (let i = 0; i < 7; i++) {
            const gap = i < 2 ? 0 : 0.6 + (i - 2) * 0.7, band = i < 2 ? 12 : 6 - (i - 2) * 0.6;
            y += gap;
            ctx.fillRect(cx - sr, y, sr * 2, Math.min(band, hz - y));
            y += band;
        }
        ctx.restore();
        ctx.fillStyle = tint(teal, 0.85);
        ctx.fillRect(s.x, hz, s.width, 1);
        for (let i = 1; i < 4; i++) {
            ctx.fillStyle = tint(teal, 0.4 / i);
            ctx.fillRect(s.x, hz + 1 + i * i * 1.2, s.width, 1);
        }
        // The segments unlit.
        for (let c = 0; c < columns * 2; c++) {
            for (let k = 0; k < segments; k++) {
                ctx.fillStyle = tint(ink(k), 0.09);
                ctx.fillRect(columnX(c) - pitch * 0.36, segmentY(k), pitch * 0.72, rise - 2);
            }
        }
        // Glass over the window: a sheen across its top.
        g = ctx.createLinearGradient(0, s.y, 0, s.y + s.height * 0.45);
        g.addColorStop(0, tint("#ffffff", 0.12));
        g.addColorStop(1, tint("#ffffff", 0));
        ctx.fillStyle = g;
        ctx.fillRect(s.x, s.y, s.width, s.height * 0.45);
        ctx.restore();
        ctx.beginPath();
        ctx.roundedRect(s.x + 0.5, s.y + 0.5, s.width - 1, s.height - 1, 6, 6);
        ctx.strokeStyle = tint(teal, 0.55);
        ctx.lineWidth = 1;
        ctx.stroke();

        // The reels' window.
        const d = deck;
        ctx.beginPath();
        ctx.roundedRect(d.x, d.y, d.width, d.height, 5, 5);
        ctx.fillStyle = tint("#01070e", 0.9);
        ctx.fill();
        ctx.strokeStyle = tint(teal, 0.55);
        ctx.stroke();

        // The record lamp's bezel and its label.
        const lx = lampAt.x, ly = lampAt.y;
        ctx.beginPath();
        ctx.arc(lx, ly, 8, 0, Math.PI * 2);
        ctx.fillStyle = tint(deep, 1);
        ctx.fill();
        ctx.strokeStyle = tint("#ffffff", 0.35);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.font = "600 9px monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = tint(mint, 0.8);
        ctx.fillText("R E C", lx, ly + 24);
    }
    stillKey: [accent, background, foreground]

    // A lamp lit in `c` at strength `k`: a glow round its bezel, its jewel.
    function lamp(ctx, x, y, c, k) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, 20);
        g.addColorStop(0, tint(c, 0.6 * k));
        g.addColorStop(1, tint(c, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - 20, y - 20, 40, 40);
        ctx.beginPath();
        ctx.arc(x, y, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = tint(c, 0.25 + 0.75 * k);
        ctx.fill();
    }

    draw: function (ctx) {
        const t = time, a = appear, p = plate, s = screen, tau = Math.PI * 2;
        const dt = Math.max(0, Math.min(t - lastTime, 0.1));
        lastTime = t;

        // The sun breathes while the words are worked out.
        if (thinking) {
            const hz = s.y + s.height - 14, cx = box.width / 2;
            const g = ctx.createRadialGradient(cx, hz, 4, cx, hz, 70);
            g.addColorStop(0, tint(accent, (0.22 + 0.16 * Math.sin(t * 2.4)) * a));
            g.addColorStop(1, tint(accent, 0));
            ctx.globalCompositeOperation = "lighter";
            ctx.fillStyle = g;
            ctx.fillRect(s.x, s.y, s.width, s.height);
            ctx.globalCompositeOperation = "source-over";
        }

        // The columns: the newest voice at the middle, older out to each
        // side; while thinking, a slow wave rolling outward. Each lit
        // segment glows over its own colour, and a peak rests on each.
        ctx.globalCompositeOperation = "lighter";
        for (let c = 0; c < columns * 2; c++) {
            const j = c < columns ? columns - 1 - c : c - columns;
            let v;
            if (thinking) {
                v = 0.32 + 0.26 * Math.sin(t * 3.2 - j * 0.55);
            } else {
                const i0 = samples - 1 - j * 4;
                v = Math.max(voice(i0), voice(i0 - 1), voice(i0 - 2)) * (1 - 0.3 * j / columns);
            }
            const lit = Math.min(segments, v * segments * 1.15);
            peaks[c] = Math.max(lit, peaks[c] - dt * 6);
            const x = columnX(c), w = pitch * 0.72;
            for (let k = 0; k < Math.ceil(lit); k++) {
                const f = Math.min(1, lit - k) * a;
                const y = segmentY(k);
                ctx.fillStyle = tint(ink(k), 0.22 * f);
                ctx.fillRect(x - w / 2 - 2, y - 2, w + 4, rise + 2);
                ctx.fillStyle = tint(ink(k), 0.9 * f);
                ctx.fillRect(x - w / 2, y, w, rise - 2);
            }
            const top = Math.floor(peaks[c]);
            if (peaks[c] > 0.6 && top < segments) {
                ctx.fillStyle = tint(gold, 0.85 * a);
                ctx.fillRect(x - w / 2, segmentY(top) + rise - 4, w, 2);
            }
        }
        ctx.globalCompositeOperation = "source-over";

        // The reels: a hub and six teeth each, turning with the voice, or
        // spun up as if rewinding while the words are worked out.
        spin += dt * (thinking ? 12 : 1.2 + 7 * level);
        const d = deck, cy = d.y + d.height / 2;
        for (const side of [-1, 1]) {
            const rx = d.x + d.width / 2 + side * 18;
            ctx.beginPath();
            ctx.arc(rx, cy, side < 0 ? 14 : 10, 0, tau);
            ctx.fillStyle = tint("#2a1608", 0.95 * a);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(rx, cy, 7, 0, tau);
            light(ctx, foreground, 1.2, a);
            ctx.beginPath();
            for (let k = 0; k < 6; k++) {
                const th = spin + k * tau / 6;
                ctx.moveTo(rx + Math.cos(th) * 3, cy + Math.sin(th) * 3);
                ctx.lineTo(rx + Math.cos(th) * 7, cy + Math.sin(th) * 7);
            }
            light(ctx, accent, 1.2, a);
        }

        // The lamp: red while it records, amber breathing while it thinks.
        const lx = lampAt.x, ly = lampAt.y;
        if (thinking)
            lamp(ctx, lx, ly, accent, (0.55 + 0.45 * Math.sin(t * 2.4)) * a);
        else
            lamp(ctx, lx, ly, ember, (0.85 + 0.15 * Math.sin(t * 2)) * a);
    }
}
