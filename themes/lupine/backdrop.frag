// omarchy-cinema contract 17
// Lupine: the wallpaper Omarchy shows, the cherry blossom, pastel clouds or
// blue silk wave, kept bright and clear in one cool light. It breathes a
// hair closer and back and leans toward the focus while soft airy bokeh
// drifts up through it. Windows are clear glass slabs standing in that air:
// the wallpaper reads through them in daylight, only its darker tones lifted,
// and they bend it round their edges and cast a soft caustic of light beside
// them, which lags behind a dragged slab. Opening draws a crisp
// cobalt outline in, closing sends a square front out, a landing throws
// alignment guides out along the window's edges, and dictation brightens the
// bokeh over a cobalt baseline. Focus is one crisp cobalt rule and a caustic
// tinted cobalt.

const vec3 WHITE = vec3(1.0);
const vec3 RULE = vec3(0.741, 0.741, 0.741);
const vec3 COBALT = vec3(0.196, 0.392, 0.922);
const vec3 SKY = vec3(0.329, 0.510, 1.0);
const vec2 LIGHT = vec2(0.45, 0.89);

// The wallpaper at q as the plane holds it: 2% closer than Omarchy draws
// it, so it can lean, breathing 0.5% closer and back every 30 s; four taps a
// pixel on the exposed backdrop, single tap behind frosted glass or coarse.
vec3 room(vec2 q, bool fast) {
    vec2 c = resolution * 0.5;
    vec2 at = c + (q - c) / (1.02 + 0.005 * sin(cycle(30.0) * TAU));
    if (fast) return wallpaperAt(at);
    return 0.25 * (wallpaperAt(at + vec2(-0.125, -0.375)) + wallpaperAt(at + vec2(0.375, -0.125))
                 + wallpaperAt(at + vec2(0.125, 0.375)) + wallpaperAt(at + vec2(-0.375, 0.125)));
}

// Where the plane leans: a few px toward the focus and against how fast it
// moves, as the eye follows it.
vec2 lean() {
    vec2 toward = (focused.xy + focused.zw * 0.5 - resolution * 0.5) * 0.010 * focusAlpha;
    vec2 p = toward - focusVelocity() * 0.006;
    float len = length(p);
    return len > 12.0 ? p * 12.0 / len : p;
}

// Airy bokeh: soft discs of out-of-focus light rising slowly through the
// air, a cell's height a period, each with the faint bright rim a lens
// gives. x its light, y its rim.
vec2 bokeh(vec2 px, float cell, float seconds, float seed) {
    vec2 q = px + vec2(sin(px.y * 0.004 + cycle(seconds * 2.0) * TAU) * 14.0, cycle(seconds) * cell);
    vec2 g = floor(q / cell);
    if (hash(g + seed) > 0.32) return vec2(0.0);
    vec2 at = (g + 0.3 + 0.4 * vec2(hash(g + seed + 3.0), hash(g + seed + 7.0))) * cell;
    float r = cell * (0.08 + 0.14 * hash(g + seed + 11.0));
    float d = length(q - at) - r;
    float soft = 2.5 + spread;
    float disc = 1.0 - smoothstep(-soft, soft, d);
    float rim = exp(-abs(d + 1.5) / 2.0);
    float twinkle = 0.6 + 0.4 * sin(cycle(12.0) * TAU + hash(g + seed + 5.0) * TAU);
    return vec2(disc, rim) * twinkle;
}

// The plane at q: the wallpaper with the bokeh drifting over it, brighter
// while dictating. Behind frosted glass or drawn coarse, skip fine bokeh discs.
vec3 plane(vec2 px, vec2 q, bool fast) {
    vec3 col = room(q, fast);
    if (fast) return col;
    vec2 b = bokeh(px, 180.0, 60.0, 1.0) + bokeh(px, 110.0, 40.0, 17.0) * 0.7;
    float lift = 1.0 + 0.8 * voice;
    col = mix(col, WHITE, min(b.x * 0.11 + b.y * 0.08, 1.0) * lift);
    return col;
}

// The wallpaper as the glass frosts it: each tone darker than FLOOR (luma)
// lifted toward white in its own hue, on a soft knee, so the frost behind
// muted ink always holds 4.5:1 by itself; lighter tones pass as they are.
const float FLOOR = 0.56;
vec3 daylight(vec3 c) {
    float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float low = max(y, FLOOR - 0.12), d = clamp(FLOOR + 0.12 - low, 0.0, 0.24);
    float t = low + d * d / 0.48;
    return 1.0 - (1.0 - c) * (1.0 - t) / max(1.0 - y, 0.001);
}

// Brief answers: x plane light, y cobalt line.
vec2 answers(vec2 px) {
    vec2 a = vec2(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        float age = e.z;
        if (age > 1.4) break;
        int kind = impulseKinds[k];
        if (kind == CLOSE) {
            if (age > 0.9) continue;
            vec2 o = abs(px - e.xy);
            float front = abs(max(o.x, o.y) - 30.0 - age * 280.0);
            if (front > 80.0) continue;
            float g = swell(age, 0.06, 0.9);
            a.y += (1.0 - smoothstep(0.4, 1.3, front)) * 0.7 * g;
            a.x += exp(-front / 24.0) * 0.35 * g;
            continue;
        }
        if (kind == LAND) {
            // Alignment guides run out from the window's four edges.
            vec4 r = impulseRect(k);
            float g = exp(-age * 2.4) * e.w;
            vec2 lo = r.xy, hi = r.xy + r.zw;
            float outX = max(max(lo.x - px.x, px.x - hi.x), 0.0);
            float outY = max(max(lo.y - px.y, px.y - hi.y), 0.0);
            float reach = 40.0 + age * 900.0;
            float vert = min(abs(px.x - lo.x), abs(px.x - hi.x));
            float horz = min(abs(px.y - lo.y), abs(px.y - hi.y));
            float guide = (1.0 - smoothstep(0.3, 1.1, vert)) * step(0.5, outY) * (1.0 - smoothstep(reach * 0.6, reach, outY))
                        + (1.0 - smoothstep(0.3, 1.1, horz)) * step(0.5, outX) * (1.0 - smoothstep(reach * 0.6, reach, outX));
            a.y += guide * 0.55 * g;
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 300.0) continue;
        if (kind == OPEN) {
            if (age > 0.7) continue;
            float on = openingFront(d, age);
            float g = swell(age, 0.1, 0.7);
            a.y += (1.0 - smoothstep(0.4, 1.3, on)) * 0.8 * g;
            a.x += exp(-on / 16.0) * 0.3 * g;
        } else if (kind == FOCUS) {
            a.y += 0.35 * focusWarmth(d, e);
        }
    }
    return a;
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float shadow = 0.0, caustic = 0.0, focusCaustic = 0.0, focusRounding = 0.0;
    vec2 bend = vec2(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float edge = edgeDistance(w);
        // The slab bends the plane round its edges.
        if (edge > 0.0 && edge < 60.0) bend += edgeNormal(px, w.rect, w.rounding) * 6.0 * exp(-edge / 14.0) * w.alpha;
        shadow = max(shadow, windowShadow(px, w, LIGHT, 6.0 + 10.0 * w.lift, 5.0 + 12.0 * w.lift));
        // Its caustic: soft light thrown beside it along the light, trailing
        // a moving slab.
        vec2 lag = -w.velocity * 0.05;
        float lagLength = length(lag);
        lag *= lagLength > 90.0 ? 90.0 / lagLength : 1.0;
        float c = rectDistance(px - LIGHT * (12.0 + 8.0 * w.lift) - lag, w.rect, w.rounding);
        float line = exp(-abs(c) / 5.0) * smoothstep(2.0, 8.0, edge) * w.alpha;
        caustic = max(caustic, line);
        if (w.i == focusedIndex) {
            focusCaustic = line;
            focusRounding = w.rounding;
        }
    }

    float nearest = seen.nearest;
    float inside = 1.0 - smoothstep(-1.0, 1.0, nearest);
    bool fast = spread > 0.0 || inside > 0.99;

    vec3 world = plane(px, px - lean() - bend, fast);
    vec3 col = world;
    vec2 a = (impulseCount > 0 && !fast) ? answers(px) : vec2(0.0);

    // Dictation: a cobalt baseline brightening along the foot of the plane.
    if (voice > 0.005) {
        float fromFoot = max(resolution.y - px.y, 0.0);
        col = mix(col, mix(SKY, WHITE, 0.55), exp(-fromFoot / (24.0 + 70.0 * voice)) * voice * 0.6);
        col = mix(col, COBALT, (1.0 - smoothstep(0.5, 1.5, abs(fromFoot - 3.0))) * voice * 0.8);
    }

    if (nearest > -1.0) {
        col *= mix(vec3(1.0), vec3(0.86, 0.88, 0.94), shadow * 0.5);
        col = mix(col, WHITE, caustic * (1.0 - focusCaustic) * 0.35);
        col = mix(col, mix(SKY, WHITE, 0.4), focusCaustic * 0.3 * focusAlpha);

        float fd = focusAlpha > 0.0 ? rectDistance(px, focused, focusRounding) : FAR;
        if (fd > -1.0 && fd < 40.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.5) : 0.0;
            float glow = exp(-max(fd, 0.0) / 12.0) * (0.14 + 0.16 * flare) * focusAlpha;
            col = mix(col, mix(SKY, WHITE, 0.3), glow);
        }

        float clear = smoothstep(2.0, 6.0, nearest);
        col = mix(col, COBALT, min(a.y, 1.0) * 0.85 * clear);
        col = mix(col, WHITE, min(a.x, 1.0) * 0.7);
    }

    // Under the glass, daylight: the wallpaper itself, its darker tones lifted.
    if (inside > 0.0) {
        col = mix(col, daylight(world), inside);
    }

    // The bar: white, ruled off in cobalt.
    float below;
    if (atBar(px, below)) {
        col = mix(col, WHITE, 0.85 * step(below, 0.0));
        col = mix(col, COBALT, (1.0 - smoothstep(0.3, 1.0, abs(below - 0.5))) * 0.6);
    }
    return vec4(col, 1.0);
}

// Each window's edge: a crisp 1 px neutral rule at rest, glinting cobalt
// along its lit top; with focus, one 2 px cobalt rule. The slab's thickness splits the plane behind it into a
// faint prism, blue bent further than red.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 10.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float flare = windowFlare(w.i, 0.5);

    float edge = glassSide(d, 3.0);
    vec3 prism = vec3(worldAt(px + n * 5.0).r, worldAt(px + n * 7.0).g, worldAt(px + n * 9.0).b);
    prism = mix(prism, WHITE, 0.3);

    float line = focus
        ? (1.0 - smoothstep(1.0, 1.6, abs(d - 1.0))) * 1.0
        : (1.0 - smoothstep(0.3, 0.9, abs(d - 0.5))) * 0.9;
    // At rest the rule glints cobalt where the light from above meets it.
    float glint = max(-n.y, 0.0) * 0.45 + max(-n.x, 0.0) * 0.2;
    vec3 tint = focus ? mix(COBALT, SKY, 0.25 * flare) : mix(RULE, COBALT, glint);

    float a = clamp(max(edge * 0.65, line), 0.0, 1.0);
    vec3 col = prism * edge * 0.65 * (1.0 - line) + tint * line;
    return vec4(min(col, vec3(a)), a);
}
