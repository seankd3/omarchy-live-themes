// Rosé Pine's dictation popup: a capsule of porcelain glass, parchment
// blushing to rose, lit along its top and rimmed pine-teal to rose. On the
// left, a dawn flower whose five petals, rose, iris, foam, gold and love,
// open with the voice and turn slowly while transcribing; on the right, the
// voice as a ribbon of dawn light, pine-teal above and rose below.
import QtQuick

FilmOsd {
    id: osd
    box: Qt.size(560, 128)

    readonly property real pillH: 84
    readonly property real pillW: box.width - 36
    readonly property real pillX: 18
    readonly property real pillY: (box.height - pillH) / 2

    still: function (ctx) {
        const x0 = pillX, y0 = pillY, w = pillW, h = pillH, r = h / 2;
        const pill = (e) => {
            ctx.beginPath();
            ctx.roundedRect(x0 - e, y0 - e, w + 2 * e, h + 2 * e, r + e, r + e);
        };

        // A diffuse lilac shadow, cast down and soft.
        for (let k = 6; k > 0; k--) {
            const e = k * 3;
            ctx.beginPath();
            ctx.roundedRect(x0 - e, y0 - e + 7, w + 2 * e, h + 2 * e, r + e, r + e);
            ctx.fillStyle = tint("#575279", 0.026);
            ctx.fill();
        }

        // The porcelain: parchment at the left blushing to rose at the right.
        let body = ctx.createLinearGradient(x0, 0, x0 + w, 0);
        body.addColorStop(0, "#fffaf3");
        body.addColorStop(0.55, "#faf4ed");
        body.addColorStop(1, "#f6e1dc");
        pill(0);
        ctx.fillStyle = body;
        ctx.fill();

        // Morning light caught along its top.
        let sheen = ctx.createLinearGradient(0, y0, 0, y0 + h * 0.55);
        sheen.addColorStop(0, tint("#ffffff", 0.85));
        sheen.addColorStop(1, tint("#ffffff", 0));
        ctx.beginPath();
        ctx.roundedRect(x0 + 3, y0 + 2, w - 6, h * 0.55, r - 3, r - 3);
        ctx.fillStyle = sheen;
        ctx.fill();

        // The rim: pine-teal through foam to rose, inside a hairline of light.
        let rim = ctx.createLinearGradient(x0, 0, x0 + w, 0);
        rim.addColorStop(0, tint("#286983", 0.5));
        rim.addColorStop(0.5, tint("#56949f", 0.38));
        rim.addColorStop(1, tint("#d7827e", 0.6));
        pill(0);
        ctx.strokeStyle = rim;
        ctx.lineWidth = 1.3;
        ctx.stroke();
        pill(-1.5);
        ctx.strokeStyle = tint("#ffffff", 0.7);
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    draw: function (ctx) {
        const t = time, a = appear, v = level;
        const tau = Math.PI * 2;
        const h = pillH, cy = pillY + h / 2;
        const petals = ["#d7827e", "#907aa9", "#56949f", "#ea9d34", "#b4637a"];
        ctx.globalAlpha = a;

        // The dawn flower.
        const fx = pillX + h / 2, fy = cy;
        const open = thinking ? 0.55 : 0.35 + 0.65 * v;
        const spin = thinking ? t * 0.9 : Math.sin(t * 0.6) * 0.08;
        for (let p = 0; p < 5; p++) {
            const ang = spin + p * tau / 5 - Math.PI / 2;
            const len = 13 + 14 * open;
            ctx.save();
            ctx.translate(fx + Math.cos(ang) * len * 0.55, fy + Math.sin(ang) * len * 0.55);
            ctx.rotate(ang);
            ctx.beginPath();
            ctx.ellipse(-len * 0.55, -6, len * 1.1, 12, 0, 0, tau);
            ctx.fillStyle = tint(petals[p], 0.7);
            ctx.fill();
            ctx.strokeStyle = tint(petals[p], 1);
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(fx, fy, 5, 0, tau);
        ctx.fillStyle = "#ea9d34";
        ctx.fill();

        // The ribbon of dawn light, newest sound at the right, tapered shut.
        const left = fx + 40, right = pillX + pillW - h / 2 + 8;
        const n = 90, dx = (right - left) / (n - 1);
        const amp = [];
        for (let j = 0; j < n; j++) {
            const at = Math.max(samples - n + j, 1);
            const s = thinking ? 0.07 + 0.05 * Math.sin(t * 4 - j * 0.2) : (voice(at) + voice(at - 1)) / 2;
            amp.push((1.5 + 26 * s) * Math.sin(Math.PI * j / (n - 1)));
        }
        // Each half its own light: pine-teal above, rose below, closed at
        // either end and parted by a thread of light.
        const half = (sign) => {
            ctx.beginPath();
            ctx.moveTo(left, cy);
            for (let j = 0; j < n; j++) ctx.lineTo(left + j * dx, cy - sign * amp[j]);
            ctx.lineTo(right, cy);
        };
        const halves = [[1, "#286983", "#56949f"], [-1, "#b4637a", "#d7827e"]];
        for (const [sign, deep, soft] of halves) {
            let light = ctx.createLinearGradient(left, 0, right, 0);
            light.addColorStop(0, deep);
            light.addColorStop(1, soft);
            half(sign);
            ctx.closePath();
            ctx.globalAlpha = a * 0.3;
            ctx.fillStyle = light;
            ctx.fill();
            half(sign);
            ctx.globalAlpha = a;
            ctx.strokeStyle = light;
            ctx.lineWidth = 1.7;
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(left, cy);
        ctx.lineTo(right, cy);
        ctx.globalAlpha = a * 0.6;
        ctx.strokeStyle = "#fffaf3";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
}
