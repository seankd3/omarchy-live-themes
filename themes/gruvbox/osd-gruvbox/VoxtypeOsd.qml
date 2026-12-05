// Gruvbox's dictation popup: a vintage VU meter in a capsule of smoked
// charcoal glass. Its face is backlit amber with dark ticks and a red zone, a
// dark needle swings with the voice, damped as a real one is, and a peak lamp
// flares on a shout. The voice runs out either side as amber tape, mirrored
// about its middle. A red pilot lamp burns while it records; while the words
// are worked out the needle rests, the amber lamp beside the tape breathes
// and a slow swell runs along the tape.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(560, 160)

    readonly property color cream: "#ebdbb2"
    readonly property color amber: "#d8a657"
    readonly property color orange: "#e78a4e"
    readonly property color red: "#ea6962"
    readonly property color ink: "#282828"
    readonly property color deep: "#1d2021"
    readonly property color crimson: "#cc241d"
    property real needle: 0

    // The capsule, the meter's face, and where the needle turns.
    readonly property rect plate: Qt.rect(14, 22, box.width - 28, box.height - 44)
    readonly property rect face: Qt.rect(box.width / 2 - 76, 32, 152, 96)
    readonly property point pivot: Qt.point(box.width / 2, 150)
    readonly property real arm: 80
    readonly property real from: Math.PI * 1.26
    readonly property real to: Math.PI * 1.74

    function capsule(ctx, r) {
        ctx.beginPath();
        ctx.roundedRect(r.x, r.y, r.width, r.height, r.height / 2, r.height / 2);
    }

    function faceShape(ctx) {
        ctx.beginPath();
        ctx.roundedRect(face.x, face.y, face.width, face.height, 9, 9);
    }

    function at(th, r) {
        return Qt.point(pivot.x + Math.cos(th) * r, pivot.y + Math.sin(th) * r);
    }

    // What holds still: the glass capsule with its bevel, the face behind its
    // own glass, the scale and the lamps unlit.
    still: function (ctx) {
        const p = plate;
        let g = ctx.createLinearGradient(0, p.y, 0, p.y + p.height);
        g.addColorStop(0, tint("#32302f", 0.94));
        g.addColorStop(1, tint(deep, 0.94));
        capsule(ctx, p);
        ctx.fillStyle = g;
        ctx.fill();
        // The bevel: cream where the light from above catches it, falling
        // to shade below.
        g = ctx.createLinearGradient(0, p.y, 0, p.y + p.height);
        g.addColorStop(0, tint(cream, 0.42));
        g.addColorStop(0.5, tint(cream, 0.08));
        g.addColorStop(1, tint("#000000", 0.5));
        capsule(ctx, Qt.rect(p.x + 0.5, p.y + 0.5, p.width - 1, p.height - 1));
        ctx.strokeStyle = g;
        ctx.lineWidth = 1;
        ctx.stroke();

        // The face, lit warm from behind, darker to its corners, its light
        // spilling a little onto the glass round it.
        const f = face;
        ctx.save();
        ctx.shadowColor = tint(amber, 0.5);
        ctx.shadowBlur = 16;
        faceShape(ctx);
        ctx.fillStyle = tint(deep, 1);
        ctx.fill();
        ctx.restore();
        ctx.save();
        faceShape(ctx);
        ctx.clip();
        g = ctx.createRadialGradient(pivot.x, f.y + f.height * 0.72, 8, pivot.x, f.y + f.height * 0.6, f.width * 0.62);
        g.addColorStop(0, "#f2e2b4");
        g.addColorStop(0.55, "#e3b874");
        g.addColorStop(1, "#a8743a");
        ctx.fillStyle = g;
        ctx.fillRect(f.x, f.y, f.width, f.height);

        // The scale: an arc of ticks, the last quarter red.
        for (let i = 0; i <= 20; i++) {
            const th = from + (to - from) * i / 20;
            const long = i % 5 === 0, hot = i >= 15;
            const a = at(th, arm), b = at(th, arm - (long ? 11 : 6));
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = tint(hot ? crimson : ink, long ? 0.95 : 0.7);
            ctx.lineWidth = long ? 1.6 : 1;
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(pivot.x, pivot.y, arm + 3, from, from + (to - from) * 0.75);
        ctx.strokeStyle = tint(ink, 0.75);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pivot.x, pivot.y, arm + 3, from + (to - from) * 0.75, to);
        ctx.strokeStyle = tint(crimson, 0.95);
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.font = "bold 13px serif";
        ctx.textAlign = "center";
        ctx.fillStyle = tint(ink, 0.85);
        ctx.fillText("VU", pivot.x, f.y + f.height - 18);
        // The glass over the face: a sheen across its top.
        g = ctx.createLinearGradient(0, f.y, 0, f.y + f.height * 0.5);
        g.addColorStop(0, tint("#ffffff", 0.22));
        g.addColorStop(1, tint("#ffffff", 0));
        ctx.fillStyle = g;
        ctx.fillRect(f.x, f.y, f.width, f.height * 0.5);
        ctx.restore();
        faceShape(ctx);
        ctx.strokeStyle = tint(deep, 0.9);
        ctx.lineWidth = 2;
        ctx.stroke();
        faceShape(ctx);
        ctx.strokeStyle = tint(cream, 0.25);
        ctx.lineWidth = 0.8;
        ctx.stroke();

        // The pilot lamps' bezels, either end.
        for (const x of [p.x + 34, p.x + p.width - 34]) {
            ctx.beginPath();
            ctx.arc(x, p.y + p.height / 2, 7, 0, Math.PI * 2);
            ctx.fillStyle = tint(deep, 1);
            ctx.fill();
            ctx.strokeStyle = tint(cream, 0.3);
            ctx.lineWidth = 1;
            ctx.stroke();
        }
    }
    stillKey: [cream, amber]

    // A lamp lit in `c` at strength `k`: a glow round its bezel, its jewel.
    function lamp(ctx, x, y, c, k) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, 18);
        g.addColorStop(0, tint(c, 0.55 * k));
        g.addColorStop(1, tint(c, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - 18, y - 18, 36, 36);
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fillStyle = tint(c, 0.25 + 0.75 * k);
        ctx.fill();
    }

    draw: function (ctx) {
        const t = time, a = appear, p = plate, f = face;
        const mid = p.y + p.height / 2;

        // The needle eases toward the voice, as a damped coil does.
        osd.needle += ((thinking ? 0 : level) - osd.needle) * 0.12;
        const n = Math.min(osd.needle * 1.1, 1);
        ctx.save();
        faceShape(ctx);
        ctx.clip();
        // The peak lamp on the face flares past the red line.
        const peak = Math.max(0, (n - 0.75) / 0.25);
        if (peak > 0)
            lamp(ctx, f.x + f.width - 16, f.y + 14, red, peak * a);
        const tip = at(from + (to - from) * n, arm - 2);
        ctx.beginPath();
        ctx.moveTo(pivot.x, pivot.y);
        ctx.lineTo(tip.x, tip.y);
        ctx.strokeStyle = tint(deep, 0.95 * a);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();

        // The tape either side: amber bars mirrored about the middle,
        // newest at the meter, orange where it peaks.
        const step = 6, inner = f.width / 2 + 14;
        const count = Math.max(0, Math.floor((p.width / 2 - inner - 56) / step * a));
        for (const side of [-1, 1]) {
            for (let j = 0; j < count; j++) {
                const i0 = samples - 1 - j * 2;
                const s = thinking ? 0.12 + 0.1 * Math.sin(t * 4 - j * 0.45) : Math.max(voice(i0), voice(i0 - 1));
                const fade = 1 - 0.6 * j / Math.max(count, 1);
                const bh = 2 + 44 * s * fade;
                const x = p.x + p.width / 2 + side * (inner + j * step);
                ctx.fillStyle = tint(s > 0.8 ? orange : amber, 0.2 * fade * a);
                ctx.fillRect(x - 3, mid - bh / 2 - 2, 6, bh + 4);
                ctx.fillStyle = tint(s > 0.8 ? orange : amber, 0.9 * fade * a);
                ctx.fillRect(x - 1.5, mid - bh / 2, 3, bh);
            }
        }

        // The pilot lamps: red while it records, amber breathing while the
        // words are worked out.
        lamp(ctx, p.x + 34, mid, red, (thinking ? 0.1 : 0.85 + 0.15 * Math.sin(t * 2)) * a);
        lamp(ctx, p.x + p.width - 34, mid, amber, (thinking ? 0.75 + 0.25 * Math.sin(t * 3) : 0.1) * a);
    }
}
