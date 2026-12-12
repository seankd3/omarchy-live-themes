// omarchy-cinema contract 19
// Tektronix: a graticule and P31 phosphor with a live digital timing bus.
const vec3 P31 = vec3(0.18, 0.98, 0.58);
const vec3 HOT = vec3(0.80, 1.0, 0.90);
const vec3 AMBER = vec3(1.0, 0.70, 0.30);
const vec3 GRAT = vec3(0.14, 0.44, 0.32);
const vec3 CRT_TINT = vec3(0.018, 0.058, 0.044);
const float CELL = 16.0;

float band(float d, float width) {
    return max(1.0 - abs(d) / width, 0.0);
}

float square(float x) {
    return x * x;
}

float trace(float d, float width, float halo) {
    return smoothstep(0.0, width, width - d) + 0.24 * square(band(d, halo));
}

float graticule(vec2 p, vec2 uv, float aa) {
    const vec2 divisions = vec2(10.0, 8.0);
    const float width = 0.975;
    vec2 pitch = resolution * (width / divisions);
    vec2 phase = uv * (divisions / width);
    vec2 gap = abs(fract(phase + 0.5) - 0.5) * pitch;
    float grid = 0.52 * band(min(gap.x, gap.y), aa + 0.85);
    float axis = min(abs(p.x), abs(p.y));
    if (axis < 6.0 + aa) {
        float across = abs(p.x) < abs(p.y) ? phase.y : phase.x;
        float tickPitch = abs(p.x) < abs(p.y) ? pitch.y : pitch.x;
        float tick = abs(fract(across * 5.0 + 0.5) - 0.5) * (tickPitch * 0.2);
        grid += 0.56 * band(axis, aa + 0.80);
        grid += 0.92 * band(tick, aa + 0.70) * band(axis, 5.5 + aa);
    }
    return grid;
}

vec3 waveform(float x, float y, float kick, float aa, float amp) {
    vec3 light = vec3(0.0);
    // The same harmonics give the vertical position and sweep velocity.
    float fromCenter = y - kick;
    if (abs(fromCenter) < amp * 1.05 + 34.0) {
        float phase = x * (2.35 * TAU) - cycle(12.0) * TAU;
        float s = sin(phase), c = cos(phase);
        float h = 0.43 + 0.20 * voice;
        float d = abs(fromCenter - amp * s * (0.85 + h * c));
        if (d < 34.0) {
            float rate = 0.85 * c + h * (2.0 * c * c - 1.0);
            float linger = 0.44 + 0.58 / (1.0 + 2.8 * rate * rate);
            float core = band(d, 1.9 + aa);
            light += (HOT * (core * 0.65) + P31 * (square(core) * 0.95 + square(band(d, 34.0)) * 0.34)) * linger;
        }
    }

    // Secondary CH2 upper harmonic trace and lower amber reference channel.
    float upper = y + resolution.y * 0.245;
    float upperAmp = resolution.y * 0.042 + 24.0 * voice;
    if (abs(upper) < upperAmp + 22.0) {
        float d = abs(upper - sin(x * (3.5 * TAU) + cycle(16.0) * TAU) * upperAmp);
        if (d < 22.0) {
            light += P31 * (0.42 * band(d, 1.35 + aa) + 0.14 * square(band(d, 22.0)));
        }
    }

    float ref = y - resolution.y * 0.231;
    float refAmp = 24.0 + 32.0 * voice;
    if (abs(ref) < refAmp + 22.0) {
        float refWave = cos(x * (2.0 * TAU) + cycle(20.0) * TAU);
        float d = abs(ref - refWave * refAmp);
        light += AMBER * (0.44 * band(d, 1.35 + aa) + 0.14 * square(band(d, 22.0)));
    }
    return light;
}

// Complete 8-bit cells share a fixed timing rail. A glyph needs extra clearance.
vec3 timingBus(vec2 px, float up) {
    int cell = int(px.x) / int(CELL);
    float cellLeft = float(cell) * CELL;
    int last = int((resolution.x - reserved.y) / CELL) - 1;
    if (cell > last || cellLeft < reserved.w || cellLeft + CELL > resolution.x - reserved.y) return vec3(0.0);

    // Test the whole cell against each window, including the bottom of its bezel.
    bool letters = up >= 12.0;
    float roof = resolution.y - reserved.z - (letters ? 36.0 : 10.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        if (w.alpha > 0.0 && w.rect.y + w.rect.w > roof && w.rect.y < resolution.y - reserved.z
                && w.rect.x < cellLeft + CELL + 2.0 && w.rect.x + w.rect.z > cellLeft - 2.0) return vec3(0.0);
    }

    float x = px.x - cellLeft;
    int index = last - cell;
    int code = feedChar(index);
    if (letters) {
        if (code <= 32) return vec3(0.0);
        vec2 uv = vec2(x / CELL, (31.0 - up) / 19.0);
        return mix(P31, AMBER, float((cell & 7) == 0)) * glyph(code, uv) * 0.72;
    }

    int bit = 7 - int(x * 0.5);
    int value = (code >> bit) & 1;
    float level = 1.7 + float(value) * 2.35;
    float signal = band(up - level, 0.85);
    float transition = fract(x * 0.5);
    if (up > 1.6 && up < 4.2 && transition < 0.35) {
        int previous = bit == 7 ? feedChar(index + 1) & 1 : (code >> (bit + 1)) & 1;
        if (value != previous) signal = max(signal, band(transition, 0.40));
    }
    return P31 * (0.58 * signal);
}

vec3 trigger(vec2 px) {
    vec3 light = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; --k) {
        vec4 e = impulses[k];
        if (e.z >= 1.2) break;
        int kind = impulseKinds[k];
        if (kind == CLOSE) {
            float radius = 40.0 + e.z * 240.0;
            vec2 p = px - e.xy;
            if (max(abs(p.x), abs(p.y)) < radius + 22.0) {
                float d = abs(length(p) - radius);
                light += AMBER * trace(d, 1.7, 19.0) * (0.42 * swell(e.z, 0.06, 1.2));
            }
            continue;
        }
        if (e.z >= 0.95) continue;
        float fade = e.w * swell(e.z, 0.08, 0.95);
        float radius = 0.0;
        if (kind == LAND) {
            float dx = px.x - e.z * resolution.x * 1.4;
            light += AMBER * (0.27 * fade * square(band(dx + 2.0, 160.0)) * (1.0 - smoothstep(-2.0, 4.0, dx)));
            radius = e.z * 300.0;
        } else if (kind == OPEN) {
            radius = 60.0 * square(max(1.0 - e.z / 0.70, 0.0));
        }
        vec4 r = impulseRect(k);
        vec2 q = max(r.xy - px, px - r.xy - r.zw);
        if (max(q.x, q.y) >= radius + 82.0) continue;
        float d = rectDistance(px, r, 6.0);
        if (d < -2.0) continue;
        if (kind == FOCUS) {
            light += AMBER * (0.25 * fade * square(band(d, 82.0)));
        } else {
            light += P31 * (0.45 * fade * trace(abs(d - radius), 1.8, 22.0));
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    vec3 light = vec3(0.0);
    float up = resolution.y - reserved.z - px.y;
    if (spread == 0.0 && feedCount > 0 && up > 0.0 && up < 31.0 && (up < 6.0 || up >= 12.0)) {
        light += timingBus(px, up);
    }
    if (impulseCount > 0) light += trigger(px);
    vec2 motion = focusVelocity();
    float kick = 0.0;
    if (focusAlpha > 0.0) {
        vec2 gap = max(focused.xy - px, px - focused.xy - focused.zw);
        float edge = max(gap.x, gap.y);
        if (edge > -6.0 && edge < 128.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.7) : 0.0;
            vec3 ink = mix(P31, AMBER, min(0.7 * flare, 1.0));
            float glow = band(edge - 2.0, 96.0) * smoothstep(-6.0, 0.0, edge);
            light += ink * (glow * (0.22 + 0.16 * voice + 0.30 * flare) * focusAlpha);
            float speed2 = dot(motion, motion);
            if (speed2 > 1225.0 && edge > 0.0) {
                vec4 past = focused - vec4(motion * 0.12, 0.0, 0.0);
                float d = rectDistance(px, past, 6.0);
                float wake = focusAlpha * min(speed2 / 1440000.0, 1.0) * square(band(d, 69.0)) * band(edge, 128.0);
                light += mix(P31, AMBER, 0.35) * (wake * 0.23);
                kick = clamp(motion.y * wake * 0.031, -22.0, 22.0);
            }
        }
    }

    vec2 p = px - resolution * 0.5;
    vec2 uv = p / resolution;
    float aa = max(0.28, 0.34 * spread);
    float edge = min(resolution.x * 0.5 - abs(p.x), resolution.y * 0.5 - abs(p.y));
    float vignette = clamp(1.0 - 0.95 * dot(uv, uv), 0.28, 1.0);
    vec3 crtBase = background * vignette + CRT_TINT * vignette;
    float markings = graticule(p, uv, aa);
    if (edge < 10.0) {
        vec2 corner = max(abs(p) - resolution * 0.5 + 11.0, 0.0);
        float glass = 11.0 - length(corner);
        markings += 0.22 * square(band(glass - 2.4, 6.5)) * (0.55 - uv.y);
    }


    float amp = resolution.y * 0.085 + 112.0 * voice + min(abs(motion.x) * 0.021, 30.0);
    light += waveform(uv.x + 0.5, p.y, kick, aa, amp);
    float below;
    if (atBar(px, below) && abs(below) < 15.0) {
        light += P31 * (0.34 * band(below, 1.8 + aa) + 0.15 * square(band(below, 15.0)));
    }
    return vec4(crtBase + (light + GRAT * markings) * (spread > 0.0 ? 0.38 : 1.0), 1.0);
}

vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 8.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    float flare = focus ? windowFlare(w.i, 0.7) : 0.0;
    vec3 ink = focus ? mix(P31, AMBER, min(flare, 1.0)) : GRAT;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float rim = band(d - 0.45, 1.8);
    float wake = clamp(-dot(w.velocity, n) * 0.00045, 0.0, 0.30);
    float glow = focus ? 0.23 + 0.20 * flare : 0.08;
    float halo = (glow + wake) * square(band(d - 1.0, n.y > 0.4 ? 4.0 : 7.0));
    float side = glassSide(d, 5.0) * 0.58;
    float sheen = 0.16 + 0.30 * max(-n.y, 0.0) + (focus ? 0.19 : 0.0);
    vec4 edge = vec4(ink * sheen * halo, halo);
    if (side > 0.0) {
        vec3 bent = worldAt(px - n * (4.0 + 7.0 * side)).rgb;
        edge = vec4((bent + ink * sheen * 0.36) * side, side) + edge * (1.0 - side);
    }
    return vec4(ink * sheen * rim, rim) + edge * (1.0 - rim);
}
