// omarchy-cinema contract 18
// Ferrofluid: a tray of heavy, viscous black magnetic fluid under a dark
// studio. Unlike water, ferrofluid does not ripple away: it heaves with inertia
// toward nearby windows, sloshes and smears sideways in viscous mounds when a
// window drags or resizes, spikes sharply on spring-weighted landing impacts,
// and slowly oozes back into a wet obsidian mirror when released. Every cone
// wears a crisp silver softbox streak and a cobalt strip reflection.

const vec3 SILVER   = vec3(0.90, 0.94, 1.00);
const vec3 COBALT   = vec3(0.22, 0.48, 1.00);
const vec3 ICE      = vec3(0.60, 0.79, 1.00);
const vec3 EMBER    = vec3(1.00, 0.56, 0.24);
const vec3 OBSIDIAN = vec3(0.014, 0.022, 0.044);
const vec3 LUMA     = vec3(0.2126, 0.7152, 0.0722);
const float CELL    = 32.0;
const float SPIKE   = 2.15;
const float FIELD   = 180.0;
const float CEILING = 0.30;
const vec2 KEY      = vec2(-0.55, -0.835);

float wave(float x) {
    float u = fract(x) * 2.0 - 1.0;
    return 4.0 * u * (abs(u) - 1.0);
}

vec3 underGlass(vec3 c) {
    float y = sqrt(dot(c * c, LUMA)), knee = CEILING * 0.55;
    if (y <= knee) return c;
    float t = (y - knee) / (CEILING - knee);
    return c * ((knee + (CEILING - knee) * t / (1.0 + t)) / y);
}

float ferroAnswers(vec2 px, inout vec3 glow) {
    float field = 0.0;
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        if (e.z > 2.0) break;
        float d = kind == CLOSE ? length(px - e.xy) - 40.0 : impulseDistance(px, k);
        if (d < -4.0) continue;
        d = max(d, 0.0);
        float env = 0.0;
        if (kind == LAND || kind == CLOSE) {
            env = max(1.0 - abs(d - e.z * (kind == LAND ? 340.0 : 260.0)) / 100.0, 0.0);
            env *= env * (kind == LAND ? max(1.0 - e.z * 0.55, 0.0) * e.w * 1.3 : swell(e.z, 0.08, 1.6));
            glow += mix(ICE, EMBER, kind == LAND ? 0.45 : 0.0) * env * env * 0.3;
        } else if (kind == OPEN) {
            float front = openingFront(d, min(e.z, 0.7));
            env = max(1.0 - front / 50.0, 0.0) * swell(e.z, 0.12, 1.05);
            glow += SILVER * env * env * env * 0.25;
        } else if (kind == FOCUS) {
            env = focusWarmth(d, e);
            glow += ICE * env * 0.25;
        }
        field += env;
    }
    return field;
}

// Persistent viscous magnetic fluid heightfield (RGBA16F at 1/4 res):
//   r = fluid mound elevation (0..2), g = vertical slosh velocity,
//   ba = lingering viscous shear direction left by moving/resizing windows.
vec4 stepField(vec2 px) {
    vec4 cur = fieldAt(px);
    float m = cur.r;
    float v = cur.g;
    vec2 shear = cur.ba * 0.965;

    // Surface tension smooths sharp spikes into glossy liquid mounds.
    float mL = fieldOffset(px, vec2(-1.0, 0.0)).r;
    float mR = fieldOffset(px, vec2(1.0, 0.0)).r;
    float mU = fieldOffset(px, vec2(0.0, -1.0)).r;
    float mD = fieldOffset(px, vec2(0.0, 1.0)).r;
    float lap = (mL + mR + mU + mD) - 4.0 * m;

    float target = 0.0, bridge = 0.0;
    vec2 advect = vec2(0.0);
    uint left = windowsAt(px);
    for (int i = 0; i < windowCount; i++) {
        if (i < 32 && (left & (1u << i)) == 0u) continue;
        Window w = window(px, i);
        float x = max(1.0 - max(w.d, -4.0 * w.d) / FIELD, 0.0);
        float pull = w.alpha * (0.55 + 0.45 * clamp(w.lift, 0.0, 1.2) + 0.65 * max(w.impact, 0.0)) * x * x;
        float speed = length(w.velocity);
        float sizing = length(w.sizeVelocity);
        if (speed > 30.0 && x > 0.01) {
            vec2 dir = w.velocity / speed;
            float s = min(speed / 1400.0, 1.0) * x * w.alpha;
            advect += dir * s * 1.4;
            shear += dir * s * 0.14;
            pull += s * 0.45;
        }
        if (sizing > 30.0 && x > 0.01) {
            pull += min(sizing / 1200.0, 1.0) * x * w.alpha * 0.40;
        }
        bridge += target * pull;
        target += pull;
    }
    target = target + 1.5 * bridge;

    if (focusAlpha < 1.0) {
        float r = length(px - resolution * 0.5 - orbit(60.0, 30.0)) / 460.0;
        float x = max(1.0 - r, 0.0);
        target += (1.0 - focusAlpha) * 1.6 * x * x;
    }
    if (voice > 0.005 && focusAlpha > 0.0) {
        float df = abs(rectDistance(px, focused, 8.0));
        target += voice * focusAlpha * 1.3 * max(1.0 - df / 160.0, 0.0);
    }

    // Semi-Lagrangian viscous drag: moving magnets pull existing mounds along.
    if (dot(advect, advect) > 1e-4) {
        vec4 pulled = fieldOffset(px, -advect);
        m = mix(m, pulled.r, 0.35);
    }

    // Heavy damped magnetic oscillator (viscous, no watery traveling ripples).
    float h = max(dt, 1.0 / 120.0);
    float accel = 42.0 * (target - m) + 28.0 * lap - 7.8 * v;
    v = clamp(v + accel * h, -6.0, 6.0);
    m = clamp(m + v * h, 0.0, 2.6);
    shear = clamp(shear, vec2(-1.0), vec2(1.0));
    return vec4(m, v, shear);
}

vec4 backdrop(vec2 px) {
    float instant = 0.0, bridge = 0.0, dFocus = FAR, edge = FAR;
    uint left = windowsAt(px);
    for (int i = 0; i < windowCount; i++) {
        if (i < 32 && (left & (1u << i)) == 0u) continue;
        Window w = window(px, i);
        float x = max(1.0 - max(w.d, -4.0 * w.d) / FIELD, 0.0);
        float pull = w.alpha * (0.58 + 0.42 * w.lift + 0.45 * max(w.impact, 0.0)) * x * x;
        if (dot(w.velocity, w.velocity) > 35.0 * 35.0 && w.d > 0.0) {
            float t = max(1.0 - max(rectDistance(px, ago(w, 0.16), w.rounding), 0.0) / 120.0, 0.0);
            pull += t * t * wakeStrength(w, 1300.0) * (1.0 - smoothstep(0.0, FIELD, w.d));
        }
        bridge += instant * pull;
        instant += pull;
        edge = min(edge, abs(w.d));
        if (i == focusedIndex) dFocus = w.d;
    }
    instant = (instant + 1.6 * bridge) * (0.84 + 0.16 * wave(edge / 125.0 + cycle(4.0)));

    if (focusAlpha < 1.0) {
        float r = length(px - resolution * 0.5 - orbit(60.0, 30.0)) / 460.0;
        float x = max(1.0 - r, 0.0);
        instant += (1.0 - focusAlpha) * 1.7 * x * x * (0.88 + 0.12 * wave(r * 1.9 - cycle(6.0)));
    }
    if (voice > 0.005 && focusAlpha > 0.0) instant += voice * focusAlpha * 1.4 * max(1.0 - abs(dFocus) / 160.0, 0.0);
    vec3 light = vec3(0.0);
    if (impulseCount > 0) instant += ferroAnswers(px, light);

    // Blend live viscous physics heightfield with instantaneous field so moving
    // windows leave heavy sloshing crests and trailing spikes with real inertia.
    vec4 sim = fieldAt(px);
    float liveM = sim.r;
    float slosh = abs(sim.g);
    vec2 shear = sim.ba;
    vec2 moundGrad = vec2(
        fieldOffset(px, vec2(1.0, 0.0)).r - fieldOffset(px, vec2(-1.0, 0.0)).r,
        fieldOffset(px, vec2(0.0, 1.0)).r - fieldOffset(px, vec2(0.0, -1.0)).r
    );
    float field = fieldSize.x > 0.0 ? max(instant * 0.42 + liveM * 0.78, instant * 0.65) : instant;

    // Tray swell + viscous mound curvature + workspace parallax on studio lights.
    vec2 trayPx = px - parallax * 0.14;
    vec2 slope = vec2(wave(dot(trayPx, vec2(3.3e-4, 2.0e-4)) + cycle(60.0)), wave(dot(trayPx, vec2(-1.7e-4, 4.3e-4)) - cycle(30.0))) * 0.08
        + (trayPx / resolution - 0.5) * vec2(0.10, 0.07)
        - moundGrad * 0.65;
    vec2 pull = vec2(dFdx(field) * dFdx(px.x), dFdy(field) * dFdy(px.y));
    float pixel2 = dFdx(px.x) * dFdx(px.x);

    // Overhead studio softbox shifts subtly with workspace parallax.
    vec2 uv = (px - parallax * 0.24) / resolution;
    float studioSheen = exp(-dot((uv - vec2(0.36, 0.26)) * vec2(1.1, 1.5), (uv - vec2(0.36, 0.26)) * vec2(1.1, 1.5)) * 2.4);
    vec3 col = OBSIDIAN * (1.2 + 4.8 * clamp(0.55 - 6.0 * dot(slope, KEY), 0.0, 1.0)) + COBALT * studioSheen * 0.055;

    float amp = smoothstep(0.10, 0.85, field) * (spread > 0.0 ? 0.55 : 1.0);
    if (amp > 0.0) {
        // Spikes lean toward both magnetic gradient and persistent drag shear.
        vec2 leanDir = pull * (0.13 * amp * inversesqrt(max(dot(pull, pull), 1.44e-4 * pixel2 * pixel2))) - shear * 0.14;
        vec2 q = hexOffset(px / CELL) + leanDir;
        float r2 = 4.0 * dot(q, q) + 0.0064, ir = inversesqrt(r2);
        float base = 0.28 + amp * (0.72 + 0.2 * amp);
        slope -= q * (amp * SPIKE * 2.0 * ir * (1.0 - smoothstep(0.28 * base, base, r2)));
        float s2 = dot(slope, slope);
        float az = -dot(slope, KEY) * inversesqrt(max(s2, 1e-8));
        float aa = max(0.025, 0.65 * max(spread, 0.8) * ir / CELL);
        float keyCore = clamp((az - 0.945) / aa, 0.0, 1.0) * smoothstep(0.01, 0.04, s2);
        float keyBroad = smoothstep(0.68, 0.96, az) * smoothstep(0.015, 0.08, s2);
        float rim = smoothstep(0.76, 0.96, -az) * smoothstep(0.03, 0.12, s2);
        float body = max(az, 0.0);
        body *= body;
        float flank = min(s2 * 4.5, 1.0);
        // High-energy magnetic slosh warms the chrome rim faintly toward ember.
        vec3 rimCol = mix(mix(COBALT, ICE, 0.35), EMBER, clamp(slosh * 0.35, 0.0, 0.45));
        col = OBSIDIAN * (1.2 + 5.0 * clamp(0.55 - 6.0 * dot(slope, KEY) / (1.0 + s2), 0.0, 1.0))
            + (COBALT * 0.16 + ICE * 0.24 * body) * flank
            + SILVER * (keyCore * (0.85 + 0.35 * min(s2, 1.0)) + keyBroad * 0.34)
            + rimCol * rim * 0.78;
    }

    if (dFocus > 0.0 && dFocus < 110.0) {
        float x = 1.0 - dFocus / 110.0;
        light += mix(COBALT, ICE, 0.55) * x * x * focusAlpha * (0.20 + 0.06 * sin(cycle(10.0) * TAU) + 0.20 * voice + 0.35 * windowFlare(focusedIndex, 0.7));
    }
    float below;
    if (atBar(px, below)) light += SILVER * glowLine(abs(below), 1.1) * 0.22;

    col += light * (1.0 - col);
    return vec4(spread > 0.0 ? underGlass(col) : col, 1.0);
}

vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 22.0) return vec4(0.0);
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    bool focus = w.i == focusedIndex;
    float side = glassSide(d, 7.5);
    vec3 behind = worldAt(px - n * (5.5 + 6.5 * side)).rgb;
    float rim = 1.0 - smoothstep(0.4, 1.7, abs(d - 0.5));
    float keyLit = max(dot(n, KEY), 0.0);
    float stripLit = max(-dot(n, KEY), 0.0);
    keyLit *= keyLit * keyLit;
    stripLit *= stripLit;
    float flare = focus ? windowFlare(w.i, 0.7) : 0.0;
    float surge = clamp(abs(w.impact), 0.0, 1.0);
    vec3 metal = focus
        ? mix(ICE * 0.7, SILVER * 1.15, keyLit) + COBALT * stripLit * (0.5 + 0.6 * flare)
        : mix(vec3(0.18, 0.22, 0.31), vec3(0.50, 0.57, 0.70), keyLit);
    metal += EMBER * surge * 0.45;
    float halo = focus ? exp(-max(d, 0.0) / 9.0) * step(0.0, d) * (0.16 + 0.14 * w.lift + 0.22 * flare + 0.22 * surge) : surge * exp(-max(d, 0.0) / 8.0) * step(0.0, d) * 0.25;
    vec3 col = behind * 1.3 * side * 0.8 + metal * rim * (0.85 + 0.35 * keyLit) + mix(COBALT, EMBER, surge * 0.4) * halo;
    float a = clamp(max(max(side * 0.8, rim), halo), 0.0, 1.0);
    return vec4(col, a);
}
