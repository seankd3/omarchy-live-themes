// omarchy-cinema contract 19
// Hackerman: Hackerman's own wallpapers, the synth-scape and the geometric
// mesh, kept crystal clear on an analyst's bench at 3 am. The picture
// breathes a little closer and back once a minute and leans toward the
// focused window; a faint mint scan line runs down the screen every eight
// seconds. The windows are cyber-glass: each casts a dark shadow with a mint
// glow under it, the focused one wears a mint halo while a mint, cyan,
// electric blue and periwinkle signal runs round its rim and two glints
// trace its crop-marked corners, a moving window draws light trails from its
// corners as a long exposure does and bends the picture behind it, and
// speech pulses the halo and the scan. Behind the glass the sun, the horizon
// and the mesh keep their own neon colours, their light folded just under
// what the glass can show and still hold muted text at 4.5:1, so they shine
// through the pane and never go flat grey (specs/depth.md).

const vec3 MINT = vec3(0.51, 0.98, 0.61);     // #82fb9c
const vec3 CYAN = vec3(0.49, 0.97, 0.97);     // #7cf8f7
const vec3 SKY = vec3(0.016, 0.788, 0.89);    // #04c9e3, the synth-scape's horizon
const vec3 ELECTRIC = vec3(0.16, 0.60, 1.0);
const vec3 PERIWINKLE = vec3(0.53, 0.65, 0.87); // #86a7df, Hackerman's magenta
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

// The most light the world may show behind the glass, in linear luminance.
// glass.glsl holds muted text (#a0a8d0) at 4.5:1: over glass 0.52 of
// #0b0c16 the frost may reach 0.18 before it pulls a pixel toward grey. This
// sits under that, for the frost's blur and its dither.
const float CEILING = 0.165;

// The signal's colour `x` of the way round a rim: mint, cyan, electric blue,
// periwinkle, and back.
vec3 signal(float x) {
    x = fract(x) * 4.0;
    return x < 1.0 ? mix(MINT, CYAN, smoothstep(0.0, 1.0, x))
         : x < 2.0 ? mix(CYAN, ELECTRIC, smoothstep(1.0, 2.0, x))
         : x < 3.0 ? mix(ELECTRIC, PERIWINKLE, smoothstep(2.0, 3.0, x))
                   : mix(PERIWINKLE, MINT, smoothstep(3.0, 4.0, x));
}

// Behind the glass: the colour keeps its hue and its light eases from a
// third of the ceiling up toward it on a long shoulder, so the sun still
// reads brighter than the sky round it and nothing passes the ceiling. It
// keeps a quarter more chroma, and what folds hardest, a pale sun or a white
// facet, leans toward the horizon's cyan, so it reads as neon, never grey.
vec3 folded(vec3 c) {
    vec3 l = pow(c, vec3(2.2));
    float y = dot(l, LUMA), knee = CEILING * 0.35;
    if (y <= knee) return c;
    float t = (y - knee) / (CEILING - knee), held = knee + (CEILING - knee) * t / (1.0 + t);
    vec3 sky = pow(SKY, vec3(2.2));
    l = mix(max(mix(vec3(y), l, 1.25), 0.0), sky * (y / dot(sky, LUMA)), 0.6 * (1.0 - held / y));
    return pow(l * (held / dot(l, LUMA)), vec3(1.0 / 2.2));
}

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

// What happened lately, answered at px: the light it gives.
vec3 answers(vec2 px) {
    vec3 light = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.2) break;
        if (kind == CLOSE) {
            // Signal lost: a ring spreads where the window was, cyan
            // cooling to electric blue as it goes.
            float front = closingFront(px, e);
            if (front > 80.0) continue;
            light += mix(CYAN, ELECTRIC, smoothstep(0.0, 0.9, age)) * glowLine(front, 1.0) * 0.5 * swell(age, 0.06, 0.9);
            continue;
        }
        vec4 rect = impulseRect(k);
        float d = rectDistance(px, rect, 0.0);
        if (kind == LAND) {
            // Lock: brackets flash at the four corners where the window
            // settles.
            if (age > 0.6 || d < 0.0) continue;
            vec2 q = abs(px - rect.xy - rect.zw * 0.5) - rect.zw * 0.5;
            float bracket = max(glowLine(abs(q.y - 4.0), 1.0) * step(-30.0, q.x) * step(q.x, 4.5),
                                glowLine(abs(q.x - 4.0), 1.0) * step(-30.0, q.y) * step(q.y, 4.5));
            light += MINT * bracket * 0.6 * e.w * (1.0 - age / 0.6);
        } else if (kind == OPEN) {
            // Handshake: a fine line settles onto the window's edge.
            if (age > 0.7 || d < -2.0) continue;
            light += mix(MINT, CYAN, 0.4) * glowLine(openingFront(d, age), 1.0) * 0.4 * swell(age, 0.08, 0.7);
        } else if (kind == FOCUS) {
            if (d < 0.0) continue;
            light += MINT * 0.3 * focusWarmth(d, e);
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    // One pass over the windows: the glass this point is behind, each
    // window's shadow with a mint glow under it, and a moving window's
    // corner trails over the last 0.15 s, the picture bent behind it.
    Seen seen = UNSEEN;
    float shadow = 0.0, under = 0.0, trails = 0.0, focusRounding = 0.0;
    vec2 stir = vec2(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        shadow = max(shadow, windowShadow(px, w, vec2(0.0, 1.0), 10.0 + 18.0 * w.lift, 14.0 + 22.0 * w.lift));
        under += exp(-max(w.d, 0.0) / 24.0) * step(0.0, w.d) * w.alpha * (0.3 + 0.7 * w.lift);
        if (length(w.velocity) > 40.0 && w.d > 0.0) {
            float s = wakeStrength(w, 1400.0);
            vec4 r = w.rect, was = ago(w, 0.15);
            float c = min(min(segment(px, r.xy, was.xy), segment(px, r.xy + vec2(r.z, 0.0), was.xy + vec2(r.z, 0.0))),
                          min(segment(px, r.xy + vec2(0.0, r.w), was.xy + vec2(0.0, r.w)), segment(px, r.xy + r.zw, was.xy + r.zw)));
            trails += glowLine(c, 1.0) * s;
            float bend = s * exp(-max(rectDistance(px, ago(w, 0.08), w.rounding), 0.0) / 50.0) * exp(-w.d / 90.0);
            stir -= w.velocity / max(length(w.velocity), 1.0) * 6.0 * bend;
        }
        if (w.i == focusedIndex) focusRounding = w.rounding;
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);

    vec3 col = wallpaperAt(lens(px, stir)) * (1.0 - 0.55 * shadow);

    // The scan: a faint mint line down the screen every eight seconds, as
    // wide as a pixel the frost draws, brighter as you speak.
    float scanY = cycle(8.0) * (resolution.y + 200.0) - 100.0;
    float scan = exp(-abs(px.y - scanY) / (1.5 + spread)) + 0.25 * exp(-max(scanY - px.y, 0.0) / 60.0) * step(px.y, scanY);
    vec3 light = MINT * scan * (0.035 + 0.08 * voice);
    light += MINT * min(under, 1.0) * 0.06 * (1.0 - inside);

    // The focused window's mint halo, swelling as it takes the focus and
    // pulsing as you speak.
    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        if (fd > -1.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
            float pulse = voice * (0.5 + 0.5 * sin(fd / 18.0 - cycle(1.0) * TAU * 2.0));
            light += mix(MINT, CYAN, 0.3) * (exp(-fd / 18.0) * (0.18 + 0.4 * flare) + exp(-fd / 80.0) * 0.12 * pulse) * step(0.0, fd) * focusAlpha;
        }
    }
    light += mix(MINT, CYAN, 0.3) * min(trails, 1.0) * 0.5 * (1.0 - inside);
    light += answers(px) * mix(1.0, 0.6, inside);

    // Cyber-glass: a cool reflection streaks each window's glass and a mint
    // line of light runs under its top edge.
    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += (CYAN * 0.03 * glassStreak(px, o.rect) + MINT * 0.03 * exp(-(px.y - o.rect.y) / 40.0)) * o.alpha;
    }

    // The bar rests on a fine mint line.
    float below;
    if (atBar(px, below)) {
        light += MINT * glowLine(abs(below), 1.0) * 0.3;
    }
    col += (1.0 - col) * (1.0 - exp(-light * 1.2));
    // Folded under the glass. Drawn coarse (spread above 0), the world is the
    // glass's alone, so all of it folds there and the frost never blurs
    // unfolded light in at an edge; the screen round each window shows the
    // wallpaper as it is.
    float fold = spread > 0.0 ? 1.0 : inside;
    return vec4(fold > 0.0 ? mix(col, folded(col), fold) : col, 1.0);
}

// Each window's edge (specs/depth.md, part 2): a crisp pane of cyber-glass.
// The picture bends through its outer pixels; its rim is a hairline with
// crop marks carried past each corner; round the focused one the signal runs
// once every twelve seconds and two white-hot glints trace the edge every
// six, brighter as it lifts. A window taking the focus or landing flares
// along its whole rim.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 20.0) return vec4(0.0);
    vec4 r = w.rect;
    vec2 n = edgeNormal(px, r, w.rounding);
    bool focus = w.i == focusedIndex;
    float side = glassSide(d, 5.0);
    vec3 behind = worldAt(px - n * (4.0 + 5.0 * side)).rgb;
    float rim = 1.0 - smoothstep(0.6, 1.6, abs(d - 0.5));
    float s = around(px, r);
    vec3 run = signal(s - cycle(12.0));
    // Taking the focus or landing, any rim flares white-hot cyan and cools.
    float flare = windowFlare(w.i, 1.0);
    vec3 tint = mix(focus ? run * (0.9 + 0.25 * w.lift) : vec3(0.27, 0.30, 0.45), vec3(0.85, 1.0, 1.0), min(flare, 1.0));
    vec2 q = abs(px - r.xy - r.zw * 0.5) - r.zw * 0.5;
    float marks = max((1.0 - smoothstep(0.0, 1.0, abs(q.x - 0.5))) * step(4.0, q.y) * step(q.y, 12.0),
                      (1.0 - smoothstep(0.0, 1.0, abs(q.y - 0.5))) * step(4.0, q.x) * step(q.x, 12.0));
    marks *= focus ? 1.0 : 0.6;
    float glint = 0.0;
    if (focus) {
        float perimeter = 2.0 * (r.z + r.w);
        float a = abs(fract(s - cycle(6.0) + 0.5) - 0.5), b = abs(fract(s - cycle(6.0)) - 0.5);
        glint = (exp(-a * perimeter / 40.0) + exp(-b * perimeter / 40.0)) * exp(-max(d, 0.0) / 3.0) * step(-1.0, d) * (0.6 + 0.4 * w.lift);
    }
    float bloom = exp(-max(d, 0.0) / 6.0) * step(0.0, d) * ((focus ? 0.25 : 0.0) + 0.3 * flare);
    vec3 col = behind * 1.15 * side * 0.85 + tint * max(rim, marks) + run * bloom + mix(run, vec3(1.0), 0.6) * glint;
    float a = clamp(max(max(side * 0.85, max(rim, marks)), max(bloom, glint)), 0.0, 1.0);
    return vec4(col, a);
}
