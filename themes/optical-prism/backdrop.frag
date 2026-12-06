// omarchy-cinema contract 17
// Optical Prism: matte anodized optical breadboard crossed by a drifting shaft
// of collimated white light. Every window acts as a thick flint-glass prism:
// light hitting its edge splits into a continuous physical spectrum fan across
// the bench and through neighboring frosted windows. Landing sends an RGB
// chromatically separated shock-ring; speaking shimmers diffraction fringes
// along the beam. Each window's frame refracts R, G, and B at distinct offsets
// through worldAt() like real cut crystal.

const vec3 BEAM_WHITE = vec3(0.95, 0.97, 1.00);
const vec3 SPEC_CYAN  = vec3(0.45, 0.90, 1.00);
const vec3 LUMA       = vec3(0.2126, 0.7152, 0.0722);
const float CEILING   = 0.088;

vec3 underGlass(vec3 c) {
    vec3 l = pow(max(c, 0.0), vec3(2.2));
    float y = max(dot(l, LUMA), 1e-6), knee = CEILING * 0.48;
    float held = y < knee ? y : knee + (CEILING - knee) * (1.0 - exp((knee - y) / (CEILING - knee)));
    l = max(mix(vec3(y), l, 1.25), 0.0) * (held / y);
    return pow(l, vec3(1.0 / 2.2));
}

// Smooth physical visible spectrum (0 = red, 0.35 = green, 0.65 = cyan, 1 = violet).
vec3 spectrum(float t) {
    t = clamp(t, 0.0, 1.0);
    vec3 c = 0.5 + 0.5 * cos(TAU * (0.82 * t + vec3(0.0, 0.33, 0.67)));
    // Soft bell envelope so edges taper cleanly into the dark table.
    float env = smoothstep(0.0, 0.14, t) * (1.0 - smoothstep(0.86, 1.0, t));
    return c * env;
}

// Chromatically separated impulse rings (R/G/B travel at slightly different speeds).
vec3 prismAnswers(vec2 px, float inside) {
    vec3 light = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.8) break;
        if (kind == CLOSE) {
            float r = length(px - e.xy);
            float base = 36.0 + age * 250.0;
            if (abs(r - base) > 150.0) continue;
            float fade = swell(age, 0.08, 1.5);
            vec3 rgb = vec3(
                exp(-abs(r - (base - 9.0)) / 10.0),
                exp(-abs(r - base) / 10.0),
                exp(-abs(r - (base + 9.0)) / 10.0)
            );
            light += rgb * 0.48 * fade;
            continue;
        }
        vec4 rect = impulseRect(k);
        float d = rectDistance(px, rect, 12.0);
        if (d < -3.0) continue;
        if (kind == LAND) {
            float base = age * 330.0;
            if (abs(d - base) > 200.0) continue;
            float fade = exp(-age * 1.9) * e.w;
            vec3 rgb = vec3(
                exp(-abs(d - (base - 11.0)) / 14.0),
                exp(-abs(d - base) / 14.0),
                exp(-abs(d - (base + 11.0)) / 14.0)
            );
            light += rgb * 0.55 * fade;
        } else if (kind == OPEN) {
            if (age > 1.0) continue;
            float f = openingFront(d, min(age, 0.7));
            float fade = swell(age, 0.12, 1.0);
            vec3 rgb = vec3(
                glowLine(abs(f - 4.0), 1.6, vec2(0.3, 6.0)),
                glowLine(f, 1.6, vec2(0.3, 6.0)),
                glowLine(abs(f + 4.0), 1.6, vec2(0.3, 6.0))
            );
            light += rgb * 0.30 * fade;
        } else if (kind == FOCUS) {
            float w = focusWarmth(d, e);
            if (w <= 0.001) continue;
            float ang = clamp((px.x - rect.x) / max(rect.z, 1.0), 0.0, 1.0);
            light += mix(BEAM_WHITE, spectrum(ang), 0.7) * w * 0.38;
        }
    }
    return light * mix(1.0, 0.55, inside);
}

vec4 backdrop(vec2 px) {
    // Matte anodized optical breadboard with M6 mounting-hole grid (48px pitch).
    vec3 col = vec3(0.018, 0.022, 0.036);
    if (spread == 0.0) {
        vec2 cell = mod(px, 48.0) - 24.0;
        float hole = 1.0 - smoothstep(2.0, 3.3, length(cell));
        float bevel = smoothstep(2.2, 3.6, length(cell)) * (1.0 - smoothstep(3.6, 5.2, length(cell)));
        float topRim = clamp(-cell.y / max(length(cell), 1.0), 0.0, 1.0);
        col = mix(col, vec3(0.007, 0.009, 0.016), hole * 0.85);
        col += vec3(0.025, 0.030, 0.045) * bevel * (0.3 + 0.7 * topRim);
    }

    // Collimated white light shaft drifting slowly across the optical table.
    float beamAngle = 0.42 + 0.07 * sin(cycle(60.0) * TAU);
    vec2 beamDir = vec2(cos(beamAngle), sin(beamAngle));
    vec2 beamNorm = vec2(-beamDir.y, beamDir.x);
    vec2 anchor = resolution * vec2(0.34, 0.28) + vec2(sin(cycle(40.0) * TAU) * 80.0, cos(cycle(60.0) * TAU) * 50.0);
    if (focusAlpha > 0.0) {
        vec2 fMid = focused.xy + focused.zw * 0.5;
        anchor = mix(anchor, fMid, 0.35 * focusAlpha);
    }
    float distBeam = dot(px - anchor, beamNorm);
    float beamCore = exp(-pow(distBeam / 190.0, 2.0));
    float beamHalo = exp(-abs(distBeam) / 420.0);
    // Voice adds delicate optical diffraction fringes along the collimated beam.
    float fringe = 1.0 + voice * 0.35 * sin(distBeam * 0.22 - cycle(1.0) * TAU * 2.0);
    vec3 light = BEAM_WHITE * (beamCore * 0.11 + beamHalo * 0.04) * fringe;

    // Single pass over windows: each window casts a shadow + spectral dispersion fan!
    Seen seen = UNSEEN;
    float shadow = 0.0;
    float focusRounding = 12.0;
    vec3 caustic = vec3(0.0);

    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        if (w.i == focusedIndex) focusRounding = w.rounding;
        shadow = max(shadow, windowShadow(px, w, beamDir, 20.0 + 24.0 * w.lift, 34.0 + 26.0 * w.lift));

        if (w.d > -4.0 && w.d < 520.0) {
            vec2 center = w.rect.xy + w.rect.zw * 0.5;
            vec2 rel = px - center;
            float along = dot(rel, beamDir);
            float across = dot(rel, beamNorm);
            // How strongly the light beam illuminates this prism window.
            float lit = (0.45 + 0.55 * exp(-pow(dot(center - anchor, beamNorm) / 520.0, 2.0))) * w.alpha * (0.65 + 0.55 * w.lift);

            // Dispersed spectrum fan emerges along the exit edge of the window!
            if (along > -60.0 && w.d > -2.0) {
                float halfH = 0.5 * (abs(beamNorm.x) * w.rect.z + abs(beamNorm.y) * w.rect.w);
                float fanWidth = max(halfH * 0.95 + max(w.d, 0.0) * 0.42, 60.0);
                float specCoord = 0.5 + across / (fanWidth * 1.45);
                // Slight dispersion angle shift with window lift and breathing.
                specCoord += 0.05 * sin(cycle(20.0) * TAU + float(w.i));
                if (specCoord > 0.0 && specCoord < 1.0) {
                    float falloff = exp(-max(w.d, 0.0) / (155.0 + 70.0 * w.lift)) * smoothstep(-60.0, 90.0, along);
                    // Crisp caustic focus ridge near the prism exit.
                    float focusBand = 0.65 + 0.65 * exp(-pow((w.d - 42.0) / 48.0, 2.0));
                    caustic += spectrum(specCoord) * falloff * focusBand * lit * 0.42;
                }
            }

            // Moving a prism window trails a spectral comet wake!
            float spd = length(w.velocity);
            if (spd > 40.0 && w.d > 0.0 && w.d < 260.0) {
                float s = wakeStrength(w, 1300.0);
                vec2 vdir = w.velocity / spd;
                float dR = max(rectDistance(px + vdir * 12.0, ago(w, 0.11), w.rounding), 0.0);
                float dG = max(rectDistance(px,              ago(w, 0.11), w.rounding), 0.0);
                float dB = max(rectDistance(px - vdir * 12.0, ago(w, 0.11), w.rounding), 0.0);
                vec3 rgbWake = vec3(exp(-dR / 44.0), exp(-dG / 44.0), exp(-dB / 44.0));
                caustic += rgbWake * exp(-w.d / 120.0) * s * 0.45;
            }
        }
    }

    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    col *= (1.0 - 0.50 * shadow);

    // Focused prism crystal aura.
    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        if (fd > 0.0 && fd < 240.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.7) : 0.0;
            float breath = 0.5 + 0.5 * sin(cycle(10.0) * TAU);
            float t = clamp((px.x - focused.x) / max(focused.z, 1.0) * 0.8 + 0.1 + 0.08 * sin(cycle(30.0) * TAU), 0.05, 0.95);
            vec3 tint = mix(BEAM_WHITE, spectrum(t), 0.65);
            light += tint * exp(-fd / (34.0 + 12.0 * breath)) * (0.14 + 0.05 * breath + 0.30 * flare + 0.15 * voice) * focusAlpha;
        }
    }

    light += caustic * mix(1.0, 0.72, inside);
    if (impulseCount > 0) light += prismAnswers(px, inside);

    // Optical reflection streak across frosted glass panes.
    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += (SPEC_CYAN * 0.025 * exp(-(px.y - o.rect.y) / 150.0) + BEAM_WHITE * 0.024 * glassStreak(px, o.rect)) * o.alpha;
    }

    // Fine spectral line resting beneath the bar.
    float below;
    if (atBar(px, below)) {
        vec3 barTint = mix(BEAM_WHITE, spectrum(px.x / max(resolution.x, 1.0)), 0.55);
        light += barTint * glowLine(abs(below), 1.1, vec2(0.25, 5.0)) * 0.24;
    }

    col += (1.0 - col) * (1.0 - exp(-light * 1.3));
    float ug = spread > 0.0 ? 1.0 : inside;
    if (ug > 0.001) col = mix(col, underGlass(col), ug);
    return vec4(col, 1.0);
}

// Cut flint-glass bevel: true 3-channel RGB chromatic dispersion via worldAt().
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 24.0) return vec4(0.0);
    vec4 r = w.rect;
    vec2 n = edgeNormal(px, r, w.rounding);
    bool focus = w.i == focusedIndex;
    float side = glassSide(d, 9.0);
    // Distinct refractive index per wavelength!
    vec3 dispersed = vec3(
        worldAt(px - n * (4.0 + 5.0 * side)).r,
        worldAt(px - n * (6.5 + 6.5 * side)).g,
        worldAt(px - n * (9.5 + 8.0 * side)).b
    );
    float rim = 1.0 - smoothstep(0.45, 1.75, abs(d - 0.5));
    float specPos = clamp(around(px, r) * 1.4 - 0.2 + 0.1 * sin(cycle(30.0) * TAU), 0.05, 0.95);
    vec3 edgeLight = focus
        ? mix(BEAM_WHITE, spectrum(specPos), 0.72) * (0.95 + 0.25 * w.lift)
        : mix(vec3(0.22, 0.26, 0.38), vec3(0.42, 0.48, 0.62), clamp(-n.y, 0.0, 1.0));
    float halo = focus ? exp(-max(d, 0.0) / 10.0) * step(0.0, d) * (0.18 + 0.10 * w.lift + 0.24 * windowFlare(w.i, 0.7)) : 0.0;
    vec3 col = dispersed * 1.45 * side * 0.88 + edgeLight * rim + edgeLight * halo;
    float a = clamp(max(max(side * 0.88, rim), halo), 0.0, 1.0);
    return vec4(col, a);
}
