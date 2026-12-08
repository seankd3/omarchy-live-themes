// omarchy-cinema contract 18
// Catppuccin: the wallpaper Omarchy shows, its cozy artwork kept clear and
// brought to life behind the glass. It breathes slowly and leans away from
// the focused window, while a soft lavender and mauve sheen drifts across it
// and a few pastel fireflies rise through the dark around the artwork,
// brighter as you speak. Every window is a pane of Mocha glass resting on a
// plush shadow, a dreamy glint of lavender, mauve and teal sliding round its
// rim; the focused one sits in a warm mauve and pink halo. Behind the glass
// the artwork keeps its own colours, a little lavender, its light eased just
// under what the glass can show and still hold muted text at 4.5:1, so a
// bright moon or wave shows through the pane and never turns to flat grey
// (specs/depth.md).

const vec3 LAVENDER = vec3(0.706, 0.745, 0.996); // #b4befe
const vec3 MAUVE = vec3(0.796, 0.651, 0.969);    // #cba6f7
const vec3 PINK = vec3(0.961, 0.761, 0.906);     // #f5c2e7
const vec3 PEACH = vec3(0.980, 0.702, 0.529);    // #fab387
const vec3 TEAL = vec3(0.580, 0.886, 0.835);     // #94e2d5
const vec3 ROSEWATER = vec3(0.961, 0.878, 0.863); // #f5e0dc
const vec3 OVERLAY = vec3(0.424, 0.439, 0.525);  // #6c7086
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

// The most light the world may show behind the glass, in linear luminance.
// glass.glsl holds muted text (Subtext0, #a6adc8) at 4.5:1: over glass 0.54
// of Base it lets the frost reach 0.147 before it pulls a pixel toward grey.
// This sits under that, for the frost's blur and its dither.
const float CEILING = 0.12;

// Where the wallpaper is read for px: zoomed 3% so it can move, breathing
// 1% every 20 s, leaning away from the focused window by 1.2% of its
// distance from the middle.
vec2 recessed(vec2 px) {
    vec2 c = resolution * 0.5;
    float zoom = 1.03 + 0.01 * sin(cycle(20.0) * TAU);
    vec2 lean = (c - focused.xy - focused.zw * 0.5) * 0.012 * focusAlpha;
    return c + (px - c) / zoom + lean;
}

// The halo's colour `down` the way down a window: mauve, pink, a touch of
// peach at its foot.
vec3 warmth(float down) {
    return mix(mix(MAUVE, PINK, smoothstep(0.0, 0.7, down)), PEACH, smoothstep(0.75, 1.0, down) * 0.4);
}

// The glint's colour `x` of the way round a rim: lavender, mauve, teal.
vec3 dream(float x) {
    x = fract(x) * 3.0;
    return x < 1.0 ? mix(LAVENDER, MAUVE, smoothstep(0.0, 1.0, x))
         : x < 2.0 ? mix(MAUVE, TEAL, smoothstep(1.0, 2.0, x))
                   : mix(TEAL, LAVENDER, smoothstep(2.0, 3.0, x));
}

// The sheen: two broad soft clouds of light, lavender and mauve, circling
// the screen once a minute and once every two, each breathing.
vec3 sheen(vec2 px) {
    float r = resolution.x * 0.38;
    vec2 a = resolution * vec2(0.35, 0.4) + orbit(60.0, resolution.x * 0.12);
    vec2 b = resolution * vec2(0.68, 0.62) + orbit(120.0, resolution.x * 0.14).yx;
    float da = length(px - a) / r, db = length(px - b) / r;
    return LAVENDER * exp(-da * da) * (0.6 + 0.4 * sin(cycle(12.0) * TAU))
         + MAUVE * exp(-db * db) * (0.6 + 0.4 * sin(cycle(15.0) * TAU + 2.0));
}

// Fireflies: 170 px cells rising a cell every 40 s (seamless: the grid
// repeats), one in five a soft pastel mote, swaying and twinkling.
vec3 fireflies(vec2 px) {
    vec2 p = px + vec2(0.0, cycle(40.0) * 170.0);
    vec2 cell = floor(p / 170.0);
    float seed = hash(cell);
    if (seed < 0.8) return vec3(0.0);
    float phase = hash(cell + 4.2) * TAU;
    vec2 at = (cell + 0.25 + 0.5 * vec2(hash(cell + 3.1), hash(cell + 7.7))) * 170.0
            + vec2(sin(cycle(9.0) * TAU + phase), cos(cycle(13.0) * TAU + phase)) * 10.0;
    float d = length(p - at);
    float twinkle = 0.55 + 0.45 * sin(cycle(5.0) * TAU + phase * 3.0);
    vec3 ink = mix(TEAL, mix(PEACH, LAVENDER, step(0.5, hash(cell + 5.3))), step(0.35, hash(cell + 9.1)));
    return ink * (exp(-d / (3.0 + spread)) + exp(-d / 16.0) * 0.4) * twinkle;
}

// Behind the glass: the colour keeps its hue, drawn a fifth of the way to
// lavender, and its light eases from half the ceiling up to it, so it never
// passes it.
vec3 settled(vec3 c) {
    float y0 = dot(c, LUMA);
    c = mix(c, LAVENDER * y0 / dot(LAVENDER, LUMA), 0.2);
    vec3 l = pow(c, vec3(2.2));
    float y = dot(l, LUMA), knee = CEILING * 0.5;
    float held = y < knee ? y : knee + (CEILING - knee) * (1.0 - exp(-(y - knee) / (CEILING - knee)));
    return pow(l * (held / max(y, 1e-6)), vec3(1.0 / 2.2));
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
            // A soft lavender ring drifts out where the window was.
            light += LAVENDER * glowLine(closingFront(px, e), 2.0, vec2(0.3, 6.0)) * 0.5 * swell(age, 0.1, 1.2);
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0) continue;
        if (kind == LAND) {
            // A pink bloom swells round where it came to rest, a teal ripple
            // spreading from it.
            float fade = 1.0 - smoothstep(0.0, 1.2, age);
            light += PINK * exp(-d / 40.0) * 0.3 * swell(age, 0.12, 1.2) * e.w;
            light += TEAL * glowLine(abs(d - age * 200.0), 1.5) * 0.45 * fade * e.w;
        } else if (kind == OPEN) {
            light += MAUVE * glowLine(openingFront(d, min(age, 0.7)), 2.0) * 0.55 * swell(age, 0.1, 0.7);
        } else if (kind == FOCUS) {
            light += PINK * 0.45 * focusWarmth(d, e);
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    // One pass over the windows: the glass px is behind, the plush shadows
    // they rest on, and a moving window's soft pastel trail.
    Seen seen = UNSEEN;
    float shadow = 0.0, focusRounding = 0.0;
    vec3 light = vec3(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        shadow = max(shadow, windowShadow(px, w, vec2(0.0, 1.0), 16.0 + 22.0 * w.lift, 36.0 + 30.0 * w.lift));
        if (w.i == focusedIndex) focusRounding = w.rounding;
        float speed = length(w.velocity);
        if (speed > 40.0 && w.d > 0.0) {
            float s = wakeStrength(w, 1400.0);
            vec2 c = w.rect.xy + w.rect.zw * 0.5;
            vec2 ab = -w.velocity * 0.25;
            float t = clamp(dot(px - c, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
            float dd = max(rectDistance(px - ab * t, w.rect, w.rounding), 0.0);
            light += mix(PINK, LAVENDER, t) * exp(-dd / 16.0) * (1.0 - t) * 0.3 * s;
        }
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);

    vec3 col = wallpaperAt(recessed(px));
    float luma = dot(col, LUMA);
    vec2 v = px / resolution - 0.5;
    col *= (1.0 - 0.5 * shadow) * (1.0 - 0.3 * dot(v, v));

    light += sheen(px) * (0.1 + 0.1 * voice) * (1.0 - 0.6 * inside);
    // The fireflies keep to the dark round the artwork.
    light += fireflies(px) * (0.5 + 0.6 * voice) * (1.0 - inside) * (1.0 - smoothstep(0.15, 0.4, luma));
    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
        float down = clamp((px.y - focused.y) / max(focused.w, 1.0), 0.0, 1.0);
        light += warmth(down) * exp(-max(fd, 0.0) / 30.0) * step(0.0, fd) * (0.2 + 0.4 * flare + 0.12 * voice) * focusAlpha;
    }
    light += answers(px) * mix(1.0, 0.6, inside);

    // The glass catches a soft rosewater streak.
    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += ROSEWATER * 0.05 * glassStreak(px, o.rect) * o.alpha;
    }

    // Settled behind the glass. Drawn coarse (spread above 0), the world is
    // the glass's alone, so all of it settles there and the frost never
    // blurs unsettled light in at an edge; the screen round each window
    // shows the wallpaper as it is.
    col += (1.0 - col) * (1.0 - exp(-light));
    return vec4(mix(col, settled(col), spread > 0.0 ? 1.0 : inside), 1.0);
}

// Each window's edge (specs/depth.md, part 2): a soft frosted bevel that
// bends the wallpaper through it, lit along the top, a thin rim, and a glint
// of lavender, mauve and teal sliding round it once every 16 s. The focused
// one's rim runs mauve to pink down its sides, in its halo.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 40.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float down = clamp((px.y - w.rect.y) / max(w.rect.w, 1.0), 0.0, 1.0);
    float top = clamp(-n.y, 0.0, 1.0);
    float along = around(px, w.rect);

    // The bevel: the world bent through it, frosted lavender.
    vec3 behind = d < 10.0 ? worldAt(px - n * 12.0).rgb : vec3(0.0);
    float side = glassSide(d, 7.0) * (0.55 + 0.45 * top) * 0.8;
    vec4 edge = vec4(mix(behind * 1.15, LAVENDER * 0.5, 0.2) * side, side);

    // The rim, and the glint along it.
    float k = fract(along - cycle(16.0) - float(w.i) * 0.37) - 0.5;
    float glint = exp(-k * k * 300.0);
    vec3 base = focus ? warmth(down) : mix(OVERLAY, LAVENDER, 0.35 + 0.1 * top);
    vec3 tint = mix(base, dream(along + cycle(30.0)), glint * (focus ? 0.5 : 0.75));
    float rim = (1.0 - smoothstep(0.4, 1.5, abs(d - 0.5))) * (focus ? 0.92 : 0.6 + 0.3 * glint) * (0.9 + 0.1 * w.lift);
    edge = vec4(tint * rim, rim) + edge * (1.0 - rim);

    // Light caught along the top, and a soft spill of the glint and the
    // focus halo off the rim (added light, no cover).
    float catchLight = (1.0 - smoothstep(0.0, 2.0, abs(d + 1.0))) * top * 0.18;
    float off = max(d, 0.0) * step(0.0, d);
    vec3 spill = dream(along + cycle(30.0)) * glint * exp(-off / 5.0) * 0.25;
    if (focus) spill += warmth(down) * (0.12 * exp(-off / 6.0) + 0.08 * exp(-off / 18.0)) * step(0.0, d);
    return vec4(edge.rgb + ROSEWATER * catchLight + spill, max(edge.a, catchLight));
}
