// Anduril Bluechip's dictation popup: an avionics bezel of smoked glass, its
// four corners cut at 45 degrees, tungsten light along its top edge and
// cobalt reticle ticks bracketing its corners. At its left a scope; across
// the rest a graduated tape. The voice runs along the tape as crisp cobalt
// bars mirrored about its rule, the newest in the middle and older ones
// outward, their tips burning tungsten when loud, while a range ring in the
// scope swells with it. While the words are worked out the bars settle low,
// a radar sweep turns calmly in the scope, and a transponder pulse runs out
// along the tape with each turn. No text, no readouts.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(560, 128)

    readonly property color tungsten: "#d6d4cd"

    readonly property real x0: 20
    readonly property real y0: 24
    readonly property real pw: box.width - 2 * x0
    readonly property real ph: box.height - 2 * y0
    readonly property real cut: 12
    readonly property real cy: y0 + ph / 2
    // The scope.
    readonly property real sx: x0 + 42
    readonly property real sr: 25
    // The tape: n bars either side of its middle, `pitch` apart.
    readonly property real tx: (sx + sr + 18 + x0 + pw - 22) / 2
    readonly property int n: 31
    readonly property real pitch: 6
    readonly property real tall: ph / 2 - 10

    function bezel(ctx, inset) {
        const x = x0 + inset, y = y0 + inset, w = pw - 2 * inset, h = ph - 2 * inset, c = cut - inset * 0.41;
        ctx.beginPath();
        ctx.moveTo(x + c, y);
        ctx.lineTo(x + w - c, y);
        ctx.lineTo(x + w, y + c);
        ctx.lineTo(x + w, y + h - c);
        ctx.lineTo(x + w - c, y + h);
        ctx.lineTo(x + c, y + h);
        ctx.lineTo(x, y + h - c);
        ctx.lineTo(x, y + c);
        ctx.closePath();
    }

    // The bezel, its edge light and reticle, the scope's rings and the tape's
    // graduations hold still, so they are painted once.
    still: function (ctx) {
        // A crisp shadow cast down, away from the light.
        ctx.save();
        ctx.translate(0, 4);
        bezel(ctx, -1);
        ctx.fillStyle = tint("#000000", 0.28);
        ctx.fill();
        ctx.restore();

        bezel(ctx, 0);
        const glass = ctx.createLinearGradient(0, y0, 0, y0 + ph);
        glass.addColorStop(0, tint("#1a1c1e", 0.9));
        glass.addColorStop(0.5, tint(background, 0.9));
        glass.addColorStop(1, tint(background, 0.94));
        ctx.fillStyle = glass;
        ctx.fill();
        bezel(ctx, 0.5);
        ctx.strokeStyle = tint(tungsten, 0.16);
        ctx.lineWidth = 1;
        ctx.stroke();

        // The tungsten edge light along the top, brightest just left of the
        // middle, where the light comes from.
        const edge = ctx.createLinearGradient(x0, 0, x0 + pw, 0);
        edge.addColorStop(0, tint(tungsten, 0.05));
        edge.addColorStop(0.4, tint(tungsten, 0.9));
        edge.addColorStop(1, tint(tungsten, 0.08));
        ctx.beginPath();
        ctx.moveTo(x0 + cut, y0 + 0.5);
        ctx.lineTo(x0 + pw - cut, y0 + 0.5);
        ctx.strokeStyle = edge;
        ctx.stroke();

        // Cobalt reticle ticks, 5 px out from each cut corner, along its edges.
        ctx.strokeStyle = tint(accent, 0.85);
        ctx.lineWidth = 1.5;
        ctx.lineCap = "butt";
        for (const sxn of [-1, 1]) {
            for (const syn of [-1, 1]) {
                const cx = x0 + pw / 2 + sxn * (pw / 2 + 5), cyy = cy + syn * (ph / 2 + 5);
                ctx.beginPath();
                ctx.moveTo(cx - sxn * 14, cyy);
                ctx.lineTo(cx - sxn * 3, cyy);
                ctx.moveTo(cx, cyy - syn * 3);
                ctx.lineTo(cx, cyy - syn * 14);
                ctx.stroke();
            }
        }

        // The scope: two range rings, a crosshair, a divider to the tape.
        ctx.lineWidth = 1;
        ctx.strokeStyle = tint(tungsten, 0.22);
        ctx.beginPath();
        ctx.arc(sx, cy, sr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = tint(tungsten, 0.1);
        ctx.beginPath();
        ctx.arc(sx, cy, sr * 0.55, 0, Math.PI * 2);
        ctx.moveTo(sx - sr, cy + 0.5);
        ctx.lineTo(sx + sr, cy + 0.5);
        ctx.moveTo(sx + 0.5, cy - sr);
        ctx.lineTo(sx + 0.5, cy + sr);
        ctx.stroke();
        ctx.strokeStyle = tint(tungsten, 0.12);
        ctx.beginPath();
        ctx.moveTo(sx + sr + 10.5, y0 + 12);
        ctx.lineTo(sx + sr + 10.5, y0 + ph - 12);
        ctx.stroke();

        // The tape's graduations under it: a tick each bar, taller every
        // fifth, from its middle out.
        for (let i = -n; i <= n; i++) {
            const x = Math.round(tx + i * pitch) + 0.5, major = i % 5 === 0;
            ctx.strokeStyle = tint(tungsten, major ? 0.3 : 0.14);
            ctx.beginPath();
            ctx.moveTo(x, y0 + ph - 6);
            ctx.lineTo(x, y0 + ph - (major ? 11 : 8));
            ctx.stroke();
        }
    }

    draw: function (ctx) {
        const t = time, a = appear;
        // One turn of the sweep each 2.4 s, starting at the top.
        const turn = (t / 2.4) % 1;

        // The bars: each the loudest of the frames it covers; while the words
        // are worked out, a low level with a pulse running outward each turn.
        const per = Math.floor(samples / (n + 1));
        const reach = n * (0.3 + 0.7 * a);
        for (let k = 0; k <= reach; k++) {
            let s;
            if (thinking) {
                const front = turn * (n + 8) - k;
                s = 0.06 + 0.2 * Math.exp(-front * front / 6);
            } else {
                s = 0;
                for (let j = 0; j < per; j++) s = Math.max(s, voice(samples - 1 - k * per - j));
                s = Math.min(1, s * 1.25);
            }
            const h = Math.max(1, Math.round(tall * s));
            for (const side of k === 0 ? [0] : [-1, 1]) {
                const x = Math.round(tx + side * k * pitch) - 1;
                ctx.fillStyle = tint(accent, (0.45 + 0.55 * s) * a);
                ctx.fillRect(x, cy - h, 2, 2 * h);
                // A loud bar's tips burn tungsten.
                if (s > 0.55) {
                    ctx.fillStyle = tint(tungsten, Math.min(1, (s - 0.55) * 3) * a);
                    ctx.fillRect(x, cy - h, 2, 2);
                    ctx.fillRect(x, cy + h - 2, 2, 2);
                }
            }
        }

        if (thinking) {
            // The sweep: a fan of fading cobalt behind a crisp leading line.
            const lead = -Math.PI / 2 + turn * Math.PI * 2;
            for (let w = 0; w < 12; w++) {
                ctx.beginPath();
                ctx.moveTo(sx, cy);
                ctx.arc(sx, cy, sr - 1, lead - (w + 1) * 0.07, lead - w * 0.07);
                ctx.closePath();
                ctx.fillStyle = tint(accent, 0.34 * Math.pow(1 - w / 12, 1.5) * a);
                ctx.fill();
            }
            ctx.beginPath();
            ctx.moveTo(sx, cy);
            ctx.lineTo(sx + Math.cos(lead) * (sr - 1), cy + Math.sin(lead) * (sr - 1));
            light(ctx, accent, 1.2, a);
        } else {
            // A range ring that swells with the voice, and a fixed contact
            // at the scope's middle.
            ctx.beginPath();
            ctx.arc(sx, cy, 6 + (sr - 8) * level, 0, Math.PI * 2);
            ctx.strokeStyle = tint(accent, (0.5 + 0.5 * level) * a);
            ctx.lineWidth = 1.5;
            ctx.stroke();
        }
        ctx.fillStyle = tint(thinking ? tungsten : accent, a);
        ctx.fillRect(sx - 2, cy - 2, 4, 4);
    }
}
