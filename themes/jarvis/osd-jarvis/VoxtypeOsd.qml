// Jarvis's dictation popup: the holographic core of the backdrop, small. A
// glowing core in a gyroscope of rings, with the voice spun round it as ticks
// and running out either side as a waveform. While the words are worked out
// the rings race and an amber sweep goes round.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(600, 200)

    readonly property color amber: "#ffb347"

    draw: function (ctx) {
        const cx = box.width / 2, cy = box.height / 2;
        const t = time, a = appear, v = level;
        const grow = 0.55 + 0.45 * a;
        const tau = Math.PI * 2;
        const core = thinking ? amber : accent;

        // A dark lens behind the rings and a soft horizontal shadow behind the
        // waveform wings, so everything reads crisply over any window border.
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, 0.24);
        let wing = ctx.createRadialGradient(0, 0, 30, 0, 0, box.width * 0.49);
        wing.addColorStop(0, tint(background, 0.62 * a));
        wing.addColorStop(0.55, tint(background, 0.34 * a));
        wing.addColorStop(0.85, tint(background, 0.1 * a));
        wing.addColorStop(1, tint(background, 0));
        ctx.fillStyle = wing;
        ctx.beginPath();
        ctx.arc(0, 0, box.width * 0.49, 0, tau);
        ctx.fill();
        ctx.restore();

        let lens = ctx.createRadialGradient(cx, cy, 0, cx, cy, 98);
        lens.addColorStop(0, tint(background, 0.78 * a));
        lens.addColorStop(0.7, tint(background, 0.52 * a));
        lens.addColorStop(1, tint(background, 0));
        ctx.fillStyle = lens;
        ctx.fillRect(0, 0, box.width, box.height);

        // The core, swelling with the voice.
        const rc = (14 + 12 * v) * grow;
        let glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, rc * 2.4);
        glow.addColorStop(0, tint("#ffffff", 0.95 * a));
        glow.addColorStop(0.25, tint(core, 0.78 * a));
        glow.addColorStop(1, tint(core, 0));
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy, rc * 2.4, 0, tau);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";

        // Inner segmented arc-reactor coil turning gently inside the core ring.
        const ri = 24 * grow;
        const innerTurn = t * (thinking ? -1.8 : 0.35);
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            const s0 = innerTurn + i * tau / 6 + 0.14;
            ctx.moveTo(cx + Math.cos(s0) * ri, cy + Math.sin(s0) * ri);
            ctx.arc(cx, cy, ri, s0, s0 + tau / 6 - 0.28);
        }
        light(ctx, thinking ? amber : accent, 1.5, 0.65 * a);

        ctx.beginPath();
        ctx.arc(cx, cy, 34 * grow, 0, tau);
        light(ctx, accent, 1.2, 0.85 * a);

        // The voice round the core: 72 ticks, the last 0.7 s mirrored left
        // and right, turning slowly. Thinking, they fall quiet and an amber
        // sweep runs round them.
        const ticks = 72;
        const spin = t * 0.15;
        const r0 = 42 * grow;
        const tick = (th, len) => {
            ctx.moveTo(cx + Math.cos(th) * r0, cy + Math.sin(th) * r0);
            ctx.lineTo(cx + Math.cos(th) * (r0 + len), cy + Math.sin(th) * (r0 + len));
        };
        ctx.beginPath();
        for (let i = 0; i < ticks; i++) {
            const k = i < ticks / 2 ? i : ticks - 1 - i;
            tick(spin + i / ticks * tau, thinking ? 3 : 3 + 16 * voice(samples - 1 - k * 2));
        }
        light(ctx, accent, 1.4, (thinking ? 0.45 : 0.9) * a);
        if (thinking) {
            ctx.beginPath();
            for (let i = 0; i < ticks; i++) {
                const th = spin + i / ticks * tau;
                const w = Math.pow(Math.max(0, Math.cos(th - t * 5)), 8);
                if (w > 0.03) tick(th, 3 + 13 * w);
            }
            light(ctx, amber, 1.8, a);
        }

        // Three arcs tumbling the other way, faster while thinking.
        const turn = -t * (thinking ? 2.6 : 0.4);
        for (let i = 0; i < 3; i++) {
            const s0 = turn + i * tau / 3;
            ctx.beginPath();
            ctx.arc(cx, cy, 64 * grow, s0, s0 + tau / 5);
            light(ctx, accent, 2, 0.75 * a);
        }

        // A dashed outer ring, and the amber marker running round it.
        const ro = 76 * grow;
        ctx.beginPath();
        for (let i = 0; i < 60; i++) {
            const s0 = t * 0.08 + i / 60 * tau;
            ctx.moveTo(cx + Math.cos(s0) * ro, cy + Math.sin(s0) * ro);
            ctx.arc(cx, cy, ro, s0, s0 + tau / 60 * 0.45);
        }
        light(ctx, accent, 1, 0.35 * a);
        const m = t * (thinking ? 3 : 0.9);
        ctx.beginPath();
        ctx.arc(cx, cy, ro, m, m + 0.16);
        light(ctx, amber, 2.4, a);

        // Reticle corners framing the rings, as the workshop frames each
        // window, closing in as the popup opens; amber while thinking.
        const k = 88 * grow, arm = 13;
        ctx.beginPath();
        for (const sx of [-1, 1]) {
            for (const sy of [-1, 1]) {
                ctx.moveTo(cx + sx * k, cy + sy * (k - arm));
                ctx.lineTo(cx + sx * k, cy + sy * k);
                ctx.lineTo(cx + sx * (k - arm), cy + sy * k);
            }
        }
        light(ctx, thinking ? amber : accent, 1.3, 0.7 * a);

        // A white-hot pin at the very centre of the core.
        ctx.beginPath();
        ctx.arc(cx, cy, 2.2 + 1.4 * v, 0, tau);
        ctx.fillStyle = tint("#ffffff", 0.9 * a);
        ctx.fill();

        // The waveform either side: bars, newest at the rings, running out
        // as the popup opens, on an axis that fades to nothing at the ends.
        // Thinking, the bars settle and amber light runs in to the core.
        const inner = 96, outer = (box.width / 2 - 20) * a;
        const step = 7;
        const n = Math.max(0, Math.floor((outer - inner) / step));
        for (const side of [-1, 1]) {
            let axis = ctx.createLinearGradient(cx + side * inner, 0, cx + side * (inner + n * step), 0);
            axis.addColorStop(0, tint(accent, 0.5 * a));
            axis.addColorStop(1, tint(accent, 0));
            ctx.beginPath();
            ctx.moveTo(cx + side * inner, cy);
            ctx.lineTo(cx + side * (inner + n * step), cy);
            ctx.strokeStyle = axis;
            ctx.lineWidth = 1;
            ctx.stroke();

            // Subtle reticle bracket anchoring the waveform wing to the outer ring.
            ctx.beginPath();
            ctx.moveTo(cx + side * (inner - 4), cy - 5);
            ctx.lineTo(cx + side * (inner - 4), cy + 5);
            light(ctx, accent, 1.1, 0.55 * a);

            ctx.beginPath();
            for (let j = 0; j < n; j++) {
                const i0 = samples - 1 - j * 3;
                const s = thinking ? 0 : Math.max(voice(i0), voice(i0 - 1), voice(i0 - 2));
                const h = 1.5 + 30 * s * (1 - j / n);
                const x = cx + side * (inner + 4 + j * step);
                ctx.moveTo(x, cy - h);
                ctx.lineTo(x, cy + h);
            }
            light(ctx, accent, 1.6, (thinking ? 0.28 : 0.88) * a);

            if (thinking) {
                const run = n * step;
                for (let k = 0; k < 3; k++) {
                    const d = run * (1 - ((t * 0.9 + k / 3) % 1));
                    const edgeFade = Math.min(1, (run - d) / 28) * Math.min(1, d / 16);
                    if (edgeFade <= 0.02) continue;
                    const xHead = cx + side * (inner + d);
                    const xTail = cx + side * (inner + Math.min(d + 26, run));
                    let pkt = ctx.createLinearGradient(xHead, 0, xTail, 0);
                    pkt.addColorStop(0, tint("#fff4d6", a * edgeFade));
                    pkt.addColorStop(0.3, tint(amber, 0.9 * a * edgeFade));
                    pkt.addColorStop(1, tint(amber, 0));
                    ctx.beginPath();
                    ctx.moveTo(xTail, cy);
                    ctx.lineTo(xHead, cy);
                    light(ctx, pkt, 2.0, 1);
                }
            }
        }
    }
}
