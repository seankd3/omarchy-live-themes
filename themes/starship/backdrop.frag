// omarchy-cinema contract 19
// Starship: the wallpaper Omarchy shows, Starship at Starbase, brought to
// life behind the glass. It breathes slowly and leans away from the focused
// window, recessed behind the windows; the fire in its plume flickers and
// burns brighter as you speak, heat off the pad ripples the lower frame, and
// a few exhaust-lit sparks rise through it, more as you drag a window or
// speak. The low sun lights the windows from the upper right: they cast
// grounded shadows down and left, and their stainless rims catch it; the
// focused one burns Raptor amber, deepest under it. Behind the glass the
// wallpaper keeps its shapes and colours, brought just under what the glass
// lets through, so text reads easily (specs/depth.md).

const vec3 SUNLIT = vec3(1.0, 0.78, 0.48);
const vec3 TITANIUM = vec3(0.56, 0.56, 0.58);
// The Raptor's plume where it is deepest, under the amber of the accent.
const vec3 RAPTOR = vec3(1.0, 0.44, 0.1);
// Where the sun strikes the focused rim: amber heated nearly white.
const vec3 WHITE_HOT = vec3(1.0, 0.9, 0.76);
// How bright the frost under the glass shows white, in linear light, and
// the most it may show, for the glass to keep muted text at 4.5:1 without
// dimming it (plugin/glass.glsl): (limit - glass * shade) / (1 - glass),
// with colors.toml's glass 0.5, muted #98989d and lighter_background
// #2c2c2e, the lightest shade, is 0.038; CEILING leaves the dither room.
const float UNDER_GLASS = 0.049, CEILING = 0.034;

// Where the wallpaper is read for px: zoomed 3% so it can move, breathing
// 0.8% every 20 s, leaning away from the focused window by 1.2% of its
// distance from the middle.
vec2 recessed(vec2 px) {
    vec2 c = resolution * 0.5;
    float zoom = 1.03 + 0.008 * sin(cycle(20.0) * TAU);
    vec2 lean = (c - focused.xy - focused.zw * 0.5) * 0.012 * focusAlpha;
    return c + (px - c) / zoom + lean;
}

// A hairline `d` px away, spread over the width each drawn pixel stands for.
float hairline(float d, float w) {
    float s = max(w, spread);
    return (1.0 - smoothstep(0.0, s, abs(d))) * w / s;
}

// Sparks rising off the pad through the lower frame, 46 px cells climbing
// six cells every 10 s (seamless: the grid repeats), one in fourteen lit.
float sparks(vec2 px) {
    vec2 p = px + vec2(sin(px.y * 0.02 + cycle(10.0) * TAU) * 8.0, cycle(10.0) * 276.0);
    vec2 cell = floor(p / 46.0);
    float seed = hash(cell);
    vec2 at = (cell + 0.2 + 0.6 * vec2(hash(cell + 3.1), hash(cell + 7.7))) * 46.0;
    float twinkle = 0.6 + 0.4 * sin(cycle(2.0) * TAU + seed * 50.0);
    return step(0.93, seed) * exp(-length(p - at) / (1.1 + spread)) * twinkle / (1.0 + 0.5 * spread);
}

// The wallpaper as it shows under the glass: its light brought toward
// UNDER_GLASS in its own hue by a power that keeps light to shade ratios (a
// cloud twice the sky's light stays half again as bright), its brightest
// rolled smoothly under CEILING, so the rocket, the plume and the sky keep
// their shapes and colours there instead of the glass clipping them flat.
vec3 underGlass(vec3 col) {
    vec3 lin = pow(col, vec3(2.2));
    float y = max(dot(lin, vec3(0.2126, 0.7152, 0.0722)), 1e-5);
    float held = pow(pow(UNDER_GLASS * pow(y, 0.6), -4.0) + pow(CEILING, -4.0), -0.25);
    lin = max(mix(vec3(y), lin, 1.3), 0.0) * held / y;
    return pow(lin, vec3(1.0 / 2.2));
}

// How much of the plume's fire is round px: the wallpaper's hot, warm light
// (bright, and far redder than blue: flame and the cloud it lights, not the
// white cloud tops) gathered over 120 px.
float plume(vec2 px) {
    float hot = 0.0;
    for (int k = 0; k < 4; k++) {
        vec2 o = vec2(k < 2 ? -1.0 : 1.0, (k & 1) == 0 ? -1.0 : 1.0);
        vec3 c = wallpaperAt(px + o * (k < 2 ? 50.0 : 120.0));
        hot += smoothstep(0.55, 0.95, max(c.r, c.g)) * smoothstep(0.18, 0.45, c.r - c.b);
    }
    return hot * 0.25;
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
            // Departure: a hairline orbit spreads where the window was.
            float front = closingFront(px, e);
            if (front > 90.0) continue;
            light += mix(SUNLIT, TITANIUM, 0.5) * (hairline(front, 1.0) * 0.6 + 0.05 * exp(-front / 30.0)) * swell(age, 0.1, 1.1);
            continue;
        }
        vec4 rect = impulseRect(k);
        float d = rectDistance(px, rect, 0.0);
        float footY = rect.y + rect.w;
        float out_ = max(max(rect.x - px.x, px.x - rect.x - rect.z), 0.0);
        if (kind == LAND) {
            // Touchdown: a hairline flashes out along the window's foot both
            // ways, with amber dust kicked up under it.
            if (age > 1.2) continue;
            float run = 1.0 - smoothstep(0.0, 40.0 + age * 700.0, out_);
            float fade = (1.0 - smoothstep(0.0, 1.2, age)) * e.w;
            light += SUNLIT * hairline(px.y - footY - 3.0, 1.0) * run * fade * 0.9;
            light += accent * exp(-max(px.y - footY, 0.0) / 24.0) * step(footY, px.y) * run * fade * 0.3;
        } else if (kind == OPEN) {
            // Ignition: warm light under the window's foot, and a hairline
            // settling onto its edge.
            if (age > 0.8 || d < -2.0) continue;
            float glow = exp(-max(px.y - footY, 0.0) / 40.0) * step(footY - 2.0, px.y) * (1.0 - smoothstep(0.0, 60.0, out_));
            light += accent * glow * 0.45 * swell(age, 0.1, 0.8);
            light += SUNLIT * hairline(openingFront(d, min(age, 0.7)), 1.0) * 0.6 * swell(age, 0.1, 0.7);
        } else if (kind == FOCUS) {
            if (d < 0.0) continue;
            light += accent * 0.4 * focusWarmth(d, e);
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    // One pass over the windows: the glass px is behind, their shadows cast
    // down and left from the sun, the amber the sun lays along their rims,
    // and a moving window's exhaust: a plume back along where it came from.
    Seen seen = UNSEEN;
    float shadow = 0.0, focusRounding = 0.0, drag = 0.0;
    vec3 light = vec3(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        shadow = max(shadow, windowShadow(px, w, vec2(-0.45, 1.0), 14.0 + 26.0 * w.lift, 20.0 + 26.0 * w.lift));
        if (w.i == focusedIndex) focusRounding = w.rounding;
        if (w.d > 0.0 && w.d < 90.0) {
            vec2 n = edgeNormal(px, w.rect, w.rounding);
            float sunward = 0.35 + 0.65 * clamp(dot(n, normalize(vec2(0.6, -0.8))), 0.0, 1.0);
            light += SUNLIT * exp(-w.d / 18.0) * sunward * 0.12 * w.alpha;
        }
        float speed = length(w.velocity);
        if (speed > 40.0 && w.d > 0.0) {
            float s = wakeStrength(w, 1400.0);
            drag = max(drag, s);
            vec2 dir = w.velocity / speed;
            vec2 from = w.rect.xy + w.rect.zw * 0.5 - dir * 0.5 * (abs(dir.x) * w.rect.z + abs(dir.y) * w.rect.w);
            vec2 ab = -w.velocity * 0.22;
            float t = clamp(dot(px - from, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
            float dd = length(px - from - ab * t);
            light += mix(SUNLIT, accent, t) * (hairline(dd, 1.2) * 0.8 + exp(-dd / (8.0 + 30.0 * t)) * 0.3) * (1.0 - t) * s;
        }
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);

    // The wallpaper, rippled by heat in the lower third, more as you speak.
    float heat = smoothstep(0.55, 1.0, px.y / resolution.y);
    vec2 ripple = vec2(sin(px.y * 0.11 - cycle(2.0) * TAU * 3.0 + 2.0 * sin(px.x * 0.013 + cycle(6.0) * TAU)),
                       0.4 * sin(px.x * 0.05 + cycle(3.0) * TAU)) * heat * (1.1 + 1.5 * voice);
    vec2 at = recessed(px) + ripple;
    vec3 col = wallpaperAt(at);
    // Shaded by the windows, and a little vignetted.
    vec2 v = px / resolution - 0.5;
    col *= (1.0 - 0.55 * shadow) * (1.0 - 0.35 * dot(v, v));

    // The fire in the plume flickers, and burns brighter as you speak.
    float flicker = 0.5 + 0.5 * sin(cycle(0.7) * TAU) * sin(cycle(0.43) * TAU + 1.3);
    light += RAPTOR * plume(at) * (0.1 + 0.05 * flicker + 0.3 * voice) * (1.0 - inside);
    light += mix(accent, SUNLIT, 0.4) * sparks(px) * heat * (0.35 + 1.6 * voice + 2.0 * drag) * (1.0 - inside);
    if (focusAlpha > 0.0) {
        // The focused window burns amber round its edge, deepest and widest
        // under it, as a plume lights the pad.
        float fd = rectDistance(px, focused, focusRounding);
        float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
        float under = clamp((px.y - focused.y - focused.w) / 60.0 + 0.5, 0.0, 1.0);
        light += mix(accent, RAPTOR, 0.5 * under) * exp(-max(fd, 0.0) / (22.0 + 18.0 * under)) * step(0.0, fd)
            * (0.16 + 0.1 * under + 0.4 * flare + 0.12 * voice) * focusAlpha;
    }
    light += answers(px) * mix(1.0, 0.6, inside);

    // The glass catches the sun along its right side and a streak.
    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        float right = exp(-(o.rect.x + o.rect.z - px.x) / 90.0);
        light += (SUNLIT * 0.05 * right + vec3(0.035) * glassStreak(px, o.rect)) * o.alpha;
    }

    // The bar rests on a titanium hairline.
    float below;
    if (atBar(px, below)) light += TITANIUM * hairline(below, 1.0) * 0.4;

    // Settled under the glass. Drawn coarse (spread above 0), the world is
    // the glass's alone, so all of it settles there and the frost never
    // blurs unsettled light in at an edge; the screen round each window
    // shows the wallpaper as it is.
    col += (1.0 - col) * (1.0 - exp(-light));
    return vec4(mix(col, underGlass(col), spread > 0.0 ? 1.0 : inside), 1.0);
}

// Each window's edge (specs/depth.md, part 2): a machined stainless bezel, a
// bright lip over a dark groove. The sky above and the sun to the right catch
// its upper and right rims, brushed: the light on them streaks along the
// edge, and a glint slides across them every 20 s; its lower and left rims
// fall into shade. The glass bends the wallpaper through its outer pixels.
// The focused window's rim burns from Raptor orange in its shade to amber, and
// white-hot where the sun strikes it.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 16.0) return vec4(0.0);
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    bool focus = w.i == focusedIndex;
    float lit = clamp(0.5 + 0.35 * n.x - 0.45 * n.y, 0.0, 1.0);
    // Along the edge, 0 to 1: across the top from the left, down the right
    // from the top (and so on round the shaded sides).
    float along = abs(n.y) > abs(n.x) ? (px.x - w.rect.x) / w.rect.z : (px.y - w.rect.y) / w.rect.w;
    float brushed = 0.82 + 0.36 * noise(vec2(along * w.rect.z * 0.025, float(w.i) * 5.3));
    float glint = exp(-pow((along - fract(cycle(20.0) + float(w.i) * 0.37) * 1.6 + 0.3) * 7.0, 2.0)) * pow(lit, 3.0);
    float spec = pow(lit, 10.0) * 0.35 + glint;

    vec3 behind = d < 8.0 ? worldAt(px - n * 7.0).rgb : background;
    float side = glassSide(d, 5.0);
    float lip = 1.0 - smoothstep(0.5, 1.4, abs(d - 0.6));
    float groove = 1.0 - smoothstep(0.3, 1.0, abs(d + 0.9));
    vec3 steel = mix(vec3(0.17, 0.17, 0.18), vec3(0.72, 0.72, 0.75), lit) * brushed + SUNLIT * spec * 0.45;
    vec3 burn = mix(mix(RAPTOR, accent, 0.75 * smoothstep(0.15, 0.65, lit)), WHITE_HOT, min(spec, 1.0) * 0.6);
    vec3 tint = focus ? burn * (0.8 + 0.2 * w.lift) : steel;
    float bloom = focus ? exp(-max(d, 0.0) / 7.0) * step(0.0, d) * 0.24 * (0.8 + 0.4 * w.lift) : 0.0;
    vec3 col = behind * 1.1 * side * 0.85 + tint * lip + mix(accent, RAPTOR, 0.5) * bloom;
    float a = clamp(max(max(side * 0.85, lip), max(bloom, groove * 0.55)), 0.0, 1.0);
    return vec4(col, a);
}
