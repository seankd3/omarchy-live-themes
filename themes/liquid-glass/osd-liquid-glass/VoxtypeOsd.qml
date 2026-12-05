// Liquid Glass dictation popup: a clear capsule of crystal over the desktop,
// its thick curved rim splitting light into a spectrum, razor catchlights on
// the arcs facing the light and away, a lens at its left, and a fluid azure
// ribbon of speech. While transcribing, a prismatic arc turns in the lens and
// a shimmer sweeps the settled ribbon.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(560, 128)

    draw: function (ctx) {
        const t = time, a = appear, v = level;
        const tau = Math.PI * 2;
        const h = 72, y0 = (box.height - h) / 2, cy = y0 + h / 2;
        const w = (box.width - 48) * (0.40 + 0.60 * a);
        const x0 = (box.width - w) / 2, r = h / 2;
        const pill = (inset) => {
            ctx.beginPath();
            ctx.roundedRect(x0 + inset, y0 + inset, w - 2 * inset, h - 2 * inset, r - inset, r - inset);
        };

        ctx.globalAlpha = a;

        // Its shadow, soft and low: the capsule floats.
        for (let k = 7; k > 0; k--) {
            const e = k * 3;
            ctx.beginPath();
            ctx.roundedRect(x0 - e, y0 - e + 10, w + 2 * e, h + 2 * e, r + e, r + e);
            ctx.fillStyle = "rgba(4, 16, 48, 0.035)";
            ctx.fill();
        }

        // The slab: clear at its middle, the frost and a sapphire depth
        // gathering toward its foot.
        let body = ctx.createLinearGradient(0, y0, 0, y0 + h);
        body.addColorStop(0, "rgba(255, 255, 255, 0.42)");
        body.addColorStop(0.45, "rgba(226, 240, 255, 0.24)");
        body.addColorStop(1, "rgba(120, 170, 240, 0.34)");
        pill(0);
        ctx.fillStyle = body;
        ctx.fill();

        ctx.save();
        pill(0);
        ctx.clip();

        // The rim's thickness: light bent away darkens a band just inside it.
        pill(5);
        ctx.strokeStyle = "rgba(10, 50, 130, 0.09)";
        ctx.lineWidth = 6;
        ctx.stroke();

        // The upper lens sheen, a crescent under the top arc.
        let sheen = ctx.createLinearGradient(0, y0, 0, y0 + h * 0.5);
        sheen.addColorStop(0, "rgba(255, 255, 255, 0.70)");
        sheen.addColorStop(0.6, "rgba(255, 255, 255, 0.10)");
        sheen.addColorStop(1, "rgba(255, 255, 255, 0.0)");
        ctx.beginPath();
        ctx.roundedRect(x0 + 6, y0 + 3, w - 12, h * 0.46, r - 6, r - 6);
        ctx.fillStyle = sheen;
        ctx.fill();

        // Light the slab gathers and throws onto its foot.
        let caustic = ctx.createLinearGradient(x0, 0, x0 + w, 0);
        caustic.addColorStop(0, "rgba(60, 220, 255, 0.0)");
        caustic.addColorStop(0.3, "rgba(60, 220, 255, 0.30)");
        caustic.addColorStop(0.7, "rgba(140, 120, 255, 0.28)");
        caustic.addColorStop(1, "rgba(140, 120, 255, 0.0)");
        ctx.beginPath();
        ctx.ellipse(x0 + w * 0.1, y0 + h * 0.70, w * 0.8, h * 0.34);
        ctx.fillStyle = caustic;
        ctx.fill();
        ctx.restore();

        // The rim split into a spectrum as it bends the light.
        let prism = ctx.createLinearGradient(x0, y0, x0 + w, y0 + h);
        prism.addColorStop(0, "rgba(120, 230, 255, 0.95)");
        prism.addColorStop(0.3, "rgba(255, 255, 255, 0.55)");
        prism.addColorStop(0.55, "rgba(170, 140, 255, 0.80)");
        prism.addColorStop(0.8, "rgba(255, 150, 210, 0.70)");
        prism.addColorStop(1, "rgba(255, 230, 160, 0.85)");
        pill(1.5);
        ctx.strokeStyle = prism;
        ctx.lineWidth = 3;
        ctx.stroke();

        // Razor catchlights on the arcs facing the light (top left) and away
        // (bottom right), and the crisp inner lip.
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(x0 + r, cy, r - 1.2, Math.PI * 1.02, Math.PI * 1.62);
        ctx.lineTo(x0 + w * 0.42, y0 + 1.2);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.98)";
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x0 + w - r, cy, r - 1.2, Math.PI * 0.05, Math.PI * 0.55);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.lineCap = "butt";
        pill(3.5);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
        ctx.lineWidth = 1;
        ctx.stroke();

        // The lens: a bead of sapphire glass at the left, lit from the top
        // left, swelling with the voice; while transcribing, a prismatic arc
        // turns inside it.
        const ox = x0 + r, R = 22;
        let bead = ctx.createRadialGradient(ox - 7, cy - 8, 1, ox, cy, R);
        bead.addColorStop(0, "rgba(255, 255, 255, 0.95)");
        bead.addColorStop(0.35, tint(accent, 0.55));
        bead.addColorStop(1, tint(accent, 0.92));
        ctx.beginPath();
        ctx.arc(ox, cy, R, 0, tau);
        ctx.fillStyle = bead;
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.90)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        if (thinking) {
            const turn = t * 4.2;
            let spin = ctx.createLinearGradient(ox - R, cy, ox + R, cy);
            spin.addColorStop(0, "#6ff0ff");
            spin.addColorStop(0.5, "#ffffff");
            spin.addColorStop(1, "#b39bff");
            ctx.beginPath();
            ctx.arc(ox, cy, R - 6, turn, turn + tau * 0.42);
            ctx.lineCap = "round";
            ctx.strokeStyle = spin;
            ctx.lineWidth = 3.4;
            ctx.stroke();
            ctx.lineCap = "butt";
        } else {
            ctx.beginPath();
            ctx.arc(ox, cy, R + 3 + 7 * v, 0, tau);
            ctx.strokeStyle = tint(accent, 0.25 + 0.55 * v);
            ctx.lineWidth = 2;
            ctx.stroke();
            let core = ctx.createRadialGradient(ox, cy, 0, ox, cy, 7 + 6 * v);
            core.addColorStop(0, "rgba(255, 255, 255, 1.0)");
            core.addColorStop(0.55, "rgba(200, 240, 255, 0.85)");
            core.addColorStop(1, "rgba(120, 210, 255, 0.0)");
            ctx.beginPath();
            ctx.arc(ox, cy, 7 + 6 * v, 0, tau);
            ctx.fillStyle = core;
            ctx.fill();
        }
        ctx.beginPath();
        ctx.ellipse(ox - 12, cy - 17, 11, 5);
        ctx.fillStyle = "rgba(255, 255, 255, 0.40)";
        ctx.fill();

        // The speech: a fluid ribbon of azure light, its loudness its depth.
        const wl = ox + R + 20, wr = x0 + w - 30;
        const n = 64, dx = (wr - wl) / (n - 1);
        const amp = [];
        for (let j = 0; j < n; j++) {
            const s = thinking ? 0.10 * Math.sin(t * 6.0 - j * 0.24) : voice(samples - 1 - Math.floor(j * 1.6));
            const env = Math.sin((j / (n - 1)) * Math.PI);
            amp.push((1.4 + 22 * Math.abs(s)) * (0.25 + 0.75 * env));
        }
        const trace = (sign) => {
            ctx.moveTo(wl, cy + sign * amp[0]);
            for (let j = 1; j < n; j++) {
                const xm = wl + (j - 0.5) * dx;
                const ym = cy + sign * (amp[j - 1] + amp[j]) / 2;
                ctx.quadraticCurveTo(wl + (j - 1) * dx, cy + sign * amp[j - 1], xm, ym);
            }
            ctx.lineTo(wr, cy + sign * amp[n - 1]);
        };

        let fill = ctx.createLinearGradient(0, cy - 24, 0, cy + 24);
        fill.addColorStop(0, tint(accent, 0.55));
        fill.addColorStop(0.5, "rgba(80, 210, 255, 0.40)");
        fill.addColorStop(1, tint(accent, 0.55));
        ctx.beginPath();
        trace(-1);
        trace(1);
        ctx.fillStyle = fill;
        ctx.fill();

        let edge = ctx.createLinearGradient(wl, 0, wr, 0);
        edge.addColorStop(0, accent);
        edge.addColorStop(0.5, "#2fb6ff");
        edge.addColorStop(1, "#7a6cff");
        ctx.beginPath();
        trace(-1);
        ctx.strokeStyle = edge;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.beginPath();
        trace(1);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(wl, cy);
        ctx.lineTo(wr, cy);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        if (thinking) {
            const sweep = wl + ((t * 0.7) % 1) * (wr - wl + 120) - 60;
            let shimmer = ctx.createLinearGradient(sweep - 60, 0, sweep + 60, 0);
            shimmer.addColorStop(0, "rgba(255, 255, 255, 0)");
            shimmer.addColorStop(0.5, "rgba(255, 255, 255, 0.85)");
            shimmer.addColorStop(1, "rgba(255, 255, 255, 0)");
            ctx.fillStyle = shimmer;
            ctx.fillRect(Math.max(wl, sweep - 60), cy - 10, 120, 20);
        }

        ctx.globalAlpha = 1;
    }
}
