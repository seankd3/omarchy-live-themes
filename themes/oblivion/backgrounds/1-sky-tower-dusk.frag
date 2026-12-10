// omarchy-cinema contract 19
// Oblivion, Sky Tower at dusk: the same sea of cloud an hour after the shift
// ends. The sun sits on the horizon in a band of gold under a rose and deep
// blue sky, the first stars are out overhead, the broken moon is bright with
// its fracture lit, and the Tet hangs high over the deck, a dark inverted
// pyramid with one face catching the last of the sun. The cloud tops facing
// the sun glow gold, the rest go blue. Panes, sensor ring, answers and wakes
// behave as in backdrop.frag; the glass is the tower's clear ceramic,
// lifting the dusk in its own hue under the text.

const vec3 ZENITH = vec3(0.11, 0.17, 0.33);
const vec3 SKY = vec3(0.33, 0.40, 0.60);
const vec3 ROSE = vec3(0.84, 0.58, 0.56);
const vec3 HAZE = vec3(1.0, 0.75, 0.48);
const vec3 SUN = vec3(1.0, 0.82, 0.56);
const vec3 CLOUD = vec3(1.0, 0.80, 0.63);    // a crest facing the sun
const vec3 COOL = vec3(0.70, 0.68, 0.81);    // a crest away from it
const vec3 SHADE = vec3(0.35, 0.35, 0.52);
const vec3 DEEP = vec3(0.21, 0.22, 0.37);
const vec3 MOON = vec3(0.97, 0.91, 0.85);
const vec3 TET = vec3(0.15, 0.17, 0.27);
const vec3 SLATE = vec3(0.17, 0.17, 0.30); // a pane's shadow
const vec3 GOLD = vec3(1.0, 0.74, 0.42);   // the sun caught on glass
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

// The light the glass reads: each colour's chroma more than doubled in linear
// light, then each colour darker than LIFT raised to it, smoothly, keeping
// its hue and as much of its colour as the gamut allows, so the dusk reads as
// violet and gold, and the glass holds muted text at
// 4.5:1 over all of it.
const float LIFT = 0.48;
vec3 frosted(vec3 c) {
    vec3 l = c * c;
    float y = dot(l, LUMA);
    l = max(vec3(y) + (l - y) * 2.2, 0.0) + 0.002;
    y = dot(l, LUMA);
    float want = 0.5 * (y + LIFT + sqrt((y - LIFT) * (y - LIFT) + 0.0064));
    vec3 s = l * (want / y);
    float top = max(max(s.r, s.g), s.b);
    s = mix(s, vec3(want), clamp((top - 1.0) / max(top - want, 1e-4), 0.0, 1.0));
    return sqrt(s);
}

// Value noise whose lattice repeats every `period` cells in y, so the cloud
// deck can slide by a whole period each cycle and the wrap never shows.
float tiledNoise(vec2 p, float period) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float y0 = mod(i.y, period), y1 = mod(i.y + 1.0, period);
    return mix(mix(hash(vec2(i.x, y0)), hash(vec2(i.x + 1.0, y0)), u.x),
               mix(hash(vec2(i.x, y1)), hash(vec2(i.x + 1.0, y1)), u.x), u.y);
}

// Cloud tops, `octaves` deep: billowed noise, round puffs parted by soft
// creases. Each octave doubles exactly so the y period holds for all of them.
float clouds(vec2 p, int octaves) {
    const float PERIOD = 16.0;
    // Two harmonic warps bend the lattice at exact sub-periods so no square
    // grid shows through foreground creases and the 15-minute wrap stays seamless.
    p.x += 0.95 * tiledNoise(p * 0.5 + 4.1, PERIOD * 0.5) + 0.35 * tiledNoise(p + 9.3, PERIOD);
    float sum = 0.0, amp = 0.5, scale = 1.0;
    for (int k = 0; k < octaves; k++) {
        float n = 2.0 * tiledNoise(p * scale + vec2(float(k) * 7.3, 0.0), PERIOD * scale) - 1.0;
        // abs() makes the puffs; rounding it keeps the creases soft.
        sum += amp * sqrt(n * n + 0.018);
        amp *= 0.5;
        scale *= 2.0;
    }
    return sum;
}

// The broken moon: a pale disc with a hollow blown out of its lower left,
// rough at the fracture, and a stream of debris curving away from the wound.
// Low contrast, as a moon is by day.
float brokenMoon(vec2 px, vec2 at, float R) {
    vec2 p = px - at;
    float r = length(p);
    if (r > R * 3.2) return 0.0;
    vec2 cut = normalize(vec2(-0.62, 0.78));
    // The hollow is a second disc bitten out; its rim is rough rock.
    float rough = (noise(p * 0.16) - 0.5) * R * 0.16 + (noise(p * 0.5 + 7.0) - 0.5) * R * 0.05;
    float hollow = length(p - cut * R * 0.95) - R * 0.62 + rough;
    float body = (1.0 - smoothstep(R - 1.0, R + 0.5, r)) * smoothstep(-0.8, 0.8, hollow);
    // Seas on its face, the limb darker toward the edge, and the fresh
    // fracture a shade brighter than the old face.
    float face = 0.8 + 0.12 * noise(mat2(0.8, -0.6, 0.6, 0.8) * p * 0.045 + 3.0) + 0.08 * noise(mat2(0.6, 0.8, -0.8, 0.6) * p * 0.11 + 9.0);
    float limb = mix(0.72, 1.0, sqrt(max(1.0 - r * r / (R * R), 0.0)));
    float lit = 0.82 + 0.18 * dot(p / R, normalize(vec2(1.0, 0.45)));
    float moon = body * (face * limb * lit + 0.32 * exp(-max(hollow, 0.0) / 2.6));
    // Debris: chips thinning along a stream that bends as it trails away.
    float along = dot(p, cut), across = dot(p, vec2(-cut.y, cut.x));
    float arc = across + 0.004 * along * along - R * 0.1;
    float width = R * (0.25 + 0.006 * max(along, 0.0));
    if (along > R * 0.3 && abs(arc) < width) {
        vec2 cell = floor(p / 5.0);
        float fall = exp(-max(along - R * 0.4, 0.0) / (R * 1.15)) * (1.0 - abs(arc) / width);
        if (hash(cell + 11.0) > 1.0 - 0.56 * fall) {
            vec2 c = (cell + 0.25 + 0.5 * vec2(hash(cell + 2.0), hash(cell + 5.0))) * 5.0;
            float s = 0.45 + 1.3 * hash(cell + 9.0) * fall;
            moon = max(moon, (1.0 - smoothstep(s - 0.6, s + 0.6, length(p - c))) * 0.92);
        }
        // and the fine dust between them, a faint haze along the stream.
        moon = max(moon, 0.24 * fall * fall);
    }
    return moon;
}

// The Tet: an inverted pyramid seen from below, two faces split by the edge
// that runs to its lower point; the face toward the sun warm, the other dark,
// a thin gold rim along the lit edge. Its coverage (x) and colour (yzw).
float sdTriangle(vec2 p, vec2 a, vec2 b, vec2 c) {
    vec2 e0 = b - a, e1 = c - b, e2 = a - c;
    vec2 v0 = p - a, v1 = p - b, v2 = p - c;
    vec2 q0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
    vec2 q1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
    vec2 q2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
    float s = sign(e0.x * e2.y - e0.y * e2.x);
    vec2 d = min(min(vec2(dot(q0, q0), s * (v0.x * e0.y - v0.y * e0.x)),
                     vec2(dot(q1, q1), s * (v1.x * e1.y - v1.y * e1.x))),
                     vec2(dot(q2, q2), s * (v2.x * e2.y - v2.y * e2.x)));
    return -sqrt(d.x) * sign(d.y);
}

vec4 tet(vec2 px, vec2 at, float s) {
    vec2 p = px - at;
    if (dot(p, p) > 4.0 * s * s) return vec4(0.0);
    vec2 a = vec2(-1.0, -0.52) * s, b = vec2(1.02, -0.6) * s, c = vec2(0.08, 1.0) * s, m = vec2(0.3, -0.57) * s;
    float d = sdTriangle(p, a, b, c);
    float cover = 1.0 - smoothstep(-0.7, 0.7, d);
    // Which face: the side of the edge m-c the point lies on.
    vec2 e = c - m;
    float right = smoothstep(-0.6, 0.6, e.y * (p.x - m.x) - e.x * (p.y - m.y));
    float down = clamp((p.y - a.y) / (c.y - a.y), 0.0, 1.0);
    vec3 lit = mix(TET, mix(ROSE, GOLD, down) * 0.7, 0.3 + 0.2 * down);
    vec3 col = mix(lit, TET * (0.85 + 0.25 * (1.0 - down)), right);
    col = mix(col, mix(TET, vec3(0.6), 0.25), (1.0 - smoothstep(0.3, 1.1, segment(p, m, c))) * 0.6);
    col = mix(col, GOLD, (1.0 - smoothstep(0.0, 1.8, segment(p, a, c))) * 0.6 * cover);
    float tip = length(p - c);
    col += GOLD * exp(-tip / (s * 0.06)) * 0.35;
    return vec4(max(cover, exp(-tip / (s * 0.05)) * 0.6), col);
}

// The sky's broad light: gold at the horizon, rose above it, then blue
// deepening overhead, and the gold leaning toward the sun.
vec3 daylight(vec2 px, float horizon, vec2 sun) {
    float up = clamp((horizon - px.y) / horizon, 0.0, 1.0);
    vec3 col = mix(HAZE, ROSE, smoothstep(0.0, 0.2, up));
    col = mix(col, SKY, smoothstep(0.12, 0.55, up));
    col = mix(col, ZENITH, smoothstep(0.5, 1.0, up));
    float toward = exp(-abs(px.x - sun.x) / (resolution.x * 0.32));
    return mix(col, HAZE, toward * exp(-up / 0.22) * 0.55);
}

vec3 sky(vec2 px, float horizon, vec2 sun) {
    float up = clamp((horizon - px.y) / horizon, 0.0, 1.0);
    vec3 col = daylight(px, horizon, sun);
    // The first stars, sparse and faint, only high up, each a soft point that
    // breathes. Drawn coarser for the frost, they would only smear, so they
    // go there.
    float sharp = 1.0 - smoothstep(0.8, 2.5, spread);
    if (up > 0.5 && sharp > 0.0) {
        vec2 cell = floor(px / 46.0);
        float h = hash(cell + 3.1);
        if (h > 0.93) {
            vec2 c = (cell + 0.2 + 0.6 * vec2(hash(cell + 7.7), hash(cell + 1.9))) * 46.0;
            float twinkle = 0.7 + 0.3 * sin(TAU * (cycle(9.0) + h * 7.0));
            float star = exp(-dot(px - c, px - c) / 0.9) * (h - 0.93) / 0.07;
            col = mix(col, vec3(1.0, 0.97, 0.92), star * twinkle * smoothstep(0.5, 0.85, up) * sharp);
        }
    }
    // High cirrus, combed sideways, their undersides lit rose and gold.
    vec2 q = px * vec2(0.0011, 0.009) + orbit(1800.0, 3.0);
    float wisp = smoothstep(0.55, 0.95, noise(q) * 0.7 + noise(q * 2.7 + 1.3) * 0.4);
    vec3 lit = mix(ROSE, HAZE, exp(-abs(px.x - sun.x) / (resolution.x * 0.4)));
    col = mix(col, lit * 1.05, wisp * 0.45 * smoothstep(0.08, 0.35, up) * (1.0 - smoothstep(0.65, 0.95, up)));
    vec4 t = tet(px, vec2(resolution.x * 0.8, resolution.y * 0.16), resolution.y * 0.085);
    col = mix(col, mix(t.yzw, col, 0.28), t.x);
    float moon = brokenMoon(px, vec2(resolution.x * 0.19, resolution.y * 0.23), resolution.y * 0.064);
    col = mix(col, MOON, moon * 0.9);
    return col;
}

// The cloud deck's tops seen at px (x) and how far into the deck that is,
// in noise tiles (y); `lean` moves the viewer across it (in the deck's own
// units), so near rows shift more than far ones.
vec2 deckTops(vec2 px, float horizon, float lean) {
    float dy = max(px.y - horizon, 0.5);
    float depth = 90.0 * resolution.y / dy;
    vec2 world = vec2((px.x - resolution.x * 0.5) * depth / resolution.y + lean, depth);
    // The deck slides toward the tower one tile of noise every 15 minutes.
    vec2 p = world * 0.011 + vec2(0.0, 16.0 * cycle(900.0));
    // Broad banks of heavier cloud with thin valleys between, for depth.
    float banks = smoothstep(0.15, 0.85, tiledNoise(p * 0.25 + 2.7, 4.0));
    float base = clouds(p, 3);
    // Add a fourth fine billow octave in the near foreground for velvety detail.
    float nearDetail = smoothstep(540.0, 240.0, depth);
    if (nearDetail > 0.0) {
        float fine = 2.0 * tiledNoise(p * 8.0 + vec2(21.9, 0.0), 128.0) - 1.0;
        base += 0.0625 * sqrt(fine * fine + 0.02) * nearDetail;
    }
    return vec2(base * mix(0.6, 1.15, banks), p.y);
}

// The cloud deck below the horizon, its tops `d` there and their `slope`
// going down the screen.
vec3 cloudDeck(vec2 px, float horizon, vec2 sun, float d, float slope) {
    float dy = max(px.y - horizon, 0.5);
    float depth = 90.0 * resolution.y / dy;
    float lit = clamp(slope * 0.6, 0.0, 1.0);
    float body = smoothstep(0.25, 0.75, d);
    float near = exp(-depth / 900.0);
    // Crests toward the sun glow gold, the rest go cool.
    float warm = exp(-abs(px.x - sun.x) / (resolution.x * 0.3 + dy * 1.2));
    vec3 crest = mix(COOL, CLOUD, clamp(warm + 0.3 * (1.0 - near), 0.0, 1.0));
    vec3 col = mix(DEEP, SHADE, smoothstep(0.05, 0.35 + 0.15 * near, d));
    col = mix(col, crest, body * 0.92);
    col = mix(col, mix(SUN, vec3(1.0), 0.25), lit * (0.5 + 0.4 * near) * (0.6 + 0.4 * warm));
    // The faces turned to the tower see only the darkening sky.
    col = mix(col, DEEP, clamp(-slope * 0.5, 0.0, 1.0) * (0.35 + 0.4 * near));
    col = mix(col, SKY, (1.0 - exp(-depth / 1100.0)) * 0.22);
    // Haze thickens toward the horizon until the deck melts into the gold.
    col = mix(col, mix(ROSE, HAZE, 0.4 + 0.6 * warm), 1.0 - exp(-depth / 2400.0));
    // The sun's path across the cloud tops.
    float path = exp(-abs(px.x - sun.x) / (60.0 + dy * 0.9)) * exp(-dy / 300.0);
    return mix(col, SUN, path * 0.7);
}

const float RING = 30.0; // the sensor ring's distance from the focused window

// Where the horizon lies and the sun stands, for the sky and the panes' edges.
float horizonY() {
    return resolution.y * 0.56;
}

vec2 sunAt() {
    return vec2(resolution.x * 0.68, horizonY() - resolution.y * 0.008);
}

// A thin line `d` pixels away, `w` wide: 1 on it.
float ink(float d, float w) {
    return 1.0 - smoothstep(w * 0.4, w * 1.4, d);
}

// The sky answering what happened lately, briefly and softly, at px: how far
// it lifts toward white (x) and toward the sun's gold (y), and how much of
// the drone's blue ink it lays there (z).
vec3 answers(vec2 px) {
    vec3 a = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.2) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            // A faint ring of vapour spreads where the pane was and thins.
            float front = closingFront(px, e);
            if (front > 120.0) continue;
            float glow = swell(age, 0.1, 0.9);
            a.x += exp(-front / 30.0) * 0.35 * glow;
            a.z += ink(front, 1.8) * 0.45 * glow;
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 320.0) continue;
        if (kind == OPEN) {
            // The drone's scan ring settles onto the pane from 60 px out.
            if (age > 0.7) continue;
            float on = openingFront(d, age);
            float glow = swell(age, 0.15, 0.7);
            a.z += ink(on, 1.8) * 0.6 * glow;
            a.x += exp(-on / 20.0) * 0.3 * glow;
        } else if (kind == LAND) {
            // The end of a move, which may shine: a pressure wave runs out
            // with a bright crest and the drone's blue line just ahead of
            // it, and the sun flashes gold off the pane's edges, all within
            // 1.2 s.
            float f = d - age * 380.0;
            float glow = (1.0 - smoothstep(0.0, 1.2, age)) * exp(-age * 1.5) * e.w;
            a.x += (exp(-abs(f) / 22.0) * 1.1 + exp(-abs(f) / 80.0) * 0.4) * glow;
            a.z += (ink(abs(f - 24.0), 3.0) + 0.35 * exp(-abs(f - 24.0) / 26.0)) * glow;
            a.y += exp(-d / 50.0) * exp(-age * 3.0) * 1.8 * e.w;
        } else if (kind == FOCUS) {
            // The pane's edge warms softly, as if the sun caught it.
            a.y += 0.45 * focusWarmth(d, e);
        }
    }
    return a;
}

// A moving pane's wake, which may shine: vapour
// trails from its corners (`glow`, with a blue fringe in `blue`) and the
// cloud it parts behind it (`part`), gone as soon as the pane stops.
void wake(vec2 px, Window w, inout float glow, inout float blue, inout float part) {
    vec2 v = w.velocity;
    float speed = length(v);
    // Only a moving pane pays for its wake.
    if (speed >= 40.0) {
        float k = wakeStrength(w, 1200.0);
        vec4 r = w.rect;
        vec2 tail = -v * 0.3;
        for (int c = 0; c < 4; c++) {
            vec2 a = r.xy + r.zw * vec2(float(c & 1), float(c >> 1));
            float t = clamp(dot(px - a, tail) / max(dot(tail, tail), 1e-3), 0.0, 1.0);
            float dist = segment(px, a, a + tail);
            float w = 2.0 + 16.0 * t;
            glow += exp(-dist / w) * (1.0 - t) * 1.2 * k;
            blue += exp(-dist / (w * 2.6)) * (1.0 - t) * 0.7 * k;
        }
        for (int g = 1; g <= 3; g++) {
            float d = rectDistance(px, ago(w, 0.06 * float(g)), w.rounding);
            part = max(part, (1.0 - smoothstep(-30.0, 30.0, d)) * (1.0 - 0.25 * float(g)) * k);
        }
    }
}


vec4 backdrop(vec2 px) {
    float horizon = horizonY();
    vec2 sun = sunAt();

    // The sun is low beyond the deck, so each puff's far rim catches it, where
    // its tops climb down the screen (in px, so any rotation lights the same
    // rim). That slope is a derivative, undefined on some drivers unless all
    // of a 2x2 quad takes it, so the deck is worked out a quad past the
    // horizon, where it does not show; under the panes too, for the glass.
    mat2 toScreen = inverse(mat2(dFdx(px), dFdy(px)));
    float quad = abs(dFdx(px).y) + abs(dFdy(px).y); // how far down the screen a quad reaches
    bool onDeck = px.y > horizon - quad;

    // The window nearest this point, for its line and its sunlit edge; how
    // near any is and how near a lifted one; and how the cloud flows round
    // them where the deck shows: pushed out from each edge and curling along
    // it, by no puff a fiftieth of a px past 500 px.
    Seen seen = UNSEEN;
    float near = 0.0, lifted = 0.0, focusRounding = 0.0;
    vec2 flow = vec2(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float d = max(w.d, 0.0), e = exp(-d / 70.0);
        near += e;
        if (w.lift > 0.0) lifted = max(lifted, w.lift * exp(-d / 120.0) * w.alpha);
        if (w.i == focusedIndex) focusRounding = w.rounding;
        if (onDeck && d < 500.0 && w.d > -1.0 - 2.0 * quad) {
            vec2 n = edgeNormal(px, w.rect, w.rounding);
            flow += (n * 26.0 * e + vec2(n.y, -n.x) * 16.0 * exp(-d / 45.0)) * w.alpha;
        }
    }
    float nearest = seen.nearest;
    int closest = seen.closest;
    float inside = 1.0 - smoothstep(-1.0, 1.0, nearest);
    near = clamp(near, 0.0, 1.0);

    // A dragged pane pulls the deck after it, near rows more than far ones;
    // the sky and the sun stay put.
    float lean = focusVelocity().x * 0.012;
    vec2 tops = vec2(0.0);
    float slope = 0.0;
    if (onDeck) {
        tops = deckTops(px + flow, horizon, lean);
        vec2 climb = vec2(dFdx(tops.x), dFdy(tops.x)) * toScreen, away = vec2(dFdx(tops.y), dFdy(tops.y)) * toScreen;
        slope = climb.y / max(abs(away.y), 1e-4);
    }
    vec3 col = px.y < horizon ? sky(px, horizon, sun) : cloudDeck(px + flow, horizon, sun, tops.x, slope);
    // The sun itself, settling into the deck: a white-gold disc cut by the
    // cloud's edge, in a wide warm bloom.
    float ds = length(px - sun);
    col = mix(col, SUN, 0.5 * exp(-ds / 420.0) + 0.55 * exp(-ds / 80.0));
    col = mix(col, vec3(1.0, 0.95, 0.85), (1.0 - smoothstep(16.0, 24.0, ds)) * smoothstep(horizon + 3.0, horizon - 3.0, px.y));

    // The gaps between panes are lit a little, as glass gathers daylight,
    // and a lifted pane, nearer the sun, more; on the deck the cloud piles
    // up white against each pane and catches the sun.
    float deck = smoothstep(horizon - 10.0, horizon + 40.0, px.y);
    float piled = exp(-max(nearest - 3.0, 0.0) / 22.0) * deck;
    float outside = 1.0 - inside;
    col = mix(col, mix(vec3(1.0), SUN, 0.4), (near * 0.12 + lifted * 0.25) * outside);
    col = mix(col, mix(vec3(1.0), SUN, 0.5), piled * 0.5 * outside);

    // What follows shows only outside the panes (under them is the lifted
    // world below), so a point well under one does not pay for it.
    if (nearest > -1.0) {
        // The panes' shadows, cast toward the viewer and away from the sun:
        // slate, soft, and on the cloud rimmed by the gold caustic a pane's
        // edge focuses (brightest where the shadow fades); and the wakes of the
        // moving ones. A second look at the windows, which only the points
        // outside them take: under a pane it would cost more than it saves.
        float shadow = 0.0, trail = 0.0, fringe = 0.0, part = 0.0;
        left = windowsAt(px);
        for (int i = -1; next(left, i);) {
            Window w = window(px, i);
            shadow = max(shadow, windowShadow(px, w, vec2((w.rect.x + w.rect.z * 0.5 - sun.x) / resolution.x, 0.6), 24.0 + 56.0 * w.lift, 22.0 + 46.0 * w.lift));
            wake(px, w, trail, fringe, part);
        }
        col = mix(col, SLATE, 0.4 * shadow);
        col = mix(col, GOLD, 1.4 * shadow * (1.0 - shadow) * deck);

        // The cloud a moving pane parts: deeper below the deck's tops, and a
        // white haze of its passage in the sky.
        col = mix(col, mix(vec3(1.0), DEEP, deck), part * mix(0.5, 0.35, deck));

        if (closest >= 0 && nearest < 60.0) {
            Window c = window(px, closest);
            float fade = c.alpha;
            vec4 rect = c.rect;
            // A fine blue line traced a little off each pane.
            float line = 1.0 - smoothstep(0.35, 1.05, abs(nearest - 12.0));
            col = mix(col, accent, line * 0.55 * fade);
            // Light catches the edge facing the sun, and a glint runs along it.
            vec2 q = px - clamp(px, rect.xy, rect.xy + rect.zw);
            vec2 n = q / max(length(q), 1e-3);
            vec2 toSun = normalize(sun - (rect.xy + rect.zw * 0.5));
            float facing = 0.35 + 0.65 * max(dot(n, toSun), 0.0);
            float rim = exp(-max(nearest, 0.0) / 2.5);
            float glint = exp(-abs(px.x - rect.x - cycle(20.0) * rect.z) / 140.0) * step(px.y, rect.y + rect.w * 0.5);
            col = mix(col, vec3(1.0), rim * fade * (0.45 * facing + 0.5 * glint));
        }

        // The drone's sensor: a thin concentric ring round the focused window
        // in a faint pale-blue focus glow, four short ticks where it crosses
        // the window's axes, its arc circling once every 12 seconds with a
        // fading trail, and breathing softly in sky-blue while dictating
        // (`voice`).
        float fd = focusAlpha > 0.0 ? rectDistance(px, focused, focusRounding) : FAR;
        if (abs(fd - RING) < 16.0) {
            float fade = focusAlpha;
            vec4 ring = focused + vec4(-RING, -RING, 2.0 * RING, 2.0 * RING);
            float behind = fract(cycle(12.0) - around(px, ring)) * 2.0 * (ring.z + ring.w);
            float trail_ = exp(-behind / 380.0);
            float onRing = 1.0 - smoothstep(0.3, 1.0, abs(fd - RING));
            col = mix(col, mix(accent, vec3(1.0), 0.55), exp(-abs(fd - RING) / 7.0) * 0.16 * fade);
            vec2 axis = abs(px - focused.xy - focused.zw * 0.5);
            float tick = (1.0 - smoothstep(0.4, 1.2, min(axis.x, axis.y))) * step(RING, fd) * (1.0 - smoothstep(RING + 6.0, RING + 7.0, fd));
            col = mix(col, accent, tick * 0.7 * fade);
            col = mix(col, accent, onRing * (0.28 + 0.72 * trail_ + 0.30 * voice) * fade);
            col = mix(col, accent, (1.0 - smoothstep(0.0, 6.0, behind)) * exp(-abs(fd - RING) / 3.0) * 0.65 * fade);
            if (voice > 0.005) {
                col = mix(col, accent, exp(-abs(fd - RING) / (5.0 + 7.0 * voice)) * 0.24 * voice * fade);
            }
        }

        // The answers: blue ink, kept off the panes (the frost would pull it
        // under their text), then light.
        vec3 a = answers(px);
        float clear = smoothstep(6.0, 16.0, nearest);
        col = mix(col, accent, min(a.z + fringe, 1.0) * 0.9 * clear);
        col = mix(col, GOLD, min(a.y, 1.0) * 0.75);
        col = mix(col, vec3(1.0), min(a.x + trail, 1.0));
    }

    // The glass catches the sky's light: behind each pane the world draws
    // the sheen on it, a streak lifted to white that slides as the pane
    // moves, and the sun's warm glow along the side facing it. Only the glass
    // shows it and the text stays over it.
    int over = seen.over;
    if (over >= 0) {
        Window o = window(px, over);
        vec4 r = o.rect;
        vec2 toSun = normalize(sun - r.xy - r.zw * 0.5 + vec2(0.0, -1e-3));
        float facing = exp(-(dot(r.zw * 0.5, abs(toSun)) - dot(px - r.xy - r.zw * 0.5, toSun)) / 90.0);
        float a = o.alpha * inside;
        col = mix(col, vec3(1.0), 0.5 * glassStreak(px, r) * a);
        col = mix(col, mix(vec3(1.0), GOLD, 0.35), 0.35 * facing * a);
    }

    // Drawn coarse, the world is the glass's alone (its frost and the
    // frames' sides), and all of it is lifted to the light the glass reads,
    // so the dusk reads through the frost in its own violet and gold and the
    // glass stays clear of its hold on muted text. No line or sweep sits
    // behind text.
    if (spread > 0.0) col = frosted(col);

    // The bar's lower edge: a fine pale blue line with a soft glint gliding
    // along it, and the frosted bar above lifted toward white.
    float below;
    if (atBar(px, below)) {
        col = mix(col, vec3(1.0), 0.3 * step(below, 0.0));
        col = mix(col, accent, (1.0 - smoothstep(0.3, 1.0, abs(below))) * 0.6);
        float gx = cycle(15.0) * (resolution.x + 800.0) - 400.0;
        float glint = exp(-abs(px.x - gx) / 120.0);
        col = mix(col, vec3(1.0), glint * exp(-abs(below) / 2.0) * 0.9);
        col = mix(col, mix(accent, vec3(1.0), 0.6), glint * exp(-abs(below) / 9.0) * 0.35);
    }

    return vec4(col, 1.0);
}

// Each pane's edge (specs/depth.md, part 2): Tower 49's glass at dusk. A fine blue
// line traces it, deeper at the top of the focused pane and paler at its
// foot as the border was, a soft grey-blue on the others, its lower lip in
// shade for the ceramic's thickness; the sky just
// outside bends through the pane's thickness in its outer pixels; the sun
// glints on the edge that faces it; and the light passing by outside, the
// gold of a focus or a landing, catches the edge and warms it.
vec4 frame(vec2 px, Window w) {
    vec4 r = w.rect;
    float d = edgeDistance(w);
    if (d < -2.0 || d > 16.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    float flare = windowFlare(w.i, 1.2);
    float breath = focus ? voice : 0.0;
    vec2 n = edgeNormal(px, r, w.rounding);
    float down = clamp((px.y - r.y) / max(r.w, 1.0), 0.0, 1.0);
    vec3 tint = focus ? mix(vec3(0.22, 0.60, 0.84), vec3(0.64, 0.86, 0.96), down) : vec3(0.60, 0.69, 0.77);
    // One look at the world 12 px out, beside the glass: what its edge bends
    // into view and what light is passing there.
    vec3 outside = worldAt(px + n * 12.0).rgb;
    float warm = clamp(0.35 * smoothstep(0.1, 0.5, outside.r - outside.b) + 0.45 * flare, 0.0, 1.0);
    tint = mix(tint, GOLD, warm * 0.78);
    float facing = max(dot(n, normalize(sunAt() - r.xy - r.zw * 0.5 + vec2(0.0, -1e-3))), 0.0);
    float line = (1.0 - smoothstep(0.4, 1.4, abs(d - 0.5))) * (focus ? 0.96 : 0.72) * (1.0 + 0.65 * warm + 0.25 * breath);
    float innerLip = (1.0 - smoothstep(0.2, 1.1, abs(d + 0.7))) * (0.45 + 0.55 * facing);
    float edge = glassSide(d, 4.5);
    vec3 bent = mix(outside, vec3(1.0), 0.32);
    float glint = line * facing * (0.55 + 0.45 * w.lift);
    float halo = exp(-max(d, 0.0) / 7.5) * step(0.0, d) * (focus ? 0.14 + 0.16 * breath : 0.0) * (1.0 + 1.8 * warm);
    float a = clamp(max(max(edge * 0.82, max(line, innerLip * 0.55)), halo), 0.0, 1.0);
    vec3 col = bent * edge * 0.82 * (1.0 - line) + tint * line + vec3(1.0) * (glint * 0.62 + innerLip * 0.52) + tint * halo;
    // The ceramic's thickness: its lower lip falls in its own shade.
    col = mix(col, SLATE * a, innerLip * smoothstep(0.3, 0.9, n.y) * 0.4);
    return vec4(min(col, vec3(a)), a);
}
