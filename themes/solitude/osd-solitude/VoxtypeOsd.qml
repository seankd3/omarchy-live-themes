// Solitude's dictation popup: a pane of misted slate glass with stock
// Solitude's soft 6 px corners and its border, slate to mist, the overcast
// catching its top edge and mist gathering low in it. A still horizon runs
// across it, and the voice rises from it as a range of far hills in mist and
// paper light, newest at the right, drifting left as it ages and mirrored
// faintly below as in still water. One signal light at the left, the
// theme's only colour, glows with the voice. While the words are worked out
// the hills settle into a low range drifting slowly, a bank of mist rolls
// across the pane and the light breathes.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(540, 130)

    readonly property color deep: "#0c0e10"
    readonly property color raised: "#171b1e"
    readonly property color slate: "#798186"
    readonly property color mist: "#cacccc"
    readonly property color bright: "#a5aeb4"
    readonly property color paper: "#c9c2b4"
    readonly property color signal: "#de6145"

    readonly property real x0: 22
    readonly property real y0: 25
    readonly property real pw: box.width - 44
    readonly property real ph: box.height - 50
    readonly property real horizon: y0 + ph * 0.6
    readonly property real lx: x0 + 30
    readonly property real west: x0 + 58
    readonly property real east: x0 + pw - 26

    function pane(ctx, inset) {
        ctx.beginPath();
        ctx.roundedRect(x0 + inset, y0 + inset, pw - 2 * inset, ph - 2 * inset, 6 - inset, 6 - inset);
    }

    // The glass, its border and the light along its top hold still, so they
    // are painted once.
    still: function (ctx) {
        // The overcast casts only a low soft shadow beneath it.
        for (let k = 5; k > 0; k--) {
            const e = k * 2.4;
            ctx.beginPath();
            ctx.roundedRect(x0 - e, y0 - e + 6, pw + 2 * e, ph + 2 * e, 6 + e, 6 + e);
            ctx.fillStyle = tint(deep, 0.045);
            ctx.fill();
        }

        pane(ctx, 0);
        const glass = ctx.createLinearGradient(0, y0, 0, y0 + ph);
        glass.addColorStop(0, tint(raised, 0.94));
        glass.addColorStop(0.5, tint(background, 0.94));
        glass.addColorStop(1, tint(deep, 0.95));
        ctx.fillStyle = glass;
        ctx.fill();

        // Mist gathering low in the glass.
        pane(ctx, 0);
        const low = ctx.createLinearGradient(0, y0 + ph * 0.45, 0, y0 + ph);
        low.addColorStop(0, tint(mist, 0));
        low.addColorStop(1, tint(mist, 0.05));
        ctx.fillStyle = low;
        ctx.fill();

        pane(ctx, 0.5);
        const edge = ctx.createLinearGradient(x0, y0, x0 + ph, y0 + ph + pw * 0.2);
        edge.addColorStop(0, tint(slate, 0.7));
        edge.addColorStop(1, tint(mist, 0.55));
        ctx.strokeStyle = edge;
        ctx.lineWidth = 1;
        ctx.stroke();

        // The overcast catching its top edge.
        ctx.save();
        ctx.beginPath();
        ctx.rect(x0, y0, pw, 10);
        ctx.clip();
        pane(ctx, 1.5);
        const sheen = ctx.createLinearGradient(0, y0, 0, y0 + 10);
        sheen.addColorStop(0, tint(mist, 0.16));
        sheen.addColorStop(1, tint(mist, 0));
        ctx.strokeStyle = sheen;
        ctx.stroke();
        ctx.restore();
    }

    draw: function (ctx) {
        const t = time, a = appear;

        // Thinking: a bank of mist rolls slowly across the glass.
        if (thinking) {
            const drift = x0 + pw * (0.5 + 0.42 * Math.sin(t * 0.55));
            const bank = ctx.createRadialGradient(drift, horizon, 0, drift, horizon, 150);
            bank.addColorStop(0, tint(mist, 0.15 * a));
            bank.addColorStop(0.6, tint(slate, 0.06 * a));
            bank.addColorStop(1, tint(slate, 0));
            ctx.save();
            pane(ctx, 1);
            ctx.clip();
            ctx.globalCompositeOperation = "lighter";
            ctx.fillStyle = bank;
            ctx.fillRect(x0, y0, pw, ph);
            ctx.restore();
        }

        // The signal light: glowing with the voice, breathing while it thinks.
        const heat = thinking ? 0.45 + 0.25 * Math.sin(t * 1.3) : 0.4 + 0.6 * level;
        const glow = ctx.createRadialGradient(lx, horizon, 0, lx, horizon, 10 + 12 * heat);
        glow.addColorStop(0, tint(signal, 0.55 * heat * a));
        glow.addColorStop(0.4, tint(signal, 0.16 * heat * a));
        glow.addColorStop(1, tint(signal, 0));
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(lx, horizon, 10 + 12 * heat, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = tint(signal, (0.75 + 0.25 * heat) * a);
        ctx.beginPath();
        ctx.arc(lx, horizon, 3, 0, Math.PI * 2);
        ctx.fill();

        // The hills: n + 1 points from the newest sound at the right to the
        // oldest at the left, each the loudest of the frames it covers,
        // smoothed with its neighbours and sinking to the horizon at both
        // ends, so the range always closes.
        const n = 48, per = Math.floor(samples / n), span = (east - west) * (0.4 + 0.6 * a), step = span / n;
        const tall = horizon - y0 - 9;
        let raw = [];
        for (let j = 0; j <= n; j++) {
            let s = 0;
            if (thinking)
                s = 0.16 + 0.07 * Math.sin(j * 0.23 + t * 0.6) + 0.04 * Math.sin(j * 0.57 - t * 0.35);
            else
                for (let k = 0; k < per; k++) s = Math.max(s, voice(samples - 1 - j * per - k));
            raw.push(s);
        }
        let hill = [];
        for (let j = 0; j <= n; j++) {
            const s = (raw[Math.max(j - 1, 0)] + 2 * raw[j] + raw[Math.min(j + 1, n)]) / 4;
            hill.push((1 + (tall - 1) * Math.min(1, s * 1.2)) * Math.pow(Math.sin(Math.PI * j / n), 0.7));
        }
        const mid = (west + east) / 2;
        const at = j => mid + span / 2 - j * step;
        const ridge = (scale) => {
            ctx.moveTo(at(0), horizon);
            for (let j = 1; j <= n; j++) {
                const xm = (at(j - 1) + at(j)) / 2, ym = horizon - scale * (hill[j - 1] + hill[j]) / 2;
                ctx.quadraticCurveTo(at(j - 1), horizon - scale * hill[j - 1], xm, ym);
            }
            ctx.lineTo(at(n), horizon);
        };

        // Their reflection in the still water below.
        ctx.beginPath();
        ridge(-0.4);
        ctx.closePath();
        const under = ctx.createLinearGradient(0, horizon, 0, horizon + tall * 0.4);
        under.addColorStop(0, tint(slate, 0.3 * a));
        under.addColorStop(1, tint(slate, 0));
        ctx.fillStyle = under;
        ctx.fill();

        ctx.beginPath();
        ridge(1);
        ctx.closePath();
        const body = ctx.createLinearGradient(0, horizon - tall, 0, horizon);
        body.addColorStop(0, tint(paper, 0.7 * a));
        body.addColorStop(0.45, tint(mist, 0.32 * a));
        body.addColorStop(1, tint(slate, 0.14 * a));
        ctx.fillStyle = body;
        ctx.fill();
        ctx.beginPath();
        ridge(1);
        light(ctx, thinking ? bright : mist, 1, 0.6 * a);

        // The still horizon, fading out to either end.
        const line = ctx.createLinearGradient(west - 12, 0, east + 12, 0);
        line.addColorStop(0, tint(mist, 0));
        line.addColorStop(0.5, tint(mist, 0.34 * a));
        line.addColorStop(1, tint(mist, 0));
        ctx.beginPath();
        ctx.moveTo(west - 12, horizon);
        ctx.lineTo(east + 12, horizon);
        ctx.strokeStyle = line;
        ctx.lineWidth = 1;
        ctx.stroke();
    }
}
