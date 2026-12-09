// omarchy-cinema contract 18
// Everforest: komorebi. Low morning sun falls through an unseen canopy of
// cedar and maple onto a courtyard of rain-damp basalt flags, moss in their
// seams. Nothing of the trees is drawn: only the light they let through.
// Every gap between the leaves is a pinhole, so the patches on the stone are
// overlapping images of the sun, soft discs stretched along its fall, from
// two strata of foliage swaying at their own heights. Where the sun lands the
// wet stone shows its grain and a few glints, the moss glows sage, and dust
// motes catch the light; in the shade, cool skylight and a little green that
// came through the leaves. Windows float above the stone and cut the light
// with soft angled shadows. A persistent breeze field (stepField()) carries
// what the windows do: dragging or resizing one gusts the canopy so the
// patches shiver and drift and dust eddies through them, and dropping one
// sends a shimmer of dew and a puff of pollen across the light.

// Linear light. The palette's colours, decoded.
const vec3 SLATE     = vec3(0.0220, 0.0316, 0.0399); // #2d353b
const vec3 GREY_MOSS = vec3(0.0600, 0.0824, 0.0963); // #475258
const vec3 MOSS      = vec3(0.1011, 0.1511, 0.0939); // #5a6c57
const vec3 GOLD      = vec3(0.7155, 0.5114, 0.2158); // #dbbc7f
const vec3 PARCHMENT = vec3(0.6592, 0.5732, 0.4098); // #d3c6aa
const vec3 SAGE      = vec3(0.3941, 0.5356, 0.2195); // #a7c080
const vec3 TEAL      = vec3(0.2310, 0.5356, 0.2932); // #83c092
const vec3 SKY       = vec3(0.24, 0.35, 0.46);       // skylight: #1b2225 to #272e33 in shade
const vec3 SUN       = vec3(1.00, 0.70, 0.34) * 11.0;

// Display values, for the frame and the glass.
const vec3 D_SAGE = vec3(0.655, 0.753, 0.502);
const vec3 D_TEAL = vec3(0.514, 0.753, 0.573);
const vec3 D_GOLD = vec3(0.859, 0.737, 0.498);
const vec3 D_PARCHMENT = vec3(0.827, 0.776, 0.667);

// The sun, from the upper left at 40 degrees: the light's direction toward
// it, and the way its images and every shadow stretch along the ground.
const vec3 TO_SUN = vec3(-0.4924, -0.6156, 0.6157);
const vec2 FALL = vec2(0.6247, 0.7809);
const float STRETCH = 1.30;

float luma(vec3 c) {
    return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

const float KNEE = 0.06, CEILING = 0.22;
vec3 underGlass(vec3 col) {
    float l = luma(col), over = max(l - KNEE, 0.0);
    float held = l - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    return col * held / max(l, 1e-4);
}

// Logical px per px of the 1080-high world the courtyard is drawn in.
float unit() {
    return resolution.y / 1080.0;
}

// Three independent values from 0 to 1 for lattice point k (PCG).
uint pcg(uint v) {
    uint s = v * 747796405u + 2891336453u;
    uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
    return (w >> 22u) ^ w;
}
vec3 hash3(vec2 k) {
    uvec2 q = uvec2(ivec2(floor(k)) + 65536);
    uvec3 v = pcg(q.x + pcg(q.y)) * uvec3(1u, 2654435769u, 2246822507u);
    v ^= v >> 15u;
    return vec3(v >> 8u) * (1.0 / 16777216.0);
}

// Value noise and its gradient, with quintic easing so lit relief shows no grid.
vec3 noised(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
    float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
    float k = a - b - c + d;
    return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * (vec2(b - a, c - a) + k * u.yx));
}

// Fractal relief and its gradient in p's own units.
vec3 relief(vec2 p, int octaves) {
    vec3 s = vec3(0.0);
    float a = 0.5;
    mat2 m = mat2(1.0);
    const mat2 R = mat2(1.6, 1.2, -1.2, 1.6);
    for (int k = 0; k < 5; k++) {
        if (k >= octaves) break;
        vec3 n = noised(m * p + float(k) * 17.3);
        s += a * vec3(n.x, transpose(m) * n.yz);
        m = R * m;
        a *= 0.5;
    }
    return s;
}

// Persistent breeze field (RGBA16F at 1/4 res): r dew shimmer, gb the
// breeze, in grid cells a step, a the pollen and dust it carries.
vec4 stepField(vec2 px) {
    vec4 cur = fieldAt(px);
    vec2 drift = vec2(0.08, -0.03) + (vec2(noise(px * 0.005 + orbit(60.0, 1.0)), noise(px * 0.005 + 7.3 - orbit(30.0, 0.8))) - 0.5) * 0.14;
    vec4 adv = fieldOffset(px, -(drift + cur.gb * 1.5));
    vec4 avg = 0.25 * (fieldOffset(px, vec2(1.0, 0.0)) + fieldOffset(px, vec2(-1.0, 0.0))
                     + fieldOffset(px, vec2(0.0, 1.0)) + fieldOffset(px, vec2(0.0, -1.0)));
    vec4 st = mix(mix(cur, adv, 0.6), avg, 0.15);
    float dew = st.r * 0.970;
    vec2 vel = st.gb * 0.958;
    float pollen = st.a * 0.978;

    float gust = 0.5 + noise(px * 0.02 + orbit(20.0, 1.3));
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        float d = edgeDistance(w);
        if (d > 150.0) continue;
        vec2 n = edgeNormal(px, w.rect, w.rounding);
        float speed = length(w.velocity);
        if (speed > 25.0 && d > -10.0) {
            vec2 dir = w.velocity / speed;
            float k = min(speed / 1200.0, 1.0) * exp(-max(d, 0.0) / 50.0) * w.alpha * gust;
            float trailing = smoothstep(0.0, -0.6, dot(n, dir));
            vec2 spin = vec2(-n.y, n.x) * sign(dot(vec2(-dir.y, dir.x), n)) * (0.25 + 0.45 * trailing);
            vel += (dir * 0.55 + spin) * k * 0.24;
            pollen = min(pollen + k * trailing * 0.22, 1.4);
        }
        float sizing = length(w.sizeVelocity);
        if (sizing > 25.0 && abs(d) < 70.0) {
            float k = min(sizing / 1200.0, 1.0) * exp(-abs(d) / 36.0) * w.alpha * gust;
            vel += n * k * 0.24;
            pollen = min(pollen + k * 0.08, 1.4);
        }
        if (abs(w.impact) > 0.04 && abs(d) < 100.0) {
            float k = abs(w.impact) * exp(-abs(d) / 44.0) * w.alpha;
            vel += n * k * 0.30 * gust;
            dew += k * 0.45;
            pollen = min(pollen + k * 0.40 * gust, 1.4);
        }
    }

    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        if (e.z > 0.20) break;
        float d = impulseKinds[k] == CLOSE ? length(px - e.xy) - 24.0 : impulseDistance(px, k);
        if (abs(d) < 50.0) {
            float s = (1.0 - abs(d) / 50.0) * e.w * (1.0 - e.z / 0.20);
            pollen = min(pollen + s * 0.30 * gust, 1.4);
            dew += (impulseKinds[k] == LAND ? 0.30 : 0.10) * s;
        }
    }

    return vec4(clamp(dew, 0.0, 1.4), clamp(vel, vec2(-1.2), vec2(1.2)), clamp(pollen, 0.0, 1.4));
}

// The canopy's openness above p, and its gradient: where its gaps gather,
// drifting slowly.
vec3 openness(vec2 p, float scale, float seed) {
    vec2 q = p / scale;
    vec3 a = noised(q + seed + orbit(60.0, 0.18));
    vec3 b = noised(mat2(1.6, 1.2, -1.2, 1.6) * q - seed + orbit(30.0, 0.12));
    return vec3(0.62 * a.x + 0.38 * b.x, (0.62 * a.yz + 0.38 * transpose(mat2(1.6, 1.2, -1.2, 1.6)) * b.yz) / scale);
}

// One stratum of foliage: the sun's image through each gap in it, summed.
// The stratum's own grid, turned `turn` radians, holds a gap in each cell
// of `cell` px where the canopy is `open` (its openness at p, carried to
// each gap along its gradient), a few cells empty: a sliver between leaves,
// so its image is the sun's disc, `radius` cells, swept along the sliver
// and stretched along the light's fall, its edge `soft` of its radius, as
// bright as the gap is wide. Each sways `sway` cells with the passing gusts
// and flutters as the leaves round it move. A gap lies in the middle 0.6 of
// its cell and its image reaches under 0.7 cells from it (radius * (1 +
// soft) * STRETCH + 0.55 * radius + sway), so only the four cells nearest p
// can light it.
float stratum(vec2 p, float cell, float radius, float soft, float sway, vec3 open, float turn, float seed) {
    mat2 rot = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
    vec2 q = rot * p, fall = rot * FALL, across = vec2(-fall.y, fall.x), slope = rot * open.yz;
    vec2 g = q / cell;
    vec2 c = floor(g), side = sign(fract(g) - 0.5);
    float sum = 0.0;
    float gustPhase = cycle(10.0) * TAU, flutterPhase = cycle(6.0) * TAU;
    for (int n = 0; n < 4; n++) {
        vec2 k = c + side * vec2(float(n & 1), float(n >> 1));
        vec3 h = hash3(k + seed);
        vec2 at = (k + 0.2 + 0.6 * h.xy) * cell;
        float o = open.x + dot(slope, at - q);
        float w = smoothstep(0.50, 0.68, o + (h.z - 0.5) * 0.20);
        if (w <= 0.0 || fract(h.z * 7.31 + h.x * 3.17) < 0.2) continue;
        float ph = gustPhase - dot(at, vec2(0.0042, 0.0019)) + h.z * 1.3;
        at += cell * sway * vec2(sin(ph), 0.55 * cos(ph));
        float flutter = smoothstep(-0.7, 0.9, sin(flutterPhase * (h.z < 0.5 ? 1.0 : 2.0) + h.x * TAU));
        vec2 half_ = normalize(h.xy - 0.5 + 1e-3) * cell * radius * 0.55 * h.z * h.z * (0.75 + 0.25 * flutter);
        vec2 rel = q - at;
        rel -= half_ * clamp(dot(rel, half_) / max(dot(half_, half_), 1e-4), -1.0, 1.0);
        vec2 e = vec2(dot(rel, fall) / STRETCH, dot(rel, across));
        float r = length(e) / (cell * radius);
        float disc = (1.0 - smoothstep(1.0 - soft, 1.0 + soft, r)) * (1.0 - 0.15 * r * r);
        sum += w * w * disc * (0.30 + 0.70 * flutter) * (0.30 + 1.5 * h.z * h.z) * (1.0 + 1.4 * smoothstep(0.66, 0.85, o));
    }
    return sum;
}

// How much of the sun reaches p (1 in a fully open gap; more where the
// images of several gaps overlap), and how dense the leaves are overhead,
// for the green they let through.
vec2 komorebi(vec2 p, float u) {
    vec2 pl = p + vec2(37.0, 11.0) * u;
    vec3 oh = openness(p, 460.0 * u, 3.0);
    vec3 ol = openness(pl, 450.0 * u, 9.0);
    float high = stratum(p, 110.0 * u, 0.31, 0.14, 0.07, oh, 0.47, 3.0);
    float low = stratum(pl, 54.0 * u, 0.28, 0.24, 0.08, ol, -0.33, 9.0);
    return vec2(0.75 * low + high, 1.0 - ol.x);
}

// The courtyard at p: albedo, the normal of its relief, how wet and how
// mossy it is there.
struct Ground {
    vec3 albedo;
    vec3 normal;
    float wet;
    float moss;
};

Ground ground(vec2 p, float u, bool fine) {
    // Big irregular basalt flags; their seams narrow dark crevices with moss
    // cushioned along them.
    float size = 520.0 * u;
    vec2 g = p / size;
    g += noised(g * 1.7 + 3.0).yz * 0.12;
    vec2 cell = floor(g), f = fract(g);
    vec2 r1 = vec2(8.0), r2 = vec2(8.0), mc = vec2(0.0);
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 b = vec2(float(i), float(j));
            vec2 r = b + hash3(cell + b).xy * 0.7 + 0.15 - f;
            if (dot(r, r) < dot(r1, r1)) { r2 = r1; r1 = r; mc = cell + b; }
            else if (dot(r, r) < dot(r2, r2)) r2 = r;
        }
    }
    // Halfway between the two nearest centres: the seam, and the way to it.
    vec2 toward = normalize(r2 - r1);
    float seam = dot(0.5 * (r1 + r2), toward);
    seam *= size;

    vec3 hc = hash3(mc + 7.0);
    float tone = hc.x, tilt = hc.y * TAU;
    vec3 grain = relief(p / (7.0 * u) + mc * 3.7, 1);
    vec3 mid = relief(p / (46.0 * u) + mc * 2.3, 2);
    vec3 broad = relief(p / (190.0 * u) + mc * 5.1, 2);

    // Flags rounded into their seams, each laid at its own slight tilt, the
    // basalt's grain fine and shallow.
    float bevel = 1.0 - smoothstep(0.0, 18.0 * u, seam);
    vec2 slope = toward * bevel * bevel * 0.45
               + vec2(cos(tilt), sin(tilt)) * 0.04
               + grain.yz * 0.09 + mid.yz * 0.24 + broad.yz * 0.12;

    // The joint wanders in width along its length; moss fills it and spills
    // in cushions onto the stone.
    float along = broad.x + 0.5 * mid.x;
    float spill = smoothstep(0.40, 1.05, along + 0.35 * grain.x);
    float lip = (5.0 + 18.0 * spill * spill) * u;
    float moss = (1.0 - smoothstep(lip - 4.0 * u, lip + 4.0 * u, seam + 6.0 * u * (grain.x - 0.5) + 8.0 * u * (mid.x - 0.5))) * smoothstep(0.05, 0.35, mid.x + 0.2 * grain.x);
    float crevice = (1.0 - smoothstep(0.0, 3.5 * u, seam)) * 0.55 * (1.0 - spill);

    float wet = clamp(smoothstep(0.58, 0.32, broad.x) * 0.7 + bevel * 0.3, 0.0, 1.0);
    vec3 stone = mix(vec3(0.036, 0.031, 0.026), SLATE, 0.18 + 0.22 * tone);
    stone *= 0.80 + 0.12 * grain.x + 0.30 * mid.x + 0.25 * (broad.x - 0.5);
    stone *= 1.0 - 0.40 * wet;

    vec3 velvet = vec3(0.0);
    if (moss > 0.0) {
        // Moss cushions: tight domes a few px across, velvety and dry.
        vec3 tuft = relief(p / (4.5 * u) + 40.0, 1);
        vec3 clump = relief(p / (11.0 * u) + 70.0, fine ? 2 : 1);
        velvet = mix(MOSS, GREY_MOSS, 0.45) * (0.16 + 0.10 * tuft.x) * (0.45 + 0.9 * clump.x * clump.x);
        velvet = mix(velvet, GREY_MOSS * 0.35, smoothstep(0.6, 0.8, clump.x) * 0.5);
        slope = mix(slope, tuft.yz * 0.18 + clump.yz * 0.55, moss);
        wet *= 1.0 - moss;
    }

    Ground s;
    s.albedo = mix(stone, velvet, moss) * (1.0 - 0.85 * crevice);
    s.normal = normalize(vec3(-slope, 1.0));
    s.wet = wet;
    s.moss = moss;
    return s;
}

// Dust and pollen in three depths of air above the stone, each mote in a
// cell of its own drifting a lazy figure eight, seen only where it crosses
// the sun; the nearest are out of focus, soft discs.
vec3 motes(vec2 px, float sun, float pollen, float u) {
    vec3 sum = vec3(0.0);
    for (int layer = 0; layer < 3; layer++) {
        float fl = float(layer);
        float size = (70.0 + 55.0 * fl) * u;
        vec2 q = px - parallax * (0.28 + 0.22 * fl) + fl * 977.0;
        vec2 cell = floor(q / size);
        float h = hash(cell + 13.1 * fl), h2 = hash(cell.yx + 3.7 + fl);
        if (h < 0.62 - 0.35 * min(pollen, 1.0)) continue;
        float period = h < 0.8 ? 20.0 : 30.0;
        float a = (cycle(period) + h2) * TAU;
        vec2 at = (cell + 0.5 + (vec2(h, h2) - 0.5) * 0.5) * size + vec2(sin(a), 0.5 * sin(2.0 * a)) * size * 0.16;
        float r = length(q - at);
        float blur = 0.6 + (fl == 2.0 ? 3.2 : fl) * u;
        float core = blur / (blur + spread);
        float glow = fl == 2.0 ? (1.0 - smoothstep(blur * 0.7, blur * 1.1, r)) * 0.18 : exp(-r * r / (blur * blur));
        sum += mix(PARCHMENT, GOLD, h2) * glow * core * core * (0.9 - 0.25 * fl);
    }
    return sum * sun * 2.6;
}

vec3 answers(vec2 px) {
    vec3 a = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.4) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            float front = closingFront(px, e);
            if (front > 140.0) continue;
            a.x += exp(-front / 34.0) * 0.45 * swell(age, 0.12, 1.0);
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 380.0) continue;
        if (kind == OPEN) {
            if (age > 0.8) continue;
            float on = openingFront(d, age);
            float g = swell(age, 0.15, 0.8);
            a.y += (1.0 - smoothstep(0.6, 2.2, on)) * 0.55 * g;
            a.x += exp(-on / 22.0) * 0.25 * g;
        } else if (kind == LAND) {
            float f = d - age * 300.0;
            float g = (1.0 - smoothstep(0.0, 1.4, age)) * exp(-age * 1.4) * e.w;
            a.z += exp(-abs(f) / 50.0) * g;
        } else if (kind == FOCUS) {
            a.y += 0.45 * focusWarmth(d, e);
            a.z += 0.40 * focusWarmth(d, e);
        }
    }
    return a;
}

vec4 backdrop(vec2 px) {
    float u = unit();
    bool fine = spread <= 0.0;
    Seen seen = UNSEEN;
    float near = 0.0, focusRounding = 0.0, shadow = 0.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        near += exp(-max(w.d, 0.0) / 70.0) * w.alpha;
        if (w.i == focusedIndex) focusRounding = w.rounding;
        float elev = clamp(0.35 + w.lift - w.impact * 0.25, 0.0, 1.5);
        shadow = max(shadow, windowShadow(px, w, FALL, 16.0 + 30.0 * elev, 18.0 + 30.0 * elev));
    }
    float nearest = seen.nearest;
    float inside = 1.0 - smoothstep(-1.0, 1.0, nearest);
    near = clamp(near, 0.0, 1.0);

    vec4 sim = fieldAt(px);

    // The light, projected from high above: it slides a little against the
    // stone as the workspace's parallax moves, and the breeze shivers it.
    vec2 breeze = sim.gb * 30.0 * u;
    vec2 lp = px - parallax * 0.17 - breeze + vec2(sin(cycle(60.0) * TAU), cos(cycle(30.0) * TAU) * 0.5) * 6.0 * u;
    vec2 k = komorebi(lp, u);
    float sun = k.x * (1.0 - 0.93 * shadow);

    Ground g = ground(px - parallax * 0.10, u, fine);
    if (fine && sun > 0.01) {
        // The sun rakes out the basalt's finest grain; the shade hides it.
        vec3 fleck = noised((px - parallax * 0.10) / (3.5 * u) + 23.0);
        g.normal = normalize(g.normal - vec3(fleck.yz * 0.05 * (1.0 - g.moss), 0.0));
        g.albedo *= 0.94 + 0.12 * fleck.x * (1.0 - g.moss);
    }
    float lambert = max(dot(g.normal, TO_SUN), 0.0) / TO_SUN.z;
    float wrap = mix(lambert, (dot(g.normal, TO_SUN) + 0.4) / (1.4 * TO_SUN.z), g.moss);
    float occlusion = 0.35 + 0.65 * clamp(dot(g.normal, normalize(vec3(-0.25, -0.35, 1.0))), 0.0, 1.0);

    // Cool skylight fills the shade; under the densest leaves a little green
    // comes through them.
    vec3 ambient = SKY * occlusion * (1.25 - 0.55 * smoothstep(0.2, 0.7, k.y)) * (1.0 - 0.22 * near) * (1.0 - 0.25 * shadow);
    vec3 leafLight = mix(SAGE, TEAL, 0.4) * smoothstep(0.35, 0.85, k.y) * max(1.0 - k.x, 0.0) * 0.30;
    // The sun warms toward gold where it is weak, at the penumbras.
    vec3 sunColor = mix(vec3(1.0, 0.60, 0.28), SUN / 11.0, smoothstep(0.05, 0.6, sun)) * 11.0;
    vec3 col = g.albedo * (ambient + leafLight + sunColor * sun * max(wrap, 0.0));

    // The damp stone's glints: a few facets of the wet basalt tilted to
    // mirror the sun, crisp points that come and go as the light moves.
    if (fine && sun > 0.05 && g.moss < 0.5) {
        vec2 gp = (px - parallax * 0.10) / (7.0 * u);
        vec2 gc = floor(gp);
        float gh = hash(gc + 51.3);
        float wetness = clamp(g.wet + sim.r * 0.9, 0.0, 1.0);
        if (gh > 0.90 - 0.06 * wetness) {
            vec2 gat = gc + 0.2 + 0.6 * vec2(hash(gc + 2.1), hash(gc + 8.4));
            float gr = length(gp - gat) * 7.0;
            col += sunColor * sun * exp(-gr * gr / 0.7) * (gh - 0.84) * 0.35 * (0.3 + wetness);
        }
        vec3 h = normalize(TO_SUN + vec3(0.0, 0.0, 1.0));
        col += sunColor * sun * pow(max(dot(g.normal, h), 0.0), 30.0) * 0.010 * wetness;
    }

    // The air over the open canopy glows faintly with scattered sun.
    col += SUN * smoothstep(0.5, 0.95, 1.0 - k.y) * 0.0012;

    // Pollen hanging in the light the breeze carried.
    col += mix(GOLD, PARCHMENT, 0.4) * sim.a * k.x * 0.06;

    vec3 a = impulseCount > 0 ? answers(px) : vec3(0.0);

    if (nearest > -1.0) {
        float clear = smoothstep(4.0, 14.0, nearest);
        float fd = focusAlpha > 0.0 ? rectDistance(px, focused, focusRounding) : FAR;
        if (fd > -1.0 && fd < 80.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.4) : 0.0;
            col += SAGE * exp(-max(fd, 0.0) / 22.0) * (0.030 + 0.03 * flare + 0.02 * voice) * focusAlpha;
        }
        col += SAGE * min(a.y, 1.0) * 0.10 * clear;
        col += mix(SKY, PARCHMENT, 0.5) * min(a.x, 1.0) * 0.05 * clear;
        col += GOLD * min(a.z + sim.r * 0.4, 1.0) * (0.02 + 0.10 * k.x) * clear;
        if (sun > 0.01) col += motes(px, sun, sim.a, u) * clear;
    }

    // A lens's gentle falloff toward the corners.
    vec2 c = px / resolution - 0.5;
    col *= 1.0 - 0.32 * dot(c, c);

    // Film response: a soft shoulder that warms and pales the brightest sun.
    float l = luma(col);
    float knee = 0.16, top = 0.78;
    float held = l < knee ? l : knee + (top - knee) * (1.0 - exp(-(l - knee) / (top - knee)));
    col *= held / max(l, 1e-5);
    col = mix(col, PARCHMENT * held / luma(PARCHMENT), smoothstep(knee, top, held) * 0.15);
    col = pow(col, vec3(1.0 / 2.2));

    col = mix(col, underGlass(col), spread > 0.0 ? 1.0 : inside);
    int over = seen.over;
    if (over >= 0) {
        Window o = window(px, over);
        vec4 r = o.rect;
        float top = exp(-max(px.y - r.y, 0.0) / 110.0);
        col = mix(col, mix(D_GOLD, D_SAGE, 0.4), (0.04 * glassStreak(px, r) + 0.04 * top) * o.alpha * inside);
    }

    float below;
    if (reserved.x > 0.5 && atBar(px, below)) {
        col *= 1.0 - 0.18 * step(below, 0.0);
        col = mix(col, D_SAGE, (1.0 - smoothstep(0.3, 1.1, abs(below))) * 0.10);
    }
    return vec4(col, 1.0);
}

vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 20.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float flare = windowFlare(w.i, 0.5);
    float surge = clamp(abs(w.impact), 0.0, 1.0);
    vec3 outside = worldAt(px + n * 10.0).rgb;
    float lit = max(dot(n, -FALL), 0.0);

    float edge = glassSide(d, 5.0);
    vec3 bent = mix(outside, D_GOLD, 0.10 + 0.12 * lit);
    vec3 rest = mix(vec3(0.33, 0.39, 0.37), D_PARCHMENT, 0.35 * lit);
    vec3 tint = focus ? mix(D_SAGE, D_TEAL, 0.25 * (1.0 - lit)) : rest;
    float line = focus
        ? (1.0 - smoothstep(0.8, 1.8, abs(d - 0.9))) * 0.95
        : (1.0 - smoothstep(0.35, 1.2, abs(d - 0.5))) * 0.72;
    float glint = line * lit * (0.30 + 0.25 * surge);
    float halo = focus ? exp(-max(d, 0.0) / 9.0) * step(0.0, d) * (0.18 + 0.16 * flare + 0.14 * w.lift + 0.20 * surge) : surge * exp(-max(d, 0.0) / 7.0) * step(0.0, d) * 0.22;

    float a = clamp(max(max(edge * 0.62, line), halo), 0.0, 1.0);
    vec3 col = bent * edge * 0.62 * (1.0 - line) + tint * line + D_GOLD * glint * 0.9 + D_SAGE * halo;
    return vec4(min(col, vec3(a)), a);
}
