// omarchy-cinema contract 19
// Ristretto: the theme's own wallpaper, the launch stripes, the colour
// curves, the coffee beans or the industrial moon, alive. The picture
// breathes slowly and leans a little away from the focused window, and a
// warm espresso-terracotta light drifts across it as from a lamp moving in
// a cafe. Heat rises off every window's top edge, the picture shimmering
// above it with a faint steam; windows cast warm shadows, and the focused
// one wears one peach line, a crema-gold glint sliding round it. Behind the
// glass the picture keeps its own colours, a little toward crema, its light
// eased just under what the glass shows with muted text at 4.5:1, so the
// moon, the curves and the beans show through the pane, never flat grey.
// Dictating, the steam lifts and the roast glows along the foot.

const vec3 DARK_ROAST = vec3(0.070, 0.055, 0.055);
const vec3 ESPRESSO = vec3(0.150, 0.122, 0.122);
const vec3 CREMA = vec3(0.520, 0.350, 0.240);
const vec3 FOAM = vec3(0.780, 0.640, 0.520);
const vec3 PEACH = vec3(0.953, 0.553, 0.439);
const vec3 TERRACOTTA = vec3(0.700, 0.330, 0.230);
const vec3 STEAM = vec3(0.900, 0.840, 0.820);
const vec3 BROWN_LINE = vec3(0.350, 0.272, 0.255);
const vec3 GOLD = vec3(0.976, 0.800, 0.424); // #f9cc6c
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
// The most light the picture may show behind the glass, in linear luminance.
// glass.glsl holds muted text (#c3b7b8) at 4.5:1: over glass 0.52 of #2c2525
// it lets the frost reach 0.168 before it pulls a pixel toward grey. This
// sits under that, for the frost's blur and its dither.
const float CEILING = 0.15;
// The lamp hangs above and a little to the right.
const vec2 LIGHT = vec2(-0.20, 1.0);
// How far heat rises off a window's top, px.
const float RISE = 110.0;

float luma(vec3 c) {
    return dot(c, LUMA);
}

// Where px reads the wallpaper: breathing 1% about the screen's middle over
// 40 s and leaning up to 14 px away from the focused window, held 2% in from
// the picture's edges so the lean never runs off it; `sway` moves it further.
vec2 lens(vec2 px, vec2 sway) {
    vec2 mid = resolution * 0.5;
    float zoom = 1.025 + 0.005 * sin(cycle(40.0) * TAU);
    vec2 lean = (focused.xy + focused.zw * 0.5 - mid) * vec2(0.012, 0.008) * focusAlpha;
    return mid + (px - mid) / zoom + lean + sway;
}

// Behind the glass: the colour keeps its hue, drawn a sixth of the way to
// crema and a fifth richer, so the glass over it does not grey it, and its
// light eases from half the ceiling up to it, never past.
vec3 settled(vec3 c) {
    c = mix(c, CREMA * luma(c) / luma(CREMA), 0.16);
    vec3 l = pow(c, vec3(2.2));
    float y = dot(l, LUMA), knee = CEILING * 0.5;
    float held = y < knee ? y : knee + (CEILING - knee) * (1.0 - exp(-(y - knee) / (CEILING - knee)));
    l = max(mix(vec3(y), l, 1.2), 0.0) * (held / max(y, 1e-6));
    return pow(l, vec3(1.0 / 2.2));
}

// Rising heat at px, -1 to 1: two layers of it climbing forever without a
// seam, half a cycle apart, each faded out as it wraps.
float heatAt(vec2 px) {
    float ph = cycle(4.0);
    vec2 p = px * vec2(0.045, 0.030);
    float a = noise(p + vec2(0.0, ph * 3.0));
    float b = noise(p + vec2(5.2, fract(ph + 0.5) * 3.0));
    return mix(b, a, 1.0 - abs(2.0 * ph - 1.0)) * 2.0 - 1.0;
}

// Faint steam wisps over the heat: soft columns lifting.
float steamAt(vec2 px) {
    float ph = cycle(8.0);
    vec2 p = px * vec2(0.020, 0.010);
    float a = noise(p + vec2(0.0, ph * 2.0));
    float b = noise(p + vec2(3.7, fract(ph + 0.5) * 2.0));
    return smoothstep(0.5, 0.9, mix(b, a, 1.0 - abs(2.0 * ph - 1.0)));
}

// One-shot answers: x = crema light, y = peach ink; `bend` moves where the
// picture is read, a drop's rings running out through it.
vec2 answers(vec2 px, out vec2 bend) {
    vec2 a = vec2(0.0);
    bend = vec2(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.5) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            // A last puff of steam where the window was.
            float front = closingFront(px, e);
            if (front > 150.0) continue;
            float g = swell(age, 0.12, 1.0);
            a.x += exp(-front / 36.0) * 0.5 * g;
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 420.0) continue;
        if (kind == OPEN) {
            // Crema blooms round the new window and settles onto its edge.
            if (age > 0.8) continue;
            float on = openingFront(d, age);
            float g = swell(age, 0.15, 0.8);
            a.y += (1.0 - smoothstep(0.6, 2.2, on)) * 0.6 * g;
            a.x += exp(-on / 22.0) * 0.45 * g;
        } else if (kind == LAND) {
            // A drop into the cup: rings run out through the picture.
            float f = d - age * 260.0;
            float g = (1.0 - smoothstep(0.0, 1.5, age)) * exp(-age * 1.4) * e.w;
            bend += normalize(px - e.xy + 1e-3) * sin(clamp(f / 14.0, -9.42, 9.42)) * exp(-abs(f) / 50.0) * 2.5 * g;
            a.y += exp(-abs(f - 8.0) / 14.0) * 0.35 * g;
        } else if (kind == FOCUS) {
            a.y += 0.55 * focusWarmth(d, e);
            a.x += 0.25 * focusWarmth(d, e);
        }
    }
    return a;
}

// A moving window trails warmth from its corners and drags the picture a
// little behind it.
void wake(vec2 px, Window w, inout float trail, inout vec2 drag) {
    float speed = length(w.velocity);
    if (speed < 40.0) return;
    float k = wakeStrength(w, 1100.0);
    vec4 r = w.rect;
    vec2 tail = -w.velocity * 0.28;
    for (int c = 0; c < 4; c++) {
        vec2 a = r.xy + r.zw * vec2(float(c & 1), float(c >> 1));
        float t = clamp(dot(px - a, tail) / max(dot(tail, tail), 1e-3), 0.0, 1.0);
        float dist = segment(px, a, a + tail);
        trail += exp(-dist / (3.0 + 18.0 * t)) * (1.0 - t) * 0.7 * k;
    }
    float behind = rectDistance(px, ago(w, 0.14), w.rounding);
    drag -= w.velocity * 0.005 * k * exp(-max(behind, 0.0) / 60.0);
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float near = 0.0, warm = 0.0, heat = 0.0, focusRounding = 0.0, shadow = 0.0, trail = 0.0;
    vec2 drag = vec2(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float d = max(w.d, 0.0);
        near += exp(-d / 60.0) * w.alpha;
        warm = max(warm, exp(-d / 90.0) * (0.5 + 0.5 * w.lift) * w.alpha);
        // Heat over the window's top edge, thinning as it rises and at the
        // window's ends.
        vec4 r = w.rect;
        float up = r.y - px.y;
        if (up > -2.0 && up < RISE) {
            float along = min(px.x - r.x, r.x + r.z - px.x);
            heat = max(heat, (1.0 - up / RISE) * smoothstep(0.0, 40.0, along) * smoothstep(-2.0, 6.0, up) * w.alpha);
        }
        if (w.i == focusedIndex) focusRounding = w.rounding;
        shadow = max(shadow, windowShadow(px, w, LIGHT, 14.0 + 24.0 * w.lift, 22.0 + 30.0 * w.lift));
        wake(px, w, trail, drag);
    }
    float nearest = seen.nearest;
    float inside = 1.0 - smoothstep(-1.0, 1.0, nearest);
    near = clamp(near, 0.0, 1.0);
    heat *= 1.0 + voice;

    vec2 bend;
    vec2 a = answers(px, bend);
    float shimmer = heat > 0.0 ? heatAt(px) : 0.0;
    vec3 photo = wallpaperAt(lens(px, vec2(shimmer * 1.6, shimmer * 0.8) * heat + drag + bend));

    vec3 col = photo;
    if (nearest > -1.0) {
        vec3 world = photo;

        // A warm lamp drifts slowly across the picture, a second softer one
        // circling the other way.
        vec2 lamp1 = resolution * (0.5 + vec2(0.34, 0.26) * vec2(cos(cycle(90.0) * TAU), sin(cycle(90.0) * TAU)));
        vec2 lamp2 = resolution * (0.5 + vec2(0.30, 0.30) * vec2(cos(-cycle(60.0) * TAU + 2.0), sin(-cycle(60.0) * TAU + 2.0)));
        float lit = exp(-pow(length(px - lamp1) / (resolution.y * 0.55), 2.0)) * 0.10
                  + exp(-pow(length(px - lamp2) / (resolution.y * 0.40), 2.0)) * 0.06;
        world += PEACH * lit * (1.0 - 0.5 * luma(photo));

        // Grounded: the picture dims as a window nears it and lies in its
        // warm shadow; heat warms the air round each window.
        world *= 1.0 - near * 0.10;
        world = mix(world, DARK_ROAST, shadow * 0.50);
        world = mix(world, TERRACOTTA, warm * 0.06);

        // Faint steam lifting off the window tops.
        if (heat > 0.0) world = mix(world, STEAM, steamAt(px) * heat * (0.10 + 0.10 * voice));

        // A warm peach glow round the focused window.
        float fd = focusAlpha > 0.0 ? rectDistance(px, focused, focusRounding) : FAR;
        if (fd > -1.0 && fd < 60.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.4) : 0.0;
            world = mix(world, PEACH, exp(-max(fd, 0.0) / 16.0) * (0.18 + 0.16 * flare + 0.10 * voice) * focusAlpha);
        }

        float clear = smoothstep(4.0, 14.0, nearest);
        world = mix(world, FOAM, min(a.x, 1.0) * 0.45 * clear);
        world = mix(world, PEACH, min(a.y + trail, 1.0) * 0.6 * clear);

        // Voice: the roast glows along the foot.
        if (voice > 0.005) {
            float foot = resolution.y - px.y;
            world = mix(world, TERRACOTTA, exp(-foot / (24.0 + 60.0 * voice)) * voice * 0.40 * clear);
        }
        col = mix(world, col, inside);
    }
    int over = seen.over;
    if (over >= 0) {
        Window o = window(px, over);
        vec4 r = o.rect;
        float top = exp(-max(px.y - r.y, 0.0) / 90.0);
        col = mix(col, FOAM, (0.05 * glassStreak(px, r) + 0.05 * top) * o.alpha * inside);
    }
    // Settled behind the glass. Drawn coarse (spread above 0), the world is
    // the glass's alone, so all of it settles there and the frost never
    // blurs unsettled light in at an edge; the screen round each window
    // shows the picture as it is.
    float settle = spread > 0.0 ? 1.0 : inside;
    if (settle > 0.0) col = mix(col, settled(col), settle);

    float below;
    if (atBar(px, below)) {
        col = mix(col, ESPRESSO, 0.4 * step(below, 0.0));
        col = mix(col, PEACH, (1.0 - smoothstep(0.3, 1.1, abs(below))) * 0.45);
        col = mix(col, CREMA, exp(-max(below, 0.0) / 14.0) * step(0.0, below) * 0.08);
    }
    return vec4(col, 1.0);
}

// Each window's edge: warm espresso glass with a soft rounded rim. The
// picture outside bends through its outer pixels; a roasted-brown hairline
// holds it at rest, its top catching the lamp's light; the focused window
// wears one peach line in a warm glow. A glint of crema runs round every rim
// once in 14 s, gold on the focused one, faint foam on the rest.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 20.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float flare = windowFlare(w.i, 0.5);
    vec3 outside = worldAt(px + n * 10.0).rgb;
    float top = max(-n.y, 0.0);
    float k = fract(around(px, w.rect) - cycle(14.0) - float(w.i) * 0.37) - 0.5;
    float glint = exp(-k * k * 420.0);

    float edge = glassSide(d, 5.0);
    vec3 bent = mix(outside, TERRACOTTA, 0.15);
    vec3 rest = mix(mix(BROWN_LINE, FOAM, 0.30 * top), FOAM, glint * 0.35);
    vec3 tint = focus ? mix(mix(PEACH, FOAM, 0.2 * top), GOLD, glint * 0.85) : rest;
    float line = focus
        ? (1.0 - smoothstep(0.8, 1.8, abs(d - 0.9))) * 0.95
        : (1.0 - smoothstep(0.35, 1.2, abs(d - 0.5))) * (0.78 + 0.15 * glint);
    float off = max(d, 0.0) * step(0.0, d);
    float halo = focus ? exp(-off / 10.0) * step(0.0, d) * (0.22 + 0.18 * flare) : 0.0;
    float sheen = glint * exp(-off / 4.0) * step(0.0, d) * (focus ? 0.35 : 0.12);

    float a = clamp(max(max(edge * 0.62, line), halo), 0.0, 1.0);
    vec3 col = bent * edge * 0.62 * (1.0 - line) + tint * line + PEACH * halo;
    return vec4(min(col, vec3(a)) + (focus ? GOLD : FOAM) * sheen, a);
}
