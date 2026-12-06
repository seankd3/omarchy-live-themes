// omarchy-cinema contract 17
// Zen Pond: clear shallow mountain water over smooth wet river basalt stones
// with sunlit jade-aqua caustics. Every window floats on the water like a
// glass raft: dragging a window carves a V-shaped Kelvin wake along its
// velocity vector; snapping or closing sends concentric ripples refracting
// the stones underneath; speaking vibrates standing Faraday rings across the
// pool. Each window's frame forms a wet glass meniscus bending the caustics.

const vec3 JADE     = vec3(0.24, 0.84, 0.77);
const vec3 SUN_AQUA = vec3(0.56, 0.96, 0.92);
const vec3 KOI_GOLD = vec3(0.95, 0.64, 0.32);
const vec3 DEEP     = vec3(0.022, 0.045, 0.062);
const vec3 SLATE    = vec3(0.055, 0.095, 0.118);
const vec3 LUMA     = vec3(0.2126, 0.7152, 0.0722);
const float CEILING = 0.088;

vec3 underGlass(vec3 c) {
    vec3 l = pow(max(c, 0.0), vec3(2.2));
    float y = max(dot(l, LUMA), 1e-6), knee = CEILING * 0.48;
    float held = y < knee ? y : knee + (CEILING - knee) * (1.0 - exp((knee - y) / (CEILING - knee)));
    l = max(mix(vec3(y), l, 1.2), 0.0) * (held / y);
    return pow(l, vec3(1.0 / 2.2));
}

// Fast 2-layer interference sunlit caustics (no heavy Voronoi 9-tap loops).
float caustics(vec2 p) {
    vec2 driftA = orbit(30.0, 2.2);
    vec2 driftB = orbit(20.0, 1.8);
    vec2 q = p * 0.0155;
    float a = sin(q.x * 1.7 + sin(q.y * 1.9 + driftA.x) + driftA.y);
    float b = sin(q.y * 1.6 - sin(q.x * 2.1 + driftB.y) + driftB.x);
    float c = sin((q.x + q.y) * 1.35 + cos((q.x - q.y) * 1.5 - driftA.x));
    float net1 = pow(clamp(1.0 - abs(a + b) * 0.55, 0.0, 1.0), 4.2);
    float net2 = pow(clamp(1.0 - abs(b - c) * 0.58, 0.0, 1.0), 5.0);
    return net1 * 0.65 + net2 * 0.55;
}

// Smooth dark river basalt pebbles on the pond floor (hexagonal jittered stones).
vec3 riverBed(vec2 p) {
    vec2 g = p / 64.0;
    vec2 cell = floor(g);
    vec2 f = fract(g) - 0.5;
    float h = hash(cell + 13.7);
    vec2 jitter = (vec2(hash(cell + 3.1), hash(cell + 8.9)) - 0.5) * 0.36;
    vec2 d = f - jitter;
    // Slightly oval smooth stones.
    float ang = h * TAU;
    float cs = cos(ang), sn = sin(ang);
    vec2 r = vec2(d.x * cs - d.y * sn, (d.x * sn + d.y * cs) * 1.32);
    float stone = 1.0 - smoothstep(0.28, 0.44, length(r));
    float dome = sqrt(max(0.0, 1.0 - dot(r, r) * 4.5));
    vec3 tint = mix(DEEP, SLATE * (0.85 + 0.45 * h), stone * (0.55 + 0.45 * dome));
    // Occasional warm mineral fleck.
    tint += KOI_GOLD * 0.018 * stone * step(0.84, h) * dome;
    return tint;
}

// Concentric ripples from LAND / OPEN / CLOSE / FOCUS impulses.
float pondAnswers(vec2 px, inout vec2 slope, out vec3 ringTint) {
    float foam = 0.0;
    ringTint = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 2.4) break;
        if (kind == CLOSE) {
            float r = length(px - e.xy);
            float front = r - 28.0 - age * 210.0;
            if (abs(front) > 180.0) continue;
            vec2 dir = (px - e.xy) / max(r, 1.0);
            float env = exp(-abs(front) / 44.0) * swell(age, 0.08, 2.0);
            float w = cos(front * 0.16);
            slope += dir * w * env * 1.35;
            foam += exp(-abs(front) / 10.0) * env * 0.55;
            ringTint += JADE * exp(-abs(front) / 20.0) * env * 0.32;
            continue;
        }
        vec4 rect = impulseRect(k);
        float d = rectDistance(px, rect, 18.0);
        if (d < -3.0) continue;
        vec2 n = edgeNormal(px, rect, 18.0);
        if (kind == LAND) {
            float front = d - age * 270.0;
            if (abs(front) > 240.0) continue;
            float env = exp(-abs(front) / 58.0) * exp(-age * 1.55) * e.w;
            // Multi-ring splash packet.
            float wave = cos(front * 0.14);
            slope += n * wave * env * 1.65;
            foam += exp(-abs(front) / 11.0) * env * 0.65;
            ringTint += SUN_AQUA * exp(-abs(front) / 22.0) * env * 0.38;
        } else if (kind == OPEN) {
            if (age > 1.2) continue;
            float front = openingFront(d, min(age, 0.7));
            float env = swell(age, 0.12, 1.15);
            slope += n * cos(front * 0.22) * exp(-front / 26.0) * env * 0.85;
            ringTint += JADE * glowLine(front, 1.8, vec2(0.3, 6.0)) * 0.26 * env;
        } else if (kind == FOCUS) {
            float warm = focusWarmth(d, e);
            if (warm <= 0.001) continue;
            slope += n * cos(d * 0.22 - age * 9.0) * warm * 0.7;
            ringTint += KOI_GOLD * warm * 0.36;
        }
    }
    return foam;
}

vec4 backdrop(vec2 px) {
    // Gentle ambient water swell slope.
    vec2 sw1 = orbit(24.0, 2.0);
    vec2 sw2 = orbit(15.0, 1.6);
    vec2 slope = vec2(
        cos(px.x * 0.018 + px.y * 0.009 + sw1.x) * 0.22 + cos(px.x * 0.031 - px.y * 0.022 + sw2.y) * 0.12,
        sin(px.y * 0.017 - px.x * 0.010 + sw1.y) * 0.22 + sin(px.y * 0.029 + px.x * 0.019 - sw2.x) * 0.12
    );

    Seen seen = UNSEEN;
    float shadow = 0.0;
    float wakeFoam = 0.0;
    float focusRounding = 18.0;

    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        if (w.i == focusedIndex) focusRounding = w.rounding;
        // Soft shadow cast through clear water onto the river floor below.
        shadow = max(shadow, windowShadow(px, w, vec2(0.35, 1.0), 22.0 + 24.0 * w.lift, 32.0 + 26.0 * w.lift));

        // Soft capillary ripples breathing off each floating window's edge.
        if (w.d > 0.0 && w.d < 90.0) {
            vec2 n = edgeNormal(px, w.rect, w.rounding);
            float capEnv = exp(-w.d / 28.0) * w.alpha * (0.5 + 0.5 * w.lift);
            slope += n * cos(w.d * 0.30 - cycle(6.0) * TAU) * capEnv * 0.35;
        }

        // Real V-shaped Kelvin wake trailing behind moving windows!
        float spd = length(w.velocity);
        if (spd > 35.0 && w.d > 0.0 && w.d < 360.0) {
            float s = wakeStrength(w, 1200.0);
            vec2 vdir = w.velocity / spd;
            vec2 vperp = vec2(-vdir.y, vdir.x);
            vec2 center = w.rect.xy + w.rect.zw * 0.5;
            vec2 rel = px - center;
            float along = dot(rel, vdir);   // negative behind the window
            float across = dot(rel, vperp);
            float halfSpan = 0.5 * (abs(vperp.x) * w.rect.z + abs(vperp.y) * w.rect.w);
            float halfLen  = 0.5 * (abs(vdir.x) * w.rect.z + abs(vdir.y) * w.rect.w);
            float behind = -along - halfLen * 0.65;
            if (behind > -30.0 && behind < 360.0) {
                // Kelvin wedge widens at ~20 deg (tan ~ 0.36) from the hull's edges.
                float wedge = halfSpan + max(behind, 0.0) * 0.38;
                float edgeDist = abs(abs(across) - wedge);
                float coneEnv = exp(-edgeDist / (22.0 + max(behind, 0.0) * 0.08)) * exp(-max(behind, 0.0) / 180.0) * smoothstep(-30.0, 20.0, behind) * s;
                float chev = cos(behind * 0.18 + abs(across) * 0.24 - cycle(1.0) * TAU * 2.0);
                vec2 waveDir = normalize(vperp * sign(across + 1e-4) * 0.85 - vdir * 0.52);
                slope += waveDir * chev * coneEnv * 1.45;
                wakeFoam += exp(-edgeDist / 9.0) * coneEnv * (0.45 + 0.55 * max(chev, 0.0));
            }
        }
    }

    // Voice creates shimmering standing Faraday ripple rings around the focused raft.
    if (voice > 0.005 && focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        if (fd > 0.0 && fd < 280.0) {
            vec2 fn = edgeNormal(px, focused, focusRounding);
            float env = exp(-fd / 110.0) * voice * focusAlpha;
            slope += fn * cos(fd * 0.26 - cycle(1.0) * TAU * 3.0) * env * 1.25;
        }
    }

    vec3 impulseTint = vec3(0.0);
    float impulseFoam = impulseCount > 0 ? pondAnswers(px, slope, impulseTint) : 0.0;

    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    // Refract the riverbed and caustics through the water surface slope!
    vec2 bedPx = px + slope * (spread > 0.0 ? 8.0 : 20.0);
    vec3 bed = riverBed(bedPx);
    float caus = caustics(bedPx);
    // Caustics brighten the shadowed floor less than sunlit open water.
    vec3 water = bed * (1.0 - 0.52 * shadow);
    water += mix(JADE, SUN_AQUA, 0.45) * caus * (0.26 - 0.14 * shadow);

    // Subtle sunlit sky reflection and specular glints on wave crests.
    vec3 N = normalize(vec3(-slope.x * 0.85, -slope.y * 0.85, 1.0));
    vec3 L = normalize(vec3(-0.42, -0.58, 0.70));
    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(dot(N, H), 0.0), 48.0);
    water += SUN_AQUA * spec * (0.55 + 0.35 * voice) * (1.0 - 0.45 * shadow);
    water += SUN_AQUA * min(wakeFoam + impulseFoam, 1.0) * 0.42 * (1.0 - inside);

    // Warm koi-gold reflection pooling near the focused window.
    vec3 light = vec3(0.0);
    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        if (fd > 0.0 && fd < 240.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.7) : 0.0;
            float breath = 0.5 + 0.5 * sin(cycle(8.0) * TAU);
            float high = clamp((focused.y + focused.w - px.y) / max(focused.w, 1.0), 0.0, 1.0);
            vec3 tint = mix(JADE, KOI_GOLD, 0.25 + 0.55 * high);
            light += tint * exp(-fd / (38.0 + 12.0 * breath)) * (0.14 + 0.05 * breath + 0.30 * flare + 0.14 * voice) * focusAlpha;
        }
    }
    light += impulseTint * mix(1.0, 0.5, inside);

    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += (mix(JADE, KOI_GOLD, 0.35) * 0.03 * exp(-(px.y - o.rect.y) / 160.0) + vec3(0.02) * glassStreak(px, o.rect)) * o.alpha;
    }

    float below;
    if (atBar(px, below)) {
        light += JADE * glowLine(abs(below), 1.1, vec2(0.25, 5.0)) * 0.22;
    }

    water += (1.0 - water) * (1.0 - exp(-light * 1.25));
    float ug = spread > 0.0 ? 1.0 : inside;
    if (ug > 0.001) water = mix(water, underGlass(water), ug);
    return vec4(water, 1.0);
}

// Wet liquid meniscus clinging to each floating glass window's bevel.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 24.0) return vec4(0.0);
    vec4 r = w.rect;
    vec2 n = edgeNormal(px, r, w.rounding);
    bool focus = w.i == focusedIndex;
    float side = glassSide(d, 8.0);
    vec3 behind = worldAt(px - n * (6.0 + 6.5 * side)).rgb;
    float rim = 1.0 - smoothstep(0.5, 1.8, abs(d - 0.5));
    float high = clamp((r.y + r.w - px.y) / max(r.w, 1.0), 0.0, 1.0);
    float glint = 0.72 + 0.28 * clamp(-n.y, 0.0, 1.0);
    vec3 tint = focus ? mix(JADE, KOI_GOLD, 0.2 + 0.65 * high) : mix(vec3(0.16, 0.36, 0.40), vec3(0.28, 0.54, 0.56), high);
    float halo = focus ? exp(-max(d, 0.0) / 10.0) * step(0.0, d) * (0.20 + 0.12 * w.lift + 0.22 * windowFlare(w.i, 0.7)) : 0.0;
    vec3 col = behind * 1.35 * side * 0.85 + tint * rim * glint + tint * halo;
    float a = clamp(max(max(side * 0.85, rim * glint), halo), 0.0, 1.0);
    return vec4(col, a);
}
