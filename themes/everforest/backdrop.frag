// omarchy-cinema contract 18
// Everforest: the theme's own wallpaper, misty pine tops on a mountainside,
// alive. The photo breathes slowly and leans a little away from the focused
// window, as the eye leans toward it. Mist drifts where the photo's mist
// already hangs, sage-gold light dapples the canopy, and the treetops sway
// in the wind. Every window is a pane of slate-moss glass resting over the
// forest, its shadow on the trees, the focused one ringed in calm sage.
// Dictating wakes fireflies along the forest floor.

const vec3 FLOOR = vec3(0.060, 0.078, 0.080);
const vec3 MOSS = vec3(0.176, 0.208, 0.231);
const vec3 MIST = vec3(0.700, 0.740, 0.720);
const vec3 HIGH_FOG = vec3(0.420, 0.468, 0.428);
const vec3 SAGE = vec3(0.655, 0.753, 0.502);
const vec3 SHAFT = vec3(0.880, 0.880, 0.700);
const vec3 TEAL = vec3(0.514, 0.753, 0.573);
const vec3 PARCHMENT = vec3(0.827, 0.776, 0.667);
const vec3 FIREFLY = vec3(0.860, 0.930, 0.560);
// The sun is high to the upper left, behind the canopy.
const vec2 SUN_DIR = vec2(0.42, 0.907);

float luma(vec3 c) {
    return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

float fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int k = 0; k < 3; k++) {
        s += a * noise(p);
        p = p * 2.03 + vec2(17.1, 9.4);
        a *= 0.5;
    }
    return s / 0.875;
}

// Mist drifting steadily `dir` noise units a minute without a seam: two
// layers half a minute apart, each faded out as it wraps.
float driftMist(vec2 p, vec2 dir) {
    float ph = cycle(60.0);
    float a = fbm(p + dir * ph);
    float b = fbm(p + dir * fract(ph + 0.5) + vec2(7.3, 3.1));
    return mix(b, a, 1.0 - abs(2.0 * ph - 1.0));
}

// Where px reads the wallpaper: breathing 1% about the screen's middle over
// 40 s and leaning up to 14 px away from the focused window, held 2% in from
// the photo's edges so the lean never runs off it; `sway` moves it further.
vec2 lens(vec2 px, vec2 sway) {
    vec2 mid = resolution * 0.5;
    float zoom = 1.025 + 0.005 * sin(cycle(40.0) * TAU);
    vec2 lean = (focused.xy + focused.zw * 0.5 - mid) * vec2(0.012, 0.008) * focusAlpha;
    return mid + (px - mid) / zoom + lean + sway;
}

// The brightest the forest may be under glass: at glass 0.50 over
// lighter_background, muted text (#a6b0a0) keeps 4.5:1 up to 0.27, so a
// margin is left for the light along the glass's top and the frost's
// dither. Lighter than KNEE it bends smoothly toward CEILING, from low
// enough that the misty ridge keeps its shape.
const float KNEE = 0.06, CEILING = 0.22;

// What the glass shows of the photo: the forest in its own colours, its
// light above KNEE eased toward CEILING, so the frost keeps the ridge and the
// mist's shape instead of a flat held grey.
vec3 underGlass(vec3 photo) {
    float l = luma(photo), over = max(l - KNEE, 0.0);
    float held = l - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    return photo * held / max(l, 1e-4);
}

// Fireflies along the forest floor while dictating: soft points rising and
// fading, as many as the voice is loud.
float fireflies(vec2 px) {
    if (voice < 0.01) return 0.0;
    float rise = resolution.y - px.y;
    if (rise > resolution.y * 0.55) return 0.0;
    vec2 cell = floor(px / 72.0);
    float sum = 0.0;
    for (int k = 0; k < 2; k++) {
        vec2 c = cell + vec2(0.0, float(k));
        float seed = hash(c + 5.3);
        float t = fract(cycle(12.0) + seed);
        vec2 at = (c + vec2(0.2 + 0.6 * hash(c + 1.7), 1.0 - t)) * 72.0 + vec2(sin(t * TAU + seed * 9.0) * 10.0, 0.0);
        float r = length(px - at);
        float lit = step(seed, voice * 0.9) * sin(t * 3.14159);
        sum += lit * (exp(-r / (2.5 + spread)) + 0.35 * exp(-r / 14.0));
    }
    return sum * smoothstep(resolution.y * 0.55, resolution.y * 0.25, rise);
}

// One-shot answers: x = mist light, y = sage ink, z = sun light; `bend`
// moves where the photo is read, a landing's ripple through the canopy.
vec3 answers(vec2 px, out vec2 bend) {
    vec3 a = vec3(0.0);
    bend = vec2(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.4) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            // The mist closes over where the pane was, a soft ring thinning.
            float front = closingFront(px, e);
            if (front > 140.0) continue;
            float g = swell(age, 0.12, 1.0);
            a.x += exp(-front / 34.0) * 0.55 * g;
            a.y += (1.0 - smoothstep(0.6, 2.0, front)) * 0.35 * g;
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 380.0) continue;
        if (kind == OPEN) {
            // A new leaf unfurls: a sage line settling onto the pane.
            if (age > 0.8) continue;
            float on = openingFront(d, age);
            float g = swell(age, 0.15, 0.8);
            a.y += (1.0 - smoothstep(0.6, 2.2, on)) * 0.80 * g;
            a.x += exp(-on / 22.0) * 0.30 * g;
        } else if (kind == LAND) {
            // The canopy ripples out from where it settled, light shivering
            // along the ripple's crest.
            float f = d - age * 300.0;
            float g = (1.0 - smoothstep(0.0, 1.4, age)) * exp(-age * 1.4) * e.w;
            bend += normalize(px - e.xy + 1e-3) * sin(clamp(f / 26.0, -3.14159, 3.14159)) * exp(-abs(f) / 60.0) * 4.0 * g;
            a.z += exp(-abs(f) / 60.0) * 1.2 * g;
            a.x += exp(-abs(f) / 26.0) * 0.45 * g;
            a.y += (1.0 - smoothstep(0.8, 2.6, abs(f - 18.0))) * 0.45 * g;
        } else if (kind == FOCUS) {
            a.y += 0.55 * focusWarmth(d, e);
            a.z += 0.6 * focusWarmth(d, e);
        }
    }
    return a;
}

// A moving pane parts the mist: pale ribbons trailing from its corners and
// the mist it pushes aside.
void wake(vec2 px, Window w, inout float trail, inout vec2 stir) {
    float speed = length(w.velocity);
    if (speed < 40.0) return;
    float k = wakeStrength(w, 1100.0);
    vec4 r = w.rect;
    vec2 tail = -w.velocity * 0.28;
    for (int c = 0; c < 4; c++) {
        vec2 a = r.xy + r.zw * vec2(float(c & 1), float(c >> 1));
        float t = clamp(dot(px - a, tail) / max(dot(tail, tail), 1e-3), 0.0, 1.0);
        float dist = segment(px, a, a + tail);
        trail += exp(-dist / (4.0 + 22.0 * t)) * (1.0 - t) * 0.85 * k;
    }
    float behind = rectDistance(px, ago(w, 0.12), w.rounding);
    stir -= w.velocity * 0.0009 * k * exp(-max(behind, 0.0) / 80.0);
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float near = 0.0, lifted = 0.0, focusRounding = 0.0, shadow = 0.0, trail = 0.0;
    vec2 stir = vec2(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float d = max(w.d, 0.0);
        near += exp(-d / 60.0) * w.alpha;
        if (w.lift > 0.0) lifted = max(lifted, w.lift * exp(-d / 110.0) * w.alpha);
        if (w.i == focusedIndex) focusRounding = w.rounding;
        shadow = max(shadow, windowShadow(px, w, SUN_DIR, 14.0 + 26.0 * w.lift, 22.0 + 30.0 * w.lift));
        wake(px, w, trail, stir);
    }
    float nearest = seen.nearest;
    float inside = 1.0 - smoothstep(-1.0, 1.0, nearest);
    near = clamp(near, 0.0, 1.0);

    vec2 bend;
    vec3 a = answers(px, bend);
    float lift = voice * 0.8 + min(a.z, 1.5);

    // The treetops sway: a slow wave through the lower canopy, gusting.
    vec2 uv = px / resolution;
    float gust = noise(px * 0.0016 + orbit(60.0, 1.3));
    float sway = sin(px.y * 0.045 + px.x * 0.006 + cycle(6.0) * TAU) * (0.3 + 1.1 * gust) * smoothstep(0.30, 0.75, uv.y);
    vec3 photo = wallpaperAt(lens(px, vec2(sway, 0.0) + bend));

    vec3 col = photo;
    if (nearest > -1.0) {
        float l = luma(photo);
        vec3 world = photo;

        // Mist drifts across where the photo's mist already hangs, thinner
        // over the dark pines; a moving pane stirs it.
        float mist = driftMist(px * vec2(0.0011, 0.0028) + stir, vec2(0.9, 0.08));
        world = mix(world, MIST, smoothstep(0.45, 0.85, mist) * (0.06 + 0.14 * smoothstep(0.12, 0.40, l)));

        // Sage-gold light dapples the canopy through the gaps, brighter
        // when something lifts it.
        float dapple = noise(px * 0.005 + orbit(30.0, 1.1)) * noise(px * 0.012 - orbit(20.0, 0.9));
        world += mix(SAGE, SHAFT, 0.5) * smoothstep(0.30, 0.65, dapple) * (0.035 + 0.06 * lift) * (1.0 - l);

        // Grounded: the trees darken where a pane nears them and lie in its
        // shadow; a lifted pane catches the light.
        world *= 1.0 - near * 0.10;
        world = mix(world, FLOOR, shadow * 0.50);
        world = mix(world, SHAFT, lifted * 0.05);

        // Calm sage glow round the focused pane, following its rounding.
        float fd = focusAlpha > 0.0 ? rectDistance(px, focused, focusRounding) : FAR;
        if (fd > -1.0 && fd < 60.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.4) : 0.0;
            world = mix(world, SAGE, exp(-max(fd, 0.0) / 18.0) * (0.20 + 0.16 * flare + 0.10 * voice) * focusAlpha);
        }

        // Answers and wakes, sage ink kept off the glass.
        float clear = smoothstep(4.0, 14.0, nearest);
        world = mix(world, SAGE, min(a.y, 1.0) * 0.75 * clear);
        world = mix(world, mix(HIGH_FOG, PARCHMENT, 0.3), min(a.x + trail, 1.0) * 0.55 * clear);
        world += SHAFT * min(a.z, 1.0) * 0.08 * clear;
        world += FIREFLY * fireflies(px) * 0.8 * clear;
        col = mix(world, col, inside);
    }
    // Under the glass the forest shows eased. Drawn coarse (spread above 0),
    // the world is the glass's alone, so all of it eases there and the
    // frost never blurs unfolded mist in at a pane's rim; the screen round
    // each pane shows the photo as it is.
    col = mix(col, underGlass(col), spread > 0.0 ? 1.0 : inside);
    int over = seen.over;
    if (over >= 0) {
        Window o = window(px, over);
        vec4 r = o.rect;
        float top = exp(-max(px.y - r.y, 0.0) / 110.0);
        col = mix(col, SHAFT, (0.05 * glassStreak(px, r) + 0.05 * top) * o.alpha * inside);
    }

    // The bar's lower edge: a fine sage hairline with mist above it.
    float below;
    if (atBar(px, below)) {
        col = mix(col, MOSS, 0.35 * step(below, 0.0));
        col = mix(col, SAGE, (1.0 - smoothstep(0.3, 1.1, abs(below))) * 0.45);
        col = mix(col, SAGE, exp(-max(below, 0.0) / 14.0) * step(0.0, below) * 0.06);
    }
    return vec4(col, 1.0);
}

// Each pane's edge: a soft rounded bevel of slate-moss glass. The forest just
// outside bends through its outer pixels, the edge facing the light catches a
// parchment glint, a calm moss-grey hairline holds it at rest, and the
// focused pane wears one sage line in a soft sage glow.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 20.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float flare = windowFlare(w.i, 0.5);
    vec3 outside = worldAt(px + n * 10.0).rgb;
    float lit = max(dot(n, -SUN_DIR), 0.0);

    float edge = glassSide(d, 5.0);
    vec3 bent = mix(outside, SHAFT, 0.16 + 0.10 * lit);
    vec3 rest = mix(vec3(0.33, 0.39, 0.37), PARCHMENT, 0.35 * lit);
    vec3 tint = focus ? mix(SAGE, TEAL, 0.25 * (1.0 - lit)) : rest;
    float line = focus
        ? (1.0 - smoothstep(0.8, 1.8, abs(d - 0.9))) * 0.95
        : (1.0 - smoothstep(0.35, 1.2, abs(d - 0.5))) * 0.72;
    float glint = line * lit * 0.30;
    float halo = focus ? exp(-max(d, 0.0) / 9.0) * step(0.0, d) * (0.20 + 0.18 * flare) : 0.0;

    float a = clamp(max(max(edge * 0.62, line), halo), 0.0, 1.0);
    vec3 col = bent * edge * 0.62 * (1.0 - line) + tint * line + PARCHMENT * glint + SAGE * halo;
    return vec4(min(col, vec3(a)), a);
}
