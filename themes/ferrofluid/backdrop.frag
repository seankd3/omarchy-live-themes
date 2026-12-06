// omarchy-cinema contract 17
// Ferrofluid: matte obsidian liquid metal held in a machined tray. Every
// window acts as a neodymium magnet: ridges and spikes surge toward each
// window's edge and bridge the gaps between adjacent windows. Dragging a
// window shears a glossy metallic wake; landing sends a heavy damped mercury
// shockwave across the tray; speaking drives standing cymatic spikes around
// the focused pane. Each window's frame wears a liquid-chrome meniscus that
// bends the dark studio reflection through its rounded bevel.

const vec3 CHROME   = vec3(0.76, 0.85, 0.98);
const vec3 ICE      = vec3(0.55, 0.74, 1.00);
const vec3 TUNGSTEN = vec3(1.00, 0.62, 0.28);
const vec3 OIL_TEAL = vec3(0.24, 0.48, 0.62);
const vec3 OIL_VIO  = vec3(0.46, 0.34, 0.64);
const vec3 LUMA     = vec3(0.2126, 0.7152, 0.0722);
const float CEILING = 0.085;

// Cap linear luminance under glass while keeping chrome-blue hue alive.
vec3 underGlass(vec3 c) {
    vec3 l = pow(max(c, 0.0), vec3(2.2));
    float y = max(dot(l, LUMA), 1e-6), knee = CEILING * 0.48;
    float held = y < knee ? y : knee + (CEILING - knee) * (1.0 - exp((knee - y) / (CEILING - knee)));
    l = max(mix(vec3(y), l, 1.15), 0.0) * (held / y);
    return pow(l, vec3(1.0 / 2.2));
}

// Smooth 2D value noise with analytical gradient (value, d/dx, d/dy).
vec3 noiseGrad(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    vec2 du = 6.0 * f * (1.0 - f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    float k0 = a, k1 = b - a, k2 = c - a, k3 = a - b - c + d;
    return vec3(k0 + k1 * u.x + k2 * u.y + k3 * u.x * u.y,
                du.x * (k1 + k3 * u.y),
                du.y * (k2 + k3 * u.x));
}

// Impulses deform the liquid-metal surface normal and add subtle induction
// warmth on LAND/OPEN/CLOSE/FOCUS.
vec3 ferroAnswers(vec2 px, inout vec2 slope, inout float height) {
    vec3 glow = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 2.0) break;
        if (kind == CLOSE) {
            float r = length(px - e.xy);
            float front = r - 35.0 - age * 260.0;
            if (abs(front) > 160.0) continue;
            vec2 dir = (px - e.xy) / max(r, 1.0);
            float env = exp(-abs(front) / 48.0) * swell(age, 0.08, 1.6);
            float w = sin(front * 0.14);
            height += w * env * 0.9;
            slope += dir * cos(front * 0.14) * env * 1.15;
            glow += mix(CHROME, TUNGSTEN, 0.45) * exp(-abs(front) / 14.0) * env * 0.35;
            continue;
        }
        vec4 rect = impulseRect(k);
        float d = rectDistance(px, rect, 16.0);
        if (d < -4.0) continue;
        vec2 n = edgeNormal(px, rect, 16.0);
        if (kind == LAND) {
            float front = d - age * 340.0;
            if (abs(front) > 220.0) continue;
            float env = exp(-abs(front) / 65.0) * exp(-age * 1.9) * e.w;
            float wave = sin(front * 0.11);
            height += wave * env * 1.2;
            slope += n * cos(front * 0.11) * env * 1.5;
            glow += mix(ICE, TUNGSTEN, 0.35) * exp(-abs(front) / 18.0) * env * 0.45;
        } else if (kind == OPEN) {
            if (age > 1.1) continue;
            float front = openingFront(d, min(age, 0.7));
            float env = swell(age, 0.12, 1.05);
            slope += n * exp(-front / 16.0) * sin(front * 0.25) * env * 0.9;
            glow += CHROME * glowLine(front, 1.8, vec2(0.35, 6.0)) * 0.28 * env;
        } else if (kind == FOCUS) {
            float warm = focusWarmth(d, e);
            if (warm <= 0.001) continue;
            slope += n * warm * 0.65;
            glow += mix(ICE, TUNGSTEN, 0.3) * warm * 0.38;
        }
    }
    return glow;
}

vec4 backdrop(vec2 px) {
    // Base slow obsidian fluid swell (two octaves of analytical gradient noise).
    vec2 drift1 = orbit(60.0, 1.4);
    vec2 drift2 = orbit(30.0, 1.1);
    vec3 n1 = noiseGrad(px * 0.0042 + drift1);
    vec3 n2 = noiseGrad(px * 0.0115 - drift2 + vec2(7.3, 3.1));
    float height = n1.x * 0.55 + n2.x * 0.25;
    vec2 slope = n1.yz * 0.55 + n2.yz * 0.42;

    // Single pass over windows: each window is a neodymium pole.
    Seen seen = UNSEEN;
    float magSum = 0.0;
    float bridge = 0.0;
    float shadow = 0.0;
    float focusRounding = 16.0;
    vec2 magSlope = vec2(0.0);
    vec2 wakeSlope = vec2(0.0);
    float wakeGlow = 0.0;

    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        if (w.i == focusedIndex) focusRounding = w.rounding;
        shadow = max(shadow, windowShadow(px, w, vec2(0.25, 1.0), 16.0 + 22.0 * w.lift, 26.0 + 24.0 * w.lift));

        if (w.d > -4.0 && w.d < 360.0) {
            float strength = w.alpha * (0.75 + 0.55 * w.lift);
            float pull = exp(-max(w.d, 0.0) / (72.0 + 28.0 * w.lift)) * strength;
            // Magnetic bridging peaks where two windows' fields overlap in a gap.
            bridge += magSum * pull;
            magSum += pull;

            vec2 n = edgeNormal(px, w.rect, w.rounding);
            vec2 t = vec2(-n.y, n.x);
            // Tangential coordinate along the window's edge drives sculptural ferrofluid spikes.
            float perim = around(px, w.rect) * 2.0 * (w.rect.z + w.rect.w);
            float ridgeFreq = 0.095;
            float phase = cycle(20.0) * TAU * (w.i == focusedIndex ? 1.0 : -1.0);
            float spikeEnv = exp(-max(w.d, 0.0) / (54.0 + 22.0 * w.lift)) * smoothstep(-2.0, 5.0, w.d) * strength;
            // Organic concentric magnetic ridges + Rosensweig instability spikes.
            float warpD = w.d + (n1.x - 0.5) * 18.0;
            float radialWave = sin(warpD * 0.14 - cycle(12.0) * TAU);
            float radialCos  = cos(warpD * 0.14 - cycle(12.0) * TAU);
            float thorn      = sin(perim * ridgeFreq + phase + n1.x * 2.8);
            float thornCos   = cos(perim * ridgeFreq + phase + n1.x * 2.8);

            float ridgeAmp = (0.55 + 0.45 * thorn) * spikeEnv;
            height += (0.5 + 0.5 * radialWave) * ridgeAmp * 0.95;
            magSlope += n * (radialCos * 0.95 - 0.50) * ridgeAmp;
            magSlope += t * thornCos * spikeEnv * 0.62;
        }

        // Moving window shears liquid metal into a glossy trailing wake.
        float spd = length(w.velocity);
        if (spd > 35.0 && w.d > 0.0 && w.d < 260.0) {
            float s = wakeStrength(w, 1300.0);
            float wDist = max(rectDistance(px, ago(w, 0.14), w.rounding), 0.0);
            float wake = exp(-wDist / 52.0) * exp(-w.d / 110.0) * s;
            vec2 vdir = w.velocity / spd;
            vec2 vperp = vec2(-vdir.y, vdir.x);
            float ripples = sin(dot(px, vdir) * 0.18 - cycle(2.0) * TAU);
            wakeSlope += (vperp * ripples * 1.1 - vdir * 0.7) * wake;
            wakeGlow += wake * (0.4 + 0.6 * abs(ripples));
        }
    }

    // Interlocking filament spikes in the narrow channel between adjacent windows.
    float gapMask = smoothstep(0.06, 0.45, bridge);
    if (gapMask > 0.001) {
        float fil = sin(px.y * 0.26 + sin(px.x * 0.09 + cycle(15.0) * TAU) * 2.2);
        float filCos = cos(px.y * 0.26 + sin(px.x * 0.09 + cycle(15.0) * TAU) * 2.2);
        height += gapMask * (0.5 + 0.5 * fil) * 1.1;
        magSlope += vec2(0.35, 1.0) * filCos * gapMask * 1.25;
    }

    // Voice drives standing cymatic ferrofluid spikes around the focused window.
    if (voice > 0.005 && focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        if (fd > 0.0 && fd < 260.0) {
            vec2 fn = edgeNormal(px, focused, focusRounding);
            float ring = sin(fd * 0.28 - cycle(1.0) * TAU * 2.0);
            float ringCos = cos(fd * 0.28 - cycle(1.0) * TAU * 2.0);
            float vEnv = exp(-fd / 95.0) * voice * focusAlpha;
            height += ring * vEnv * 1.2;
            magSlope += fn * ringCos * vEnv * 1.6;
        }
    }

    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    // Dampen high-frequency spikes slightly behind glass so frost stays velvety.
    float surfaceGain = mix(1.0, 0.35, max(inside, spread > 0.0 ? 0.6 : 0.0));
    slope += (magSlope + wakeSlope) * surfaceGain;

    vec3 impulseGlow = impulseCount > 0 ? ferroAnswers(px, slope, height) : vec3(0.0);

    // 3D normal & physically inspired studio lighting on glossy black ferrofluid.
    vec3 N = normalize(vec3(-slope.x * 1.65, -slope.y * 1.65, 1.0));
    vec3 V = vec3(0.0, 0.0, 1.0);

    // Overhead cool softbox key light (slowly breathing).
    vec2 keyDrift = orbit(40.0, 0.14);
    vec3 L1 = normalize(vec3(-0.35 + keyDrift.x, -0.62 + keyDrift.y, 0.70));
    vec3 H1 = normalize(L1 + V);
    float spec1 = pow(max(dot(N, H1), 0.0), 42.0);
    float broad1 = pow(max(dot(N, H1), 0.0), 8.0);

    // Opposite warm tungsten rim light for sculptural depth.
    vec3 L2 = normalize(vec3(0.58, 0.42, 0.55));
    vec3 H2 = normalize(L2 + V);
    float spec2 = pow(max(dot(N, H2), 0.0), 28.0);

    // Grazing Fresnel & subtle hydrocarbon oil-film iridescence on spike crests.
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
    vec3 irid = mix(OIL_TEAL, OIL_VIO, 0.5 + 0.5 * sin(height * 3.4 + N.x * 2.5));

    // Base obsidian metal + brushed micro-grain in the machined tray.
    float brush = 0.96 + 0.04 * sin(px.x * 0.4 + n2.x * 3.0);
    vec3 col = vec3(0.018, 0.022, 0.032) * brush;
    col += vec3(0.035, 0.048, 0.072) * broad1;
    col += CHROME * spec1 * (0.62 + 0.35 * gapMask);
    col += TUNGSTEN * spec2 * (0.24 + 0.25 * voice);
    col += irid * fresnel * (0.48 + 0.35 * magSum);

    // Deep liquid shadow cast under floating windows.
    col *= (1.0 - 0.52 * shadow);

    // Focused window magnetic halo & induction sheen.
    vec3 light = vec3(0.0);
    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        if (fd > 0.0 && fd < 240.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.7) : 0.0;
            float breath = 0.5 + 0.5 * sin(cycle(10.0) * TAU);
            float high = clamp((focused.y + focused.w - px.y) / max(focused.w, 1.0), 0.0, 1.0);
            vec3 tint = mix(ICE, CHROME, 0.35 + 0.45 * high);
            light += tint * exp(-fd / (34.0 + 12.0 * breath)) * (0.14 + 0.05 * breath + 0.32 * flare + 0.18 * voice) * focusAlpha;
        }
    }
    light += CHROME * min(wakeGlow, 1.0) * 0.35 * (1.0 - inside);
    light += impulseGlow * mix(1.0, 0.5, inside);

    // Subtle glass sheen inside windows so frosted panels feel like dark sapphire.
    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += (CHROME * 0.028 * exp(-(px.y - o.rect.y) / 150.0) + vec3(0.022) * glassStreak(px, o.rect)) * o.alpha;
    }

    // Machined metallic hairline under the top bar.
    float below;
    if (atBar(px, below)) {
        light += CHROME * glowLine(abs(below), 1.1, vec2(0.25, 5.0)) * 0.24;
    }

    col += (1.0 - col) * (1.0 - exp(-light * 1.25));
    float ug = spread > 0.0 ? 1.0 : inside;
    if (ug > 0.001) col = mix(col, underGlass(col), ug);
    return vec4(col, 1.0);
}

// Liquid-chrome meniscus climbing each window's rounded bevel.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 22.0) return vec4(0.0);
    vec4 r = w.rect;
    vec2 n = edgeNormal(px, r, w.rounding);
    bool focus = w.i == focusedIndex;
    float side = glassSide(d, 7.5);
    vec3 behind = worldAt(px - n * (5.5 + 6.5 * side)).rgb;
    float rim = 1.0 - smoothstep(0.4, 1.7, abs(d - 0.5));
    // Anisotropic chrome specular highlight around the rounded rim.
    float aniso = pow(max(dot(n, normalize(vec2(-0.55, -0.83))), 0.0), 3.0);
    float opp   = pow(max(dot(n, normalize(vec2(0.65, 0.76))), 0.0), 4.0);
    float flare = focus ? windowFlare(w.i, 0.7) : 0.0;
    vec3 metal = focus
        ? mix(ICE * 0.75, CHROME * 1.15, aniso) + TUNGSTEN * opp * (0.35 + 0.5 * flare)
        : mix(vec3(0.20, 0.25, 0.34), vec3(0.48, 0.56, 0.70), aniso);
    float halo = focus ? exp(-max(d, 0.0) / 9.0) * step(0.0, d) * (0.18 + 0.12 * w.lift + 0.22 * flare) : 0.0;
    vec3 col = behind * 1.35 * side * 0.8 + metal * rim * (0.85 + 0.35 * aniso) + ICE * halo;
    float a = clamp(max(max(side * 0.8, rim), halo), 0.0, 1.0);
    return vec4(col, a);
}
