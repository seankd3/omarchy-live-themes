// Lumon's dictation popup: a Macrodata Refinement terminal in a bezel of dark
// corridor glass. Its screen carries the company's globe and a header, a
// field of numbers, and five bins below. While it records, the voice of the
// last half second runs out from the middle of the field, newest at the
// centre: the numbers it reaches swell toward ice, and loud speech makes the
// scary ones shiver. The bins fill left to right as a level meter. While the
// words are worked out the field falls calm, the globe turns faster, and the
// refiner's brackets sweep across it, the numbers under them lifting into the
// light and the bin beneath them filling as it passes.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(600, 150)

    readonly property color ice: "#d1eef8"
    readonly property color glassTop: "#1b2d40"
    readonly property color glassFoot: "#0b1216"
    readonly property color tube: "#081419"
    readonly property rect pane: Qt.rect(14, 18, box.width - 28, box.height - 36)
    readonly property rect screen: Qt.rect(pane.x + 10, pane.y + 10, pane.width - 20, pane.height - 20)
    readonly property int columns: 33
    readonly property real pitch: 16
    readonly property var rowsAt: [screen.y + 33, screen.y + 47, screen.y + 61]
    readonly property real binTop: screen.y + 70
    readonly property real binHeight: 15
    readonly property real binGap: 10
    readonly property real binWidth: (screen.width - 24 - 4 * binGap) / 5
    property real meter: 0

    function rounded(ctx, r, radius) {
        ctx.beginPath();
        ctx.roundedRect(r.x, r.y, r.width, r.height, radius, radius);
    }

    function binX(k) {
        return screen.x + 12 + k * (binWidth + binGap);
    }

    function hash(n) {
        const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
        return x - Math.floor(x);
    }

    // What holds still: the bezel lit from the ceiling, the tube with its
    // phosphor rows, the header's rule and lettering, and the bins' outlines.
    still: function (ctx) {
        const p = pane, s = screen;
        let g = ctx.createLinearGradient(0, p.y, 0, p.y + p.height);
        g.addColorStop(0, tint(glassTop, 0.96));
        g.addColorStop(1, tint(glassFoot, 0.97));
        ctx.save();
        ctx.shadowColor = tint("#000000", 0.55);
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 3;
        rounded(ctx, p, 12);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.restore();
        g = ctx.createLinearGradient(0, p.y, 0, p.y + p.height);
        g.addColorStop(0, tint(ice, 0.5));
        g.addColorStop(0.45, tint(ice, 0.08));
        g.addColorStop(1, tint("#000000", 0.6));
        rounded(ctx, Qt.rect(p.x + 0.5, p.y + 0.5, p.width - 1, p.height - 1), 11.5);
        ctx.strokeStyle = g;
        ctx.lineWidth = 1;
        ctx.stroke();

        // The tube, sunk into the bezel, its phosphor glowing faintly from
        // the middle, with rows every 3 px.
        rounded(ctx, s, 6);
        ctx.fillStyle = tint(tube, 1);
        ctx.fill();
        ctx.save();
        rounded(ctx, s, 6);
        ctx.clip();
        g = ctx.createRadialGradient(s.x + s.width / 2, s.y + s.height * 0.55, 10, s.x + s.width / 2, s.y + s.height * 0.55, s.width * 0.55);
        g.addColorStop(0, tint(accent, 0.13));
        g.addColorStop(1, tint(accent, 0));
        ctx.fillStyle = g;
        ctx.fillRect(s.x, s.y, s.width, s.height);
        ctx.fillStyle = tint("#000000", 0.22);
        for (let y = s.y + 1; y < s.y + s.height; y += 3)
            ctx.fillRect(s.x, y, s.width, 1);
        ctx.restore();
        rounded(ctx, Qt.rect(s.x - 0.5, s.y - 0.5, s.width + 1, s.height + 1), 6.5);
        ctx.strokeStyle = tint("#000000", 0.7);
        ctx.stroke();
        rounded(ctx, Qt.rect(s.x - 1.5, s.y - 1.5, s.width + 3, s.height + 3), 7.5);
        ctx.strokeStyle = tint(ice, 0.12);
        ctx.stroke();

        // The header: the department's name beside the globe, over a rule.
        ctx.font = "500 8px 'JetBrainsMono Nerd Font', monospace";
        ctx.textBaseline = "middle";
        ctx.fillStyle = tint(accent, 0.75);
        ctx.fillText("M A C R O D A T A   R E F I N E M E N T", s.x + 30, s.y + 11);
        ctx.fillStyle = tint(accent, 0.3);
        ctx.fillRect(s.x + 8, s.y + 20, s.width - 16, 1);

        // The bins, numbered.
        for (let k = 0; k < 5; k++) {
            const x = binX(k);
            ctx.strokeStyle = tint(accent, 0.45);
            ctx.strokeRect(x + 0.5, binTop + 0.5, binWidth - 1, binHeight - 1);
            ctx.fillStyle = tint(accent, 0.8);
            ctx.fillText("0" + (k + 1), x + 5, binTop + binHeight / 2 + 0.5);
        }
    }
    stillKey: [accent, ice]

    // The company's globe at (x, y), radius r, turned `turn`: a ring, its
    // latitudes, and two meridians whose width swings as it turns.
    function globe(ctx, x, y, r, turn, k) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        light(ctx, ice, 1, k);
        ctx.beginPath();
        for (const f of [-0.5, 0, 0.5]) {
            const half = Math.sqrt(1 - f * f) * r;
            ctx.moveTo(x - half, y + f * r);
            ctx.lineTo(x + half, y + f * r);
        }
        for (const off of [0, Math.PI / 2]) {
            const w = Math.abs(Math.cos(turn + off)) * r;
            ctx.ellipse(x - w, y - r, 2 * w, 2 * r);
        }
        ctx.strokeStyle = tint(accent, 0.75 * k);
        ctx.lineWidth = 0.8;
        ctx.stroke();
    }

    // The refiner's brackets round `r`.
    function brackets(ctx, r, k) {
        const l = 6;
        ctx.beginPath();
        for (const [x, y, dx, dy] of [[r.x, r.y, 1, 1], [r.x + r.width, r.y, -1, 1], [r.x, r.y + r.height, 1, -1], [r.x + r.width, r.y + r.height, -1, -1]]) {
            ctx.moveTo(x + dx * l, y);
            ctx.lineTo(x, y);
            ctx.lineTo(x, y + dy * l);
        }
        light(ctx, ice, 1.2, k);
    }

    draw: function (ctx) {
        const t = time, a = appear, s = screen;
        const tau = Math.PI * 2;
        const mid = s.x + s.width / 2;

        globe(ctx, s.x + 16, s.y + 11, 6, t * (thinking ? 2.2 : 0.5), (0.75 + 0.25 * level) * a);

        // The state, right of the header: a lamp that follows the voice while
        // it records and breathes slowly while the words are worked out.
        const lampK = thinking ? 0.45 + 0.35 * Math.sin(t * 2.4) : 0.55 + 0.45 * level;
        const lx = s.x + s.width - 92, ly = s.y + 11;
        const halo = ctx.createRadialGradient(lx, ly, 0, lx, ly, 9);
        halo.addColorStop(0, tint(ice, 0.5 * lampK * a));
        halo.addColorStop(1, tint(ice, 0));
        ctx.fillStyle = halo;
        ctx.fillRect(lx - 9, ly - 9, 18, 18);
        ctx.beginPath();
        ctx.arc(lx, ly, 2.2, 0, tau);
        ctx.fillStyle = tint(ice, (0.3 + 0.7 * lampK) * a);
        ctx.fill();
        ctx.font = "500 8px 'JetBrainsMono Nerd Font', monospace";
        ctx.textBaseline = "middle";
        ctx.fillStyle = tint(thinking ? accent : ice, 0.85 * a);
        ctx.fillText(thinking ? "S O R T I N G" : "R E F I N I N G", lx + 8, ly + 0.5);

        // The field: column c is the voice |c - middle| steps back, three
        // frames a step, so the newest is at the centre and it runs outward.
        // The brackets cross it in 3 s and rest a moment at its end.
        const x0 = mid - (columns - 1) / 2 * pitch;
        const pass = Math.min((t / 3.4) % 1 * 1.15, 1);
        const lens = x0 + pass * (columns - 1) * pitch;
        const lensBox = Qt.rect(lens - 24, rowsAt[0] - 8, 48, rowsAt[2] - rowsAt[0] + 15);
        ctx.textAlign = "center";
        for (let c = 0; c < columns; c++) {
            const x = x0 + c * pitch;
            const back = Math.abs(c - (columns - 1) / 2);
            const v = thinking ? 0 : Math.max(voice(samples - 1 - back * 3), voice(samples - 2 - back * 3));
            const under = thinking ? Math.exp(-Math.pow((x - lens) / 18, 2)) : 0;
            for (let r = 0; r < 3; r++) {
                const seed = hash(c * 7 + r * 31);
                const scary = seed > 0.86;
                const shiver = v > 0.5 ? (v - 0.5) * (scary ? 4 : 1.5) : 0;
                const bob = Math.sin(t * (thinking ? 0.7 : 1.1) + seed * tau) * 1.2 + Math.sin(t * 23 + seed * 50) * 1.5 * shiver - under * 3;
                const swell = Math.max(v * (scary ? 1.4 : 1), under);
                const size = Math.round(10 + 5 * swell);
                ctx.font = "500 " + size + "px 'JetBrainsMono Nerd Font', monospace";
                ctx.fillStyle = tint(swell > 0.45 ? ice : accent, (0.32 + 0.6 * Math.min(swell * 1.4, 1)) * a * (1 - back / (columns * 0.9)));
                ctx.fillText(String(Math.floor(hash(c * 13 + r * 5 + Math.floor(t / 7 + seed)) * 10)), x, rowsAt[r] + bob);
            }
        }
        ctx.textAlign = "start";
        if (thinking)
            brackets(ctx, lensBox, 0.9 * a);

        // The bins: a level meter while it records; while the words are
        // worked out, each fills as the brackets pass over it.
        osd.meter += ((thinking ? 0 : level) - osd.meter) * 0.2;
        for (let k = 0; k < 5; k++) {
            const x = binX(k);
            const f = Math.min(Math.max(thinking ? pass * 5 - k : osd.meter * 6 - k, 0), 1);
            if (f <= 0)
                continue;
            const w = (binWidth - 28) * f;
            ctx.fillStyle = tint(accent, 0.18 * a);
            ctx.fillRect(x + 22, binTop + 3, w, binHeight - 6);
            ctx.fillStyle = tint(f >= 1 ? ice : accent, 0.85 * a);
            ctx.fillRect(x + 22, binTop + 5, w, binHeight - 10);
        }
    }
}
