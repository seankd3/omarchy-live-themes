// omarchy-cinema contract 18
// Jarvis, Stark Workshop Blueprint: the arc reactor drawn as a drafting sheet
// on deep cobalt, centred on the focused window and sized to it. Hairline
// grid, dash-dot centre lines, a dimensioned dial and the reactor's coil and
// triangle; registration marks in the corners and rulers along the edges.
// The sheet answers the desktop as the workshop does (backdrop.frag): a
// dragged window leaves phantom outlines, landing runs a white-hot front
// through the grid, and the reactor below lights it.

const vec3 COBALT = vec3(0.024, 0.062, 0.128);
const vec3 DEEP = vec3(0.008, 0.022, 0.050);
const vec3 AMBER = vec3(1.0, 0.66, 0.22);
const vec3 GOLD = vec3(1.0, 0.80, 0.46); // amber's molten core
const vec3 HOT = vec3(0.88, 0.98, 1.0);
const vec2 HALO = vec2(0.28, 5.0);
const vec2 CRISP = vec2(0.20, 2.6);

// The light the glass reads: each colour's chroma raised by half in linear
// light, then each colour brighter than KNEE folded smoothly under CEILING,
// keeping its hue, so the schematic glows through the glass in its own
// cyan and amber, and the glass holds muted text at 4.5:1 over all of it.
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
const float KNEE = 0.08, CEILING = 0.13;
vec3 underGlass(vec3 c) {
    vec3 l = c * c;
    float y = dot(l, LUMA);
    l = max(vec3(y) + (l - y) * 1.5, 0.0);
    y = dot(l, LUMA);
    float over = max(y - KNEE, 0.0);
    float held = y - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    return sqrt(l * held / max(y, 1e-6));
}

vec2 reactor() {
    return vec2(resolution.x * 0.5, resolution.y * 1.15);
}

float dashes(float a, float r, float count, float duty, float turn) {
    float f = fract(a / TAU * count + turn);
    float aa = count / (TAU * max(r, 1.0)) * 1.5;
    return smoothstep(0.0, aa, f) * (1.0 - smoothstep(duty, duty + aa, f));
}

// An inked hairline `d` px away, `w` px wide, antialiased.
float ink(float d, float w) {
    return 1.0 - smoothstep(w * 0.5 - 0.5, w * 0.5 + 0.7, d);
}

// Distance to an equilateral triangle of half-side `r`, apex down.
float triangle(vec2 p, float r) {
    const float k = 1.7320508;
    p.x = abs(p.x) - r;
    p.y = p.y + r / k;
    if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) * 0.5;
    p.x -= clamp(p.x, -2.0 * r, 0.0);
    return -length(p) * sign(p.y);
}

// A corner bracket: arms `arm` px long along +x and +y from q = 0.
float bracket(vec2 q, float arm) {
    return min(segment(q, vec2(0.0), vec2(arm, 0.0)), segment(q, vec2(0.0), vec2(0.0, arm)));
}

// The drafting grid: 24 px squares, every fifth line heavier, a cross at
// each heavy intersection. Fine lines fade as the frost coarsens.
float grid(vec2 px, float crisp) {
    vec2 m = abs(fract(px / 24.0 + 0.5) - 0.5) * 24.0;
    vec2 M = abs(fract(px / 120.0 + 0.5) - 0.5) * 120.0;
    float minor = max(ink(m.x, 1.0), ink(m.y, 1.0)) * 0.07 * crisp;
    float major = max(ink(M.x, 1.2), ink(M.y, 1.2)) * 0.16;
    float cross = ink(min(M.x, M.y), 1.6) * step(max(M.x, M.y), 5.0) * 0.4 * crisp;
    return minor + major + cross;
}

// A dash-dot centre line along x, `len` px either side.
float centreLine(vec2 p, float len) {
    float f = fract(p.x / 44.0);
    float on = step(f, 0.62) + step(0.74, f) * step(f, 0.8);
    return ink(abs(p.y), 1.0) * on * step(abs(p.x), len);
}

// The arc reactor's schematic round c, sized by reach: its triangle, ten
// coil cells, the inner rings, and the dimensioned dial out past the window.
vec3 schematic(vec2 p, float reach, vec3 cyan, float swing, float crisp) {
    vec3 light = vec3(0.0);
    float r = length(p);
    float a = atan(p.y, p.x);
    float Rg = reach * 0.45;

    if (r < Rg * 1.1) {
        float spin = cycle(90.0) * TAU + swing;
        vec2 q = vec2(cos(spin) * p.x + sin(spin) * p.y, -sin(spin) * p.x + cos(spin) * p.y);
        float tri = abs(triangle(q, Rg * 0.46));
        light += cyan * glowLine(tri, 1.2, HALO) * 0.7;
        light += cyan * glowLine(abs(triangle(q, Rg * 0.38)), 0.8, CRISP) * 0.22;
        // Ten coil cells between two rings, outlined.
        float cells = 10.0;
        float f = fract((a + spin * 0.5) / TAU * cells) - 0.5;
        float across = (abs(f) - 0.4) * TAU / cells * r;
        float radial = abs(r - Rg * 0.8) - Rg * 0.11;
        float cell = abs(max(across, radial));
        light += cyan * glowLine(cell, 1.0, HALO) * 0.5;
        light += cyan * (glowLine(abs(r - Rg), 1.2, HALO) * 0.6 + glowLine(abs(r - Rg * 0.58), 0.8, CRISP) * 0.3);
    }

    // The dial: 72 ticks every 5 degrees, every sixth longer, and a hairline.
    float R = reach * 1.06;
    float out_ = r - R;
    if (out_ > -2.0 && out_ < 18.0) {
        float turned = a - swing;
        float fine = dashes(turned, r, 72.0, 0.07, 0.0) * step(out_, 6.0);
        float major = dashes(turned, r, 12.0, 0.012, 0.0) * step(out_, 14.0);
        light += cyan * max(fine * 0.42, major * 0.75) * step(0.0, out_) * crisp;
        light += cyan * glowLine(abs(out_), 0.8, CRISP) * 0.34;
    }
    // The compass: a second track with an amber sweep running round it.
    float R2 = reach * 1.16;
    float d2 = abs(r - R2);
    if (d2 < 24.0) {
        light += cyan * glowLine(d2, 0.7, CRISP) * 0.14 * dashes(a, r, 180.0, 0.55, 0.0);
        float ahead = fract((a - swing) / TAU - cycle(30.0));
        float tail = exp(-ahead * 18.0) * smoothstep(0.0, 0.004, ahead);
        light += mix(AMBER, GOLD, exp(-ahead * 90.0)) * glowLine(d2, 1.6, CRISP) * tail;
    }

    // Dash-dot centre lines through the middle, and a diameter dimension
    // beneath the dial with its end ticks.
    light += cyan * (centreLine(p, reach * 1.32) + centreLine(p.yx, reach * 1.32)) * 0.26 * crisp;
    float dim = reach * 1.26;
    float dl = ink(abs(p.y - dim), 1.0) * step(abs(p.x), R) * 0.3;
    float ends = ink(abs(abs(p.x) - R), 1.0) * step(abs(p.y - dim), 7.0) * 0.6;
    light += cyan * (dl + ends) * crisp;
    return light;
}

// The registration marks: a bracket and a target in each corner of the
// sheet, below the bar, and rulers along its left and bottom edges.
vec3 marks(vec2 px, vec3 cyan) {
    vec3 light = vec3(0.0);
    float top = reserved.x;
    vec2 edge = vec2(min(px.x, resolution.x - px.x), min(px.y - top, resolution.y - px.y));
    vec2 q = edge - 26.0;
    if (max(q.x, q.y) < 64.0) {
        light += cyan * glowLine(bracket(q, 46.0), 0.9, CRISP) * 0.55;
        vec2 t = q - 16.0;
        float target = min(abs(length(t) - 5.5), min(abs(t.x), abs(t.y)) + step(9.0, max(abs(t.x), abs(t.y))) * 99.0);
        light += cyan * glowLine(target, 0.8, CRISP) * 0.42;
    }
    float along = px.y;
    float rule = abs(fract(along / 24.0 + 0.5) - 0.5) * 24.0;
    float long_ = step(abs(fract(along / 120.0 + 0.5) - 0.5) * 120.0, 1.0);
    if (px.x < 14.0 && px.y > top + 80.0 && px.y < resolution.y - 80.0)
        light += cyan * ink(rule, 1.0) * step(px.x, 4.0 + 6.0 * long_) * 0.4;
    float rx = abs(fract(px.x / 24.0 + 0.5) - 0.5) * 24.0;
    float lx = step(abs(fract(px.x / 120.0 + 0.5) - 0.5) * 120.0, 1.0);
    if (resolution.y - px.y < 14.0 && px.x > 80.0 && px.x < resolution.x - 80.0)
        light += cyan * ink(rx, 1.0) * step(resolution.y - px.y, 4.0 + 6.0 * lx) * 0.4;
    return light;
}

// A moving window's wake: phantom outlines (long dash, two short) where it
// just was, the grid lit where it swept (`lit`). Gone when it stops.
vec3 afterimage(vec2 px, Window w, vec3 cyan, inout float lit) {
    vec3 light = vec3(0.0);
    float speed = length(w.velocity);
    if (speed >= 40.0 && w.d > 0.0 && edgeDistance(w) < glowReach(4.0 * 0.28, 7.5) + speed * 0.16) {
        vec3 tint = w.i == focusedIndex ? mix(cyan, HOT, 0.35) : cyan;
        float k = wakeStrength(w, 1200.0);
        float wash = 0.0;
        for (int g = 1; g <= 4; g++) {
            vec4 ghost = ago(w, 0.04 * float(g));
            float d = rectDistance(px, ghost, w.rounding);
            float fade = 1.0 - 0.22 * float(g);
            wash = max(wash, (1.0 - smoothstep(-30.0, 30.0, d)) * fade);
            vec2 q = px - ghost.xy - ghost.zw * 0.5;
            float f = fract((abs(q.x) * ghost.w > abs(q.y) * ghost.z ? q.y : q.x) / 36.0);
            float phantom = step(f, 0.5) + step(0.62, f) * step(f, 0.7) + step(0.82, f) * step(f, 0.9);
            if (abs(d) < glowReach(0.4, 7.5))
                light += tint * glowLine(abs(d), 1.4, HALO) * phantom * fade * 1.3 * k;
        }
        light += tint * wash * 0.18 * k;
        lit += 3.0 * wash * k;
    }
    return light;
}

// The sheet answering what happened lately, as backdrop.frag's answers():
// the light it adds and how much brighter the grid shows (`lit`).
vec3 answers(vec2 px, vec3 cyan, out float lit) {
    vec3 light = vec3(0.0);
    lit = 0.0;
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.2) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            vec2 q = px - e.xy;
            float front = closingFront(px, e);
            if (front > 120.0) continue;
            light += cyan * (glowLine(front, 1.2, HALO) * dashes(atan(q.y, q.x), length(q), 40.0, 0.5, 0.0) * 0.5 + 0.1 * exp(-front / 24.0)) * swell(age, 0.1, 0.9);
            continue;
        }
        vec4 rect = impulseRect(k);
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 320.0) continue;
        if (kind == OPEN) {
            if (age > 0.7) continue;
            float on = openingFront(d, age);
            vec2 q = px - rect.xy - rect.zw * 0.5;
            float dash = dashes(atan(q.y, q.x), length(q), 72.0, 0.5, 0.0);
            light += cyan * (glowLine(on, 1.2, HALO) * dash * 0.6 + 0.12 * exp(-on / 20.0)) * swell(age, 0.15, 0.7);
        } else if (kind == LAND) {
            float front = abs(d - age * 480.0);
            float glow = (1.0 - smoothstep(0.0, 1.2, age)) * exp(-age * 1.5) * e.w;
            light += (HOT * glowLine(front, 2.0, HALO) * 1.5 + cyan * 0.6 * exp(-front / 50.0)) * glow;
            lit += 6.0 * exp(-front / 36.0) * glow;
            light += mix(HOT, cyan, 0.4) * exp(-d / 60.0) * exp(-age * 5.0) * 2.0 * e.w;
        } else if (kind == FOCUS) {
            light += mix(cyan, AMBER, 0.35) * 0.35 * focusWarmth(d, e);
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    vec3 cyan = accent;
    vec2 arc = reactor();
    Seen seen = UNSEEN;
    float near = 0.0, shadow = 0.0, swept = 0.0;
    vec3 after = vec3(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        near += exp(-max(w.d, 0.0) / 110.0);
        shadow = max(shadow, windowShadow(px, w, w.rect.xy + w.rect.zw * 0.5 - arc + vec2(0.0, -1e-3), 30.0 + 48.0 * w.lift, 20.0 + 36.0 * w.lift));
        after += afterimage(px, w, cyan, swept);
    }
    near = min(near, 1.0);
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    float shade = 1.0 - 0.8 * shadow;
    float crisp = 1.0 - smoothstep(0.8, 3.0, spread);

    float lit;
    vec3 light = answers(px, cyan, lit) + after;
    lit += swept;

    // A dragged window pulls the sheet: the schematic most, the grid less.
    vec2 pulled = focusVelocity();
    vec2 world = px + pulled * 0.003;
    float swing = clamp(pulled.x * 0.00016, -0.4, 0.4);

    vec2 c = focusAlpha > 0.0 ? focused.xy + focused.zw * 0.5 : resolution * 0.5;
    float reach = focusAlpha > 0.0 ? length(focused.zw) * 0.5 : resolution.y * 0.42;
    vec2 p = px + pulled * 0.01 - c;

    // Cobalt paper, lifted round the schematic and lit from the reactor below.
    float arcGlow = exp(-length(px - arc) / (resolution.y * 0.72));
    vec3 base = mix(DEEP, COBALT, exp(-length(p) / (reach * 1.9)) * mix(1.0, shade, 0.6));
    base += cyan * arcGlow * 0.04 * shade;

    light += cyan * grid(world, crisp) * (0.55 + 0.6 * near + lit) * shade;
    light += schematic(p, reach, cyan, swing, crisp);

    // The reactor's heart, warming with the voice, and a ring the voice
    // pushes out.
    float Rg = reach * 0.45;
    float r = length(p);
    vec3 heart = mix(cyan, mix(HOT, AMBER, 0.35), voice * 0.65);
    light += heart * exp(-r / (Rg * 0.3)) * (0.16 + 0.25 * voice);
    if (voice > 0.005)
        light += mix(cyan, AMBER, 0.45) * glowLine(abs(r - Rg * (1.08 + 0.12 * voice)), 1.3, HALO) * voice * 0.55;

    light += marks(px, cyan) * crisp;
    light += mix(cyan, AMBER, 0.35) * exp(-max(seen.focus, 0.0) / 140.0) * (1.0 - inside) * 0.1 * shade;

    // The glass catches the reactor's light along its lower edge.
    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        vec4 rr = o.rect;
        light += mix(cyan, HOT, 0.5) * (0.08 * glassStreak(px, rr) + 0.22 * exp(-(rr.y + rr.w - px.y) / 90.0)) * o.alpha;
    }

    float below;
    if (atBar(px, below)) {
        base = mix(base, DEEP, 0.6 * step(below, 0.0));
        light += cyan * glowLine(abs(below), 1.0, CRISP) * 0.55;
        float tick = ink(abs(fract(px.x / 24.0 + 0.5) - 0.5) * 24.0, 1.0);
        light += cyan * tick * step(0.0, below) * step(below, 4.0 + 5.0 * step(abs(fract(px.x / 120.0 + 0.5) - 0.5) * 120.0, 1.0)) * 0.4;
        float marker = exp(-abs(px.x - cycle(12.0) * resolution.x) / (50.0 + 30.0 * voice));
        light += AMBER * marker * glowLine(abs(below), 2.0, HALO) * (0.9 + 0.4 * voice);
    }

    vec2 lens = px / resolution - 0.5;
    light *= 1.0 - 0.5 * dot(lens, lens);
    // Drawn coarse, the world is the glass's alone (its frost and the
    // frames' sides), and it is folded to the light the glass reads.
    vec3 col = base + (1.0 - exp(-light * 1.4));
    return vec4(spread > 0.0 ? underGlass(col) : col, 1.0);
}

// Each window's edge: glass bending the sheet behind it, a hairline rim, and
// drafting brackets at its corners. The focused window's rim runs from cyan
// to molten amber facing the reactor; its brackets are gold.
vec4 frame(vec2 px, Window w) {
    vec4 r = w.rect;
    float d = edgeDistance(w);
    if (d < -2.0 || d > 24.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    float flare = windowFlare(w.i, 0.55);
    float diag = clamp(dot(px - r.xy, vec2(0.7071)) / max((r.z + r.w) * 0.7071, 1.0), 0.0, 1.0);
    vec3 tint = focus ? mix(vec3(0.30, 0.82, 1.0), AMBER, smoothstep(0.2, 0.95, diag)) : vec3(0.16, 0.42, 0.62);
    vec2 n = edgeNormal(px, r, w.rounding);
    vec3 behind = worldAt(px - n * 10.0).rgb;
    float edge = glassSide(d, 4.5);
    float rim = glowLine(abs(d - 0.5), 0.9, CRISP) * (focus ? 0.9 : 0.55) * (1.0 + 0.4 * w.lift + 0.5 * flare);
    vec2 cq = abs(px - r.xy - r.zw * 0.5) - r.zw * 0.5;
    float br = bracket(-(cq - 7.0), 26.0);
    vec3 brTint = focus ? mix(AMBER, GOLD, 0.5 + 0.3 * flare) : vec3(0.22, 0.6, 0.82);
    float brLine = glowLine(br, 1.4, CRISP) * (focus ? 1.0 : 0.6);
    float halo = exp(-max(d, 0.0) / 9.0) * step(0.0, d) * (focus ? 0.16 + 0.12 * flare : 0.04);
    vec3 col = behind * edge * 0.95 * (1.0 - 0.75 * min(rim + brLine, 1.0)) + 1.0 - exp(-(tint * (rim + halo) + brTint * brLine) * 1.15);
    float a = clamp(max(edge * 0.9, min(rim + brLine, 1.0)), 0.0, 1.0);
    return vec4(col, a);
}
