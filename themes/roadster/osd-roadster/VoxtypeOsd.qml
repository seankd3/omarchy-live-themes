// Roadster's dictation popup: the backdrop's lock frame round a pane of
// smoked glass holding a fluorescent display's row of thin red cells, as on
// an eighties dash, every cell faintly there when unlit. The voice lights the
// cells out from the middle as a level meter, white-hot at its peak, with a
// white mark held at the loudest; while the words are worked out a single red
// light sweeps from end to end and back, trailing, and the frame closes in.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(620, 140)

    readonly property int segments: 31

    draw: function (ctx) {
        const t = time, a = appear;
        const cx = box.width / 2, cy = box.height / 2;
        const seg = 11, gap = 5;
        const w = segments * (seg + gap) - gap, x0 = cx - w / 2;

        // The pane and the lock frame: smoked cockpit glass, a faint sheen
        // across its upper third, a fine crimson bezel brighter along its top,
        // and four corner brackets that breathe every two seconds, tighter
        // while thinking.
        const fw = w + 56, fh = 82;
        const px0 = cx - fw / 2, py0 = cy - fh / 2;
        ctx.fillStyle = tint(background, 0.93 * a);
        ctx.fillRect(px0, py0, fw, fh);
        const sheen = ctx.createLinearGradient(0, py0, 0, py0 + fh * 0.4);
        sheen.addColorStop(0, tint(foreground, 0.07 * a));
        sheen.addColorStop(1, tint(foreground, 0));
        ctx.fillStyle = sheen;
        ctx.fillRect(px0, py0, fw, fh * 0.4);
        ctx.strokeStyle = tint(accent, 0.24 * a);
        ctx.lineWidth = 1;
        ctx.strokeRect(px0 + 0.5, py0 + 0.5, fw - 1, fh - 1);
        ctx.beginPath();
        ctx.moveTo(px0 + 1, py0 + 0.5);
        ctx.lineTo(px0 + fw - 1, py0 + 0.5);
        light(ctx, accent, 1, 0.5 * a);

        // Symmetrical left/right fighter-jet pitch reference ticks on the housing.
        ctx.beginPath();
        for (const side of [-1, 1]) {
            const tx = cx + side * (fw / 2 - 4);
            ctx.moveTo(tx, cy - 3);
            ctx.lineTo(tx - side * 5, cy - 3);
            ctx.moveTo(tx, cy + 3);
            ctx.lineTo(tx - side * 5, cy + 3);
        }
        ctx.strokeStyle = tint(accent, 0.45 * a);
        ctx.lineWidth = 1;
        ctx.stroke();

        const pulse = (thinking ? 1.5 : 3.5) * (0.5 + 0.5 * Math.cos(t * Math.PI * (thinking ? 2 : 1)));
        const bx = fw / 2 + 6 + pulse, by = fh / 2 + 6 + pulse * 0.6, arm = 16;
        ctx.beginPath();
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            ctx.moveTo(cx + sx * bx, cy + sy * (by - arm));
            ctx.lineTo(cx + sx * bx, cy + sy * by);
            ctx.lineTo(cx + sx * (bx - arm), cy + sy * by);
        }
        light(ctx, accent, 2, a);

        // Centered fighter-jet boresight index anchored to the top bezel.
        ctx.beginPath();
        ctx.moveTo(cx - 12, py0);
        ctx.lineTo(cx + 12, py0);
        ctx.moveTo(cx, py0 - 5);
        ctx.lineTo(cx, py0 + 4);
        light(ctx, foreground, 1.5, 0.9 * a);

        // The bar's segments: how lit each one is. The meter reads the loudest
        // of the last 80 ms, and the mark the loudest of the last second.
        const glow = [];
        const mid = (segments - 1) / 2;
        let now = 0, held = 0;
        for (let j = 0; j < samples; j++) {
            held = Math.max(held, voice(j));
            if (j >= samples - 8) now = Math.max(now, voice(j));
        }
        now *= mid + 1;
        held *= mid + 1;
        for (let i = 0; i < segments; i++) {
            const k = Math.abs(i - mid);
            if (k > mid * a + 0.5) {
                glow.push(-1);
                continue;
            }
            if (thinking) {
                // A light sweeping end to end on a smooth swing, trailing.
                const head = mid + mid * Math.sin(t * 2.6);
                const back = mid * Math.cos(t * 2.6) >= 0 ? -1 : 1;
                const d = (i - head) * back;
                glow.push(d < -0.5 ? 0 : Math.exp(-Math.max(0, d) / 2.2));
            } else {
                glow.push(Math.max(0, Math.min(1, now - k + 0.6)) * (0.6 + 0.4 * k / mid));
            }
        }
        // Each cell: its unlit phosphor faintly there, lit crimson by its
        // glow, and a white-hot core past three quarters lit.
        const segY = cy - 14, segH = 22;
        for (let i = 0; i < segments; i++) {
            if (glow[i] < 0) continue;
            const g = glow[i];
            const x = x0 + i * (seg + gap);
            ctx.fillStyle = tint(accent, (0.09 + 0.86 * g) * a);
            ctx.fillRect(x, segY, seg, segH);
            if (g < 0.05) continue;
            ctx.beginPath();
            ctx.rect(x + 0.5, segY + 0.5, seg - 1, segH - 1);
            light(ctx, accent, 1.0, (0.3 + 0.7 * g) * a);
            const hot = Math.max(0, (g - 0.75) / 0.25);
            if (hot > 0) {
                ctx.fillStyle = tint(foreground, 0.85 * hot * a);
                ctx.fillRect(x + 3, segY + 3, seg - 6, segH - 6);
            }
        }

        // The white mark at the voice's reach on each side.
        if (!thinking && held > 0.5) {
            ctx.beginPath();
            for (const side of [-1, 1]) {
                const x = cx + side * Math.min(held, mid + 0.5) * (seg + gap);
                ctx.moveTo(x, segY - 4);
                ctx.lineTo(x, segY + segH + 4);
            }
            light(ctx, foreground, 1.6, a);
        }

        // A thin horizon under the bar, with two perspective rows of the
        // backdrop's red floor dots beneath it.
        const hy = cy + 19;
        ctx.beginPath();
        ctx.moveTo(x0, hy);
        ctx.lineTo(x0 + w, hy);
        light(ctx, foreground, 0.9, 0.55 * a);
        ctx.fillStyle = tint(accent, 0.42 * a);
        for (let x = x0 + 6; x < x0 + w; x += 12) ctx.fillRect(x, hy + 5, 1.5, 1.5);
        ctx.fillStyle = tint(accent, 0.72 * a);
        for (let x = x0 + 2; x < x0 + w; x += 18) ctx.fillRect(x, hy + 11, 2.2, 2.2);
    }
}
