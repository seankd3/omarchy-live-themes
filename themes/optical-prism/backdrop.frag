// omarchy-cinema contract 19
// Flint glass on an anodized optical bench.
const vec3 SILVER = vec3(0.83, 0.91, 1.0);
const vec3 FLINT = vec3(0.30, 0.51, 0.72);

float band(float distance, float width) {
    return max(1.0 - abs(distance) / width, 0.0);
}

float square(float x) {
    return x * x;
}

// Three overlapping wavelength responses, from red to violet.
vec3 spectrum(float t) {
    vec3 rgb = 1.0 - abs(t - vec3(0.12, 0.46, 0.77)) * vec3(3.6, 3.2, 3.3);
    rgb.r = max(rgb.r, 0.56 * band(t - 1.0, 0.22));
    return clamp(rgb, 0.0, 1.0);
}

vec3 rays(vec2 p, float width, float strength) {
    // The spectrum widens as the red and violet rays diverge.
    float t = (p.y - p.x * 0.075) / width;
    if (t < 0.0 || t > 1.0) return vec3(0.0);
    float aperture = smoothstep(0.0, 0.055, t) * (1.0 - smoothstep(0.93, 1.0, t));
    float ridges = 0.70 + 0.30 * abs(fract(t * 7.0 + 0.5) * 2.0 - 1.0);
    return spectrum(t) * (strength * aperture * ridges);
}

float acrossEdge(vec2 p, vec2 a, vec2 b) {
    vec2 e = b - a;
    return dot(p - a, vec2(-e.y, e.x)) * inversesqrt(dot(e, e));
}

float facet(vec2 p, vec2 a, vec2 b, vec2 c) {
    return min(acrossEdge(p, a, b), min(acrossEdge(p, b, c), acrossEdge(p, c, a)));
}

// Two faces of the triangular crystal. The joined edge is the exit bevel.
vec3 crystal(vec2 p, float aa) {
    const vec2 peak = vec2(-48.0, -143.0);
    const vec2 heel = vec2(-145.0, 70.0);
    const vec2 toe = vec2(56.0, 70.0);
    const vec2 cut = vec2(83.0, -41.0);
    float front = facet(p, peak, toe, heel);
    float side = facet(p, peak, cut, toe);
    float face = max(front, side);
    if (face < -aa - 2.0) return vec3(0.0);

    float bevel = band(face, aa + 1.6);
    float seam = band(acrossEdge(p, peak, toe), aa + 1.25);
    float polish = band(acrossEdge(p, heel, peak) - 9.0, 7.0) * smoothstep(-70.0, 30.0, p.y);
    float reflection = square(band(p.y + p.x * 0.40 + 35.0, 94.0));
    float entry = band(p.y + 12.0 + p.x * 0.09, 5.0 + aa);
    float internal = band(p.y - p.x * 0.23 - 15.0, 9.0 + aa);
    vec3 body = FLINT * (0.14 + 0.34 * reflection + 0.18 * step(front, side));
    body += SILVER * (0.58 * bevel + 0.44 * seam + 0.32 * polish);
    body += SILVER * (0.34 * entry + 0.42 * internal);
    return body * smoothstep(-aa, aa, face);
}

vec3 bench(vec2 p, float aa) {
    vec3 light = vec3(0.0);
    if (p.x < -105.0) {
        float arrival = p.y + 12.0 + p.x * 0.09;
        if (abs(arrival) < 110.0) {
            float start = smoothstep(-1150.0, -560.0, p.x);
            float end = 1.0 - smoothstep(-123.0, -105.0, p.x);
            float shaft = 0.88 * band(arrival, 5.5 + aa)
                        + 0.28 * square(band(arrival, 28.0))
                        + 0.14 * square(band(arrival, 110.0));
            if (voice > 0.0) shaft *= 1.0 + 0.28 * voice * cos(arrival * 0.53 - cycle(1.0) * TAU);
            light += SILVER * (shaft * start * end);
        }
    }
    if (p.x > 28.0 && p.y > -24.0) {
        vec2 r = p - vec2(28.0, 14.0);
        float width = 22.0 + r.x * 0.38;
        float start = smoothstep(0.0, 34.0, r.x);
        float fade = 1.0 - smoothstep(460.0, 1380.0, r.x);
        light += rays(r, width, 0.95 * start * fade);
        if (r.x > 140.0 && r.y < r.x * 0.55) {
            float pool = square(band(r.x - 590.0, 480.0));
            light += spectrum(clamp(r.y / width - 0.18, 0.0, 1.0))
                   * (0.34 * pool * square(band(r.y - r.x * 0.34, 135.0)));
        }
    }
    if (p.x > -148.0 && p.x < 86.0 && p.y > -146.0 && p.y < 73.0) {
        light += crystal(p, aa);
    }
    return light;
}

vec3 prismAnswers(vec2 px) {
    vec3 light = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; --k) {
        vec4 e = impulses[k];
        if (e.z >= 1.3) break;
        int kind = impulseKinds[k];
        float front, width, fade;
        if (kind == CLOSE) {
            float radius = 35.0 + e.z * 245.0;
            vec2 rel = px - e.xy;
            if (max(abs(rel.x), abs(rel.y)) > radius + 30.0) continue;
            front = length(rel) - radius;
            width = 16.0;
            fade = swell(e.z, 0.07, 1.3);
        } else {
            if (e.z >= 1.0) continue;
            vec4 r = impulseRect(k);
            vec2 q = max(r.xy - px, px - r.xy - r.zw);
            if (max(q.x, q.y) > (kind == LAND ? e.z * 310.0 + 44.0 : 104.0)) continue;
            float d = rectDistance(px, r, 12.0);
            if (d < -2.0) continue;
            if (kind == FOCUS) {
                light += SILVER * (0.29 * e.w * swell(e.z, 0.12, 0.9) * square(band(d, 85.0)));
                continue;
            }
            float settle = max(1.0 - e.z / 0.70, 0.0);
            front = d - (kind == LAND ? e.z * 310.0 : 60.0 * settle * settle);
            width = kind == LAND ? 25.0 : 9.0;
            fade = e.w * swell(e.z, 0.09, 1.0);
        }
        vec3 ring = max(1.0 - abs(front + width * vec3(0.40, 0.0, -0.40)) / width, 0.0);
        light += ring * ring * (0.32 * fade);
    }
    return light;
}

vec4 backdrop(vec2 px) {
    float scale = resolution.y / 1440.0;
    vec2 origin = resolution * vec2(0.46, 0.48);
    vec2 p = (px - origin) / scale;
    float aa = 0.8 + 0.42 * spread / scale;
    vec3 light = vec3(0.0);

    if (focusAlpha > 0.0) {
        vec2 offset = px - focused.xy;
        vec2 beyond = offset - focused.zw;
        vec2 gap = max(-offset, beyond);
        float edge = max(gap.x, gap.y);
        if (edge > -8.0 && edge < 120.0) {
            vec3 tint = mix(FLINT, SILVER, band(px.y - focused.y, 110.0));
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.7) : 0.0;
            float hot = 0.28 + 0.18 * voice + 0.36 * flare;
            float aura = square(band(edge - 2.0, 118.0)) * smoothstep(-8.0, 0.0, edge);
            light += tint * (aura * hot * focusAlpha);
        }

        float dx = beyond.x;
        if (dx > 0.0 && dx < 220.0 && px.y >= focused.y - 20.0 && px.y <= focused.y + focused.w + 20.0) {
            float beamY = origin.y - 12.0 * scale - 0.09 * (focused.x - origin.x);
            float hit = clamp(beamY, focused.y + focused.w * 0.2, focused.y + focused.w * 0.8);
            float lit = 0.45 + 0.55 * band(hit - beamY, 220.0);
            light += rays(vec2(dx, px.y - hit), 18.0 + dx * 0.48,
                          0.52 * focusAlpha * lit * square(band(dx, 220.0)));
        }
    }

    vec2 motion = focusVelocity();
    if (dot(motion, motion) > 1600.0) {
        uint left = windowsAt(px);
        for (int i = -1; next(left, i);) {
            Window w = window(px, i);
            float speed2 = dot(w.velocity, w.velocity);
            if (speed2 <= 1600.0 || w.d <= 0.0 || w.d >= 138.0) continue;
            float oldEdge = rectDistance(px, ago(w, 0.11), w.rounding);
            vec3 wake = max(1.0 - abs(oldEdge + vec3(12.0, 0.0, -12.0)) / 64.0, 0.0);
            light += wake * wake * (0.36 * w.alpha * min(speed2 / 1200000.0, 1.0) * band(w.d - 12.0, 126.0));
        }
    }

    if (p.y > -170.0 && p.y < 540.0) light += bench(p, aa);
    vec3 plate = background + vec3(0.026, 0.040, 0.072)
               * square(band((px.y - origin.y) / resolution.y, 0.68));
    if (spread == 0.0 && abs(p.y) < 380.0) {
        vec2 hole = mod(p, 54.0) - 27.0;
        float r2 = dot(hole, hole);
        if (r2 < 22.0) {
            float rim = band(r2 - 12.0, 8.0) * clamp(0.32 - hole.y * 0.22, 0.0, 1.0);
            plate += vec3(0.048, 0.062, 0.092) * rim - plate * (0.48 * band(r2, 9.0));
        }
    }

    if (impulseCount > 0) light += prismAnswers(px);
    float below;
    if (atBar(px, below) && abs(below) < 18.0) {
        float edge = 0.42 * band(below, 2.0 + aa) + 0.16 * square(band(below, 18.0));
        light += mix(SILVER, spectrum(px.x / resolution.x), 0.55) * edge;
    }
    return vec4(plate + light * (spread > 0.0 ? 0.36 : 1.0), 1.0);
}

vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 16.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float side = glassSide(d, 7.5);
    float rim = band(d - 0.6, 1.7);
    float gleam = 0.52 + 0.29 * max(-n.y, 0.0) + 0.12 * max(n.x, 0.0);
    vec3 edge = mix(FLINT, SILVER, focus ? gleam : gleam * 0.38);
    float wake = clamp(-dot(w.velocity, n) * 0.0005, 0.0, 0.36);
    float glow = focus ? 0.14 + 0.10 * w.lift + 0.22 * windowFlare(w.i, 0.7) : 0.0;
    float halo = (glow + wake) * square(band(d - 1.0, 15.0));
    vec4 glass = vec4(edge * halo, halo);
    if (side > 0.0) {
        float shift = 4.0 + 4.0 * side;
        vec3 split = vec3(worldAt(px - n * shift).r,
                          worldAt(px - n * (shift + 3.5)).g,
                          worldAt(px - n * (shift + 8.0)).b);
        float alpha = side * 0.72;
        vec3 tint = focus ? FLINT * 0.21 : FLINT * 0.10;
        glass = vec4((split * 1.28 + tint) * alpha, alpha) + glass * (1.0 - alpha);
    }
    return vec4(edge * rim, rim) + glass * (1.0 - rim);
}
