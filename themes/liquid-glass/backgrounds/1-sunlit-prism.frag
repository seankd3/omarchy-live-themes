// omarchy-cinema contract 19
// Liquid Glass — Sunlit Prism: a morning sun pours champagne and gold light
// into rose-opal, lilac and sky-aqua pools that melt into one another like
// silk over warm dusk-indigo depth, drifting and breathing with no edge
// anywhere. Every window is a slab of clear crystal floating over it: the
// sunlight pours through it lifted and luminous in its own hue, bends
// through a curved rim split into its colours, and catches a pearl bevel.

const vec3 LUMA     = vec3(0.2126, 0.7152, 0.0722);
const vec3 SAPPHIRE = vec3(0.020, 0.230, 0.760);
const vec3 AZURE    = vec3(0.120, 0.560, 1.000);
const vec2 LIGHT    = vec2(-0.7071, -0.7071);
const vec3 PEARL    = vec3(1.000, 0.965, 0.920);
const vec3 GOLD     = vec3(1.000, 0.720, 0.300);
const vec3 CHAMPAGNE = vec3(1.000, 0.880, 0.640);
const vec3 ROSE     = vec3(0.980, 0.420, 0.620);
const vec3 LILAC    = vec3(0.640, 0.460, 0.980);
const vec3 AQUA     = vec3(0.220, 0.820, 0.980);
const vec3 SKY      = vec3(0.140, 0.460, 0.880);
const vec3 DUSK     = vec3(0.220, 0.160, 0.460);
const vec3 DEPTH    = vec3(0.060, 0.060, 0.220);
const vec3 SHADOW   = vec3(0.040, 0.030, 0.110);
const vec3 RIM_COOL = vec3(0.900, 0.870, 0.950);
const vec3 SHEEN    = CHAMPAGNE;
const vec3 VOICE    = GOLD;

// The world's light, as pools: each a colour, where it rests and how far it
// drifts (uv, xy then zw), and how brightly it glows over its neighbours.
// Every pool reaches as far as every other, so between any two the light
// turns over one long smooth slope.
const int POOLS = 10;
const vec3 POOL_TINT[POOLS] = vec3[](GOLD, CHAMPAGNE, ROSE, AQUA, SKY, LILAC, DUSK, DEPTH, ROSE, SKY);
const vec4 POOL_PATH[POOLS] = vec4[](
    vec4(0.08, 0.10, 0.06, 0.05), vec4(0.30, 0.22, 0.10, 0.07), vec4(0.56, 0.40, 0.10, 0.08),
    vec4(0.90, 0.16, 0.06, 0.07), vec4(0.70, 0.66, 0.10, 0.07), vec4(0.92, 0.70, 0.06, 0.10),
    vec4(0.22, 0.78, 0.10, 0.06), vec4(0.50, 1.04, 0.14, 0.04), vec4(0.06, 0.50, 0.05, 0.08),
    vec4(0.38, 0.62, 0.12, 0.08));
const float POOL_GLOW[POOLS] = float[](0.30, 0.18, 0.20, 0.18, 0.06, 0.16, 0.04, 0.0, 0.14, 0.06);
const float REACH = 6.5;

float stroke(float d, float w) {
    return 1.0 - smoothstep(w * 0.4, w * 1.4, d);
}

// The field at uv: every pool, weighed by how near it is in a slowly
// folding space, so the borders between them flow as silk does, mixed as
// light mixes (in linear light, so two hues meet bright, never muddy), and
// the bright ones' glow laid over it.
vec3 meshWorld(vec2 uv, float aspect, float leanX) {
    float a = cycle(120.0) * TAU, b = cycle(90.0) * TAU, c = cycle(72.0) * TAU;
    vec2 p = uv * vec2(aspect, 1.0);
    vec2 q = p + 0.22 * vec2(sin(1.5 * p.y + a), sin(1.3 * p.x - b + 0.8));
    q += 0.09 * vec2(sin(2.6 * q.y - c + 1.9), sin(2.9 * q.x + a + 0.4));
    vec3 sum = vec3(0.0), glow = vec3(0.0);
    float total = 0.0;
    for (int i = 0; i < POOLS; i++) {
        float f = float(i);
        vec4 path = POOL_PATH[i];
        vec2 at = path.xy + path.zw * vec2(sin(a + f * 2.1), cos(b + f * 1.7));
        at.x -= leanX * 0.02 * (1.0 + 0.3 * f);
        vec2 d = q - at * vec2(aspect, 1.0);
        float w = exp(-dot(d, d) * REACH);
        float breath = 0.80 + 0.20 * sin(c + f * 2.6);
        sum += POOL_TINT[i] * POOL_TINT[i] * w;
        total += w;
        glow += POOL_TINT[i] * POOL_GLOW[i] * breath * exp(-dot(d, d) * REACH * 1.6);
    }
    vec3 col = sqrt(sum / max(total, 1e-6)) + glow;
    float fold = sin(q.x * 2.2 - q.y * 1.7 + c), weft = sin(q.x * 1.3 + q.y * 2.4 - a + 1.0);
    float silk = exp(-fold * fold * 4.0) * 0.26 + exp(-weft * weft * 5.0) * 0.12;
    col = mix(col, SHEEN, silk * smoothstep(1.15, 0.05, uv.y));
    return col;
}

// The world seen behind the glass: the field, its ripple, a vignette and
// the voice's light rising from the foot of the screen.
vec3 liquidWorld(vec2 px, float leanX, float ripple) {
    vec2 uv = px / resolution;
    vec3 col = meshWorld(uv, resolution.x / max(resolution.y, 1.0), leanX);
    if (ripple > 0.01) col = mix(col, PEARL, min(ripple, 1.0) * 0.30);
    vec2 v = uv - 0.5;
    col = mix(col, DEPTH, clamp(dot(v, v) * 0.55, 0.0, 0.24));

    if (voice > 0.005) {
        float fromFoot = max(resolution.y - px.y, 0.0);
        float span = exp(-pow((uv.x - 0.5) * 2.1, 2.0));
        float shimmer = 0.85 + 0.15 * sin(uv.x * 16.0 - cycle(6.0) * TAU);
        float spill = exp(-fromFoot / (44.0 + 76.0 * voice)) * span * voice * shimmer;
        col = mix(col, VOICE, clamp(spill * 0.78, 0.0, 0.78));
        col = mix(col, vec3(1.0), exp(-fromFoot / 6.0) * span * voice * 0.82);
    }
    return col;
}

// The light the glass reads: each colour darker than LIFT raised in linear
// light to it, smoothly, keeping its hue and as much of its colour as the
// gamut allows, so deep sapphire reads through the glass as luminous blue
// rather than grey, cyan stays cyan, and the glass holds muted text at 4.5:1
// over all of it.
const float LIFT = 0.36;
vec3 frosted(vec3 c) {
    vec3 l = c * c + 0.002;
    float y = dot(l, LUMA);
    float want = 0.5 * (y + LIFT + sqrt((y - LIFT) * (y - LIFT) + 0.0064));
    vec3 s = l * (want / y);
    float top = max(max(s.r, s.g), s.b);
    s = mix(s, vec3(want), clamp((top - 1.0) / max(top - want, 1e-4), 0.0, 1.0));
    return sqrt(s);
}

// One-shot liquid impulse answers: x = specular white swell, y = sapphire rim,
// z = caustic brighten.
vec3 answers(vec2 px) {
    vec3 a = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.2) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            float front = closingFront(px, e);
            if (front > 130.0) continue;
            float g = swell(age, 0.08, 0.85);
            a.x += exp(-front / 28.0) * 0.42 * g;
            a.y += stroke(front, 1.8) * 0.56 * g;
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 380.0) continue;
        if (kind == OPEN) {
            if (age > 0.75) continue;
            float on = openingFront(d, age);
            float g = swell(age, 0.10, 0.75);
            a.y += (stroke(on, 2.0) * 0.72 + 0.24 * exp(-on / 16.0)) * g;
            a.x += exp(-on / 22.0) * 0.48 * g;
        } else if (kind == LAND) {
            float front = d - age * 440.0;
            float g = (1.0 - smoothstep(0.0, 1.2, age)) * exp(-age * 1.5) * e.w;
            a.x += (exp(-abs(front) / 24.0) * 0.85 + exp(-abs(front) / 76.0) * 0.26) * g;
            a.y += (stroke(abs(front - 12.0), 2.2) * 0.72 + 0.26 * exp(-abs(front - 12.0) / 20.0)) * g;
            a.z += exp(-abs(front) / 60.0) * 1.4 * g;
        } else if (kind == FOCUS) {
            a.y += 0.62 * focusWarmth(d, e);
            a.x += 0.30 * focusWarmth(d, e);
        }
    }
    return a;
}

// Drag wake: refracting liquid glass trails when moving windows.
void wake(vec2 px, Window w, inout float whiteTrail, inout float blueTrail) {
    vec2 v = w.velocity;
    float speed = length(v);
    if (speed < 40.0) return;
    float k = wakeStrength(w, 1200.0);
    vec4 r = w.rect;
    vec2 tail = -v * 0.26;
    for (int c = 0; c < 4; c++) {
        vec2 a = r.xy + r.zw * vec2(float(c & 1), float(c >> 1));
        float t = clamp(dot(px - a, tail) / max(dot(tail, tail), 1e-3), 0.0, 1.0);
        float dist = segment(px, a, a + tail);
        float width = 2.5 + 15.0 * t;
        whiteTrail += exp(-dist / width) * (1.0 - t) * 0.92 * k;
        blueTrail += exp(-dist / (width * 2.2)) * (1.0 - t) * 0.50 * k;
    }
    for (int g = 1; g <= 3; g++) {
        float d = rectDistance(px, ago(w, 0.045 * float(g)), w.rounding);
        blueTrail += stroke(abs(d - 3.0), 1.4) * (1.0 - 0.28 * float(g)) * k * 0.40;
    }
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float focusRounding = 0.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        if (w.i == focusedIndex) focusRounding = w.rounding;
    }
    float nearest = seen.nearest;
    float inside = 1.0 - smoothstep(-1.0, 1.0, nearest);

    vec3 a = answers(px);
    float leanX = clamp(focusVelocity().x * 0.0005, -1.0, 1.0);
    vec3 world = liquidWorld(px, leanX, a.z);
    vec3 col = world;

    // Around each window: a soft drop shadow far below it and a tight one at
    // its foot, so it floats; the focused one's azure bloom; the light the
    // desktop's answers and drags leave.
    if (nearest > -1.0) {
        float shadow = 0.0, contact = 0.0, whiteTrail = 0.0, blueTrail = 0.0;
        left = windowsAt(px);
        for (int i = -1; next(left, i);) {
            Window w = window(px, i);
            shadow = max(shadow, windowShadow(px, w, vec2(0.0, 1.0), 18.0 + 22.0 * w.lift, 30.0 + 30.0 * w.lift));
            contact = max(contact, windowShadow(px, w, vec2(0.0, 1.0), 3.0, 7.0));
            wake(px, w, whiteTrail, blueTrail);
        }
        col = mix(col, SHADOW, 0.42 * shadow + 0.22 * contact);

        float fd = focusAlpha > 0.0 ? rectDistance(px, focused, focusRounding) : FAR;
        if (fd > -1.0 && fd < 60.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.5) : 0.0;
            float bloom = exp(-max(fd, 0.0) / 20.0) * (0.26 + 0.22 * flare) * focusAlpha;
            col = mix(col, AZURE, clamp(bloom, 0.0, 0.60));
        }

        float clear = smoothstep(5.0, 16.0, nearest);
        col = mix(col, SAPPHIRE, min(a.y + blueTrail, 1.0) * 0.72 * clear);
        col = mix(col, vec3(1.0), min(a.x + whiteTrail, 1.0) * 0.86);
    }

    // Drawn coarse, the world is the glass's alone (its frost and the
    // frames' sides). Under each window it is bent by the slab's thick
    // curved rim, its colours split as it bends, with a pearl bevel inside
    // the rim lit brightest on the corner facing the light; then all of it
    // is lifted to the light the glass reads.
    if (spread > 0.0) {
        int over = seen.over;
        if (over >= 0 && inside > 0.0) {
            Window o = window(px, over);
            vec4 r = o.rect;
            float into = max(-edgeDistance(o), 0.0);
            vec2 n = edgeNormal(px, r, o.rounding);
            float lens = 1.0 - smoothstep(0.0, 46.0, into);
            lens *= lens;
            vec3 glass = world;
            if (lens > 0.01) {
                vec2 bend = n * lens * 58.0;
                glass = vec3(
                    liquidWorld(px + bend * 1.30, leanX, a.z).r,
                    liquidWorld(px + bend, leanX, a.z).g,
                    liquidWorld(px + bend * 0.70, leanX, a.z).b);
            }
            float lit = pow(max(dot(n, LIGHT), 0.0), 3.0);
            float counter = pow(max(dot(n, -LIGHT), 0.0), 3.0);
            glass = mix(glass, PEARL, exp(-into / 9.0) * (0.22 + 0.62 * lit + 0.30 * counter));
            float topSheen = exp(-max(px.y - r.y, 0.0) / 110.0);
            glass = mix(glass, PEARL, (0.20 * glassStreak(px, r) + 0.14 * topSheen) * o.alpha);
            if (over == focusedIndex && focusAlpha > 0.0) {
                glass = mix(glass, AZURE, exp(-into / 40.0) * 0.14 * focusAlpha * o.alpha);
            }
            col = mix(col, glass, inside);
        }
        col = frosted(col);
    }

    // A clear glass bar with a crisp catchlight on its lower lip.
    float below;
    if (atBar(px, below)) {
        col = mix(col, frosted(col), 0.80 * step(below, 0.0));
        col = mix(col, vec3(1.0), stroke(abs(below + 1.2), 0.9) * 0.85);
        col = mix(col, RIM_COOL, stroke(abs(below), 1.1) * 0.65);
    }

    return vec4(col, 1.0);
}

// The slab's edge above the window: its curved side shows the glass's
// lifted world bent through it, split into its colours with a faint cyan
// and violet fringe; a luminous rim and an inner lip catch pearl light,
// brightest on the corner facing the light and softer on the one away; and
// on the focused window a sapphire ring and aura that flare as it opens,
// lands or takes focus.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -3.0 || d > 40.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float flare = windowFlare(w.i, 0.6);

    float side = glassSide(d, 7.0);
    vec3 bent = vec3(
        worldAt(px + n * 24.0).r,
        worldAt(px + n * 16.0).g,
        worldAt(px + n * 9.0).b);
    bent = clamp(bent + (bent - dot(bent, LUMA)) * 0.5, 0.0, 1.0);

    float lit = pow(max(dot(n, LIGHT), 0.0), 2.0);
    float counter = pow(max(dot(n, -LIGHT), 0.0), 3.0);
    float fringe = exp(-pow((d - 2.2) / 1.1, 2.0)) * side;
    bent = mix(bent, mix(vec3(0.55, 0.40, 1.00), vec3(0.30, 0.95, 1.00), lit), fringe * 0.35);

    float rim = 1.0 - smoothstep(0.30, 1.30, abs(d - 0.5));
    float lip = 1.0 - smoothstep(0.25, 1.00, abs(d + 1.3));
    float bevel = side * exp(-max(d, 0.0) / 2.5);
    float spec = rim * (0.50 + 0.50 * lit + 0.30 * counter) + lip * (0.22 + 0.78 * lit + 0.28 * counter)
               + bevel * (0.65 * lit + 0.22 * counter);
    spec = min(spec, 1.0);

    float ring = focus ? (1.0 - smoothstep(0.6, 1.6, abs(d - 2.6))) * (0.75 + 0.25 * flare) : 0.0;
    float aura = focus ? exp(-max(d - 2.0, 0.0) / 12.0) * step(1.0, d) * (0.26 + 0.30 * flare) : 0.0;

    float a = side * 0.90;
    vec3 col = bent * a;
    col = col * (1.0 - aura) + AZURE * aura;
    a = a + aura * (1.0 - a);
    vec3 ringTint = mix(SAPPHIRE, AZURE, 0.45);
    col = col * (1.0 - ring) + ringTint * ring;
    a = a + ring * (1.0 - a);
    vec3 shine = mix(RIM_COOL, vec3(1.0), lit);
    col = col * (1.0 - spec) + shine * spec;
    a = a + spec * (1.0 - a);
    return vec4(min(col, vec3(a)), a);
}
