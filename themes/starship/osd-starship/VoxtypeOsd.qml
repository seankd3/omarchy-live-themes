// Starship's dictation popup: a flight-telemetry instrument behind glass in a
// machined stainless bezel. The voice burns along its timeline as a plume,
// Raptor orange where it cools on the left, amber and then white-hot at the
// newest on the right, under a cursor that glows as you speak. While the words
// are worked out the timeline shows the mission's events, as the launch
// webcasts do, and a burn runs along it lighting each one it passes, again
// and again.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(600, 150)

    readonly property color raptor: "#ff6a3d"
    readonly property color whiteHot: "#ffe6c4"
    readonly property color steel: "#8e8e93"
    readonly property color steelLit: "#e5e5ea"
    readonly property color steelShade: "#3a3a3c"
    readonly property rect pane: Qt.rect(24, 22, box.width - 48, box.height - 44)
    // The timeline across the pane, its ends inset, and the events on it.
    readonly property real line: pane.y + pane.height / 2
    readonly property real x0: pane.x + 28
    readonly property real x1: pane.x + pane.width - 40
    readonly property int events: 7

    function eventX(k) {
        return x0 + (x1 - x0) * k / (events - 1);
    }

    // The bezel, brushed stainless lit from above, a dark groove inside it,
    // the glass, and the timeline's ticks: every 12 px, taller every 60.
    still: function (ctx) {
        const p = pane;
        ctx.beginPath();
        ctx.roundedRect(p.x, p.y, p.width, p.height, 6, 6);
        ctx.fillStyle = tint(background, 0.93);
        ctx.fill();
        let rim = ctx.createLinearGradient(0, p.y, 0, p.y + p.height);
        rim.addColorStop(0, tint(steelLit, 0.75));
        rim.addColorStop(0.35, tint(steel, 0.45));
        rim.addColorStop(1, tint(steelShade, 0.8));
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = rim;
        ctx.stroke();
        ctx.beginPath();
        ctx.roundedRect(p.x + 2, p.y + 2, p.width - 4, p.height - 4, 4.5, 4.5);
        ctx.lineWidth = 1;
        ctx.strokeStyle = tint("#000000", 0.45);
        ctx.stroke();

        ctx.lineWidth = 1;
        ctx.strokeStyle = tint(steel, 0.32);
        ctx.beginPath();
        for (let x = x0, k = 0; x <= x1 + 0.5; x += 12, k++) {
            const h = k % 5 === 0 ? 5 : 2;
            ctx.moveTo(Math.round(x) + 0.5, line + 14);
            ctx.lineTo(Math.round(x) + 0.5, line + 14 + h);
        }
        ctx.moveTo(x0, line + 14.5);
        ctx.lineTo(x1, line + 14.5);
        ctx.stroke();
    }

    draw: function (ctx) {
        const p = pane, t = time, a = appear, v = level;
        ctx.save();
        ctx.beginPath();
        ctx.roundedRect(p.x + 2, p.y + 2, p.width - 4, p.height - 4, 4.5, 4.5);
        ctx.clip();
        if (thinking) timeline(ctx, t, a);
        else plume(ctx, t, a, v);
        ctx.restore();
    }

    // The voice as a plume along the timeline, mirrored about it: x is how
    // long ago, the newest at the right under the cursor.
    function plume(ctx, t, a, v) {
        const n = 120, span = (x1 - x0) * a, top = [];
        for (let i = 0; i <= n; i++) {
            const f = i / n;
            const s = voice(Math.floor(f * (samples - 1)));
            top.push([x0 + span * f, 1.5 + 36 * s * (0.75 + 0.25 * Math.sin(i * 0.9 + t * 9))]);
        }
        let ink = ctx.createLinearGradient(x0, 0, x0 + span, 0);
        ink.addColorStop(0, tint(raptor, 0));
        ink.addColorStop(0.45, tint(raptor, 0.7 * a));
        ink.addColorStop(0.85, tint(accent, 0.9 * a));
        ink.addColorStop(1, tint(whiteHot, a));

        ctx.beginPath();
        top.forEach(([x, h], i) => i === 0 ? ctx.moveTo(x, line - h) : ctx.lineTo(x, line - h));
        for (let i = n; i >= 0; i--) ctx.lineTo(top[i][0], line + top[i][1]);
        ctx.closePath();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = ink;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
        for (const side of [-1, 1]) {
            ctx.beginPath();
            top.forEach(([x, h], i) => i === 0 ? ctx.moveTo(x, line + side * h) : ctx.lineTo(x, line + side * h));
            light(ctx, ink, 1.2, side < 0 ? 1 : 0.55);
        }

        // The cursor at now, and the heat at it, swelling with the voice.
        const cx = x0 + span;
        let g = ctx.createRadialGradient(cx, line, 0, cx, line, 28 + 34 * v);
        g.addColorStop(0, tint(accent, (0.22 + 0.4 * v) * a));
        g.addColorStop(1, tint(raptor, 0));
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = g;
        ctx.fillRect(cx - 80, pane.y, 160, pane.height);
        ctx.globalCompositeOperation = "source-over";
        ctx.beginPath();
        ctx.moveTo(cx + 0.5, line - 34);
        ctx.lineTo(cx + 0.5, line + 20);
        light(ctx, accent, 1.2, 0.8 * a);
        ctx.beginPath();
        ctx.arc(cx, line, 2.5 + 1.5 * v, 0, Math.PI * 2);
        ctx.fillStyle = tint(whiteHot, a);
        ctx.fill();
    }

    // The mission's events on the timeline, and a burn running along it in
    // 2.4 s, lighting each it passes; it fades at the end and runs again.
    function timeline(ctx, t, a) {
        const f = (t / 2.4) % 1, run = Math.min(f / 0.85, 1), fade = 1 - Math.max(0, (f - 0.85) / 0.15);
        const bx = x0 + (x1 - x0) * run;
        ctx.beginPath();
        ctx.moveTo(x0, line);
        ctx.lineTo(x1, line);
        light(ctx, steel, 1, 0.55 * a);
        let burn = ctx.createLinearGradient(x0, 0, bx, 0);
        burn.addColorStop(0, tint(raptor, 0.5 * a * fade));
        burn.addColorStop(1, tint(accent, a * fade));
        ctx.beginPath();
        ctx.moveTo(x0, line);
        ctx.lineTo(bx, line);
        light(ctx, burn, 2, 1);
        for (let k = 0; k < events; k++) {
            const x = eventX(k), lit = x <= bx + 0.5;
            ctx.beginPath();
            ctx.arc(x, line, 5, 0, Math.PI * 2);
            ctx.fillStyle = tint(background, a);
            ctx.fill();
            ctx.lineWidth = 1.4;
            ctx.strokeStyle = lit ? tint(accent, a * fade) : tint(steel, 0.8 * a);
            ctx.stroke();
            if (lit) {
                ctx.beginPath();
                ctx.arc(x, line, 2.2, 0, Math.PI * 2);
                ctx.fillStyle = tint(accent, a * fade);
                ctx.fill();
            }
        }
        ctx.beginPath();
        ctx.arc(bx, line, 3, 0, Math.PI * 2);
        ctx.fillStyle = tint(whiteHot, a * fade);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(bx, line, 8, 0, Math.PI * 2);
        light(ctx, accent, 1, 0.45 * a * fade);
    }
}
