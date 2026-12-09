// omarchy-cinema contract 18
// Tokyo Night: a rain-slick Shinjuku penthouse window over a deep neon city.
// Three planes of towers recede toward one vanishing point at eye level, so
// their side faces and the roofs below the eye open in true perspective as the
// workspaces slide. The far plane stands veiled in storm mist under a lattice
// tower and a broadcast needle with their red aviation beacons and the haze
// of light rising off them; the mid and near planes carry setbacks, slanted
// crowns, masts, clustered office floors, and vertical neon signboards that
// light the glass beside them. Canyon mist glows up between the towers.
// Rain beads and slides on the pane: every drop is a lens that bends the city
// behind it and catches the sky in a crescent. Out-of-focus city lights drift
// as filled bokeh. The persistent field (stepField) holds the water the
// windows move: gravity runs it down the pane, moving windows wipe the beads
// clear and smear neon condensation, and a dropped window shakes a cascade of
// beads off its sill.

const vec3 DEEP   = vec3(0.016, 0.017, 0.040);
const vec3 STORM  = vec3(0.078, 0.088, 0.155);
const vec3 INK    = vec3(0.030, 0.033, 0.064);
const vec3 BLUE   = vec3(0.478, 0.635, 0.969); // #7aa2f7
const vec3 VIOLET = vec3(0.733, 0.604, 0.969); // #bb9af7
const vec3 CYAN   = vec3(0.490, 0.812, 1.000); // #7dcfff
const vec3 PINK   = vec3(0.969, 0.463, 0.557); // #f7768e
const vec3 AMBER  = vec3(1.000, 0.620, 0.392); // #ff9e64
const vec3 WARM   = vec3(1.000, 0.810, 0.580);
const vec3 COOL   = vec3(0.780, 0.870, 1.000);
const vec3 BEACON = vec3(1.000, 0.180, 0.240);
const vec3 NIGHT  = mix(BLUE, VIOLET, 0.3);
const vec3 LUMA   = vec3(0.2126, 0.7152, 0.0722);
const vec3 SIGNS[5] = vec3[5](BLUE, VIOLET, CYAN, PINK, AMBER);

// Eye level, as a share of the screen's height: the vanishing point.
const float HORIZON = 0.42;

const float KNEE = 0.03, CEILING = 0.095;
vec3 underGlass(vec3 c) {
    vec3 l = c * c, night = NIGHT * NIGHT;
    float y = dot(l, LUMA);
    l = mix(max(vec3(y) + (l - y) * 1.5, 0.0), night * (y / dot(night, LUMA)), 0.25);
    y = dot(l, LUMA);
    float over = max(y - KNEE, 0.0);
    float held = y - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    return sqrt(l * held / max(y, 1e-6));
}

vec3 aura(float along) {
    return mix(BLUE, VIOLET, 0.5 + 0.5 * sin((along - cycle(20.0)) * TAU));
}

// The city's neon from 0 to 1: cyan, blue, violet, pink, amber.
vec3 neon(float h) {
    h = clamp(h, 0.0, 0.9999) * 4.0;
    int i = int(h);
    return mix(SIGNS[i == 0 ? 2 : i == 1 ? 0 : i == 2 ? 1 : 3], SIGNS[i == 0 ? 0 : i == 1 ? 1 : i == 2 ? 3 : 4], fract(h));
}

// Value noise that repeats every `per` lattice cells, so it can scroll by
// whole periods with cycle() and never seam.
float loopNoise(vec2 p, vec2 per) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    vec2 a = mod(i, per), b = mod(i + 1.0, per);
    return mix(mix(hash(a), hash(vec2(b.x, a.y)), u.x), mix(hash(vec2(a.x, b.y)), hash(b), u.x), u.y);
}

// A stripe from a to b of every unit cell, box-filtered over w cells: exact
// at any scale, and its mean (b - a) once w spans cells, so fine facades
// settle into the frost instead of shimmering.
float pulseSum(float x, float a, float b) {
    return floor(x) * (b - a) + clamp(fract(x), a, b) - a;
}
float stripe(float x, float a, float b, float w) {
    w = max(w, 1e-3);
    return (pulseSum(x + 0.5 * w, a, b) - pulseSum(x - 0.5 * w, a, b)) / w;
}

// ---------------------------------------------------------------------------
// The water on the pane (RGBA16F at a quarter of the screen's size):
//   r  water: beads hold a little, the rest slides down a texel a step
//   g  neon condensation smeared by moving windows
//   b  its hue, carried with it
//   a  wiped: glass a moving window swept clear, fogging over again
vec4 stepField(vec2 px) {
    float s = resolution.y / 1440.0;
    vec4 here = fieldAt(px);
    float meander = (noise(px * 0.045 / s + orbit(30.0, 3.0)) - 0.5) * 0.9;
    vec4 above = fieldOffset(px, vec2(meander, -1.0));
    vec4 drift = fieldOffset(px, vec2(meander * 0.1, -0.05));

    const float HOLD = 0.025, SLIDE = 0.55;
    float water = min(here.r, HOLD) * exp(-dt / 5.0)
                + max(here.r - HOLD, 0.0) * (1.0 - SLIDE)
                + max(above.r - HOLD, 0.0) * SLIDE * 0.997;
    float mass = here.g + drift.g;
    float smear = mass * 0.5 * exp(-dt / 2.8);
    float hue = mass > 1e-4 ? (here.g * here.b + drift.g * drift.b) / mass : here.b;
    float wiped = here.a * exp(-dt / 6.0);

    // Now and then a drop strikes the pane; the heavy ones run.
    vec2 cell = floor(px / (150.0 * s));
    float hc = hash(cell + 3.7);
    float beat = cycle(8.0) + hc;
    if (fract(beat) < 0.012) {
        float k = floor(beat);
        vec2 at = (cell + 0.2 + 0.6 * vec2(hash(cell + k), hash(cell - k + 1.3))) * 150.0 * s;
        float r = (1.5 + 2.5 * hash(cell + k * 2.1)) * s;
        float heavy = step(0.6, hash(cell + k * 3.3));
        water = max(water, (0.03 + 0.9 * heavy) * (1.0 - smoothstep(r * 0.5, r, length(px - at))));
    }

    float breakup = 0.45 + 0.85 * noise(px * vec2(0.06, 0.025) / s + orbit(20.0, 1.2));
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        float d = edgeDistance(w);
        if (d > 64.0) continue;
        float motion = min((length(w.velocity) + length(w.sizeVelocity)) / 900.0, 1.0) * w.alpha;
        if (motion > 0.02) {
            // The pane under it is wiped; the water it meets heaps at its
            // leading edge and drips off the trailing one.
            float under = 1.0 - smoothstep(-6.0, 1.0, d);
            wiped = max(wiped, under * min(motion * 2.5, 1.0));
            water *= 1.0 - under * min(motion * 3.0, 1.0);
            vec2 n = edgeNormal(px, w.rect, w.rounding);
            float lead = dot(n, normalize(w.velocity + w.sizeVelocity + 1e-4));
            float rim = exp(-abs(d - 4.0) / 5.0) * step(0.0, d);
            water = max(water, rim * motion * (0.35 * max(lead, 0.0) + 0.5 * step(0.85, breakup) * max(-lead, 0.0)));
            float k = rim * motion * smoothstep(0.75, 1.2, breakup) * 0.06;
            float h = fract(hash(vec2(float(w.i), 9.1)) + around(px, w.rect) * 0.6);
            hue = (smear * hue + k * h) / max(smear + k, 1e-4);
            smear = min(smear + k, 0.9);
        }
        if (abs(w.impact) > 0.04) {
            // A dropped window shakes the beads off its sill.
            float sill = w.rect.y + w.rect.w;
            float spacing = 11.0 * s;
            float b = floor(px.x / spacing);
            float hb = hash(vec2(b, float(w.i) + 0.5));
            vec2 at = vec2((b + 0.2 + 0.6 * hb) * spacing, sill + (3.0 + 5.0 * fract(hb * 7.0)) * s);
            if (hb > 0.35 && px.x > w.rect.x && px.x < w.rect.x + w.rect.z) {
                float r = (1.6 + 2.2 * fract(hb * 13.0)) * s;
                water = max(water, min(abs(w.impact) * 1.8, 1.4) * w.alpha * (1.0 - smoothstep(r * 0.4, r, length(px - at))));
            }
        }
    }

    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        if (e.z > 0.16) break;
        float d = impulseKinds[k] == CLOSE ? length(px - e.xy) - 24.0 : impulseDistance(px, k);
        if (abs(d) < 30.0) {
            float a = (1.0 - abs(d) / 30.0) * e.w * (1.0 - e.z / 0.16) * breakup * 0.3;
            float h = impulseKinds[k] == CLOSE ? 0.45 : impulseKinds[k] == LAND ? 0.05 : 0.3;
            hue = (smear * hue + a * h) / max(smear + a, 1e-4);
            smear = min(smear + a, 1.4);
        }
    }

    return vec4(clamp(water, 0.0, 2.0), clamp(smear, 0.0, 1.4), clamp(hue, 0.0, 1.0), clamp(wiped, 0.0, 1.0));
}

// ---------------------------------------------------------------------------
// The city. Each plane is a row of columns, each holding a tower: a podium
// box and, on some, a narrower tower set back on it, both receding toward the
// vanishing point. Planes run near (0), mid (1), far (2).
const float SHIFT[3] = float[3](0.34, 0.19, 0.08);
const float COLW[3]  = float[3](270.0, 158.0, 92.0);
const float DEPTH[3] = float[3](0.11, 0.07, 0.0);
const float FLOOR[3] = float[3](17.0, 11.0, 6.5);
const float LIT[3]   = float[3](1.0, 0.85, 0.7);

struct Tower {
    vec3 base;    // x0, x1, top of the podium
    vec3 upper;   // the tower set back on it
    float stepped, shape, fall, seed;
};

Tower towerAt(int k, float c, float H) {
    float seed = c * 1.618 + float(k) * 37.0;
    // Three draws for the column, each split into more by its digits.
    vec3 h = vec3(hash(vec2(c * 0.7071 + float(k) * 3.1, 1.37)), hash(vec2(c * 0.5381 - float(k) * 1.9, 4.11)), hash(vec2(c * 0.9137 + float(k) * 0.7, 7.93)));
    vec3 g = fract(h * 13.37 + h.yzx * 7.11);
    vec3 e = fract(h * 71.13 + h.zxy * 3.71);
    float W = COLW[k] * H / 1440.0;
    float w = W * (0.52 + 0.34 * h.x);
    float x0 = c * W + (W - w) * h.y;
    // From the penthouse the near roofs lie well below the eye; a few towers
    // in each plane rise past it.
    vec2 low = k == 0 ? vec2(0.60, 0.90) : k == 1 ? vec2(0.44, 0.70) : vec2(0.37, 0.54);
    vec2 tall = k == 0 ? vec2(0.10, 0.36) : k == 1 ? vec2(0.18, 0.38) : vec2(0.24, 0.38);
    float top = (g.x < (k == 0 ? 0.16 : k == 1 ? 0.24 : 0.3) ? mix(tall.x, tall.y, h.z) : mix(low.x, low.y, h.z)) * H;
    if (k == 0 && g.y > 0.8) top = 2.0 * H;
    Tower t = Tower(vec3(x0, x0 + w, top), vec3(x0, x0 + w, top), 0.0, 0.0, 0.0, seed);
    if (top < (HORIZON - 0.03) * H) {
        // Tall ones step back from a podium, and may end slanted or peaked.
        if (g.z > 0.42) {
            float uw = w * (0.52 + 0.3 * e.x);
            float ux = x0 + (w - uw) * e.y;
            t.upper = vec3(ux, ux + uw, top);
            t.base.z = top + (0.05 + 0.10 * e.z) * H;
            t.stepped = 1.0;
        }
        float form = fract(e.x * 17.0 + g.y);
        t.shape = form > 0.72 ? 1.0 : form > 0.55 ? 2.0 : 0.0;
        t.fall = (t.shape == 1.0 ? fract(e.y * 23.0) - 0.5 : 0.35) * (t.upper.y - t.upper.x);
    }
    return t;
}

// The highest box's top at x: flat, slanted across, or peaked in the middle.
float topAt(Tower T, float x) {
    vec3 b = T.upper;
    float u = clamp((x - b.x) / max(b.y - b.x, 1.0), 0.0, 1.0);
    if (T.shape == 1.0) return b.z + max(T.fall, 0.0) * u + max(-T.fall, 0.0) * (1.0 - u);
    if (T.shape == 2.0) return b.z + T.fall * abs(2.0 * u - 1.0);
    return b.z;
}

// The nearest point of a box p sees: its front face spans b.x to b.y below
// b.z (and above `under`), and it recedes toward vp to `depth` of the way.
// Each edge bounds how far back (t) a point of the box can lie for p to see
// it, as num >= t * den: a positive den caps t, a negative one names the face
// p meets first. Gives that t, its face (0 front, 1 side, 2 roof) and how far
// inside the box's outline p is, in px (negative outside).
float boxHit(vec2 p, vec2 vp, vec3 b, float depth, float under, out float t, out int face) {
    vec4 num = vec4(p.x - b.x, b.y - p.x, p.y - b.z, under - p.y);
    vec4 den = vec4(vp.x - b.x, b.y - vp.x, vp.y - b.z, under - vp.y);
    den += vec4(1e-4) * (1.0 - abs(sign(den)));
    vec4 starts = step(den, vec4(0.0));
    vec4 lower = mix(vec4(-1.0), num / den, starts);
    float lo = max(max(max(lower.x, lower.y), max(lower.z, lower.w)), 0.0);
    vec4 binds = starts * step(lo, lower) * step(1e-6, lo);
    t = lo;
    face = binds.z > 0.5 ? 2 : lo > 0.0 ? 1 : 0;
    vec4 slack = num - lo * den + binds * FAR;
    float d = min(min(slack.x, slack.y), min(slack.z, slack.w));
    return min(d, (depth - lo) * length(vp - p) / max(1.0 - lo, 0.1));
}

// Offices behind a facade, at f px from its top left: floors fh apart, a
// ribbon of glass on each, offices of a few bays that light together in
// clusters, warm or cool, brighter under the ceiling.
vec3 offices(vec2 f, float fh, float seed, vec2 aa, float lit) {
    float row = floor(f.y / fh);
    float band = stripe(f.y / fh, 0.26, 0.84, aa.y / fh);
    float uw = fh * (2.4 + 3.6 * hash(vec2(row, seed)));
    float x = f.x / uw + hash(vec2(seed, row + 0.5)) * 4.0;
    float unit = floor(x);
    float cluster = noise(vec2(unit * 0.32, row * 0.15) + seed * 13.0);
    float h = hash(vec2(unit, row) + seed);
    float on = step(1.0 - lit, cluster * 0.8 + h * 0.2);
    // Seen through the frost, an office is its cluster's glow.
    float coarse = smoothstep(0.35, 0.9, aa.y / fh);
    on = mix(on, smoothstep(0.5 - lit * 0.5, 1.0 - lit * 0.4, cluster) * 0.8, coarse);
    // A few offices turn their lights on or off as the hour goes by.
    if (h > 0.96) on = step(0.5, hash(vec2(unit + seed, row + floor(cycle(3600.0) * 12.0))));
    float lean = fract(seed * 0.618);
    vec3 tint = mix(WARM, COOL, smoothstep(0.3, 0.7, mix(fract(cluster * 9.7 + floor(row / 6.0) * 0.37), lean, 0.55)));
    tint = mix(tint, neon(fract(h * 31.0)), step(0.94, h) * 0.55);
    float level = (0.40 + 0.60 * hash(vec2(unit + 0.3, row) + seed)) * on;
    float walls = 1.0 - 0.8 * stripe(x, 0.0, 0.05, aa.x / uw);
    float bays = 1.0 - 0.35 * stripe(f.x / (fh * 0.62), 0.0, 0.12, aa.x / (fh * 0.62));
    float ceiling = 1.0 + 0.6 * (1.0 - smoothstep(0.26, 0.62, fract(f.y / fh))) * (1.0 - smoothstep(0.4, 1.0, aa.y / fh));
    return tint * band * level * walls * bays * ceiling;
}

// Tower T's face where p sees it on box b, t back toward vp.
vec3 shade(Tower T, vec3 b, int k, int face, float t, vec2 p, vec2 vp, float H, float aa, vec3 spill) {
    float s = H / 1440.0;
    float fh = FLOOR[k] * s;
    float w = b.y - b.x;
    float v = p.y / H;
    float u = t / DEPTH[k];
    float lit = 0.24 + 0.34 * hash(vec2(T.seed, 4.4));
    float crown = hash(vec2(T.seed, 8.8));
    vec3 ink = SIGNS[int(hash(vec2(T.seed, 9.9)) * 4.999)];
    if (face == 2) {
        // A wet roof below the eye: dark, puddled with the sky's glow, and
        // edged by a lit parapet.
        float qx = (p.x - vp.x * t) / (1.0 - t);
        float puddle = noise(vec2(qx / (22.0 * s), u * 6.0) + T.seed);
        vec3 c = mix(INK * 0.8, vec3(0.13, 0.10, 0.22), smoothstep(0.45, 0.8, puddle) * 0.7);
        float edge = length(vp - p) * (DEPTH[k] - t) / max(1.0 - t, 0.1);
        c += ink * exp(-t * length(vp - p) / (1.3 * s)) * (crown > 0.5 ? 0.9 : 0.25);
        c += ink * exp(-edge / (1.3 * s)) * 0.25;
        return c + spill * 0.15;
    }
    vec2 f;
    vec2 aa2 = vec2(aa);
    float side = 0.0;
    if (face == 0) f = vec2(p.x - b.x, p.y - b.z);
    else {
        float qy = (p.y - vp.y * t) / (1.0 - t);
        float deep = w * 0.85;
        f = vec2(u * deep, qy - b.z);
        aa2 = vec2(aa * deep / (DEPTH[k] * max(abs(vp.x - p.x), 1.0)), aa / (1.0 - t));
        side = 1.0;
    }
    // Night glass: indigo, lifting toward the glowing canyon below.
    vec3 c = mix(INK, STORM * 0.95, smoothstep(0.25, 1.0, v) * 0.7) * (1.0 - 0.4 * side);
    c *= 1.0 - 0.3 * stripe(f.x / (fh * 1.24), 0.0, 0.06, aa2.x / (fh * 1.24));
    float sheen = 0.5 + 0.5 * sin(f.x / (fh * 3.1) + T.seed * 5.0 + sin(f.y / (fh * 9.0) + T.seed));
    c += mix(BLUE, VIOLET, sheen) * smoothstep(0.45, 0.9, sheen) * 0.045 * (1.0 - 0.6 * side);
    c += offices(f, fh, T.seed, aa2, lit) * LIT[k] * (1.0 - 0.5 * side) * 0.64;
    // Ledges every few floors on some, catching light on their lip.
    if (hash(vec2(T.seed, 3.3)) > 0.55) {
        float every = 4.0 + floor(4.0 * hash(vec2(T.seed, 3.4)));
        float lip = stripe(f.y / (fh * every), 0.0, 0.05, aa2.y / (fh * every));
        c = mix(c, vec3(0.09, 0.095, 0.17) + ink * 0.18, lip * 0.85);
    }
    // A lit crown on some: a neon band and fins lit from below.
    if (crown > 0.5) {
        float band = exp(-abs(f.y - fh * 0.8) / (0.9 * s));
        float fins = stripe(f.x / (fh * 0.5), 0.3, 0.7, aa2.x / (fh * 0.5)) * smoothstep(fh * 3.2, fh * 1.2, f.y) * step(fh, f.y);
        c += ink * (band * 0.75 + fins * 0.22) * (1.0 - 0.35 * side);
    }
    // The corner catches the city's light.
    if (face == 1) c += mix(BLUE, VIOLET, 0.5) * 0.18 * exp(-t * length(vp - p) / max(1.0 - t, 0.1) / (1.2 * s));
    return c + spill * (0.32 + 0.35 * side);
}

// A vertical neon signboard hung on a tower's edge, one character per its
// width; none when its box is empty.
struct Sign { vec4 box; vec3 ink; float seed, mode; };

Sign signOf(Tower T, int k, float H) {
    if (k == 2 || T.base.z > H) return Sign(vec4(0.0), vec3(0.0), 0.0, 0.0);
    float h = hash(vec2(T.seed, 51.0));
    if (h < 0.3) return Sign(vec4(0.0), vec3(0.0), 0.0, 0.0);
    vec3 r = fract(h * vec3(31.7, 57.3, 91.1));
    float s = H / 1440.0;
    float fh = FLOOR[k] * s;
    float w = (k == 0 ? 22.0 : 13.0) * s;
    float x = r.x > 0.5 ? T.base.y + w * 0.1 : T.base.x - w * 0.1;
    float y0 = T.base.z + fh * (1.5 + 5.0 * r.y);
    float y1 = y0 + w * floor(4.0 + 9.0 * r.z);
    return Sign(vec4(x - w * 0.5, x + w * 0.5, y0, y1), SIGNS[int(fract(h * 17.0) * 4.999)], T.seed, fract(h * 131.3));
}

// How brightly character `ch` of a sign burns now: steady with a hum, a
// chase running down it, or a failing tube.
float signPower(Sign S, float ch) {
    float n = (S.box.w - S.box.z) / (S.box.y - S.box.x);
    if (S.mode > 0.7) return 0.35 + 0.65 * smoothstep(0.45, 0.0, fract(ch / n - cycle(6.0) + S.seed));
    float hum = 0.93 + 0.07 * sin(cycle(2.0) * TAU * 3.0 + S.seed * 9.0);
    if (S.mode < 0.12 && hash(vec2(ch, S.seed)) > 0.7) hum *= step(0.32, loopNoise(vec2(cycle(10.0) * 80.0, ch), vec2(80.0, 999.0)));
    return hum;
}

vec4 signLook(Sign S, vec2 p, float aa) {
    vec2 c = 0.5 * vec2(S.box.x + S.box.y, S.box.z + S.box.w);
    vec2 q = abs(p - c) - 0.5 * vec2(S.box.y - S.box.x, S.box.w - S.box.z);
    float d = max(q.x, q.y);
    float cov = clamp(0.5 - d / aa, 0.0, 1.0);
    if (cov <= 0.0) return vec4(0.0);
    float w = S.box.y - S.box.x;
    vec2 u = vec2((p.x - S.box.x) / w, (p.y - S.box.z) / w);
    float ch = floor(u.y);
    vec2 g = vec2(u.x, fract(u.y));
    float fw = aa / w;
    // A character: strokes on a three by three lattice.
    float ink = 0.0;
    for (int i = 0; i < 3; i++) {
        float fi = float(i);
        float hh = hash(vec2(ch + S.seed * 7.0, fi));
        float hv = hash(vec2(ch - S.seed * 3.0, fi + 5.0));
        float across = 1.0 - smoothstep(0.05, 0.05 + fw, abs(g.y - 0.25 - 0.25 * fi));
        float down = 1.0 - smoothstep(0.05, 0.05 + fw, abs(g.x - 0.28 - 0.22 * fi));
        across *= step(0.3, hh) * smoothstep(0.16 + 0.2 * fract(hh * 7.0), 0.18 + 0.2 * fract(hh * 7.0) + fw, g.x) * smoothstep(0.84 - 0.2 * fract(hh * 13.0), 0.82 - 0.2 * fract(hh * 13.0) - fw, g.x);
        down *= step(0.45, hv) * smoothstep(0.14 + 0.25 * fract(hv * 5.0), 0.16 + 0.25 * fract(hv * 5.0) + fw, g.y) * smoothstep(0.86 - 0.25 * fract(hv * 11.0), 0.84 - 0.25 * fract(hv * 11.0) - fw, g.y);
        ink = max(ink, max(across, down));
    }
    ink = mix(ink, 0.3, smoothstep(0.08, 0.3, fw));
    float tube = exp(-abs(d + 1.4 * w / 16.0) / max(0.7 * w / 16.0, aa * 0.5));
    vec3 col = S.ink * (ink * 1.25 * signPower(S, ch) + tube * 0.85 + 0.10) + vec3(0.02, 0.02, 0.04);
    return vec4(col * cov, cov);
}

// The light a sign throws on what is near it.
vec3 signSpill(Sign S, vec2 p) {
    float w = S.box.y - S.box.x;
    if (w <= 0.0) return vec3(0.0);
    float dx = abs(p.x - 0.5 * (S.box.x + S.box.y));
    float dy = max(max(S.box.z - p.y, p.y - S.box.w), 0.0);
    vec2 fall = max(1.0 - vec2(dx / (w * 6.0), dy / (w * 5.0)), 0.0);
    fall *= fall;
    return S.ink * fall.x * fall.x * fall.y * 0.75;
}

// A point of light: a crisp core and a soft halo.
float lamp(vec2 p, vec2 at, float r) {
    float d = length(p - at);
    return (1.0 - smoothstep(r * 0.5, r * 1.3, d)) + 0.35 * exp(-d / (r * 3.5));
}

// Tokyo's aviation lights blink together, about forty times a minute.
float blink(float seed) {
    float ph = fract(cycle(1.5) + seed * 0.04);
    return smoothstep(0.0, 0.06, ph) * (1.0 - smoothstep(0.22, 0.45, ph));
}

// One column of plane k at p: its tower's colour (premultiplied) and
// coverage, how far back its nearest face is, and the light of its beacons.
vec4 column(Tower T, int k, vec2 p, vec2 vp, float H, float aa, vec3 spill, out float tNear, inout vec3 air) {
    tNear = 1.0;
    float s = H / 1440.0;
    float depth = DEPTH[k];
    // Nothing of it, its side face, mast or beacons reaches p.
    float reach = depth * abs(vp.x - 0.5 * (T.base.x + T.base.y)) + 0.02 * H;
    if (T.base.z > H || p.x < T.base.x - reach || p.x > T.base.y + reach || p.y < min(T.upper.z, T.upper.z + T.fall) - 0.09 * H) return vec4(0.0);
    float t1, t2 = 1.0;
    int f1, f2 = 0;
    float d1 = boxHit(p, vp, T.base, depth, FAR, t1, f1);
    float d2 = -FAR;
    vec3 top = T.upper;
    top.z = T.shape == 0.0 ? T.upper.z : min(T.upper.z, T.upper.z + T.fall);
    if (T.stepped > 0.5) d2 = boxHit(p, vp, top, depth * 0.8, T.base.z, t2, f2);
    // The shaped top cuts the highest box's front and side.
    if (T.shape > 0.0) {
        bool hi = T.stepped > 0.5;
        int f = hi ? f2 : f1;
        float t = hi ? t2 : t1;
        float corner = topAt(T, vp.x > top.y ? top.y : top.x);
        float cut = f == 0 ? p.y - topAt(T, p.x) : (p.y - vp.y * t) - corner * (1.0 - t);
        if (hi) d2 = min(d2, cut);
        else d1 = min(d1, cut);
    }
    float c1 = clamp(d1 / aa + 0.5, 0.0, 1.0), c2 = clamp(d2 / aa + 0.5, 0.0, 1.0);

    // A mast on some of the tall ones, with a beacon at its tip.
    float mast = 0.0;
    vec3 b = T.stepped > 0.5 ? T.upper : T.base;
    float roof = min(topAt(T, b.x), topAt(T, b.y));
    if (roof < 0.47 * H && p.y > roof - 0.09 * H && p.y < roof + 0.02 * H && p.x > b.x - 0.02 * H && p.x < b.y + 0.02 * H) {
        float hb = hash(vec2(T.seed, 61.0));
        float r = (k == 0 ? 2.4 : k == 1 ? 1.8 : 1.3) * s;
        float bl = blink(T.seed);
        if (hb > 0.5) {
            float mx = mix(b.x, b.y, 0.3 + 0.4 * fract(hb * 9.0));
            float tipY = topAt(T, mx) - (0.025 + 0.05 * fract(hb * 5.0)) * H;
            float mw = (k == 0 ? 1.6 : 1.1) * s;
            mast = clamp(0.5 - (abs(p.x - mx) - mw * 0.5) / aa, 0.0, 1.0) * clamp((p.y - tipY) / aa + 0.5, 0.0, 1.0);
            air += BEACON * lamp(p, vec2(mx, tipY), r) * bl;
        }
        air += BEACON * 0.8 * bl * (lamp(p, vec2(b.x + r * 2.0, topAt(T, b.x + r * 2.0) - r), r) + lamp(p, vec2(b.y - r * 2.0, topAt(T, b.y - r * 2.0) - r), r));
    }
    vec4 steel = vec4(vec3(0.07, 0.07, 0.13) * mast, mast);
    if (c1 + c2 <= 0.0) return steel;

    vec3 col1 = c1 > 0.0 ? shade(T, T.base, k, f1, t1, p, vp, H, aa, spill) : vec3(0.0);
    vec3 col2 = c2 > 0.0 ? shade(T, T.upper, k, f2, t2, p, vp, H, aa, spill) : vec3(0.0);
    tNear = c2 > 0.5 ? t2 : t1;
    vec4 tower = vec4(col2 * c2, c2) + vec4(col1 * c1, c1) * (1.0 - c2);
    return tower + steel * (1.0 - tower.a);
}

// What plane k shows at px: its towers and signs (premultiplied) and their
// coverage, and the light its signs and beacons throw into the mist.
vec4 cityPlane(int k, vec2 px, vec2 vp0, float H, float aa, inout vec3 air) {
    vec2 shift = parallax * vec2(SHIFT[k], SHIFT[k] * 0.5);
    vec2 p = px - shift, vp = vp0 - shift;
    float W = COLW[k] * H / 1440.0;
    float c = floor(p.x / W);
    float away = p.x < vp.x ? -1.0 : 1.0;
    // This column's tower, and the one beyond it whose side face reaches over.
    Tower a = towerAt(k, c, H);
    Sign sa = signOf(a, k, H);
    float ta, tb = 1.0;
    vec4 B = vec4(0.0);
    vec3 spill = signSpill(sa, p);
    float edge = away < 0.0 ? p.x - c * W : (c + 1.0) * W - p.x;
    if (k < 2 && edge < DEPTH[k] * abs(vp.x - p.x) + (k == 0 ? 160.0 : 96.0) * H / 1440.0) {
        Tower b = towerAt(k, c + away, H);
        Sign sb = signOf(b, k, H);
        spill += signSpill(sb, p);
        B = column(b, k, p, vp, H, aa, spill, tb, air);
    }
    vec4 A = column(a, k, p, vp, H, aa, spill, ta, air);
    vec4 layer = ta <= tb ? A + B * (1.0 - A.a) : B + A * (1.0 - B.a);
    if (sa.box.y > sa.box.x) {
        vec4 sign = signLook(sa, p, aa);
        layer = sign + layer * (1.0 - sign.a);
    }
    air += spill * 0.16;
    return layer;
}

// The far city's two landmarks: a broadcast needle with its observation
// decks and a lattice tower lit amber, with the haze of light above them.
vec4 landmarks(vec2 px, float H, float aa, inout vec3 air) {
    float s = H / 1440.0;
    vec2 p = px - parallax * vec2(0.05, 0.025);
    vec4 out_ = vec4(0.0);
    float bl = blink(0.0);

    // The needle.
    float x = resolution.x * 0.71;
    float dx = abs(p.x - x);
    if (dx < 150.0 * s) {
        float yA = 0.055 * H, yG = 0.17 * H, yB = 0.70 * H;
        float y = p.y;
        float hw = y < yG ? mix(0.8, 2.6, clamp((y - yA) / (yG - yA), 0.0, 1.0)) * s
                          : mix(3.5, 30.0, pow(clamp((y - yG) / (yB - yG), 0.0, 1.0), 1.7)) * s;
        float gallery = step(0.196 * H, y) * step(y, 0.208 * H);
        float deck = step(0.244 * H, y) * step(y, 0.266 * H);
        hw = max(hw, max(gallery * 9.0, deck * 13.5) * s);
        float cov = clamp(0.5 - (dx - hw) / aa, 0.0, 1.0) * clamp((y - yA) / aa + 0.5, 0.0, 1.0);
        vec3 light = mix(CYAN, VIOLET, 0.5 + 0.5 * sin(cycle(900.0) * TAU));
        float body = smoothstep(yG, yG + 0.02 * H, y);
        float edge = exp(-max(hw - dx, 0.0) / (1.4 * s));
        float spine = exp(-dx / (1.1 * s)) * body;
        float rise = 0.75 + 0.25 * smoothstep(0.7, 1.0, fract(y / (40.0 * s) + cycle(6.0)));
        float windows = (gallery + deck) * stripe(p.x / (3.0 * s), 0.25, 0.75, aa / (3.0 * s));
        vec3 col = INK * 1.3 + light * (edge * 0.45 + spine * 0.35) * rise + COOL * windows * 0.9;
        out_ = vec4(col * cov, cov);
        float halo = exp(-max(dx - hw, 0.0) / (22.0 * s)) * step(yA, y);
        float beam = exp(-pow(dx / (9.0 * s), 2.0)) * exp(-max(yA - y, 0.0) / (0.22 * H)) * step(y, yA);
        air += light * (halo * 0.07 + beam * 0.10);
        air += BEACON * bl * (lamp(p, vec2(x, yA), 2.0 * s) + 0.7 * lamp(p, vec2(x - 9.0 * s, 0.196 * H), 1.4 * s) + 0.7 * lamp(p, vec2(x + 13.5 * s, 0.244 * H), 1.4 * s));
    }

    // The lattice tower.
    x = resolution.x * 0.29;
    dx = abs(p.x - x);
    if (dx < 150.0 * s) {
        float yA = 0.15 * H, yT = 0.23 * H, yB = 0.70 * H;
        float y = p.y;
        float v = clamp((y - yT) / (yB - yT), 0.0, 1.0);
        float hw = y < yT ? mix(0.8, 2.4, clamp((y - yA) / (yT - yA), 0.0, 1.0)) * s : mix(3.0, 62.0, pow(v, 2.2)) * s;
        float top = step(0.285 * H, y) * step(y, 0.295 * H);
        float main = step(0.41 * H, y) * step(y, 0.426 * H);
        hw = max(hw, max(top * 7.5, main * 21.0) * s);
        float arch = clamp((dx - 0.62 * hw * smoothstep(0.82, 1.0, v)) / aa + 0.5, 0.0, 1.0);
        float cov = clamp(0.5 - (dx - hw) / aa, 0.0, 1.0) * clamp((y - yA) / aa + 0.5, 0.0, 1.0) * arch;
        float pitch = 7.0 * s;
        float mesh = max(stripe((p.x - x + y) / pitch, 0.0, 0.2, aa / pitch), stripe((p.x - x - y) / pitch, 0.0, 0.2, aa / pitch));
        float edge = exp(-max(hw - dx, 0.0) / (1.6 * s));
        vec3 glow = mix(mix(AMBER, WARM, 0.35), AMBER, v);
        vec3 col = INK + glow * (0.18 + 0.5 * mesh + 0.45 * edge) * mix(0.9, 0.6, v) + COOL * (top + main) * 0.8;
        vec4 lt = vec4(col * cov, cov);
        out_ = out_ + lt * (1.0 - out_.a);
        air += glow * exp(-max(dx - hw, 0.0) / (16.0 * s)) * step(yA, y) * 0.07;
        air += glow * exp(-pow(dx / (7.0 * s), 2.0)) * exp(-max(yA - y, 0.0) / (0.12 * H)) * step(y, yA) * 0.06;
        air += BEACON * bl * lamp(p, vec2(x, yA), 1.6 * s);
    }
    return out_;
}

// Storm cloud low over the city, lit from beneath by its neon.
vec3 skyAt(vec2 px, float v, float s, float hue) {
    vec3 c = mix(DEEP * 0.8, vec3(0.070, 0.056, 0.140), smoothstep(-0.05, HORIZON + 0.04, v));
    c += mix(VIOLET, PINK, 0.45) * 0.16 * exp(-pow((v - HORIZON) / 0.12, 2.0));
    vec2 q = vec2(px.x / (700.0 * s) + cycle(1800.0) * 8.0, v * 5.0 + 0.3);
    float n = 0.62 * loopNoise(q, vec2(8.0, 999.0)) + 0.38 * loopNoise(q * 3.0 + vec2(0.0, 3.1), vec2(24.0, 999.0));
    float cloud = smoothstep(0.34, 0.72, n);
    float under = smoothstep(0.02, HORIZON, v);
    vec3 lit = mix(vec3(0.060, 0.058, 0.125), mix(VIOLET, neon(hue), 0.45) * 0.40, under * under);
    float belly = smoothstep(0.5, 0.85, n) * (0.3 + 0.7 * under);
    return mix(c, lit, cloud * 0.9) + mix(VIOLET, PINK, 0.3) * belly * 0.09;
}

// The glowing canyon mist between the towers: cool storm high up, the
// street's neon low down, with sheets of rain falling through it.
vec3 mistAt(vec2 px, float v, float low, float s, float hue) {
    float swell = loopNoise(vec2(px.x / (450.0 * s) - cycle(600.0) * 12.0, v * 3.0), vec2(12.0, 999.0));
    vec3 c = mix(vec3(0.066, 0.062, 0.130), neon(hue) * (0.26 + 0.16 * swell), low * 0.95);
    float fine = low * (1.0 - smoothstep(0.5, 2.0, spread));
    if (fine <= 0.0) return c;
    float sheets = loopNoise(vec2(px.x / (5.0 * s) + px.y / (16.0 * s), px.y / (140.0 * s) - cycle(2.0) * 8.0), vec2(4096.0, 8.0));
    return c * (1.0 + (sheets - 0.5) * 0.28 * fine);
}

// The whole city at px, front to back: mist before each plane, then the
// plane, until nothing behind can show; the sky last.
vec3 city(vec2 px, float H, float aa) {
    float s = H / 1440.0;
    vec2 vp = vec2(0.5 * resolution.x, HORIZON * H);
    float v = px.y / H;
    float low = smoothstep(HORIZON - 0.10, 1.0, v);
    float hue = loopNoise(vec2(px.x / (900.0 * s) + cycle(1200.0) * 6.0, 0.37), vec2(6.0, 999.0));
    vec3 mist = mistAt(px, v, low, s, hue);
    const float THIN[5] = float[5](0.01, 0.16, 0.40, 0.30, 0.0);
    const float LOW[5]  = float[5](0.25, 1.00, 1.50, 0.70, 0.0);
    vec3 col = vec3(0.0);
    float T = 1.0;
    for (int k = 0; k < 5; k++) {
        float a = 1.0 - exp(-(THIN[k] + LOW[k] * low));
        col += T * a * mist * (1.0 + 0.15 * float(k));
        T *= 1.0 - a;
        if (k == 4) break;
        vec3 air = vec3(0.0);
        vec4 layer = k < 3 ? cityPlane(k, px, vp, H, aa, air) : landmarks(px, H, aa, air);
        col += T * (layer.rgb + air);
        T *= 1.0 - layer.a;
        if (T < 0.004) return col;
    }
    return col + T * skyAt(px, v, s, hue);
}

// ---------------------------------------------------------------------------
// Rain on the pane. Every drop is a small lens: it shows the city bent and
// turned over, a dark rim where the light leaves it, a crescent of sky at its
// top left and a soft caustic low inside.
struct Lens { vec2 bend; float cover, spec, caustic, rim; };
const Lens DRY = Lens(vec2(0.0), 0.0, 0.0, 0.0, 0.0);

// A drop of radius r seen at n = (px - centre) / r; drops smaller than the
// glass's frost fade, so the frosted world stays silky.
void drop(inout Lens g, vec2 n, float r, float amount) {
    float aa = (0.8 + spread) / r;
    float l2 = dot(n, n);
    if (l2 >= (1.0 + aa) * (1.0 + aa)) return;
    float l = sqrt(l2);
    float c = (1.0 - smoothstep(1.0 - aa, 1.0 + aa, l)) * amount * (1.0 - smoothstep(0.5, 1.4, spread / r));
    if (c <= g.cover) return;
    float lit = max(1.0 - l2, 0.0);
    vec2 dir = n / max(l, 1e-3);
    float crescent = smoothstep(0.45, 0.85, dot(dir, vec2(-0.6, -0.8))) * smoothstep(0.5, 0.78, l) * smoothstep(1.0, 0.86, l);
    float glint = exp(-dot(n - vec2(-0.34, -0.42), n - vec2(-0.34, -0.42)) * 70.0) * smoothstep(1.5, 5.0, r / max(resolution.y / 1440.0, 0.1));
    g.bend = mix(g.bend, -n * (r * 2.4 + 6.0), c);
    g.spec = max(g.spec, (crescent * 0.45 + glint * 0.7) * c * smoothstep(1.0, 4.0, r / max(resolution.y / 1440.0, 0.1)));
    g.caustic = max(g.caustic, exp(-dot(n - vec2(0.06, 0.5), n - vec2(0.06, 0.5)) * 6.0) * lit * c);
    g.rim = max(g.rim, smoothstep(0.72, 1.0, l) * c * 0.4);
    g.cover = c;
}

// Beads that cling where they landed, one at most to each cell.
void beads(inout Lens g, vec2 px, float cell, float seed, float density, vec2 radius, float wipe) {
    vec2 id = floor(px / cell);
    if (hash(id + seed) > density) return;
    float h = hash(id + seed + 17.3);
    float r = mix(radius.x, radius.y, h * h);
    vec2 c = (id + 0.5) * cell + (vec2(hash(id + seed + 3.1), hash(id + seed + 5.7)) - 0.5) * (cell - 2.4 * r);
    vec2 n = (px - c) / r;
    n.y *= n.y < 0.0 ? 1.08 : 0.94;
    drop(g, n, r, 1.0 - wipe);
}

// Sliding drops, one to a lane: each waits, then runs faster down a
// meandering path until it catches, again and again, and its trail of film
// and left-behind beads fades above it.
const float PAUSE = 0.45;

// How far down its run a sliding drop is (0 to 1) at `phase` of its period:
// `stops` times it waits, then runs faster until it catches. And the phase
// at which it passed a point that far down.
float runDown(float phase, float stops) {
    float m = clamp((fract(phase * stops) - PAUSE) / (1.0 - PAUSE), 0.0, 1.0);
    return (floor(phase * stops) + m * m) / stops;
}
float passedAt(float y, float stops) {
    y = clamp(y, 0.0, 0.9999) * stops;
    return (floor(y) + PAUSE + (1.0 - PAUSE) * sqrt(fract(y))) / stops;
}

void slider(inout Lens g, vec2 px, float lane, vec2 radius, float seed, float wipe, float s) {
    float col = floor(px.x / lane);
    float h0 = hash(vec2(col, seed));
    if (h0 > 0.78) return;
    vec2 h = fract(h0 * vec2(37.17, 91.31) + vec2(0.13, 0.71));
    float r = mix(radius.x, radius.y, h.x);
    float xc = (col + 0.3 + 0.4 * h.y) * lane;
    float tx = px.x - xc - 4.0 * s * sin(px.y / (52.0 * s) + h.x * 20.0) - 1.5 * s * sin(px.y / (21.0 * s) + h.y * 30.0);
    if (abs(tx) > r * 1.3 + 2.0) return;
    // Periods that divide the hour: 12, 15, 18, 20, 24 or 30 s.
    float period = h.y < 0.17 ? 12.0 : h.y < 0.34 ? 15.0 : h.y < 0.5 ? 18.0 : h.y < 0.67 ? 20.0 : h.y < 0.84 ? 24.0 : 30.0;
    float stops = 3.0 + floor(h.x * 4.0);
    float span = resolution.y + 8.0 * r + 60.0 * s;
    float lift = 4.0 * r + 30.0 * s;
    float phase = fract(cycle(period) + h0 * 7.0);
    float headY = runDown(phase, stops) * span - lift;
    float dy = px.y - headY;

    // The head: a teardrop, its tail drawn up the path while it runs.
    if (abs(dy) < 2.0 * r) {
        float m = fract(phase * stops);
        float run = smoothstep(PAUSE, PAUSE + 0.15, m);
        vec2 n = vec2(tx / (r * (1.0 + 0.08 * run)), dy / r);
        n.y *= n.y < 0.0 ? mix(0.78, 0.55, run) : 0.95;
        drop(g, n, r, 1.0);
    }
    if (dy > -r) return;

    // Its trail: how long ago the head passed this height, wrapping into
    // the last run's trail below it.
    float age = fract(phase - passedAt((px.y + lift) / span, stops)) * period;
    float fresh = 1.0 - smoothstep(0.0, 2.2, age);
    if (fresh > 0.0) {
        float tw = r * (0.18 + 0.22 * fresh);
        float x = tx / tw;
        float film = (1.0 - smoothstep(1.0 - (0.8 + spread) / tw, 1.0, abs(x))) * fresh * (1.0 - smoothstep(0.6, 1.6, spread / tw)) * (1.0 - wipe);
        if (film > g.cover * 0.8) {
            g.bend = mix(g.bend, vec2(-x * tw * 2.0, 0.0), film * 0.8);
            g.spec = max(g.spec, exp(-pow((x + 0.5) / 0.22, 2.0)) * film * fresh * 0.2);
            g.cover = max(g.cover, film * 0.6);
        }
    }
    // Beads it left behind, until the next run sweeps them up.
    float spacing = r * 1.7;
    float i = floor(px.y / spacing);
    float hb = hash(vec2(i, col + seed * 3.0));
    if (hb < 0.4 || age > period * 0.85) return;
    float by = (i + 0.2 + 0.6 * fract(hb * 7.0)) * spacing;
    float br = r * (0.16 + 0.2 * fract(hb * 13.0)) * (1.0 - smoothstep(period * 0.5, period * 0.85, age));
    if (br > 0.2) drop(g, vec2(tx - (fract(hb * 29.0) - 0.5) * r * 0.5, px.y - by) / br, br, 1.0 - wipe);
}

// City lights far out of focus behind the rain: filled discs, brighter
// toward a soft rim, warmer at the heart, drifting slowly up and across.
vec3 bokeh(vec2 px, float cell, float seed, float drift, float shift, float s) {
    vec2 p = px - parallax * shift + orbit(60.0, 10.0 * s) + vec2(0.0, cycle(drift) * cell);
    vec2 id = floor(p / cell);
    vec2 key = vec2(id.x, mod(id.y + floor(time / drift), 3600.0 / drift));
    float h = hash(key + seed);
    if (h > 0.2) return vec3(0.0);
    float r = cell * (0.13 + 0.16 * hash(key + seed + 1.7));
    vec2 c = (id + 0.5) * cell + (vec2(hash(key + seed + 2.3), hash(key + seed + 4.1)) - 0.5) * (cell - 2.0 * r - 4.0);
    float d = length(p - c);
    float edge = 2.0 + spread * 0.6;
    float disc = 1.0 - smoothstep(r - edge, r + edge, d);
    if (disc <= 0.0) return vec3(0.0);
    float x = d / r;
    float ring = smoothstep(0.6, 0.98, x);
    vec3 ink = SIGNS[int(hash(key + seed + 6.1) * 4.999)];
    ink = mix(ink, WARM, 0.3 * hash(key + seed + 8.3));
    vec3 heart = mix(ink, mix(ink, WARM, 0.45), 1.0 - x);
    float breathe = 0.72 + 0.28 * sin(cycle(12.0) * TAU + h * 40.0);
    float low = smoothstep(0.3, 0.85, px.y / resolution.y);
    return heart * disc * (0.20 + 0.16 * ring * ring) * breathe * low;
}

vec3 answers(vec2 px) {
    vec3 light = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.4) break;
        if (kind == CLOSE) {
            light += VIOLET * glowLine(closingFront(px, e), 1.5) * 0.7 * swell(age, 0.1, 1.2);
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0) continue;
        if (kind == LAND) {
            light += CYAN * glowLine(abs(d - age * 280.0), 1.5) * 0.65 * (1.0 - smoothstep(0.0, 1.2, age)) * e.w;
        } else if (kind == OPEN) {
            light += BLUE * glowLine(openingFront(d, min(age, 0.7)), 1.5) * 0.65 * swell(age, 0.1, 0.7);
        } else if (kind == FOCUS) {
            light += BLUE * 0.45 * focusWarmth(d, e);
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float shadow = 0.0, contact = 0.0, focusRounding = 0.0;
    vec3 light = vec3(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float elev = clamp(w.lift - w.impact * 0.25, 0.0, 1.2);
        shadow = max(shadow, windowShadow(px, w, vec2(0.1, 1.0), 14.0 + 24.0 * elev, 22.0 + 26.0 * elev));
        if (w.d > 0.0) contact = max(contact, exp(-w.d / 7.0) * w.alpha);
        if (w.i == focusedIndex) focusRounding = w.rounding;
        if (w.d > 0.0 && w.d < 44.0) {
            float along = around(px, w.rect);
            float k = fract(along - cycle(12.0) - float(w.i) * 0.29) - 0.5;
            light += aura(along) * exp(-k * k * 900.0) * exp(-w.d / 5.5) * 0.5 * w.alpha;
        }
        float underY = px.y - (w.rect.y + w.rect.w);
        if (underY > 0.0 && underY < 70.0 && px.x > w.rect.x - 12.0 && px.x < w.rect.x + w.rect.z + 12.0) {
            float alongX = (px.x - w.rect.x) / max(w.rect.z, 1.0);
            float streak = exp(-underY / (22.0 + 18.0 * w.lift)) * (0.55 + 0.45 * sin(px.x * 0.09 + cycle(6.0) * TAU));
            light += mix(BLUE, VIOLET, alongX) * streak * 0.12 * w.alpha;
        }
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);

    float H = resolution.y, s = H / 1440.0, aa = 0.8 + spread;
    vec2 uv = px / resolution;

    // The water the windows moved: its slope bends and lights the pane.
    vec4 f = fieldAt(px);
    float film = f.r / (f.r + 0.08);
    vec2 slope = vec2(fieldOffset(px, vec2(1.0, 0.0)).r, fieldOffset(px, vec2(0.0, 1.0)).r);
    slope = slope / (slope + 0.08) - film;
    float wipe = clamp(f.a, 0.0, 1.0);

    // The rain on the pane, and the city through it.
    Lens g = DRY;
    beads(g, px, 19.0 * s, 3.1, 0.30, vec2(1.0, 3.0) * s, wipe);
    beads(g, px + vec2(7.3, 3.9) * s, 41.0 * s, 8.7, 0.22, vec2(2.4, 6.0) * s, wipe);
    slider(g, px, 78.0 * s, vec2(5.5, 9.5) * s, 1.7, wipe, s);
    slider(g, px + vec2(31.0 * s, 0.0), 46.0 * s, vec2(3.0, 5.2) * s, 5.3, wipe, s);
    vec2 bend = g.bend - slope * 48.0 * s;
    vec2 at = px + bend;
    vec3 col = city(at, H, aa);
    vec3 b = bokeh(at, 170.0 * s, 1.0, 120.0, 0.26, s) + bokeh(at, 250.0 * s, 2.0, 180.0, 0.42, s) * 0.75;
    col += b * mix(1.0, 0.5, inside) * (0.85 + 0.35 * voice);

    // Lenses brighten what they gather, darken at the rim and catch the sky.
    col *= (1.0 + 0.22 * g.cover) * (1.0 - 0.6 * g.rim);
    col += (col * 1.8 + vec3(0.03, 0.035, 0.07)) * g.caustic * 0.7;
    col += vec3(0.86, 0.90, 1.0) * g.spec * 0.85;
    float glisten = max(dot(slope, vec2(0.6, 0.8)), 0.0);
    col += vec3(0.80, 0.86, 1.0) * smoothstep(0.03, 0.25, glisten) * film * 0.6 * (1.0 - smoothstep(1.0, 4.0, spread));
    col *= 1.0 - 0.25 * smoothstep(0.05, 0.3, -dot(slope, vec2(0.6, 0.8))) * film;

    vec2 v = uv - 0.5;
    col *= (1.0 - 0.55 * shadow) * (1.0 - 0.18 * contact * (1.0 - inside)) * (1.0 - 0.3 * dot(v, v));

    // Neon condensation smeared by the windows.
    light += neon(f.b) * f.g * smoothstep(0.0, 1.0, f.g) * 0.32 * (1.0 - inside * 0.5);

    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
        light += aura(around(px, focused)) * exp(-max(fd, 0.0) / 26.0) * step(0.0, fd) * (0.22 + 0.42 * flare + 0.16 * voice) * focusAlpha;
    }
    if (impulseCount > 0) light += answers(px) * mix(1.0, 0.6, inside);

    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += mix(BLUE, VIOLET, 0.4) * 0.05 * glassStreak(px, o.rect) * o.alpha;
    }

    // Under a bar, a breath of shade and glow, never a line.
    float below;
    if (reserved.x > 0.5 && atBar(px, below)) light += mix(BLUE, VIOLET, 0.5) * 0.035 * exp(-max(below, 0.0) / 18.0) * smoothstep(-1.0, 6.0, below);

    col += (1.0 - col) * (1.0 - exp(-light));
    return vec4(spread > 0.0 ? underGlass(col) : col, 1.0);
}

vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 30.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float along = around(px, w.rect);
    vec3 tint = focus ? aura(along) : vec3(0.26, 0.29, 0.43);
    float top = clamp(-n.y, 0.0, 1.0);
    vec3 behind = d < 8.0 ? worldAt(px - n * 9.0).rgb : vec3(0.0);
    float bevel = glassSide(d, 5.0) * (0.65 + 0.35 * top);
    float surge = clamp(abs(w.impact), 0.0, 1.0);
    float rim = (1.0 - smoothstep(0.35, 1.3, abs(d - 0.5))) * (focus ? 0.92 : 0.58) * (0.85 + 0.3 * w.lift + 0.25 * surge);
    float catchLight = (1.0 - smoothstep(0.2, 1.0, abs(d + 1.2))) * (top * 0.6 + 0.4 * clamp(-n.x, 0.0, 1.0)) * (focus ? 0.5 : 0.28);
    float sheen = focus ? exp(-pow((fract(along - cycle(10.0)) - 0.5) * 14.0, 2.0)) * (1.0 - smoothstep(0.0, 2.5, abs(d))) * 0.55 * w.lift : 0.0;
    float glow = focus ? (0.18 * exp(-max(d, 0.0) / 4.0) + 0.13 * exp(-max(d, 0.0) / 16.0)) * step(0.0, d) * (1.0 + 0.45 * w.lift + 0.35 * surge) : surge * exp(-max(d, 0.0) / 8.0) * step(0.0, d) * 0.25;
    vec3 col = behind * 1.2 * bevel * 0.85 + mix(tint, CYAN, surge * 0.4) * rim + vec3(0.80, 0.85, 1.0) * (catchLight + sheen) + tint * glow;
    float a = clamp(max(max(bevel * 0.85, rim), max(catchLight + sheen, glow)), 0.0, 1.0);
    return vec4(col, a);
}
