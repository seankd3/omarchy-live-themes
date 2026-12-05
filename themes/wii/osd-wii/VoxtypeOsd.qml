// Wii's dictation popup: a high-contrast brushed Wii silver-gray acrylic
// capsule with a circular Wii orb button on the left, a smooth liquid Wii
// cyan voice wave in a recessed silver channel well, four Wii Remote player
// LEDs below that light with loudness and chase while transcribing, and the
// disc slot's cyan glowing along the capsule's lower lip.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(580, 134)

    draw: function (ctx) {
        const t = time, a = appear, v = level;
        const tau = Math.PI * 2;
        const h = 86, y0 = (box.height - h) / 2, cy = y0 + h / 2;
        const w = (box.width - 40) * (0.35 + 0.65 * a);
        const x0 = (box.width - w) / 2;

        // Crisp studio drop shadow beneath the floating Wii acrylic capsule.
        ctx.globalAlpha = a;
        for (let k = 8; k > 0; k--) {
            const e = k * 2.4;
            ctx.beginPath();
            ctx.roundedRect(x0 - e, y0 - e + 7, w + 2 * e, h + 2 * e, h / 2 + e, h / 2 + e);
            ctx.fillStyle = tint(foreground, 0.032);
            ctx.fill();
        }

        // Brushed Wii silver-gray body with glossy ceramic top dome sheen.
        let shell = ctx.createLinearGradient(0, y0, 0, y0 + h);
        shell.addColorStop(0, "#ffffff");
        shell.addColorStop(0.48, "#e6e9ef");
        shell.addColorStop(1, "#cfd5de");
        ctx.beginPath();
        ctx.roundedRect(x0, y0, w, h, h / 2, h / 2);
        ctx.fillStyle = shell;
        ctx.fill();

        // Top glossy acrylic highlight band clipped to the capsule.
        ctx.save();
        ctx.beginPath();
        ctx.roundedRect(x0 + 2, y0 + 2, w - 4, h - 4, h / 2 - 2, h / 2 - 2);
        ctx.clip();
        let gloss = ctx.createLinearGradient(0, y0, 0, y0 + h * 0.52);
        gloss.addColorStop(0, "rgba(255,255,255,0.90)");
        gloss.addColorStop(1, "rgba(255,255,255,0.08)");
        ctx.fillStyle = gloss;
        ctx.fillRect(x0, y0, w, h * 0.48);
        ctx.restore();

        // Defined brushed silver-slate outer bezel and white inner lip.
        ctx.beginPath();
        ctx.roundedRect(x0, y0, w, h, h / 2, h / 2);
        ctx.strokeStyle = "#76808f";
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.beginPath();
        ctx.roundedRect(x0 + 2, y0 + 2, w - 4, h - 4, h / 2 - 2, h / 2 - 2);
        ctx.strokeStyle = "rgba(255,255,255,0.85)";
        ctx.lineWidth = 1;
        ctx.stroke();

        // The disc slot: the capsule's lower lip lit Wii cyan, breathing
        // with loudness, steady while transcribing.
        const slotA = thinking ? 0.5 : 0.25 + 0.75 * v;
        let slot = ctx.createLinearGradient(x0 + h / 2, 0, x0 + w - h / 2, 0);
        slot.addColorStop(0, tint(accent, 0));
        slot.addColorStop(0.3, tint(accent, slotA));
        slot.addColorStop(0.7, tint(accent, slotA));
        slot.addColorStop(1, tint(accent, 0));
        ctx.beginPath();
        ctx.moveTo(x0 + h / 2, y0 + h - 3.5);
        ctx.lineTo(x0 + w - h / 2, y0 + h - 3.5);
        ctx.strokeStyle = slot;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Left circular Wii acrylic orb with glossy dome sheen and glowing
        // cyan disc-slot ring.
        const sx = x0 + h / 2, R = 27;
        ctx.beginPath();
        ctx.arc(sx, cy, R + 2, 0, tau);
        ctx.strokeStyle = "rgba(120, 130, 146, 0.35)";
        ctx.lineWidth = 1;
        ctx.stroke();

        let orbFill = ctx.createLinearGradient(sx, cy - R, sx, cy + R);
        orbFill.addColorStop(0, "#ffffff");
        orbFill.addColorStop(0.55, "#e8ecf2");
        orbFill.addColorStop(1, "#c9d0da");
        ctx.beginPath();
        ctx.arc(sx, cy, R, 0, tau);
        ctx.fillStyle = orbFill;
        ctx.fill();

        // Glossy Wii acrylic upper-hemisphere reflection dome inside the orb.
        ctx.save();
        ctx.beginPath();
        ctx.arc(sx, cy, R - 1.5, 0, tau);
        ctx.clip();
        let orbGloss = ctx.createLinearGradient(sx, cy - R, sx, cy);
        orbGloss.addColorStop(0, "rgba(255, 255, 255, 0.92)");
        orbGloss.addColorStop(1, "rgba(255, 255, 255, 0.05)");
        ctx.beginPath();
        ctx.ellipse(sx - R * 0.85, cy - R * 1.05, R * 1.7, R * 1.15);
        ctx.fillStyle = orbGloss;
        ctx.fill();
        ctx.restore();

        ctx.beginPath();
        ctx.arc(sx, cy, R, 0, tau);
        ctx.strokeStyle = "#76808f";
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Disc-slot cyan ring around the orb, pulsing with loudness or
        // spinning cleanly while transcribing.
        const glowR = R - 5;
        ctx.beginPath();
        ctx.arc(sx, cy, glowR, 0, tau);
        ctx.strokeStyle = tint(accent, thinking ? 0.30 : 0.40 + 0.55 * v);
        ctx.lineWidth = 2.6;
        ctx.stroke();
        if (thinking) {
            const turn = t * 5.2;
            ctx.beginPath();
            ctx.arc(sx, cy, glowR, turn, turn + tau * 0.34);
            ctx.strokeStyle = accent;
            ctx.lineWidth = 3.4;
            ctx.lineCap = "round";
            ctx.stroke();
            ctx.lineCap = "butt";
        } else {
            ctx.beginPath();
            ctx.arc(sx, cy, 4.5 + 7.5 * v, 0, tau);
            ctx.fillStyle = tint(accent, 0.25 + 0.55 * v);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(sx, cy, 3 + 3.5 * v, 0, tau);
            ctx.fillStyle = accent;
            ctx.fill();
        }

        // Recessed Wii gray channel well holding the voice wave and 4 player LEDs.
        const left = sx + R + 18, right = x0 + w - h / 2 + 6;
        const wellW = Math.max(right - left, 20), wellH = 44, wellY = cy - 26;
        let well = ctx.createLinearGradient(0, wellY, 0, wellY + wellH);
        well.addColorStop(0, "#ccd2dc");
        well.addColorStop(0.18, "#dde2ea");
        well.addColorStop(1, "#eef1f6");
        ctx.beginPath();
        ctx.roundedRect(left, wellY, wellW, wellH, 12, 12);
        ctx.fillStyle = well;
        ctx.fill();
        // Crisp white lower specular lip outside the recessed well.
        ctx.beginPath();
        ctx.moveTo(left + 12, wellY + wellH + 1);
        ctx.lineTo(left + wellW - 12, wellY + wellH + 1);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.90)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.roundedRect(left, wellY, wellW, wellH, 12, 12);
        ctx.strokeStyle = "#858f9f";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Liquid Wii cyan voice wave inside the recessed silver well.
        const wy = wellY + wellH / 2;
        const pad = 10, wl = left + pad, wr = right - pad;
        const n = 56, dx = (wr - wl) / (n - 1);
        const amp = [];
        for (let j = 0; j < n; j++) {
            const s = thinking ? 0.08 * Math.sin(t * 7 - j * 0.28) : voice(samples - 1 - Math.floor(j * 1.6));
            amp.push(1.5 + 17 * Math.abs(s) * (1 - 0.55 * j / n));
        }
        const traceForward = (sign) => {
            ctx.moveTo(wl, wy + sign * amp[0]);
            for (let j = 1; j < n; j++) {
                const xm = wl + (j - 0.5) * dx;
                const ym = wy + sign * (amp[j - 1] + amp[j]) / 2;
                ctx.quadraticCurveTo(wl + (j - 1) * dx, wy + sign * amp[j - 1], xm, ym);
            }
            ctx.lineTo(wr, wy + sign * amp[n - 1]);
        };
        const traceBackward = (sign) => {
            ctx.lineTo(wr, wy + sign * amp[n - 1]);
            for (let j = n - 2; j >= 0; j--) {
                const xm = wl + (j + 0.5) * dx;
                const ym = wy + sign * (amp[j + 1] + amp[j]) / 2;
                ctx.quadraticCurveTo(wl + (j + 1) * dx, wy + sign * amp[j + 1], xm, ym);
            }
            ctx.lineTo(wl, wy + sign * amp[0]);
        };
        let waveFade = ctx.createLinearGradient(wl, 0, wr, 0);
        waveFade.addColorStop(0, tint(accent, 1.0));
        waveFade.addColorStop(1, tint(accent, 0.38));
        let waveFill = ctx.createLinearGradient(wl, 0, wr, 0);
        waveFill.addColorStop(0, tint(accent, 0.26));
        waveFill.addColorStop(1, tint(accent, 0.07));
        ctx.beginPath();
        traceForward(-1);
        traceBackward(1);
        ctx.closePath();
        ctx.fillStyle = waveFill;
        ctx.fill();
        ctx.beginPath();
        traceForward(-1);
        traceForward(1);
        ctx.strokeStyle = waveFade;
        ctx.lineWidth = 2.0;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(wl, wy);
        ctx.lineTo(wr, wy);
        ctx.strokeStyle = "rgba(95,105,120,0.42)";
        ctx.lineWidth = 1;
        ctx.stroke();

        // Four Wii Remote square player LEDs below the well: fill with voice
        // loudness while recording, chase smoothly left-to-right while thinking.
        const ledSize = 6, ledGap = 14, ledsW = 4 * ledSize + 3 * ledGap;
        const ledX0 = left + (wellW - ledsW) / 2, ledY = wellY + wellH + 7;
        const chase = (t * 4.5) % 4;
        for (let i = 0; i < 4; i++) {
            const lx = ledX0 + i * (ledSize + ledGap);
            let lit = 0;
            if (thinking) {
                const dist = Math.min(Math.abs(chase - i), 4 - Math.abs(chase - i));
                lit = Math.max(0, 1 - dist * 1.15);
            } else {
                lit = Math.max(0, Math.min(1, v * 4.2 - i));
            }
            ctx.beginPath();
            ctx.roundedRect(lx, ledY, ledSize, ledSize, 1.5, 1.5);
            ctx.fillStyle = "#aeb6c2";
            ctx.fill();
            if (lit > 0.02) {
                ctx.beginPath();
                ctx.roundedRect(lx - 2.5, ledY - 2.5, ledSize + 5, ledSize + 5, 3, 3);
                ctx.fillStyle = tint(accent, 0.34 * lit);
                ctx.fill();
                ctx.beginPath();
                ctx.roundedRect(lx, ledY, ledSize, ledSize, 1.5, 1.5);
                ctx.fillStyle = tint(accent, 0.48 + 0.52 * lit);
                ctx.fill();
                // Backlit bright cyan-white hot core inside each active LED.
                ctx.fillStyle = "rgba(235, 250, 255, " + (0.72 * lit) + ")";
                ctx.fillRect(lx + 1.8, ledY + 1.8, ledSize - 3.6, ledSize - 3.6);
            }
        }
        ctx.globalAlpha = 1;
    }
}
