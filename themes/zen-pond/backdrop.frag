// omarchy-cinema contract 17
// Zen Pond: still ink-jade water over a dark bed, crossed by two koi, gold
// and vermilion, gliding beneath the surface (seen sharp between the
// windows, glowing through the glass). Sunlight through the surface draws a
// fine net of caustics on the bed, and every window floats on the water like
// a raft of glass, ringed by razor-thin ripples that spread from its edge.
// Dragging a window carves a V-shaped wake behind it; landing, opening,
// closing and focus send rings across the pond; speaking stands rings round
// the focused raft. Each frame is a wet meniscus bending the water.

const vec3 DEEP      = vec3(0.005, 0.018, 0.022);
const vec3 INK       = vec3(0.012, 0.046, 0.050);
const vec3 JADE      = vec3(0.20, 0.72, 0.60);
const vec3 AQUA      = vec3(0.56, 0.96, 0.88);
const vec3 GOLD      = vec3(1.00, 0.66, 0.24);
const vec3 VERMILION = vec3(0.96, 0.30, 0.12);
const vec3 PEARL     = vec3(0.98, 0.95, 0.88);
const vec3 LUMA      = vec3(0.2126, 0.7152, 0.0722);
// How far apart the ripples round a raft run, and how far they reach.
const float RING   = 34.0;
const float RIPPLE = 150.0;
// A koi's length, in px.
const float KOI = 170.0;
// Under the glass the world stays below this sRGB luma.
const float CEILING = 0.30;
// The sun, as the way a slope must lean to flash it back.
const vec2 SUN = vec2(-0.6, -0.8);

// sin(TAU x) to within 6%, as two parabolas.
float wave(float x) {
    float u = fract(x) * 2.0 - 1.0;
    return 4.0 * u * (abs(u) - 1.0);
}

// Behind glass, held under CEILING with a soft knee, in its own hue.
vec3 underGlass(vec3 c) {
    float y = sqrt(dot(c * c, LUMA)), knee = CEILING * 0.55;
    if (y <= knee) return c;
    float t = (y - knee) / (CEILING - knee);
    return c * ((knee + (CEILING - knee) * t / (1.0 + t)) / y);
}

// A koi, its middle at c, swimming along h (unit), its body `len` px long,
// its tail beating at `beat`, edges `aa` (of its length) soft: how much of
// its body and of its fins cover px, and how far across its body px is (0 on
// its spine, 1 at its side).
vec3 koi(vec2 px, vec2 c, vec2 h, float len, float beat, float aa) {
    vec2 rel = (px - c) / len;
    float u = dot(rel, h);
    float back = 0.5 - u;
    float v = dot(rel, vec2(-h.y, h.x)) - 0.06 * wave(beat - u * 0.7) * back * back;
    // A spindle with a blunt head, tapering to the tail's root.
    float t = clamp(2.0 * u, -1.0, 1.0);
    float half_ = 0.15 * max(t > 0.0 ? 1.0 - t * t * t * t : 1.0 - t * t, 0.0) + (abs(t) < 1.0 ? 0.012 : 0.0);
    float body = clamp((half_ - abs(v)) / aa + 0.5, 0.0, 1.0) * clamp(half_ / aa, 0.0, 1.0);
    // The tail's fan behind it, forked, and the two pectoral fins.
    float s = -0.5 - u;
    float tail = s > 0.0 && s < 0.26 ? clamp(((0.02 + 0.85 * s) - abs(v)) / aa + 0.5, 0.0, 1.0) * clamp((abs(v) - 2.4 * s + 0.4) / aa, 0.0, 1.0) : 0.0;
    vec2 f = vec2(u - 0.21 + abs(v) * 0.55, abs(v) - 0.19);
    float fins = max(tail, clamp((0.075 - length(f * vec2(2.4, 1.0))) / aa + 0.5, 0.0, 1.0));
    return vec3(body, fins, abs(v) / max(half_, 0.01));
}

// What happened lately, as ring field on the pond: landing and closing a
// ring running outward, opening one settling onto the new raft, focus a
// swell along it.
float pondAnswers(vec2 px, inout vec3 light) {
    float rings = 0.0;
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        if (e.z > 2.4) break;
        float d = kind == CLOSE ? length(px - e.xy) - 30.0 : impulseDistance(px, k);
        if (d < -3.0) continue;
        d = max(d, 0.0);
        if (kind == LAND || kind == CLOSE) {
            float front = d - e.z * (kind == LAND ? 270.0 : 210.0);
            float env = max(1.0 - abs(front) / 120.0, 0.0) * (kind == LAND ? max(1.0 - e.z * 0.45, 0.0) * e.w : swell(e.z, 0.08, 2.0));
            rings += env * env * wave(front / 26.0);
            light += (kind == LAND ? AQUA : JADE) * env * env * env * 0.22;
        } else if (kind == OPEN) {
            float front = openingFront(d, min(e.z, 0.7));
            float env = max(1.0 - front / 40.0, 0.0) * swell(e.z, 0.12, 1.15);
            light += JADE * env * env * env * 0.3;
        } else if (kind == FOCUS) {
            float warm = focusWarmth(d, e);
            rings += warm * wave(d / 22.0 - e.z * 1.5);
            light += GOLD * warm * 0.3;
        }
    }
    return rings;
}

vec4 backdrop(vec2 px) {
    // At full size, behind an opaque window's glass the world is the
    // frost's alone (the plugin draws it there only where the window does
    // not cover it): still water will do. Most of the screen is behind the
    // focused window.
    if (spread == 0.0 && focusedIndex >= 0) {
        Window f = window(px, focusedIndex);
        if (f.d < -3.0 && f.alpha >= 1.0) return vec4(INK, 1.0);
    }
    // One pass over the windows reaching px, in index order so that what
    // the plugin says of each is read once for every pixel drawn together:
    // the nearest raft edge (its ripples), the focused raft, and the wake a
    // moving raft carves.
    float edge = FAR, dFocus = FAR, deep = 0.0, wake = 0.0;
    uint left = windowsAt(px);
    for (int i = 0; i < windowCount; i++) {
        if (i < 32 && (left & (1u << i)) == 0u) continue;
        Window w = window(px, i);
        edge = min(edge, w.d + 200.0 * (1.0 - w.alpha));
        if (w.d < -3.0) deep = max(deep, w.alpha);
        if (i == focusedIndex) dFocus = w.d;
        float speed2 = dot(w.velocity, w.velocity);
        if (speed2 > 35.0 * 35.0 && w.d > 0.0) {
            // A Kelvin wedge opening at 20 degrees from the raft's sides,
            // its chevrons running back along it.
            float speed = sqrt(speed2);
            vec2 along = w.velocity / speed, across = vec2(-along.y, along.x);
            vec2 rel = px - w.rect.xy - w.rect.zw * 0.5;
            float behind = -dot(rel, along) - 0.5 * dot(abs(along), w.rect.zw) * 0.65;
            float side = abs(dot(rel, across)) - 0.5 * dot(abs(across), w.rect.zw) - max(behind, 0.0) * 0.36;
            float cone = max(1.0 - abs(side) / (24.0 + max(behind, 0.0) * 0.1), 0.0) * max(1.0 - max(behind, 0.0) / 190.0, 0.0);
            wake += cone * cone * smoothstep(-30.0, 10.0, behind) * wakeStrength(w, 1200.0) * wave(behind / 30.0 + abs(dot(rel, across)) / 40.0 - cycle(1.0) * 2.0);
        }
    }
    if (spread == 0.0 && deep >= 1.0) return vec4(INK, 1.0);
    edge = max(edge, 0.0);

    // Ripples spreading from every raft's edge, fading as they go, and from
    // the voice round the focused raft: their height, as a wave of phase.
    float fade = max(1.0 - edge / RIPPLE, 0.0);
    float phase = edge / RING - cycle(6.0);
    float rings = fade * fade;
    if (voice > 0.005 && focusAlpha > 0.0) {
        float near = max(1.0 - abs(dFocus) / 220.0, 0.0);
        rings += voice * focusAlpha * near * 1.4;
        phase = mix(phase, abs(dFocus) / 22.0 - cycle(1.0) * 3.0, near * min(voice * 3.0, 1.0));
    }
    vec3 light = vec3(0.0);
    float answered = impulseCount > 0 ? pondAnswers(px, light) : 0.0;

    // Light under the water: the bed darker in the middle of the pond, a
    // net of caustics on it where sunlight through the surface focuses.
    vec2 uv = px / resolution - 0.5;
    vec3 col = mix(INK, DEEP, min(dot(uv, uv) * 2.4, 1.0));
    vec2 p = px / 190.0;
    float a = wave(dot(p, vec2(0.80, 0.34)) + 0.24 * wave(dot(p, vec2(-0.30, 0.72)) + cycle(30.0)) + cycle(60.0));
    float b = wave(dot(p, vec2(-0.42, 0.86)) + 0.24 * wave(dot(p, vec2(0.76, 0.22)) - cycle(20.0)) - cycle(30.0));
    float pixel = max(spread, 0.8);
    float net = max(1.0 - abs(a + b) * (6.0 / pixel), 0.0);
    // Sunlight falls on the pond in slow broad patches; in the frost's world
    // the net stays faint, so the glass reads calm.
    float sun = 0.55 + 0.45 * wave(dot(px, vec2(0.6, 0.8)) / 1500.0 + cycle(60.0));
    col += mix(JADE, AQUA, 0.3) * net * (0.10 + 0.05 * net) * sun * (spread > 0.0 ? 0.35 : 1.0);
    col *= 0.8 + 0.3 * sun;

    // Two koi glide beneath the surface on slow figure eights, drawn toward
    // the focused raft: luminous gold saddled with vermilion, rounded by the
    // light along their spines, a soft glow round them in the water.
    vec2 mid = mix(resolution * 0.5, focused.xy + focused.zw * 0.5, 0.4 * focusAlpha);
    float aa = 1.5 * pixel / KOI;
    for (int k = 0; k < 2; k++) {
        float s = cycle(k == 0 ? 60.0 : 90.0) + float(k) * 0.37;
        vec2 R = resolution * (k == 0 ? vec2(0.30, 0.26) : vec2(0.34, 0.22));
        vec2 c = mid + R * vec2(wave(s), wave(2.0 * s + 0.1) * 0.6);
        vec2 rel = px - c;
        float r2 = dot(rel, rel) / (KOI * KOI);
        if (r2 > 0.64) continue;
        vec2 h = normalize(vec2(R.x * wave(s + 0.25), R.y * 1.2 * wave(2.0 * s + 0.35)));
        vec3 f = koi(px, c, h, KOI, cycle(1.0) * 1.5 + float(k) * 0.4, aa);
        float u = dot(rel, h) / KOI;
        float mark = smoothstep(0.05, 0.3, wave(u * 1.6 + float(k) * 0.31 + 0.1) + 0.7 * wave(dot(rel, vec2(-h.y, h.x)) / KOI * 2.4 + float(k) * 0.5));
        vec3 skin = mix(GOLD, VERMILION, mark) * (1.0 - 0.45 * f.z * f.z) * (0.95 - 0.35 * u);
        col += GOLD * max(1.0 - r2 * 2.2, 0.0) * (spread > 0.0 ? 0.14 : 0.05);
        col = mix(col, mix(skin, JADE, 0.1), f.x * 0.94);
        col = mix(col, mix(GOLD, PEARL, 0.55) * 0.85, f.y * (1.0 - f.x) * 0.5);
    }

    // The surface: ripples' crests and the wake flash the sun as fine lines
    // of light, the water's own sheen over everything.
    float ripple = rings * wave(phase) + answered + wake;
    float crest = rings * max(1.0 - abs(fract(phase) - 0.25) * RING / (1.2 * pixel), 0.0);
    col += AQUA * (crest * 0.32 + max(ripple, 0.0) * 0.05 + max(wake, 0.0) * 0.25);

    // Warm koi-gold light along the focused raft, breathing.
    if (dFocus > 0.0 && dFocus < 100.0) {
        float x = 1.0 - dFocus / 100.0;
        light += mix(JADE, GOLD, 0.6) * x * x * x * focusAlpha * (0.10 + 0.04 * wave(cycle(8.0)) + 0.14 * voice + 0.28 * windowFlare(focusedIndex, 0.7));
    }
    // A thread of jade under the bar.
    float below;
    if (atBar(px, below)) light += JADE * glowLine(abs(below), 1.1) * 0.2;

    col += light * (1.0 - col);
    // Drawn coarse (spread above 0) the world is the glass's alone: held
    // under it.
    return vec4(spread > 0.0 ? underGlass(col) : col, 1.0);
}

// A wet meniscus clinging to each raft's bevel: the pond bent through the
// glass's side, a bright rim catching the sky along the top, and for the
// focused raft a jade-to-gold halo.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 24.0) return vec4(0.0);
    vec4 r = w.rect;
    vec2 n = edgeNormal(px, r, w.rounding);
    bool focus = w.i == focusedIndex;
    float side = glassSide(d, 8.0);
    vec3 behind = worldAt(px - n * (6.0 + 6.5 * side)).rgb;
    float rim = 1.0 - smoothstep(0.5, 1.8, abs(d - 0.5));
    float high = clamp((r.y + r.w - px.y) / max(r.w, 1.0), 0.0, 1.0);
    float glint = 0.72 + 0.28 * clamp(-n.y, 0.0, 1.0);
    vec3 tint = focus ? mix(JADE, GOLD, 0.2 + 0.65 * high) : mix(vec3(0.16, 0.36, 0.40), vec3(0.28, 0.54, 0.56), high);
    float halo = focus ? exp(-max(d, 0.0) / 10.0) * step(0.0, d) * (0.20 + 0.12 * w.lift + 0.22 * windowFlare(w.i, 0.7)) : 0.0;
    vec3 col = behind * 1.35 * side * 0.85 + tint * rim * glint + tint * halo;
    float a = clamp(max(max(side * 0.85, rim * glint), halo), 0.0, 1.0);
    return vec4(col, a);
}
