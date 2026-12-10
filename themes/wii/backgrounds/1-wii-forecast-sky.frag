// omarchy-cinema contract 19
// Wii, Forecast Sky: the Wii Forecast Channel's daylight. A deep cerulean
// zenith fading to a pale horizon, a soft sun bloom high on the left, slow
// sculpted cumulus banks lit white on top and shaded blue beneath, and the
// curved limb of the forecast globe glowing along the foot. Windows answer
// it exactly as on the System Menu: milk-white acrylic, a crisp Wii cyan
// ring on focus, porcelain wakes while dragged, and the disc-slot cyan
// glow breathing along the foot while dictating.

const vec3 PORCELAIN = vec3(0.960, 0.968, 0.982);
const vec3 ZENITH = vec3(0.330, 0.590, 0.870);
const vec3 SKY_MID = vec3(0.600, 0.790, 0.950);
const vec3 HORIZON = vec3(0.880, 0.935, 0.985);
const vec3 CLOUD_SHADE = vec3(0.690, 0.775, 0.880);
const vec3 GLOBE = vec3(0.640, 0.800, 0.935);
const vec3 STRIPE = vec3(0.715, 0.732, 0.756);
const vec3 BEVEL_RIM = vec3(0.515, 0.542, 0.580);
const vec3 SHADOW = vec3(0.285, 0.340, 0.425);
const vec3 WII_CYAN = vec3(0.080, 0.625, 0.865);
const vec3 WII_GLOW = vec3(0.340, 0.825, 0.980);
const vec3 BAR_GRAY = vec3(0.835, 0.880, 0.930);
const vec2 LIGHT_DIR = vec2(-0.15, -0.989);

// A thin painted stroke `d` px away, `w` wide: 1 on the line.
float stroke(float d, float w) {
    return 1.0 - smoothstep(w * 0.4, w * 1.4, d);
}

// Four octaves of soft value noise: the cumulus body.
float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int o = 0; o < 4; o++) {
        v += a * noise(p);
        p = p * 2.03 + vec2(17.1, 9.4);
        a *= 0.5;
    }
    return v;
}

// Cloud density at uv: three banks riding slow arcs across the sky, puffed
// by noise that circles without a seam. Above 0.6 is cloud.
float density(vec2 uv, vec2 drift) {
    vec2 q = vec2(uv.x * resolution.x / resolution.y, uv.y);
    float arc1 = 0.20 + 0.05 * sin(uv.x * 2.4 + 0.6);
    float arc2 = 0.46 + 0.06 * cos(uv.x * 1.9 - 0.4);
    float arc3 = 0.66 + 0.04 * sin(uv.x * 3.1 + 1.7);
    float bank = exp(-pow((uv.y - arc1) * 9.0, 2.0)) * 0.85
               + exp(-pow((uv.y - arc2) * 8.0, 2.0)) * 0.62
               + exp(-pow((uv.y - arc3) * 10.0, 2.0)) * 0.48;
    return fbm(q * vec2(2.3, 3.8) + drift) * 0.95 + bank * 0.42;
}

// The Forecast Channel sky, with the studio's hairlines and the voice's
// disc-slot glow.
vec3 forecastSky(vec2 px, float leanX, float ripple) {
    vec2 uv = px / resolution;
    vec3 col = mix(ZENITH, SKY_MID, smoothstep(0.0, 0.50, uv.y));
    col = mix(col, HORIZON, smoothstep(0.42, 0.88, uv.y));

    // Soft daylight sun bloom, high on the left.
    vec2 sp = (uv - vec2(0.16 + leanX * 0.02, 0.10)) * vec2(resolution.x / resolution.y, 1.0);
    float sun = dot(sp, sp);
    col = mix(col, vec3(1.0, 0.995, 0.97), clamp(exp(-sun * 7.0) * 0.45 + exp(-sun * 60.0) * 0.30 + smoothstep(0.0034, 0.0012, sun) * 0.60, 0.0, 1.0));

    // Sculpted cumulus: lit white where the cloud faces the sun, shaded
    // blue where it turns away and on its underside.
    vec2 drift = orbit(60.0, 0.45) + vec2(leanX * 0.12, 0.0);
    float dens = density(uv, drift);
    float c = smoothstep(0.60, 0.68, dens);
    if (c > 0.002) {
        float toSun = density(uv + vec2(-0.010, -0.030), drift);
        float lit = clamp(0.80 + (dens - toSun) * 4.0 - (dens - 0.60) * 0.9, 0.0, 1.0);
        vec3 cloud = mix(CLOUD_SHADE, vec3(1.0), lit);
        col = mix(col, cloud, c * 0.94);
    }

    // The forecast globe's curved limb along the foot: a bright atmosphere
    // rim over a pale blue sphere with faint latitude arcs.
    vec2 g = (uv - vec2(0.5, 2.55)) * vec2(resolution.x / resolution.y, 1.0);
    float limb = length(g) - 1.70;
    float globe = smoothstep(0.004, -0.004, limb);
    float lat = 1.0 - smoothstep(0.0, 0.0035, abs(fract(-limb * 22.0) - 0.5) / 22.0);
    vec3 sphere = mix(GLOBE, HORIZON, 0.35) * (1.0 - 0.10 * smoothstep(0.0, -0.16, limb));
    sphere = mix(sphere, vec3(1.0), lat * 0.18 * smoothstep(-0.005, -0.03, limb));
    col = mix(col, sphere, globe);
    col = mix(col, vec3(1.0), exp(-abs(limb) * 150.0) * 0.80);
    col = mix(col, vec3(0.80, 0.94, 1.0), exp(-max(limb, 0.0) * 30.0) * (1.0 - globe) * 0.45);

    // Whisper-subtle Wii hairlines, smoothed out as frost coarsens.
    float fade = 1.0 - smoothstep(0.8, 3.0, spread);
    if (fade > 0.0) {
        float hairline = 1.0 - smoothstep(0.25, 0.85, abs(mod(px.y, 6.0) - 3.0));
        col = mix(col, vec3(1.0), 0.08 * hairline * fade);
        if (ripple > 0.01) {
            col = mix(col, vec3(1.0), hairline * min(ripple, 1.0) * 0.34 * fade);
        }
    }

    // The Wii disc slot: a crisp cyan bar along the foot while dictating.
    if (voice > 0.005) {
        float fromFoot = max(resolution.y - px.y, 0.0);
        float across = abs(uv.x - 0.5);
        float slot = 1.0 - smoothstep(0.20, 0.215, across);
        float span = exp(-pow(across * 2.4, 2.0));
        float spill = exp(-fromFoot / (40.0 + 80.0 * voice)) * span * voice;
        col = mix(col, WII_GLOW, clamp(spill * 0.70, 0.0, 0.70));
        col = mix(col, WII_CYAN, exp(-fromFoot / 9.0) * mix(span, slot, 0.7) * voice * 0.90);
        col = mix(col, WII_GLOW, stroke(fromFoot, 4.0) * slot * voice);
        col = mix(col, vec3(0.86, 0.98, 1.0), stroke(fromFoot, 1.2) * slot * voice * 0.85);
    }
    return col;
}

// One-shot answers to desktop impulses: x = porcelain lift, y = Wii cyan ink,
// z = hairline catch. Calm at rest; pulses once on focus, open, close, land.
vec3 answers(vec2 px) {
    vec3 a = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.2) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            float front = closingFront(px, e);
            if (front > 120.0) continue;
            float g = swell(age, 0.08, 0.85);
            a.x += exp(-front / 26.0) * 0.36 * g;
            a.y += stroke(front, 1.8) * 0.58 * g;
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 360.0) continue;
        if (kind == OPEN) {
            if (age > 0.7) continue;
            float on = openingFront(d, age);
            float g = swell(age, 0.12, 0.7);
            a.y += (stroke(on, 2.0) * 0.74 + 0.24 * exp(-on / 14.0)) * g;
            a.x += exp(-on / 18.0) * 0.42 * g;
        } else if (kind == LAND) {
            float front = d - age * 420.0;
            float g = (1.0 - smoothstep(0.0, 1.2, age)) * exp(-age * 1.6) * e.w;
            a.x += (exp(-abs(front) / 22.0) * 0.84 + exp(-abs(front) / 72.0) * 0.28) * g;
            a.y += (stroke(abs(front - 14.0), 2.4) * 0.78 + 0.30 * exp(-abs(front - 14.0) / 20.0)) * g;
            a.z += exp(-abs(front) / 56.0) * 1.5 * g;
        } else if (kind == FOCUS) {
            a.y += 0.65 * focusWarmth(d, e);
            a.x += 0.24 * focusWarmth(d, e);
        }
    }
    return a;
}

// A moving window's wake: crisp porcelain motion ribbons with pale Wii cyan
// fringes and faint trailing outlines while dragged.
void wake(vec2 px, Window w, inout float trail, inout float cyanTrail) {
    vec2 v = w.velocity;
    float speed = length(v);
    if (speed < 40.0) return;
    float k = wakeStrength(w, 1200.0);
    vec4 r = w.rect;
    vec2 tail = -v * 0.26;
    for (int c = 0; c < 4; c++) {
        vec2 a = r.xy + r.zw * vec2(float(c & 1), float(c >> 1));
        float t = clamp(dot(px - a, tail) / max(dot(tail, tail), 1e-3), 0.0, 1.0);
        float dist = segment(px, a, a + tail);
        float width = 2.0 + 14.0 * t;
        trail += exp(-dist / width) * (1.0 - t) * 0.90 * k;
        cyanTrail += exp(-dist / (width * 2.2)) * (1.0 - t) * 0.52 * k;
    }
    for (int g = 1; g <= 3; g++) {
        float d = rectDistance(px, ago(w, 0.05 * float(g)), w.rounding);
        cyanTrail += stroke(abs(d - 4.0), 1.4) * (1.0 - 0.28 * float(g)) * k * 0.42;
    }
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float near = 0.0, lifted = 0.0, focusRounding = 0.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float d = max(w.d, 0.0);
        near += exp(-d / 75.0);
        if (w.lift > 0.0) lifted = max(lifted, w.lift * exp(-d / 120.0) * w.alpha);
        if (w.i == focusedIndex) focusRounding = w.rounding;
    }
    float nearest = seen.nearest;
    float inside = 1.0 - smoothstep(-1.0, 1.0, nearest);
    near = clamp(near, 0.0, 1.0);

    vec3 a = answers(px);
    float leanX = clamp(focusVelocity().x * 0.0005, -1.0, 1.0);
    vec3 studio = forecastSky(px, leanX, a.z);
    vec3 col = studio;

    if (nearest > -1.0) {
        col = mix(col, PORCELAIN, near * 0.14 + lifted * 0.18);

        // Soft studio drop shadows beneath floating channel windows + drag wakes.
        float shadow = 0.0, trail = 0.0, cyanTrail = 0.0;
        left = windowsAt(px);
        for (int i = -1; next(left, i);) {
            Window w = window(px, i);
            shadow = max(shadow, windowShadow(px, w, vec2(0.0, 1.0), 12.0 + 22.0 * w.lift, 16.0 + 28.0 * w.lift));
            wake(px, w, trail, cyanTrail);
        }
        col = mix(col, SHADOW, 0.38 * shadow);

        // One soft Wii cyan bloom outside the focused window, following its
        // true rounded contour; calm at rest, flaring once on focus impulse.
        float fd = focusAlpha > 0.0 ? rectDistance(px, focused, focusRounding) : FAR;
        if (fd > -1.0 && fd < 42.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.5) : 0.0;
            float bloom = exp(-max(fd, 0.0) / 14.0) * (0.30 + 0.22 * flare) * focusAlpha;
            col = mix(col, WII_GLOW, clamp(bloom, 0.0, 0.65));
        }

        // Brief impulse answers and moving wakes, kept clear of window edges.
        float clear = smoothstep(5.0, 15.0, nearest);
        col = mix(col, WII_CYAN, min(a.y + cyanTrail, 1.0) * 0.82 * clear);
        col = mix(col, vec3(1.0), min(a.x + trail, 1.0) * 0.84);
    }

    // Milk-white Wii acrylic glass: half porcelain, half the frosted studio,
    // so the ribbons glow through the pane while ink keeps 15:1, and the
    // focused cyan bloom bleeds gently ~36 px inside the glass rim.
    if (inside > 0.0) {
        vec3 milk = mix(studio, PORCELAIN, 0.56);
        col = mix(col, milk, inside);
    }
    int over = seen.over;
    if (over >= 0) {
        Window o = window(px, over);
        vec4 r = o.rect;
        float topSheen = exp(-max(px.y - r.y, 0.0) / 90.0);
        float aWin = o.alpha * inside;
        col = mix(col, vec3(1.0), (0.48 * glassStreak(px, r) + 0.16 * topSheen) * aWin);
        if (over == focusedIndex && focusAlpha > 0.0) {
            float inward = max(-edgeDistance(o), 0.0);
            float innerBloom = exp(-inward / 34.0) * 0.22 * focusAlpha;
            col = mix(col, WII_GLOW, innerBloom * aWin);
        }
    }

    // Top taskbar: glossy Wii porcelain-to-silver acrylic bevel with a crisp
    // pure-white lower specular lip above a machined silver-slate hairline.
    float below;
    if (atBar(px, below)) {
        float barGrad = clamp(px.y / max(reserved.x, 1.0), 0.0, 1.0);
        vec3 barShade = mix(PORCELAIN, BAR_GRAY, smoothstep(0.0, 1.0, barGrad));
        col = mix(col, barShade, 0.74 * step(below, 0.0));
        col = mix(col, vec3(1.0), stroke(abs(below + 1.5), 1.0) * 0.82);
        col = mix(col, BEVEL_RIM, stroke(abs(below), 1.25) * 0.88);
    }

    return vec4(col, 1.0);
}

// Each window's edge (specs/depth.md, part 2): tactile brushed silver acrylic
// channel bevel at rest, and one crisp 3 px dual-tone Wii cyan ring with soft
// bloom on focus, lit smoothly by the edge normal against overhead studio light.
vec4 frame(vec2 px, Window w) {
    vec4 r = w.rect;
    float d = edgeDistance(w);
    if (d < -2.0 || d > 18.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, r, w.rounding);
    float flare = windowFlare(w.i, 0.7);
    float breath = focus ? voice : 0.0;

    float topLight = max(dot(n, LIGHT_DIR), 0.0);
    vec3 silverRim = mix(vec3(0.50, 0.54, 0.59), vec3(0.76, 0.79, 0.83), topLight);
    vec3 focusRim = mix(WII_CYAN, WII_GLOW, 0.35 * topLight + 0.25 * breath);
    vec3 tint = focus ? focusRim : silverRim;

    float edge = glassSide(d, 4.5);
    vec3 bent = mix(worldAt(px + n * 8.0).rgb, vec3(1.0), 0.32);

    // Rest: crisp silver acrylic rim + overhead inner white bevel highlight.
    // Focus: crisp 3 px Wii cyan ring + soft radiant cyan bloom.
    float line = focus
        ? (1.0 - smoothstep(1.1, 2.25, abs(d - 1.25))) * 0.98
        : (1.0 - smoothstep(0.35, 1.15, abs(d - 0.5))) * 0.88;
    // The acrylic slab's inner lip: white where it faces the studio light,
    // brushed silver on its underside, so every pane reads as thick.
    float facing = dot(n, LIGHT_DIR);
    float innerLip = (1.0 - smoothstep(0.2, 1.1, abs(d + 0.8))) * (0.45 + 0.55 * abs(facing)) * (focus ? 0.55 : 0.80);
    vec3 lipTint = mix(BEVEL_RIM, vec3(1.0), smoothstep(-0.35, 0.25, facing));
    float glint = line * pow(topLight, 3.0) * (focus ? 0.55 : 0.70);
    float halo = focus ? exp(-max(d, 0.0) / 9.0) * step(0.0, d) * (0.28 + 0.20 * flare + 0.16 * breath) : 0.0;

    float a = clamp(max(max(edge * 0.80, max(line, innerLip * 0.70)), halo), 0.0, 1.0);
    vec3 col = bent * edge * 0.80 * (1.0 - line) + tint * line + vec3(1.0) * glint + lipTint * innerLip * 0.62 + WII_GLOW * halo;
    return vec4(min(col, vec3(a)), a);
}
