// omarchy-cinema contract 18
// Nord: the wallpaper Omarchy shows, its polar night kept crisp and brought
// to life behind the glass. It breathes slowly and leans away from the
// focused window, recessed behind the windows; a faint aurora veil sways
// along the top of the frame, brighter as you speak, and frost crystals
// glint here and there across it. Every window is a pane of clear ice glass
// casting a crisp shadow; a calm frost line traces each, and the focused one
// glows a clean ice cyan. Behind the glass the wallpaper keeps its own
// colors and its darks, and only its bright sky folds down under the glass's
// 4.5:1 hold, so the art reads through every pane and never flattens to grey
// (specs/depth.md).

const vec3 SNOW = vec3(0.925, 0.937, 0.957);    // nord6
const vec3 FROST = vec3(0.533, 0.753, 0.816);   // nord8
const vec3 GLACIER = vec3(0.506, 0.631, 0.757); // nord9
const vec3 AURORA = vec3(0.639, 0.745, 0.549);  // nord14
const vec3 VIOLET = vec3(0.706, 0.557, 0.678);  // nord15
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

// The brightest the wallpaper may be under glass: at glass 0.55 over nord0,
// muted text (#aeb7c9) keeps 4.5:1 on it with room for the dither. Lighter
// than KNEE it bends smoothly toward CEILING.
const float CEILING = 0.36;
const float KNEE = 0.2;

// Under the glass light above KNEE folds toward CEILING, in its own hue, so
// a bright sky stays sky and its clouds and stars stay drawn. A white that
// folds that far would read as grey, so the more it folds the more it cools
// toward Frost, as snow under ice does.
vec3 underIce(vec3 c) {
    float luma = dot(c, LUMA), over = max(luma - KNEE, 0.0);
    float held = luma - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    float fold = 1.0 - held / max(luma, 1e-4);
    return mix(c * (1.0 - fold), GLACIER * (held / dot(GLACIER, LUMA)), 0.7 * fold);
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

// The aurora veil over the top 40% of the frame: curtains folding along it
// and swaying, their rays rising, green at the hem fading to violet above.
vec3 aurora(vec2 px) {
    float y = px.y / (resolution.y * 0.4);
    if (y > 1.0) return vec3(0.0);
    float x = px.x / resolution.x;
    float fold = sin(x * 7.0 + 1.6 * sin(x * 2.6 + cycle(60.0) * TAU) + cycle(30.0) * TAU);
    float hem = 0.62 + 0.18 * fold;
    float veil = smoothstep(hem + 0.08, hem - 0.05, y) * smoothstep(0.0, hem, y);
    float rays = 0.6 + 0.4 * sin(px.x * 0.045 + 3.0 * sin(x * 5.0 - cycle(20.0) * TAU));
    return mix(AURORA, VIOLET, smoothstep(hem, 0.0, y)) * veil * rays;
}

// Frost crystals: 38 px cells, one in twelve glinting sharply now and then.
float frost(vec2 px) {
    vec2 cell = floor(px / 38.0);
    float seed = hash(cell);
    vec2 at = (cell + 0.2 + 0.6 * vec2(hash(cell + 3.1), hash(cell + 7.7))) * 38.0;
    float glint = pow(0.5 + 0.5 * sin(cycle(6.0) * TAU + seed * 60.0), 12.0);
    vec2 p = abs(px - at);
    float star = exp(-length(p) / (0.9 + spread)) + 0.4 * exp(-(p.x * 4.0 + p.y) / (2.0 + spread)) + 0.4 * exp(-(p.x + p.y * 4.0) / (2.0 + spread));
    return step(0.92, seed) * star * glint / (1.0 + 0.5 * spread);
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
            // A thin ring of frost spreads where the window was.
            light += GLACIER * glowLine(closingFront(px, e), 1.2) * 0.5 * swell(age, 0.1, 1.1);
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0) continue;
        if (kind == LAND) {
            // Frost creeps out from its edge as it settles.
            light += SNOW * exp(-d / (6.0 + age * 40.0)) * 0.3 * (1.0 - smoothstep(0.0, 1.2, age)) * e.w;
        } else if (kind == OPEN) {
            light += FROST * glowLine(openingFront(d, min(age, 0.7)), 1.2) * 0.6 * swell(age, 0.1, 0.7);
        } else if (kind == FOCUS) {
            light += FROST * 0.45 * focusWarmth(d, e);
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    // One pass over the windows: the glass px is behind, their crisp shadows,
    // and a moving window's trail of frost.
    Seen seen = UNSEEN;
    float shadow = 0.0, focusRounding = 0.0;
    vec3 light = vec3(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        shadow = max(shadow, windowShadow(px, w, vec2(0.3, 1.0), 10.0 + 18.0 * w.lift, 12.0 + 16.0 * w.lift));
        if (w.i == focusedIndex) focusRounding = w.rounding;
        float speed = length(w.velocity);
        if (speed > 40.0 && w.d > 0.0) {
            float s = wakeStrength(w, 1400.0);
            vec2 c = w.rect.xy + w.rect.zw * 0.5;
            vec2 ab = -w.velocity * 0.25;
            float t = clamp(dot(px - c, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
            float dd = max(rectDistance(px - ab * t, w.rect, w.rounding), 0.0);
            light += mix(SNOW, FROST, t) * exp(-dd / 8.0) * (1.0 - t) * 0.3 * s;
        }
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);

    vec3 col = wallpaperAt(recessed(px));
    vec2 v = px / resolution - 0.5;
    col *= (1.0 - 0.5 * shadow) * (1.0 - 0.3 * dot(v, v));

    float calm = 1.0 - inside;
    light += aurora(px) * (0.16 + 0.16 * voice) * calm;
    light += SNOW * frost(px) * 0.5 * calm;
    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
        light += FROST * exp(-max(fd, 0.0) / 20.0) * step(0.0, fd) * (0.2 + 0.4 * flare + 0.12 * voice) * focusAlpha;
    }
    light += answers(px) * mix(1.0, 0.6, inside);

    // The glass catches a cold streak.
    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += SNOW * 0.035 * glassStreak(px, o.rect) * o.alpha;
    }

    // Under the glass all of it folds under the ice. Drawn coarse (spread
    // above 0), the world is the glass's alone, so all of it folds there and
    // the glass's blur never reads unfolded light at its edge; the screen
    // round each window shows the polar night as it is.
    col += (1.0 - col) * (1.0 - exp(-light));
    return vec4(mix(col, underIce(col), spread > 0.0 ? 1.0 : inside), 1.0);
}

// Each window's edge (specs/depth.md, part 2): clear ice glass. The edge
// bends the wallpaper through it, cooled; a frost-blue line traces it, a
// glint of snow catches its top left, and the focused one is ice cyan.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 28.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    vec3 tint = focus ? FROST : GLACIER * 0.7;
    float top = clamp(-n.y, 0.0, 1.0);
    vec3 behind = d < 6.0 ? worldAt(px - n * 10.0).rgb : vec3(0.0);
    vec3 cooled = mix(behind, vec3(dot(behind, vec3(0.3, 0.5, 0.2))) * vec3(0.85, 0.97, 1.1), 0.5) * 1.3;
    float side = glassSide(d, 4.0);
    float rim = (1.0 - smoothstep(0.35, 1.2, abs(d - 0.5))) * (focus ? 0.95 : 0.55) * (0.9 + 0.2 * w.lift);
    float glint = (1.0 - smoothstep(0.2, 1.0, abs(d + 1.0))) * top * exp(-(px.x - w.rect.x) / max(w.rect.z * 0.4, 1.0)) * 0.5;
    float glow = focus ? (0.16 * exp(-max(d, 0.0) / 5.0) + 0.07 * exp(-max(d, 0.0) / 14.0)) * step(0.0, d) : 0.0;
    vec3 col = cooled * side * 0.8 + tint * rim + SNOW * glint + FROST * glow;
    float a = clamp(max(max(side * 0.8, rim), glint), 0.0, 1.0);
    return vec4(col, a);
}
