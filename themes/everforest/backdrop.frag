// omarchy-cinema contract 18
// Everforest: an old-growth cedar valley in the Pacific Northwest at golden
// first light. The sun stands low in a gap at the upper left over blue-sage
// peaks and a far snow cone; ridge after ridge of tiered conifers falls from
// both sides toward a misty ravine, each rising out of the luminous fog that
// pools behind it, and textured beams catch wherever the mist is thick.
// Pollen drifts in the light and fireflies wander the forest. A persistent
// wind-advected mist field flows across the slopes: dragging or resizing a
// window parts the fog and spins eddies off its trailing corners and bends
// the near trees, and dropping one puffs mist and sunlit spores outward.

const vec3 SKY_HIGH   = vec3(0.100, 0.128, 0.140);
const vec3 SKY_HAZE   = vec3(0.340, 0.345, 0.300);
const vec3 SUN_GOLD   = vec3(0.859, 0.737, 0.498);
const vec3 PARCHMENT  = vec3(0.827, 0.776, 0.667);
const vec3 SAGE       = vec3(0.655, 0.753, 0.502);
const vec3 TEAL       = vec3(0.514, 0.753, 0.573);
const vec3 PEAK       = vec3(0.235, 0.300, 0.325);
const vec3 SNOW       = vec3(0.700, 0.700, 0.660);
const vec3 RIDGE_FAR  = vec3(0.170, 0.220, 0.218);
const vec3 RIDGE_MID  = vec3(0.098, 0.136, 0.130);
const vec3 CEDAR      = vec3(0.052, 0.076, 0.071);
const vec3 CEDAR_DEEP = vec3(0.020, 0.030, 0.028);
const vec3 MOSS       = vec3(0.138, 0.180, 0.150);
const vec3 MIST_COOL  = vec3(0.405, 0.455, 0.425);
const vec3 MIST_WARM  = vec3(0.700, 0.660, 0.545);
const vec3 FLOOR      = vec3(0.036, 0.050, 0.050);
const vec3 FIREFLY    = vec3(0.860, 0.930, 0.560);

float luma(vec3 c) {
    return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

float fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int k = 0; k < 3; k++) {
        s += a * noise(p);
        p = mat2(1.6, 1.2, -1.2, 1.6) * p + vec2(17.1, 9.4);
        a *= 0.5;
    }
    return s / 0.875;
}

const float KNEE = 0.06, CEILING = 0.22;
vec3 underGlass(vec3 col) {
    float l = luma(col), over = max(l - KNEE, 0.0);
    float held = l - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    return col * held / max(l, 1e-4);
}

// Logical px per px of the 1440-high world the valley is drawn in.
float unit() {
    return resolution.y / 1440.0;
}

vec2 sunAt() {
    return resolution * vec2(0.19, 0.15) - parallax * 0.04;
}

// Persistent wind-advected valley mist and eddy field (RGBA16F at 1/4 res):
// r mist, gb its velocity, a sunlit spores.
vec4 stepField(vec2 px) {
    vec4 cur = fieldAt(px);
    float valley = exp(-pow((px.y / resolution.y - 0.66) / 0.22, 2.0));
    float swirl = (noise(px * 0.012 + orbit(30.0, 1.0)) - 0.5) * 0.40;
    vec2 wind = vec2(0.30 + 0.28 * valley, -0.04 + swirl) + cur.gb * 1.4;
    vec4 adv = fieldOffset(px, -wind);
    vec4 avg = 0.25 * (fieldOffset(px, vec2(1.0, 0.0)) + fieldOffset(px, vec2(-1.0, 0.0))
                     + fieldOffset(px, vec2(0.0, 1.0)) + fieldOffset(px, vec2(0.0, -1.0)));
    vec4 st = mix(mix(cur, adv, 0.58), avg, 0.16);
    float mist = st.r * 0.975;
    vec2 vel = st.gb * 0.960;
    float spores = st.a * 0.965;

    float wisp = 0.4 + 0.9 * noise(px * 0.018 + orbit(20.0, 1.4));
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        float d = edgeDistance(w);
        if (d > 140.0) continue;
        vec2 n = edgeNormal(px, w.rect, w.rounding);
        float speed = length(w.velocity);
        if (speed > 28.0 && d > -12.0) {
            vec2 dir = w.velocity / speed;
            float k = min(speed / 1200.0, 1.0) * exp(-max(d, 0.0) / 44.0) * w.alpha * wisp;
            mist += dot(n, dir) * k * 0.32;
            float trailing = smoothstep(0.0, -0.6, dot(n, dir));
            vec2 spin = vec2(-n.y, n.x) * sign(dot(vec2(-dir.y, dir.x), n)) * (0.32 + 0.40 * trailing);
            vel += (spin + dir * 0.45) * k * 0.26;
            spores = min(spores + k * 0.20, 1.4);
        }
        float sizing = length(w.sizeVelocity);
        if (sizing > 28.0 && abs(d) < 55.0) {
            float k = min(sizing / 1200.0, 1.0) * exp(-abs(d) / 34.0) * w.alpha * wisp;
            vel += n * k * 0.22;
            mist -= k * 0.12;
        }
        if (abs(w.impact) > 0.04 && abs(d) < 85.0) {
            float k = abs(w.impact) * exp(-abs(d) / 40.0) * w.alpha * wisp;
            vel += n * k * 0.42;
            spores = min(spores + k * 0.58, 1.4);
            mist += k * 0.26;
        }
    }

    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        if (e.z > 0.20) break;
        float d = impulseKinds[k] == CLOSE ? length(px - e.xy) - 24.0 : impulseDistance(px, k);
        if (abs(d) < 46.0) {
            float s = (1.0 - abs(d) / 46.0) * e.w * (1.0 - e.z / 0.20) * wisp;
            spores = min(spores + s * 0.40, 1.4);
            mist += (impulseKinds[k] == CLOSE ? -0.26 : 0.24) * s;
        }
    }

    return vec4(clamp(mist, -1.2, 1.2), clamp(vel, vec2(-1.2), vec2(1.2)), clamp(spores, 0.0, 1.4));
}

// The skyline of the far range at x, as a fraction of the screen's height
// from its top: ridged peaks, and the snow cone standing behind them.
float rangeLine(float ux) {
    float s = 0.0, a = 0.5, f = 2.6;
    for (int k = 0; k < 4; k++) {
        float n = noise(vec2(ux * f + 2.7, 5.1 + float(k) * 7.3));
        s += a * (1.0 - abs(2.0 * n - 1.0));
        f *= 2.2;
        a *= 0.46;
    }
    float range = 0.615 - 0.30 * s;
    float dx = ux - 0.70;
    float cone = 0.290 + 0.50 * pow(dx * dx + 0.0004, 0.40) - 0.014 + 0.035 * s * smoothstep(0.0, 0.08, abs(dx));
    float k = 0.012;
    float h = clamp(0.5 + 0.5 * (cone - range) / k, 0.0, 1.0);
    return mix(cone, range, h) - k * h * (1.0 - h);
}

// The ground line of a ridge at x, in px: falling from both sides of the
// valley (v.z on the left, v.w on the right) to its ravine at v.y, its floor
// at v.x, with a gentle roll.
float ridgeY(float x, vec4 v, float seed) {
    float ux = x / resolution.x;
    float dx = ux - v.y;
    float d = sqrt(dx * dx + 0.0012);
    float side = mix(v.z * pow(d / v.y, 1.35), v.w * pow(d / (1.0 - v.y), 1.2), smoothstep(-0.04, 0.04, dx));
    float roll = (noise(vec2(ux * 5.0, seed)) * 0.05 + noise(vec2(ux * 14.0, seed + 4.0)) * 0.016) * (0.7 + 1.5 * v.z);
    return resolution.y * (v.x - side - roll);
}

// A ridge of conifers at p: its ground (valley, ridgeY()) and the trees
// standing on it, one to a cell of `trees.x` px where a cell holds one
// (`trees.w` of them), `trees.y` to `trees.z` px tall. Each is a spire of
// tiered, drooping, lopsided boughs, its tip swaying `sway` px, some standing
// up to `sink` px down the slope so the crowns stagger. Gives how much of p it
// covers, how much p is a sunlit (left) crown edge, where in its bough tier
// p is (0 top, 1 tip of the bough), and how far above the ground line p is.
vec4 forest(vec2 p, vec4 valley, vec4 trees, float seed, float sway, float ragged, float sink) {
    float crest = resolution.y * (valley.x - 1.1 * max(valley.z, valley.w) - 0.066 * (0.7 + 1.5 * valley.z));
    if (p.y < crest - trees.z * 1.15 - trees.x) return vec4(0.0, 0.0, 1.0, FAR);
    float g = ridgeY(p.x, valley, seed);
    float aa = 0.7 + 0.5 * spread;
    float cover = smoothstep(g - aa, g + aa, p.y);
    float above = g - p.y;
    if (above > trees.z * 1.1 + trees.x || above < -2.0 * aa - sink) return vec4(cover, 0.0, 1.0, above);
    float lean = (ridgeY(p.x + trees.x, valley, seed) - g) / trees.x;
    float cell = floor(p.x / trees.x);
    float rim = 0.0, tier = 1.0;
    float wave = cycle(10.0) * TAU, flutter = cycle(6.0) * TAU;
    for (int j = -1; j <= 1; j++) {
        float k = cell + float(j);
        float h1 = hash(vec2(k, seed)), h2 = hash(vec2(seed, k + 0.5)), h3 = hash(vec2(k + 0.25, seed + 3.7));
        if (h3 > trees.w) continue;
        float cx = (k + 0.2 + 0.6 * h1) * trees.x;
        float tall = mix(trees.y, trees.z, h2 * h2);
        float t = (p.y - (g + lean * (cx - p.x) + tall * 0.05 + sink * pow(fract(h1 * 7.13 + h3 * 3.1), 2.0)) + tall) / tall;
        if (t < -0.02 || t > 1.0) continue;
        t = max(t, 0.0);
        float droop = (1.0 - t) * (1.0 - t);
        float bend = droop * sway * (0.65 * sin(wave - cx * 0.0035 + h1 * 2.0) + 0.35 * sin(flutter - cx * 0.011 + h2 * 5.0));
        float lx = p.x - cx - bend;
        float rows = min(5.0 + floor(tall / ((14.0 + 10.0 * h1) * unit())), 13.0);
        float at = t * rows + h1 - 0.45 * min(abs(lx) / max(tall * 0.2 * t, 1.0), 1.0);
        float f = fract(at);
        float lopsided = hash(vec2(floor(at) + k * 17.0, lx < 0.0 ? seed : seed + 9.0));
        float needles = 1.0 + ragged * (hash(vec2(floor(p.y * 0.5 / unit()), k * 3.1 + (lx < 0.0 ? 0.0 : 11.0))) - 0.5);
        float reach = tall * (0.16 + 0.07 * h1) * (0.05 + 0.95 * t) * (1.0 - (0.30 + 0.16 * h2) * (1.0 - sqrt(f))) * (0.80 + 0.38 * lopsided) * needles;
        float c = smoothstep(aa, -aa, abs(lx) - reach);
        if (c > cover) {
            cover = c;
            tier = f * (0.4 + 0.6 * abs(lx) / max(reach, 1.0));
        }
        if (lx < 0.0) rim = max(rim, c * exp(-max(reach - abs(lx), 0.0) / (1.2 + 0.035 * tall)) * (1.0 - 0.6 * t));
    }
    return vec4(cover, rim, tier, above);
}

// How the sun's beams fall at px: rays fanning from the sun through breaks in
// the cloud and canopy, drifting slowly.
float beams(vec2 px, vec2 sun) {
    vec2 d = px - sun;
    float r = length(d) / resolution.y;
    float down = d.y / max(length(d), 1.0);
    if (down < -0.15 || r < 0.05) return 0.0;
    float ang = atan(d.y, d.x);
    float b = noise(vec2(ang * 9.0, 0.0) + orbit(60.0, 0.6)) * 0.78
            + noise(vec2(ang * 23.0, 3.0) + orbit(30.0, 0.4)) * 0.22;
    b = smoothstep(0.40, 0.86, b);
    float gap = smoothstep(0.30, 0.75, noise(vec2(ang * 7.0 - r * 2.2, 8.0) + orbit(120.0, 0.6)));
    return b * (0.35 + 0.65 * gap) * exp(-r * 1.25) * smoothstep(0.05, 0.40, r) * smoothstep(-0.15, 0.25, down);
}

// Pollen and fireflies at three depths: each in a cell of its own, drifting a
// figure eight. Pollen catches the beams; fireflies blink in the forest.
vec3 motes(vec2 px, float activity, float beam) {
    vec3 sum = vec3(0.0);
    float u = unit();
    float lower = px.y / resolution.y;
    float flyThresh = 1.0 - clamp(0.24 + 0.55 * voice + 0.35 * activity, 0.0, 0.92);
    for (int layer = 0; layer < 3; layer++) {
        float fl = float(layer);
        float size = (58.0 + 48.0 * fl) * u;
        vec2 q = px - parallax * (0.30 + 0.24 * fl);
        vec2 cell = floor(q / size);
        float h = hash(cell + 13.1 * fl), h2 = hash(cell.yx + 3.7 + fl);
        float period = h < 0.5 ? (h < 0.25 ? 12.0 : 15.0) : (h < 0.75 ? 20.0 : 30.0);
        float a = (cycle(period) + h2) * TAU;
        vec2 at = (cell + 0.5 + (vec2(h, h2) - 0.5) * 0.36) * size + vec2(sin(a), 0.5 * sin(2.0 * a)) * size * 0.12;
        float r = length(q - at);
        float core = (0.7 + 0.55 * fl) * u * (0.6 + 0.8 * h2);
        float fade = core / (core + spread);
        fade *= fade;
        float glow = exp(-r / core) + 0.28 * exp(-r / (core * 3.0));
        if (h2 > flyThresh && lower > 0.42) {
            float blink = pow(0.5 + 0.5 * sin(cycle(h < 0.5 ? 4.0 : 5.0) * TAU + h * TAU), 3.0);
            vec3 tint = mix(FIREFLY, SUN_GOLD, fract(h * 7.0));
            sum += tint * glow * fade * blink * smoothstep(0.42, 0.60, lower) * (0.55 + 0.35 * fl);
        } else if (h > 0.4 && lower > 0.18) {
            sum += mix(PARCHMENT, SUN_GOLD, h2) * glow * fade * (0.02 + 0.9 * beam) * (0.25 + 0.15 * fl);
        }
    }
    return sum;
}

vec3 answers(vec2 px) {
    vec3 a = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.4) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            float front = closingFront(px, e);
            if (front > 140.0) continue;
            float g = swell(age, 0.12, 1.0);
            a.x += exp(-front / 34.0) * 0.55 * g;
            a.y += (1.0 - smoothstep(0.6, 2.0, front)) * 0.35 * g;
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 380.0) continue;
        if (kind == OPEN) {
            if (age > 0.8) continue;
            float on = openingFront(d, age);
            float g = swell(age, 0.15, 0.8);
            a.y += (1.0 - smoothstep(0.6, 2.2, on)) * 0.80 * g;
            a.x += exp(-on / 22.0) * 0.30 * g;
        } else if (kind == LAND) {
            float f = d - age * 300.0;
            float g = (1.0 - smoothstep(0.0, 1.4, age)) * exp(-age * 1.4) * e.w;
            a.z += exp(-abs(f) / 60.0) * 1.2 * g;
            a.x += exp(-abs(f) / 26.0) * 0.45 * g;
            a.y += (1.0 - smoothstep(0.8, 2.6, abs(f - 18.0))) * 0.45 * g;
        } else if (kind == FOCUS) {
            a.y += 0.55 * focusWarmth(d, e);
            a.z += 0.60 * focusWarmth(d, e);
        }
    }
    return a;
}

vec4 backdrop(vec2 px) {
    vec2 sun = sunAt();
    Seen seen = UNSEEN;
    float near = 0.0, lifted = 0.0, focusRounding = 0.0, shadow = 0.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float d = max(w.d, 0.0);
        near += exp(-d / 60.0) * w.alpha;
        if (w.lift > 0.0) lifted = max(lifted, w.lift * exp(-d / 110.0) * w.alpha);
        if (w.i == focusedIndex) focusRounding = w.rounding;
        float elev = clamp(w.lift - w.impact * 0.25, 0.0, 1.2);
        vec2 away = w.rect.xy + w.rect.zw * 0.5 - sun;
        shadow = max(shadow, windowShadow(px, w, away, 14.0 + 26.0 * elev, 22.0 + 30.0 * elev));
    }
    float nearest = seen.nearest;
    float inside = 1.0 - smoothstep(-1.0, 1.0, nearest);
    near = clamp(near, 0.0, 1.0);

    vec4 sim = fieldAt(px);
    vec2 uv = px / resolution;
    float u = unit();

    // Light: the low sun in the gap at the upper left warms the haze near it.
    float toSun = length(px - sun) / resolution.y;
    float warm = exp(-toSun * 1.2);
    vec3 haze = mix(MIST_COOL, MIST_WARM, warm);

    // The nearest ridge first: where it covers px whole, little behind it is drawn.
    float gust = sim.g * 6.0 * u;
    vec4 fore = forest(px - parallax * 0.66, vec4(1.14, 0.47, 0.56, 0.46), vec4(54.0, 230.0, 430.0, 0.90) * u, 12.9, 4.0 * u + gust, 0.14, 240.0 * u);

    // Mist: one slow domain-warped field, its sheets pooling between ridges.
    vec2 mp = (px - parallax * 0.20) / resolution.y + sim.gb * 0.012;
    vec2 wind = vec2(22.0 * sin(cycle(3600.0) * TAU), 2.5 * sin(cycle(1200.0) * TAU));
    vec2 warp = uv.y < 0.40 || fore.x > 0.999 ? vec2(0.5) : vec2(fbm(mp * 1.7 + wind * 0.5 + orbit(60.0, 0.35)),
                                                fbm(mp * 1.7 + vec2(5.2, 1.3) - orbit(40.0, 0.35)));
    float rays = beams(px - parallax * 0.18, sun);
    vec3 rayLight = mix(SUN_GOLD, PARCHMENT, 0.35);

    // Four ridges of conifers, far to near, each fading into the haze with
    // distance and rising out of the fog pooled behind the next. Where the
    // near ridges cover px whole, nothing behind them is drawn.
    vec4 nr = fore.x < 0.999 ? forest(px - parallax * 0.42, vec4(0.815, 0.50, 0.31, 0.24), vec4(22.0, 54.0, 110.0, 0.92) * u, 8.2, 1.6 * u + gust * 0.4, 0.10, 70.0 * u) : vec4(1.0, 0.0, 1.0, -FAR);
    vec3 col = FLOOR;
    float pool = 0.0;
    if (max(fore.x, nr.x) < 0.999) {
        // Sky: cool slate overhead, brightening to warm haze toward the horizon
        // and the sun, with thin gold-lit cirrus.
        col = mix(SKY_HIGH, SKY_HAZE, smoothstep(-0.05, 0.60, uv.y));
        col = mix(col, col * vec3(0.86, 0.95, 1.10), smoothstep(0.35, 1.3, toSun) * 0.7);
        col += SUN_GOLD * exp(-toSun * 3.2) * 0.32 + mix(SUN_GOLD, PARCHMENT, 0.5) * exp(-toSun * 11.0) * 0.30;
        col += vec3(1.0, 0.93, 0.78) * (smoothstep(0.020, 0.006, toSun) * 0.26 + exp(-toSun * 40.0) * 0.22);
        if (uv.y < 0.48) {
            vec2 cp = (px - parallax * 0.06) / resolution.y;
            float cirrus = fbm(vec2(cp.x * 2.2, cp.y * 11.0) + vec2(cp.y * 3.0, 0.0) + orbit(3600.0, 6.0) + orbit(60.0, 0.15));
            float band = smoothstep(0.52, 0.86, cirrus) * smoothstep(0.48, 0.12, uv.y);
            col = mix(col, mix(PARCHMENT, SUN_GOLD, warm) * (0.45 + 0.55 * warm), band * (0.18 + 0.30 * warm));
        }

        // The far range: blue-sage peaks and the snow cone, their faces to the
        // sun lit gold, their feet sinking into haze.
        vec2 rp = px - parallax * 0.10;
        float ux = rp.x / resolution.x;
        float ridge = rangeLine(ux) * resolution.y;
        if (rp.y > ridge - 2.0 && rp.y < resolution.y * 0.66) {
            float aa = 0.8 + 0.5 * spread;
            float m = smoothstep(ridge - aa, ridge + aa, rp.y);
            float slope = (rangeLine(ux + 0.008) * resolution.y - ridge) / (0.008 * resolution.x);
            float depth = (rp.y - ridge) / resolution.y;
            float face = clamp(-slope * 1.5, -1.0, 1.0);
            float lit = max(face, 0.0) * exp(-depth * 40.0);
            float gully = fbm(vec2(rp.x * 0.010 / u + rp.y * 0.004 / u, rp.y * 0.006 / u));
            vec3 rock = PEAK * (0.80 + 0.30 * gully) * (1.0 - 0.15 * max(-face, 0.0) * exp(-depth * 30.0)) + SUN_GOLD * lit * 0.24;
            float cone = exp(-pow((ux - 0.70) / 0.10, 2.0));
            float streak = noise(vec2(rp.x * 0.05 / u, rp.y * 0.004 / u));
            float snow = cone * smoothstep(0.40, 0.36, rp.y / resolution.y + 0.06 * (streak - 0.5) + 0.02 * (gully - 0.5));
            vec3 ice = mix(SNOW * 0.62, mix(PARCHMENT, SUN_GOLD, 0.35) * 0.98, max(face, 0.0)) * (0.92 + 0.12 * streak);
            rock = mix(rock, ice, snow);
            rock = mix(rock, col, 0.34);
            rock = mix(rock, haze, 0.75 * smoothstep(0.03, 0.20, depth));
            col = mix(col, rock, m);
        }

        // The first sheet: haze lying along the foot of the range.
        if (abs(uv.y - 0.535) < 0.17) {
            float m0 = fbm(mp * vec2(2.0, 5.0) + warp * 1.2 + wind * 0.08);
            col = mix(col, haze, smoothstep(0.30, 0.80, m0) * exp(-pow((uv.y - 0.535) / 0.06, 2.0)) * 0.55);
        }

        vec4 far = forest(px - parallax * 0.16, vec4(0.585, 0.58, 0.075, 0.055), vec4(7.0, 9.0, 19.0, 0.95) * u, 1.3, 0.2 * u, 0.0, 4.0 * u);
        pool = smoothstep(-6.0 * u, 34.0 * u, -far.w) * 0.55;
        col = mix(col, mix(RIDGE_FAR, haze, 0.42 + pool), far.x);

        if (abs(far.w + 8.0 * u) < 130.0 * u) {
            float m1 = fbm(mp * vec2(2.4, 6.0) + warp * 1.4 + wind * 0.10 + 3.1);
            float env = exp(-pow((-far.w - 8.0 * u) / (42.0 * u), 2.0));
            col = mix(col, mix(haze, rayLight, rays * 0.5), smoothstep(0.32, 0.82, m1 + sim.r * 0.25) * env * 0.70);
        }

        vec4 mid = forest(px - parallax * 0.26, vec4(0.672, 0.61, 0.16, 0.12), vec4(12.0, 20.0, 40.0, 0.92) * u, 4.7, 0.6 * u, 0.0, 10.0 * u);
        pool = smoothstep(-12.0 * u, 60.0 * u, -mid.w) * 0.50;
        col = mix(col, mix(RIDGE_MID + SUN_GOLD * mid.y * 0.12 * warm, haze, 0.20 + pool), mid.x);

        float mist2 = 0.0;
        if (abs(mid.w + 26.0 * u) < 240.0 * u) {
            float m2 = fbm(mp * vec2(1.8, 4.6) + warp * 1.6 + wind * 0.13 + 7.4);
            float env = exp(-pow((-mid.w - 26.0 * u) / (80.0 * u), 2.0)) * (0.65 + 0.35 * exp(-pow((uv.x - 0.6) / 0.3, 2.0)));
            mist2 = smoothstep(0.32, 0.74, m2 + sim.r * 0.30) * env;
            vec3 billow = mix(haze, haze * 1.12 + rayLight * 0.06, smoothstep(0.55, 0.85, m2));
            col = mix(col, mix(billow, rayLight, rays * 0.6), mist2 * 0.80);
        }

        // The beams, lit wherever they cross the mist; near trees stand in them.
        col += rayLight * rays * (0.04 + 0.16 * smoothstep(0.50, 0.80, uv.y) + 0.50 * mist2 + 0.08 * voice + 0.08 * sim.a) * (1.0 - 0.55 * shadow);
    }

    pool = smoothstep(0.0, 120.0 * u, -nr.w) * 0.32;
    vec3 cedar = mix(CEDAR, MOSS * 0.55, (1.0 - nr.z) * 0.22);
    cedar += SUN_GOLD * nr.y * (0.20 + 0.55 * rays + 0.30 * warm);
    col = mix(col, mix(cedar, haze, 0.07 + pool), nr.x);

    if (abs(nr.w + 60.0 * u) < 270.0 * u) {
        float m3 = fbm(mp * vec2(1.5, 3.8) + warp * 1.8 + wind * 0.17 + 11.9);
        float env = exp(-pow((-nr.w - 60.0 * u) / (90.0 * u), 2.0));
        col = mix(col, mix(haze, rayLight, rays * 0.5), smoothstep(0.38, 0.85, m3 + sim.r * 0.35) * env * 0.45);
    }

    vec3 trunk = mix(CEDAR_DEEP, MOSS * 0.30, (1.0 - fore.z) * 0.25);
    trunk += SUN_GOLD * fore.y * (0.16 + 0.45 * rays + 0.35 * warm);
    col = mix(col, mix(trunk, FLOOR, smoothstep(0.0, 200.0 * u, -fore.w) * 0.5), fore.x);

    vec3 a = impulseCount > 0 ? answers(px) : vec3(0.0);

    if (nearest > -1.0) {
        vec3 world = col;
        world *= 1.0 - near * 0.10;
        world = mix(world, FLOOR, shadow * 0.50);
        world = mix(world, mix(SAGE, SUN_GOLD, 0.5), lifted * 0.05);

        float fd = focusAlpha > 0.0 ? rectDistance(px, focused, focusRounding) : FAR;
        if (fd > -1.0 && fd < 60.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.4) : 0.0;
            world = mix(world, SAGE, exp(-max(fd, 0.0) / 18.0) * (0.22 + 0.18 * flare + 0.10 * voice) * focusAlpha);
        }

        float clear = smoothstep(4.0, 14.0, nearest);
        float stir = 0.5 + warp.x;
        world = mix(world, SAGE, min(a.y, 1.0) * 0.75 * clear);
        world = mix(world, mix(haze, PARCHMENT, 0.3), min(a.x + max(sim.r, 0.0) * 0.30 * stir, 1.0) * 0.45 * clear);
        world += SUN_GOLD * (min(a.z, 1.0) * 0.08 + sim.a * 0.10 * stir) * clear;
        world += motes(px, sim.a, rays) * clear;
        col = mix(world, col, inside);
    }

    col = mix(col, underGlass(col), spread > 0.0 ? 1.0 : inside);
    int over = seen.over;
    if (over >= 0) {
        Window o = window(px, over);
        vec4 r = o.rect;
        float top = exp(-max(px.y - r.y, 0.0) / 110.0);
        col = mix(col, mix(SUN_GOLD, SAGE, 0.4), (0.05 * glassStreak(px, r) + 0.05 * top) * o.alpha * inside);
    }

    float below;
    if (reserved.x > 0.5 && atBar(px, below)) {
        col = mix(col, MOSS * 0.6, 0.30 * step(below, 0.0));
        col = mix(col, SAGE, (1.0 - smoothstep(0.3, 1.1, abs(below))) * 0.16);
    }
    return vec4(col, 1.0);
}

vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 20.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float flare = windowFlare(w.i, 0.5);
    float surge = clamp(abs(w.impact), 0.0, 1.0);
    vec3 outside = worldAt(px + n * 10.0).rgb;
    vec2 toward = normalize(sunAt() - (w.rect.xy + w.rect.zw * 0.5) + vec2(1e-3));
    float lit = max(dot(n, toward), 0.0);

    float edge = glassSide(d, 5.0);
    vec3 bent = mix(outside, SUN_GOLD, 0.14 + 0.12 * lit);
    vec3 rest = mix(vec3(0.33, 0.39, 0.37), PARCHMENT, 0.35 * lit);
    vec3 tint = focus ? mix(SAGE, TEAL, 0.25 * (1.0 - lit)) : rest;
    float line = focus
        ? (1.0 - smoothstep(0.8, 1.8, abs(d - 0.9))) * 0.95
        : (1.0 - smoothstep(0.35, 1.2, abs(d - 0.5))) * 0.72;
    float glint = line * lit * (0.30 + 0.25 * surge);
    float halo = focus ? exp(-max(d, 0.0) / 9.0) * step(0.0, d) * (0.20 + 0.18 * flare + 0.16 * w.lift + 0.20 * surge) : surge * exp(-max(d, 0.0) / 7.0) * step(0.0, d) * 0.22;

    float a = clamp(max(max(edge * 0.62, line), halo), 0.0, 1.0);
    vec3 col = bent * edge * 0.62 * (1.0 - line) + tint * line + SUN_GOLD * glint * 0.9 + SAGE * halo;
    return vec4(min(col, vec3(a)), a);
}
