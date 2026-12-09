// omarchy-cinema contract 18
// Gruvbox: a mid-century hearth atelier at night. A wall of fluted
// smoked-walnut slats with brass reveals stands over a long bed of cracked,
// glowing charcoal. The fire lights the wall from below: each slat's bevel
// that faces the hottest coals catches it, the far one falls to espresso, and
// rising heat throws shimmer and moving caustics up the flutes. Embers drift
// up through the warm air as short, bending streaks. The windows are heavy
// iron-and-glass panels in front of the wall: they shade the slats, trap
// golden heat under their sills, pull bright drafts up the gaps between them,
// fan the embers when dragged and throw sparks when they land.

const vec3 ESPRESSO = vec3(0.114, 0.125, 0.129); // #1d2021
const vec3 WALNUT_D = vec3(0.092, 0.062, 0.044);
const vec3 WALNUT_L = vec3(0.250, 0.163, 0.102);
const vec3 BRASS    = vec3(0.780, 0.580, 0.300);
const vec3 IRON     = vec3(0.048, 0.044, 0.042);
const vec3 CHAR     = vec3(0.040, 0.034, 0.031);
const vec3 ASH      = vec3(0.330, 0.300, 0.270);
const vec3 CREAM    = vec3(0.922, 0.859, 0.698); // #ebdbb2
const vec3 YELLOW   = vec3(0.980, 0.741, 0.184); // #fabd2f
const vec3 FLAME    = vec3(0.996, 0.502, 0.098); // #fe8019
const vec3 EMBER    = vec3(0.800, 0.141, 0.114); // #cc241d
const vec3 GOLD     = vec3(0.847, 0.651, 0.341); // #d8a657
const vec3 ORANGE   = vec3(0.906, 0.541, 0.306); // #e78a4e
const vec3 AMBER    = mix(GOLD, ORANGE, 0.35);
const vec3 LUMA     = vec3(0.2126, 0.7152, 0.0722);

// The hearth's top (coals), the brass lintel over it and the upper reveal,
// as fractions of the screen's height.
const float BED = 0.928;
const float LINTEL = 0.892;
const float REVEAL = 0.355;
// The fluted wall: a slat every PITCH px, with a recessed channel CHANNEL wide.
const float PITCH = 34.0;
const float CHANNEL = 5.0;

const float KNEE = 0.20, CEILING = 0.31;
vec3 underGlass(vec3 c) {
    float y = dot(c, LUMA);
    float held = y < KNEE ? y : KNEE + (CEILING - KNEE) * (1.0 - exp((KNEE - y) / (CEILING - KNEE)));
    return mix(c, AMBER * y / dot(AMBER, LUMA), 0.2) * held / max(y, 1e-4);
}

float fbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int k = 0; k < 3; k++) {
        s += a * noise(p);
        p = p * 2.05 + vec2(11.3, 5.7);
        a *= 0.5;
    }
    return s / 0.875;
}

// Noise streaming upward `travel` units every `period` seconds without a seam
// when the clock wraps: two copies half a period apart, each faded out as it
// jumps back.
float rising(vec2 p, float period, float travel) {
    float a = cycle(period);
    float wa = 1.0 - abs(2.0 * a - 1.0);
    return mix(noise(p + vec2(17.3, fract(a + 0.5) * travel)), noise(p + vec2(0.0, a * travel)), wa);
}

// Incandescence by temperature 0 to 1: dark, ember red, orange, yellow, cream.
vec3 heatColor(float t) {
    vec3 c = EMBER * smoothstep(0.0, 0.3, t);
    c = mix(c, FLAME, smoothstep(0.25, 0.58, t));
    c = mix(c, YELLOW, smoothstep(0.55, 0.82, t));
    return mix(c, CREAM, smoothstep(0.80, 1.0, t));
}

// How hot the coal bed burns under column x: slow hotspots drifting along it,
// a quick flicker over them, and the voice fanning it.
float hearthAt(float x) {
    float hot = noise(vec2(x * 0.0021, 3.7) + orbit(30.0, 1.3));
    float flick = noise(vec2(x * 0.0065, 9.1) + orbit(4.0, 2.2));
    return (0.50 + 0.85 * hot * hot) * (0.80 + 0.32 * flick) * (1.0 + 0.40 * voice);
}

// How much of the fire's light reaches height y: strong just over the coals,
// a long warm falloff up the wall.
float fireReach(float y) {
    float up = max(resolution.y * BED - y, 0.0);
    return exp(-up / (resolution.y * 0.20)) * 0.85 + exp(-up / (resolution.y * 0.75)) * 0.40;
}

// Persistent buoyant convection (RGBA16F at 1/4 res): r heat, g sparks,
// b and a the air's drift (px direction, y down).
vec4 stepField(vec2 px) {
    vec4 cur = fieldAt(px);
    float curl = (noise(px * 0.014 + orbit(10.0, 1.3)) - 0.5) * 0.85;
    vec2 rise = vec2(curl - cur.b * 1.15, 0.70 + cur.r * 0.45 - cur.a * 0.9);
    vec4 below = fieldOffset(px, rise);
    vec4 diff = 0.25 * (fieldOffset(px, vec2(1.0, 0.0)) + fieldOffset(px, vec2(-1.0, 0.0))
                      + fieldOffset(px, vec2(0.0, 1.0)) + fieldOffset(px, vec2(0.0, -1.0)));
    vec4 st = mix(mix(cur, below, 0.62), diff, 0.18);
    float heat = st.r * 0.978;
    float spark = st.g * 0.958;
    vec2 flow = st.ba * 0.955;

    // The coal bed feeds thermal tongues along the bottom.
    float uy = px.y / resolution.y;
    if (uy > BED - 0.03) {
        float coals = fbm(vec2(px.x * 0.014, 0.0) + orbit(12.0, 1.6));
        float hearth = smoothstep(BED - 0.03, 1.0, uy) * smoothstep(0.25, 0.85, coals);
        heat = max(heat, hearth * (0.95 + 0.55 * voice));
    }

    float wisp = 0.45 + 0.85 * noise(px * 0.02 + orbit(8.0, 1.5));
    float d1 = FAR, d2 = FAR;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        float d = edgeDistance(w);
        if (d < -4.0) {
            heat *= 0.88;
            continue;
        }
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        if (d > 105.0) continue;
        vec2 n = edgeNormal(px, w.rect, w.rounding);
        // Heat trapped under a sill spills out to its sides.
        if (d < 44.0 && n.y > 0.35) {
            float pool = exp(-d / 18.0) * n.y * w.alpha * wisp;
            heat = min(heat + pool * 0.16, 1.8);
            flow.x += sign(px.x - (w.rect.x + w.rect.z * 0.5)) * pool * 0.40;
        }
        // A dragged or resized window fans the air.
        float speed = length(w.velocity);
        float sizing = length(w.sizeVelocity);
        if ((speed > 28.0 || sizing > 28.0) && d < 70.0) {
            float k = (min(speed / 1200.0, 1.0) + min(sizing / 1200.0, 1.0)) * exp(-max(d, 0.0) / 32.0) * w.alpha * wisp;
            heat = min(heat + k * 0.32, 1.8);
            spark = min(spark + k * 0.46, 1.8);
            if (speed > 28.0) flow += normalize(w.velocity) * k * 0.25;
        }
        // A landing window puffs sparks out from its edge.
        if (abs(w.impact) > 0.04 && d < 80.0) {
            float k = abs(w.impact) * exp(-max(d, 0.0) / 34.0) * w.alpha * wisp;
            heat = min(heat + k * 0.44, 1.8);
            spark = min(spark + k * 0.85, 1.8);
            flow += n * k * 0.45;
        }
    }
    // The gap between two windows is a chimney: the air there rises faster.
    float chimney = d1 > 0.0 ? smoothstep(110.0, 12.0, d1 + d2) : 0.0;
    flow.y -= chimney * 0.05;
    heat = min(heat + chimney * heat * 0.02, 1.8);

    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        if (e.z > 0.20) break;
        float d = impulseKinds[k] == CLOSE ? length(px - e.xy) - 24.0 : impulseDistance(px, k);
        if (abs(d) < 42.0) {
            float s = (1.0 - abs(d) / 42.0) * e.w * (1.0 - e.z / 0.20) * wisp;
            heat = min(heat + s * 0.36, 1.8);
            spark = min(spark + s * 0.62, 1.8);
        }
    }

    return vec4(clamp(heat, 0.0, 1.8), clamp(spark, 0.0, 1.8), clamp(flow, vec2(-1.2), vec2(1.2)));
}

// The fluted walnut wall at wp (px already shifted by parallax and heat
// shimmer), lit by the fire `fire` strong from horizontal direction `lx`.
vec3 wall(vec2 wp, float fire, float lx) {
    float aa = 0.8 + spread;
    float id = floor(wp.x / PITCH);
    float s = wp.x - id * PITCH;
    float body = smoothstep(CHANNEL - aa, CHANNEL + aa, s) * (1.0 - smoothstep(PITCH - aa, PITCH, s));
    float u = clamp((s - CHANNEL) / (PITCH - CHANNEL), 0.0, 1.0);
    float e = 2.0 * u - 1.0;
    float nx = sign(e) * pow(abs(e), 7.0) * 0.94;
    vec2 n = vec2(nx, sqrt(1.0 - nx * nx));

    // Walnut: each slat cut from its own board, its grain running long.
    float tone = hash(vec2(id, 1.3));
    float figure = noise(vec2(wp.x * 0.05 + id * 1.7, wp.y * 0.0022));
    float grain = noise(vec2(wp.x * 0.42 + id * 5.3, wp.y * 0.011));
    float fleck = noise(vec2(wp.x * 0.9, wp.y * 0.05 + id * 2.1));
    vec3 wood = mix(WALNUT_D, WALNUT_L, clamp(0.22 + 0.32 * tone + 0.30 * figure, 0.0, 1.0));
    wood *= 0.80 + 0.26 * grain + 0.10 * fleck;

    // The fire's light, from below and toward its hottest coals.
    vec2 l = normalize(vec2(lx, 0.62));
    float diffuse = max(dot(n, l), 0.0);
    float edge = smoothstep(0.55, 0.95, abs(e)) * step(0.0, e * lx);
    vec3 fireCol = mix(FLAME, GOLD, 0.45 + 0.25 * fire);
    vec3 room = vec3(0.30, 0.27, 0.24);
    vec3 col = wood * (room * (0.55 + 0.35 * n.y) + fireCol * fire * (0.25 + 1.55 * diffuse));
    col += mix(GOLD, CREAM, 0.3) * edge * pow(diffuse, 4.0) * fire * 0.42;
    col += GOLD * pow(max(n.y, 0.0), 40.0) * fire * 0.025 * (0.6 + grain);

    // The recessed channel: espresso dark, a little bounce from the fire.
    vec3 channel = ESPRESSO * (0.30 + 0.55 * fire * fireCol);
    return mix(channel, col, body);
}

// A brushed brass reveal `h` px tall with its top at y0: a rounded bar in a
// shadowed slot, its underside catching the fire.
vec3 brass(vec2 wp, float y0, float h, float fire, vec3 behind, out float cover) {
    float aa = 0.7 + spread;
    float v = (wp.y - y0) / h;
    float slot = smoothstep(-3.0 - aa, -3.0, wp.y - y0) * (1.0 - smoothstep(h + 3.0, h + 3.0 + aa, wp.y - y0));
    cover = smoothstep(0.0, aa / h, v) * (1.0 - smoothstep(1.0 - aa / h, 1.0, v));
    float ny = 2.0 * clamp(v, 0.0, 1.0) - 1.0;
    float brushed = 0.85 + 0.30 * noise(vec2(wp.x * 0.015, wp.y * 2.3));
    float under = max(ny, 0.0);
    vec3 col = BRASS * (0.07 + 0.10 * (1.0 - abs(ny))) * brushed;
    col += mix(FLAME, YELLOW, 0.55) * fire * (0.18 + 0.85 * under * under) * brushed;
    col += CREAM * pow(under, 8.0) * fire * 0.35;
    vec3 slotted = mix(behind, ESPRESSO * 0.25, slot);
    return mix(slotted, col, cover);
}

// The coal bed below `top`: charred chunks split by glowing fissures, `fan`
// hotter where the air is stirred. `glow` is its light, for the tone curve.
vec3 coalBed(vec2 px, float top, float fan, out vec3 glow) {
    float aa = 1.0 + spread;
    float depth = clamp((px.y - top) / max(resolution.y - top, 1.0), 0.0, 1.0);
    const float SCALE = 40.0;
    vec2 q = vec2(px.x - parallax.x * 0.35, (px.y - top) * 1.35 + 0.15 * depth * SCALE) / SCALE;
    q += (vec2(noise(q * 1.3), noise(q * 1.3 + 5.2)) - 0.5) * 0.5;

    vec2 i = floor(q), f = fract(q);
    float f1 = 8.0, f2 = 8.0, idh = 0.0;
    for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
            vec2 g = vec2(float(x), float(y));
            vec2 o = vec2(hash(i + g), hash(i + g + 19.7)) * 0.8 + 0.1;
            float d = length(g + o - f);
            if (d < f1) {
                f2 = f1;
                f1 = d;
                idh = hash(i + g + 7.3);
            } else if (d < f2) {
                f2 = d;
            }
        }
    }
    float edgePx = (f2 - f1) * SCALE * 0.5;

    float breathe = noise(q * 0.9 + orbit(8.0, 1.1)) * 0.55 + noise(q * 2.7 + orbit(3.0, 1.6)) * 0.30;
    float temp = clamp(0.02 + breathe * 0.95 + 0.12 * depth + 0.35 * fan + 0.20 * voice, 0.0, 1.0);
    float crack = exp(-edgePx / (0.5 + aa + 1.4 * temp));
    float core = 1.0 - smoothstep(0.0, aa, edgePx);

    // Chunks: matte char with grey ash, warmed at the rims by the fissures,
    // and a few glowing right through.
    float ash = smoothstep(0.55, 0.85, noise(q * 7.0 + idh * 13.0));
    float dome = 1.0 - smoothstep(0.0, 0.75, f1);
    vec3 chunk = mix(CHAR, ASH * 0.35, ash * (1.0 - temp) * 0.7) * (0.70 + 0.55 * dome);
    float rim = exp(-edgePx / (4.0 + 5.0 * temp)) * temp;
    float lit = smoothstep(0.80, 0.97, idh) * (0.35 + 0.65 * noise(q * 4.0 + orbit(6.0, 0.8)));
    glow = heatColor(temp * (0.62 + 0.38 * core)) * crack * (0.6 + 1.3 * temp * temp);
    glow += heatColor(temp * 0.55) * rim * 0.35;
    glow += heatColor(0.20 + 0.40 * temp) * lit * (1.0 - ash * 0.6) * dome * 0.45;
    return chunk;
}

// One layer of rising embers: each cell of a grid scrolling up four cells a
// `period` holds at most one, a short streak bending along the path its sway
// gives it, cooling from cream to ember red as it climbs.
vec3 embers(vec2 px, float cell, float period, float depth, float density, float size, float stir) {
    float climb = cell * 4.0;
    vec2 p = px - parallax * depth;
    p.y += cycle(period) * climb;
    vec2 id = floor(p / cell);
    float seed = hash(id + cell * 0.37);
    float height = 1.0 - px.y / resolution.y;
    float keep = density * (1.0 + 0.9 * stir) * smoothstep(0.95, 0.05, height + seed * 0.25);
    if (seed > keep) return vec3(0.0);
    vec2 h = vec2(hash(id + 3.1), hash(id + 7.7));
    vec2 c = (id + 0.3 + 0.4 * h) * cell;
    float k = h.x > 0.5 ? 2.0 : 1.0;
    float amp = cell * (0.06 + 0.10 * h.y);
    float phase = cycle(6.0) * TAU * k + seed * 40.0;
    float tau = 0.09 + 0.05 * size;
    float speed = climb / period;
    vec2 a = c + vec2(amp * sin(phase), 0.0);
    vec2 b = c + vec2(amp * sin(phase - TAU * k / 6.0 * tau), speed * tau);
    vec2 t = c + vec2(amp * sin(phase - TAU * k / 6.0 * tau * 2.0), speed * tau * 2.0);
    float d = min(segment(p, a, b), segment(p, b, t));
    float w = 0.45 + 0.55 * size + spread;
    float head = exp(-length(p - a) / (1.2 * w));
    float along = clamp(1.0 - length(p - a) / max(speed * tau * 2.2, 1.0), 0.0, 1.0);
    float streak = (exp(-d / w) * (0.35 + 0.65 * along) + 0.25 * exp(-d / (4.0 * w))) + head;
    float flicker = 0.55 + 0.45 * sin(cycle(1.2) * TAU * (1.0 + floor(h.y * 3.0)) + seed * 50.0);
    float temp = clamp(1.05 - height * 1.25 + (h.y - 0.5) * 0.4 + 0.3 * stir, 0.15, 1.0);
    return heatColor(0.35 + 0.6 * temp) * streak * flicker * (0.7 + 0.6 * stir) / (1.0 + 0.4 * spread);
}

// Sparks a landing window throws from its sill, rising and fanning out.
vec3 sparkBurst(vec2 px, vec4 r, float age, float strength) {
    vec3 light = vec3(0.0);
    float fade = 1.0 - smoothstep(0.3, 1.3, age);
    for (int s = 0; s < 12; s++) {
        float fs = float(s);
        vec2 h = vec2(hash(vec2(fs, r.x * 0.01 + 3.3)), hash(vec2(fs + 9.1, r.y * 0.01 + 1.7)));
        vec2 o = vec2(r.x + r.z * (0.08 + 0.84 * h.x), r.y + r.w);
        vec2 v = vec2((h.x - 0.5) * 520.0, -(140.0 + 280.0 * h.y)) * (0.5 + 0.5 * strength);
        float t1 = age, t0 = max(age - 0.05, 0.0);
        vec2 p1 = o + v * t1 * (1.0 - 0.32 * t1) + vec2(0.0, 60.0 * t1 * t1);
        vec2 p0 = o + v * t0 * (1.0 - 0.32 * t0) + vec2(0.0, 60.0 * t0 * t0);
        float d = segment(px, p0, p1);
        light += heatColor(0.95 - 0.55 * age - 0.2 * h.y) * exp(-d / (0.9 + spread)) * fade;
    }
    return light * strength * 0.9;
}

vec3 answers(vec2 px) {
    vec3 light = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.4) break;
        if (kind == CLOSE) {
            light += GOLD * glowLine(closingFront(px, e), 1.5) * 0.48 * swell(age, 0.1, 1.2);
            continue;
        }
        if (kind == LAND) light += sparkBurst(px, impulseRect(k), age, e.w);
        float d = impulseDistance(px, k);
        if (d < 0.0) continue;
        if (kind == LAND) {
            light += ORANGE * exp(-d / (14.0 + age * 44.0)) * 0.36 * (1.0 - smoothstep(0.0, 1.2, age)) * e.w;
        } else if (kind == OPEN) {
            light += GOLD * glowLine(openingFront(d, min(age, 0.7)), 1.5) * 0.62 * swell(age, 0.1, 0.7);
        } else if (kind == FOCUS) {
            light += GOLD * 0.48 * focusWarmth(d, e);
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float shadow = 0.0, pool = 0.0, focusRounding = 0.0;
    float d1 = FAR, d2 = FAR;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float d = edgeDistance(w);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        // Lit from the hearth below, a heavy panel shades the slats above it.
        float elev = clamp(w.lift - w.impact * 0.25, 0.0, 1.2);
        shadow = max(shadow, windowShadow(px, w, vec2(0.08, -1.0), 10.0 + 22.0 * elev, 22.0 + 26.0 * elev));
        // Golden heat gathers under its sill.
        float under = px.y - (w.rect.y + w.rect.w);
        float span = min(px.x - w.rect.x, w.rect.x + w.rect.z - px.x);
        if (under > -2.0 && under < 90.0 && span > -30.0)
            pool += exp(-max(under, 0.0) / 22.0) * smoothstep(-30.0, 40.0, span) * smoothstep(-2.0, 2.0, under) * w.alpha;
        if (w.i == focusedIndex) focusRounding = w.rounding;
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    vec2 uv = px / resolution;
    vec4 sim = fieldAt(px);
    float H = resolution.y;

    // Heat shimmer: the air over the coals bends the wall behind it.
    float nearBed = exp(-max(H * BED - px.y, 0.0) / (H * 0.22));
    float shimmer = sin(px.y * 0.045 + cycle(1.5) * TAU + noise(px * 0.011) * 6.0) * (0.55 * nearBed + 0.6 * sim.r);
    vec2 wp = px - parallax * 0.10 + vec2(shimmer, 0.0);

    // The fire as the wall sees it: hot under this slat, from the side of the
    // hotter coals, reaching up the wall.
    float slatX = (floor(wp.x / PITCH) + 0.5) * PITCH;
    float hearth = hearthAt(slatX);
    float lx = clamp((hearthAt(slatX + 110.0) - hearthAt(slatX - 110.0)) * 2.2, -0.9, 0.9);
    float reach = fireReach(px.y);
    // Caustics: rising filaments of brighter light the heat throws up the wall.
    vec2 cp = vec2(wp.x * 0.0075, wp.y * 0.0040);
    float plume = rising(cp + vec2(noise(cp * 2.1 + orbit(12.0, 0.6)) * 0.9, 0.0), 6.0, 2.0);
    float caustic = pow(1.0 - abs(2.0 * plume - 1.0), 5.0);
    float fire = hearth * reach * (0.80 + 0.55 * caustic * (0.4 + 0.6 * reach)) + sim.r * 0.22;
    fire *= 1.0 - 0.72 * shadow;

    vec3 col = wall(wp, fire, lx);
    float cover;
    col = brass(wp, H * REVEAL, 4.0, fire, col, cover);
    float lintelTop = H * LINTEL;
    // Under the lintel, the hearth's cast-iron back, lit by the flames.
    float back = smoothstep(lintelTop + 7.0, lintelTop + 8.0 + spread, wp.y);
    col = mix(col, IRON + mix(FLAME, GOLD, 0.3) * 0.16 * hearth * smoothstep(lintelTop + 8.0, H * BED, px.y), back);
    col = brass(wp, lintelTop, 8.0, max(fire, hearth * 0.9), col, cover);

    // Warm-edged shadow: the penumbra round a panel's shade glows faintly.
    vec3 light = mix(FLAME, GOLD, 0.5) * shadow * (1.0 - shadow) * 4.0 * fire * 0.10;

    // Low flames licking up over the coals against the iron.
    float top = H * BED + (noise(vec2(px.x * 0.012, 1.0)) - 0.5) * 22.0 + (noise(vec2(px.x * 0.05, 2.0)) - 0.5) * 6.0;
    float aboveBed = top - px.y;
    if (aboveBed > -2.0 && aboveBed < 90.0) {
        float tongue = rising(vec2(px.x * 0.022, px.y * 0.030), 1.5, 3.0);
        float shape = smoothstep(90.0, 0.0, aboveBed) * smoothstep(0.30 + 0.55 * clamp(aboveBed / 90.0, 0.0, 1.0), 0.95, tongue);
        light += heatColor(0.35 + 0.55 * shape) * shape * hearth * 0.55;
    }
    // The coal bed itself.
    if (px.y > top - 2.0) {
        vec3 glow;
        vec3 coal = coalBed(px, top, clamp(sim.r * 0.5 + sim.g * 0.4, 0.0, 1.0), glow);
        float on = smoothstep(top - 1.0 - spread, top + 1.0 + spread, px.y);
        col = mix(col, coal, on);
        light += glow * on * (0.75 + 0.35 * hearth);
    }

    // Heat pools under the sills, drafts up the gaps, the live convection.
    light += mix(FLAME, GOLD, 0.55) * pool * (0.10 + 0.22 * hearth * reach + 0.25 * sim.r) * (0.7 + 0.6 * caustic);
    float chimney = d1 > 0.0 ? smoothstep(120.0, 10.0, d1 + d2) : 0.0;
    if (chimney > 0.0) {
        float draft = rising(vec2(px.x * 0.06, px.y * 0.0055), 2.0, 4.0);
        float filament = pow(1.0 - abs(2.0 * draft - 1.0), 4.0);
        light += AMBER * chimney * (0.08 + 0.30 * filament) * (0.35 + hearth * (0.4 + reach) + 0.4 * sim.r);
    }
    light += mix(FLAME, GOLD, clamp(sim.r * 0.6, 0.0, 1.0)) * sim.r * 0.10;
    light += mix(GOLD, CREAM, 0.45) * sim.g * 0.08;

    // Embers and heat-sparks rising through the warm air.
    float stir = clamp(sim.g * 0.8 + sim.r * 0.25, 0.0, 1.5);
    float calm = mix(1.0, 0.55, inside);
    light += embers(px, 62.0, 12.0, 0.22, 0.26, 0.0, stir) * 0.55 * calm;
    light += embers(px, 96.0, 8.0, 0.40, 0.20, 0.5, stir) * 0.80 * calm;
    light += embers(px, 150.0, 6.0, 0.65, 0.12, 1.0, stir) * 1.00 * calm;

    // The room falls dark toward the ceiling and the corners.
    vec2 v = uv - vec2(0.5, 0.62);
    col *= (1.0 - 0.38 * dot(v, v)) * mix(0.70, 1.0, smoothstep(0.0, 0.55, uv.y));

    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
        float down = clamp((px.y - focused.y) / max(focused.w, 1.0), 0.0, 1.0);
        light += mix(GOLD, ORANGE, down) * exp(-max(fd, 0.0) / 24.0) * step(0.0, fd) * (0.18 + 0.42 * flare + 0.14 * voice) * focusAlpha;
    }
    if (impulseCount > 0) light += answers(px) * mix(1.0, 0.6, inside);

    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += CREAM * 0.035 * glassStreak(px, o.rect) * o.alpha;
    }
    float below;
    if (reserved.x > 0.5 && atBar(px, below)) light += GOLD * glowLine(abs(below), 1.0) * 0.07;

    col += (1.0 - col) * (1.0 - exp(-light));
    return vec4(mix(col, underGlass(col), spread > 0.0 ? 1.0 : inside), 1.0);
}

// The panel's edge: a cast-iron frame whose underside catches the hearth's
// light, the glass's thickness showing the world bent through it.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 26.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float down = clamp((px.y - w.rect.y) / max(w.rect.w, 1.0), 0.0, 1.0);
    float fire = hearthAt(px.x) * fireReach(px.y);
    float facing = clamp(n.y, -1.0, 1.0);
    vec3 behind = d < 6.0 ? worldAt(px - n * 8.0).rgb : vec3(0.0);
    float side = glassSide(d, 3.0);
    float surge = clamp(abs(w.impact), 0.0, 1.0);
    float rim = (1.0 - smoothstep(0.35, 1.2, abs(d - 0.5))) * (focus ? 0.95 : 0.65) * (0.9 + 0.22 * w.lift + 0.25 * surge);
    float bevel = 1.0 - smoothstep(0.0, 1.0, abs(d + 1.2));
    float lit = bevel * max(facing, 0.0) * (0.18 + 0.45 * fire);
    float shade = bevel * max(-facing, 0.0) * 0.40;
    vec3 iron = mix(IRON * 2.2, mix(FLAME, GOLD, 0.5), clamp(fire * 0.5 + max(facing, 0.0) * fire * 0.6, 0.0, 1.0));
    vec3 tint = focus ? mix(GOLD, ORANGE, down) : iron;
    float glow = focus ? (0.18 * exp(-max(d, 0.0) / 5.0) + 0.08 * exp(-max(d, 0.0) / 14.0)) * step(0.0, d) * (1.0 + 0.35 * surge) : surge * exp(-max(d, 0.0) / 8.0) * step(0.0, d) * 0.25;
    vec3 col = behind * 1.12 * side * 0.85 + mix(tint, FLAME, surge * 0.4) * rim + mix(GOLD, CREAM, 0.4) * lit + mix(GOLD, ORANGE, down) * glow;
    float a = clamp(max(max(side * 0.85, rim), max(max(lit, shade), glow)), 0.0, 1.0);
    return vec4(col, a);
}
