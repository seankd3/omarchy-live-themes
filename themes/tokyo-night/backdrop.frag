// omarchy-cinema contract 18
// Tokyo Night: rain on a dark penthouse window at night, seen through a macro
// lens focused on the glass at f/1.2. The city beyond is only light: storm
// indigo air, the soft discs of its lights thrown far out of focus (oval, as
// an anamorphic lens draws them, and pinched into cat's eyes toward the
// frame's edges), and the wet streets' reflections running down beneath the
// farthest. On the pane a fine condensation softens them further; beads cling
// in it, each a lens holding the city small and upside down, dark at its rim,
// a point of skylight at its shoulder and a caustic glowing low inside, and
// each clears a little ring of fog around it. Heavy drops wait, then run,
// wiping clear tracks that slowly fog over again. The persistent field
// (stepField) holds the water the windows move: they squeegee the pane clear,
// heap a ridge of water along their leading edge, smear the neon into the wet
// film, and a dropped window shakes its sill's beads loose.

const vec3 BLUE    = vec3(0.478, 0.635, 0.969); // #7aa2f7
const vec3 VIOLET  = vec3(0.733, 0.604, 0.969); // #bb9af7
const vec3 CYAN    = vec3(0.490, 0.812, 1.000); // #7dcfff
const vec3 AMBER   = vec3(1.000, 0.620, 0.392); // #ff9e64
const vec3 CRIMSON = vec3(0.969, 0.463, 0.557); // #f7768e
const vec3 TOP     = vec3(0.035, 0.043, 0.071); // #090b12
const vec3 LOW     = vec3(0.078, 0.094, 0.157); // #141828
const vec3 SKY     = vec3(0.780, 0.850, 1.000);
const vec3 WARM    = vec3(1.000, 0.880, 0.760);
const vec3 NIGHT   = mix(BLUE, VIOLET, 0.3);
const vec3 LUMA    = vec3(0.2126, 0.7152, 0.0722);

// The world is lit in linear light (each colour squared) and shown again
// as its square root.
vec3 lin(vec3 c) { return c * c; }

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

// The city's lights: mostly sapphire, then violet and cyan, distant amber,
// and now and then crimson.
vec3 ink(float h) {
    return h < 0.34 ? BLUE : h < 0.56 ? VIOLET : h < 0.76 ? CYAN : h < 0.93 ? AMBER : CRIMSON;
}

// ---------------------------------------------------------------------------
// The water on the pane (RGBA16F at a quarter of the screen's size):
//   r  water: a film holds, the rest runs down a texel at a time
//   g  neon smeared into the wet film by moving windows
//   b  its hue, carried with it
//   a  wiped: glass a window swept clear, fogging over again in about 8 s
vec4 stepField(vec2 px) {
    float s = resolution.y / 1080.0;
    vec4 here = fieldAt(px);
    float meander = (noise(px * 0.05 / s) - 0.5) * 0.9;
    vec4 above = fieldOffset(px, vec2(meander, -1.0));

    const float HOLD = 0.03, SLIDE = 0.92;
    float water = min(here.r, HOLD) * exp(-dt / 6.0)
                + max(here.r - HOLD, 0.0) * (1.0 - SLIDE)
                + max(above.r - HOLD, 0.0) * SLIDE * 0.996;
    float smear = here.g * exp(-dt / 3.5);
    float hue = here.b;
    float wiped = here.a * exp(-dt / 2.7);

    float breakup = noise(px * vec2(0.07, 0.03) / s);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        float d = edgeDistance(w);
        if (d > 40.0 * s) continue;
        vec2 move = w.velocity + w.sizeVelocity;
        float motion = min(length(move) / 700.0, 1.0) * w.alpha;
        if (motion > 0.02) {
            // A squeegee: the pane under it wiped clear of fog and beads,
            // the water it meets heaped into a ridge on its leading edge and
            // left in drips off its trailing one.
            float under = 1.0 - smoothstep(-4.0, 2.0, d);
            wiped = max(wiped, under * min(motion * 3.0, 1.0));
            water *= 1.0 - under * min(motion * 3.0, 1.0);
            vec2 n = edgeNormal(px, w.rect, w.rounding);
            float lead = dot(n, move / max(length(move), 1e-3));
            float rim = exp(-abs(d - 5.0 * s) / (4.0 * s)) * step(0.0, d);
            water = max(water, rim * motion * (smoothstep(0.25, 0.75, breakup) * 0.5 * max(lead, 0.0) + 0.4 * step(0.8, breakup) * max(-lead, 0.0)));
            vec2 dir = move / max(length(move), 1e-3);
            float streak = noise(vec2(dot(px, vec2(-dir.y, dir.x)) / (14.0 * s), dot(px, dir) / (220.0 * s)));
            float k = under * motion * smoothstep(0.45, 0.9, streak) * 0.007;
            float h = fract(hash(vec2(float(w.i), 9.1)) + streak * 0.6);
            hue = (smear * hue + k * h) / max(smear + k, 1e-4);
            smear = min(smear + k, 1.0);
        }
        if (abs(w.impact) > 0.05) {
            // A dropped window shakes the beads off its sill.
            float sill = w.rect.y + w.rect.w;
            float spacing = 29.0 * s;
            float b = floor(px.x / spacing);
            float hb = hash(vec2(b, float(w.i) + 0.5));
            vec2 at = vec2((b + 0.3 + 0.4 * hb) * spacing, sill + (5.0 + 30.0 * fract(hb * 7.0)) * s);
            if (hb > 0.4 && px.x > w.rect.x && px.x < w.rect.x + w.rect.z) {
                float r = (3.5 + 3.0 * fract(hb * 13.0)) * s;
                water = max(water, min(abs(w.impact) * 1.6, 1.2) * w.alpha * (1.0 - smoothstep(r * 0.3, r, length(px - at))));
            }
        }
    }
    return vec4(clamp(water, 0.0, 2.0), clamp(smear, 0.0, 1.0), clamp(hue, 0.0, 1.0), clamp(wiped, 0.0, 1.0));
}

// ---------------------------------------------------------------------------
// The city beyond, as light, in linear light. `fog` (0 to 1) is how much of
// the pane's condensation it is seen through, which spreads every disc.

// Where the city's lights and lit towers stand, drawn once: for each light
// where it stands across (x) and up (y), its size (z) and its phase (w); how
// it sways, as the cosine and sine of its phase and of its second phase; and
// for each tower where it stands, how wide and which colour.
const vec4 LIGHT[32] = vec4[32](
    vec4(0.7057, 0.0313, 0.4187, 0.8933), vec4(0.3604, 0.7831, 0.2115, 0.2629),
    vec4(0.3369, 0.3723, 0.1384, 0.5083), vec4(0.7017, 0.4334, 0.9609, 0.1211),
    vec4(0.5767, 0.8480, 0.4927, 0.6848), vec4(0.8623, 0.2480, 0.2988, 0.2158),
    vec4(0.4390, 0.5440, 0.2162, 0.0886), vec4(0.7654, 0.7938, 0.6676, 0.0750),
    vec4(0.6831, 0.2676, 0.6240, 0.2119), vec4(0.8099, 0.3131, 0.1267, 0.6910),
    vec4(0.1470, 0.1338, 0.2087, 0.6672), vec4(0.4067, 0.1580, 0.8235, 0.1089),
    vec4(0.1549, 0.9085, 0.8837, 0.2606), vec4(0.9819, 0.6608, 0.9739, 0.7004),
    vec4(0.0391, 0.9229, 0.9036, 0.9131), vec4(0.2601, 0.2310, 0.3721, 0.5887),
    vec4(0.6528, 0.9907, 0.5463, 0.5681), vec4(0.5840, 0.5681, 0.8674, 0.6284),
    vec4(0.6492, 0.0355, 0.3156, 0.2100), vec4(0.1641, 0.1279, 0.9303, 0.2742),
    vec4(0.3218, 0.8484, 0.4053, 0.5576), vec4(0.2766, 0.8148, 0.2698, 0.0574),
    vec4(0.5198, 0.0769, 0.1307, 0.8235), vec4(0.6812, 0.2427, 0.1282, 0.0845),
    vec4(0.6774, 0.3344, 0.9690, 0.6764), vec4(0.7249, 0.8424, 0.1517, 0.2207),
    vec4(0.9678, 0.5312, 0.7480, 0.5366), vec4(0.8557, 0.5986, 0.4172, 0.0715),
    vec4(0.7837, 0.4283, 0.9983, 0.4702), vec4(0.1851, 0.7175, 0.2710, 0.9180),
    vec4(0.8159, 0.6122, 0.6192, 0.2471), vec4(0.2751, 0.8846, 0.6553, 0.1726));
const vec3 TOWERS[6] = vec3[6](vec3(0.1940, 0.0075, 0.6191), vec3(0.0397, 0.2811, 0.7503), vec3(0.6882, 0.9941, 0.1193), vec3(0.6042, 0.0130, 0.6794), vec3(0.8754, 0.6320, 0.3794), vec3(0.1228, 0.8721, 0.4751));
const vec4 SWAY[32] = vec4[32](
    vec4(0.7836, -0.6213, -0.2676, 0.9635), vec4(-0.0812, 0.9967, -0.9759, 0.2184),
    vec4(-0.9986, -0.0521, -0.6351, -0.7725), vec4(0.7242, 0.6895, 0.9706, 0.2407),
    vec4(-0.3982, -0.9173, 0.5606, 0.8281), vec4(0.2131, 0.9770, -1.0000, -0.0074),
    vec4(0.8489, 0.5285, -0.2796, 0.9601), vec4(0.8911, 0.4537, -0.2337, -0.9723),
    vec4(0.2370, 0.9715, 0.3553, -0.9347), vec4(-0.3620, -0.9322, 0.3798, -0.9251),
    vec4(-0.4969, -0.8678, 0.6687, -0.7436), vec4(0.7750, 0.6320, 0.7911, -0.6116),
    vec4(-0.0667, 0.9978, 0.7922, 0.6102), vec4(-0.3064, -0.9519, -0.6826, -0.7308),
    vec4(0.8546, -0.5194, 0.1622, -0.9868), vec4(-0.8485, -0.5292, 0.9390, -0.3440),
    vec4(-0.9098, -0.4150, 0.8451, 0.5346), vec4(-0.6918, -0.7221, -0.9633, 0.2684),
    vec4(0.2489, 0.9685, -0.9975, -0.0712), vec4(-0.1513, 0.9885, 0.5223, 0.8528),
    vec4(-0.9352, -0.3542, 0.9401, -0.3410), vec4(0.9357, 0.3527, -0.3974, 0.9176),
    vec4(0.4455, -0.8953, 0.9478, -0.3190), vec4(0.8624, 0.5062, 0.2677, 0.9635),
    vec4(-0.4462, -0.8949, -0.8026, -0.5965), vec4(0.1830, 0.9831, -0.6641, 0.7476),
    vec4(-0.9736, -0.2281, -0.0060, 1.0000), vec4(0.9007, 0.4345, -0.9822, 0.1876),
    vec4(-0.9825, 0.1861, -0.8867, 0.4623), vec4(0.8701, -0.4929, 0.4442, 0.8959),
    vec4(0.0184, 0.9998, 0.5271, -0.8498), vec4(0.4673, 0.8841, 0.2991, -0.9542));

// The storm air: indigo darkening upward, the city's glow hanging at eye
// level, and broad soft columns where distant towers stand lit.
vec3 air(vec2 p, float s) {
    float v = p.y / resolution.y;
    vec3 c = mix(lin(TOP), lin(LOW), smoothstep(0.02, 0.9, v)) * 0.85;
    float drift = noise(p / (520.0 * s) + orbit(120.0, 0.7));
    float glow = exp(-pow((v - 0.6) / 0.24, 2.0));
    c += lin(mix(BLUE, VIOLET, drift)) * glow * (0.006 + 0.010 * drift);
    float rise = 1.0 - smoothstep(0.75, 1.05, v);
    for (int i = 0; i < 6; i++) {
        vec3 h = TOWERS[i];
        float x = (0.06 + 0.88 * h.x) * resolution.x + parallax.x * 0.04;
        float w = (40.0 + 90.0 * h.y) * s;
        c += lin(ink(h.z)) * exp(-pow((p.x - x) / w, 2.0)) * smoothstep(0.25 + 0.15 * h.z, 0.6, v) * rise * (0.003 + 0.004 * h.y);
    }
    return c;
}

// The lights, far (0), mid (1) and near (2): each a disc of the aperture,
// oval, its edge soft and fringed in colour, a little brighter toward its rim
// and warm at its heart, pinched toward the frame's edges; the far ones
// over wet streets that throw their light down in columns. Each sways on its
// layer's cycle, offset by its own phase.
vec3 lights(vec2 p, float fog, float s) {
    vec3 sum = vec3(0.0);
    vec2 mid = 0.5 * resolution;
    float diag = length(mid);
    vec3 turn = vec3(cycle(120.0), cycle(90.0), cycle(60.0)) * TAU;
    vec3 sn = sin(turn), cs = cos(turn);
    float ripple = cycle(6.0) * TAU;
    for (int i = 0; i < 32; i++) {
        vec4 h = LIGHT[i], w = SWAY[i];
        int layer = i < 15 ? 0 : i < 26 ? 1 : 2;
        float r = (layer == 0 ? 11.0 + 13.0 * h.z : layer == 1 ? 30.0 + 26.0 * h.z : 78.0 + 60.0 * h.z) * s;
        vec2 band = layer == 0 ? vec2(0.48, 0.22) : layer == 1 ? vec2(0.32, 0.52) : vec2(0.10, 0.80);
        float sa = sn[layer], ca = cs[layer];
        vec2 c = vec2(-0.04 + 1.08 * h.x, band.x + band.y * h.y) * resolution
               + parallax * (layer == 0 ? 0.05 : layer == 1 ? 0.12 : 0.24)
               + vec2(sa * w.x + ca * w.y, sa * w.z + ca * w.w) * (5.0 + 9.0 * float(layer)) * s;
        vec2 d = p - c;
        float soft = r * 0.08 + 0.8 + fog * 11.0 * s;
        float reach = r * 1.9 + soft + 2.0;
        bool disc = abs(d.x) < reach && abs(d.y) < reach * 1.3;
        float wide = r * 0.8 + fog * 16.0 * s;
        bool street = layer == 0 && d.y > -r && abs(d.x) < 3.0 * wide;
        if (!disc && !street) continue;

        float hue = fract(h.w * 7.31 + h.z);
        vec3 tint = lin(ink(layer == 0 ? hue : hue * 0.76));
        float amp = pow(15.0 * s / r, 1.15) * (0.30 + 0.70 * h.y * h.w + 0.25 * h.x) * (layer == 2 ? 0.55 : 1.0);
        amp *= 0.86 + 0.14 * sin((cycle(layer == 0 ? 8.0 : 12.0) + h.x) * TAU);
        if (street) {
            float run = smoothstep(-r, 2.0 * r, d.y) * exp(-max(d.y, 0.0) / ((0.12 + 0.16 * h.y) * resolution.y));
            sum += tint * exp(-pow(d.x / wide, 2.0)) * run * (0.75 + 0.25 * sin(p.y / (19.0 * s) + h.w * 40.0 - ripple)) * amp * 0.08;
        }
        if (!disc) continue;
        d.y *= 0.78;
        vec2 d2 = d + (c - mid) / diag * r * 0.85;
        float l = max(length(d), length(d2));
        float fringe = r * 0.012 + 0.2;
        vec3 cover = 1.0 - smoothstep(vec3(r - soft + fringe, r - soft, r - soft - fringe), vec3(r + soft + fringe, r + soft, r + soft - fringe), vec3(l));
        float x = length(d) / r;
        float body = 0.86 + 0.22 * smoothstep(0.55, 0.98, x);
        vec3 heart = mix(tint, lin(WARM) * dot(tint, LUMA) * 1.6, 0.4 * exp(-x * x * 3.5));
        float halo = 1.0 - smoothstep(r - soft, 1.9 * r + soft, l);
        halo *= halo * (1.0 - cover.g);
        sum += (heart * cover * body + tint * halo * 0.16) * amp * mix(1.0, 0.8, fog);
    }
    return sum;
}

// ---------------------------------------------------------------------------
// Water on the pane. Each drop is a lens: where its pixel looks, how much of
// the pixel it covers, its skylight glint, its dark rim, the caustic low
// inside it, and how much of the fog around it it has gathered.
struct Lens { vec2 bend; float cover, spec, rim, caustic, clear; };
const Lens DRY = Lens(vec2(0.0), 0.0, 0.0, 0.0, 0.0, 0.0);

// A drop of radius r seen at n = (px - centre) / r. It shows the city in a
// wide inverted field, the same for every drop, so a small drop holds it
// small and sharp. Drops finer than the frost fade, so it stays silky.
void drop(inout Lens g, vec2 n, float r, float amount, float s) {
    n.y *= n.y < 0.0 ? 1.12 : 0.92;
    float l2 = dot(n, n);
    if (l2 > 2.6) return;
    float l = sqrt(l2);
    float fine = 1.0 - smoothstep(0.5, 1.4, spread / r);
    g.clear = max(g.clear, amount * (1.0 - smoothstep(1.0, 1.6, l)) * 0.8);
    float aa = (0.9 + spread) / r;
    float c = (1.0 - smoothstep(1.0 - aa, 1.0 + aa, l)) * amount * fine;
    if (c <= g.cover) return;
    g.bend = mix(g.bend, -n * (r + min(90.0 * s, 16.0 * r) + 3.0 * r * l2), c);
    float sig = max(0.085, 0.75 / r);
    vec2 hl = n - vec2(-0.34, -0.46);
    float glint = exp(-dot(hl, hl) / (2.0 * sig * sig));
    float sheen = exp(-dot(n - vec2(0.38, 0.30), n - vec2(0.38, 0.30)) * 9.0) * 0.12;
    g.spec = max(g.spec, (glint + sheen) * c * smoothstep(1.4, 4.0, r / s));
    g.rim = max(g.rim, smoothstep(0.62, 0.98, l) * c * mix(0.4, 1.0, smoothstep(1.5, 4.5, r / s)));
    vec2 low = n - vec2(0.04, 0.56);
    g.caustic = max(g.caustic, exp(-dot(low * vec2(1.0, 2.2), low * vec2(1.0, 2.2)) * 5.0) * c);
    g.cover = c;
}

// Beads that cling where they landed: at most one to each cell of a grid
// turned by `turn`, so no two sizes line up, many small and few large.
void beads(inout Lens g, vec2 px, float cell, float turn, float seed, float density, vec2 radius, float grow, float s) {
    mat2 R = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
    vec2 q = R * px;
    vec2 id = floor(q / cell);
    vec2 mid = ((id + 0.5) * cell) * R;
    if (hash(id + seed) > density * (0.35 + 1.1 * noise(mid / (380.0 * s) + seed))) return;
    vec3 k = vec3(hash(id + seed + 1.7), hash(id + seed + 3.1), hash(id + seed + 5.3));
    float r = mix(radius.x, radius.y, k.x * k.x * k.x) * grow;
    if (r < 0.4) return;
    vec2 c = ((id + 0.5) * cell + (k.yz - 0.5) * (cell - 2.8 * r)) * R;
    drop(g, (px - c) / r, r, 1.0, s);
}

// Running drops, one to a lane: each waits, then runs faster down a
// meandering path until it catches, again and again, wiping a clear track
// through the fog that fogs over again, and leaving beads behind.
const float PAUSE = 0.45;

float runDown(float phase, float stops) {
    float m = clamp((fract(phase * stops) - PAUSE) / (1.0 - PAUSE), 0.0, 1.0);
    return (floor(phase * stops) + m * m) / stops;
}
float passedAt(float y, float stops) {
    y = clamp(y, 0.0, 0.9999) * stops;
    return (floor(y) + PAUSE + (1.0 - PAUSE) * sqrt(fract(y))) / stops;
}

void runner(inout Lens g, vec2 px, float lane, vec2 radius, float seed, float wipe, float s) {
    float col = floor(px.x / lane);
    float h0 = hash(vec2(col, seed));
    if (h0 > 0.62) return;
    vec2 h = fract(h0 * vec2(37.17, 91.31) + vec2(0.13, 0.71));
    float r = mix(radius.x, radius.y, h.x);
    float xc = (col + 0.3 + 0.4 * h.y) * lane;
    float tx = px.x - xc - 5.0 * s * sin(px.y / (61.0 * s) + h.x * 20.0) - 2.0 * s * sin(px.y / (23.0 * s) + h.y * 30.0);
    if (abs(tx) > r * 1.7 + 2.0) return;
    float period = h.y < 0.2 ? 15.0 : h.y < 0.4 ? 18.0 : h.y < 0.6 ? 20.0 : h.y < 0.8 ? 24.0 : 30.0;
    float stops = 3.0 + floor(h.x * 4.0);
    float span = resolution.y + 8.0 * r + 60.0 * s;
    float lift = 4.0 * r + 30.0 * s;
    float phase = fract(cycle(period) + h0 * 7.0);
    float headY = runDown(phase, stops) * span - lift;
    float dy = px.y - headY;

    // The head: a teardrop, its tail drawn up the path while it runs.
    if (abs(dy) < 2.2 * r) {
        float run = smoothstep(PAUSE, PAUSE + 0.15, fract(phase * stops));
        vec2 n = vec2(tx / (r * (1.0 + 0.06 * run)), dy / r);
        n.y *= n.y < 0.0 ? mix(0.9, 0.62, run) : 1.0;
        drop(g, n, r, 1.0, s);
    }
    if (dy > -r) return;

    // Its track: clear glass where the head passed, fogging over again, and
    // the thin wet film it left, fresh just behind it.
    float age = fract(phase - passedAt((px.y + lift) / span, stops)) * period;
    float track = 1.0 - smoothstep(r * 0.55, r * 0.95, abs(tx));
    g.clear = max(g.clear, track * (1.0 - smoothstep(0.0, period * 0.8, age)) * (1.0 - wipe));
    float fresh = 1.0 - smoothstep(0.0, 2.5, age);
    float tw = r * (0.2 + 0.25 * fresh);
    float x = tx / tw;
    float film = (1.0 - smoothstep(1.0 - (0.8 + spread) / tw, 1.0, abs(x))) * fresh * 0.6 * (1.0 - smoothstep(0.6, 1.6, spread / tw));
    if (film > g.cover * 0.8) {
        g.bend = mix(g.bend, vec2(-x * tw * 3.0, 0.0), film * 0.8);
        g.spec = max(g.spec, exp(-pow((x + 0.45) / 0.25, 2.0)) * film * 0.06);
        g.rim = max(g.rim, smoothstep(0.6, 1.0, abs(x)) * film * 0.25);
        g.cover = max(g.cover, film * 0.6);
    }
    // Beads it left behind, until the next run sweeps them up.
    float spacing = r * 1.9;
    float i = floor(px.y / spacing);
    float hb = hash(vec2(i, col + seed * 3.0));
    if (hb < 0.45 || age > period * 0.85) return;
    float by = (i + 0.2 + 0.6 * fract(hb * 7.0)) * spacing;
    float br = r * (0.14 + 0.18 * fract(hb * 13.0)) * (1.0 - smoothstep(period * 0.5, period * 0.85, age));
    if (br > 0.4) drop(g, vec2(tx - (fract(hb * 29.0) - 0.5) * r * 0.6, px.y - by) / br, br, 1.0, s);
}

// The fog of condensation on the pane, 0 to 1: heavier low down, in drifts.
float condensation(vec2 px, float s) {
    float v = px.y / resolution.y;
    vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * px;
    float n = 0.6 * noise(q / (340.0 * s)) + 0.4 * noise(px / (110.0 * s) + 7.1);
    return clamp(0.22 + 0.48 * smoothstep(0.1, 1.0, v) + (n - 0.5) * 0.9, 0.0, 1.0);
}

vec3 answers(vec2 px) {
    vec3 light = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.4) break;
        if (kind == CLOSE) {
            light += lin(VIOLET) * glowLine(closingFront(px, e), 1.5, vec2(0.3, 6.0)) * 0.30 * swell(age, 0.1, 1.2);
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0) continue;
        if (kind == LAND) {
            light += lin(CYAN) * glowLine(abs(d - age * 260.0), 1.5, vec2(0.3, 6.0)) * 0.28 * (1.0 - smoothstep(0.0, 1.2, age)) * e.w;
        } else if (kind == OPEN) {
            light += lin(BLUE) * glowLine(openingFront(d, min(age, 0.7)), 1.5, vec2(0.3, 6.0)) * 0.30 * swell(age, 0.1, 0.7);
        } else if (kind == FOCUS) {
            light += lin(BLUE) * 0.18 * focusWarmth(d, e);
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float shadow = 0.0, focusRounding = 0.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float elev = clamp(w.lift - w.impact * 0.25, 0.0, 1.2);
        shadow = max(shadow, windowShadow(px, w, vec2(0.1, 1.0), 12.0 + 20.0 * elev, 24.0 + 26.0 * elev));
        if (w.i == focusedIndex) focusRounding = w.rounding;
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    float s = resolution.y / 1080.0;

    // What the windows did to the pane.
    vec4 f = fieldAt(px);
    float wipe = smoothstep(0.05, 0.9, f.a);
    vec2 grad = vec2(fieldOffset(px, vec2(1.0, 0.0)).r - fieldOffset(px, vec2(-1.0, 0.0)).r,
                     fieldOffset(px, vec2(0.0, 1.0)).r - fieldOffset(px, vec2(0.0, -1.0)).r);
    float wet = smoothstep(0.03, 0.22, f.r) * (1.0 - smoothstep(1.0, 4.0, spread));

    // The focused window's warmth, a halo of glass clear of fog.
    float fd = FAR;
    if (focusAlpha > 0.0) fd = rectDistance(px, focused, focusRounding);
    float warm = focusAlpha * exp(-max(fd, 0.0) / (60.0 * s)) * step(-2.0, fd);

    // The rain on the pane.
    Lens g = DRY;
    float grow = 1.0 - wipe;
    beads(g, px, 11.0 * s, 0.41, 1.3, 0.35, vec2(0.7, 1.5) * s, grow, s);
    beads(g, px, 27.0 * s, -0.67, 3.1, 0.42, vec2(1.3, 5.0) * s, grow, s);
    beads(g, px + vec2(7.3, 3.9) * s, 57.0 * s, 1.13, 8.7, 0.45, vec2(3.0, 10.5) * s, grow, s);
    runner(g, px, 97.0 * s, vec2(6.0, 9.5) * s, 1.7, wipe, s);
    runner(g, px + vec2(41.0 * s, 0.0), 61.0 * s, vec2(3.4, 5.6) * s, 5.3, wipe, s);
    // Where the water stands above a film, its edge is a drop's: how far
    // inside it a point is, in its radius, read from the height and slope.
    float slope = length(grad);
    float texel = resolution.x / max(fieldSize.x, 1.0);
    float l = 1.0 + (0.2 - f.r) / max(slope * 0.85, 0.02);
    if (f.r > 0.1 && l < 1.6) drop(g, -grad / max(slope, 1e-4) * max(l, 0.0), 1.4 * texel, 1.0, s);
    g.clear = max(g.clear, wet);

    float fog = condensation(px, s) * (1.0 - wipe) * (1.0 - 0.75 * warm) * (1.0 - g.clear);
    vec2 at = px + g.bend;
    vec3 col = air(at, s) + lights(at, fog * (1.0 - g.cover), s) * (0.9 + 0.3 * voice);

    // The fog scatters what it softens back toward the eye, in a grain of
    // droplets too fine to see one by one.
    float grain = 1.0;
    if (spread < 1.0) grain = 0.7 + 0.6 * noise(px * 0.62) * (0.6 + 0.4 * noise(px * 0.21 + 3.3));
    col += fog * (1.0 - g.cover) * (lin(LOW) * 0.12 + col * 0.18) * grain;

    // Lenses gather what they hold, darken at their rim and catch the sky.
    col *= (1.0 + 0.7 * g.cover) * (1.0 - 0.9 * g.rim);
    col += (col * 2.2 + lin(NIGHT) * 0.02) * g.caustic * 0.8;
    col += lin(SKY) * g.spec * 0.55 * (1.0 - smoothstep(1.0, 3.0, spread));

    // The water the windows moved: its ridges bend the light, darken where
    // they fall away, and glisten where they face the sky.
    col += lin(mix(BLUE, VIOLET, f.b)) * f.g * 0.03 * (1.0 - 0.5 * inside);

    vec2 v = px / resolution - 0.5;
    col *= (1.0 - 0.5 * shadow) * (1.0 - 0.55 * dot(v, v));

    vec3 light = vec3(0.0);
    if (focusAlpha > 0.0 && fd > 0.0) {
        float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
        vec2 n = edgeNormal(px, focused, focusRounding);
        float fresnel = 0.55 + 0.45 * clamp(-n.y, 0.0, 1.0);
        light += lin(BLUE) * (exp(-fd / (2.2 * s)) * 0.10 + exp(-fd / (18.0 * s)) * 0.022) * fresnel * (1.0 + flare + 0.5 * voice) * focusAlpha;
    }
    if (impulseCount > 0) light += answers(px) * mix(1.0, 0.6, inside);
    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += lin(NIGHT) * 0.012 * glassStreak(px, o.rect) * o.alpha;
    }
    float below;
    if (reserved.x > 0.5 && atBar(px, below)) light += lin(NIGHT) * 0.005 * exp(-max(below, 0.0) / (16.0 * s)) * smoothstep(-6.0, 12.0, below);

    col = 1.0 - exp(-(col + light) * 1.15);
    col = sqrt(col);
    return vec4(spread > 0.0 ? underGlass(col) : col, 1.0);
}

// The window's edge: its glass's thin side shows the wet pane behind it bent
// through, a hairline catches the sky brightest along the top, and the
// focused one's edge holds a restrained sapphire sheen.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 24.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float fresnel = 0.45 + 0.55 * clamp(-n.y, 0.0, 1.0) + 0.2 * clamp(-n.x, 0.0, 1.0);
    float side = glassSide(d, 4.0);
    vec3 behind = side > 0.0 ? worldAt(px - n * 7.0).rgb : vec3(0.0);
    float flare = focus ? windowFlare(w.i, 0.6) : 0.0;
    float surge = clamp(abs(w.impact), 0.0, 1.0);
    float rim = (1.0 - smoothstep(0.3, 1.2, abs(d - 0.5))) * fresnel * (focus ? 0.80 : 0.38) * (1.0 + 0.3 * flare + 0.3 * surge);
    vec3 edge = focus ? mix(BLUE, vec3(0.84, 0.90, 1.0), 0.3 * clamp(-n.y, 0.0, 1.0)) : vec3(0.24, 0.27, 0.38);
    float halo = focus ? (0.10 * exp(-max(d, 0.0) / 3.0) + 0.05 * exp(-max(d, 0.0) / 11.0)) * step(0.0, d) * fresnel * (0.8 + 0.4 * w.lift + 0.6 * flare) : 0.0;
    vec3 col = behind * side * 0.85 + edge * rim + BLUE * halo;
    float a = clamp(max(max(side * 0.85, rim), halo), 0.0, 1.0);
    return vec4(col, a);
}
