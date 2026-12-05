// Catppuccin Latte's dictation popup: a capsule of frosted latte glass, the
// pastel fade faintly through it, with a porcelain lip and a soft lavender
// shadow. On the left, a latte seen from above, its foam rings rippling out
// with the voice and stirring round while transcribing. On the right, the
// voice as one smooth envelope, the newest sound in the middle and older
// sound out to either side, poured Latte blue through lavender to mauve and
// mirrored as a paler wash beneath. While the words are worked out the
// envelope settles into a slow swell and a porcelain glint runs along it.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(560, 128)

    readonly property color blue: "#1e66f5"
    readonly property color lavender: "#7287fd"
    readonly property color mauve: "#8839ef"

    draw: function (ctx) {
        const t = time, a = appear, v = level;
        const tau = Math.PI * 2;
        const h = 82, y0 = (box.height - h) / 2, cy = y0 + h / 2, r = h / 2;
        const w = (box.width - 36) * (0.4 + 0.6 * a);
        const x0 = (box.width - w) / 2;
        const capsule = (inset) => {
            ctx.beginPath();
            ctx.roundedRect(x0 + inset, y0 + inset, w - 2 * inset, h - 2 * inset, r - inset, r - inset);
        };
        ctx.globalAlpha = a;

        // A soft lavender shadow under the glass.
        for (let k = 7; k > 0; k--) {
            const e = k * 2.2;
            ctx.beginPath();
            ctx.roundedRect(x0 - e, y0 - e + 6, w + 2 * e, h + 2 * e, r + e, r + e);
            ctx.fillStyle = tint(lavender, 0.03);
            ctx.fill();
        }

        // Frosted latte glass, lit from above, the fade faint through it.
        let body = ctx.createLinearGradient(0, y0, 0, y0 + h);
        body.addColorStop(0, tint("#ffffff", 0.9));
        body.addColorStop(0.5, tint("#eff1f5", 0.8));
        body.addColorStop(1, tint("#e6e9ef", 0.86));
        capsule(0);
        ctx.fillStyle = body;
        ctx.fill();
        let rim = ctx.createLinearGradient(x0, 0, x0 + w, 0);
        rim.addColorStop(0, tint(blue, 0.55));
        rim.addColorStop(0.5, tint(lavender, 0.55));
        rim.addColorStop(1, tint(mauve, 0.55));
        ctx.strokeStyle = rim;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // The porcelain lip, brightest along the top.
        let lip = ctx.createLinearGradient(0, y0, 0, y0 + h);
        lip.addColorStop(0, tint("#ffffff", 1));
        lip.addColorStop(0.5, tint("#ffffff", 0.25));
        lip.addColorStop(1, tint("#ffffff", 0.6));
        capsule(1.6);
        ctx.strokeStyle = lip;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // The cup: a porcelain rim round warm latte, foam rings rippling out.
        const cx = x0 + r, R = 28;
        ctx.beginPath();
        ctx.arc(cx, cy + 1.5, R + 1, 0, tau);
        ctx.fillStyle = tint("#8c8fa1", 0.22);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, tau);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.strokeStyle = "#acb0be";
        ctx.lineWidth = 1.1;
        ctx.stroke();
        let latte = ctx.createRadialGradient(cx - 5, cy - 6, 2, cx, cy, R - 5);
        latte.addColorStop(0, "#f0d6c0");
        latte.addColorStop(1, "#dcb69a");
        ctx.beginPath();
        ctx.arc(cx, cy, R - 5, 0, tau);
        ctx.fillStyle = latte;
        ctx.fill();
        for (let k = 0; k < 3; k++) {
            const phase = (t * (thinking ? 0.8 : 0.9) + k / 3) % 1;
            const rr = 3 + phase * (R - 10) * (thinking ? 1 : 0.5 + 0.5 * v + 0.2);
            ctx.beginPath();
            if (thinking) {
                const turn = t * 2.4 + k * 2.1;
                ctx.arc(cx, cy, rr, turn, turn + tau * 0.6);
            } else {
                ctx.arc(cx, cy, Math.min(rr, R - 7), 0, tau);
            }
            ctx.strokeStyle = tint("#fbf5ef", 0.95 * (1 - phase));
            ctx.lineWidth = 2.6;
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(cx, cy, 3 + 4 * v, 0, tau);
        ctx.fillStyle = tint("#fbf5ef", 0.95);
        ctx.fill();

        // The envelope: n points either side of its middle, each the loudest
        // of the frames it covers, smoothed with its neighbours and tapered
        // to nothing at the ends, so it always closes.
        const left = cx + R + 18, right = x0 + w - r * 0.7;
        const mid = (left + right) / 2, span = (right - left) / 2;
        const n = 36, step = span / n, per = Math.floor(samples / n);
        let raw = [];
        for (let j = 0; j <= n; j++) {
            let s = 0;
            if (thinking)
                s = 0.22 + 0.12 * Math.sin(j * 0.42 - t * 3.0);
            else
                for (let k = 0; k < per; k++) s = Math.max(s, voice(samples - 1 - j * per - k));
            raw.push(s);
        }
        let amp = [];
        for (let j = 0; j <= n; j++) {
            const s = (raw[Math.max(j - 1, 0)] + 2 * raw[j] + raw[Math.min(j + 1, n)]) / 4;
            const taper = 1 - Math.pow(j / n, 2.4);
            amp.push((2 + (r - 12) * Math.min(1, Math.pow(s, 0.8) * 1.7)) * taper);
        }
        const at = i => mid + i * step;
        const hi = i => amp[Math.abs(i)];
        const half = (sign, scale) => {
            ctx.moveTo(at(-n), cy);
            for (let i = -n + 1; i <= n; i++) {
                const xm = (at(i - 1) + at(i)) / 2, ym = cy - sign * scale * (hi(i - 1) + hi(i)) / 2;
                ctx.quadraticCurveTo(at(i - 1), cy - sign * scale * hi(i - 1), xm, ym);
            }
            ctx.lineTo(at(n), cy);
        };
        const pour = (alpha) => {
            let g = ctx.createLinearGradient(at(-n), 0, at(n), 0);
            g.addColorStop(0, tint(blue, alpha));
            g.addColorStop(0.5, tint(lavender, alpha));
            g.addColorStop(1, tint(mauve, alpha));
            return g;
        };

        // The paler wash beneath, then the envelope, then its crisp crest.
        ctx.beginPath();
        half(-1, 0.8);
        ctx.fillStyle = pour(0.22);
        ctx.fill();
        ctx.beginPath();
        half(1, 1);
        ctx.fillStyle = pour(0.5);
        ctx.fill();
        ctx.beginPath();
        half(1, 1);
        ctx.strokeStyle = pour(0.95);
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // The rule the voice stands on, fading out to either end.
        let rule = ctx.createLinearGradient(at(-n), 0, at(n), 0);
        rule.addColorStop(0, tint(lavender, 0));
        rule.addColorStop(0.5, tint(lavender, 0.6));
        rule.addColorStop(1, tint(lavender, 0));
        ctx.beginPath();
        ctx.moveTo(at(-n), cy + 0.5);
        ctx.lineTo(at(n), cy + 0.5);
        ctx.strokeStyle = rule;
        ctx.lineWidth = 1;
        ctx.stroke();

        // Thinking: a porcelain glint runs along the envelope and back.
        if (thinking) {
            const gx = at(-n) + 2 * span * (0.5 - 0.5 * Math.cos(t * 2.2));
            let glint = ctx.createRadialGradient(gx, cy - 4, 0, gx, cy - 4, 36);
            glint.addColorStop(0, tint("#ffffff", 0.9));
            glint.addColorStop(0.35, tint("#ffffff", 0.45));
            glint.addColorStop(1, tint("#ffffff", 0));
            ctx.save();
            ctx.beginPath();
            half(1, 1);
            half(-1, 0.8);
            ctx.clip();
            ctx.fillStyle = glint;
            ctx.fillRect(gx - 36, y0, 72, h);
            ctx.restore();
        }
        ctx.globalAlpha = 1;
    }
}
