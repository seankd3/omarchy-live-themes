// Matte Black's dictation popup: a chamfered slab of smoked glass, milled
// like the windows' machined panels and registered at its corners by the
// same titanium brackets. On the left a status jewel; on the right a studio
// meter of tactile LEDs, unlit ones dark in their sockets. While recording
// the jewel burns amber in a ring that opens with the voice, and the meter
// scrolls the voice in from the right, each column lit out from its middle
// to how loud it was, the loudest segments running hot. While the words are
// worked out the meter goes dark, one soft light glides slowly along its
// middle row, and a titanium arc circles the jewel.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(560, 120)

    readonly property color steel: "#cfd0d4"
    // Matte Black's safety yellow (bright_green), where the meter runs hot.
    readonly property color hot: "#ffc107"

    readonly property int cols: 31
    readonly property int rows: 9
    readonly property real pitch: 13
    readonly property real segW: 8
    readonly property real segH: 4
    readonly property real gap: 2.5

    readonly property real slabW: 520
    readonly property real slabH: 80
    readonly property real slabX: (box.width - slabW) / 2
    readonly property real slabY: (box.height - slabH) / 2
    readonly property real cy: box.height / 2
    readonly property real jewelX: slabX + 40
    readonly property real fieldX: slabX + slabW - 18 - cols * pitch

    function chamfered(ctx, x, y, w, h, c) {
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

    // Segment r of column j, its rect.
    function segment(j, r) {
        const top = cy - (rows * segH + (rows - 1) * gap) / 2;
        return [fieldX + j * pitch + (pitch - segW) / 2, top + r * (segH + gap), segW, segH];
    }

    still: function (ctx) {
        const x = slabX, y = slabY, w = slabW, h = slabH, c = 10;
        // Smoked glass, lit from above: the backdrop faintly through it.
        chamfered(ctx, x, y, w, h, c);
        const body = ctx.createLinearGradient(0, y, 0, y + h);
        body.addColorStop(0, tint(Qt.lighter(background, 1.7), 0.84));
        body.addColorStop(0.45, tint(background, 0.86));
        body.addColorStop(1, tint(Qt.darker(background, 1.4), 0.92));
        ctx.fillStyle = body;
        ctx.fill();
        // The milled bevel: titanium on the top and left, facing the light,
        // graphite on the far side.
        ctx.beginPath();
        ctx.moveTo(x + 0.5, y + h - c);
        ctx.lineTo(x + 0.5, y + c);
        ctx.lineTo(x + c, y + 0.5);
        ctx.lineTo(x + w - c, y + 0.5);
        ctx.strokeStyle = tint(steel, 0.42);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + w - c, y + 0.5);
        ctx.lineTo(x + w - 0.5, y + c);
        ctx.lineTo(x + w - 0.5, y + h - c);
        ctx.lineTo(x + w - c, y + h - 0.5);
        ctx.lineTo(x + c, y + h - 0.5);
        ctx.lineTo(x + 0.5, y + h - c);
        ctx.strokeStyle = tint(steel, 0.1);
        ctx.stroke();
        chamfered(ctx, x + 2, y + 2, w - 4, h - 4, c - 1);
        ctx.strokeStyle = tint("#000000", 0.5);
        ctx.stroke();

        // Titanium brackets at the corners, as on the window in hand.
        ctx.strokeStyle = tint(steel, 0.55);
        ctx.lineWidth = 1;
        for (const [bx, by, sx, sy] of [[x - 6, y - 6, 1, 1], [x + w + 6, y - 6, -1, 1], [x - 6, y + h + 6, 1, -1], [x + w + 6, y + h + 6, -1, -1]]) {
            ctx.beginPath();
            ctx.moveTo(bx + sx * 14, by + 0.5 * sy);
            ctx.lineTo(bx + 0.5 * sx, by + 0.5 * sy);
            ctx.lineTo(bx + 0.5 * sx, by + sy * 14);
            ctx.stroke();
        }

        // The jewel's socket: a recessed ring.
        ctx.beginPath();
        ctx.arc(jewelX, cy, 15, 0, Math.PI * 2);
        ctx.fillStyle = tint("#000000", 0.45);
        ctx.fill();
        ctx.strokeStyle = tint(steel, 0.16);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(jewelX, cy, 5, 0, Math.PI * 2);
        ctx.fillStyle = tint(accent, 0.14);
        ctx.fill();

        // A milled groove between the jewel and the meter.
        ctx.fillStyle = tint("#000000", 0.55);
        ctx.fillRect(slabX + 74, y + 14, 1, h - 28);
        ctx.fillStyle = tint(steel, 0.08);
        ctx.fillRect(slabX + 75, y + 14, 1, h - 28);

        // The meter's well, and every LED dark in its socket.
        const top = segment(0, 0)[1], bottom = segment(0, rows - 1)[1] + segH;
        ctx.fillStyle = tint("#000000", 0.38);
        ctx.fillRect(fieldX - 6, top - 6, cols * pitch + 12, bottom - top + 12);
        ctx.fillStyle = tint(steel, 0.07);
        ctx.fillRect(fieldX - 6, bottom + 6, cols * pitch + 12, 1);
        ctx.fillStyle = tint(foreground, 0.07);
        for (let j = 0; j < cols; j++)
            for (let r = 0; r < rows; r++) {
                const s = segment(j, r);
                ctx.fillRect(s[0], s[1], s[2], s[3]);
            }
    }

    // One LED lit at `lit` (0 to 1) in `color`: its glow, then the die.
    function led(ctx, j, r, color, lit) {
        if (lit <= 0.02)
            return;
        const s = segment(j, r);
        ctx.fillStyle = tint(color, 0.22 * lit);
        ctx.fillRect(s[0] - 2, s[1] - 2, s[2] + 4, s[3] + 4);
        ctx.fillStyle = tint(color, lit);
        ctx.fillRect(s[0], s[1], s[2], s[3]);
    }

    draw: function (ctx) {
        const t = time, a = appear, tau = Math.PI * 2, mid = (rows - 1) / 2;
        ctx.globalCompositeOperation = "lighter";

        if (thinking) {
            // One soft light gliding along the middle row, the rows either
            // side catching a little of it.
            const head = (cols - 1) * (0.5 - 0.5 * Math.cos(t * 1.4));
            for (let j = 0; j < cols; j++) {
                const g = Math.exp(-Math.pow((j - head) / 2.2, 2)) * a;
                led(ctx, j, mid, accent, 0.12 + 0.88 * g);
                led(ctx, j, mid - 1, steel, 0.32 * g);
                led(ctx, j, mid + 1, steel, 0.32 * g);
            }
            // The jewel at rest, a titanium arc circling it.
            ctx.beginPath();
            ctx.arc(jewelX, cy, 4, 0, tau);
            ctx.fillStyle = tint(accent, 0.35 + 0.2 * Math.sin(t * 2.2));
            ctx.fill();
            ctx.beginPath();
            ctx.arc(jewelX, cy, 11, t * 2.4, t * 2.4 + tau * 0.3);
            light(ctx, steel, 1.4, 0.8 * a);
        } else {
            // Newest at the right, three frames a column, each lit out from
            // its middle row to how loud it was.
            for (let j = 0; j < cols; j++) {
                const k = cols - 1 - j;
                if (k > cols * a) continue;
                const i = samples - 1 - k * 3;
                const s = Math.max(voice(i), voice(i - 1), voice(i - 2));
                const reach = s * (mid + 0.6), fade = 1 - 0.45 * k / cols;
                for (let r = 0; r < rows; r++) {
                    const d = Math.abs(r - mid);
                    const lit = d === 0 ? Math.max(0.2, Math.min(1, reach + 0.4)) : Math.min(1, Math.max(0, reach - d + 1));
                    led(ctx, j, r, d >= mid - 0.5 ? hot : accent, lit * fade * a);
                }
            }
            // The jewel burns with the voice, in a ring that opens with it.
            ctx.beginPath();
            ctx.arc(jewelX, cy, 4.5, 0, tau);
            ctx.fillStyle = tint(Qt.lighter(accent, 1.15), (0.75 + 0.25 * level) * a);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(jewelX, cy, 10, 0, tau);
            ctx.fillStyle = tint(accent, (0.08 + 0.22 * level) * a);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(jewelX, cy, 11, -Math.PI / 2, -Math.PI / 2 + tau * (0.15 + 0.85 * level));
            light(ctx, accent, 1.4, 0.9 * a);
        }
        ctx.globalCompositeOperation = "source-over";
    }
}
