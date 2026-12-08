// omarchy-cinema contract 18
// Catppuccin Latte: the wallpaper Omarchy shows, alive in morning light. The
// silky pastel fade breathes a hair closer and back and leans toward the
// focus; warm daylight shimmers slowly across it from the top left, and
// along every window's rounded porcelain edge the light refracts into a thin
// lavender and sky caustic. Windows cast soft lavender-grey shadows, a
// dragged window draws the wallpaper with it like a spoon through foam, a
// landing ripples it, and dictation pools warm light at the foot of the
// screen. Every window is clear latte glass with a porcelain bevel, the
// pastel fade showing through it in its own colours; focus is a soft
// lavender bloom ringed in Latte blue.

const vec3 CREAM = vec3(0.973, 0.965, 0.957);
const vec3 PORCELAIN = vec3(0.996, 0.996, 1.0);
const vec3 SUBTEXT = vec3(0.424, 0.435, 0.522);
const vec3 SURFACE2 = vec3(0.675, 0.690, 0.745);
const vec3 BLUE = vec3(0.118, 0.400, 0.961);
const vec3 LAVENDER = vec3(0.447, 0.529, 0.992);
const vec3 PEACH = vec3(0.996, 0.392, 0.043);
const vec3 SKY = vec3(0.016, 0.647, 0.898);
const vec3 SHADE = vec3(0.84, 0.84, 0.92);
const vec2 SUN = vec2(-0.35, -0.94);
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

// The wallpaper at q as the room holds it: 2% closer than Omarchy draws it,
// so it can lean, breathing 0.6% closer and back every 20 s; four taps a
// pixel on the exposed backdrop, single tap behind frosted glass or coarse.
vec3 room(vec2 q, bool fast) {
    vec2 c = resolution * 0.5;
    vec2 at = c + (q - c) / (1.02 + 0.006 * sin(cycle(20.0) * TAU));
    if (fast) return wallpaperAt(at);
    return 0.25 * (wallpaperAt(at + vec2(-0.125, -0.375)) + wallpaperAt(at + vec2(0.375, -0.125))
                 + wallpaperAt(at + vec2(0.125, 0.375)) + wallpaperAt(at + vec2(-0.375, 0.125)));
}

// Where the room leans: a few px toward the focus and against how fast it
// moves, as the eye follows it.
vec2 lean() {
    vec2 toward = (focused.xy + focused.zw * 0.5 - resolution * 0.5) * 0.010 * focusAlpha;
    vec2 v = -focusVelocity() * 0.006;
    vec2 p = toward + v;
    float len = length(p);
    return len > 12.0 ? p * 12.0 / len : p;
}

// Warm daylight from the top left, its pool drifting and its shimmer a slow
// noise, brighter while dictating.
float daylight(vec2 px) {
    vec2 uv = px / resolution;
    vec2 pool = uv - vec2(0.12, 0.02) - orbit(60.0, 0.03);
    float sun = exp(-dot(pool, pool) * 3.2);
    float shimmer = noise(px * 0.0035 + orbit(30.0, 1.4)) * noise(px * 0.006 - orbit(20.0, 1.1));
    return sun * (0.16 + 0.10 * shimmer) + shimmer * 0.04 * (1.0 + voice);
}

// A thin caustic along a rounded edge d px out: light bent through the
// porcelain, wavering slowly.
float caustic(vec2 px, float d) {
    vec2 p = px * 0.028 + orbit(30.0, 0.8);
    p += 0.6 * vec2(sin(p.y * 1.2 + cycle(12.0) * TAU), cos(p.x * 0.9 - cycle(20.0) * TAU));
    float lines = pow(1.0 - abs(sin(p.x) * sin(p.y)), 7.0);
    return (0.35 + 0.65 * lines) * exp(-max(d, 0.0) / 9.0) * smoothstep(0.0, 2.0, d);
}

// The world as a window's glass shows it: a colour darker than a light
// floor goes toward white just far enough to reach it, so its hue holds. The
// pastel fade sits on the floor and passes through as it is; the Omarchy
// logo's blue turns a pale Latte blue. Over the floor, every glass shade
// holds muted text at 4.5:1 without the glass greying it (colors.toml).
vec3 steamed(vec3 c) {
    float l = dot(c, LUMA);
    return mix(c, vec3(1.0), max(0.86 - l, 0.0) / (1.0 - min(l, 0.86)));
}

// Brief answers: x cream light, y lavender ink, w peach ink; `bend` is how
// far they push the wallpaper (px).
vec4 answers(vec2 px, out vec2 bend) {
    vec4 a = vec4(0.0);
    bend = vec2(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        float age = e.z;
        if (age > 1.6) break;
        int kind = impulseKinds[k];
        if (kind == CLOSE) {
            if (age > 1.1) continue;
            float front = closingFront(px, e);
            if (front > 140.0) continue;
            float g = swell(age, 0.1, 1.1);
            a.w += exp(-front / 30.0) * 0.30 * g;
            a.x += exp(-front / 70.0) * 0.28 * g;
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 520.0) continue;
        if (kind == OPEN) {
            if (age > 0.7) continue;
            float on = openingFront(d, age);
            float g = swell(age, 0.12, 0.7);
            a.y += exp(-on / 10.0) * 0.50 * g;
            a.x += exp(-on / 26.0) * 0.36 * g;
        } else if (kind == LAND) {
            float front = d - age * 330.0;
            float g = exp(-age * 2.2) * e.w;
            vec4 r = impulseRect(k);
            vec2 out_ = px - r.xy - r.zw * 0.5;
            bend += out_ / max(length(out_), 1.0) * sin(front * 0.055) * exp(-abs(front) / 70.0) * 9.0 * g;
            a.x += exp(-abs(front) / 40.0) * 0.36 * g;
            a.y += exp(-abs(front - 10.0) / 16.0) * 0.26 * g;
        } else if (kind == FOCUS) {
            a.y += 0.50 * focusWarmth(d, e);
            a.x += 0.28 * focusWarmth(d, e);
        }
    }
    return a;
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float lifted = 0.0, shadow = 0.0, edgeLight = 0.0, focusRounding = 0.0;
    vec2 pull = vec2(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float d = max(w.d, 0.0);
        lifted = max(lifted, w.lift * exp(-d / 110.0) * w.alpha);
        shadow = max(shadow, windowShadow(px, w, vec2(0.3, 1.0), 8.0 + 14.0 * w.lift, 16.0 + 24.0 * w.lift));
        edgeLight = max(edgeLight, w.d > 0.0 && w.d < 40.0 ? caustic(px, w.d) * w.alpha * (0.6 + 0.4 * w.lift) : 0.0);
        // A dragged window draws the wallpaper along behind it.
        pull += w.velocity * 0.05 * wakeStrength(w, 900.0) * exp(-d / 150.0);
        if (w.i == focusedIndex) focusRounding = w.rounding;
    }
    float len = length(pull);
    pull *= len > 40.0 ? 40.0 / len : 1.0;

    float nearest = seen.nearest;
    float inside = 1.0 - smoothstep(-1.0, 1.0, nearest);
    bool fast = spread > 0.0 || inside > 0.99;

    vec2 bend = vec2(0.0);
    vec4 a = (impulseCount > 0 && !fast) ? answers(px, bend) : vec4(0.0);
    vec3 world = room(px - lean() - pull - bend, fast);
    if (!fast) world = mix(world, mix(PORCELAIN, PEACH, 0.10), daylight(px));
    vec3 col = world;

    // Voice: warm light pooling at the foot of the screen.
    if (voice > 0.005) {
        float fromFoot = max(resolution.y - px.y, 0.0);
        float span = exp(-pow((px.x / resolution.x - 0.5) * 2.0, 2.0));
        col = mix(col, mix(PORCELAIN, PEACH, 0.14), exp(-fromFoot / (60.0 + 120.0 * voice)) * span * voice * 0.7);
    }

    if (nearest > -1.0) {
        col = mix(col, PORCELAIN, lifted * 0.14);
        col *= mix(vec3(1.0), SHADE, shadow * 0.50);

        // Lavender to sky along the edge, as the porcelain bends the light.
        vec3 refracted = mix(LAVENDER, SKY, 0.5 + 0.5 * sin(px.x * 0.004 + px.y * 0.003 + cycle(30.0) * TAU));
        col = mix(col, mix(refracted, PORCELAIN, 0.35), edgeLight * 0.30);

        // One soft lavender bloom round the focused window.
        float fd = focusAlpha > 0.0 ? rectDistance(px, focused, focusRounding) : FAR;
        if (fd > -1.0 && fd < 60.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.5) : 0.0;
            float bloom = exp(-max(fd, 0.0) / 16.0) * (0.22 + 0.20 * flare) * focusAlpha;
            col = mix(col, mix(LAVENDER, PORCELAIN, 0.45), clamp(bloom, 0.0, 0.6));
        }

        float clear = smoothstep(4.0, 14.0, nearest);
        col = mix(col, mix(LAVENDER, PORCELAIN, 0.25), min(a.y, 1.0) * 0.65 * clear);
        col = mix(col, mix(PEACH, PORCELAIN, 0.45), min(a.w, 1.0) * 0.65 * clear);
        col = mix(col, PORCELAIN, min(a.x, 1.0) * 0.7);
    }

    // Clear latte glass: the wallpaper shows through in its own colours,
    // with a porcelain sheen along the top and the morning streak across it.
    if (inside > 0.0) {
        col = mix(col, steamed(world), inside);
        int over = seen.over;
        if (over >= 0) {
            Window o = window(px, over);
            float sheen = exp(-max(px.y - o.rect.y, 0.0) / 70.0);
            col = mix(col, PORCELAIN, (0.26 * glassStreak(px, o.rect) + 0.20 * sheen) * o.alpha * inside);
        }
    }

    // The bar: a cream porcelain shelf with a bright lip over a lavender rule.
    float below;
    if (atBar(px, below)) {
        col = mix(col, mix(CREAM, PORCELAIN, 0.5), 0.7 * step(below, 0.0));
        col = mix(col, PORCELAIN, exp(-abs(below + 1.5) / 0.8) * 0.8);
        col = mix(col, mix(LAVENDER, SUBTEXT, 0.35), exp(-abs(below) / 0.7) * 0.55);
        col *= 1.0 - 0.05 * step(0.0, below) * exp(-below / 6.0);
    }
    return vec4(col, 1.0);
}

// Each window's edge: rounded porcelain that bends the wallpaper behind it,
// its top lit by the morning sun and its foot a shade of Latte's surface
// grey, a lavender-to-sky caustic in the bevel; with focus, one 2 px Latte
// blue ring that turns lavender where the sun catches it, in a soft lavender
// bloom.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 22.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float lit = max(dot(n, SUN), 0.0);
    float shaded = max(-dot(n, SUN), 0.0);
    float flare = windowFlare(w.i, 0.6);

    float edge = glassSide(d, 4.0);
    vec3 refracted = mix(LAVENDER, SKY, around(px, w.rect));
    vec3 bent = mix(worldAt(px - n * (6.0 + 4.0 * edge)).rgb, PORCELAIN, 0.40);
    bent = mix(bent, mix(refracted, PORCELAIN, 0.5), 0.18 * edge);

    float line = focus
        ? (1.0 - smoothstep(1.0, 2.0, abs(d - 1.0))) * 0.95
        : (1.0 - smoothstep(0.3, 1.1, abs(d - 0.5))) * 0.78;
    vec3 rest = mix(mix(SURFACE2, PORCELAIN, lit * 0.55), SUBTEXT, shaded * 0.35);
    vec3 ring = mix(BLUE, LAVENDER, lit * 0.6);
    vec3 tint = focus ? ring : rest;
    float halo = focus ? exp(-max(d, 0.0) / 9.0) * step(0.0, d) * (0.22 + 0.18 * flare) : 0.0;

    float a = clamp(max(max(edge * 0.7, line), halo), 0.0, 1.0);
    vec3 col = bent * edge * 0.7 * (1.0 - line) + tint * line + mix(LAVENDER, PORCELAIN, 0.4) * halo * (1.0 - line);
    return vec4(min(col, vec3(a)), a);
}
