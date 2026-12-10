// omarchy-cinema contract 19
// Ethereal: Ethereal's own photographs, the cosmic veil, the misty meadow and
// the roadster under the stars, kept crystal clear. The picture breathes a
// little closer and back once a minute and leans toward the focused window;
// its own brightest points, its stars and the sun through the leaves,
// shimmer softly as starlight does, and pearl motes drift up through the
// dark round the windows. The windows are luminous frosted glass: each casts
// a soft deep shadow, the focused one wears a halo from periwinkle at its
// foot to peach at its crown, an aurora turning slowly round its rim, that
// breathes slowly, and a moving window stirs the picture behind it into a
// wake of stardust. Behind the glass the picture keeps its own colours, its
// light eased just under what the glass can show and still hold muted text
// at 4.5:1, so a nebula, the sun in the mist or the roadster glows through
// the pane and never turns to flat grey (specs/depth.md).

const vec3 PERI = vec3(0.49, 0.51, 0.85);
const vec3 PEACH = vec3(1.0, 0.81, 0.68);
const vec3 ORCHID = vec3(0.78, 0.62, 0.76);
const vec3 ORCHID_LIN = vec3(0.578459, 0.349190, 0.546223);
const float ORCHID_LUM = 0.411955;
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
// The most light the picture may show behind the glass, in linear luminance.
// glass.glsl holds muted text (#98a4dc) at 4.5:1 where a pane passes 0.046:
// over glass 0.5 of lighter_background, the lightest shade, that lets the
// frost reach 0.113. This sits under that, for the dither and the light laid
// over the glass.
const float CEILING = 0.09;

// Where the picture is read for px: breathing 1.2 to 1.8% closer once a
// minute round the screen's middle, leaning up to 10 px toward the focused
// window, and bent by `stir`. The lean stays inside the breath's margin, so
// the picture's edge never shows.
vec2 lens(vec2 px, vec2 stir) {
    vec2 mid = resolution * 0.5;
    float zoom = 0.015 + 0.003 * sin(cycle(60.0) * TAU);
    vec2 lean = (focused.xy + focused.zw * 0.5 - mid) / resolution * vec2(14.0, 9.0) * focusAlpha;
    return mid + (px - mid) * (1.0 - zoom) + lean + stir;
}

float luma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
}

// Behind the glass: the picture's light eases from half the ceiling up to
// it in each pixel's own hue, a little richer, so a nebula, the sun in the
// mist or the roadster's chrome glows through the pane as colour and never
// turns to flat grey. Pale light, mist and starlight, eased that far would
// read as dust, so it turns toward orchid as it eases: twilight seen through
// the glass.
vec3 underGlass(vec3 c) {
    vec3 l = pow(c, vec3(2.2));
    float y = max(dot(l, LUMA), 1e-6), knee = CEILING * 0.5;
    float held = y < knee ? y : knee + (CEILING - knee) * (1.0 - exp((knee - y) / (CEILING - knee)));
    float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    l = mix(l, ORCHID_LIN * (y / ORCHID_LUM), 0.4 * (1.0 - smoothstep(0.08, 0.35, chroma)) * smoothstep(knee, CEILING * 4.0, y));
    l = max(mix(vec3(y), l, 1.3), 0.0) * (held / y);
    return pow(l, vec3(1.0 / 2.2));
}

// The picture at p with its own small bright points shimmering: how much
// brighter than the ring 3 px round it each point is, raised or lowered on
// its own slow phase. Drawn coarse or wholly behind frosted glass, the points
// are blurred across their neighbourhood already, so skip the four extra taps.
vec3 starlit(vec2 p, float twinkle, bool skipShimmer) {
    vec3 c = wallpaperAt(p);
    if (skipShimmer) return c;
    float ring = 0.25 * (luma(wallpaperAt(p + vec2(3.0, 0.0))) + luma(wallpaperAt(p - vec2(3.0, 0.0)))
                       + luma(wallpaperAt(p + vec2(0.0, 3.0))) + luma(wallpaperAt(p - vec2(0.0, 3.0))));
    float star = smoothstep(0.02, 0.2, luma(c) - ring);
    if (star <= 0.001) return c;
    float phase = noise(floor(p / 3.0) * 0.37 + orbit(10.0, 2.0));
    return c * (1.0 + star * twinkle * (phase * 1.4 - 0.45) / (1.0 + spread));
}

// A field of round sparks, one in a 6 px cell where chance keeps it (above
// `keep`), reshuffled with `seed`: soft points, never the cells' squares;
// drawn coarse, each gives way to its share of its cell's light.
float sparks(vec2 px, float keep, float seed) {
    vec2 cell = floor(px / 6.0);
    if (hash(cell + seed) < keep) return 0.0;
    vec2 at = (cell + 0.25 + 0.5 * vec2(hash(cell + seed + 3.1), hash(cell + seed + 7.7))) * 6.0;
    return exp(-length(px - at) / (0.8 + spread)) / (1.0 + spread);
}

// The aurora round a window's rim at px: Ethereal's three lights,
// periwinkle, orchid and peach, laid round it by angle and turning once
// every 40 s, so its edge shimmers as a thin sky does.
vec3 aurora(vec2 px, vec4 r) {
    vec2 q = (px - r.xy - r.zw * 0.5) / max(r.zw, vec2(1.0));
    float a = (atan(q.y, q.x) / TAU + cycle(40.0)) * TAU;
    return mix(mix(PERI, ORCHID, 0.5 + 0.5 * sin(a * 2.0)), PEACH, 0.3 + 0.3 * sin(a * 3.0 + 1.7));
}

// Pearl motes: starlight drifting up through the dark round the windows, a
// soft point in one 90 px cell in nine, each twinkling on its own phase,
// pearly from periwinkle through orchid to peach. The field rises 40 cells
// every 400 s and repeats every 40 cells, so the drift never jumps.
vec3 motes(vec2 px) {
    vec2 p = px + vec2(sin(px.y * 0.011 + cycle(23.0) * TAU) * 10.0, cycle(400.0) * 3600.0);
    vec2 cell = floor(p / 90.0);
    cell.y = mod(cell.y, 40.0);
    float seed = hash(cell + 17.0);
    if (seed < 0.89) return vec3(0.0);
    vec2 at = (floor(p / 90.0) + 0.2 + 0.6 * vec2(hash(cell + 3.1), hash(cell + 7.7))) * 90.0;
    float d = length(p - at);
    float twinkle = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(cycle(7.0) * TAU + seed * 90.0), 2.0);
    vec3 pearl = mix(mix(PERI, ORCHID, hash(cell + 5.3)), PEACH, 0.6 * hash(cell + 9.1));
    return pearl * (exp(-d / (1.3 + spread)) + exp(-d / 9.0) * 0.15) * twinkle / (1.0 + spread);
}

// What happened lately, answered at px: the light it gives, and how it stirs
// the picture (`stir`, px).
vec3 answers(vec2 px, out vec2 stir) {
    vec3 light = vec3(0.0);
    stir = vec2(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.8) break;
        if (kind == CLOSE) {
            // Stardust: the window's light scatters outward as a ring of
            // sparks, peach, and fades.
            float front = closingFront(px, e);
            if (front > 140.0) continue;
            float fade = swell(age, 0.1, 1.4);
            light += PEACH * exp(-front / 14.0) * (0.1 + 1.2 * sparks(px, 0.8, floor(age * 12.0))) * fade;
            light += ORCHID * exp(-front / 50.0) * 0.05 * fade;
            continue;
        }
        vec4 rect = impulseRect(k);
        float d = rectDistance(px, rect, 14.0);
        if (kind == LAND) {
            // The picture ripples softly out from where the window settles.
            if (d < 0.0) continue;
            float front = d - age * 360.0;
            if (abs(front) > 200.0) continue;
            float fade = exp(-age * 2.0) * e.w;
            vec2 out_ = normalize(px - rect.xy - rect.zw * 0.5 + 1e-3);
            stir += out_ * 5.0 * sin(front / 30.0) * exp(-abs(front) / 80.0) * fade;
            light += aurora(px, rect) * (exp(-abs(front) / 50.0) * 0.08 + exp(-abs(front - 6.0) / 10.0) * 0.1) * fade;
        } else if (kind == OPEN) {
            // A bubble of light settles onto the window as it opens.
            if (age > 1.0 || d < -2.0) continue;
            light += mix(PERI, PEACH, 0.5) * (glowLine(openingFront(d, min(age, 0.7)), 2.0, vec2(0.4, 6.0)) * 0.3 + 0.15 * exp(-d / 60.0)) * swell(age, 0.15, 1.0);
        } else if (kind == FOCUS) {
            if (d < 0.0) continue;
            light += PEACH * 0.3 * focusWarmth(d, e);
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    // One pass over the windows: the glass this point is behind, their soft
    // deep shadows (longer as focus lifts them), the faint light gathered
    // round each, and how a moving window stirs the picture behind it, with
    // a wake of stardust.
    Seen seen = UNSEEN;
    float near = 0.0, shadow = 0.0, dust = 0.0, focusRounding = 0.0;
    vec2 stir = vec2(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        if (w.d > 0.0 && w.d < 320.0) near += exp(-w.d / 70.0) * w.alpha;
        shadow = max(shadow, windowShadow(px, w, vec2(0.0, 1.0), 18.0 + 26.0 * w.lift, 30.0 + 30.0 * w.lift));
        if (w.i == focusedIndex) focusRounding = w.rounding;
        if (length(w.velocity) > 40.0 && w.d > 0.0) {
            float s = wakeStrength(w, 1500.0);
            float wake = exp(-max(rectDistance(px, ago(w, 0.12), w.rounding), 0.0) / 60.0) * exp(-w.d / 120.0) * s;
            stir -= w.velocity / max(length(w.velocity), 1.0) * 7.0 * wake;
            dust += wake * sparks(px, 0.9, floor(cycle(1.0) * 20.0));
        }
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    vec2 answered_stir = vec2(0.0);
    vec3 answered = impulseCount > 0 ? answers(px, answered_stir) : vec3(0.0);

    vec3 col = starlit(lens(px, stir + answered_stir), 0.5 + 0.5 * voice, spread > 0.0 || inside > 0.99) * (1.0 - 0.45 * shadow);

    // The halo round the focused window, periwinkle at its foot and peach
    // at its crown, breathing every eight seconds, swelling as it takes the
    // focus and shimmering a little as you speak.
    vec3 light = mix(PERI, PEACH, 0.3) * min(near, 1.0) * 0.035 * (1.0 - inside);
    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        if (fd > 0.0 && fd < 260.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
            float high = clamp((focused.y + focused.w - px.y) / max(focused.w, 1.0), 0.0, 1.0);
            float breath = 0.5 + 0.5 * sin(cycle(8.0) * TAU);
            float shimmer = 1.0 + 0.25 * voice * sin(fd / 14.0 - cycle(2.0) * TAU);
            vec3 ink = mix(mix(PERI, PEACH, 0.15 + 0.7 * high), aurora(px, focused), 0.45);
            light += ink * exp(-fd / (36.0 + 14.0 * breath))
                   * (0.16 + 0.05 * breath + 0.35 * flare + 0.1 * voice) * shimmer * focusAlpha;
        }
    }
    if (inside < 0.99) {
        light += PEACH * min(dust, 1.0) * 0.7 * (1.0 - inside);
        if (spread == 0.0) light += motes(px) * (0.55 + 0.45 * voice) * (1.0 - inside);
    }
    if (impulseCount > 0) light += answered * mix(1.0, 0.6, inside);

    // The glass is luminous: soft light gathers in its upper part, and a
    // streak crosses it.
    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += (mix(PERI, PEACH, 0.6) * 0.04 * exp(-(px.y - o.rect.y) / 160.0) + vec3(0.025) * glassStreak(px, o.rect)) * o.alpha;
    }

    // The bar rests on a soft periwinkle line.
    float below;
    if (atBar(px, below)) {
        light += PERI * glowLine(abs(below), 1.2, vec2(0.4, 6.0)) * 0.25;
    }
    // Drawn coarse (spread above 0), the world is the glass's alone, so all
    // of it eases there and the frost never blurs unheld light in at an
    // edge; the screen round each window shows the picture as it is.
    col += (1.0 - col) * (1.0 - exp(-light * 1.3));
    float ug = spread > 0.0 ? 1.0 : inside;
    if (ug > 0.001) col = mix(col, underGlass(col), ug);
    return vec4(col, 1.0);
}

// Each window's edge (specs/depth.md, part 2): luminous frosted glass, softly
// rounded. The picture bends bright through its outer pixels; a soft rim of
// light runs round it, brighter at its top where the light falls; on the
// focused window the rim runs from periwinkle at its foot to peach at its
// crown.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 24.0) return vec4(0.0);
    vec4 r = w.rect;
    vec2 n = edgeNormal(px, r, w.rounding);
    bool focus = w.i == focusedIndex;
    float side = glassSide(d, 8.0);
    vec3 behind = worldAt(px - n * (5.0 + 6.0 * side)).rgb;
    float rim = 1.0 - smoothstep(0.5, 1.8, abs(d - 0.5));
    float high = clamp((r.y + r.w - px.y) / max(r.w, 1.0), 0.0, 1.0);
    float top = 0.75 + 0.25 * clamp(-n.y, 0.0, 1.0);
    vec3 sky = focus ? mix(mix(PERI, PEACH, high), aurora(px, r), 0.4) : vec3(0.0);
    vec3 tint = focus ? sky * (0.9 + 0.2 * w.lift) : mix(vec3(0.24, 0.27, 0.46), vec3(0.42, 0.44, 0.66), high);
    float halo = focus ? exp(-max(d, 0.0) / 10.0) * step(0.0, d) * (0.2 + 0.1 * w.lift + 0.2 * windowFlare(w.i, 0.6)) : 0.0;
    vec3 col = behind * 1.3 * side * 0.85 + tint * rim * top + sky * halo;
    float a = clamp(max(max(side * 0.85, rim * top), halo), 0.0, 1.0);
    return vec4(col, a);
}
