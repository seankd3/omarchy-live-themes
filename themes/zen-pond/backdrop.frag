// omarchy-cinema contract 18
// Zen Pond: a real 2D shallow-water pond over a deep ink-jade bed, crossed by
// two koi, gold and vermilion, gliding beneath the surface. Every window floats
// on the water like a heavy raft of glass: dragging carves a real bow wave and
// wake that bounce off neighboring windows, resizing pushes water outward from
// the moving edges, and dropping a window sends a heavy spring-impact splash
// across the pond. Sunlight refracts through the live water slopes onto the
// bed and koi, flashing crisp crests where real waves meet the sun.

const vec3 DEEP      = vec3(0.005, 0.018, 0.022);
const vec3 INK       = vec3(0.012, 0.046, 0.050);
const vec3 JADE      = vec3(0.20, 0.72, 0.60);
const vec3 AQUA      = vec3(0.56, 0.96, 0.88);
const vec3 GOLD      = vec3(1.00, 0.66, 0.24);
const vec3 VERMILION = vec3(0.96, 0.30, 0.12);
const vec3 PEARL     = vec3(0.98, 0.95, 0.88);
const vec3 LUMA      = vec3(0.2126, 0.7152, 0.0722);
const float RING     = 34.0;
const float RIPPLE   = 150.0;
const float KOI      = 170.0;
const float CEILING  = 0.30;
const vec2 SUN       = vec2(-0.6, -0.8);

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

vec2 koiPos(int k, vec2 mid, out vec2 heading) {
    float s = cycle(k == 0 ? 60.0 : 90.0) + float(k) * 0.37;
    vec2 R = resolution * (k == 0 ? vec2(0.30, 0.26) : vec2(0.34, 0.22));
    heading = normalize(vec2(R.x * wave(s + 0.25), R.y * 1.2 * wave(2.0 * s + 0.35)));
    return mid + R * vec2(wave(s), wave(2.0 * s + 0.1) * 0.6);
}

// Persistent 2D shallow-water tank (RGBA16F at 1/4 res):
//   r = current water height, g = previous height, b = lingering wake sheen.
// Windows act as floating rafts that reflect waves, push bow waves on drag or
// resize, and splash into the pond on landing impact; swimming koi leave fine
// real wakes behind their tails.
vec4 stepField(vec2 px) {
    vec4 cur = fieldAt(px);
    float h = cur.r;
    float prev = cur.g;
    float foam = cur.b * 0.978;

    float hL = fieldOffset(px, vec2(-1.0, 0.0)).r;
    float hR = fieldOffset(px, vec2(1.0, 0.0)).r;
    float hU = fieldOffset(px, vec2(0.0, -1.0)).r;
    float hD = fieldOffset(px, vec2(0.0, 1.0)).r;
    float lap = (hL + hR + hU + hD) - 4.0 * h;

    // Gentle border absorption so waves leave the pond without hard ringing.
    vec2 uv = px / resolution;
    float border = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
    float damp = mix(0.92, 0.992, smoothstep(0.0, 0.035, border));

    float next = (2.0 * h - prev + 0.20 * lap) * damp;
    float drive = 0.0;
    float inside = 0.0;

    uint left = windowsAt(px);
    for (int i = 0; i < windowCount; i++) {
        if (i < 32 && (left & (1u << i)) == 0u) continue;
        Window w = window(px, i);
        float d = edgeDistance(w);
        if (d < -6.0) {
            inside = max(inside, w.alpha);
            continue;
        }
        // Buoyant raft perimeter: reflects incoming waves and injects motion.
        float rim = exp(-abs(d) / 14.0) * w.alpha;
        if (rim > 0.01) {
            vec2 n = edgeNormal(px, w.rect, w.rounding);
            float push = dot(n, w.velocity) / 900.0;
            float resizePush = (abs(n.x) * w.sizeVelocity.x + abs(n.y) * w.sizeVelocity.y) / 1100.0;
            drive += rim * clamp(push + resizePush, -0.55, 0.55) * 0.22;
            // Heavy landing splash and spring lift displacement.
            drive += rim * w.impact * 0.26;
            foam = max(foam, rim * min(abs(push) + abs(resizePush) + abs(w.impact) * 0.9, 1.0) * 0.75);
        }
        if (d < 0.0) inside = max(inside, w.alpha * smoothstep(0.0, -6.0, d));
    }

    // Swimming koi gently stir the water surface along their tails.
    vec2 mid = mix(resolution * 0.5, focused.xy + focused.zw * 0.5, 0.4 * focusAlpha);
    for (int k = 0; k < 2; k++) {
        vec2 kh;
        vec2 kc = koiPos(k, mid, kh);
        vec2 tail = kc - kh * (KOI * 0.48);
        float r = length(px - tail);
        if (r < 34.0) {
            float s = 1.0 - r / 34.0;
            drive += s * s * 0.032 * wave(cycle(1.0) * 1.5 + float(k) * 0.4);
        }
    }

    // Impulses drop real splashes directly into the water tank.
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        if (e.z > 0.16) break;
        int kind = impulseKinds[k];
        float d = kind == CLOSE ? length(px - e.xy) - 24.0 : impulseDistance(px, k);
        if (abs(d) < 28.0) {
            float s = 1.0 - abs(d) / 28.0;
            float sign_ = kind == CLOSE ? -1.0 : 1.0;
            drive += sign_ * s * s * e.w * (kind == LAND ? 0.36 : 0.20) * (1.0 - e.z / 0.16);
        }
    }

    // Speaking excites fine concentric standing waves around the focused raft.
    if (voice > 0.005 && focusAlpha > 0.0) {
        float df = abs(rectDistance(px, focused, 8.0));
        if (df < 40.0) drive += (1.0 - df / 40.0) * voice * focusAlpha * 0.14 * wave(cycle(0.4) * 2.0);
    }

    // Beneath a solid raft, water stays calm so wave energy reflects off its rim.
    next = mix(next + drive, next * 0.72, inside * 0.85);
    next = clamp(next, -1.4, 1.4);
    return vec4(next, h, clamp(foam, 0.0, 1.0), 1.0);
}

vec3 koi(vec2 px, vec2 c, vec2 h, float len, float beat, float aa) {
    vec2 rel = (px - c) / len;
    float u = dot(rel, h);
    float back = 0.5 - u;
    float v = dot(rel, vec2(-h.y, h.x)) - 0.06 * wave(beat - u * 0.7) * back * back;
    float t = clamp(2.0 * u, -1.0, 1.0);
    float half_ = 0.15 * max(t > 0.0 ? 1.0 - t * t * t * t : 1.0 - t * t, 0.0) + (abs(t) < 1.0 ? 0.012 : 0.0);
    float body = clamp((half_ - abs(v)) / aa + 0.5, 0.0, 1.0) * clamp(half_ / aa, 0.0, 1.0);
    float s = -0.5 - u;
    float tail = s > 0.0 && s < 0.26 ? clamp(((0.02 + 0.85 * s) - abs(v)) / aa + 0.5, 0.0, 1.0) * clamp((abs(v) - 2.4 * s + 0.4) / aa, 0.0, 1.0) : 0.0;
    vec2 f = vec2(u - 0.21 + abs(v) * 0.55, abs(v) - 0.19);
    float fins = max(tail, clamp((0.075 - length(f * vec2(2.4, 1.0))) / aa + 0.5, 0.0, 1.0));
    return vec3(body, fins, abs(v) / max(half_, 0.01));
}

float pondAnswers(vec2 px, inout vec3 light) {
    float rings = 0.0;
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        if (e.z > 2.4) break;
        float d = kind == CLOSE ? length(px - e.xy) - 30.0 : impulseDistance(px, k);
        if (d < -3.0) continue;
        d = max(d, 0.0);
        if (kind == LAND || kind == CLOSE) {
            float front = d - e.z * (kind == LAND ? 270.0 : 210.0);
            float env = max(1.0 - abs(front) / 120.0, 0.0) * (kind == LAND ? max(1.0 - e.z * 0.45, 0.0) * e.w : swell(e.z, 0.08, 2.0));
            rings += env * env * wave(front / 26.0);
            light += (kind == LAND ? AQUA : JADE) * env * env * env * 0.22;
        } else if (kind == OPEN) {
            float front = openingFront(d, min(e.z, 0.7));
            float env = max(1.0 - front / 40.0, 0.0) * swell(e.z, 0.12, 1.15);
            light += JADE * env * env * env * 0.3;
        } else if (kind == FOCUS) {
            float warm = focusWarmth(d, e);
            rings += warm * wave(d / 22.0 - e.z * 1.5);
            light += GOLD * warm * 0.3;
        }
    }
    return rings;
}

vec4 backdrop(vec2 px) {
    float edge = FAR, dFocus = FAR, wake = 0.0, raftShadow = 0.0;
    uint left = windowsAt(px);
    for (int i = 0; i < windowCount; i++) {
        if (i < 32 && (left & (1u << i)) == 0u) continue;
        Window w = window(px, i);
        edge = min(edge, w.d + 200.0 * (1.0 - w.alpha));
        if (i == focusedIndex) dFocus = w.d;
        // Buoyant raft casts a deeper, softer shadow onto the pond bed as its
        // spring lifts it, compressing tighter on landing impact.
        float elev = clamp(w.lift - w.impact * 0.25, 0.0, 1.2);
        raftShadow = max(raftShadow, windowShadow(px, w, -SUN, 10.0 + 14.0 * elev, 16.0 + 20.0 * elev));
        float speed2 = dot(w.velocity, w.velocity);
        if (speed2 > 35.0 * 35.0 && w.d > 0.0) {
            float speed = sqrt(speed2);
            vec2 along = w.velocity / speed, across = vec2(-along.y, along.x);
            vec2 rel = px - w.rect.xy - w.rect.zw * 0.5;
            float behind = -dot(rel, along) - 0.5 * dot(abs(along), w.rect.zw) * 0.65;
            float side = abs(dot(rel, across)) - 0.5 * dot(abs(across), w.rect.zw) - max(behind, 0.0) * 0.36;
            float cone = max(1.0 - abs(side) / (24.0 + max(behind, 0.0) * 0.1), 0.0) * max(1.0 - max(behind, 0.0) / 190.0, 0.0);
            wake += cone * cone * smoothstep(-30.0, 10.0, behind) * wakeStrength(w, 1200.0) * wave(behind / 30.0 + abs(dot(rel, across)) / 40.0 - cycle(1.0) * 2.0);
        }
    }
    edge = max(edge, 0.0);

    // Live water wave height and real 2D surface slope from the wave tank.
    vec4 sim = fieldAt(px);
    vec2 waveGrad = vec2(
        fieldOffset(px, vec2(1.0, 0.0)).r - fieldOffset(px, vec2(-1.0, 0.0)).r,
        fieldOffset(px, vec2(0.0, 1.0)).r - fieldOffset(px, vec2(0.0, -1.0)).r
    );
    float simHeight = sim.r;
    float simFoam = sim.b;

    // Multi-plane workspace parallax + live wave refraction on the underwater bed.
    vec2 bedPx = px - parallax * 0.32 + waveGrad * 24.0;
    vec2 caustPx = px - parallax * 0.16 + waveGrad * 14.0;

    float fade = max(1.0 - edge / RIPPLE, 0.0);
    float phase = edge / RING - cycle(6.0);
    float rings = fade * fade;
    if (voice > 0.005 && focusAlpha > 0.0) {
        float near = max(1.0 - abs(dFocus) / 220.0, 0.0);
        rings += voice * focusAlpha * near * 1.4;
        phase = mix(phase, abs(dFocus) / 22.0 - cycle(1.0) * 3.0, near * min(voice * 3.0, 1.0));
    }
    vec3 light = vec3(0.0);
    float answered = impulseCount > 0 ? pondAnswers(px, light) : 0.0;

    vec2 uv = bedPx / resolution - 0.5;
    vec3 col = mix(INK, DEEP, min(dot(uv, uv) * 2.4, 1.0));
    vec2 p = caustPx / 190.0;
    float a = wave(dot(p, vec2(0.80, 0.34)) + 0.24 * wave(dot(p, vec2(-0.30, 0.72)) + cycle(30.0)) + cycle(60.0));
    float b = wave(dot(p, vec2(-0.42, 0.86)) + 0.24 * wave(dot(p, vec2(0.76, 0.22)) - cycle(20.0)) - cycle(30.0));
    float pixel = max(spread, 0.8);
    float net = max(1.0 - abs(a + b) * (6.0 / pixel), 0.0);
    float sun = 0.55 + 0.45 * wave(dot(caustPx, vec2(0.6, 0.8)) / 1500.0 + cycle(60.0));
    // Live wave curvature focuses underwater caustics dynamically.
    float simCaustic = clamp(max(simHeight, 0.0) * 0.9, 0.0, 0.8);
    col += mix(JADE, AQUA, 0.3) * (net * (0.10 + 0.05 * net) + simCaustic * 0.08) * sun * (spread > 0.0 ? 0.35 : 1.0);
    col *= 0.8 + 0.3 * sun;
    col *= 1.0 - raftShadow * 0.42;

    vec2 mid = mix(resolution * 0.5, focused.xy + focused.zw * 0.5, 0.4 * focusAlpha);
    float aa = 1.5 * pixel / KOI;
    for (int k = 0; k < 2; k++) {
        vec2 h;
        vec2 c = koiPos(k, mid, h);
        vec2 rel = bedPx - c;
        float r2 = dot(rel, rel) / (KOI * KOI);
        if (r2 > 0.64) continue;
        vec3 f = koi(bedPx, c, h, KOI, cycle(1.0) * 1.5 + float(k) * 0.4, aa);
        float u = dot(rel, h) / KOI;
        float mark = smoothstep(0.05, 0.3, wave(u * 1.6 + float(k) * 0.31 + 0.1) + 0.7 * wave(dot(rel, vec2(-h.y, h.x)) / KOI * 2.4 + float(k) * 0.5));
        vec3 skin = mix(GOLD, VERMILION, mark) * (1.0 - 0.45 * f.z * f.z) * (0.95 - 0.35 * u);
        col += GOLD * max(1.0 - r2 * 2.2, 0.0) * (spread > 0.0 ? 0.14 : 0.05);
        col = mix(col, mix(skin, JADE, 0.1), f.x * 0.94);
        col = mix(col, mix(GOLD, PEARL, 0.55) * 0.85, f.y * (1.0 - f.x) * 0.5);
    }

    // Specular glints on real bouncing waves + subtle standing ripples.
    float waveGlint = max(dot(waveGrad, SUN), 0.0);
    float waveCrest = smoothstep(0.04, 0.32, waveGlint) * (spread > 0.0 ? 0.35 : 0.95);
    float ripple = rings * wave(phase) + answered + wake + simHeight * 0.65;
    float crest = rings * max(1.0 - abs(fract(phase) - 0.25) * RING / (1.2 * pixel), 0.0);
    col += AQUA * (crest * 0.28 + waveCrest * 0.52 + simFoam * 0.16 + max(ripple, 0.0) * 0.05 + max(wake, 0.0) * 0.20);
    col += PEARL * pow(clamp(waveGlint * 1.6, 0.0, 1.0), 3.0) * (spread > 0.0 ? 0.08 : 0.42);

    if (dFocus > 0.0 && dFocus < 100.0) {
        float x = 1.0 - dFocus / 100.0;
        light += mix(JADE, GOLD, 0.6) * x * x * x * focusAlpha * (0.10 + 0.04 * wave(cycle(8.0)) + 0.14 * voice + 0.28 * windowFlare(focusedIndex, 0.7));
    }
    float below;
    if (atBar(px, below)) light += JADE * glowLine(abs(below), 1.1) * 0.2;

    col += light * (1.0 - col);
    return vec4(spread > 0.0 ? underGlass(col) : col, 1.0);
}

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
    float splash = clamp(abs(w.impact), 0.0, 1.0);
    vec3 tint = focus ? mix(JADE, GOLD, 0.2 + 0.65 * high) : mix(vec3(0.16, 0.36, 0.40), vec3(0.28, 0.54, 0.56), high);
    tint = mix(tint, AQUA, splash * 0.45);
    float halo = focus ? exp(-max(d, 0.0) / 10.0) * step(0.0, d) * (0.20 + 0.14 * w.lift + 0.24 * windowFlare(w.i, 0.7) + 0.20 * splash) : splash * exp(-max(d, 0.0) / 8.0) * step(0.0, d) * 0.24;
    vec3 col = behind * 1.35 * side * 0.85 + tint * rim * glint + tint * halo;
    float a = clamp(max(max(side * 0.85, rim * glint), halo), 0.0, 1.0);
    return vec4(col, a);
}
