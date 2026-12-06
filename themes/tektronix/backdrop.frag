// omarchy-cinema contract 17
// Tektronix: authentic P31 green phosphor CRT oscilloscope with an illuminated
// 10x8 graticule, live voice-modulated dual-channel waveform, amber trigger
// sweeps on window impulses, electron-beam deflection on window motion, and a
// live decoded serial logic-analyzer bus along the bottom division whose
// digital square-wave bits come directly from the running agents' text feed.

const vec3 P31      = vec3(0.22, 1.00, 0.53);
const vec3 P31_HOT  = vec3(0.76, 1.00, 0.85);
const vec3 AMBER    = vec3(1.00, 0.72, 0.30);
const vec3 GRAT     = vec3(0.11, 0.42, 0.24);
const vec3 LUMA     = vec3(0.2126, 0.7152, 0.0722);
const float CEILING = 0.085;

vec3 underGlass(vec3 c) {
    vec3 l = pow(max(c, 0.0), vec3(2.2));
    float y = max(dot(l, LUMA), 1e-6), knee = CEILING * 0.48;
    float held = y < knee ? y : knee + (CEILING - knee) * (1.0 - exp((knee - y) / (CEILING - knee)));
    l = max(mix(vec3(y), l, 1.2), 0.0) * (held / y);
    return pow(l, vec3(1.0 / 2.2));
}

// Impulses fire amber CRT trigger sweeps and phosphor ring flashes.
vec3 tekAnswers(vec2 px, float inside) {
    vec3 light = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.6) break;
        if (kind == CLOSE) {
            float front = closingFront(px, e);
            if (front > 90.0) continue;
            float fade = swell(age, 0.06, 1.2);
            light += AMBER * glowLine(front, 1.8, vec2(0.35, 6.0)) * 0.35 * fade;
            continue;
        }
        vec4 rect = impulseRect(k);
        float d = rectDistance(px, rect, 6.0);
        if (kind == LAND) {
            // Horizontal amber oscilloscope trigger sweep across the full screen!
            float sweepX = age * resolution.x * 1.4;
            float dx = px.x - sweepX;
            if (dx < 8.0 && dx > -280.0) {
                float tail = exp(dx / 95.0) * smoothstep(8.0, 0.0, dx) * exp(-age * 2.2) * e.w;
                light += AMBER * tail * 0.28;
            }
            if (d >= -2.0 && abs(d - age * 300.0) < 120.0) {
                float fade = exp(-age * 2.2) * e.w;
                light += P31 * glowLine(abs(d - age * 300.0), 1.8, vec2(0.3, 5.0)) * 0.38 * fade;
            }
        } else if (kind == OPEN) {
            if (age > 0.95 || d < -2.0) continue;
            float f = openingFront(d, min(age, 0.65));
            light += P31 * glowLine(f, 1.8, vec2(0.35, 6.0)) * 0.32 * swell(age, 0.1, 0.9);
        } else if (kind == FOCUS) {
            float w = focusWarmth(max(d, 0.0), e);
            if (w <= 0.001) continue;
            light += AMBER * w * 0.35;
        }
    }
    return light * mix(1.0, 0.55, inside);
}

vec4 backdrop(vec2 px) {
    vec2 uv = px / max(resolution, vec2(1.0));
    // Subtle dark phosphor tube vignette.
    float vig = 1.0 - 0.35 * dot(uv - 0.5, uv - 0.5) * 3.0;
    vec3 col = vec3(0.010, 0.026, 0.017) * max(vig, 0.45);
    vec3 light = vec3(0.0);

    // Authentic Tektronix 10x8 illuminated oscilloscope graticule.
    vec2 divSize = resolution / vec2(10.0, 8.0);
    vec2 gDist = abs(fract(px / divSize + 0.5) - 0.5) * divSize;
    float majorGrid = max(1.0 - smoothstep(0.0, 1.1 + spread * 0.5, gDist.x),
                          1.0 - smoothstep(0.0, 1.1 + spread * 0.5, gDist.y));
    light += GRAT * majorGrid * 0.24 / (1.0 + spread * 0.7);

    // Center-axis 0.2-division sub-ticks (classic Tektronix crosshair).
    if (spread == 0.0) {
        vec2 mid = resolution * 0.5;
        vec2 subSize = divSize * 0.2;
        float subX = 1.0 - smoothstep(0.0, 1.0, abs(fract(px.x / subSize.x + 0.5) - 0.5) * subSize.x);
        float subY = 1.0 - smoothstep(0.0, 1.0, abs(fract(px.y / subSize.y + 0.5) - 0.5) * subSize.y);
        float onH = step(abs(px.y - mid.y), 5.5) * subX;
        float onV = step(abs(px.x - mid.x), 5.5) * subY;
        light += P31 * max(onH, onV) * 0.22;
    }

    // Single pass over windows: shadow + electron-beam deflection wake.
    Seen seen = UNSEEN;
    float shadow = 0.0;
    float focusRounding = 6.0;
    vec2 beamKick = vec2(0.0);

    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        if (w.i == focusedIndex) focusRounding = w.rounding;
        shadow = max(shadow, windowShadow(px, w, vec2(0.0, 1.0), 14.0 + 18.0 * w.lift, 26.0 + 22.0 * w.lift));
        float spd = length(w.velocity);
        if (spd > 35.0 && w.d > 0.0 && w.d < 260.0) {
            float s = wakeStrength(w, 1200.0);
            float wDist = max(rectDistance(px, ago(w, 0.12), w.rounding), 0.0);
            float wake = exp(-wDist / 48.0) * exp(-w.d / 110.0) * s;
            light += mix(P31, AMBER, 0.4) * wake * 0.32;
            beamKick += w.velocity * 0.012 * wake;
        }
    }

    // Channel 1 (P31 phosphor green): live voice-modulated oscilloscope waveform!
    float midY = resolution.y * 0.5;
    float xPhase = uv.x * TAU * 3.0 - cycle(6.0) * TAU * 2.0;
    float amp = (28.0 + 150.0 * voice + clamp(length(focusVelocity()) * 0.04, 0.0, 60.0));
    float wave1 = sin(xPhase) * 0.65
                + sin(xPhase * 2.0 + cycle(3.0) * TAU) * (0.22 + 0.35 * voice)
                + sin(xPhase * 5.0 - cycle(1.0) * TAU * 2.0) * (0.06 + 0.28 * voice);
    float y1 = midY + wave1 * amp + beamKick.y * 4.0;
    float d1 = abs(px.y - y1);
    float trace1 = glowLine(d1, 1.6 + spread * 0.8, vec2(0.45, 7.0)) / (1.0 + spread * 0.7);
    // Hot phosphor core + P31 bloom.
    light += mix(P31, P31_HOT, exp(-d1 / 1.8)) * trace1 * (0.42 + 0.45 * voice);

    // Channel 2 (vintage amber): harmonic reference / trigger envelope.
    float wave2 = cos(uv.x * TAU * 2.0 + cycle(10.0) * TAU) * (18.0 + 55.0 * voice);
    float y2 = midY - divSize.y * 1.5 + wave2;
    float d2 = abs(px.y - y2);
    float trace2 = glowLine(d2, 1.3 + spread * 0.8, vec2(0.32, 6.0)) / (1.0 + spread * 0.7);
    light += AMBER * trace2 * (0.22 + 0.25 * voice);

    // Bottom graticule division: live decoded agent serial logic-analyzer bus!
    // Draws real binary square-wave bits from feedChar() above the decoded ASCII glyphs.
    float busTop = resolution.y - 54.0;
    if (spread == 0.0 && feedCount > 0 && px.y >= busTop - 4.0 && px.y <= resolution.y - 8.0) {
        float charW = 12.0;
        int totalCols = max(1, int(ceil(resolution.x / charW)));
        int scroll = int(floor(cycle(30.0) * 60.0));
        int colIdx = int(floor(px.x / charW));
        // feedChar(0) is newest, so map left-to-right columns descending toward 0.
        int charIdx = max(0, totalCols - 1 - colIdx) + scroll;
        int code = feedChar(charIdx);
        // Top 18px of strip: 4-bit digital square-wave logic trace driven by the char's bits!
        if (px.y >= busTop && px.y <= busTop + 18.0) {
            float localX = fract(px.x / charW);
            int bitPos = int(floor(localX * 4.0));
            int bitVal = (code >> bitPos) & 1;
            int prevBit = bitPos > 0 ? ((code >> (bitPos - 1)) & 1) : ((feedChar(charIdx + 1) >> 3) & 1);
            float levelY = busTop + (bitVal == 1 ? 3.0 : 14.0);
            float hWave = 1.0 - smoothstep(0.0, 1.2, abs(px.y - levelY));
            float edgeX = fract(localX * 4.0);
            float vEdge = (bitVal != prevBit && edgeX < 0.18 && px.y >= busTop + 3.0 && px.y <= busTop + 14.0) ? 1.0 : 0.0;
            light += P31 * max(hWave, vEdge) * 0.42;
        }
        // Bottom 18px of strip: decoded monospace ASCII characters from the live agent stream.
        if (px.y >= busTop + 22.0 && px.y <= busTop + 40.0 && code > 32) {
            vec2 gUv = vec2(fract(px.x / charW), (px.y - (busTop + 22.0)) / 18.0);
            float cov = glyph(code, gUv);
            light += mix(P31, AMBER, step(float(colIdx % 8), 0.5)) * cov * 0.55;
        }
    }

    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    col *= (1.0 - 0.5 * shadow);

    // Focused window CRT phosphor halo.
    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        if (fd > 0.0 && fd < 220.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.7) : 0.0;
            float breath = 0.5 + 0.5 * sin(cycle(8.0) * TAU);
            vec3 tint = mix(P31, AMBER, clamp(flare * 0.7, 0.0, 1.0));
            light += tint * exp(-fd / (32.0 + 10.0 * breath)) * (0.14 + 0.05 * breath + 0.30 * flare + 0.16 * voice) * focusAlpha;
        }
    }

    if (impulseCount > 0) light += tekAnswers(px, inside);

    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += (P31 * 0.025 * exp(-(px.y - o.rect.y) / 150.0) + P31_HOT * 0.015 * glassStreak(px, o.rect)) * o.alpha;
    }

    float below;
    if (atBar(px, below)) {
        light += P31 * glowLine(abs(below), 1.1, vec2(0.25, 5.0)) * 0.26;
    }

    // Subtle CRT phosphor scanlines on full-res exposed screen.
    if (spread == 0.0) {
        light *= 0.95 + 0.05 * sin(px.y * 3.14159);
    }

    col += (1.0 - col) * (1.0 - exp(-light * 1.25));
    float ug = spread > 0.0 ? 1.0 : inside;
    if (ug > 0.001) col = mix(col, underGlass(col), ug);
    return vec4(col, 1.0);
}

// Recessed Tektronix instrument bezel with calibration ticks & corner trigger LED.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 22.0) return vec4(0.0);
    vec4 r = w.rect;
    vec2 n = edgeNormal(px, r, w.rounding);
    bool focus = w.i == focusedIndex;
    float side = glassSide(d, 6.0);
    vec3 behind = worldAt(px - n * (4.5 + 5.0 * side)).rgb;
    float rim = 1.0 - smoothstep(0.45, 1.7, abs(d - 0.5));
    float flare = focus ? windowFlare(w.i, 0.7) : 0.0;
    vec3 edgeTint = focus ? mix(P31, AMBER, clamp(flare * 0.8, 0.0, 1.0)) : vec3(0.14, 0.36, 0.24);
    float halo = focus ? exp(-max(d, 0.0) / 9.0) * step(0.0, d) * (0.18 + 0.12 * w.lift + 0.22 * flare) : 0.0;

    // Tiny glowing channel status LED near top-left outside edge of each window.
    vec2 ledPos = vec2(r.x + 14.0, r.y - 6.0);
    float dLed = length(px - ledPos);
    float led = (1.0 - smoothstep(1.8, 3.0, dLed)) + 0.35 * exp(-dLed / 5.5);
    vec3 ledCol = focus ? (flare > 0.1 ? AMBER : P31_HOT) : GRAT;

    vec3 col = behind * 1.25 * side * 0.72 + edgeTint * rim + edgeTint * halo + ledCol * led * (focus ? 0.95 : 0.35);
    float a = clamp(max(max(side * 0.72, rim), max(halo, led * (focus ? 0.95 : 0.35))), 0.0, 1.0);
    return vec4(col, a);
}
