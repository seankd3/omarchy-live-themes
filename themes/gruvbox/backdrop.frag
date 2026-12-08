// omarchy-cinema contract 18
// Gruvbox: the wallpaper Omarchy shows, its warm classical paintings kept
// clear and brought to life behind the glass. Each breathes slowly and leans
// away from the focused window, recessed behind the windows, while a broad
// beam of golden-hour sun drifts across it from the top left, dust motes
// floating in it, brighter as you speak. Every window is a pane of smoked
// glass in a tactile cream bevel, casting its shadow down and right away
// from the sun; the focused one glows amber. Behind the glass the painting
// stills and its highlights roll off in their own warm colours, so it shows
// through clearly and text reads easily (specs/depth.md).

const vec3 CREAM = vec3(0.922, 0.859, 0.698);  // #ebdbb2
const vec3 GOLD = vec3(0.847, 0.651, 0.341);   // #d8a657
const vec3 ORANGE = vec3(0.906, 0.541, 0.306); // #e78a4e
const vec3 AMBER = mix(GOLD, ORANGE, 0.3);
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
// The painting's light under the glass (sRGB luma): its own up to KNEE,
// rolling off toward CEILING, under the most a pane of glass = 0.52 over
// lighter_background (#32302f) shows with muted #bdae93 at 4.5:1 on it
// (0.346), less a margin for the frost's dither.
const float KNEE = 0.2, CEILING = 0.31;

// Behind the glass its light rolls off softly in its own colours, a touch
// toward amber, so a bright sky or a white cloth shows as warm painting and
// never as flat grey.
vec3 underGlass(vec3 c) {
    float y = dot(c, LUMA);
    float held = y < KNEE ? y : KNEE + (CEILING - KNEE) * (1.0 - exp((KNEE - y) / (CEILING - KNEE)));
    return mix(c, AMBER * y / dot(AMBER, LUMA), 0.2) * held / max(y, 1e-4);
}

// Where the wallpaper is read for px: zoomed 3% so it can move, breathing
// 0.8% every 30 s, leaning away from the focused window by 1.2% of its
// distance from the middle.
vec2 recessed(vec2 px) {
    vec2 c = resolution * 0.5;
    float zoom = 1.03 + 0.008 * sin(cycle(30.0) * TAU);
    vec2 lean = (c - focused.xy - focused.zw * 0.5) * 0.012 * focusAlpha;
    return c + (px - c) / zoom + lean;
}

// Where the sun stands, off the top left, wandering a little every two
// minutes.
vec2 sunAt() {
    return vec2(resolution.x * 0.1, -resolution.y * 0.25) + orbit(120.0, resolution.x * 0.05);
}

// How much of the sun's beam falls on px: a broad band slanting down and
// right from it, softening with distance.
float beam(vec2 px) {
    vec2 dir = normalize(vec2(1.0, 0.8));
    vec2 p = px - sunAt();
    float along = dot(p, dir);
    float across = dot(p, vec2(-dir.y, dir.x)) / (resolution.x * (0.12 + 0.1 * along / resolution.x));
    return exp(-across * across) * exp(-max(along, 0.0) / (resolution.x * 1.2)) * step(0.0, along);
}

// Dust motes: 54 px cells drifting two cells right and one down every
// minute (seamless: the grid repeats), wobbling, one in nine catching light.
float motes(vec2 px) {
    vec2 p = px - vec2(cycle(60.0) * 108.0, cycle(60.0) * 54.0) + vec2(sin(px.y * 0.013 + cycle(20.0) * TAU), cos(px.x * 0.011 + cycle(30.0) * TAU)) * 10.0;
    vec2 cell = floor(p / 54.0);
    float seed = hash(cell);
    vec2 at = (cell + 0.2 + 0.6 * vec2(hash(cell + 3.1), hash(cell + 7.7))) * 54.0;
    float shimmer = 0.5 + 0.5 * sin(cycle(8.0) * TAU + seed * 40.0);
    return step(0.89, seed) * exp(-length(p - at) / (1.0 + spread)) * shimmer / (1.0 + 0.5 * spread);
}

// What happened lately, answered at px.
vec3 answers(vec2 px) {
    vec3 light = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.4) break;
        if (kind == CLOSE) {
            // A ring of warm light spreads where the window was.
            light += GOLD * glowLine(closingFront(px, e), 1.5) * 0.45 * swell(age, 0.1, 1.2);
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0) continue;
        if (kind == LAND) {
            // A soft puff of lit dust round where it came to rest.
            light += ORANGE * exp(-d / (12.0 + age * 40.0)) * 0.3 * (1.0 - smoothstep(0.0, 1.2, age)) * e.w;
        } else if (kind == OPEN) {
            light += GOLD * glowLine(openingFront(d, min(age, 0.7)), 1.5) * 0.6 * swell(age, 0.1, 0.7);
        } else if (kind == FOCUS) {
            light += GOLD * 0.45 * focusWarmth(d, e);
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    // One pass over the windows: the glass px is behind, their shadows cast
    // away from the sun, and the dust a moving window stirs.
    Seen seen = UNSEEN;
    float shadow = 0.0, focusRounding = 0.0, stir = 0.0;
    vec3 light = vec3(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        shadow = max(shadow, windowShadow(px, w, vec2(0.6, 1.0), 12.0 + 24.0 * w.lift, 18.0 + 26.0 * w.lift));
        if (w.i == focusedIndex) focusRounding = w.rounding;
        float speed = length(w.velocity);
        if (speed > 40.0 && w.d > 0.0) {
            float s = wakeStrength(w, 1400.0);
            vec2 c = w.rect.xy + w.rect.zw * 0.5;
            vec2 ab = -w.velocity * 0.3;
            float t = clamp(dot(px - c, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
            float dd = max(rectDistance(px - ab * t, w.rect, w.rounding), 0.0);
            stir = max(stir, exp(-dd / 30.0) * (1.0 - t) * s);
            light += mix(GOLD, ORANGE, t) * exp(-dd / 12.0) * (1.0 - t) * 0.25 * s;
        }
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);

    // The painting, warmed where the sun's beam falls, the beam breathing
    // every 12 s.
    vec3 col = wallpaperAt(recessed(px));
    float sun = beam(px) * (0.75 + 0.25 * sin(cycle(12.0) * TAU)) * (1.0 + 0.6 * voice);
    col *= 1.0 + sun * vec3(0.22, 0.13, 0.02);
    vec2 v = px / resolution - 0.5;
    col *= (1.0 - 0.5 * shadow) * (1.0 - 0.35 * dot(v, v));

    float calm = 1.0 - inside;
    light += GOLD * sun * 0.05 * calm;
    light += mix(CREAM, GOLD, 0.4) * motes(px) * (0.15 + 0.85 * sun + 1.5 * stir) * calm;
    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
        float down = clamp((px.y - focused.y) / max(focused.w, 1.0), 0.0, 1.0);
        light += mix(GOLD, ORANGE, down) * exp(-max(fd, 0.0) / 24.0) * step(0.0, fd) * (0.2 + 0.4 * flare + 0.12 * voice) * focusAlpha;
    }
    light += answers(px) * mix(1.0, 0.6, inside);

    // The glass catches the sun in a warm streak.
    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += CREAM * 0.04 * glassStreak(px, o.rect) * o.alpha;
    }

    // Under the glass all of it rolls off. Drawn coarse (spread above 0), the
    // world is the glass's alone, so all of it rolls off there and the
    // frost never blurs unfolded light in at an edge; the screen round each
    // window shows the painting as it is.
    col += (1.0 - col) * (1.0 - exp(-light));
    return vec4(mix(col, underGlass(col), spread > 0.0 ? 1.0 : inside), 1.0);
}

// Each window's edge (specs/depth.md, part 2): smoked glass in a tactile
// bevel. The bevel catches the sun on the side facing it and falls into shade
// opposite, the glass bends the painting through its outer pixels, and the
// focused one's rim runs gold to orange.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 26.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float down = clamp((px.y - w.rect.y) / max(w.rect.w, 1.0), 0.0, 1.0);
    vec3 tint = focus ? mix(GOLD, ORANGE, down) : CREAM * 0.45;
    float facing = dot(n, normalize(sunAt() - w.rect.xy - w.rect.zw * 0.5));
    vec3 behind = d < 6.0 ? worldAt(px - n * 8.0).rgb : vec3(0.0);
    float side = glassSide(d, 3.0);
    float rim = (1.0 - smoothstep(0.35, 1.2, abs(d - 0.5))) * (focus ? 0.95 : 0.6) * (0.9 + 0.2 * w.lift);
    float bevel = 1.0 - smoothstep(0.0, 1.0, abs(d + 1.2));
    float lit = bevel * max(facing, 0.0) * 0.32;
    float shade = bevel * max(-facing, 0.0) * 0.4;
    float glow = focus ? (0.18 * exp(-max(d, 0.0) / 5.0) + 0.08 * exp(-max(d, 0.0) / 14.0)) * step(0.0, d) : 0.0;
    vec3 col = behind * 1.15 * side * 0.85 + tint * rim + CREAM * lit + mix(GOLD, ORANGE, down) * glow;
    float a = clamp(max(max(side * 0.85, rim), max(lit, shade)), 0.0, 1.0);
    return vec4(col, a);
}
