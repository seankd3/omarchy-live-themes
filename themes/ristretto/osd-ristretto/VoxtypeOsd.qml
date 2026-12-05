// Ristretto's dictation popup: a capsule of dark roast glass, lit crema along
// its top and falling to espresso at its foot, with a cup seen from above at
// its left. The voice pours out of the cup as a mirrored stream of crema,
// gold where it leaves the cup, warming to peach and coral as it runs out,
// two wisps of steam lifting off it; the cup's crema ring glows with the
// voice. A coral lamp on the saucer burns while it records. While the words
// are worked out the lamp turns gold, a spoon stirs the crema round, a gold
// glint circles the saucer, and the stream settles into a slow tide with a
// glint of gold running along it.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(560, 140)

    readonly property color roast: "#181414"
    readonly property color espresso: "#211b1b"
    readonly property color cocoa: "#3d2f2a"
    readonly property color crema: "#c08a5e"
    readonly property color foam: "#e8d2bf"
    readonly property color gold: "#f9cc6c"
    readonly property color coral: "#fd6883"

    // The capsule, the cup in it and the stream's run beside it.
    readonly property rect plate: Qt.rect(16, 24, box.width - 32, box.height - 48)
    readonly property point cup: Qt.point(plate.x + plate.height / 2, plate.y + plate.height / 2)
    readonly property real cupR: 27
    readonly property real runFrom: cup.x + cupR + 18
    readonly property real runTo: plate.x + plate.width - plate.height / 2 + 6

    function capsule(ctx, r) {
        ctx.beginPath();
        ctx.roundedRect(r.x, r.y, r.width, r.height, r.height / 2, r.height / 2);
    }

    function circle(ctx, x, y, r) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
    }

    // What holds still: the shadow, the glass with its bevel and the crema
    // sheen across its top, and the cup on its saucer.
    still: function (ctx) {
        const p = plate;
        for (let k = 6; k > 0; k--) {
            const e = k * 2.5;
            capsule(ctx, Qt.rect(p.x - e, p.y - e + 5, p.width + 2 * e, p.height + 2 * e));
            ctx.fillStyle = tint("#000000", 0.05);
            ctx.fill();
        }
        let g = ctx.createLinearGradient(0, p.y, 0, p.y + p.height);
        g.addColorStop(0, tint(cocoa, 0.96));
        g.addColorStop(0.55, tint(espresso, 0.96));
        g.addColorStop(1, tint(roast, 0.97));
        capsule(ctx, p);
        ctx.fillStyle = g;
        ctx.fill();

        ctx.save();
        capsule(ctx, p);
        ctx.clip();
        g = ctx.createLinearGradient(0, p.y, 0, p.y + p.height / 2);
        g.addColorStop(0, tint(foam, 0.10));
        g.addColorStop(1, tint(foam, 0));
        ctx.fillStyle = g;
        ctx.fillRect(p.x, p.y, p.width, p.height / 2);
        ctx.restore();

        g = ctx.createLinearGradient(0, p.y, 0, p.y + p.height);
        g.addColorStop(0, tint(foam, 0.38));
        g.addColorStop(0.5, tint(foam, 0.06));
        g.addColorStop(1, tint("#000000", 0.5));
        capsule(ctx, Qt.rect(p.x + 0.5, p.y + 0.5, p.width - 1, p.height - 1));
        ctx.strokeStyle = g;
        ctx.lineWidth = 1;
        ctx.stroke();

        // The saucer, lit from above, and the espresso in the cup.
        const c = cup;
        g = ctx.createLinearGradient(0, c.y - cupR - 6, 0, c.y + cupR + 6);
        g.addColorStop(0, tint(foam, 0.42));
        g.addColorStop(1, tint(foam, 0.10));
        circle(ctx, c.x, c.y, cupR + 5);
        ctx.strokeStyle = g;
        ctx.lineWidth = 2;
        ctx.stroke();
        g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, cupR);
        g.addColorStop(0, "#22140f");
        g.addColorStop(0.7, "#3c2419");
        g.addColorStop(1, "#5a3624");
        circle(ctx, c.x, c.y, cupR);
        ctx.fillStyle = g;
        ctx.fill();
    }

    draw: function (ctx) {
        const t = time, a = appear, v = level, tau = Math.PI * 2;
        const p = plate, c = cup, cy = c.y;

        // The rim: gold through peach to coral, brighter as you speak; while
        // the words are worked out it breathes.
        let g = ctx.createLinearGradient(p.x, 0, p.x + p.width, 0);
        g.addColorStop(0, tint(gold, 1));
        g.addColorStop(0.45, tint(accent, 1));
        g.addColorStop(1, tint(coral, 1));
        capsule(ctx, Qt.rect(p.x + 0.5, p.y + 0.5, p.width - 1, p.height - 1));
        light(ctx, g, 1.2, (thinking ? 0.42 + 0.14 * Math.sin(t * 3) : 0.36 + 0.5 * v) * a);

        // The crema ring, glowing with the voice.
        g = ctx.createRadialGradient(c.x, c.y, cupR * 0.55, c.x, c.y, cupR);
        g.addColorStop(0, tint(crema, 0));
        g.addColorStop(0.8, tint(crema, (0.45 + 0.45 * v) * a));
        g.addColorStop(1, tint(gold, (0.35 + 0.5 * v) * a));
        circle(ctx, c.x, c.y, cupR);
        ctx.fillStyle = g;
        ctx.fill();

        // The swirl of crema: drifting while it records, the spoon stirring
        // it round while the words are worked out.
        const turn = thinking ? t * 4 : t * 0.35;
        ctx.beginPath();
        for (let i = 0; i <= 36; i++) {
            const f = i / 36;
            const ang = turn + f * tau * 1.35;
            const rr = cupR * (0.12 + 0.68 * f);
            const x = c.x + Math.cos(ang) * rr, y = c.y + Math.sin(ang) * rr;
            if (i === 0)
                ctx.moveTo(x, y);
            else
                ctx.lineTo(x, y);
        }
        light(ctx, tint(foam, 1), 1.5, (thinking ? 0.6 : 0.4 + 0.3 * v) * a);

        // While thinking, a gold glint circles the saucer, trailing light.
        if (thinking) {
            const head = t * 3.2;
            for (let k = 0; k < 6; k++) {
                ctx.beginPath();
                ctx.arc(c.x, c.y, cupR + 5, head - (k + 1) * 0.2, head - k * 0.2);
                light(ctx, tint(gold, 1), 2.4, (1 - k / 6) * a);
            }
        }

        // The lamp on the saucer: coral while it records, beating with the
        // voice; gold and breathing while it thinks.
        const lx = c.x + (cupR + 5) * Math.cos(-0.8), ly = c.y + (cupR + 5) * Math.sin(-0.8);
        const lamp = thinking ? gold : coral;
        const glow = thinking ? 0.55 + 0.35 * Math.sin(t * 3) : 0.75 + 0.25 * v;
        g = ctx.createRadialGradient(lx, ly, 0, lx, ly, 14);
        g.addColorStop(0, tint(lamp, 0.6 * glow * a));
        g.addColorStop(1, tint(lamp, 0));
        circle(ctx, lx, ly, 14);
        ctx.fillStyle = g;
        ctx.fill();
        circle(ctx, lx, ly, 3.6);
        ctx.fillStyle = tint(Qt.lighter(lamp, 1.15), glow * a);
        ctx.fill();

        // The stream: the voice poured out of the cup, newest at the cup,
        // mirrored about its middle; while thinking, a slow tide.
        const x0 = runFrom, x1 = runFrom + (runTo - runFrom) * (0.4 + 0.6 * a);
        const n = 56, top = [];
        for (let i = 0; i <= n; i++) {
            const f = i / n;
            const k = samples - 1 - Math.floor(f * (samples - 4));
            const s = thinking ? 0.26 + 0.1 * Math.sin(f * 9 - t * 2.2) : 0.25 * (voice(k) + voice(k - 1) + voice(k - 2) + voice(k - 3));
            const taper = Math.sin(Math.PI * Math.min(f * 1.6, 1) * 0.5) * (1 - f * f);
            top.push(Math.max(1.5, (4 + s * 44) * taper));
        }
        ctx.beginPath();
        for (let i = 0; i <= n; i++) {
            const x = x0 + (x1 - x0) * i / n;
            if (i === 0)
                ctx.moveTo(x, cy - top[i]);
            else
                ctx.lineTo(x, cy - top[i]);
        }
        for (let i = n; i >= 0; i--)
            ctx.lineTo(x0 + (x1 - x0) * i / n, cy + top[i]);
        ctx.closePath();
        g = ctx.createLinearGradient(x0, 0, x1, 0);
        g.addColorStop(0, tint(gold, 0.95 * a));
        g.addColorStop(0.4, tint(accent, 0.85 * a));
        g.addColorStop(0.8, tint(coral, 0.5 * a));
        g.addColorStop(1, tint(coral, 0.05 * a));
        ctx.fillStyle = g;
        ctx.fill();
        // Its body darker in the middle, as crema over espresso, and its
        // edge lit.
        g = ctx.createLinearGradient(0, cy - 26, 0, cy + 26);
        g.addColorStop(0, tint(roast, 0));
        g.addColorStop(0.5, tint(roast, 0.22 * a));
        g.addColorStop(1, tint(roast, 0));
        ctx.fillStyle = g;
        ctx.fill();
        g = ctx.createLinearGradient(x0, 0, x1, 0);
        g.addColorStop(0, tint(foam, 1));
        g.addColorStop(0.7, tint(gold, 0.5));
        g.addColorStop(1, tint(coral, 0));
        light(ctx, g, 1, 0.6 * a);

        // While thinking, a glint of gold runs out along the stream.
        if (thinking) {
            const gx = x0 + (x1 - x0) * ((t * 0.6) % 1);
            g = ctx.createRadialGradient(gx, cy, 0, gx, cy, 26);
            g.addColorStop(0, tint(gold, 0.55 * a));
            g.addColorStop(1, tint(gold, 0));
            ctx.globalCompositeOperation = "lighter";
            ctx.fillStyle = g;
            ctx.fillRect(gx - 26, cy - 26, 52, 52);
            ctx.globalCompositeOperation = "source-over";
        }

        // Two wisps of steam lifting off the stream, higher as you speak.
        for (let r = 0; r < 2; r++) {
            ctx.beginPath();
            const m = 30;
            for (let i = 0; i <= m; i++) {
                const f = i / m;
                const x = x0 + 14 + (x1 - x0 - 40) * f;
                const lift = (r === 0 ? -1 : 1) * (14 + (thinking ? 2 : 8 * v) + 3 * Math.sin(f * 7 - t * (1.4 + 0.4 * r) + r * 2));
                const y = cy + lift * Math.sin(Math.PI * f);
                if (i === 0)
                    ctx.moveTo(x, y);
                else
                    ctx.lineTo(x, y);
            }
            g = ctx.createLinearGradient(x0, 0, x1, 0);
            g.addColorStop(0, tint(foam, 0));
            g.addColorStop(0.35, tint(foam, 0.55));
            g.addColorStop(1, tint(foam, 0));
            light(ctx, g, 0.9, (thinking ? 0.3 : 0.25 + 0.35 * v) * a);
        }
    }
}
