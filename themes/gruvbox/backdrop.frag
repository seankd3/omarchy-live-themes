// omarchy-cinema contract 18
// Gruvbox: a Kyoto atelier in late afternoon. A full-height wall of oiled,
// smoked-walnut reeds, each a rounded slat cut from its own board, stands in
// a quiet room. Low sun comes in from the upper left through a tall
// ribbed-amber window off screen: it lays long diagonal shafts across the
// reeds, broken by the window's soft mullions and combed by the ribbed glass
// into slow, silky caustic lines that breathe and drift. Each reed takes the
// light on its near bevel, rolls into espresso on its far one, and the oil
// finish throws a thin sheen down its crown, streaked by the grain. Fine dust
// hangs in the brightest light. The windows are dark bronze glass panels in
// front of the wall: they cast soft shadows down and away from the sun, catch
// brass on their lit edges and hold warm bounce light in the gaps between
// them. Moving one stirs the warm air, which bends the light on the wood;
// landing one sends a soft tungsten swell rolling across the reeds.

const vec3 ESPRESSO = vec3(0.078, 0.071, 0.063); // #141210
const vec3 SHADE    = vec3(0.114, 0.125, 0.129); // #1d2021
const vec3 WALNUT_D = vec3(0.110, 0.090, 0.077);
const vec3 WALNUT_L = vec3(0.250, 0.185, 0.140);
const vec3 BRASS    = vec3(0.820, 0.620, 0.330);
const vec3 BRONZE   = vec3(0.070, 0.058, 0.048);
const vec3 CREAM    = vec3(0.922, 0.859, 0.698); // #ebdbb2
const vec3 GOLD     = vec3(0.847, 0.651, 0.341); // #d8a657
const vec3 ORANGE   = vec3(0.906, 0.541, 0.306); // #e78a4e
const vec3 AMBER    = mix(GOLD, ORANGE, 0.35);
const vec3 LUMA     = vec3(0.2126, 0.7152, 0.0722);

// The reeds: one every PITCH px, a shadowed joint CHANNEL wide between them.
const float PITCH = 30.0;
const float CHANNEL = 3.5;
// The sun, toward the light: from the upper left, low across the wall
// (x right, y down, z out of the screen).
const vec3 SUN = vec3(-0.640, -0.420, 0.643);
// Its shafts run down and to the right over the wall.
const vec2 ALONG = vec2(0.600, 0.800);
const vec2 ACROSS = vec2(0.800, -0.600);

const float KNEE = 0.20, CEILING = 0.31;
vec3 underGlass(vec3 c) {
    float y = dot(c, LUMA);
    float held = y < KNEE ? y : KNEE + (CEILING - KNEE) * (1.0 - exp((KNEE - y) / (CEILING - KNEE)));
    return mix(c, AMBER * y / dot(AMBER, LUMA), 0.2) * held / max(y, 1e-4);
}

// An exposure shoulder: the shade keeps its detail, bright light rolls off
// instead of clipping.
vec3 film(vec3 x) {
    return 1.0 - exp(-x * 1.30);
}

// The sun on the wall at wp: the window's projection, soft-edged and split
// by mullions whose shadows blur with distance, combed by the ribbed amber
// glass into long silky filaments of focused light that waver, merge and
// breathe. `bend` is the warm air's pull on the light. Returns its
// strength, and its colour in `tint`.
float sunlight(vec2 wp, vec2 bend, out vec3 tint) {
    float H = resolution.y;
    vec2 q = (wp - resolution * vec2(0.24, 0.06)) / H + orbit(120.0, 0.02);
    float a = dot(q, ACROSS), b = dot(q, ALONG);
    float env = exp(-pow(abs(a + 0.05 * b) / 0.50, 6.0)) * smoothstep(-0.30, 0.30, b) * exp(-max(b - 0.60, 0.0) * 1.20);
    tint = ORANGE;
    if (env < 0.004) return 0.0;
    // Mullions every 0.36 screen heights, their shadows softening down the shaft.
    float pane = abs(fract(a / 0.36 + 0.41) - 0.5) * 0.36;
    float mullion = 0.30 + 0.70 * smoothstep(0.0, 0.030 + 0.060 * max(b, 0.0), pane);

    // Ribbed glass: soft filaments about 185 px apart running down the shaft,
    // stretched long, two sheets drifting against each other so lines
    // wander, cross and fuse like light through poured glass.
    vec2 g = vec2(a * H / 185.0, b * H / 760.0) + bend * vec2(0.08, 0.02);
    float f1 = noise(g + orbit(60.0, 0.55)) * 0.70 + noise(g * vec2(2.3, 1.6) + vec2(3.1, 7.7) - orbit(30.0, 0.45)) * 0.30;
    float f2 = noise(g * vec2(1.37, 1.15) + vec2(11.0, 2.0) + orbit(120.0, 0.65));
    float c1 = 1.0 - abs(2.0 * f1 - 1.0);
    float c2 = 1.0 - abs(2.0 * f2 - 1.0);
    c1 *= c1; c1 *= c1;
    c2 *= c2; c2 *= c2;
    float caustic = c1 * 0.75 + c2 * 0.40;
    float breathe = 0.88 + 0.12 * sin(cycle(60.0) * TAU + a * 2.5);

    tint = mix(mix(ORANGE, GOLD, 0.45 + 0.45 * env), CREAM, 0.45 * min(caustic, 1.0) * env);
    return env * mullion * breathe * (0.50 + 1.30 * caustic);
}

// The walnut wall at wp, lit by `sun` (colour times strength, already
// shadowed) and by the room's soft light `room`. `tungsten` adds the
// tungsten light of a landing window rolling across the reeds.
vec3 wall(vec2 wp, vec3 sun, vec3 room, float tungsten) {
    float aa = 0.7 + spread;
    float id = floor(wp.x / PITCH);
    float s = wp.x - id * PITCH;
    float body = smoothstep(CHANNEL * 0.5 - aa * 0.5, CHANNEL * 0.5 + aa, s)
               * (1.0 - smoothstep(PITCH - CHANNEL * 0.5 - aa, PITCH - CHANNEL * 0.5 + aa * 0.5, s));
    float e = clamp((s - CHANNEL * 0.5) / (PITCH - CHANNEL) * 2.0 - 1.0, -1.0, 1.0);

    // Smoked walnut: each reed from its own board, straight grain running
    // long, wavering lines of growth, fine open pores.
    float tone = hash(vec2(id, 1.3));
    float xl = s + id * 13.7;
    float figure = noise(vec2(id * 3.7, wp.y * 0.0021));
    float lines = 0.5 + 0.5 * sin(TAU * (xl / 6.5 + 1.3 * noise(vec2(id * 7.3, wp.y * 0.0024)) + 0.25 * noise(vec2(xl * 0.2, wp.y * 0.019))));
    float pore = noise(vec2(wp.x * 1.35, wp.y * 0.045 + id * 5.0));
    float fine = 1.0 / (1.0 + 1.5 * spread);
    vec3 wood = mix(WALNUT_D, WALNUT_L, clamp(0.25 + 0.38 * tone + 0.32 * (figure - 0.5), 0.0, 1.0));
    wood *= 1.0 + fine * (0.15 * (lines - 0.5) * (lines - 0.5) * 4.0 - 0.075 + 0.14 * (pore - 0.5));

    // The reed's rounded face, its normal ruffled a little by the grain.
    float nx = e * 0.95 + fine * 0.05 * (pore - 0.5);
    vec3 n = normalize(vec3(nx, 0.03 * fine * (lines - 0.5), sqrt(max(1.0 - nx * nx, 0.0))));
    float lit = max(dot(n, SUN), 0.0);
    // The room's light is a big soft window too, high on the left.
    float sky = 0.22 + 0.78 * max(dot(n, vec3(-0.36, -0.30, 0.88)), 0.0);
    float ao = 0.45 + 0.55 * (1.0 - pow(abs(e), 5.0));

    // Oiled finish: a tight sheen down each crown, streaked along the grain,
    // and a broad soft gloss the room lights too.
    vec3 h = normalize(SUN + vec3(0.0, 0.0, 1.0));
    float nh = max(dot(n, h), 0.0);
    float tight = 30.0 + 90.0 / (1.0 + 3.0 * spread);
    float streak = 0.45 + 1.1 * pore * (0.6 + 0.4 * lines);
    float spec = (pow(nh, tight) * 0.70 * mix(1.0, streak, fine) + pow(nh, 7.0) * 0.06) * smoothstep(0.0, 0.25, lit);
    float gloss = pow(max(dot(n, normalize(vec3(-0.18, -0.15, 1.0))), 0.0), 26.0) * mix(1.0, streak, fine);

    vec3 light = sun * (1.0 + 0.6 * tungsten);
    vec3 sheen = mix(light, CREAM * dot(light, LUMA) * 1.5, 0.45);
    vec3 col = wood * (light * lit * 4.4 + room * sky * ao) + sheen * spec + room * gloss * 0.035;
    col += GOLD * tungsten * (pow(nh, 18.0) * 0.30 + lit * 0.08) * wood.r * 6.0;

    // The joint: a deep espresso slot, a little light scattered into it.
    vec3 joint = ESPRESSO * (0.30 + 0.9 * room) + sun * 0.03;
    return mix(joint, col, body);
}

// Persistent warm air in front of the wall (RGBA16F at 1/4 res): r warmth,
// g the light's shimmer, b and a the air's drift (px direction, y down).
vec4 stepField(vec2 px) {
    vec4 cur = fieldAt(px);
    float curl = (noise(px * 0.010 + orbit(20.0, 1.1)) - 0.5) * 0.7;
    vec2 rise = vec2(curl - cur.b * 1.1, 0.30 + cur.r * 0.35 - cur.a * 1.1);
    vec4 from = fieldOffset(px, rise);
    vec4 diff = 0.25 * (fieldOffset(px, vec2(1.0, 0.0)) + fieldOffset(px, vec2(-1.0, 0.0))
                      + fieldOffset(px, vec2(0.0, 1.0)) + fieldOffset(px, vec2(0.0, -1.0)));
    vec4 st = mix(mix(cur, from, 0.55), diff, 0.22);
    float warmth = st.r * 0.982;
    float shimmer = st.g * 0.960;
    vec2 flow = st.ba * 0.962;

    float wisp = 0.5 + 0.8 * noise(px * 0.018 + orbit(10.0, 1.4));
    float d1 = FAR, d2 = FAR;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        float d = edgeDistance(w);
        if (d < -4.0) {
            warmth *= 0.92;
            continue;
        }
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        if (d > 110.0) continue;
        vec2 n = edgeNormal(px, w.rect, w.rounding);
        // A dragged or resized panel pushes the warm air aside.
        float speed = length(w.velocity);
        float sizing = length(w.sizeVelocity);
        if ((speed > 25.0 || sizing > 25.0) && d < 80.0) {
            float k = (min(speed / 1300.0, 1.0) + min(sizing / 1300.0, 1.0)) * exp(-max(d, 0.0) / 34.0) * w.alpha * wisp;
            warmth = min(warmth + k * 0.30, 1.6);
            shimmer = min(shimmer + k * 0.40, 1.6);
            if (speed > 25.0) flow += normalize(w.velocity) * k * 0.30;
            flow += n * k * 0.10;
        }
        // A landing panel sets the air trembling out from its edge.
        if (abs(w.impact) > 0.04 && d < 90.0) {
            float k = abs(w.impact) * exp(-max(d, 0.0) / 38.0) * w.alpha * wisp;
            warmth = min(warmth + k * 0.30, 1.6);
            shimmer = min(shimmer + k * 0.70, 1.6);
            flow += n * k * 0.40;
        }
    }
    // Warm air drifts up the narrow gap between two panels.
    float gap = d1 > 0.0 ? smoothstep(100.0, 10.0, d1 + d2) : 0.0;
    flow.y -= gap * 0.03;
    warmth = min(warmth + gap * 0.004, 1.6);

    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        if (e.z > 0.20) break;
        float d = impulseKinds[k] == CLOSE ? length(px - e.xy) - 24.0 : impulseDistance(px, k);
        if (abs(d) < 44.0) {
            float s = (1.0 - abs(d) / 44.0) * e.w * (1.0 - e.z / 0.20) * wisp;
            warmth = min(warmth + s * 0.22, 1.6);
            shimmer = min(shimmer + s * 0.40, 1.6);
        }
    }
    return vec4(clamp(warmth, 0.0, 1.6), clamp(shimmer, 0.0, 1.6), clamp(flow, vec2(-1.2), vec2(1.2)));
}

// Dust hanging in the light: one grain at most to each cell of a grid
// drifting slowly up and across, two cells every two minutes, each a soft
// point that glints as it turns.
float motes(vec2 px, float cell, float depth, float density, float size) {
    vec2 p = px - parallax * depth + vec2(cycle(120.0) * cell, -cycle(120.0) * cell * 2.0);
    vec2 id = floor(p / cell);
    float seed = hash(id + cell * 0.31);
    if (seed > density) return 0.0;
    vec2 h = vec2(hash(id + 3.1), hash(id + 7.7));
    vec2 c = (id + 0.2 + 0.6 * h) * cell + orbit(20.0 + 10.0 * floor(h.x * 3.0), cell * 0.12) * (h.y - 0.5);
    float r = 0.75 + 0.9 * size * h.y + spread;
    float glint = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(cycle(6.0) * TAU * (1.0 + floor(h.x * 2.0)) + seed * 60.0), 3.0);
    float d2 = dot(p - c, p - c);
    return (exp(-d2 / (r * r)) + 0.12 * exp(-d2 / (9.0 * r * r))) * glint / (1.0 + 2.5 * spread);
}

vec3 answers(vec2 px, out float swell_) {
    vec3 light = vec3(0.0);
    swell_ = 0.0;
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.8) break;
        if (kind == CLOSE) {
            light += GOLD * glowLine(closingFront(px, e), 1.5, vec2(0.2, 6.0)) * 0.22 * swell(age, 0.1, 1.2);
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0) continue;
        if (kind == LAND) {
            // A soft tungsten swell rolling out across the reeds.
            float front = abs(d - age * 320.0);
            float fade = (1.0 - smoothstep(0.2, 1.8, age)) * e.w;
            swell_ += exp(-front * front / (2.0 * (40.0 + age * 90.0) * (40.0 + age * 90.0))) * fade;
            swell_ += exp(-d / 26.0) * swell(age, 0.05, 0.9) * e.w * 0.6;
        } else if (kind == OPEN) {
            light += GOLD * glowLine(openingFront(d, min(age, 0.7)), 1.5, vec2(0.2, 6.0)) * 0.32 * swell(age, 0.1, 0.7);
        } else if (kind == FOCUS) {
            light += GOLD * 0.30 * focusWarmth(d, e);
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float shadow = 0.0, contact = 0.0, focusRounding = 0.0;
    float d1 = FAR, d2 = FAR;
    vec2 away = -SUN.xy;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float d = edgeDistance(w);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        // A panel standing off the wall throws its shade down and away from
        // the sun, softer the further it stands; close in, it darkens the room light.
        float elev = clamp(w.lift - w.impact * 0.3, 0.0, 1.2);
        shadow = max(shadow, windowShadow(px, w, away, 24.0 + 30.0 * elev, 16.0 + 30.0 * elev));
        contact = max(contact, windowShadow(px, w, away, 12.0, 36.0) * 0.85);
        if (w.i == focusedIndex) focusRounding = w.rounding;
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    vec2 uv = px / resolution;
    vec4 sim = fieldAt(px);

    // The wall, a little behind the glass, bent by the warm air in front of it.
    float tremble = sin(px.y * 0.05 + cycle(2.0) * TAU + noise(px * 0.012) * 6.0) * sim.g * 1.4;
    vec2 wp = px - parallax * 0.10 + sim.ba * 5.0 + vec2(tremble, 0.0);

    vec3 tint;
    float sun = sunlight(wp, sim.ba + vec2(tremble * 0.1, 0.0), tint);
    // Lazy golden eddies where the stirred air bends the light together.
    float eddy = noise(wp * 0.008 + sim.ba * 2.5 + orbit(12.0, 0.7));
    sun += sim.r * 0.35 * smoothstep(0.35, 0.85, eddy) * (0.4 + sun);
    sun *= 1.0 - 0.85 * shadow;

    // The room's own light: warm bounce from the floor and the sunlit wall,
    // falling dark toward the ceiling and far corner.
    vec2 v = uv - vec2(0.38, 0.55);
    float roomFall = (1.0 - 0.80 * dot(v, v)) * mix(0.62, 1.0, smoothstep(0.0, 0.7, uv.y));
    vec3 room = vec3(0.70, 0.66, 0.62) * roomFall * (1.0 - contact);

    // Warm bounce caught between two panels standing close.
    float gap = d1 > 0.0 ? smoothstep(110.0, 8.0, d1 + d2) : 0.0;
    room += AMBER * gap * (0.04 + 0.08 * min(sun, 1.0) + 0.06 * sim.r);

    float swell_ = 0.0;
    vec3 light = vec3(0.0);
    if (impulseCount > 0) light += answers(px, swell_) * mix(1.0, 0.6, inside);

    vec3 col = wall(wp, tint * sun, room, swell_);

    // A warm penumbra: the edge of a panel's shade glows a little amber.
    col += ORANGE * shadow * (1.0 - shadow) * 4.0 * min(sun + 0.15, 1.0) * 0.012;

    // Dust in the sunbeams: only where the light is, never in shade.
    float beam = smoothstep(0.25, 1.1, sun);
    if (beam > 0.0) {
        float dust = motes(px, 54.0, 0.18, 0.16, 0.0) * 0.55 + motes(px, 88.0, 0.32, 0.12, 0.6) * 0.75
                   + motes(px, 150.0, 0.55, 0.06, 1.6) * 0.35;
        light += mix(GOLD, CREAM, 0.45) * 3.0 * dust * beam * mix(1.0, 0.35, inside) * (0.8 + 0.5 * sim.g);
    }

    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
        light += GOLD * exp(-max(fd, 0.0) / 28.0) * step(0.0, fd) * (0.07 + 0.30 * flare + 0.10 * voice) * focusAlpha;
    }

    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += CREAM * 0.025 * glassStreak(px, o.rect) * o.alpha;
    }
    float below;
    if (reserved.x > 0.5 && atBar(px, below)) light += GOLD * glowLine(abs(below), 1.0, vec2(0.15, 4.0)) * 0.05;

    col = film(col);
    col += (1.0 - col) * (1.0 - exp(-light));
    return vec4(mix(col, underGlass(col), spread > 0.0 ? 1.0 : inside), 1.0);
}

// The panel's edge: dark anodized bronze, a brushed-brass bevel catching the
// sun on the edges that face it, the glass's thickness showing the walnut
// bent through it.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 26.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float down = clamp((px.y - w.rect.y) / max(w.rect.w, 1.0), 0.0, 1.0);
    float facing = dot(n, normalize(SUN.xy));
    vec3 behind = d < 6.0 ? worldAt(px - n * 8.0).rgb : vec3(0.0);
    float side = glassSide(d, 3.0);
    float surge = clamp(abs(w.impact), 0.0, 1.0);
    float brushed = 0.85 + 0.30 * noise(vec2(around(px, w.rect) * 900.0, d * 0.5));
    float bevel = 1.0 - smoothstep(0.0, 1.1, abs(d + 0.9));
    float lit = bevel * pow(max(facing, 0.0), 2.0) * brushed;
    float rim = (1.0 - smoothstep(0.35, 1.2, abs(d - 0.5))) * (focus ? 0.90 : 0.55) * (0.9 + 0.2 * w.lift + 0.25 * surge);
    vec3 metal = mix(BRONZE * 2.4, BRASS * 0.55, 0.25 + 0.55 * max(facing, 0.0)) * brushed;
    vec3 tint = focus ? mix(GOLD, mix(GOLD, ORANGE, 0.6), down) : metal;
    float glow = focus ? (0.12 * exp(-max(d, 0.0) / 5.0) + 0.05 * exp(-max(d, 0.0) / 14.0)) * step(0.0, d) * (1.0 + 0.4 * surge)
                       : surge * exp(-max(d, 0.0) / 9.0) * step(0.0, d) * 0.16;
    vec3 col = behind * 1.10 * side * 0.85 + mix(tint, CREAM, surge * 0.25) * rim + mix(BRASS, CREAM, 0.35) * lit * 0.75 + GOLD * glow;
    float a = clamp(max(max(side * 0.85, rim), max(lit * 0.9, glow)), 0.0, 1.0);
    return vec4(col, a);
}
