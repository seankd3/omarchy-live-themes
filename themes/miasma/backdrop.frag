// omarchy-cinema contract 19
// Miasma: the theme's own wallpaper, The Nature of Fear or Crowned, alive.
// The painting breathes slowly and leans a little away from the focused
// window. Behind the glass it keeps its own colours and darks, and only its
// lit flesh and haze fold down, warmed to sepia, under the glass's 4.5:1
// hold, so the figure reads through every pane and never flattens to grey.
// An olive-ochre haze drifts slowly round the edges of the world and
// gathers round every window, leaving the figure clear; the windows are
// panes of smoky glass casting soft shadows, a moving one stirs the haze,
// and the focused one is ringed in moss olive. Dictating, a warm ember
// breathes round the focus and along the foot.

const vec3 CHAR = vec3(0.060, 0.060, 0.055);
const vec3 ASH = vec3(0.133, 0.133, 0.125);
const vec3 SMOKE = vec3(0.315, 0.308, 0.262);
const vec3 OLIVE = vec3(0.471, 0.510, 0.294);
const vec3 LICHEN = vec3(0.560, 0.580, 0.400);
const vec3 OCHRE = vec3(0.702, 0.427, 0.263);
const vec3 EMBER = vec3(0.820, 0.480, 0.250);
const vec3 AMBER = vec3(0.788, 0.647, 0.329);
// The light falls from above, through the haze.
const vec2 LIGHT = vec2(0.10, 1.0);

float luma(vec3 c) {
    return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

float fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int k = 0; k < 3; k++) {
        s += a * noise(p);
        p = p * 2.03 + vec2(17.1, 9.4);
        a *= 0.5;
    }
    return s / 0.875;
}

// Haze drifting steadily `dir` noise units a minute without a seam: two
// layers half a minute apart, each faded out as it wraps.
float driftHaze(vec2 p, vec2 dir) {
    float ph = cycle(60.0);
    float a = fbm(p + dir * ph);
    float b = fbm(p + dir * fract(ph + 0.5) + vec2(7.3, 3.1));
    return mix(b, a, 1.0 - abs(2.0 * ph - 1.0));
}

// Where px reads the wallpaper: breathing 1% about the screen's middle over
// 40 s and leaning up to 14 px away from the focused window, held 2% in from
// the painting's edges so the lean never runs off it; `sway` moves it further.
vec2 lens(vec2 px, vec2 sway) {
    vec2 mid = resolution * 0.5;
    float zoom = 1.025 + 0.005 * sin(cycle(40.0) * TAU);
    vec2 lean = (focused.xy + focused.zw * 0.5 - mid) * vec2(0.012, 0.008) * focusAlpha;
    return mid + (px - mid) / zoom + lean + sway;
}

// The brightest the painting may be under glass: at glass 0.52 over
// #222222, muted text (#a2a294) keeps 4.5:1 on it with room for the dither.
// Lighter than KNEE it bends smoothly toward CEILING.
const float CEILING = 0.31;
const float KNEE = 0.16;
const vec3 SEPIA = vec3(0.720, 0.600, 0.430);

// What the glass shows of the painting: its light above KNEE folded toward
// CEILING in its own hue. Bone-white flesh folded that far would read as
// grey, so the more it folds the more it warms toward sepia, as old varnish
// does.
vec3 underGlass(vec3 photo) {
    float l = luma(photo), over = max(l - KNEE, 0.0);
    float held = l - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    float fold = 1.0 - held / max(l, 1e-4);
    return mix(photo * (1.0 - fold), SEPIA * (held / luma(SEPIA)), 0.6 * fold);
}

// The ember's breath: slow, kindled by the voice.
float ember() {
    return (0.5 + 0.5 * sin(cycle(6.0) * TAU)) * (0.3 + 0.7 * voice);
}

// One-shot answers: x = haze light, y = olive ink, z = ochre dust; `bend`
// moves where the painting is read, the dust's wave through it.
vec3 answers(vec2 px, out vec2 bend) {
    vec3 a = vec3(0.0);
    bend = vec2(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.6) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            // A breath of smoke rolls out where the pane was.
            float front = closingFront(px, e);
            if (front > 160.0) continue;
            float g = swell(age, 0.15, 1.0);
            a.x += exp(-front / 46.0) * 0.55 * g;
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 400.0) continue;
        if (kind == OPEN) {
            // The haze parts round the new pane, an olive thread settling on it.
            if (age > 0.8) continue;
            float on = openingFront(d, age);
            float g = swell(age, 0.15, 0.8);
            a.y += (1.0 - smoothstep(0.6, 2.2, on)) * 0.6 * g;
            a.x += exp(-on / 30.0) * 0.35 * g;
        } else if (kind == LAND) {
            // Dust lifts where it settled and rolls out, lit by the ember.
            float f = d - age * 220.0;
            float g = (1.0 - smoothstep(0.0, 1.6, age)) * exp(-age * 1.2) * e.w;
            bend += normalize(px - e.xy + 1e-3) * sin(clamp(f / 34.0, -3.14159, 3.14159)) * exp(-abs(f) / 70.0) * 3.0 * g;
            a.z += exp(-abs(f) / 55.0) * 0.9 * g;
            a.x += exp(-abs(f) / 90.0) * 0.4 * g;
        } else if (kind == FOCUS) {
            a.y += 0.5 * focusWarmth(d, e);
            a.z += 0.25 * focusWarmth(d, e);
        }
    }
    return a;
}

// A moving pane stirs the haze: the haze turns behind it and a smoky trail
// pulls from its corners.
void wake(vec2 px, Window w, inout float trail, inout vec2 stir) {
    float speed = length(w.velocity);
    if (speed < 40.0) return;
    float k = wakeStrength(w, 1000.0);
    vec4 r = w.rect;
    vec2 tail = -w.velocity * 0.32;
    for (int c = 0; c < 4; c++) {
        vec2 a = r.xy + r.zw * vec2(float(c & 1), float(c >> 1));
        float t = clamp(dot(px - a, tail) / max(dot(tail, tail), 1e-3), 0.0, 1.0);
        float dist = segment(px, a, a + tail);
        trail += exp(-dist / (6.0 + 30.0 * t)) * (1.0 - t) * 0.6 * k;
    }
    float behind = rectDistance(px, ago(w, 0.15), w.rounding);
    stir -= w.velocity * 0.0012 * k * exp(-max(behind, 0.0) / 90.0);
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float near = 0.0, around_ = 0.0, focusRounding = 0.0, shadow = 0.0, trail = 0.0;
    vec2 stir = vec2(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float d = max(w.d, 0.0);
        near += exp(-d / 60.0) * w.alpha;
        around_ = max(around_, exp(-d / 110.0) * w.alpha);
        if (w.i == focusedIndex) focusRounding = w.rounding;
        shadow = max(shadow, windowShadow(px, w, LIGHT, 14.0 + 24.0 * w.lift, 22.0 + 30.0 * w.lift));
        wake(px, w, trail, stir);
    }
    float nearest = seen.nearest;
    float inside = 1.0 - smoothstep(-1.0, 1.0, nearest);
    near = clamp(near, 0.0, 1.0);

    vec2 bend;
    vec3 a = answers(px, bend);
    // It folds under each pane. Drawn coarse (spread above 0), the world is
    // the glass's alone, so all of it folds there and the glass's blur never
    // reads unfolded light at its edge; the screen round each pane shows the
    // painting as it is.
    vec3 photo = wallpaperAt(lens(px, bend));
    vec3 col = mix(photo, underGlass(photo), spread > 0.0 ? 1.0 : inside);
    if (nearest > -1.0) {
        vec2 uv = px / resolution;
        vec3 world = col;

        // Olive-ochre haze drifts round the edges of the world and gathers
        // round the windows, leaving the painting's middle clear.
        float haze = driftHaze(px * vec2(0.0012, 0.0022) + stir, vec2(0.7, -0.12));
        float tint = noise(px * 0.0009 + orbit(120.0, 0.8));
        vec2 off = abs(uv - 0.5) * 2.0;
        float rim = smoothstep(0.45, 1.0, max(off.x, off.y * 0.9));
        float where = max(rim * 0.8, around_) * smoothstep(0.40, 0.85, haze);
        world = mix(world, mix(OLIVE, OCHRE, tint) * 0.85, where * 0.20);

        // Grounded: the painting dims as a pane nears it and lies in its
        // smoky shadow.
        world *= 1.0 - near * 0.10;
        world = mix(world, CHAR, shadow * 0.50);

        // Moss olive round the focused pane, an ember breathing in it.
        float fd = focusAlpha > 0.0 ? rectDistance(px, focused, focusRounding) : FAR;
        if (fd > -1.0 && fd < 80.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.4) : 0.0;
            float glow = exp(-max(fd, 0.0) / 16.0);
            world = mix(world, OLIVE, glow * (0.20 + 0.16 * flare) * focusAlpha);
            world += EMBER * exp(-max(fd, 0.0) / 34.0) * ember() * 0.16 * focusAlpha;
        }

        float clear = smoothstep(4.0, 14.0, nearest);
        world = mix(world, SMOKE * 1.4, min(a.x + trail, 1.0) * 0.40 * clear);
        world = mix(world, LICHEN, min(a.y, 1.0) * 0.65 * clear);
        world = mix(world, AMBER, min(a.z, 1.0) * 0.30 * clear);

        // Voice: the ember smoulders along the foot.
        if (voice > 0.005) {
            float foot = resolution.y - px.y;
            world += EMBER * exp(-foot / (30.0 + 80.0 * voice)) * ember() * 0.30 * clear;
        }
        col = mix(world, col, inside);
    }
    int over = seen.over;
    if (over >= 0) {
        Window o = window(px, over);
        vec4 r = o.rect;
        float top = exp(-max(px.y - r.y, 0.0) / 100.0);
        col = mix(col, SMOKE, (0.05 * glassStreak(px, r) + 0.04 * top) * o.alpha * inside);
    }

    float below;
    if (atBar(px, below)) {
        col = mix(col, ASH, 0.4 * step(below, 0.0));
        col = mix(col, OLIVE, (1.0 - smoothstep(0.3, 1.1, abs(below))) * 0.55);
        col = mix(col, OLIVE, exp(-max(below, 0.0) / 14.0) * step(0.0, below) * 0.06);
    }
    return vec4(col, 1.0);
}

// Each pane's edge: smoked glass with an earthy, tactile rim. The painting
// outside bends through its outer pixels; an ash hairline holds it at rest,
// warmer on its lower side; the focused pane wears one moss-olive line in a
// low olive glow, an ember breathing in it as you speak.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 20.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float flare = windowFlare(w.i, 0.5);
    vec3 outside = worldAt(px + n * 11.0).rgb;
    float lowSide = max(n.y, 0.0);

    float edge = glassSide(d, 5.0);
    vec3 bent = mix(outside, SMOKE, 0.25);
    vec3 rest = mix(vec3(0.30, 0.30, 0.26), OCHRE * 0.8, 0.25 * lowSide);
    vec3 tint = focus ? mix(OLIVE * 1.25, LICHEN, 0.3) : rest;
    float line = focus
        ? (1.0 - smoothstep(0.8, 1.8, abs(d - 0.9))) * 0.95
        : (1.0 - smoothstep(0.35, 1.2, abs(d - 0.5))) * 0.78;
    float halo = focus ? exp(-max(d, 0.0) / 10.0) * step(0.0, d) * (0.22 + 0.18 * flare) : 0.0;
    float warm = focus ? halo * ember() * voice : 0.0;

    float a = clamp(max(max(edge * 0.6, line), halo), 0.0, 1.0);
    vec3 col = bent * edge * 0.6 * (1.0 - line) + tint * line + mix(OLIVE, EMBER, warm) * halo;
    return vec4(min(col, vec3(a)), a);
}
