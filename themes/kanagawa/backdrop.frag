// omarchy-cinema contract 18
// Kanagawa: a black lacquer basin of night water, seen from above under a
// high moon. Sumi and Prussian-blue ink float in it as suminagashi, drawn out
// into filaments by slow curl currents. The water's swells tilt its surface,
// so the moon's sheen and a cool sky Fresnel slide across it, and the ink
// below bends through every slope. Fine maki-e gold leaf rides the currents
// and flashes only where a swell tips a flake toward the moon. Dragging or
// resizing a window stirs the basin (stepField): the water parts, its wake
// curls the ink and gathers leaf, and a dropped window rings the surface.

const vec3 ABYSS    = vec3(0.051, 0.059, 0.086); // #0d0f16
const vec3 SUMI     = vec3(0.086, 0.086, 0.114); // #16161d
const vec3 INK_BLUE = vec3(0.122, 0.184, 0.275); // #1f2f46
const vec3 PRUSSIAN = vec3(0.176, 0.310, 0.404); // #2d4f67
const vec3 MIST     = vec3(0.494, 0.612, 0.847); // #7e9cd8
const vec3 MOON     = vec3(0.863, 0.843, 0.729); // #dcd7ba
const vec3 PARCH    = vec3(0.784, 0.753, 0.576); // #c8c093
const vec3 LEAF     = vec3(0.902, 0.765, 0.518); // #e6c384
const vec3 HAIRLINE = vec3(0.330, 0.330, 0.427);
const vec3 LUMA     = vec3(0.2126, 0.7152, 0.0722);
const float CEILING = 0.26;
// Toward the moon (x right, y down the screen, z up), and the eye above the
// basin, both in screen heights from its middle: the moon's glade lies up
// and to the right of the middle.
const vec3 LIGHT    = vec3(0.27, -0.23, 0.934);
const vec3 EYE      = vec3(0.0, 0.15, 1.25);
const float LEAF_CELL = 13.0;

vec3 underGlass(vec3 c) {
    float y = sqrt(dot(c * c, LUMA)), knee = CEILING * 0.55;
    if (y <= knee) return c;
    float t = (y - knee) / (CEILING - knee);
    return c * ((knee + (CEILING - knee) * t / (1.0 + t)) / y);
}

// Value noise and its gradient, eased by a quintic so the currents built
// from its curl bend smoothly instead of kinking at its lattice.
vec3 noised(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
    float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
    float k = a - b - c + d;
    return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * (vec2(b - a, c - a) + k * u.yx));
}

// The basin's current at px, `o` field texels away, and how much it spreads
// out there.
vec2 currentAt(vec2 px, vec2 o) {
    return fieldOffset(px, o).ba;
}
float spreading(vec2 px, vec2 o) {
    return 0.5 * (currentAt(px, o + vec2(1.0, 0.0)).x - currentAt(px, o - vec2(1.0, 0.0)).x
                + currentAt(px, o + vec2(0.0, 1.0)).y - currentAt(px, o - vec2(0.0, 1.0)).y);
}

// Persistent basin (RGBA16F at 1/4 res): r the water's height, g its height
// a step ago (a damped wave equation whose viscosity stills the finest
// ripples first), ba the surface current in field texels a step, carried
// along itself so a wake curls, and kept from piling into shocks by easing
// where it converges. A moving window drags the water along its edges, a
// resizing one pushes it out from them, a landing one drops into it.
vec4 stepField(vec2 px) {
    vec4 c = fieldAt(px);
    vec4 l = fieldOffset(px, vec2(-1.0, 0.0)), r = fieldOffset(px, vec2(1.0, 0.0));
    vec4 u = fieldOffset(px, vec2(0.0, -1.0)), d = fieldOffset(px, vec2(0.0, 1.0));
    float texel = resolution.x / max(fieldSize.x, 1.0);
    float h = max(dt, 1.0 / 240.0) / texel;

    vec2 ease = vec2(spreading(px, vec2(1.0, 0.0)) - spreading(px, vec2(-1.0, 0.0)),
                     spreading(px, vec2(0.0, 1.0)) - spreading(px, vec2(0.0, -1.0))) * 0.5;
    vec2 flow = (mix(currentAt(px, -c.ba), (l.ba + r.ba + u.ba + d.ba) * 0.25, 0.2) + ease * 0.25) * 0.994;
    float lap = l.r + r.r + u.r + d.r - 4.0 * c.r;
    float lapPrev = l.g + r.g + u.g + d.g - 4.0 * c.g;
    vec2 uv = px / resolution;
    float border = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
    float height = (2.0 * c.r - c.g + 0.2 * lap + 0.1 * (lap - lapPrev)) * mix(0.93, 0.993, smoothstep(0.0, 0.03, border));

    float drive = 0.0, inside = 0.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        float e = edgeDistance(w);
        if (e > 120.0) continue;
        vec2 v = w.velocity * h;
        float moving = smoothstep(20.0 * h, 80.0 * h, length(v));
        // The water the window's edge drags along: a boundary layer either
        // side of it, which sheds into the wake as the window passes.
        float drag = exp(-abs(e) / 30.0) * smoothstep(-40.0, -8.0, e) * w.alpha * moving;
        flow = mix(flow, v, drag * 0.3);
        vec2 n = edgeNormal(px, w.rect, w.rounding);
        float rim = exp(-abs(e) / 22.0) * w.alpha;
        float sizing = abs(n.x) * w.sizeVelocity.x + abs(n.y) * w.sizeVelocity.y;
        flow += n * sizing * h * rim * 0.5;
        drive += rim * (clamp((dot(n, w.velocity) + sizing) / 1000.0, -0.5, 0.5) * 0.006 + w.impact * 0.02);
        inside = max(inside, w.alpha * smoothstep(0.0, -24.0, e));
    }

    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        if (e.z > 0.16) break;
        int kind = impulseKinds[k];
        float dist = kind == CLOSE ? length(px - e.xy) - 24.0 : impulseDistance(px, k);
        if (abs(dist) < 48.0) {
            float s = 0.5 + 0.5 * cos(dist / 48.0 * 3.14159);
            drive += (kind == CLOSE ? -1.0 : 1.0) * s * e.w * (kind == LAND ? 0.012 : 0.006) * (1.0 - e.z / 0.16);
        }
    }
    if (voice > 0.005 && focusAlpha > 0.0) {
        float df = abs(rectDistance(px, focused, 8.0));
        if (df < 40.0) drive += (1.0 - df / 40.0) * voice * focusAlpha * 0.05 * sin(cycle(0.4) * TAU);
    }

    height = clamp(mix(height + drive, height * 0.7, inside * 0.85), -1.4, 1.4);
    return vec4(height, c.r, clamp(flow, vec2(-3.0), vec2(3.0)));
}

// The basin's own swells at b (screen heights): their slope. Two long swells
// from the north-west, bent by a slow noise so their crests never run
// straight, under wind ripples.
vec2 swells(vec2 b) {
    float bend = noised(b * 0.9 + orbit(720.0, 0.6)).x;
    vec2 d1 = vec2(0.83, 0.56), d2 = vec2(0.42, 0.91);
    float p1 = dot(d1, b) * (TAU / 0.62) - cycle(20.0) * TAU + bend * 2.6;
    float p2 = dot(d2, b) * (TAU / 0.41) - cycle(15.0) * TAU + bend * 1.8;
    vec2 slope = d1 * cos(p1) * 0.018 + d2 * cos(p2) * 0.012;
    // Wind ripples: short crests fanned round the wind, only in the patches
    // gusts touch (glassy calm between), their phase bent so no crest runs
    // straight.
    float breeze = noised(b * 2.6 - orbit(600.0, 1.5) + 4.0).x;
    float gust = 0.12 + 1.5 * smoothstep(0.3, 0.85, breeze);
    float warp = (breeze + bend) * 0.9 + noised(b * 5.0 + orbit(360.0, 2.0) + 9.0).x * 0.6;
    const vec4 R[6] = vec4[6](vec4(-0.30, 0.090, 10.0, 0.020), vec4(0.28, 0.066, 8.0, 0.018), vec4(-0.08, 0.049, 6.0, 0.016),
                              vec4(0.45, 0.037, 5.0, 0.013), vec4(-0.50, 0.028, 4.0, 0.011), vec4(0.12, 0.021, 3.0, 0.009));
    for (int n = 0; n < 6; n++) {
        float a = 0.6 + R[n].x;
        vec2 dir = vec2(cos(a), sin(a));
        float ph = dot(dir, b) * (TAU / R[n].y) - cycle(R[n].z) * TAU + warp * (1.0 + 0.5 * float(n));
        slope += dir * cos(ph) * R[n].w * gust;
    }
    return slope;
}

// The ink at b: suminagashi rings, sumi and Prussian blue, in plumes the
// currents have drawn out. x the plume, y the ring's ink, z how sumi-dark it
// is, w the plume's misty heart; `carried` is how far the currents moved the
// point, so the leaf rides with the ink.
vec4 ink(vec2 b, vec2 stir, float fine, out vec2 carried) {
    // Two passes of curl currents, broad then fine, each drifting round its
    // own slow orbit: rings dropped on the water are drawn out into
    // filaments and folded where the currents shear.
    vec2 q = b * 1.4 + stir;
    vec3 c = noised(q * 0.8 + orbit(900.0, 1.4) + 11.0);
    float broad = c.x;
    q += vec2(c.z, -c.y) * 0.42;
    c = noised(q * 1.7 - orbit(600.0, 1.1) + 3.7);
    q += vec2(c.z, -c.y) * 0.17;
    carried = q - b * 1.4;

    // Suminagashi: concentric rings round three drops, pressed together
    // where their rings meet, each ring's width set by how the drop spread.
    vec2 d1 = q - vec2(-0.55, -0.20) - orbit(3600.0, 0.3), d2 = q - vec2(0.75, 0.35), d3 = q - vec2(0.10, 0.62);
    float s = -log(exp(-6.0 * length(d1)) + exp(-6.0 * length(d2)) + exp(-6.0 * length(d3))) / 6.0;
    vec3 jitter = noised(q * 2.3 + 5.0);
    float ring = pow(max(s, 0.0), 0.75) * 24.0 + jitter.x * 1.4;
    float edge = 0.5 + 0.22 * (c.x - 0.5);
    float band = smoothstep(edge - 0.28, edge + 0.28, 0.5 + 0.5 * cos(ring * TAU));
    // Where the currents stretch a ring it thins and pales, as ink does.
    band *= (1.0 - 0.7 * smoothstep(0.03, 0.12, fwidth(ring))) * (0.35 + 0.9 * jitter.x);
    float tone = 0.5 + 0.5 * cos(ring * TAU * 0.5 + jitter.x * 2.0);
    float plume = noised(q * 0.75 + 7.0).x * 0.65 + broad * 0.35;
    return vec4(smoothstep(0.3, 0.75, plume), mix(0.45, band, fine), mix(0.5, tone, fine), smoothstep(0.6, 0.85, plume));
}

// The sky the water mirrors along r: indigo dark overhead, a little lighter
// toward the horizon, the moon's halo round LIGHT.
vec3 sky(vec3 r) {
    vec3 c = mix(INK_BLUE * 0.75, ABYSS, smoothstep(0.1, 0.9, r.z));
    float m = max(dot(r, LIGHT), 0.0);
    return c + mix(PARCH, MIST, 0.4) * (exp((m - 1.0) * 30.0) * 0.35 + exp((m - 1.0) * 6.0) * 0.04);
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float shadow = 0.0, focusRounding = 0.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        if (w.i == focusedIndex) focusRounding = w.rounding;
        float elev = clamp(w.lift - w.impact * 0.25, 0.0, 1.2);
        shadow = max(shadow, windowShadow(px, w, -LIGHT.xy, 12.0 + 20.0 * elev, 18.0 + 26.0 * elev));
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    float fine = 1.0 - smoothstep(1.0, 4.0, spread);
    float pixel = max(spread, 1.0);

    vec2 b = (px - 0.5 * resolution - parallax * 0.2) / resolution.y;
    vec4 sim = fieldAt(px);
    float texelB = resolution.x / max(fieldSize.x, 1.0) / resolution.y;
    vec2 wave = vec2(fieldOffset(px, vec2(1.5, 0.0)).r - fieldOffset(px, vec2(-1.5, 0.0)).r,
                     fieldOffset(px, vec2(0.0, 1.5)).r - fieldOffset(px, vec2(0.0, -1.5)).r) / (3.0 * texelB);

    // The surface: its swells, the waves the windows made and the answers'
    // rings, as one slope. The windows' waves tilt it by at most a few
    // degrees, so they move the moonlight without shattering it.
    wave *= 0.0013;
    vec2 slope = swells(b) * (1.0 + voice * 0.4) + wave * (0.06 / (0.06 + length(wave)));
    vec3 shine = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        if (e.z > 2.4) break;
        float d = kind == CLOSE ? length(px - e.xy) - 30.0 : impulseDistance(px, k);
        if (d < -2.0) continue;
        vec2 out_ = kind == CLOSE ? normalize(px - e.xy + 1e-4) : edgeNormal(px, impulseRect(k), 8.0);
        if (kind == LAND || kind == CLOSE) {
            // A damped train of crests: the leading one sharpest, those
            // behind it fading, all spreading out from the window's edge.
            float front = max(d, 0.0) - e.z * (kind == LAND ? 280.0 : 220.0);
            float env = exp(-max(front, 0.0) * max(front, 0.0) / 300.0) * exp(min(front, 0.0) / 110.0)
                      * (kind == LAND ? e.w * exp(-e.z * 1.2) : swell(e.z, 0.08, 2.0) * 0.6);
            slope += out_ * env * sin(front / 9.0) * 0.14 * smoothstep(-2.0, 12.0, d);
            shine += LEAF * env * env * 0.03;
        } else if (kind == OPEN) {
            float g = swell(e.z, 0.15, 0.9);
            shine += MOON * exp(-openingFront(max(d, 0.0), min(e.z, 0.7)) / 18.0) * g * 0.10;
        } else if (kind == FOCUS) {
            shine += mix(PARCH, LEAF, 0.5) * focusWarmth(max(d, 0.0), e) * 0.22;
        }
    }
    vec3 n = normalize(vec3(-slope, 1.0));

    // The ink, seen through the surface: bent by its slope, carried by the
    // currents the windows left.
    vec2 current = sim.ba * (resolution.x / max(fieldSize.x, 1.0)) / resolution.y;
    vec2 carried;
    vec4 k = ink(b - slope * 0.05, -current * 9.0, fine, carried);
    float stirred = smoothstep(0.35, 1.8, length(sim.ba));

    float depth = length((b - vec2(0.15, -0.05)) * vec2(0.75, 1.1));
    vec3 below = mix(SUMI, ABYSS, smoothstep(0.15, 0.85, depth));
    vec3 inkCol = mix(mix(INK_BLUE, PRUSSIAN, 0.7), ABYSS * 0.7, k.z * 0.75);
    inkCol = mix(inkCol, mix(PRUSSIAN, MIST, 0.3), k.w * (1.0 - k.z) * 0.4);
    vec3 under = mix(below, inkCol, k.y * (0.07 + 0.62 * k.x) * (1.0 - 0.45 * smoothstep(0.4, 1.0, depth)));
    under = mix(under, mix(PRUSSIAN, MIST, 0.25), stirred * 0.12);

    // Moonlight on the surface: the sky by Fresnel, the moon's broad sheen
    // and its sharp glints where a slope faces it.
    vec3 p3 = vec3(b, 0.0);
    vec3 view = normalize(EYE - p3);
    vec3 half_ = normalize(LIGHT + view);
    float facing = max(dot(n, view), 0.0);
    float fresnel = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
    vec3 r = reflect(-view, n);
    float nh = max(dot(n, half_), 0.0);
    float sheen = exp((nh - 1.0) / 0.05) * 0.07 + exp((nh - 1.0) / 0.0014) * 0.06;
    float glint = exp((nh - 1.0) / 0.00016) * mix(1.0, 0.35, 1.0 - fine);
    vec3 col = under * (1.0 - fresnel) + sky(r) * fresnel * 3.0;
    // The rough sheen: every slope turned toward the moon catches a little
    // of it, so swells and rings read across the whole basin.
    float rough = max(dot(n, LIGHT) - LIGHT.z, -0.05);
    col += mix(MIST, MOON, 0.65) * (sheen + rough * 0.6) + MOON * glint * 0.9;

    // Gold leaf, a few flakes a cell, riding where the ink is carried and
    // gathered by the eddies a window leaves.
    vec2 lp = (px + carried * resolution.y / 1.4 - current * resolution.y * 4.0) / LEAF_CELL + vec2(60.0, 20.0) * cycle(600.0);
    vec2 cell = floor(lp);
    float h0 = hash(cell);
    float present = 0.006 + 0.16 * k.x * k.y * (1.0 - k.y) * 4.0 * fine + 0.12 * stirred;
    if (h0 < present && fine > 0.0) {
        vec2 h1 = vec2(hash(cell + 17.3), hash(cell + 41.9));
        vec2 at = (fract(lp) - 0.25 - 0.5 * h1) * LEAF_CELL;
        float a = h0 * 97.0;
        vec2 local = mat2(cos(a), sin(a), -sin(a), cos(a)) * at;
        float size = 0.9 + 2.4 * pow(fract(h0 * 53.1), 2.0);
        float cover = clamp((1.0 - length(local / vec2(size, size * 0.55))) * size * 0.55 / pixel + 0.5, 0.0, 1.0);
        vec2 tilt = (h1 - 0.5) * 0.7 + 0.12 * vec2(sin(cycle(6.0) * TAU + h0 * 40.0), cos(cycle(8.0) * TAU + h1.x * 40.0));
        vec3 nf = normalize(vec3(-slope * 1.4 + tilt, 1.0));
        float flash = exp((max(dot(nf, half_), 0.0) - 1.0) / 0.0009);
        vec3 leaf = mix(LEAF, PARCH, 0.3) * (0.34 + 0.2 * fract(h0 * 7.0)) + mix(LEAF, MOON, 0.45) * flash * 1.6;
        col = mix(col, leaf, cover * fine);
    }

    // Lacquer grain, fine and restrained.
    float grain = hash(floor(px * 0.85)) - 0.5;
    col *= 1.0 + grain * 0.035 * fine;
    col = mix(col, ABYSS * 0.6, smoothstep(0.55, 1.25, length(b * vec2(0.9, 1.35))) * 0.55);

    // The windows: grounded shadows away from the moon, a parchment-gold
    // breath round the focused one.
    col = mix(col, ABYSS * 0.5, shadow * 0.5);
    float fd = focusAlpha > 0.0 ? rectDistance(px, focused, focusRounding) : FAR;
    if (fd > -1.0 && fd < 60.0) {
        float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.4) : 0.0;
        shine += mix(PARCH, LEAF, 0.3) * exp(-max(fd, 0.0) / 16.0) * (0.06 + 0.10 * flare + 0.08 * voice) * focusAlpha;
    }
    col += shine * smoothstep(-1.0, 4.0, seen.nearest);

    col = mix(col, underGlass(col), spread > 0.0 ? 1.0 : inside);
    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        float top = exp(-max(px.y - o.rect.y, 0.0) / 80.0);
        col = mix(col, PARCH, (0.03 * glassStreak(px, o.rect) + 0.02 * top) * o.alpha * inside);
    }

    float below_;
    if (reserved.x > 0.5 && atBar(px, below_)) {
        col = mix(col, ABYSS, 0.2 * step(below_, 0.0));
        col = mix(col, PRUSSIAN, (1.0 - smoothstep(0.3, 1.1, abs(below_))) * 0.35);
    }
    return vec4(col, 1.0);
}

vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 16.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float flare = windowFlare(w.i, 0.5);
    float surge = clamp(abs(w.impact), 0.0, 1.0);
    vec3 outside = worldAt(px + n * 9.0).rgb;
    float gleam = max(dot(n, normalize(LIGHT.xy)), 0.0);

    float edge = glassSide(d, 4.0);
    vec3 bent = mix(outside, INK_BLUE, 0.25);
    vec3 tint = focus ? mix(MOON, LEAF, 0.25 * (1.0 - gleam)) : mix(HAIRLINE, PRUSSIAN * 1.6, 0.3 * gleam);
    float line = focus
        ? (1.0 - smoothstep(0.5, 1.5, abs(d - 0.7))) * 0.95
        : (1.0 - smoothstep(0.35, 1.1, abs(d - 0.5))) * 0.80;
    float glint = line * gleam * (0.18 + 0.22 * surge);
    float halo = focus ? exp(-max(d, 0.0) / 7.0) * step(0.0, d) * (0.12 + 0.16 * flare + 0.12 * w.lift + 0.20 * surge) : surge * exp(-max(d, 0.0) / 7.0) * step(0.0, d) * 0.18;

    float a = clamp(max(max(edge * 0.6, line), halo), 0.0, 1.0);
    vec3 col = bent * edge * 0.6 * (1.0 - line) + tint * line + MOON * glint + PARCH * halo;
    return vec4(min(col, vec3(a)), a);
}
