// omarchy-cinema contract 18
// Evangelion, Unit-01's cage: the containment bay at rest. Violet gantry
// pillars stand in the dark, green running lights crawl down them, the
// cage's restraint bars cross between, and the bay is flooded to the knees
// with LCL that glows amber. Above, MAGI's three cores, Melchior, Balthasar
// and Casper, deliberate in turn. Each window is held in its own green
// containment field (specs/depth.md), lit by the floods overhead.

const vec3 VIOLET = vec3(0.34, 0.16, 0.72);
const vec3 EMERALD = vec3(0.45, 0.96, 0.28);
const vec3 LCL = vec3(1.0, 0.42, 0.05);
const vec3 FLOOD = vec3(0.86, 0.80, 1.0);
const float BAY = 384.0; // gantry pillars' spacing in pixels
// The bay's floods hang overhead: shadows fall straight down and a little
// right, and frames are brightest on their upper edge.
const vec2 LIGHT = vec2(-0.2, -0.98);

// The light the glass reads: each colour's chroma raised by half in linear
// light, then each colour brighter than KNEE folded smoothly under CEILING,
// keeping its hue, so the bay glows through the glass in
// violet, green and amber, and the glass holds muted text at 4.5:1 over
// all of it, at its rim too.
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
const float KNEE = 0.045, CEILING = 0.078;
vec3 underGlass(vec3 c) {
    vec3 l = c * c;
    float y = dot(l, LUMA);
    l = max(vec3(y) + (l - y) * 1.5, 0.0);
    y = dot(l, LUMA);
    float over = max(y - KNEE, 0.0);
    float held = y - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    return sqrt(l * held / max(y, 1e-6));
}

// Distance from a centre whose level lines are regular octagons.
float octagon(vec2 p) {
    p = abs(p);
    return max(max(p.x, p.y), (p.x + p.y) * 0.70710678);
}

// Distance from a rect's edge whose level lines outside it are the rect with
// its corners cut at 45 degrees: the containment field round a window.
float fieldDistance(vec2 px, vec4 rect) {
    vec2 q = abs(px - rect.xy - rect.zw * 0.5) - rect.zw * 0.5;
    return max(q.x, q.y) > 0.0 ? octagon(max(q, 0.0)) : max(q.x, q.y);
}

// Distance from the outline of a rect grown by `grow`, its corners cut at 45
// degrees `cut` pixels along each side.
float wallDistance(vec2 px, vec4 rect, float grow, float cut) {
    vec2 q = abs(px - rect.xy - rect.zw * 0.5) - rect.zw * 0.5 - grow;
    return max(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0), (q.x + q.y + cut) * 0.70710678);
}

// Where the LCL's surface lies at x, rising and rippling with your voice.
float surface(float x) {
    float calm = sin(x * 0.0042 + cycle(14.0) * TAU) * 5.0 + sin(x * 0.011 - cycle(9.0) * TAU) * 2.0;
    return resolution.y * (0.86 - 0.015 * voice) + calm * (1.0 + 2.5 * voice);
}

// MAGI's core k (0 to 2) at the apexes of a triangle above the middle: its
// centre, and how hard it deliberates now, 0.3 to 1, each in turn.
vec3 magi(int k) {
    float a = TAU * (float(k) / 3.0 - 0.25);
    vec2 c = vec2(resolution.x * 0.5, resolution.y * 0.4) + vec2(cos(a), sin(a)) * 230.0;
    float turn = fract(cycle(9.0) - float(k) / 3.0);
    return vec3(c, 0.3 + 0.7 * exp(-turn * 6.0) * smoothstep(0.0, 0.03, turn) + 0.4 * voice);
}

// The bay with no windows in it: what every window stands in front of.
// `veil` dims the fine linework behind glass, where the frost would only
// smear it.
vec3 bay(vec2 px, float veil) {
    float crisp = 1.0 - smoothstep(1.0, 3.5, spread);
    vec2 uv = px / resolution;
    // Three floods hang from the roof, their beams falling into the dark,
    // and a violet haze between them, deepest at the middle of the bay
    // where Unit-01 stands.
    vec3 light = VIOLET * (0.05 + 0.1 * exp(-uv.y * 2.4));
    for (int k = 0; k < 3; k++) {
        float x = (float(k) - 1.0) * 0.32 + 0.5;
        float spreadOut = 0.05 + 0.16 * uv.y;
        light += FLOOD * 0.075 * exp(-pow((uv.x - x) / spreadOut, 2.0)) * exp(-uv.y * 1.6) * (k == 1 ? 1.2 : 0.8);
    }
    light += VIOLET * 0.12 * exp(-pow((uv.x - 0.5) / 0.14, 2.0)) * smoothstep(0.15, 0.7, uv.y);

    // The gantry: a dark pillar every BAY px, violet rims down both its
    // sides, green running lights crawling down its face. Under the LCL it
    // shows only as a reflection.
    float s = surface(px.x);
    float under = px.y - s;
    float bx = mod(px.x + BAY * 0.5, BAY) - BAY * 0.5;
    float body = 1.0 - smoothstep(18.0, 20.0, abs(bx));
    float rims = glowLine(abs(abs(bx) - 19.0), 1.2) + 0.5 * glowLine(abs(abs(bx) - 8.0), 0.8);
    float above = under < 0.0 ? 1.0 : 0.35 * exp(-under / 70.0);
    light *= 1.0 - 0.6 * body * above;
    light += VIOLET * rims * 0.4 * crisp * veil * above;
    float run = fract((px.y - cycle(6.0) * 120.0) / 120.0);
    float lamp = (1.0 - smoothstep(0.0, 1.4, abs(bx) - 2.5)) * smoothstep(0.0, 0.03, run) * (1.0 - smoothstep(0.07, 0.12, run));
    light += EMERALD * lamp * 0.9 * crisp * veil * above;

    // The catwalk: one double rule across the bay, a green node where it
    // crosses each pillar.
    float y = resolution.y * 0.64, dy = abs(px.y - y);
    if (dy < 80.0) {
        light += VIOLET * (glowLine(abs(dy - 7.0), 1.0) * 0.36 * crisp * veil + exp(-dy / 26.0) * 0.07);
        light += EMERALD * exp(-length(vec2(bx, px.y - y)) / 8.0) * 1.1 * veil;
    }

    // MAGI: three octagonal cores, their outer and inner rings, twelve
    // ticks round each and the links between them; each glows up in its
    // turn.
    for (int k = 0; k < 3; k++) {
        vec3 m = magi(k);
        vec2 p = px - m.xy;
        float o = octagon(p);
        vec3 n = magi((k + 1) % 3);
        vec2 to = normalize(n.xy - m.xy);
        light += EMERALD * glowLine(segment(px, m.xy + to * 104.0, n.xy - to * 104.0), 1.0) * 0.32 * crisp * veil;
        if (o > 520.0) continue;
        float ring = glowLine(abs(o - 96.0), 1.5) + 0.6 * glowLine(abs(o - 60.0), 1.0);
        float tick = (1.0 - smoothstep(0.0, 1.0, abs(fract(atan(p.y, p.x) / TAU * 12.0) - 0.5) * o * 0.52 - 2.0)) * smoothstep(68.0, 70.0, o) * (1.0 - smoothstep(84.0, 86.0, o));
        light += EMERALD * (ring * 1.3 * veil + tick) * crisp * m.z;
        light += mix(EMERALD, VIOLET, 0.5) * exp(-o / 110.0) * 0.26 * m.z;
    }

    // The LCL: amber light from beneath a rippling skin, brightest just
    // under it, with slow caustics drifting through.
    float caustic = 0.5 + 0.5 * sin(px.x * 0.018 + sin(px.y * 0.012 + cycle(11.0) * TAU) * 2.2);
    light *= under > 0.0 ? 0.35 : 1.0;
    light += LCL * (under > 0.0 ? 0.14 + 0.42 * exp(-under / 55.0) + 0.07 * caustic * crisp : 0.2 * exp(under / 60.0));
    light += mix(LCL, FLOOD, 0.4) * glowLine(abs(under), 1.4) * 0.8;
    return light;
}

// How strongly the containment field holds px near window w: an outer
// green wall 18 px out, beyond the frame's, and its glow either side.
float wake(vec2 px, Window w) {
    float f = abs(wallDistance(px, w.rect, 18.0, 24.0));
    return (glowLine(f, 1.0) * 0.45 + 0.22 * exp(-f / 36.0)) * w.alpha;
}

// The bay answering what happened at px: a containment ring flares out from
// a window that lands, green turning violet; the field along a window's
// edge brightens as it opens or takes focus; an octagon of violet spreads
// and drains where one closed.
vec3 answers(vec2 px) {
    vec3 light = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.2) break;
        if (kind == LAND) {
            float f = fieldDistance(px, impulseRect(k));
            float reach = age * 900.0;
            if (f < -2.0 || f > reach + 120.0) continue;
            float fade = exp(-age * 2.6) * (1.0 - smoothstep(0.8, 1.2, age)) * (0.6 + 0.6 * e.w);
            float behind = reach - f;
            vec3 tint = mix(mix(FLOOD, EMERALD, min(age * 5.0, 1.0)), VIOLET, min(age * 1.1, 1.0));
            light += tint * fade * (glowLine(abs(behind), 1.8) * 1.1 + 0.3 * exp(-behind / 80.0) * step(0.0, behind));
            light += EMERALD * fade * exp(-max(f, 0.0) / 26.0) * exp(-age * 5.0);
        } else if (kind == OPEN || kind == FOCUS) {
            if (age > 1.0) continue;
            float f = fieldDistance(px, impulseRect(k));
            light += EMERALD * focusWarmth(abs(f), e) * (kind == OPEN ? 1.0 : 0.8) * 0.9;
        } else if (kind == CLOSE) {
            if (age > 0.8) continue;
            light += VIOLET * swell(age, 0.1, 0.8) * glowLine(abs(octagon(px - e.xy) - 40.0 - age * 240.0), 2.0) * 0.9;
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    // The windows at px, their shadows straight down from the floods, the
    // containment field round each, and the wake of a moving one: its field
    // left behind it in ghosts that fade.
    Seen seen = UNSEEN;
    float shadow = 0.0, held = 0.0, stir = 0.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float focus = w.i == focusedIndex ? 1.0 : 0.45;
        if (abs(edgeDistance(w)) < 140.0) held += wake(px, w) * focus;
        float pace = wakeStrength(w, 1400.0);
        if (pace > 0.02) {
            for (int k = 1; k <= 4; k++) {
                float f = abs(wallDistance(px, ago(w, 0.035 * float(k)), 18.0, 24.0));
                stir += (1.3 - 0.25 * float(k)) * pace * exp(-f / 14.0);
            }
        }
        float soft = 20.0 + 40.0 * w.lift, offset = 26.0 + 40.0 * w.lift;
        if (edgeDistance(w) - offset >= soft) continue;
        float s = rectDistance(px + LIGHT * offset, w.rect, w.rounding);
        shadow = max(shadow, (1.0 - smoothstep(-soft, soft, s)) * w.alpha);
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    float glass = max(inside, step(px.y, reserved.x));

    // Through a window's glass its own shadow is lighter, so the LCL and
    // MAGI glow on behind every pane.
    vec3 light = bay(px, mix(1.0, 0.55, glass)) * (1.0 - 0.8 * shadow * (1.0 - 0.6 * inside));
    light += EMERALD * (held * 0.8 + min(stir, 2.5) * 0.5) * mix(1.0, 0.6, glass);
    light += answers(px) * mix(1.0, 0.8, glass);

    // The focused window's field breathes with your voice.
    if (focusAlpha > 0.0 && voice > 0.005) {
        float f = abs(fieldDistance(px, focused) - 10.0);
        light += EMERALD * voice * 0.5 * exp(-f / 50.0) * focusAlpha;
    }

    // The bar: a green rule along its lower edge, a violet band of the bay
    // behind it, and a slow amber sweep along the rule.
    float below;
    if (atBar(px, below)) {
        float sweep = exp(-abs(px.x + 600.0 - cycle(12.0) * (resolution.x + 1200.0)) / 200.0);
        light += EMERALD * glowLine(abs(below), 1.1) * 0.6 + LCL * glowLine(abs(below), 1.1) * sweep * 0.9;
        light += VIOLET * 0.06 * step(below, 0.0);
    }

    if (seen.over >= 0) {
        Window w = window(px, seen.over);
        light += FLOOD * 0.05 * exp(-(px.y - w.rect.y) / 80.0) * w.alpha;
    }

    vec2 lens = px / resolution - 0.5;
    light *= 1.0 - 0.55 * dot(lens, lens);
    // Drawn coarse, the world is the glass's alone (its frost and the
    // frames' sides), and it is folded to the light the glass reads.
    vec3 col = background + (1.0 - exp(-light * 1.25));
    return vec4(spread > 0.0 ? underGlass(col) : col, 1.0);
}

// Each window's edge: its containment wall, a green line a few pixels out
// with its corners cut at 45 degrees, violet round unfocused windows,
// brightest on the upper edge facing the floods. Round the focused one an
// amber pulse of LCL runs every six seconds, brighter while you speak. The
// glass's outer pixels show the bay bent from behind.
vec4 frame(vec2 px, Window w) {
    vec4 r = w.rect;
    float d = edgeDistance(w);
    if (d < -2.0 || d > 40.0) return vec4(0.0);
    vec2 n = edgeNormal(px, r, w.rounding);
    bool focus = w.i == focusedIndex;
    float breath = focus ? voice : 0.0;
    float flare = windowFlare(w.i, 1.6);

    vec3 tint = focus ? EMERALD : VIOLET * 1.4;
    float toward = 0.55 + 0.45 * clamp(dot(n, LIGHT), 0.0, 1.0);
    float strength = (focus ? 0.8 + 0.5 * w.lift : 0.5) * toward * (1.0 + flare + 0.5 * breath);
    float onWall = abs(wallDistance(px, r, 7.5, 13.0));
    float wall = (1.0 - smoothstep(0.0, 1.15, onWall) + 0.3 * exp(-onWall / 2.4)) * strength;
    float hairline = glowLine(abs(d - 0.5), 0.8) * 0.5 * strength;
    float wash = 0.12 * exp(-max(fieldDistance(px, r), 0.0) / 6.0) * (1.0 + flare + 0.5 * breath) * (focus ? 1.0 : 0.5);

    if (focus) {
        float trail = fract(cycle(6.0) - around(px, r));
        float sync = exp(-trail * 14.0) * smoothstep(0.0, 0.004, trail) * (1.0 - smoothstep(0.9, 1.0, trail)) * (1.0 + 0.8 * breath);
        tint = mix(tint, LCL * 1.2, (1.0 - smoothstep(0.015, 0.09, trail)) * min(sync, 1.0));
        wall *= 1.0 + 1.3 * sync;
        hairline *= 1.0 + 1.3 * sync;
    }

    float edge = glassSide(d, 6.0);
    vec3 behind = d < 12.0 ? worldAt(px - n * (max(d, 0.0) + 12.0)).rgb - background : vec3(0.0);
    vec3 glow = tint * (wall + hairline + wash) + behind * 2.5 * (wall + hairline) / max(strength, 0.3);
    float a = clamp(max(edge * 0.9, max(wall, hairline)), 0.0, 1.0);
    return vec4((background + behind) * 1.1 * edge * 0.9 + glow, a);
}
