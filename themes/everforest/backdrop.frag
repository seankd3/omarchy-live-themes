// omarchy-cinema contract 18
// Everforest: layered misty Pacific Northwest mountain ridges and organic
// swaying pine canopies under slanted golden-sage sunshafts. A persistent
// wind-advected valley mist field drifts across the slopes: dragging or
// resizing a window parts the fog and spins swirling eddies off its corners,
// while dropping a window shakes a gust through the canopy and wakes delicate
// sunlit forest spores and fireflies.

const vec3 SKY_TOP   = vec3(0.075, 0.102, 0.106);
const vec3 SKY_MIST  = vec3(0.188, 0.232, 0.218);
const vec3 FLOOR     = vec3(0.044, 0.060, 0.062);
const vec3 MOSS      = vec3(0.138, 0.180, 0.174);
const vec3 RIDGE_FAR = vec3(0.128, 0.168, 0.158);
const vec3 CEDAR_MID = vec3(0.086, 0.120, 0.112);
const vec3 CEDAR_HI  = vec3(0.052, 0.076, 0.072);
const vec3 MIST      = vec3(0.700, 0.740, 0.720);
const vec3 HIGH_FOG  = vec3(0.420, 0.468, 0.428);
const vec3 SAGE      = vec3(0.655, 0.753, 0.502);
const vec3 SHAFT     = vec3(0.880, 0.880, 0.700);
const vec3 TEAL      = vec3(0.514, 0.753, 0.573);
const vec3 PARCHMENT = vec3(0.827, 0.776, 0.667);
const vec3 FIREFLY   = vec3(0.860, 0.930, 0.560);
const vec2 SUN_DIR   = vec2(0.42, 0.907);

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

const float KNEE = 0.06, CEILING = 0.22;
vec3 underGlass(vec3 col) {
    float l = luma(col), over = max(l - KNEE, 0.0);
    float held = l - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    return col * held / max(l, 1e-4);
}

// Persistent wind-advected valley mist and eddy field (RGBA16F at 1/4 res).
vec4 stepField(vec2 px) {
    vec4 cur = fieldAt(px);
    float swirlNoise = (noise(px * 0.015 + orbit(30.0, 1.0)) - 0.5) * 0.35;
    vec2 wind = vec2(0.48, -0.05 + swirlNoise) + cur.gb * 1.4;
    vec4 adv = fieldOffset(px, -wind);
    vec4 avg = 0.25 * (fieldOffset(px, vec2(1.0, 0.0)) + fieldOffset(px, vec2(-1.0, 0.0))
                     + fieldOffset(px, vec2(0.0, 1.0)) + fieldOffset(px, vec2(0.0, -1.0)));
    vec4 st = mix(mix(cur, adv, 0.58), avg, 0.16);
    float mist = st.r * 0.974;
    vec2 vel = st.gb * 0.960;
    float pollen = st.a * 0.965;

    float wisp = 0.4 + 0.9 * noise(px * 0.018 + orbit(20.0, 1.4));
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        float d = edgeDistance(w);
        if (d > 140.0) continue;
        float speed = length(w.velocity);
        float sizing = length(w.sizeVelocity);
        if (speed > 28.0 && d > -12.0) {
            vec2 dir = w.velocity / speed;
            vec2 n = edgeNormal(px, w.rect, w.rounding);
            float k = min(speed / 1200.0, 1.0) * exp(-max(d, 0.0) / 44.0) * w.alpha * wisp;
            mist += dot(n, dir) * k * 0.32;
            vec2 swirl = vec2(-n.y, n.x) * sign(dot(vec2(-dir.y, dir.x), n)) * 0.32 + dir * 0.45;
            vel += swirl * k * 0.26;
            pollen = min(pollen + k * 0.20, 1.4);
        }
        if (sizing > 28.0 && abs(d) < 55.0) {
            vec2 n = edgeNormal(px, w.rect, w.rounding);
            float k = min(sizing / 1200.0, 1.0) * exp(-abs(d) / 34.0) * w.alpha * wisp;
            vel += n * k * 0.22;
            mist += k * 0.18;
        }
        if (abs(w.impact) > 0.04 && abs(d) < 85.0) {
            vec2 n = edgeNormal(px, w.rect, w.rounding);
            float k = abs(w.impact) * exp(-abs(d) / 40.0) * w.alpha * wisp;
            vel += n * k * 0.42;
            pollen = min(pollen + k * 0.58, 1.4);
            mist += k * 0.24;
        }
    }

    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        if (e.z > 0.20) break;
        float d = impulseKinds[k] == CLOSE ? length(px - e.xy) - 24.0 : impulseDistance(px, k);
        if (abs(d) < 46.0) {
            float s = (1.0 - abs(d) / 46.0) * e.w * (1.0 - e.z / 0.20) * wisp;
            pollen = min(pollen + s * 0.40, 1.4);
            mist += (impulseKinds[k] == CLOSE ? -0.26 : 0.24) * s;
        }
    }

    return vec4(clamp(mist, -1.2, 1.2), clamp(vel, vec2(-1.2), vec2(1.2)), clamp(pollen, 0.0, 1.4));
}

// Organic forested mountain ridge: rolling mountain contour topped with
// fine irregular multi-scale conifer needle silhouettes (no sawtooth triangles).
float forestHorizon(vec2 px, float baseY, float amp, float swayAmt, float seed) {
    vec2 uv = px / resolution;
    float gust = sin(px.x * 0.004 + cycle(12.0) * TAU + seed * 5.0) * swayAmt;
    float sx = px.x + gust * smoothstep(baseY + 0.14, baseY - 0.10, uv.y);
    float ux = sx / resolution.x;
    // Broad organic mountain slope + fine feathery treetop canopy silhouette.
    float hill = baseY + amp * (fbm(vec2(ux * 3.2 + seed, seed * 2.1)) - 0.5);
    float trees = (noise(vec2(sx * 0.045 + seed * 11.0, seed)) * 0.55
                 + noise(vec2(sx * 0.115 + seed * 23.0, seed + 3.7)) * 0.30
                 + noise(vec2(sx * 0.260 + seed * 41.0, seed + 8.1)) * 0.15) * 0.055;
    float line = hill - trees;
    float aa = 0.0025 + spread * 0.0012;
    return smoothstep(line - aa, line + aa, uv.y);
}

// Delicate rising fireflies and sunlit forest spores.
float fireflies(vec2 px, float activity) {
    float rise = resolution.y - px.y;
    if (rise > resolution.y * 0.65) return 0.0;
    vec2 cell = floor(px / 92.0);
    float sum = 0.0;
    for (int k = 0; k < 2; k++) {
        vec2 c = cell + vec2(0.0, float(k));
        float seed = hash(c + 5.3);
        float t = fract(cycle(18.0) + seed);
        vec2 at = (c + vec2(0.2 + 0.6 * hash(c + 1.7), 1.0 - t)) * 92.0 + vec2(sin(t * TAU + seed * 9.0) * 14.0, 0.0);
        float r = length(px - at);
        float thresh = clamp(0.14 + voice * 0.65 + activity * 0.30, 0.0, 0.90);
        float lit = step(1.0 - thresh, seed) * sin(t * 3.14159);
        sum += lit * (exp(-r / (1.8 + spread)) + 0.25 * exp(-r / 9.0));
    }
    return sum * smoothstep(resolution.y * 0.65, resolution.y * 0.25, rise);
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
        shadow = max(shadow, windowShadow(px, w, SUN_DIR, 14.0 + 26.0 * elev, 22.0 + 30.0 * elev));
    }
    float nearest = seen.nearest;
    float inside = 1.0 - smoothstep(-1.0, 1.0, nearest);
    near = clamp(near, 0.0, 1.0);

    vec4 sim = fieldAt(px);
    vec2 uv = px / resolution;

    // Misty morning forest sky glowing warm sage-parchment toward upper-left sun.
    float sunGlow = exp(-length((uv - vec2(0.14, 0.06)) * vec2(1.0, 1.35)) * 2.0);
    vec3 col = mix(SKY_TOP, SKY_MIST, smoothstep(0.0, 0.68, uv.y));
    col += mix(SHAFT, SAGE, 0.35) * sunGlow * (0.20 + 0.08 * voice);

    vec2 farPx = px - parallax * 0.12;
    vec2 midPx = px - parallax * 0.26;
    vec2 nearPx = px - parallax * 0.48;
    vec2 forePx = px - parallax * 0.72;

    // Four atmospheric depth strata of forested ridges separated by drifting valley mist.
    float f1 = forestHorizon(farPx, 0.46, 0.18, 2.5, 1.3);
    col = mix(col, mix(RIDGE_FAR, SKY_MIST, 0.35), f1 * 0.85);

    float valleyFog1 = fbm((farPx + sim.gb * 32.0) * vec2(0.0014, 0.0032) + vec2(cycle(60.0) * 2.0, 0.0));
    col = mix(col, mix(HIGH_FOG, MIST, 0.42), smoothstep(0.32, 0.82, valleyFog1) * smoothstep(0.34, 0.66, uv.y) * 0.34);

    float f2 = forestHorizon(midPx, 0.60, 0.16, 5.5, 4.7);
    col = mix(col, mix(RIDGE_FAR, CEDAR_MID, 0.6), f2 * 0.92);

    float valleyFog2 = fbm((midPx + sim.gb * 55.0) * vec2(0.0018, 0.0036) - vec2(cycle(40.0) * 2.0, 0.0));
    float mistRibbon = clamp(smoothstep(0.34, 0.82, valleyFog2) * 0.32 + sim.r * 0.24 * smoothstep(0.25, 0.75, valleyFog2), 0.0, 0.55);
    col = mix(col, mix(MIST, PARCHMENT, 0.22), mistRibbon * smoothstep(0.40, 0.82, uv.y));

    float f3 = forestHorizon(nearPx, 0.74, 0.14, 9.0, 8.2);
    col = mix(col, CEDAR_MID, f3 * 0.96);

    float f4 = forestHorizon(forePx, 0.88, 0.12, 13.0, 12.9);
    col = mix(col, CEDAR_HI, f4);

    // Subtle sunlit sage foliage dappling along the mid-canopy slopes.
    float dapple = noise(midPx * 0.008 + orbit(30.0, 1.1)) * noise(midPx * 0.018 - orbit(20.0, 0.9));
    col += mix(SAGE, SHAFT, 0.45) * smoothstep(0.32, 0.68, dapple) * f2 * (1.0 - f4) * 0.10;

    // Slanted volumetric sunshafts slicing from upper-left through canopy gaps.
    vec2 rayPerp = vec2(-SUN_DIR.y, SUN_DIR.x);
    float across = dot((px - parallax * 0.20) / resolution.y, rayPerp);
    float rayBand = 0.5 + 0.5 * sin(across * 13.0 + sin(across * 4.2 + cycle(60.0) * TAU) * 1.4);
    rayBand = pow(rayBand, 3.0) * (0.65 + 0.35 * sin(across * 27.0 - cycle(30.0) * TAU));
    float rayFade = smoothstep(1.0, 0.08, uv.y) * (1.0 - 0.65 * shadow);
    col += mix(SHAFT, SAGE, 0.30) * rayBand * rayFade * (0.14 + 0.08 * voice + 0.09 * sim.a);

    vec3 a = impulseCount > 0 ? answers(px) : vec3(0.0);

    if (nearest > -1.0) {
        vec3 world = col;
        world *= 1.0 - near * 0.10;
        world = mix(world, FLOOR, shadow * 0.52);
        world = mix(world, SHAFT, lifted * 0.05);

        float fd = focusAlpha > 0.0 ? rectDistance(px, focused, focusRounding) : FAR;
        if (fd > -1.0 && fd < 60.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.4) : 0.0;
            world = mix(world, SAGE, exp(-max(fd, 0.0) / 18.0) * (0.22 + 0.18 * flare + 0.10 * voice) * focusAlpha);
        }

        float clear = smoothstep(4.0, 14.0, nearest);
        world = mix(world, SAGE, min(a.y, 1.0) * 0.75 * clear);
        world = mix(world, mix(HIGH_FOG, PARCHMENT, 0.3), min(a.x + max(sim.r, 0.0) * 0.28 * valleyFog2, 1.0) * 0.45 * clear);
        world += SHAFT * (min(a.z, 1.0) * 0.08 + sim.a * 0.08 * valleyFog2) * clear;
        world += FIREFLY * fireflies(px - parallax * 0.60, sim.a) * 0.68 * clear;
        col = mix(world, col, inside);
    }

    col = mix(col, underGlass(col), spread > 0.0 ? 1.0 : inside);
    int over = seen.over;
    if (over >= 0) {
        Window o = window(px, over);
        vec4 r = o.rect;
        float top = exp(-max(px.y - r.y, 0.0) / 110.0);
        col = mix(col, SHAFT, (0.05 * glassStreak(px, r) + 0.05 * top) * o.alpha * inside);
    }

    float below;
    if (atBar(px, below)) {
        col = mix(col, MOSS, 0.35 * step(below, 0.0));
        col = mix(col, SAGE, (1.0 - smoothstep(0.3, 1.1, abs(below))) * 0.48);
        col = mix(col, SAGE, exp(-max(below, 0.0) / 14.0) * step(0.0, below) * 0.06);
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
    float lit = max(dot(n, -SUN_DIR), 0.0);

    float edge = glassSide(d, 5.0);
    vec3 bent = mix(outside, SHAFT, 0.16 + 0.10 * lit);
    vec3 rest = mix(vec3(0.33, 0.39, 0.37), PARCHMENT, 0.35 * lit);
    vec3 tint = focus ? mix(SAGE, TEAL, 0.25 * (1.0 - lit)) : rest;
    float line = focus
        ? (1.0 - smoothstep(0.8, 1.8, abs(d - 0.9))) * 0.95
        : (1.0 - smoothstep(0.35, 1.2, abs(d - 0.5))) * 0.72;
    float glint = line * lit * (0.30 + 0.25 * surge);
    float halo = focus ? exp(-max(d, 0.0) / 9.0) * step(0.0, d) * (0.20 + 0.18 * flare + 0.16 * w.lift + 0.20 * surge) : surge * exp(-max(d, 0.0) / 7.0) * step(0.0, d) * 0.22;

    float a = clamp(max(max(edge * 0.62, line), halo), 0.0, 1.0);
    vec3 col = bent * edge * 0.62 * (1.0 - line) + tint * line + PARCHMENT * glint + SAGE * halo;
    return vec4(min(col, vec3(a)), a);
}
