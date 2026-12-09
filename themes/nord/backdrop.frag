// omarchy-cinema contract 18
// Nord: looking down into a slab of clear Nordic lake ice, twenty
// centimetres thick over black water, on an aurora night. The ice absorbs
// red first (Beer-Lambert), so what lies deep in it reads teal and indigo.
// Pressure cracks hang in it at three depths, each a hairline with its plane
// falling away into the ice, pale where the aurora reaches it and catching a
// thin glint only where the light grazes one of its facets. Strings of air
// bubbles stand frozen where they rose. The aurora's light comes through the
// rippled top of the ice and gathers below in slow silky folds (caustics).
// The depths slide apart as the workspace moves. Windows rest on the ice like
// warm glass weights: each slowly melts a clear dark pool beneath it, rimmed
// with frost glints; a dragged one etches a trail of crystal that refreezes;
// a dropped one rings the cracks with an acoustic wave (stepField()).

const vec3 ABYSS   = vec3(0.075, 0.094, 0.133); // #131822
const vec3 STEEL   = vec3(0.298, 0.337, 0.416); // #4c566a
const vec3 GLACIER = vec3(0.369, 0.506, 0.675); // #5e81ac
const vec3 FROST   = vec3(0.533, 0.753, 0.816); // #88c0d0
const vec3 TEAL    = vec3(0.561, 0.737, 0.733); // #8fbcbb
const vec3 SNOW    = vec3(0.847, 0.871, 0.914); // #d8dee9
const vec3 LUMA    = vec3(0.2126, 0.7152, 0.0722);
// Aurora light as it is emitted: Nord's green #a3be8c, cyan #88c0d0 and
// violet #b48ead, saturated as emitted light is.
const vec3 GREEN_LIGHT  = vec3(0.36, 0.84, 0.56);
const vec3 CYAN_LIGHT   = vec3(0.34, 0.76, 0.86);
const vec3 VIOLET_LIGHT = vec3(0.62, 0.44, 0.80);
// How much of each channel one slab thickness absorbs.
const vec3 SIGMA   = vec3(2.3, 0.95, 0.60);

const float CEILING = 0.36;
const float KNEE    = 0.20;
// The three depths of cracks, near to far, as fractions of the slab, and how
// far each slides with the workspace.
const vec3 DEPTH = vec3(0.12, 0.42, 0.80);
const vec3 SLIDE = vec3(0.30, 0.17, 0.07);

vec3 underIce(vec3 c) {
    float luma = dot(c, LUMA), over = max(luma - KNEE, 0.0);
    float held = luma - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    float fold = 1.0 - held / max(luma, 1e-4);
    return mix(c * (1.0 - fold), GLACIER * (held / dot(GLACIER, LUMA)), 0.7 * fold);
}

vec3 through(float z) {
    return exp(-SIGMA * z);
}

const mat2 TURN = mat2(0.80, -0.60, 0.60, 0.80);

float fbm(vec2 p, int octaves) {
    float s = 0.0, a = 0.5;
    for (int k = 0; k < 4; k++) {
        if (k >= octaves) break;
        s += a * noise(p);
        p = TURN * p * 2.03 + 1.7;
        a *= 0.5;
    }
    return s;
}

// Where the aurora's light reaches the ice at all: broad slow drifts.
float auroraReach(vec2 q) {
    float n = fbm(q * 0.42 + orbit(240.0, 0.30) + 3.1, 2);
    return smoothstep(0.24, 0.66, n);
}

// The rippled top of the ice over q: how it bends the light passing down.
vec2 ripple(vec2 q) {
    return vec2(fbm(q * 0.8 + orbit(120.0, 0.45), 3), fbm(q * 0.8 + vec2(5.2, 1.3) - orbit(180.0, 0.35), 3));
}

// The aurora's light gathered at depth z, bent by ripple w: slow folds, and each fold into fine strands either side of its
// brightest (interference, `silk` of them showing), green at its heart, cyan
// above, violet below, waxing and waning along its length; softer and bluer
// the deeper it reaches.
vec3 caustic(vec2 q, vec2 w, float z, float silk) {
    float fold = fbm(q * 1.15 + w * 2.2 - z * 3.0, 3) - 0.47;
    float soft = 0.016 + 0.030 * z;
    float envelope = exp(-abs(fold) / (soft * 6.0));
    float strands = 0.5 + 0.5 * cos(fold / soft * 3.4 + cycle(60.0) * TAU);
    strands *= strands * strands;
    float along = smoothstep(0.15, 0.85, noise(q * 2.0 + w * 1.5 + orbit(60.0, 0.4)));
    vec3 hue = mix(VIOLET_LIGHT * 0.6, GREEN_LIGHT, smoothstep(-3.0 * soft, 0.0, fold));
    hue = mix(mix(hue, CYAN_LIGHT, smoothstep(0.0, 5.0 * soft, fold)), vec3(dot(hue, LUMA)), 0.15);
    vec3 c = hue * envelope * (1.0 - silk + silk * (0.35 + 1.1 * strands)) * (0.15 + 0.85 * along * along);
    return c + mix(CYAN_LIGHT, GREEN_LIGHT, 0.5) * smoothstep(-0.12, 0.10, fold) * 0.10;
}

// A stratum's cracks at q, in cells of `cell`, a `density` of them holding
// one: a long pressure crack along one of two directions the ice was pushed,
// straight but for one kink, tapering at its ends, its plane falling away to
// one side into the ice and scored across by hackle marks. Returns (plane,
// hairline, glint). `aa` is a drawn pixel in q's units, `blur` how much the
// ice between softens it.
vec3 cracks(vec2 q, float cell, float density, float seed, float aa, float blur, vec3 halfway) {
    vec3 sum = vec3(0.0);
    vec2 base = floor(q / cell);
    float soft = aa * blur;
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 id = base + vec2(float(i), float(j)) + seed;
            float h = hash(id);
            if (h > density) continue;
            vec2 r = vec2(hash(id + 3.7), hash(id + 9.1));
            vec2 c = (id - seed + 0.2 + 0.6 * r) * cell;
            float family = h / density;
            float angle = (family < 0.5 ? 0.38 : family < 0.85 ? -0.62 : 1.25) + (hash(id + 5.3) - 0.5) * 0.55;
            vec2 dir = vec2(cos(angle), sin(angle));
            vec2 d = q - c;
            float u = dot(d, dir);
            float reach = cell * (0.35 + 0.75 * r.x * r.x);
            if (abs(u) > reach) continue;
            float t = u / reach;
            float taper = 1.0 - t * t;
            // One kink: past it the crack turns a few degrees.
            float kink = (r.y - 0.5) * reach;
            float v = dot(d, vec2(-dir.y, dir.x)) - max(u - kink, 0.0) * (hash(id + 2.9) - 0.5) * 0.30
                    - cell * 0.0035 * (noise(vec2(u / cell * 60.0, h * 31.0)) - 0.5);
            float side = hash(id + 1.3) < 0.5 ? -1.0 : 1.0;
            float x = v * side;
            float widest = cell * (0.03 + 0.16 * hash(id + 7.7)) * taper;
            if (x < -soft * 4.0 || x > widest + soft * 3.0) continue;
            float width = widest * (0.35 + 0.65 * noise(vec2(u / cell * 2.5, h * 20.0)));
            float hackle = 0.65 * noise(vec2(u / cell * 55.0, x / max(width, aa) * 1.2 + h * 9.0))
                         + 0.35 * noise(vec2(u / cell * 150.0, x / max(width, aa) * 2.5 + h * 3.0));
            float plane = x > 0.0 ? (0.35 + 0.65 * exp(-x / (width * 0.25 + soft))) * (1.0 - smoothstep(width * 0.55, width + soft, x)) : 0.0;
            plane *= (0.30 + 0.70 * hackle * hackle) * taper;
            float line = exp(-abs(v) / soft) * sqrt(taper) / blur;
            // The plane's facets lean by the hackle; where one faces the
            // halfway vector between the light and the eye, it glints.
            vec2 out_ = vec2(-dir.y, dir.x) * side;
            vec3 n = normalize(vec3(-out_, 0.3 + 2.2 * hackle * hash(id + 8.3) + 0.6 * hash(id + 4.1)));
            float glint = pow(max(dot(n, halfway), 0.0), 40.0) * (line + 0.25 * plane);
            sum = max(sum, vec3(plane, line, glint));
        }
    }
    return sum;
}

// A stratum's frozen bubble trails at q: lanes `lane` wide, a few holding a
// short string of milky air discs, smaller where they rose later.
float bubbles(vec2 q, float lane, float seed, float aa) {
    q = vec2(q.x + q.y * 0.18, q.y);
    float l = floor(q.x / lane);
    float stretch = lane * 11.0;
    float block = floor(q.y / stretch);
    vec2 id = vec2(l, block) + seed;
    if (hash(id) > 0.075) return 0.0;
    float from = hash(id + 2.1) * 0.5, to = from + 0.2 + 0.35 * hash(id + 4.4);
    float along = q.y / stretch - block;
    if (along < from || along > to) return 0.0;
    float step_ = lane * (0.30 + 0.35 * hash(id + 6.6));
    float k = floor(q.y / step_);
    float s = hash(vec2(k, l) + seed + 0.5);
    if (s < 0.2) return 0.0;
    float rise = (along - from) / (to - from);
    float radius = lane * (0.08 + 0.16 * s) * (1.0 - 0.65 * rise);
    vec2 at = vec2((l + 0.5) * lane + lane * 0.10 * sin(k * 1.7 + l), (k + 0.25 + 0.5 * hash(vec2(l, k) + seed + 8.8)) * step_);
    vec2 o = (q - at) * vec2(1.0, 1.35);
    float d = length(o);
    if (d > radius + aa * 2.0) return 0.0;
    float body = 1.0 - smoothstep(radius - aa, radius + aa, d);
    float milk = 0.45 + 0.55 * smoothstep(radius * 0.3, radius, d);
    float spot = exp(-length(o + radius * vec2(0.30, 0.35)) / max(aa * 0.7, radius * 0.16));
    return body * milk + spot;
}

// The field, at a quarter of the screen, a step of 1/120 s: .r how melted
// the ice is (warm windows resting on it melt a pool that refreezes once
// they leave), .g the scratches a window dragged or resized across it cuts
// (its corners and edges score lines along its path, which heal over
// seconds), .b and .a the height and speed of an acoustic wave a dropped
// window sets ringing through the slab.
vec4 stepField(vec2 px) {
    vec4 here = fieldAt(px);
    vec4 e = fieldOffset(px, vec2(1.0, 0.0)), w_ = fieldOffset(px, vec2(-1.0, 0.0));
    vec4 n = fieldOffset(px, vec2(0.0, -1.0)), s = fieldOffset(px, vec2(0.0, 1.0));
    float melt = mix(here.r, (e.r + w_.r + n.r + s.r) * 0.25, 0.08);
    float etch = here.g * 0.996;
    float h = here.b;
    float v = (here.a + 0.24 * (e.b + w_.b + n.b + s.b - 4.0 * h)) * 0.984;

    float warm = 0.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        float d = edgeDistance(w);
        if (d > 60.0) continue;
        warm = max(warm, (1.0 - smoothstep(-10.0, 3.0, d)) * w.alpha * (0.75 + 0.25 * w.lift));
        vec2 motion = w.velocity + w.sizeVelocity * 0.5;
        float speed = length(motion);
        if (speed > 30.0 && abs(d) < 14.0) {
            // Grit under the edge cuts along the motion: lanes across it, a
            // few of them scored, so the trail is lines, not a smear.
            float across = dot(px - w.rect.xy, vec2(-motion.y, motion.x) / speed);
            float grit = smoothstep(0.80, 0.96, noise(vec2(across * 0.07, float(i) * 3.1)));
            etch = max(etch, min(speed / 900.0, 1.0) * w.alpha * (1.0 - smoothstep(4.0, 14.0, abs(d))) * min(grit, 1.0));
        }
        if (abs(w.impact) > 0.02) v += abs(w.impact) * w.alpha * 0.06 * exp(-abs(d - 2.0) / 6.0);
    }
    melt += (warm - melt) * (warm > melt ? 0.008 : 0.003);
    h = clamp((h + v) * 0.996, -1.5, 1.5);
    return vec4(clamp(melt, 0.0, 1.0), min(etch, 1.0), h, clamp(v, -1.5, 1.5));
}

// The desktop's answers: light, and in .a how hard a landing rings the
// cracks where its wave passes.
vec4 answers(vec2 px) {
    vec4 out_ = vec4(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.4) break;
        if (kind == CLOSE) {
            out_.rgb += GLACIER * glowLine(closingFront(px, e), 1.2) * 0.40 * swell(age, 0.1, 1.1);
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0) continue;
        if (kind == LAND) {
            float fade = (1.0 - smoothstep(0.0, 1.2, age)) * e.w;
            out_.a += exp(-abs(d - age * 280.0) / 28.0) * fade;
            out_.rgb += mix(SNOW, FROST, 0.6) * exp(-d / (10.0 + age * 60.0)) * 0.12 * fade;
        } else if (kind == OPEN) {
            out_.rgb += FROST * glowLine(openingFront(d, min(age, 0.7)), 1.2) * 0.50 * swell(age, 0.1, 0.7);
        } else if (kind == FOCUS) {
            out_.rgb += mix(FROST, TEAL, 0.4) * 0.40 * focusWarmth(d, e);
        }
    }
    return out_;
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float shadow = 0.0, focusRounding = 0.0, footprint = 0.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        shadow = max(shadow, windowShadow(px, w, vec2(0.25, 1.0), 6.0 + 12.0 * w.lift, 14.0 + 16.0 * w.lift));
        if (w.i == focusedIndex) focusRounding = w.rounding;
        footprint = max(footprint, (1.0 - smoothstep(-10.0, 3.0, edgeDistance(w))) * w.alpha);
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    float pixel = max(spread, 1.0);
    float aa = pixel / resolution.y;
    float fine = 1.0 / pixel;
    vec2 p = px / resolution.y;
    vec2 slide = parallax / resolution.y;
    vec4 answer = impulseCount > 0 ? answers(px) : vec4(0.0);

    // The field, or what it would hold with none: pools under the windows,
    // no scratches, no wave.
    bool live = fieldSize.x > 0.0;
    vec4 sim = live ? fieldAt(px) : vec4(footprint, 0.0, 0.0, 0.0);
    vec4 dx = live ? fieldOffset(px, vec2(1.0, 0.0)) - fieldOffset(px, vec2(-1.0, 0.0)) : vec4(0.0);
    vec4 dy = live ? fieldOffset(px, vec2(0.0, 1.0)) - fieldOffset(px, vec2(0.0, -1.0)) : vec4(0.0);
    vec2 ring = vec2(dx.b, dy.b);
    float shore = live ? length(vec2(dx.r, dy.r)) : footprint * (1.0 - footprint) * 0.6;
    float melt = sim.r, clear = 1.0 - 0.75 * melt;
    float wave = min(abs(sim.b) * 1.5 + length(ring) * 3.0 + answer.a, 1.5);
    vec2 bent = ring * 0.006;

    // The light: a grazing aurora whose bearing turns slowly, so the two
    // families of cracks glint in turn.
    float bearing = cycle(120.0) * TAU;
    vec3 halfway = normalize(vec3(cos(bearing) * 0.94, sin(bearing) * 0.94, 0.34) + vec3(0.0, 0.0, 1.0));

    vec3 qFar = vec3(p - slide * SLIDE.z + bent * 0.4, DEPTH.z);
    vec3 qMid = vec3(p - slide * SLIDE.y + bent * 0.7, DEPTH.y);
    vec3 qNear = vec3(p - slide * SLIDE.x + bent, DEPTH.x);
    float reach = auroraReach(qMid.xy) * (0.55 + 0.45 * smoothstep(1.9, 0.2, length(qMid.xy - vec2(0.35, -0.15))));

    // Black water beneath, then the volume of ice scattering what reaches it,
    // and the aurora's folds gathered at two depths.
    float broad = noise(p * 0.9 + 4.0);
    vec3 col = mix(ABYSS * 0.45, ABYSS * 0.85, broad);
    col += through(0.55) * (GLACIER * 0.22 + FROST * 0.08) * reach * reach * clear;
    vec2 w = ripple(qMid.xy);
    vec3 farLight = caustic(qFar.xy, w, qFar.z, 0.0) * reach;
    vec3 midLight = caustic(qMid.xy, w, qMid.z, 0.45) * reach;
    col += farLight * through(qFar.z) * 1.0 * mix(1.0, 0.7, melt);
    col += midLight * through(qMid.z) * 0.85 * clear;

    // The cracks, far to near, each lit by the light that reaches its depth,
    // the slab's own glow, and a wave ringing through.
    vec3 ambient = mix(STEEL, GLACIER, 0.6) * (0.20 + 0.45 * reach) + SNOW * 0.06;
    vec3 lightAt = ambient + mix(midLight, vec3(dot(midLight, LUMA)), 0.3) * 1.1 + mix(FROST, SNOW, 0.4) * wave * 1.6;
    vec3 sheen = mix(SNOW, FROST, 0.30);
    vec3 cf = cracks(qFar.xy, 0.34, 0.50, 11.0, aa, 3.0, halfway);
    vec3 cm = cracks(qMid.xy, 0.52, 0.48, 37.0, aa, 1.6, halfway);
    vec3 cn = cracks(qNear.xy, 0.80, 0.46, 73.0, aa, 1.0, halfway);
    col = col * (1.0 - 0.15 * cf.x) + sheen * lightAt * through(qFar.z) * (cf.x * 0.8 + cf.y * 1.0 * fine) * clear;
    col = col * (1.0 - 0.25 * cm.x) + sheen * lightAt * through(qMid.z) * (cm.x * 1.1 + cm.y * 1.5 * fine) * clear;
    col = col * (1.0 - 0.30 * cn.x) + sheen * lightAt * through(qNear.z) * (cn.x * 1.4 + cn.y * 2.2 * fine) * clear;
    float glints = (cf.z * 0.25 + cm.z * 0.55 + cn.z) * fine * fine;
    col += SNOW * glints * (3.0 + 4.0 * wave) * clear;

    // The bubbles, at two depths, fading where the frost blurs them.
    if (spread < 2.5) {
        float shown = (1.0 - smoothstep(0.8, 2.5, spread)) * clear;
        float bm = bubbles(qMid.xy, 0.030, 5.0, aa);
        float bn = bubbles(qNear.xy, 0.044, 19.0, aa);
        col += sheen * (ambient + 0.3) * (through(qMid.z) * bm * 0.22 + through(qNear.z) * bn * 0.32) * shown;
    }

    vec3 light = answer.rgb * mix(1.0, 0.6, inside);
    // Scratches the windows cut glow with the cyan light they let in, and
    // the pool's rim, where the melt meets the ice, crystallizes into frost.
    float etch = sim.g;
    light += mix(FROST, SNOW, 0.3) * smoothstep(0.05, 0.8, etch) * 0.16;
    float rimFrost = smoothstep(0.04, 0.16, shore) * (1.0 - inside);
    if (spread < 2.0 && rimFrost + etch > 0.03) {
        vec2 cell = floor(px / 4.0);
        float seed = hash(cell + 17.0);
        vec2 at = (cell + 0.25 + 0.5 * vec2(hash(cell + 3.1), hash(cell + 7.7))) * 4.0;
        vec2 o = abs(px - at);
        float spark = exp(-dot(o, o) / 0.45) + 0.3 * exp(-(o.x * 4.0 + o.y) / 1.3) + 0.3 * exp(-(o.x + o.y * 4.0) / 1.3);
        float twinkle = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(cycle(4.0) * TAU + seed * 60.0), 4.0);
        float lit = step(0.86, seed) * twinkle * (1.0 - smoothstep(0.8, 2.0, spread));
        light += mix(SNOW, FROST, seed) * spark * lit * (rimFrost * 0.8 + smoothstep(0.3, 0.9, etch) * 0.7);
    }
    light += mix(FROST, SNOW, 0.3) * min(abs(sim.b), 1.0) * 0.08 * (1.0 - inside);

    // Over the slab: the windows' shadows, a polished top catching a little
    // of the sky, and the dark falling off toward the corners.
    vec2 vig = px / resolution - 0.5;
    col *= (1.0 - 0.45 * shadow) * (1.0 - 0.35 * dot(vig, vig));
    float polish = exp(-pow(dot(p - slide * 0.35, normalize(vec2(1.0, 0.55))) - 0.85, 2.0) * 5.0);
    col += mix(GLACIER, SNOW, 0.3) * polish * 0.015 * (1.0 - melt);

    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
        light += mix(FROST, TEAL, 0.4) * exp(-max(fd, 0.0) / 18.0) * step(0.0, fd) * (0.16 + 0.35 * flare + 0.12 * voice) * focusAlpha;
    }
    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += SNOW * 0.025 * glassStreak(px, o.rect) * o.alpha;
    }
    float below;
    if (reserved.x > 0.5 && atBar(px, below)) light += FROST * exp(-abs(below) / 1.2) * 0.03;

    col += (1.0 - col) * (1.0 - exp(-light));
    return vec4(mix(col, underIce(col), spread > 0.0 ? 1.0 : inside), 1.0);
}

vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 24.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float side = glassSide(d, 4.0);
    vec3 behind = side > 0.0 ? worldAt(px - n * 9.0).rgb : vec3(0.0);
    vec3 cooled = mix(behind, vec3(dot(behind, LUMA)) * vec3(0.85, 0.98, 1.12), 0.5) * 1.3;
    float surge = clamp(abs(w.impact), 0.0, 1.0);
    float top = clamp(-n.y, 0.0, 1.0);
    float rim = (1.0 - smoothstep(0.35, 1.2, abs(d - 0.5))) * (focus ? 0.85 : 0.45) * (0.9 + 0.2 * w.lift + 0.3 * surge);
    float glint = (1.0 - smoothstep(0.2, 1.0, abs(d + 1.0))) * top * exp(-(px.x - w.rect.x) / max(w.rect.z * 0.35, 1.0)) * 0.5;
    float glow = (focus ? 0.12 * exp(-max(d, 0.0) / 5.0) + 0.05 * exp(-max(d, 0.0) / 14.0) : 0.0) + surge * 0.20 * exp(-max(d, 0.0) / 7.0);
    glow *= step(0.0, d);
    vec3 tint = focus ? mix(FROST, TEAL, 0.5 + 0.5 * sin(around(px, w.rect) * TAU + cycle(30.0) * TAU)) : STEEL * 1.3;
    vec3 col = cooled * side * 0.8 + mix(tint, SNOW, surge * 0.4) * rim + SNOW * glint + FROST * glow;
    float a = clamp(max(max(side * 0.8, rim), max(glint, glow)), 0.0, 1.0);
    return vec4(col, a);
}
