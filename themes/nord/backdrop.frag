// omarchy-cinema contract 18
// Nord: an arctic night over a still glacial fjord. Three snow-lit ranges
// recede into polar mist, their crests rimmed by a pale moon, while the
// aurora hangs in luminous perspective curtains: a crisp emerald hem, fine
// magnetic rays rising into frost cyan and polar violet, stars in the dark
// between. The fjord mirrors all of it through foreshortened ripples.
// Windows are geomagnetic highs: the curtains lift and brighten over the
// focused one, a moving window sheds diamond dust, and a landing sends a
// shimmer out across the water and the sky (stepField()).

const vec3 NIGHT   = vec3(0.040, 0.050, 0.078);
const vec3 POLAR   = vec3(0.110, 0.132, 0.178);
const vec3 FJORD   = vec3(0.063, 0.090, 0.141); // #101724
const vec3 SLATE   = vec3(0.180, 0.204, 0.251); // #2e3440
const vec3 SNOW    = vec3(0.925, 0.937, 0.957); // #eceff4
const vec3 FROST   = vec3(0.533, 0.753, 0.816); // #88c0d0
const vec3 TEAL    = vec3(0.561, 0.737, 0.733); // #8fbcbb
const vec3 GLACIER = vec3(0.506, 0.631, 0.757); // #81a1c1
const vec3 MOON    = vec3(0.780, 0.840, 0.940);
const vec3 MIST    = vec3(0.230, 0.290, 0.360);
// The aurora's own light: Nord's green #a3be8c, cyan #88c0d0, frost #8fbcbb
// and violet #b48ead, saturated as emitted light is.
const vec3 HEM     = vec3(0.330, 0.900, 0.560);
const vec3 RAY     = vec3(0.300, 0.780, 0.800);
const vec3 CROWN   = vec3(0.600, 0.400, 0.780);
const vec3 LUMA    = vec3(0.2126, 0.7152, 0.0722);

const float CEILING = 0.36;
const float KNEE    = 0.20;
// The waterline, in screen heights up from the bottom.
const float SHORE   = 0.31;

vec3 underIce(vec3 c) {
    float luma = dot(c, LUMA), over = max(luma - KNEE, 0.0);
    float held = luma - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    float fold = 1.0 - held / max(luma, 1e-4);
    return mix(c * (1.0 - fold), GLACIER * (held / dot(GLACIER, LUMA)), 0.7 * fold);
}

// Quintic value noise along a line, and its derivative: continuous to the
// second derivative, so no slope built on it ever jumps.
vec2 noise1(float x) {
    float i = floor(x), f = x - i;
    float a = hash(vec2(i, 17.0)), b = hash(vec2(i + 1.0, 17.0));
    float u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
    return vec2(a + (b - a) * u, (b - a) * du);
}

// Quintic value noise on the plane, and its gradient.
vec3 noise2(vec2 p) {
    vec2 i = floor(p), f = p - i;
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
    float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
    float k1 = b - a, k2 = c - a, k4 = a - b - c + d;
    return vec3(a + k1 * u.x + k2 * u.y + k4 * u.x * u.y, du * vec2(k1 + k4 * u.y, k2 + k4 * u.x));
}

// A range's crest: ridged FBM whose fold is a soft abs, sqrt(s * s + 0.04),
// so peaks are sharp to the eye and smooth to the derivative, gathered into
// massifs and saddles by a broad swell. Returns the height, its slope, and
// the slope of the broad octaves alone, which shapes the faces lower down
// where small crags no longer reach.
vec3 crest(float x, int octaves) {
    float h = 0.0, slope = 0.0, broad = 0.0, amp = 0.5, freq = 1.0;
    for (int k = 0; k < 5; k++) {
        if (k >= octaves) break;
        vec2 n = noise1(x * freq + float(k) * 13.7);
        float s = n.x * 2.0 - 1.0, ds = n.y * 2.0 * freq;
        float q = sqrt(s * s + 0.04);
        float r = 1.0 - q;
        h += amp * r * r;
        slope += amp * 2.0 * r * (-s * ds / q);
        if (k == 1) broad = slope;
        amp *= 0.46;
        freq *= 2.13;
    }
    if (octaves < 2) broad = slope;
    vec2 m = noise1(x * 0.29 + 5.1);
    float swell_ = 0.25 + 1.05 * m.x, dswell = 1.05 * m.y * 0.29;
    return vec3(h * swell_, slope * swell_ + h * dswell, broad * swell_ + h * dswell);
}

// The three ranges, far to near: how wide their features are, how tall,
// where on the noise, how deep in mist, and how far they slide with the
// workspace.
const vec3 RANGE_FREQ  = vec3(3.1, 2.0, 1.25);
const vec3 RANGE_TALL  = vec3(0.50, 0.54, 0.52);
const vec3 RANGE_SEED  = vec3(3.7, 21.3, 47.9);
const vec3 RANGE_FOG   = vec3(0.62, 0.34, 0.08);
const vec3 RANGE_SLIDE = vec3(0.12, 0.24, 0.40);

// Range k's crest above x, with its slopes in screen units.
vec3 rangeCrest(float x, int k, float aspect, int octaves) {
    float f = RANGE_FREQ[k], tall = RANGE_TALL[k];
    vec3 c = crest(x * f + RANGE_SEED[k], octaves);
    float lift = k == 0 ? 0.045 : (k == 1 ? 0.012 : -0.035);
    // The nearest range frames the fjord: high shoulders at the sides, low
    // in the middle where the far peaks show.
    float env = 1.0, denv = 0.0;
    if (k == 2) {
        float m = (x / aspect - 0.5) * 2.0;
        float t = clamp((abs(m) - 0.15) / 0.75, 0.0, 1.0);
        env = 0.30 + 0.85 * t * t * (3.0 - 2.0 * t);
        denv = 0.85 * 6.0 * t * (1.0 - t) / 0.75 * sign(m) * 2.0 / aspect;
    }
    float h = SHORE + lift + tall * c.x * env;
    return vec3(h, tall * (c.y * f * env + c.x * denv), tall * (c.z * f * env + c.x * denv));
}

// How the aurora lights the land at x: broad and slow, the same light the
// curtains give.
float auroraGlow(float x) {
    return 0.55 + 0.45 * noise(vec2(x * 1.4, 3.0) + orbit(120.0, 1.2));
}

// Range k's face at q (below its crest c), sculpted from its slopes: snow
// on gentle upper slopes, ridges and couloirs, dark granite on steep faces
// turned from the moon, a crisp moonlit rim along the crest, mist at its foot.
vec3 face(vec2 q, int k, vec3 c, float aa, bool fine) {
    float depth = max(c.x - q.y, 0.0);
    float tall = max(c.x - SHORE, 0.02);
    float dn = clamp(depth / tall, 0.0, 1.0);
    float slope = mix(c.y, c.z, smoothstep(0.0, 0.45, dn));
    slope = clamp(slope, -3.0, 3.0);

    // Ribs and couloirs: a ridged field on the face whose fall lines run
    // down from the crest. Its crests are bare granite ribs, its hollows hold
    // snow; its gradient only nudges the light, the big forms carry it.
    float fk = RANGE_FREQ[k] * 0.5;
    float rib = 0.0, amp = 0.6, freq = 1.0;
    float tilt = 0.0;
    vec2 p = vec2(q.x * 30.0 * fk + depth * 7.0 * fk * clamp(c.z, -1.0, 1.0), depth * 11.0 * fk + RANGE_SEED[k]);
    for (int o = 0; o < 3; o++) {
        if (o == 2 && !fine) break;
        vec3 n = noise2(p * freq + float(o) * 7.3);
        float s = n.x * 2.0 - 1.0;
        float sq = sqrt(s * s + 0.02);
        rib += amp * (1.0 - sq);
        tilt += amp * (-s / sq) * 2.0 * n.y * freq;
        amp *= 0.48;
        freq *= 2.3;
    }
    tilt *= 30.0 * fk;

    float spine = slope * exp(-dn * 1.2);
    vec3 n = normalize(vec3(-spine * 0.9 - tilt * 0.006, 0.18 + 0.5 * (1.0 - dn), 1.0));
    vec3 moonDir = normalize(vec3(-0.85, 0.40, 0.34));
    float moon = max(dot(n, moonDir), 0.0);
    float sky = 0.5 + 0.5 * n.y;

    float line = SHORE + 0.03 + 0.05 * noise(vec2(q.x * 7.0 * fk, 2.0 + float(k)));
    float bare = rib * 0.85 + abs(spine) * 0.15 + dn * (0.55 + 0.6 * noise(vec2(q.x * 5.0 * fk, 7.0 + float(k)))) - 0.20 * moon;
    float edge = fine ? 0.035 : 0.08;
    float snow = (1.0 - smoothstep(0.70 - edge, 0.70 + edge, bare)) * smoothstep(line - 0.02, line + 0.03, q.y);

    float glow = auroraGlow(q.x);
    vec3 albedo = mix(SLATE * 0.30, SNOW * 0.88, snow);
    vec3 lit = MOON * (0.03 + 0.95 * moon * moon) + mix(HEM, RAY, 0.55) * sky * 0.20 * glow;
    vec3 col = albedo * lit;

    // A pale rim where the crest catches the moon, a few pixels deep.
    float facing = 0.35 + 0.65 * clamp(slope * 0.6 + 0.4, 0.0, 1.0);
    col += mix(MOON, SNOW, 0.5) * exp(-depth / (aa * 2.0)) * facing * (0.22 + 0.22 * snow);

    // Polar mist: the range's own distance, and the cold air pooled at its foot.
    float drift = noise(vec2(q.x * 6.0, float(k) * 4.0) + orbit(90.0, 0.8));
    float foot = exp(-(q.y - SHORE) / (0.030 + 0.025 * drift));
    vec3 haze = mix(MIST, mix(HEM, RAY, 0.5) * 0.25 + MIST * 0.6, 0.35 * glow);
    return mix(col, haze, clamp(RANGE_FOG[k] + foot * (0.55 - 0.25 * RANGE_FOG[k]), 0.0, 0.92));
}

// The aurora seen along direction s (x across from the middle, y up from the
// waterline, in screen heights). Each curtain is a vertical sheet in the sky,
// hung at altitude above a camera at the shore and folded along its length,
// so its hem and rays shrink, rise and bunch with distance as real ones do.
// A sheet's rays stand at fixed places along it, so they are vertical on the
// screen and wider when near; where it folds toward the eye the line of
// sight runs along it and it burns brighter.
vec3 aurora(vec2 s, float aa, float bend, float energy, bool fine) {
    vec3 sum = vec3(0.0);
    if (s.y <= 0.0) return sum;
    float horizonFade = smoothstep(0.0, 0.10, s.y);
    for (int i = 0; i < 7; i++) {
        float fi = float(i);
        float r1 = hash(vec2(fi, 3.7)), r2 = hash(vec2(fi, 9.1));
        float z0 = 1.6 * pow(1.34, fi);
        float alt = 0.55 + 0.22 * r1;
        float tall = 1.0 + 0.9 * r2;
        // The sheet lies between 0.52 and 1.48 of its mean distance: a line
        // of sight that passes under its hem or over its top at both is
        // nowhere in it.
        float rise = s.y - bend;
        if (rise * z0 * 1.48 - alt < -(aa * z0 * 2.1 + 0.004) || rise * z0 * 0.52 - alt > 1.05 * tall) continue;
        float r3 = hash(vec2(fi, 5.3));

        float p1 = cycle(120.0) * TAU + r1 * TAU;
        float p2 = cycle(72.0) * TAU + r2 * 6.0;
        float p3 = cycle(45.0) * TAU + r3 * 4.0;
        // Where the line of sight meets the sheet, from its fold at the
        // sheet's mean distance (one fixed-point step), and how fast its
        // distance changes along it there.
        float amp = z0 * 0.26;
        float x0 = s.x * z0;
        float inner = x0 * 0.4 + p3;
        vec4 a = vec4(x0 * 0.55 + p1, x0 * 1.35 - p2 + 1.2 * sin(inner), x0 * 3.1 + p2 * 2.0 + r3 * 5.0, x0 * 7.3 - p1 * 3.0);
        vec4 sa = sin(a), ca = cos(a);
        float z = max(z0 + amp * dot(sa, vec4(1.0, 0.55, 0.22, 0.07)), 0.35);
        float dz = amp * dot(ca, vec4(0.55, 0.55 * (1.35 + 0.48 * cos(inner)), 0.68, 0.51));
        float X = s.x * z;

        // The sheet spans part of the sky, leaving dark gaps for the stars.
        float centre = (r3 - 0.5) * 7.0 + 1.6 * sin(cycle(240.0) * TAU + fi * 1.7);
        float half_ = 2.4 + 3.6 * r2;
        float span = smoothstep(half_, half_ * 0.3, abs(X / max(z0 * 0.35, 0.5) - centre));
        if (span <= 0.0) continue;

        float u = rise * z - alt;
        float un = u / tall;
        if (un > 1.05) continue;
        float soft = aa * z * 1.4 + 0.004;
        float lower = smoothstep(-soft, soft * 0.6, u);
        if (lower <= 0.0) continue;

        float detail = fine ? clamp(1.6 - aa * z * 60.0, 0.0, 1.0) : 0.0;
        float broad = noise(vec2(X * 7.0 + fi * 7.0, fi) + orbit(40.0, 0.6));
        float thin = detail > 0.0 ? noise(vec2(X * 29.0, fi * 3.0) + orbit(20.0, 0.9)) : 0.5;
        float rays = smoothstep(0.22, 0.92, mix(broad, 0.6 * broad + 0.4 * thin, detail));
        rays = 0.22 + 1.05 * rays * rays;
        float reach = 0.42 + 0.58 * noise1(X * 4.0 + fi * 11.0 + 0.4 * sin(cycle(60.0) * TAU + fi)).x;
        float top = 1.0 - smoothstep(reach * 0.45, reach, un);

        float hem = exp(-max(u, 0.0) / (0.035 + soft));
        float crown = (un - 0.5) / 0.2;
        float body = (exp(-max(un, 0.0) * 2.4) + 0.45 * exp(-crown * crown)) * rays;
        float pulse = (0.82 + 0.18 * sin(X * 5.0 - cycle(10.0) * TAU + r1 * 6.0))
                    * (0.45 + 0.75 * noise1(X * 0.9 + fi * 5.0 + 0.7 * sin(cycle(90.0) * TAU + fi * 2.0)).x);

        float cosView = abs(1.0 - dz * s.x) / (sqrt(1.0 + dz * dz) * sqrt(1.0 + s.x * s.x));
        float folds = min(1.0 / max(cosView, 0.24), 3.4);

        vec3 col = mix(HEM, RAY, smoothstep(0.03, 0.24, un) * (0.6 + 0.4 * r1));
        col = mix(col, CROWN, smoothstep(0.18, 0.50, un) * (0.75 + 0.25 * r2));
        col = mix(col, mix(HEM, SNOW, 0.45), hem * 0.35);

        float strength = (0.45 + 0.55 * r3) * (1.0 / (1.0 + 0.10 * z)) * (0.50 + 0.50 * folds) * (i == 0 ? 0.6 : 1.0);
        sum += col * lower * top * span * (0.95 * hem + 0.85 * body) * pulse * strength;
    }
    return sum * horizonFade * (0.85 + energy);
}

// Stars on a grid of `cell` px, `density` of the cells lit, blue-white to
// warm, sharp and fading out where the frost blurs the world.
vec3 starLayer(vec2 px, float cell, float density, float size) {
    vec2 id = floor(px / cell);
    float seed = hash(id + cell);
    if (seed > density) return vec3(0.0);
    vec2 at = (id + 0.15 + 0.7 * vec2(hash(id + 3.1), hash(id + 7.7))) * cell;
    float d = length(px - at);
    float twinkle = 0.65 + 0.35 * sin(cycle(12.0) * TAU + seed * 90.0);
    float tint = hash(id + 1.9);
    vec3 col = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.95, 0.86), tint * tint);
    return col * exp(-d * d / (size * size)) * twinkle * (0.5 + 0.5 * hash(id + 5.5));
}

vec3 stars(vec2 px) {
    if (spread > 2.5) return vec3(0.0);
    vec3 s = starLayer(px, 23.0, 0.10, 0.75) * 0.55 + starLayer(px + 11.0, 61.0, 0.16, 1.05) * 0.85 + starLayer(px + 37.0, 157.0, 0.22, 1.45);
    return s * (1.0 - smoothstep(0.6, 2.5, spread));
}

// The world above the water at q (x across, y up, in screen heights): night
// sky, stars (only where seen directly, not in the water), aurora, and the
// three ranges.
vec3 world(vec2 q, vec2 slide, float aspect, float aa, float bend, float energy, bool direct, vec2 px) {
    vec3 cov = vec3(0.0), crests[3];
    int octaves = direct ? 5 : 3;
    for (int k = 0; k < 3; k++) {
        crests[k] = rangeCrest(q.x - slide.x * RANGE_SLIDE[k], k, aspect, octaves);
        cov[k] = smoothstep(crests[k].x + aa * 0.7, crests[k].x - aa * 0.7, q.y);
    }
    float seenNear = cov.z, seenMid = cov.y * (1.0 - cov.z), seenFar = cov.x * (1.0 - cov.y) * (1.0 - cov.z);
    float skyShown = 1.0 - seenNear - seenMid - seenFar;

    vec3 col = vec3(0.0);
    if (skyShown > 0.0) {
        float up = q.y - SHORE;
        vec3 sky = mix(POLAR, NIGHT, smoothstep(0.0, 0.62, up));
        sky += GLACIER * exp(-up / 0.07) * 0.10;
        vec3 aur = aurora(vec2(q.x - aspect * 0.5 - slide.x * 0.06, up), aa, bend, energy, direct);
        sky += mix(HEM, RAY, 0.5) * 0.05 * auroraGlow(q.x) * exp(-up / 0.25);
        if (direct) sky += stars(px - slide * resolution.y * 0.05) * exp(-dot(aur, LUMA) * 4.0) * smoothstep(0.02, 0.16, up);
        sky += (1.0 - sky) * (1.0 - exp(-aur * 0.9));
        col += sky * skyShown;
    }
    if (seenFar > 0.0) col += face(q, 0, crests[0], aa, direct) * seenFar;
    if (seenMid > 0.0) col += face(q, 1, crests[1], aa, direct) * seenMid;
    if (seenNear > 0.0) col += face(q, 2, crests[2], aa, direct) * seenNear;
    return col;
}

// The field: frost dust in .r, drifting on an arctic wind and settling, and
// a damped wave in .g (height) and .b (velocity) that a landing window sets
// ringing from its edge. One step of 1/120 s at a quarter of the screen.
vec4 stepField(vec2 px) {
    vec4 here = fieldAt(px);
    float dust = fieldOffset(px, vec2(-0.07, -0.035)).r * 0.986;
    float h = here.g, v = here.b;
    float lap = fieldOffset(px, vec2(1.0, 0.0)).g + fieldOffset(px, vec2(-1.0, 0.0)).g
              + fieldOffset(px, vec2(0.0, 1.0)).g + fieldOffset(px, vec2(0.0, -1.0)).g - 4.0 * h;
    v = (v + 0.22 * lap) * 0.991;

    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        float d = edgeDistance(w);
        if (d > 90.0) continue;
        float speed = length(w.velocity) + 0.6 * length(w.sizeVelocity);
        if (speed > 40.0 && d > 0.0) {
            float s = min(speed / 1300.0, 1.0) * w.alpha * exp(-d / 14.0);
            float grain = noise(px * 0.21 + w.velocity * 0.002);
            dust = max(dust, s * (0.35 + 0.65 * grain));
            v += s * 0.012;
        }
        if (abs(w.impact) > 0.03) {
            v += abs(w.impact) * w.alpha * 0.05 * exp(-abs(d - 4.0) / 5.0);
        }
    }
    h = clamp((h + v) * 0.997, -1.5, 1.5);
    return vec4(min(dust, 1.0), h, clamp(v, -1.5, 1.5), 1.0);
}

vec3 answers(vec2 px) {
    vec3 light = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.4) break;
        if (kind == CLOSE) {
            light += GLACIER * glowLine(closingFront(px, e), 1.2) * 0.50 * swell(age, 0.1, 1.1);
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0) continue;
        if (kind == LAND) {
            light += mix(SNOW, HEM, 0.3) * exp(-d / (8.0 + age * 44.0)) * 0.30 * (1.0 - smoothstep(0.0, 1.2, age)) * e.w;
        } else if (kind == OPEN) {
            light += FROST * glowLine(openingFront(d, min(age, 0.7)), 1.2) * 0.60 * swell(age, 0.1, 0.7);
        } else if (kind == FOCUS) {
            light += mix(FROST, HEM, 0.25) * 0.46 * focusWarmth(d, e);
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float shadow = 0.0, focusRounding = 0.0, bend = 0.0, boost = 0.0;
    vec3 light = vec3(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float elev = clamp(w.lift - w.impact * 0.25, 0.0, 1.2);
        shadow = max(shadow, windowShadow(px, w, vec2(0.3, 1.0), 10.0 + 18.0 * elev, 12.0 + 18.0 * elev));
        if (w.i == focusedIndex) focusRounding = w.rounding;
        if (w.d < 200.0) {
            float near = exp(-max(w.d, 0.0) / 90.0) * w.alpha;
            bend += near * (0.030 * (0.3 + 0.7 * w.lift) + 0.025 * abs(w.impact));
            boost = max(boost, near * (0.40 * w.lift + 0.70 * abs(w.impact) + min(length(w.sizeVelocity) / 1400.0, 0.5)));
        }
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    float aspect = resolution.x / resolution.y;
    float aa = max(1.0, spread) / resolution.y;
    vec2 q = vec2(px.x, resolution.y - px.y) / resolution.y;
    vec2 slide = parallax / resolution.y * vec2(1.0, -1.0);
    float energy = boost + voice * 0.6;

    vec4 sim = fieldAt(px);
    vec2 wave = vec2(fieldOffset(px, vec2(1.0, 0.0)).g - fieldOffset(px, vec2(-1.0, 0.0)).g,
                     fieldOffset(px, vec2(0.0, 1.0)).g - fieldOffset(px, vec2(0.0, -1.0)).g);
    energy += min(abs(sim.g) * 0.8, 0.6);

    vec3 col;
    if (q.y >= SHORE) {
        col = world(q + wave * 0.0015, slide, aspect, aa, bend, energy, true, px);
    } else {
        // The fjord: the world mirrored about the waterline, through ripples
        // drawn on the water's own plane, so they crowd and calm toward the
        // far shore, where a pixel spans more water than a ripple.
        float w = SHORE - q.y;
        float z = 1.0 / max(w, aa);
        float footprint = aa * z * z;
        float calm = clamp(1.4 - footprint * 14.0, 0.0, 1.0);
        vec2 plane = vec2((q.x - aspect * 0.5) * z, z);
        float r = noise(vec2(plane.x * 1.4, plane.y * 8.0) + orbit(12.0, 1.5))
                + 0.5 * noise(vec2(plane.x * 3.2, plane.y * 19.0) - orbit(8.0, 2.0));
        r = (r - 0.75) * calm;
        vec2 bent = vec2(q.x + r * 0.004 * w * 8.0 + wave.x * 0.004, SHORE + w + r * w * 0.09 + wave.y * 0.006);
        vec3 mirrored = world(bent, slide, aspect, aa * 2.0, bend * 0.8, energy, false, px);
        float fresnel = 0.30 + 0.45 * exp(-w / 0.05);
        vec3 deep = FJORD * (0.95 - 0.45 * smoothstep(0.0, 0.3, w));
        col = deep + mirrored * fresnel * vec3(0.82, 0.92, 1.0);
        float glint = smoothstep(0.55, 0.95, r + 0.75) * calm;
        col += mix(HEM, RAY, 0.6) * glint * 0.035 * auroraGlow(q.x) + MOON * glint * 0.02;
        col += FROST * min(length(wave) * 2.2, 0.5) * 0.25;
    }
    // Ice mist lying along the shore.
    float shore = exp(-abs(q.y - SHORE) / (0.010 + 0.008 * noise(vec2(q.x * 9.0, 1.0) + orbit(60.0, 1.0))));
    col = mix(col, MIST + mix(HEM, RAY, 0.5) * 0.03, shore * 0.16);

    vec2 v = px / resolution - 0.5;
    col *= (1.0 - 0.46 * shadow) * (1.0 - 0.24 * dot(v, v));

    float open = 1.0 - inside;
    if (spread < 2.0 && sim.r > 0.01) {
        vec2 cell = floor(px / 5.0);
        float seed = hash(cell + 41.0);
        vec2 at = (cell + 0.2 + 0.6 * vec2(hash(cell + 3.1), hash(cell + 7.7))) * 5.0;
        vec2 p = abs(px - at);
        float glint = pow(0.5 + 0.5 * sin(cycle(2.0) * TAU + seed * 60.0), 6.0);
        float spark = exp(-dot(p, p) / 0.8) + 0.3 * exp(-(p.x * 3.0 + p.y) / 1.4) + 0.3 * exp(-(p.x + p.y * 3.0) / 1.4);
        light += mix(SNOW, FROST, seed) * spark * glint * step(0.55, seed) * sim.r * 1.4 * (1.0 - smoothstep(0.8, 2.0, spread));
    }
    light += mix(FROST, HEM, 0.4) * min(abs(sim.g), 1.0) * 0.12 * open;

    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
        vec3 ink = mix(FROST, HEM, 0.25 + 0.25 * sin(around(px, focused) * TAU * 2.0 + cycle(20.0) * TAU));
        light += ink * exp(-max(fd, 0.0) / 20.0) * step(0.0, fd) * (0.20 + 0.40 * flare + 0.14 * voice) * focusAlpha;
    }
    if (impulseCount > 0) light += answers(px) * mix(1.0, 0.6, inside);

    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += SNOW * 0.03 * glassStreak(px, o.rect) * o.alpha;
    }
    float below;
    if (reserved.x > 0.5 && atBar(px, below)) light += FROST * exp(-abs(below) / 1.5) * 0.05;

    col += (1.0 - col) * (1.0 - exp(-light));
    return vec4(mix(col, underIce(col), spread > 0.0 ? 1.0 : inside), 1.0);
}

vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 28.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    vec3 tint = focus ? mix(FROST, TEAL, 0.5 + 0.5 * sin(around(px, w.rect) * TAU + cycle(30.0) * TAU)) : GLACIER * 0.7;
    float top = clamp(-n.y, 0.0, 1.0);
    vec3 behind = d < 6.0 ? worldAt(px - n * 10.0).rgb : vec3(0.0);
    vec3 cooled = mix(behind, vec3(dot(behind, vec3(0.3, 0.5, 0.2))) * vec3(0.85, 0.97, 1.1), 0.5) * 1.3;
    float side = glassSide(d, 4.0);
    float surge = clamp(abs(w.impact), 0.0, 1.0);
    float rim = (1.0 - smoothstep(0.35, 1.2, abs(d - 0.5))) * (focus ? 0.95 : 0.55) * (0.9 + 0.22 * w.lift + 0.25 * surge);
    float glint = (1.0 - smoothstep(0.2, 1.0, abs(d + 1.0))) * top * exp(-(px.x - w.rect.x) / max(w.rect.z * 0.4, 1.0)) * 0.5;
    float glow = focus ? (0.16 * exp(-max(d, 0.0) / 5.0) + 0.07 * exp(-max(d, 0.0) / 14.0)) * step(0.0, d) * (1.0 + 0.3 * surge) : surge * exp(-max(d, 0.0) / 7.0) * step(0.0, d) * 0.22;
    vec3 col = cooled * side * 0.8 + mix(tint, SNOW, surge * 0.35) * rim + SNOW * glint + mix(FROST, HEM, 0.2) * glow;
    float a = clamp(max(max(side * 0.8, rim), max(glint, glow)), 0.0, 1.0);
    return vec4(col, a);
}
