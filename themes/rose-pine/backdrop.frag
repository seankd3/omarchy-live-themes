// omarchy-cinema contract 19
// Rosé Pine: Dawn. The wallpaper Omarchy shows, its warm dawn artwork kept
// crystal clear, breathing a hair closer and back and leaning toward the
// focus, with a thin morning mist drifting low across it. Windows are panes
// of parchment glass the artwork glows through, its darks lifted just enough
// for the ink, each rimmed in dawn light, rose toward the sun and pine-teal
// away, with diffuse lilac shadows. A dragged pane leaves a trail of rose
// petal light, a landing sends pond ripples through the mist, and dictation
// raises a gold sun from the foot of the screen.
// Focus is a halo whose light drifts round the pane from foam through iris
// to rose.

const vec3 BASE = vec3(0.980, 0.957, 0.929);
const vec3 SURFACE = vec3(1.0, 0.980, 0.953);
const vec3 HIGHLIGHT = vec3(0.808, 0.792, 0.804);
const vec3 SUBTLE = vec3(0.475, 0.459, 0.576);
const vec3 GOLD = vec3(0.918, 0.616, 0.204);
const vec3 ROSE = vec3(0.843, 0.510, 0.494);
const vec3 PINE = vec3(0.157, 0.412, 0.514);
const vec3 FOAM = vec3(0.337, 0.580, 0.624);
const vec3 IRIS = vec3(0.565, 0.478, 0.663);

// The dawn light at `at`, 0 to 1 round: foam, iris, rose and back to foam.
vec3 dawnHue(float at) {
    at = fract(at);
    vec3 c = mix(FOAM, IRIS, smoothstep(0.0, 0.34, at));
    c = mix(c, ROSE, smoothstep(0.33, 0.67, at));
    return mix(c, FOAM, smoothstep(0.66, 1.0, at));
}

// `c` raised in warm ivory light until its luma reaches `least`, and no
// further: an even lift (SURFACE's luma is 0.982), so its colour stays as
// vivid; light colours untouched.
vec3 morning(vec3 c, float least) {
    float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
    return min(c + SURFACE * (max(least - y, 0.0) / 0.982), vec3(1.0));
}

// The wallpaper at q as the morning holds it: 2% closer than Omarchy draws
// it, so it can lean, breathing 0.6% closer and back every 24 s; four taps
// a pixel on the exposed morning so fine dots stay dots, one tap under frost.
vec3 room(vec2 q, bool fast) {
    vec2 c = resolution * 0.5;
    vec2 at = c + (q - c) / (1.02 + 0.006 * sin(cycle(24.0) * TAU));
    if (fast) return wallpaperAt(at);
    return 0.25 * (wallpaperAt(at + vec2(-0.125, -0.375)) + wallpaperAt(at + vec2(0.375, -0.125))
                 + wallpaperAt(at + vec2(0.125, 0.375)) + wallpaperAt(at + vec2(-0.375, 0.125)));
}

// Where the morning leans: a few px toward the focus and against how fast
// it moves, as the eye follows it.
vec2 lean() {
    vec2 toward = (focused.xy + focused.zw * 0.5 - resolution * 0.5) * 0.010 * focusAlpha;
    vec2 p = toward - focusVelocity() * 0.006;
    float len = length(p);
    return len > 12.0 ? p * 12.0 / len : p;
}

// The dawn at px: the wallpaper, a thin morning mist drifting low across it
// and glowing where it thins, and dictation's gold sun rising from the foot.
vec3 dawn(vec2 px, vec2 q, float sunrise, bool fast) {
    vec2 uv = px / resolution;
    vec3 col = room(q, fast);
    vec2 m = px * vec2(0.0014, 0.0036) + orbit(120.0, 1.1);
    float mist = smoothstep(0.30, 0.90, noise(m) * 0.65 + noise(m * 2.3 + orbit(60.0, 0.6) + 4.0) * 0.35);
    float glow = 0.5 + 0.5 * sin(cycle(20.0) * TAU);
    col = mix(col, SURFACE, mist * (0.05 + 0.13 * smoothstep(0.35, 1.0, uv.y)) * (0.8 + 0.2 * glow));
    col = mix(col, mix(SURFACE, ROSE, 0.15), exp(-dot(uv - vec2(0.5, 1.1), uv - vec2(0.5, 1.1)) * 3.0) * 0.06 * (0.7 + 0.3 * glow));

    if (sunrise > 0.001) {
        vec2 sun = vec2(0.5 * resolution.x, resolution.y + 170.0 - 210.0 * sunrise);
        float g = exp(-length(px - sun) / (190.0 + 140.0 * sunrise));
        col = mix(col, mix(GOLD, SURFACE, 0.45), g * sunrise * 0.75);
    }
    return col;
}

// Brief answers: x mist light, y pine ripple ink, z rose petal light.
vec3 answers(vec2 px) {
    vec3 a = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        float age = e.z;
        if (age > 1.8) break;
        int kind = impulseKinds[k];
        if (kind == CLOSE) {
            if (age > 1.2) continue;
            float front = closingFront(px, e);
            if (front > 160.0) continue;
            float g = swell(age, 0.1, 1.2);
            a.x += exp(-front / 36.0) * 0.6 * g;
            a.z += exp(-front / 12.0) * 0.25 * g;
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 560.0) continue;
        if (kind == OPEN) {
            if (age > 0.8) continue;
            float on = openingFront(d, age);
            float g = swell(age, 0.15, 0.8);
            a.z += exp(-on / 14.0) * 0.65 * g;
            a.x += exp(-on / 30.0) * 0.30 * g;
        } else if (kind == LAND) {
            // Pond ripples: three soft rings spreading through the mist.
            float g = exp(-age * 1.7) * e.w;
            for (int r = 0; r < 3; r++) {
                float front = d - (age - 0.13 * float(r)) * 300.0;
                a.y += exp(-abs(front) / 5.0) * 0.45 * g * (1.0 - 0.28 * float(r)) * step(0.0, age - 0.13 * float(r));
            }
            a.x += exp(-abs(d - age * 300.0) / 40.0) * 0.35 * g;
        } else if (kind == FOCUS) {
            a.z += 0.45 * focusWarmth(d, e);
        }
    }
    return a;
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float lifted = 0.0, shadow = 0.0, petals = 0.0, rim = 0.0, focusRounding = 0.0;
    vec3 rimHue = ROSE;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float d = max(w.d, 0.0);
        lifted = max(lifted, w.lift * exp(-d / 130.0) * w.alpha);
        shadow = max(shadow, windowShadow(px, w, vec2(0.15, 1.0), 12.0 + 16.0 * w.lift, 22.0 + 28.0 * w.lift));
        // A rim of morning light round each floating pane: rose where the
        // sun meets it, pine-teal on the side away.
        float r = w.d < 60.0 ? exp(-max(w.d, 0.0) / 12.0) * smoothstep(0.0, 2.0, w.d) * w.alpha : 0.0;
        if (r > rim) {
            rim = r;
            float away = dot(edgeNormal(px, w.rect, w.rounding), normalize(vec2(0.6, 0.8)));
            rimHue = mix(ROSE, mix(PINE, FOAM, 0.55), smoothstep(-0.6, 0.6, away));
        }
        // A dragged pane leaves a lane of rose petal light behind it.
        float k = wakeStrength(w, 1000.0);
        if (k > 0.0) {
            vec2 c = w.rect.xy + w.rect.zw * 0.5;
            vec2 tail = -w.velocity * 0.32;
            float t = clamp(dot(px - c, tail) / max(dot(tail, tail), 1e-3), 0.0, 1.0);
            float lane = length(px - c - tail * t) - min(w.rect.z, w.rect.w) * 0.45 * (1.0 - t);
            petals = max(petals, exp(-max(lane, 0.0) / 34.0) * (1.0 - t) * k);
        }
        if (w.i == focusedIndex) focusRounding = w.rounding;
    }

    float nearest = seen.nearest;
    float inside = 1.0 - smoothstep(-1.0, 1.0, nearest);
    bool fast = spread > 0.0 || inside > 0.99;
    vec3 world = dawn(px, px - lean(), voice, fast);
    vec3 col = world;

    if (nearest > -1.0) {
        vec3 a = impulseCount > 0 ? answers(px) : vec3(0.0);
        col = mix(col, mix(ROSE, SURFACE, 0.72), lifted * 0.18);
        col *= mix(vec3(1.0), vec3(0.88, 0.86, 0.93), shadow * 0.6);
        col = mix(col, mix(ROSE, SURFACE, 0.5), petals * 0.42);
        col = mix(col, mix(rimHue, SURFACE, 0.35), rim * 0.26);

        // The dawn halo: its light drifts round the pane, foam, iris, rose.
        float fd = focusAlpha > 0.0 ? rectDistance(px, focused, focusRounding) : FAR;
        if (fd > -1.0 && fd < 64.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.5) : 0.0;
            vec3 hue = dawnHue(around(px, focused) + cycle(60.0));
            float halo = exp(-max(fd, 0.0) / 18.0) * (0.30 + 0.20 * flare) * focusAlpha;
            col = mix(col, mix(hue, SURFACE, 0.35), clamp(halo, 0.0, 0.6));
        }

        float clear = smoothstep(4.0, 14.0, nearest);
        col = mix(col, mix(PINE, FOAM, 0.4), min(a.y, 1.0) * 0.6 * clear);
        col = mix(col, mix(ROSE, SURFACE, 0.3), min(a.z, 1.0) * 0.6 * clear);
        col = mix(col, SURFACE, min(a.x, 1.0) * 0.7);
    }

    // Parchment glass: the dawn itself under the pane, its darks lifted just
    // far enough that muted ink keeps 4.5:1 on every glass shade; a faint
    // rose light along the pane's top. Drawn coarse (spread above 0), the
    // world is the glass's alone, so all of it lifts there and the frost
    // never blurs an unlifted dark in at an edge; the screen round each pane
    // shows the dawn as it is.
    col = mix(col, world, inside);
    col = morning(col, 0.76 * (spread > 0.0 ? 1.0 : inside));
    if (inside > 0.0) {
        int over = seen.over;
        if (over >= 0) {
            Window o = window(px, over);
            float top = exp(-max(px.y - o.rect.y, 0.0) / 90.0);
            col = mix(col, mix(ROSE, SURFACE, 0.8), top * 0.35 * o.alpha * inside);
            col = mix(col, SURFACE, glassStreak(px, o.rect) * 0.22 * o.alpha * inside);
        }
    }

    // The bar: parchment, ruled with a hairline that runs foam to iris.
    float below;
    if (atBar(px, below)) {
        col = mix(col, mix(BASE, SURFACE, 0.5), 0.72 * step(below, 0.0));
        vec3 rule = mix(FOAM, IRIS, px.x / resolution.x);
        col = mix(col, rule, (1.0 - smoothstep(0.3, 1.1, abs(below - 0.5))) * 0.55);
        col *= 1.0 - 0.04 * step(0.0, below) * exp(-below / 10.0);
    }
    return vec4(col, 1.0);
}

// Each window's edge: a soft highlight-grey line at rest, lit toward the
// top; with focus, one 2 px ring whose colour drifts round it from foam
// through iris to rose, in a petal-soft halo.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 22.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float lit = max(-n.y, 0.0);
    float flare = windowFlare(w.i, 0.6);

    float edge = glassSide(d, 4.0);
    vec3 bent = mix(worldAt(px - n * (6.0 + 5.0 * edge)).rgb, SURFACE, 0.35);

    float line = focus
        ? (1.0 - smoothstep(1.0, 2.0, abs(d - 1.0))) * 0.95
        : (1.0 - smoothstep(0.35, 1.2, abs(d - 0.5))) * 0.78;
    vec3 ring = dawnHue(around(px, w.rect) + cycle(60.0));
    vec3 tint = focus ? ring : mix(mix(HIGHLIGHT, SUBTLE, 0.35), SURFACE, lit * 0.4);
    float halo = focus ? exp(-max(d, 0.0) / 10.0) * step(0.0, d) * (0.22 + 0.18 * flare) : 0.0;

    float a = clamp(max(max(edge * 0.7, line), halo), 0.0, 1.0);
    vec3 col = bent * edge * 0.7 * (1.0 - line) + tint * line + mix(ring, SURFACE, 0.4) * halo * (1.0 - line);
    return vec4(min(col, vec3(a)), a);
}
