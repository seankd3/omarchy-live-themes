// Hackerman's dictation popup: a module on the cyber-deck. A plate of
// midnight glass with its corners cut, a faint graticule and crop marks, its
// rim lit mint through cyan and electric blue to periwinkle. While it
// records, the voice of the last second and a bit stands as neon bars
// mirrored about the middle, the newest sound at the centre and older sound
// out to either side, cyan at the heart cooling to periwinkle, each capped
// with a white-hot tick; a mint phosphor trace runs through them and a mint
// lamp at the left beats with the voice. While the words are worked out the
// bars fall to a low floor, a lamp of electric blue breathes, and decode
// pulses run out from the middle to both ends, raising the bars as they pass.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(600, 150)

    readonly property color cyan: "#7cf8f7"
    readonly property color electric: "#2999ff"
    readonly property color periwinkle: "#86a7df"
    readonly property color midnight: "#151828"
    readonly property color deep: "#06060c"
    readonly property rect pane: Qt.rect(24, 22, box.width - 48, box.height - 44)
    readonly property real cut: 12

    // The plate's outline, its corners cut at 45 degrees.
    function plate(ctx, p, c) {
        ctx.beginPath();
        ctx.moveTo(p.x + c, p.y);
        ctx.lineTo(p.x + p.width - c, p.y);
        ctx.lineTo(p.x + p.width, p.y + c);
        ctx.lineTo(p.x + p.width, p.y + p.height - c);
        ctx.lineTo(p.x + p.width - c, p.y + p.height);
        ctx.lineTo(p.x + c, p.y + p.height);
        ctx.lineTo(p.x, p.y + p.height - c);
        ctx.lineTo(p.x, p.y + c);
        ctx.closePath();
    }

    // The colour `f` (0 at the middle, 1 at the ends) of the way out: cyan,
    // electric blue, periwinkle.
    function signal(f) {
        const mix = (a, b, k) => Qt.rgba(a.r + (b.r - a.r) * k, a.g + (b.g - a.g) * k, a.b + (b.b - a.b) * k, 1);
        return f < 0.5 ? mix(cyan, electric, f * 2) : mix(electric, periwinkle, f * 2 - 1);
    }

    still: function (ctx) {
        const p = pane, c = cut;
        // The glass: midnight at the top settling to deep at the foot, opaque
        // enough to read over any window.
        plate(ctx, p, c);
        const glass = ctx.createLinearGradient(0, p.y, 0, p.y + p.height);
        glass.addColorStop(0, tint(midnight, 0.94));
        glass.addColorStop(1, tint(deep, 0.94));
        ctx.fillStyle = glass;
        ctx.fill();

        // The graticule: faint lines every 24 px, the centre line dotted.
        ctx.save();
        plate(ctx, p, c);
        ctx.clip();
        ctx.lineWidth = 1;
        ctx.strokeStyle = tint(cyan, 0.05);
        ctx.beginPath();
        for (let x = p.x + 24; x < p.x + p.width; x += 24) {
            ctx.moveTo(x + 0.5, p.y);
            ctx.lineTo(x + 0.5, p.y + p.height);
        }
        for (let y = p.y + p.height / 2 - 24; y > p.y; y -= 24) {
            ctx.moveTo(p.x, y + 0.5);
            ctx.lineTo(p.x + p.width, y + 0.5);
            ctx.moveTo(p.x, p.y + p.height - (y - p.y) - 0.5);
            ctx.lineTo(p.x + p.width, p.y + p.height - (y - p.y) - 0.5);
        }
        ctx.stroke();
        ctx.fillStyle = tint(cyan, 0.22);
        for (let x = p.x + 6; x < p.x + p.width - 6; x += 6)
            ctx.fillRect(x, p.y + p.height / 2, 2, 1);
        // A sheen across the upper third, as glass catches the room.
        const sheen = ctx.createLinearGradient(0, p.y, 0, p.y + p.height / 3);
        sheen.addColorStop(0, tint(cyan, 0.07));
        sheen.addColorStop(1, tint(cyan, 0));
        ctx.fillStyle = sheen;
        ctx.fillRect(p.x, p.y, p.width, p.height / 3);
        ctx.restore();

        // The rim: mint through cyan and electric blue to periwinkle.
        const rim = ctx.createLinearGradient(p.x, p.y, p.x + p.width, p.y + p.height);
        rim.addColorStop(0, tint(accent, 1));
        rim.addColorStop(0.35, tint(cyan, 1));
        rim.addColorStop(0.7, tint(electric, 1));
        rim.addColorStop(1, tint(periwinkle, 1));
        plate(ctx, p, c);
        light(ctx, rim, 1.2, 0.8);

        // Crop marks past each corner.
        ctx.strokeStyle = tint(accent, 0.7);
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            const x = p.x + sx * p.width, y = p.y + sy * p.height;
            const dx = sx ? 1 : -1, dy = sy ? 1 : -1;
            ctx.moveTo(x + dx * 5, y + 0.5 * dy);
            ctx.lineTo(x + dx * 13, y + 0.5 * dy);
            ctx.moveTo(x + 0.5 * dx, y + dy * 5);
            ctx.lineTo(x + 0.5 * dx, y + dy * 13);
        }
        ctx.stroke();
    }

    draw: function (ctx) {
        const p = pane, t = time, a = appear;
        const cy = p.y + p.height / 2, cx = p.x + p.width / 2 + 14;
        const n = 34, gap = 7, span = n * gap, reach = p.height / 2 - 9;

        // The lamp: a diamond at the left, mint beating with the voice while
        // it records, electric blue breathing while it thinks.
        const lx = p.x + 30;
        const beat = thinking ? 0.5 + 0.5 * Math.sin(t * 4) : Math.min(1, level * 2.2);
        const lamp = thinking ? electric : accent;
        const halo = ctx.createRadialGradient(lx, cy, 0, lx, cy, 16 + 8 * beat);
        halo.addColorStop(0, tint(lamp, (0.5 + 0.4 * beat) * a));
        halo.addColorStop(1, tint(lamp, 0));
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = halo;
        ctx.fillRect(lx - 24, cy - 24, 48, 48);
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = tint(Qt.lighter(lamp, 1.25), a);
        ctx.beginPath();
        ctx.moveTo(lx, cy - 5);
        ctx.lineTo(lx + 5, cy);
        ctx.lineTo(lx, cy + 5);
        ctx.lineTo(lx - 5, cy);
        ctx.closePath();
        ctx.fill();

        // Each bar's height, 0 to 1: the loudest of the frames it covers,
        // smoothed with its neighbours, or the decode pulses.
        const per = Math.floor(samples / n);
        let raw = [];
        for (let j = 0; j < n; j++) {
            let s = 0;
            if (thinking) {
                const front = (t * 0.9) % 1;
                for (const f of [front, (front + 0.5) % 1]) {
                    const d = (j / n - f) * 9;
                    s = Math.max(s, Math.exp(-d * d) * 0.55 * (1 - f * 0.6));
                }
                s = Math.max(s, 0.06);
            } else {
                for (let k = 0; k < per; k++) s = Math.max(s, voice(samples - 1 - j * per - k));
            }
            raw.push(s);
        }

        // The bars: mirrored about the centre line and about the middle,
        // cyan at the heart cooling outward, each with a white-hot cap.
        ctx.globalCompositeOperation = "lighter";
        for (let j = 0; j < n; j++) {
            const s = (raw[Math.max(j - 1, 0)] + 2 * raw[j] + raw[Math.min(j + 1, n - 1)]) / 4;
            const f = j / (n - 1), taper = 1 - 0.45 * f * f;
            const hgt = Math.max(1.5, reach * Math.min(1, s * 1.5) * taper * a);
            const ink = thinking ? (j % 2 ? electric : periwinkle) : signal(f);
            for (const side of [-1, 1]) {
                const x = cx + side * (j * gap + gap / 2) - 1.5;
                const body = ctx.createLinearGradient(0, cy - hgt, 0, cy + hgt);
                body.addColorStop(0, tint(ink, 0.95 * a));
                body.addColorStop(0.5, tint(ink, 0.35 * a));
                body.addColorStop(1, tint(ink, 0.95 * a));
                ctx.fillStyle = body;
                ctx.fillRect(x, cy - hgt, 3, hgt * 2);
                if (hgt > 3) {
                    ctx.fillStyle = tint("#e8ffff", 0.9 * a);
                    ctx.fillRect(x, cy - hgt - 1, 3, 1.5);
                    ctx.fillRect(x, cy + hgt - 0.5, 3, 1.5);
                }
            }
        }

        // The phosphor trace: a mint carrier through the bars, swinging with
        // the voice at the middle; a thin cool line while it thinks.
        ctx.beginPath();
        const m = 90;
        for (let i = 0; i <= m; i++) {
            const f = i / m, off = Math.abs(f - 0.5) * 2;
            const j = Math.min(n - 1, Math.floor(off * n));
            const env = thinking ? 0.04 : raw[j];
            const y = cy - Math.sin(f * 70 - t * 18) * (1 + 16 * env) * (1 - off * off);
            const x = cx - span + f * span * 2;
            i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        light(ctx, thinking ? cyan : accent, 1.3, (thinking ? 0.45 : 0.85) * a);

        // While it thinks, a scan head rides each decode pulse.
        if (thinking) {
            const front = (t * 0.9) % 1;
            for (const f of [front, (front + 0.5) % 1]) {
                for (const side of [-1, 1]) {
                    const x = cx + side * f * span, k = (1 - f * 0.6) * a;
                    const g = ctx.createLinearGradient(0, cy - reach, 0, cy + reach);
                    g.addColorStop(0, tint(cyan, 0));
                    g.addColorStop(0.5, tint(cyan, 0.8 * k));
                    g.addColorStop(1, tint(cyan, 0));
                    ctx.fillStyle = g;
                    ctx.fillRect(x - 0.75, cy - reach, 1.5, reach * 2);
                    const glow = ctx.createRadialGradient(x, cy, 0, x, cy, 14);
                    glow.addColorStop(0, tint("#e8ffff", 0.55 * k));
                    glow.addColorStop(1, tint(electric, 0));
                    ctx.fillStyle = glow;
                    ctx.fillRect(x - 14, cy - 14, 28, 28);
                }
            }
        }
        ctx.globalCompositeOperation = "source-over";
    }
}
