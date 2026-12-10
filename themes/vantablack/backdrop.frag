// omarchy-cinema contract 19
// Vantablack: Omarchy's own Vantablack wallpapers (the dot hands, the
// twisted stairs, the deep and stacked layers) kept as they are, stark and
// monochrome, brought alive. The picture breathes a percent nearer and back
// every 60 s and leans toward the window in hand, and a single silver light
// circles that window once every 24 s, glinting off the ridges and edges of
// the picture's own relief as it passes, so the architecture turns in it.
// Behind the glass the picture's white dots and lit edges fold smoothly
// down, in their own grey, under the glass's 4.5:1 hold, so they read
// through as dimmed silver and never flatten to the hold's grey.
// Each window is a slab of polished obsidian glass, and light passing
// through its edge folds into razor-clean silver caustics just outside it,
// curves that crawl slowly along the edge and add where two windows' light
// meets. The window in hand casts the brightest, and a glint circles its rim.

const vec3 SILVER = vec3(0.88, 0.89, 0.91);
const vec3 GRAPHITE = vec3(0.36, 0.37, 0.39);
// Where the upper-left light falls from, for the slabs' bevels.
const vec2 LIGHT = vec2(-0.41, -0.91);

// The brightest the picture may be under the glass: at glass 0.5 over black,
// muted text (#8a8a8a) keeps 4.5:1 up to 0.27, so a margin is left for the
// light the slabs cast and the frost's dither. Lighter than KNEE it bends
// smoothly toward CEILING.
const float KNEE = 0.15, CEILING = 0.25;

// The wallpaper, alive: drawn 0.5% to 1.5% nearer, breathing every 60 s, and
// leaning toward the focused window within the margin that leaves, so its
// edge never shows.
vec3 wall(vec2 px) {
    float zoom = 1.01 + 0.005 * sin(cycle(60.0) * TAU);
    vec2 mid = resolution * 0.5;
    vec2 toward = (focused.xy + focused.zw * 0.5 - mid) / mid * focusAlpha;
    return wallpaperAt(mid + (px - mid) / zoom + toward * mid * (1.0 - 1.0 / zoom) * 0.8);
}

float luma(vec3 c) {
    return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

// The picture as the glass shows it: its darks as they are, its white dots
// and lit edges folded under CEILING, so they read through the smoked glass
// as dimmed silver and never as the flat grey the glass would hold them to.
vec3 underGlass(vec3 c) {
    float l = luma(c), over = max(l - KNEE, 0.0);
    float held = l - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    return c * held / max(l, 1e-4);
}

// The circling light on the picture's relief at px, where the wallpaper is
// `seen`: the slope of its brightness, read a step away (wider where the
// world is drawn coarse for the frost), turned toward a light that circles
// the focused window (the middle of the screen with none). Ridges that face
// the light glint; the light reaches furthest near it.
float relief(vec2 px, vec3 seen) {
    float s = max(1.5, spread);
    float l = luma(seen);
    vec2 slope = vec2(luma(wall(px + vec2(s, 0.0))) - l, luma(wall(px + vec2(0.0, s))) - l) / s;
    vec2 centre = focused.xy + focused.zw * 0.5;
    vec2 lamp = centre + orbit(24.0, 0.5 * length(focused.zw) + 120.0);
    vec2 to = lamp - px;
    float near = exp(-length(to) / 520.0);
    return max(dot(slope, normalize(to)), 0.0) * 22.0 * (0.25 + 0.75 * near * mix(0.4, 1.0, focusAlpha));
}

// The caustic window w casts at px, `d` px outside its edge: crescents of
// light its edge bends, each springing from the edge, bowing out up to 14 px
// and folding back into it, in whole lobes round the window (so they close
// on themselves) that crawl round once every two minutes. Each is brightest
// on its fold, sharp outside it and soft inside, as a caustic is. Drawn
// coarse for the frost, the fold softens by the spread so it never beats
// against the frost's pixels.
float caustic(vec2 px, Window w, float d, float phase) {
    vec4 r = w.rect;
    float lobes = max(floor((r.z + r.w) / 300.0), 2.0);
    float s = around(px, r) * TAU;
    float wave = 0.5 + 0.5 * cos(lobes * s + cycle(120.0) * TAU + phase);
    float bow = wave * wave * wave;
    float x = 14.0 * bow - d;
    float soft = 0.8 + spread;
    float inner = 0.35 / sqrt(max(x, 0.0) / soft + 0.35);
    float outer = exp(min(x, 0.0) / soft);
    return mix(outer, inner, step(0.0, x)) * sqrt(bow) * exp(-d / 26.0);
}

// The picture answering what happened lately, briefly: silver light at px,
// and how much of the picture's own light a slab drinks there (`absorb`).
float answers(vec2 px, out float absorb) {
    float a = 0.0;
    absorb = 0.0;
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.2) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            // The last of its light leaves as one thin ring.
            float front = closingFront(px, e);
            if (front > 40.0) continue;
            a += glowLine(front, 0.7, vec2(0.15, 4.0)) * 0.7 * swell(age, 0.05, 0.9);
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 420.0) continue;
        if (kind == OPEN) {
            // Light finds the new slab's edge: a razor line settles on it.
            if (age > 0.7) continue;
            a += glowLine(openingFront(d, age), 0.7, vec2(0.15, 4.0)) * 0.9 * swell(age, 0.1, 0.7);
        } else if (kind == LAND) {
            // The slab sets down and drinks the light round it, and its
            // light shivers out once: a thin ring runs off its edge and is
            // gone, the picture returning behind it, and the edge flares.
            float f = abs(d - age * 360.0);
            float glow = (1.0 - smoothstep(0.0, 1.2, age)) * exp(-age * 2.2) * e.w;
            a += (glowLine(f, 0.8, vec2(0.2, 6.0)) * 0.9 + exp(-d / 6.0) * 1.2 * exp(-age * 4.0)) * glow;
            absorb += exp(-d / 80.0) * (1.0 - smoothstep(0.0, age * 360.0 + 1.0, d)) * glow * 0.7;
        } else if (kind == FOCUS) {
            // Focus darkens the picture round the slab and draws a razor
            // line onto its edge, instead of a bloom.
            a += glowLine(d, 0.7, vec2(0.15, 4.0)) * 0.7 * swell(age, 0.1, 0.9) * e.w;
            absorb += 0.5 * focusWarmth(d, e);
        }
    }
    return a;
}

vec4 backdrop(vec2 px) {
    // One pass over the windows: the one this point is under, the shadow
    // each casts straight down, and the light each casts outside itself: its
    // caustic, brighter as focus lifts it and while you speak to it, and a
    // moving slab's streaks, razor lines drawn back from its corners along
    // its last 0.25 s.
    Seen seen = UNSEEN;
    float light = 0.0, rims = 0.0, streaks = 0.0, shadow = 0.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        shadow = max(shadow, windowShadow(px, w, vec2(0.0, 1.0), 14.0 + 26.0 * w.lift, 20.0 + 30.0 * w.lift));
        if (w.d <= 0.0) continue;
        bool focus = w.i == focusedIndex;
        float power = (0.30 + 0.45 * w.lift + (focus ? 0.35 * voice : 0.0)) * w.alpha;
        if (w.d < 150.0) {
            rims += caustic(px, w, w.d, float(w.i) * 2.3) * power * 1.4;
            light += exp(-w.d / 1.6) * 0.55 * power;
        }
        float speed = length(w.velocity);
        if (speed >= 40.0) {
            float k = wakeStrength(w, 1300.0);
            vec4 r = w.rect;
            vec2 tail = -w.velocity * 0.25;
            for (int c = 0; c < 4; c++) {
                vec2 a = r.xy + r.zw * vec2(float(c & 1), float(c >> 1));
                float t = clamp(dot(px - a, tail) / max(dot(tail, tail), 1e-3), 0.0, 1.0);
                streaks += glowLine(segment(px, a, a + tail), 0.7 + spread * 0.5, vec2(0.12, 5.0)) * (1.0 - t) * (1.0 - t) * k;
            }
        }
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);

    // The picture, deeper in the slabs' shadows, its relief catching the
    // circling light. Where two windows' caustics cross, the light adds and
    // the curve goes white-hot; alone, it is graphite fading into silver at
    // the fold.
    vec3 col = wall(px);
    float glint = relief(px, col) * (1.0 - shadow) * mix(1.0, 0.4, inside);
    float absorb;
    float answer = answers(px, absorb);
    col *= (1.0 - 0.7 * shadow) * (1.0 - min(absorb, 0.85));
    col = 1.0 - (1.0 - col) * exp(-SILVER * glint * 1.2);
    // Drawn coarse (spread above 0), the world is the glass's alone: round
    // the windows the picture and its glints fold, so the blur reads no
    // unfolded light at an edge, and the slabs' light is cast over them; the
    // screen shows the picture as it is. Under a window the slabs' light
    // folds with the picture, at the end.
    if (spread > 0.0) col = mix(col, underGlass(col), 1.0 - inside);
    vec3 lit = GRAPHITE * rims + SILVER * (light + rims * rims * 0.6);
    lit += SILVER * (answer + 0.8 * streaks) * mix(1.0, 0.45, inside);

    // Under the glass: a whisper of the slab's own reflection, a streak that
    // slides with it.
    int over = seen.over;
    if (over >= 0) {
        Window o = window(px, over);
        lit += GRAPHITE * 0.035 * glassStreak(px, o.rect) * o.alpha * inside;
    }

    // The bar's lower edge: one graphite hairline, silvering as you speak.
    float below;
    if (atBar(px, below)) {
        float line = 1.0 - smoothstep(0.25, 1.0, abs(below));
        lit += mix(GRAPHITE, SILVER, voice) * line * (0.32 + 0.5 * voice);
        lit += SILVER * exp(-abs(below) / 8.0) * 0.05 * voice;
    }
    col = 1.0 - (1.0 - col) * exp(-lit * 1.2);
    return vec4(mix(col, underGlass(col), inside), 1.0);
}

// Each slab's edge (specs/depth.md, part 2): polished obsidian. Its outer
// three pixels show the picture bent through it, dark but where a caustic,
// an answer or the picture's own light passes behind; one razor hairline
// traces it, graphite at rest and silver on the slab in hand, where a single
// glint circles the rim once every sixteen seconds with a short fading tail.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 10.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    vec3 behind = worldAt(px + n * 9.0).rgb;
    float passing = smoothstep(0.08, 0.45, dot(behind, vec3(0.33)));
    float hair = 1.0 - smoothstep(0.3, 1.1, abs(d - 0.5));
    float glint = 0.0;
    if (focus) {
        float perim = 2.0 * (w.rect.z + w.rect.w);
        float behindGlint = fract(cycle(16.0) - around(px, w.rect)) * perim;
        glint = exp(-behindGlint / 140.0) * (1.0 - smoothstep(0.0, 2.0, behindGlint) * 0.4);
    }
    // The bevel faces the upper-left light: silver-white along the top and
    // left, falling to graphite along the bottom and right.
    float facing = 0.5 + 0.5 * dot(n, LIGHT);
    vec3 tint = focus ? mix(mix(GRAPHITE * 1.6, SILVER, facing), vec3(1.0), max(glint, facing * facing * 0.5))
                      : GRAPHITE * (0.55 + 0.6 * facing) * (0.75 + 0.35 * w.lift);
    float rim = min(hair * ((focus ? 0.75 + 0.25 * facing : 0.6) + 0.8 * passing + 0.6 * glint), 1.0);
    float side = glassSide(d, 3.0);
    vec3 col = behind * 1.25 * side * 0.9 * (1.0 - hair) + tint * rim;
    float a = clamp(max(side * 0.9, rim), 0.0, 1.0);
    return vec4(min(col, vec3(a)), a);
}
