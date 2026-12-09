// omarchy-cinema contract 18
// Nord: polar twilight over a dark glacial fjord and jagged alpine peaks.
// Multi-layered volumetric aurora curtains ripple across the arctic sky,
// luminous emerald-green along the lower hem fading through frost cyan to
// polar violet above, mirrored on the icy fjord below. Windows act as
// geomagnetic elevations: focused windows bend and brighten the aurora
// curtains around them, landing impacts send geomagnetic shimmers up the rays,
// and diamond-dust frost crystals catch light in moving window wakes.

const vec3 NIGHT   = vec3(0.068, 0.084, 0.122);
const vec3 POLAR   = vec3(0.140, 0.168, 0.225);
const vec3 FJORD   = vec3(0.048, 0.068, 0.104);
const vec3 SNOW    = vec3(0.925, 0.937, 0.957); // nord6
const vec3 FROST   = vec3(0.420, 0.820, 0.855); // luminous nord8
const vec3 GLACIER = vec3(0.480, 0.640, 0.785); // nord9
const vec3 AURORA  = vec3(0.450, 0.840, 0.560); // vibrant polar aurora green
const vec3 VIOLET  = vec3(0.690, 0.480, 0.760); // luminous nord15
const vec3 LUMA    = vec3(0.2126, 0.7152, 0.0722);

const float CEILING = 0.36;
const float KNEE    = 0.20;

vec3 underIce(vec3 c) {
    float luma = dot(c, LUMA), over = max(luma - KNEE, 0.0);
    float held = luma - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    float fold = 1.0 - held / max(luma, 1e-4);
    return mix(c * (1.0 - fold), GLACIER * (held / dot(GLACIER, LUMA)), 0.7 * fold);
}

// Ridged multifractal alpine mountain height (sharp craggy peaks, natural slopes).
float alpineRidge(float x, float seed) {
    float h = 0.0, amp = 0.115, freq = 2.6;
    for (int k = 0; k < 4; k++) {
        float n = 1.0 - abs(noise(vec2(x * freq + seed, seed * 3.1 + float(k) * 7.3)) * 2.0 - 1.0);
        h += n * n * amp;
        freq *= 2.15;
        amp *= 0.48;
    }
    return h;
}

// Silky volumetric aurora curtain with luminous emerald hem -> cyan -> violet rays.
vec3 auroraCurtain(vec2 uv, float shift, float speed, float heightBase, float warp, float boost) {
    float x = uv.x + shift;
    float fold = sin(x * 4.8 + 1.7 * sin(x * 1.9 + cycle(speed) * TAU) + cycle(speed * 0.5) * TAU)
               + 0.40 * sin(x * 9.5 - cycle(speed * 0.333) * TAU);
    float hem = heightBase + 0.095 * fold + warp;
    float above = hem - uv.y;
    if (above < -0.04 || above > 0.52) return vec3(0.0);
    float core = smoothstep(-0.035, 0.022, above) * exp(-max(above, 0.0) / (0.17 + 0.06 * boost));
    float rayX = x * 42.0 + 3.8 * sin(x * 4.2 - cycle(20.0) * TAU) + warp * 12.0;
    float fine = 0.5 + 0.5 * sin(rayX * 2.3 + uv.y * 4.0 + cycle(12.0) * TAU);
    float rays = 0.42 + 0.58 * (0.62 * (0.5 + 0.5 * sin(rayX)) + 0.38 * fine);
    // Vivid emerald hem transitioning smoothly through frost cyan to violet crown.
    vec3 col = mix(AURORA, FROST, smoothstep(0.0, 0.12, above));
    col = mix(col, VIOLET, smoothstep(0.11, 0.34, above));
    return col * core * rays * (0.95 + 0.65 * boost);
}

float stars(vec2 px) {
    if (spread > 2.5) return 0.0;
    vec2 cell = floor(px / 40.0);
    float seed = hash(cell);
    if (seed < 0.88) return 0.0;
    vec2 at = (cell + 0.15 + 0.7 * vec2(hash(cell + 3.1), hash(cell + 7.7))) * 40.0;
    float d = length(px - at);
    float twinkle = 0.55 + 0.45 * sin(cycle(12.0) * TAU + seed * 80.0);
    return exp(-d * d / 1.3) * twinkle * (1.0 - smoothstep(0.8, 2.5, spread));
}

float frostDust(vec2 px) {
    vec2 cell = floor(px / 46.0);
    float seed = hash(cell + 19.3);
    if (seed < 0.92) return 0.0;
    vec2 at = (cell + 0.2 + 0.6 * vec2(hash(cell + 3.1), hash(cell + 7.7))) * 46.0;
    float glint = pow(0.5 + 0.5 * sin(cycle(6.0) * TAU + seed * 60.0), 10.0);
    vec2 p = abs(px - at);
    float star = exp(-length(p) / (0.9 + spread)) + 0.35 * exp(-(p.x * 4.0 + p.y) / (2.0 + spread)) + 0.35 * exp(-(p.x + p.y * 4.0) / (2.0 + spread));
    return star * glint / (1.0 + 0.5 * spread);
}

vec3 answers(vec2 px) {
    vec3 light = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.4) break;
        if (kind == CLOSE) {
            light += GLACIER * glowLine(closingFront(px, e), 1.2) * 0.55 * swell(age, 0.1, 1.1);
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0) continue;
        if (kind == LAND) {
            light += SNOW * exp(-d / (8.0 + age * 44.0)) * 0.34 * (1.0 - smoothstep(0.0, 1.2, age)) * e.w;
        } else if (kind == OPEN) {
            light += FROST * glowLine(openingFront(d, min(age, 0.7)), 1.2) * 0.65 * swell(age, 0.1, 0.7);
        } else if (kind == FOCUS) {
            light += FROST * 0.48 * focusWarmth(d, e);
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float shadow = 0.0, focusRounding = 0.0, warp = 0.0, boost = 0.0;
    vec3 light = vec3(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float elev = clamp(w.lift - w.impact * 0.25, 0.0, 1.2);
        shadow = max(shadow, windowShadow(px, w, vec2(0.3, 1.0), 10.0 + 18.0 * elev, 12.0 + 18.0 * elev));
        if (w.i == focusedIndex) focusRounding = w.rounding;
        if (w.d < 220.0) {
            float near = exp(-max(w.d, 0.0) / 85.0) * w.alpha;
            warp -= near * (0.045 * (0.4 + 0.6 * w.lift) + 0.04 * w.impact);
            boost = max(boost, near * (0.45 * w.lift + 0.75 * abs(w.impact) + min(length(w.sizeVelocity) / 1400.0, 0.5)));
        }
        float speed = length(w.velocity);
        if (speed > 40.0 && w.d > 0.0) {
            float s = wakeStrength(w, 1400.0);
            vec2 c = w.rect.xy + w.rect.zw * 0.5;
            vec2 ab = -w.velocity * 0.25;
            float t = clamp(dot(px - c, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
            float dd = max(rectDistance(px - ab * t, w.rect, w.rounding), 0.0);
            light += mix(SNOW, FROST, t) * exp(-dd / 8.5) * (1.0 - t) * 0.34 * s;
        }
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    vec2 uv = px / resolution;

    // Deep arctic twilight sky with soft cyan horizon glow.
    vec3 col = mix(NIGHT, POLAR, smoothstep(0.0, 0.78, uv.y));
    col += GLACIER * exp(-pow((uv.y - 0.73) / 0.16, 2.0)) * 0.16;

    // Three parallaxed volumetric aurora curtains.
    float aurBoost = boost + voice * 0.65;
    vec2 uvFar = (px - parallax * 0.12) / resolution;
    vec2 uvMid = (px - parallax * 0.26) / resolution;
    vec2 uvNear = (px - parallax * 0.42) / resolution;
    vec3 aur = auroraCurtain(uvFar, 0.0, 60.0, 0.44, warp * 0.5, aurBoost) * 0.55
             + auroraCurtain(uvMid, 0.34, 40.0, 0.55, warp, aurBoost) * 0.75
             + auroraCurtain(uvNear, 0.68, 30.0, 0.63, warp * 1.25, aurBoost) * 0.42;
    col += aur * 0.68;

    float horizon = 0.79;
    if (uv.y < horizon) {
        col += SNOW * stars(px - parallax * 0.08) * 0.62 * smoothstep(horizon, horizon - 0.32, uv.y);
    }

    // Two craggy ridged-multifractal alpine ranges with snowlit eastern slopes.
    float farR = 0.76 - alpineRidge(uvFar.x + 0.15, 2.4);
    float nearR = 0.80 - alpineRidge(uvMid.x * 1.12, 7.9);
    if (uv.y > farR && uv.y <= horizon) {
        float slope = alpineRidge(uvFar.x + 0.154, 2.4) - alpineRidge(uvFar.x + 0.146, 2.4);
        float snowFace = smoothstep(-0.002, 0.006, slope) * smoothstep(horizon, farR + 0.02, uv.y);
        vec3 farMtn = mix(POLAR * 0.72, NIGHT * 1.05, smoothstep(farR, horizon, uv.y));
        farMtn += mix(GLACIER, AURORA, 0.28) * snowFace * 0.24;
        col = mix(col, farMtn, smoothstep(farR, farR + 0.003, uv.y));
    }
    if (uv.y > nearR && uv.y <= horizon) {
        float slope = alpineRidge((uvMid.x + 0.003) * 1.12, 7.9) - alpineRidge((uvMid.x - 0.003) * 1.12, 7.9);
        float snowFace = smoothstep(-0.001, 0.007, slope) * smoothstep(horizon, nearR + 0.015, uv.y);
        float crest = exp(-(uv.y - nearR) * resolution.y / 4.0);
        vec3 nearMtn = mix(NIGHT * 0.90, FJORD * 0.85, smoothstep(nearR, horizon, uv.y));
        nearMtn += mix(FROST, SNOW, 0.35) * (snowFace * 0.30 + crest * 0.20);
        col = mix(col, nearMtn, smoothstep(nearR, nearR + 0.003, uv.y));
    }

    // Dark glacial fjord mirroring the vivid aurora and alpine peaks.
    if (uv.y > horizon) {
        float depth = smoothstep(horizon, 1.0, uv.y);
        float ripple = sin(px.y * 0.20 + noise(px * vec2(0.008, 0.04) + orbit(30.0, 0.5)) * 5.0 - cycle(12.0) * TAU);
        vec2 reflUV = vec2(uvMid.x + ripple * 0.004 * depth, horizon - (uv.y - horizon) * 1.5);
        vec3 reflAur = auroraCurtain(reflUV, 0.34, 40.0, 0.55, warp * 0.7, aurBoost)
                     + auroraCurtain(reflUV, 0.0, 60.0, 0.44, warp * 0.4, aurBoost) * 0.5;
        col = mix(FJORD * 1.1, NIGHT * 0.65, depth) + reflAur * (0.36 + 0.14 * ripple) * (1.0 - 0.35 * depth);
        col += FROST * exp(-(uv.y - horizon) * resolution.y / 4.0) * 0.18;
    }

    vec2 v = uv - 0.5;
    col *= (1.0 - 0.48 * shadow) * (1.0 - 0.26 * dot(v, v));

    float calm = 1.0 - inside;
    light += SNOW * frostDust(px - parallax * 0.55) * 0.55 * calm;
    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
        light += FROST * exp(-max(fd, 0.0) / 20.0) * step(0.0, fd) * (0.22 + 0.42 * flare + 0.14 * voice) * focusAlpha;
    }
    if (impulseCount > 0) light += answers(px) * mix(1.0, 0.6, inside);

    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += SNOW * 0.035 * glassStreak(px, o.rect) * o.alpha;
    }
    float below;
    if (atBar(px, below)) light += FROST * glowLine(abs(below), 1.0) * 0.18;

    col += (1.0 - col) * (1.0 - exp(-light));
    return vec4(mix(col, underIce(col), spread > 0.0 ? 1.0 : inside), 1.0);
}

vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 28.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    vec3 tint = focus ? FROST : GLACIER * 0.7;
    float top = clamp(-n.y, 0.0, 1.0);
    vec3 behind = d < 6.0 ? worldAt(px - n * 10.0).rgb : vec3(0.0);
    vec3 cooled = mix(behind, vec3(dot(behind, vec3(0.3, 0.5, 0.2))) * vec3(0.85, 0.97, 1.1), 0.5) * 1.3;
    float side = glassSide(d, 4.0);
    float surge = clamp(abs(w.impact), 0.0, 1.0);
    float rim = (1.0 - smoothstep(0.35, 1.2, abs(d - 0.5))) * (focus ? 0.95 : 0.55) * (0.9 + 0.22 * w.lift + 0.25 * surge);
    float glint = (1.0 - smoothstep(0.2, 1.0, abs(d + 1.0))) * top * exp(-(px.x - w.rect.x) / max(w.rect.z * 0.4, 1.0)) * 0.5;
    float glow = focus ? (0.16 * exp(-max(d, 0.0) / 5.0) + 0.07 * exp(-max(d, 0.0) / 14.0)) * step(0.0, d) * (1.0 + 0.3 * surge) : surge * exp(-max(d, 0.0) / 7.0) * step(0.0, d) * 0.22;
    vec3 col = cooled * side * 0.8 + mix(tint, SNOW, surge * 0.35) * rim + SNOW * glint + FROST * glow;
    float a = clamp(max(max(side * 0.8, rim), max(glint, glow)), 0.0, 1.0);
    return vec4(col, a);
}
