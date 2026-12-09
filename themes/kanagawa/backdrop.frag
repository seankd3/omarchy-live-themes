// omarchy-cinema contract 18
// Kanagawa: a moonlit Hokusai sea pulled from woodblocks onto indigo washi.
// A bokashi night wash fades from sumi through Prussian blue to a parchment
// horizon; gilded kasumi bands drift across a dappled harvest moon and the
// flanks of Fuji, whose snow runs down its gullies in scallops. Four strata
// of cut swells roll in, the nearest rising at the lower left into a curling
// barrel whose clawed lip throws spray. Dragging or resizing a window brushes
// sumi washes and sunago gold flecks along the wet paper grain; a landing
// window cracks a kintsugi ripple across the sea.

const vec3 SUMI      = vec3(0.086, 0.086, 0.114); // #16161d
const vec3 LACQUER   = vec3(0.048, 0.050, 0.076);
const vec3 NIGHT     = vec3(0.133, 0.196, 0.286); // #223249
const vec3 INK_BLUE  = vec3(0.122, 0.184, 0.275); // #1f2f46
const vec3 PRUSSIAN  = vec3(0.176, 0.310, 0.404); // #2d4f67
const vec3 CERULEAN  = vec3(0.329, 0.471, 0.612); // #54789c
const vec3 SKYBLUE   = vec3(0.494, 0.612, 0.847); // #7e9cd8
const vec3 PARCHMENT = vec3(0.784, 0.753, 0.576); // #c8c093
const vec3 GOLD      = vec3(0.863, 0.843, 0.729); // #dcd7ba
const vec3 CARP      = vec3(0.902, 0.765, 0.518); // #e6c384
const vec3 KEYLINE   = vec3(0.040, 0.042, 0.062);
const vec3 HAIRLINE  = vec3(0.330, 0.330, 0.427);
const float CEILING  = 0.26;
const float PI       = 3.14159265359;
const float HORIZON  = 0.637;   // the sea's far edge, in screen heights
const float TIP      = 4.2;     // how far round the great wave's lip curls
const vec2 LIGHT     = vec2(-0.35, 1.0); // away from the moon, upper right

float luma(vec3 c) {
    return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

vec3 underGlass(vec3 col, float foam) {
    vec3 c = col * (CEILING * 1.3 / (luma(col) + 0.3));
    return mix(c, PRUSSIAN * (luma(c) / luma(PRUSSIAN)), 0.5 * foam);
}

// Value noise along x that repeats every `period` lattice cells, so a band
// drifting a whole period per cycle() never jumps.
float loopNoise(float x, float period) {
    float i = floor(x), f = fract(x);
    float u = f * f * (3.0 - 2.0 * f);
    return mix(hash(vec2(mod(i, period), 7.1)), hash(vec2(mod(i + 1.0, period), 7.1)), u);
}

// A line `halfWidth` px either side of a signed distance in px, its edge one
// drawn pixel (`ps` logical px) soft.
float inkLine(float dPx, float halfWidth, float ps) {
    return 1.0 - smoothstep(halfWidth - 0.5 * ps, halfWidth + 0.5 * ps, abs(dPx));
}

// Persistent wet-washi buffer (RGBA16F at 1/4 res): r sumi ink, g sunago
// gold leaf, ba the flow the brush left. Ink wicks along the paper's
// horizontal grain three times as far as across it.
vec4 stepField(vec2 px) {
    vec4 cur = fieldAt(px);
    float grain = noise(vec2(px.x * 0.004, px.y * 0.09));
    vec2 drift = vec2(0.30 + 0.25 * grain, 0.03 * sin(px.x * 0.006 + cycle(20.0) * TAU)) + cur.ba * 0.9;
    vec4 adv = fieldOffset(px, -drift);
    float wick = 0.36 + 0.10 * grain;
    vec4 bleed = wick * (fieldOffset(px, vec2(1.0, 0.0)) + fieldOffset(px, vec2(-1.0, 0.0)))
               + (0.5 - wick) * (fieldOffset(px, vec2(0.0, 1.0)) + fieldOffset(px, vec2(0.0, -1.0)));
    vec4 st = mix(mix(cur, adv, 0.45), bleed, 0.24);
    float ink = st.r * 0.980;
    float leaf = st.g * 0.972;
    vec2 flow = st.ba * 0.955;

    float bristle = 0.35 + 0.95 * noise(px * vec2(0.022, 0.08) + orbit(20.0, 1.0));
    float fleck = 0.25 + 1.5 * step(0.62, hash(floor(px / 4.0)));
    float vein = 0.3 + 1.2 * (1.0 - smoothstep(0.0, 0.08, abs(noise(px * 0.035) - 0.5)));
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        float d = edgeDistance(w);
        if (d > 100.0) continue;
        float speed = length(w.velocity);
        float sizing = length(w.sizeVelocity);
        if ((speed > 26.0 || sizing > 26.0) && d > -6.0 && d < 58.0) {
            float k = (min(speed / 1100.0, 1.0) + min(sizing / 1100.0, 1.0)) * exp(-max(d, 0.0) / 20.0) * w.alpha * bristle;
            ink = min(ink + k * 0.34, 1.4);
            leaf = min(leaf + k * 0.20 * fleck * (0.4 + 0.6 * w.lift), 1.2);
            if (speed > 26.0) flow += normalize(w.velocity) * k * 0.22;
        }
        if (abs(w.impact) > 0.04 && abs(d) < 50.0) {
            float k = abs(w.impact) * exp(-abs(d) / 22.0) * w.alpha;
            leaf = min(leaf + k * 0.50 * vein, 1.2);
            ink = min(ink + k * 0.24 * bristle, 1.4);
        }
    }

    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        if (e.z > 0.18) break;
        float d = impulseKinds[k] == CLOSE ? length(px - e.xy) - 24.0 : impulseDistance(px, k);
        if (abs(d) < 36.0) {
            float s = (1.0 - abs(d) / 36.0) * e.w * (1.0 - e.z / 0.18) * bristle;
            ink = min(ink + s * 0.38, 1.4);
            if (impulseKinds[k] == LAND || impulseKinds[k] == FOCUS) leaf = min(leaf + s * 0.36 * vein, 1.2);
        }
    }

    return vec4(clamp(ink, 0.0, 1.4), clamp(leaf, 0.0, 1.2), clamp(flow, vec2(-1.0), vec2(1.0)));
}

// A trochoid swell at x: its height (-1 trough to 1 crest), its phase (0 at
// the crest) and how fast the phase turns along x. Sharp crests over broad
// troughs, as the blocks are cut.
vec3 trochoid(float x, float k, float q, float phase) {
    float a = x * k + phase, th = a;
    for (int n = 0; n < 4; n++) th = a + q * sin(th);
    float c = cos(th);
    return vec3(c, th, k / (1.0 - q * c));
}

// How far a stratum's surface strays from its base, in screen heights, at
// most: its amplitude, swelled by its groups and its ripple.
const float STRAY = 1.35 * 1.24;

// Whether p lies wholly under a stratum's water, where nothing behind it shows.
bool drowned(vec2 p, float base, float amp) {
    return p.y > base + STRAY * amp + 3.0 / resolution.y;
}

// A kasumi band at p: rounded lozenges along a drifting envelope. x its
// cover, y its gilded edge, z how far down through it p is.
vec3 kasumi(vec2 p, float ps, float y, float h, float freq, float period, float seconds, float seed) {
    float n = p.x * freq + cycle(seconds) * period + seed;
    float env = loopNoise(n, period) * 0.75 + loopNoise(n * 2.0 + 3.0, period * 2.0) * 0.25;
    float w = h * sqrt(clamp((env - 0.42) / 0.45, 0.0, 1.0));
    float mid = y + h * 0.7 * (loopNoise(n + 5.5, period) - 0.5);
    float dPx = (abs(p.y - mid) - w) * resolution.y;
    float there = step(1e-5, w);
    float cover = (1.0 - smoothstep(-0.5 * ps, 0.5 * ps, dPx)) * there;
    float rim = inkLine(dPx, 0.9, ps) * there;
    return vec3(cover, rim, clamp((p.y - mid + w) / max(2.0 * w, 1e-5), 0.0, 1.0));
}

// Fuji: concave flanks rising unevenly to a broken crater crown, snow cut in
// scallops down its gullies, its right shoulder caught by the moon.
void fuji(inout vec3 col, vec2 p, float ps, vec3 haze, float fine) {
    float aspect = resolution.x / resolution.y;
    vec2 F = vec2(0.60 * aspect, 0.372);
    float dx = p.x - F.x;
    if (p.y < F.y - 0.01 || p.y > HORIZON + 0.01 || abs(dx) > 0.9) return;
    float side = dx < 0.0 ? 0.30 : 0.24;
    float run = max(abs(dx) - 0.022, 0.0);
    float crown = 1.0 - smoothstep(0.0, 0.05, abs(dx));
    float surf = F.y + 0.30 * (1.0 - exp(-run / side))
               + crown * (0.0045 * (noise(vec2(dx * 240.0, 3.0)) - 0.3) + 0.002 * exp(-dx * dx / 0.00008));
    float below = (p.y - surf) * resolution.y;
    float mountain = smoothstep(-0.5 * ps, 0.5 * ps, below);
    if (mountain <= 0.0) return;

    float ang = atan(dx, p.y - F.y + 0.03);
    float gully = sin(ang * 46.0 + 1.6 * noise(vec2(ang * 9.0, 0.5)));
    vec3 rock = mix(INK_BLUE * 0.82, NIGHT, 0.35 + 0.12 * gully * fine);
    rock = mix(rock, haze, smoothstep(0.47, HORIZON, p.y) * 0.6);

    float tongues = pow(0.5 + 0.5 * cos(dx * 150.0 + 1.3 + 2.5 * noise(vec2(dx * 24.0, 1.0))), 3.0);
    float snowY = F.y + 0.045 + (0.022 + 0.04 * noise(vec2(dx * 38.0, 4.0))) * tongues * (1.0 - smoothstep(0.03, 0.17, abs(dx)))
                + 0.006 * sin(dx * 410.0) * (1.0 - smoothstep(0.0, 0.12, abs(dx)));
    float snowPx = (snowY - p.y) * resolution.y;
    float snow = smoothstep(-0.5 * ps, 0.5 * ps, snowPx);
    vec3 snowCol = mix(GOLD, SKYBLUE, 0.28) * mix(0.74, 1.0, smoothstep(-0.03, 0.03, dx));
    float crevice = smoothstep(0.80, 0.97, gully) * smoothstep(0.012, 0.03, p.y - F.y) * fine;
    snowCol = mix(snowCol, PRUSSIAN, crevice * 0.55);
    vec3 m = mix(rock, snowCol, snow);
    m = mix(m, KEYLINE, inkLine(snowPx, 0.5, ps) * 0.45 * step(0.0, below - 1.0));

    float rim = exp(-max(below, 0.0) / 3.5) * smoothstep(0.0, 0.03, dx) * (1.0 - smoothstep(0.12, 0.40, dx));
    m += PARCHMENT * rim * 0.40;
    m = mix(m, KEYLINE, inkLine(below, 0.6, ps) * 0.55 * (1.0 - rim));
    col = mix(col, m, mountain);
}

// One stratum of cut sea over col: flat-toned blocks following the swell's
// contour with pale cut lines between them, scalloped foam claws on each
// crest, and a sumi keyline of varying weight along the surface.
void stratum(inout vec3 col, inout float foam, vec2 p, float ps, float base, float amp, float waves,
             float q, float seconds, float seed, float keyPx, float haze, vec3 hazeCol, float fine) {
    amp *= 0.55 + 0.8 * noise(vec2(p.x * waves * 0.35 + seed, seed));
    if ((base - 1.24 * amp - p.y) * resolution.y > keyPx + 2.0) return;
    float t = cycle(seconds) * TAU;
    float k = TAU * waves;
    vec3 s = trochoid(p.x, k, q, seed - t);
    vec3 r = trochoid(p.x, k * 2.37, 0.5, seed * 1.9 - 2.0 * t);
    float d = p.y - base + amp * (s.x + 0.24 * r.x);
    float slope = -amp * (sin(s.y) * s.z + 0.24 * sin(r.y) * r.z);
    float flank = inversesqrt(1.0 + slope * slope);
    float dPx = d * resolution.y * flank;

    float root = sqrt(max(d * amp, 1e-9));
    float v = root / amp * 4.2 + 0.35 * sin(s.y);
    float vy = 2.1 / root;
    float cut = abs(v - floor(v + 0.5)) * resolution.y / length(vec2(vy * slope + 0.35 * cos(s.y) * s.z, vy));

    float crest = smoothstep(0.15, 0.92, s.x);
    float claw = pow(0.5 + 0.5 * cos(s.y * 9.0), 2.0);
    float fd = d - amp * crest * (0.18 + 0.58 * claw);
    float fdPx = fd * resolution.y * flank;

    float body = smoothstep(-0.5 * ps, 0.5 * ps, dPx);
    float idx = floor(v);
    vec3 water = mix(CERULEAN, INK_BLUE, clamp(idx / 4.0, 0.0, 1.0));
    water = mix(water, PRUSSIAN, 0.35 * mod(idx, 2.0));
    water = mix(water, mix(SKYBLUE, GOLD, 0.3), inkLine(cut, 0.55, ps) * 0.45 * step(0.6, v) * fine);
    float froth = body * (1.0 - smoothstep(-0.5 * ps, 0.5 * ps, fdPx)) * step(0.02, crest);
    vec3 foamCol = mix(GOLD, PARCHMENT, 0.3 + 0.4 * (1.0 - claw));

    vec3 layer = mix(water, foamCol, froth);
    layer = mix(layer, hazeCol, haze);
    col = mix(col, layer, body);
    float weight = keyPx * (0.55 + 0.9 * noise(vec2(p.x * 14.0 + seed, seed)));
    float key = max(inkLine(dPx, 0.5 * weight, ps), inkLine(fdPx, 0.3 * keyPx, ps) * step(0.02, crest) * body);
    col = mix(col, mix(KEYLINE, hazeCol, haze), key * 0.9);
    foam = max(foam, froth * (1.0 - haze));
}

// The great wave: a spiral band about C, rising from the lower left as a
// thick wall, cresting and thinning into a lip that curls down into its own
// barrel; cut bands follow the curl and converge into the foaming tip,
// and claws curl forward off the front of the lip.
void greatWave(inout vec3 col, inout float foam, vec2 p, float ps, vec2 C, float R0, float fine) {
    float t = cycle(12.0) * TAU;
    vec2 q = p - C;
    if (q.x > 0.30 || q.y < -0.40) return;
    float r = length(q);
    float phi = mod(atan(q.y, q.x) - PI, TAU);
    phi = phi > 4.62 ? phi - TAU : phi;

    float spiral = R0 * exp(-0.2 * phi);
    float back = 1.0 - smoothstep(-1.0, 1.2, phi);
    float ro = spiral * (1.0 + 0.9 * back);
    float along = clamp(phi / TIP, 0.0, 1.0);
    float ri = spiral * (0.42 + 0.58 * pow(along, 1.25)) * (1.0 + 0.9 * clamp((-phi - 0.3) / 1.3, 0.0, 1.0));
    float thick = max(ro - ri, 0.0);
    float dOut = (ro - r) * resolution.y;
    float dIn = (r - ro + thick) * resolution.y;
    float s = clamp((ro - r) / max(thick, 1e-5), 0.0, 1.0);

    float bands = mix(10.0, 5.0, along);
    float v = s * bands + 0.25 * sin(phi * 4.0 - t);
    float cut = abs(v - floor(v + 0.5)) * max(thick, 1e-5) * resolution.y / bands;

    float crestZone = smoothstep(0.9, 1.6, phi);
    float claw = pow(0.5 + 0.5 * cos(phi * 18.0 + 0.6 * sin(t)), 2.0);
    float foamS = min(crestZone * (0.10 + 0.28 * claw) + smoothstep(TIP - 1.0, TIP - 0.1, phi), 1.0);
    float foamPx = (foamS - s) * thick * resolution.y;

    float body = smoothstep(-0.5 * ps, 0.5 * ps, dOut) * smoothstep(-0.5 * ps, 0.5 * ps, dIn);
    float idx = floor(v);
    vec3 water = mix(CERULEAN * 1.05, INK_BLUE * 0.85, clamp(idx / 7.0, 0.0, 1.0));
    water = mix(water, PRUSSIAN, 0.32 * mod(idx, 2.0));
    water = mix(water, mix(SKYBLUE, GOLD, 0.35), inkLine(cut, 0.6, ps) * 0.5 * step(0.6, v) * fine);
    float lit = smoothstep(1.0, 2.2, phi) * (1.0 - smoothstep(3.4, TIP, phi));
    water += PARCHMENT * exp(-max(dOut, 0.0) / 7.0) * lit * 0.22;
    float froth = body * smoothstep(-0.5 * ps, 0.5 * ps, foamPx);

    // Claws reaching out of the crest, hooked forward as they rise.
    float h = (r - ro) * resolution.y;
    float hook = phi * 20.0 - pow(max(r - ro, 0.0) / R0 * 9.0, 1.5) * 5.0;
    float reach = 0.036 * resolution.y * smoothstep(1.7, 2.4, phi) * (1.0 - smoothstep(TIP - 0.3, TIP + 0.3, phi))
                * (0.45 + 0.55 * noise(vec2(phi * 6.0, 2.0)));
    float fl = reach * pow(max(cos(hook), 0.0), 2.2);
    float claws = smoothstep(-0.5 * ps, 0.5 * ps, fl - h) * step(0.0, h) * step(0.5, reach);


    vec3 foamCol = mix(GOLD, PARCHMENT, 0.25 + 0.4 * (1.0 - claw));
    col = mix(col, water, body);
    col = mix(col, foamCol, max(froth, claws));
    float inBand = 1.0 - step(TIP, phi);
    float key = max(inkLine(dOut, 1.3 + 0.7 * noise(vec2(phi * 3.0, 5.0)), ps), inkLine(dIn, 0.9, ps)) * inBand;
    key = max(key, inkLine(foamPx, 0.6, ps) * body * step(0.02, foamS) * (1.0 - step(0.98, foamS)));
    col = mix(col, KEYLINE, key * 0.92);
    foam = max(foam, max(froth, claws));
}

// Spray thrown off the lip: three staggered flights of droplets, each born
// at the crest and arcing out and down as it fades.
float spray(vec2 p, float ps, vec2 C, float R0) {
    vec2 b = p - C;
    if (b.x < -0.30 || b.x > 0.60 || b.y < -0.50 || b.y > 0.25) return 0.0;
    float drops = 0.0;
    for (int l = 0; l < 3; l++) {
        float fl = float(l);
        float tau = fract(cycle(6.0) + fl / 3.0);
        vec2 off = vec2(0.075 + 0.02 * fl, -0.085 + 0.015 * fl) * tau + vec2(0.0, 0.13) * tau * tau;
        vec2 cell = floor((p - off) * 110.0);
        float h = hash(cell + fl * 31.7);
        if (h < 0.55) continue;
        vec2 c = (cell + 0.2 + 0.6 * vec2(hash(cell + 3.1 + fl), hash(cell + 7.7 - fl))) / 110.0;
        vec2 cq = c - C;
        float cphi = mod(atan(cq.y, cq.x) - PI, TAU);
        float emit = exp(-abs(length(cq) - R0 * exp(-0.2 * cphi)) / 0.018)
                   * smoothstep(1.1, 1.8, cphi) * (1.0 - smoothstep(TIP - 0.1, TIP + 0.4, cphi));
        float rad = (1.2 + 2.6 * fract(h * 13.7)) * (1.0 - 0.45 * tau);
        float dd = length(p - off - c) * resolution.y;
        drops = max(drops, (1.0 - smoothstep(rad - 0.5 * ps, rad + 0.5 * ps, dd)) * emit * sin(PI * tau));
    }
    return drops;
}

vec2 answers(vec2 px, float sea) {
    vec2 a = vec2(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.5) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            float front = closingFront(px, e);
            if (front > 140.0) continue;
            a.x += (1.0 - smoothstep(0.6, 2.0, front)) * 0.55 * swell(age, 0.1, 1.0);
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 420.0) continue;
        if (kind == OPEN) {
            if (age > 0.8) continue;
            float on = openingFront(d, age);
            float g = swell(age, 0.15, 0.8);
            a.y += (1.0 - smoothstep(0.5, 1.8, on)) * 0.6 * g;
            a.x += exp(-on / 24.0) * 0.25 * g;
        } else if (kind == LAND) {
            // Kintsugi: a jagged gold seam spreading over the sea, veined
            // with fine cracks just behind it.
            float f = d - age * 240.0;
            float g = (1.0 - smoothstep(0.0, 1.5, age)) * exp(-age * 1.3) * e.w * mix(0.55, 1.0, sea);
            if (abs(f) < 70.0) {
                float jag = (noise(px * 0.045 + float(k) * 3.1) - 0.5) * 16.0;
                float seam = exp(-abs(f - 10.0 + jag) / 1.8);
                float vein = (1.0 - smoothstep(0.0, 0.05, abs(noise(px * 0.022 + 7.0) - 0.5))) * exp(-abs(f + 12.0) / 22.0);
                a.y += (seam * 0.85 + vein * 0.45) * g;
            }
            a.y += exp(-abs(f - 10.0) / 18.0) * 0.18 * g;
        } else if (kind == FOCUS) {
            a.y += 0.6 * focusWarmth(d, e);
        }
    }
    return a;
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float near = 0.0, lifted = 0.0, focusRounding = 0.0, shadow = 0.0, wavePart = 0.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float d = max(w.d, 0.0);
        near += exp(-d / 60.0) * w.alpha;
        if (d < 180.0 && w.d > -2.0) {
            wavePart += exp(-d / 55.0) * (0.010 + 0.008 * w.lift + 0.014 * w.impact) * w.alpha;
        }
        if (w.lift > 0.0) lifted = max(lifted, w.lift * exp(-d / 90.0) * w.alpha);
        if (w.i == focusedIndex) focusRounding = w.rounding;
        float elev = clamp(w.lift - w.impact * 0.25, 0.0, 1.2);
        shadow = max(shadow, windowShadow(px, w, LIGHT, 12.0 + 22.0 * elev, 18.0 + 26.0 * elev));
    }
    float nearest = seen.nearest;
    float inside = 1.0 - smoothstep(-1.0, 1.0, nearest);
    near = clamp(near, 0.0, 1.0);

    vec4 sim = fieldAt(px);
    vec2 uv = px / resolution;
    float aspect = resolution.x / resolution.y;
    float ps = max(abs(dFdx(px.x)), 1e-3);
    float fine = 1.0 - smoothstep(1.0, 4.0, spread);
    vec2 farP  = (px - parallax * 0.10) / resolution.y;
    vec2 fujiP = (px - parallax * 0.16) / resolution.y;
    vec2 s1P   = (px - parallax * 0.22) / resolution.y;
    vec2 s2P   = (px - parallax * 0.32 + sim.ba * 10.0) / resolution.y;
    vec2 heroP = (px - parallax * 0.45 + sim.ba * 14.0) / resolution.y;
    vec2 s4P   = (px - parallax * 0.60 + sim.ba * 20.0) / resolution.y;
    float voiceSwell = 1.0 + voice * 0.4;

    // Bokashi night: sumi at the top through Prussian blue to a parchment
    // glow at the horizon, wiped unevenly as a printer's cloth would.
    float wash = farP.y + 0.025 * (noise(farP * vec2(1.6, 6.0)) - 0.5);
    vec3 haze = mix(PARCHMENT, NIGHT, 0.50);
    vec3 col = mix(SUMI, NIGHT, smoothstep(0.0, 0.42, wash));
    col = mix(col, haze, pow(smoothstep(0.28, HORIZON, wash), 1.6) * 0.85);

    // Harvest moon: dappled maria and craters, a soft halo and a faint ring.
    vec2 mp = vec2(0.77 * aspect, 0.18);
    float R = 0.058;
    float md = length(farP - mp);
    float out_ = max(md - R, 0.0);
    col += mix(PARCHMENT, SKYBLUE, 0.35) * (0.10 * exp(-out_ / 0.10) + 0.08 * exp(-out_ / 0.022));
    col += PARCHMENT * inkLine((md - R * 1.75) * resolution.y, 0.8, ps) * 0.035 * fine;
    if (md < R + 0.01) {
        vec2 mq = (farP - mp) / R;
        float dapple = noise(mq * 3.2 + 7.0) * 0.6 + noise(mq * 7.5 + 3.1) * 0.4;
        vec3 moon = mix(GOLD, PARCHMENT, 0.35) * (1.0 - 0.14 * smoothstep(0.45, 0.78, dapple));
        moon *= 1.0 - 0.07 * (noise(mq * 16.0) - 0.5) * fine;
        moon = mix(moon, CARP, 0.12 * smoothstep(0.2, 1.0, length(mq - vec2(-0.3, -0.35))));
        moon *= 0.90 + 0.10 * sqrt(max(1.0 - dot(mq, mq), 0.0));
        float disc = 1.0 - smoothstep(-0.5 * ps, 0.5 * ps, (md - R) * resolution.y);
        col = mix(col, moon, disc);
        col = mix(col, KEYLINE, inkLine((md - R) * resolution.y, 0.5, ps) * 0.3);
    }

    // Kasumi: flat bands of mist with gold-leaf edges, drifting.
    vec3 leafEdge = mix(GOLD, CARP, 0.5);
    vec3 k1 = kasumi(farP, ps, 0.214, 0.026, 2.2, 12.0, 600.0, 0.0);
    col = mix(col, mix(mix(NIGHT, PARCHMENT, 0.38), mix(NIGHT, PARCHMENT, 0.20), k1.z), k1.x * 0.86);
    col = mix(col, leafEdge, k1.y * 0.55);

    fuji(col, fujiP, ps, haze, fine);

    vec3 k2 = kasumi(fujiP, ps, 0.470, 0.030, 1.6, 10.0, 900.0, 4.0);
    col = mix(col, mix(mix(NIGHT, PARCHMENT, 0.36), mix(NIGHT, PARCHMENT, 0.20), k2.z), k2.x * 0.82);
    col = mix(col, leafEdge, k2.y * 0.55);
    vec3 k3 = kasumi(fujiP, ps, 0.568, 0.022, 2.8, 14.0, 720.0, 9.0);
    col = mix(col, mix(mix(NIGHT, PARCHMENT, 0.40), mix(NIGHT, PARCHMENT, 0.26), k3.z), k3.x * 0.85);
    col = mix(col, leafEdge, k3.y * 0.50);

    // The open sea under the horizon, its far edge lit.
    float seaPx = (s1P.y - HORIZON) * resolution.y;
    vec3 sea = mix(mix(PRUSSIAN, haze, 0.40), INK_BLUE, smoothstep(HORIZON, HORIZON + 0.12, s1P.y));
    col = mix(col, sea, smoothstep(-0.5 * ps, 0.5 * ps, seaPx));
    col += PARCHMENT * exp(-abs(seaPx) / 1.6) * 0.25;

    // Four strata, far to near, each drawn only where no nearer one covers it.
    float foamMask = 0.0;
    float lift = wavePart;
    float b2 = 0.735 - lift * 0.6, a2 = 0.018 * voiceSwell;
    float b3 = 0.840 - lift, a3 = 0.030 * voiceSwell;
    float b4 = 0.955 - lift * 1.2, a4 = 0.040 * voiceSwell;
    if (!drowned(s2P, b2, a2))
        stratum(col, foamMask, s1P, ps, 0.668 - lift * 0.3, 0.008 * voiceSwell, 9.0, 0.60, 20.0, 0.3, 0.9, 0.38, haze, fine);
    if (!drowned(heroP, b3, a3)) {
        stratum(col, foamMask, s2P, ps, b2, a2, 4.2, 0.74, 30.0, 2.1, 1.3, 0.12, haze, fine);
        vec2 C = vec2(0.31 * aspect, 0.585 - lift);
        float R0 = 0.35 * (1.0 + 0.018 * sin(cycle(12.0) * TAU)) * mix(1.0, voiceSwell, 0.15);
        greatWave(col, foamMask, heroP, ps, C, R0, fine);
        float drops = spray(heroP, ps, C, R0);
        col = mix(col, GOLD, drops);
        foamMask = max(foamMask, drops);
    }
    if (!drowned(s4P, b4, a4))
        stratum(col, foamMask, heroP, ps, b3, a3, 2.3, 0.82, 24.0, 4.0, 1.8, 0.0, haze, fine);
    stratum(col, foamMask, s4P, ps, b4, a4, 1.6, 0.88, 20.0, 1.2, 2.3, 0.0, haze, fine);

    // Washi: baren-rubbed horizontal striations and stray mulberry fibres.
    float paper = 1.0;
    if (fine > 0.0) {
        float baren = (noise(vec2(px.x * 0.0035, px.y * 0.22)) - 0.5) + 0.4 * (noise(vec2(px.x * 0.011, px.y * 0.9)) - 0.5);
        vec2 fp = px * vec2(0.018, 0.045) + vec2(noise(px * 0.004) * 6.0, 0.0);
        float fibre = (1.0 - smoothstep(0.0, 0.02, abs(noise(fp) - 0.5))) * smoothstep(0.62, 0.8, noise(px * 0.006 + 11.0));
        paper += (baren * 0.045 + fibre * 0.05) * fine;
        col += vec3(0.010, 0.010, 0.007) * fibre * fine;
    }
    col *= paper;

    // Sumi washes and sunago gold the windows brushed into the wet paper.
    float grain = 0.45 + 0.75 * noise(px * vec2(0.03, 0.09));
    float wet = clamp(sim.r * 0.50 * grain, 0.0, 0.60);
    float rimInk = clamp(abs(fieldOffset(px, vec2(1.0, 0.0)).r - fieldOffset(px, vec2(-1.0, 0.0)).r) * 1.6, 0.0, 1.0);
    col = mix(col, mix(SUMI, INK_BLUE, 0.4), wet);
    col = mix(col, CERULEAN, rimInk * min(sim.r, 1.0) * 0.18 * fine);
    float shimmer = 0.6 + 0.4 * sin(cycle(4.0) * TAU + hash(floor(px / 3.0)) * TAU);
    float flecks = mix(0.35, step(0.80, hash(floor(px / 3.0))) * 2.6 * shimmer, fine);
    col += mix(GOLD, CARP, 0.45) * sim.g * grain * flecks * (spread > 0.0 ? 0.14 : 0.30);

    float seaBelow = smoothstep(HORIZON - 0.02, HORIZON + 0.02, uv.y);
    vec2 a = impulseCount > 0 ? answers(px, seaBelow) : vec2(0.0);

    if (nearest > -1.0) {
        vec3 world = col;
        float sweep = dot(uv, vec2(0.86, 0.5)) - (cycle(20.0) * 2.0 - 0.45);
        float gleam = exp(-sweep * sweep * 60.0) * 0.16 + exp(-max(nearest, 0.0) / 40.0) * 0.20 + voice * 0.14;
        world = mix(world, GOLD, foamMask * gleam);

        world *= 1.0 - near * 0.12;
        world = mix(world, LACQUER, shadow * 0.55);
        world = mix(world, GOLD, lifted * 0.04);

        float fd = focusAlpha > 0.0 ? rectDistance(px, focused, focusRounding) : FAR;
        if (fd > -1.0 && fd < 50.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.4) : 0.0;
            world = mix(world, mix(GOLD, PARCHMENT, 0.3), exp(-max(fd, 0.0) / 14.0) * (0.16 + 0.16 * flare + 0.10 * voice) * focusAlpha);
        }

        float clear = smoothstep(4.0, 14.0, nearest);
        world = mix(world, mix(CARP, GOLD, 0.35), min(a.y, 1.0) * 0.60 * clear);
        world = mix(world, SKYBLUE, min(a.x, 1.0) * 0.50 * clear);
        if (voice > 0.005) {
            float foot = resolution.y - px.y;
            world = mix(world, GOLD, exp(-foot / (20.0 + 50.0 * voice)) * voice * 0.35 * clear);
        }
        col = mix(world, col, inside);
    }

    col = mix(col, underGlass(col, foamMask), spread > 0.0 ? 1.0 : inside);
    int over = seen.over;
    if (over >= 0) {
        Window o = window(px, over);
        vec4 r = o.rect;
        float top = exp(-max(px.y - r.y, 0.0) / 80.0);
        col = mix(col, PARCHMENT, (0.035 * glassStreak(px, r) + 0.025 * top) * o.alpha * inside);
    }

    float below;
    if (reserved.x > 0.5 && atBar(px, below)) {
        col = mix(col, LACQUER, 0.22 * step(below, 0.0));
        col = mix(col, PRUSSIAN, (1.0 - smoothstep(0.3, 1.1, abs(below))) * 0.45);
        col = mix(col, GOLD, (1.0 - smoothstep(0.3, 1.0, abs(below + 2.0))) * 0.06);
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
    float gleam = max(-n.y, 0.0);

    float edge = glassSide(d, 4.0);
    vec3 bent = mix(outside, INK_BLUE, 0.25);
    vec3 tint = focus ? mix(GOLD, CARP, 0.2 * (1.0 - gleam)) : mix(HAIRLINE, PRUSSIAN * 1.6, 0.3 * gleam);
    float line = focus
        ? (1.0 - smoothstep(0.5, 1.5, abs(d - 0.7))) * 0.95
        : (1.0 - smoothstep(0.35, 1.1, abs(d - 0.5))) * 0.80;
    float glint = line * gleam * (0.18 + 0.22 * surge);
    float halo = focus ? exp(-max(d, 0.0) / 7.0) * step(0.0, d) * (0.14 + 0.16 * flare + 0.14 * w.lift + 0.20 * surge) : surge * exp(-max(d, 0.0) / 7.0) * step(0.0, d) * 0.20;

    float a = clamp(max(max(edge * 0.6, line), halo), 0.0, 1.0);
    vec3 col = bent * edge * 0.6 * (1.0 - line) + tint * line + GOLD * glint + PARCHMENT * halo;
    return vec4(min(col, vec3(a)), a);
}
