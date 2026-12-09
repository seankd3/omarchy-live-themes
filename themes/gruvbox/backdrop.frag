// omarchy-cinema contract 18
// Gruvbox: a warm smoked-walnut hearth at night with a living ember bed and
// buoyant thermal convection plumes. Heat curls organically upward from
// glowing charcoal coals along the floor: windows act as heavy cast-iron
// baffles that trap warm air beneath their bottom sills and accelerate rising
// golden drafts around their sides. Dragging a window fans the embers
// brighter, and dropping one puffs glowing sparks into the warm studio air.

const vec3 CHARCOAL = vec3(0.062, 0.054, 0.050);
const vec3 WALNUT   = vec3(0.148, 0.126, 0.106);
const vec3 CREAM    = vec3(0.922, 0.859, 0.698); // #ebdbb2
const vec3 GOLD     = vec3(0.847, 0.651, 0.341); // #d8a657
const vec3 ORANGE   = vec3(0.906, 0.541, 0.306); // #e78a4e
const vec3 RED      = vec3(0.918, 0.412, 0.384); // #ea6962
const vec3 AMBER    = mix(GOLD, ORANGE, 0.35);
const vec3 LUMA     = vec3(0.2126, 0.7152, 0.0722);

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

// Persistent buoyant thermal convection field (RGBA16F at 1/4 res).
vec4 stepField(vec2 px) {
    vec4 cur = fieldAt(px);
    float curl = (noise(px * 0.014 + vec2(0.0, cycle(10.0) * 6.0)) - 0.5) * 0.85;
    vec2 rise = vec2(curl + cur.b * 1.15, 0.70 + cur.r * 0.45);
    vec4 below = fieldOffset(px, rise);
    vec4 diff = 0.25 * (fieldOffset(px, vec2(1.0, 0.0)) + fieldOffset(px, vec2(-1.0, 0.0))
                      + fieldOffset(px, vec2(0.0, 1.0)) + fieldOffset(px, vec2(0.0, -1.0)));
    vec4 st = mix(mix(cur, below, 0.62), diff, 0.18);
    float heat = st.r * 0.978;
    float spark = st.g * 0.958;
    vec2 flow = st.ba * 0.955;

    // Living glowing charcoal ember bed feeding thermal tongues along the bottom.
    vec2 uv = px / resolution;
    if (uv.y > 0.90) {
        float coals = fbm(vec2(px.x * 0.014, cycle(12.0) * 5.0));
        float hearth = smoothstep(0.90, 1.0, uv.y) * smoothstep(0.25, 0.85, coals);
        heat = max(heat, hearth * (0.95 + 0.55 * voice));
    }

    float wisp = 0.45 + 0.85 * noise(px * 0.02 + vec2(0.0, cycle(8.0) * 5.0));
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        float d = edgeDistance(w);
        if (d < -4.0) {
            heat *= 0.88;
            continue;
        }
        if (d > 105.0) continue;
        vec2 n = edgeNormal(px, w.rect, w.rounding);
        if (d < 44.0 && n.y > 0.35) {
            float pool = exp(-d / 18.0) * n.y * w.alpha * wisp;
            heat = min(heat + pool * 0.16, 1.8);
            flow.x += sign(px.x - (w.rect.x + w.rect.z * 0.5)) * pool * 0.40;
        }
        float speed = length(w.velocity);
        float sizing = length(w.sizeVelocity);
        if ((speed > 28.0 || sizing > 28.0) && d < 70.0) {
            float k = (min(speed / 1200.0, 1.0) + min(sizing / 1200.0, 1.0)) * exp(-max(d, 0.0) / 32.0) * w.alpha * wisp;
            heat = min(heat + k * 0.32, 1.8);
            spark = min(spark + k * 0.46, 1.8);
            if (speed > 28.0) flow += normalize(w.velocity) * k * 0.25;
        }
        if (abs(w.impact) > 0.04 && d < 80.0) {
            float k = abs(w.impact) * exp(-max(d, 0.0) / 34.0) * w.alpha * wisp;
            heat = min(heat + k * 0.44, 1.8);
            spark = min(spark + k * 0.85, 1.8);
            flow += n * k * 0.45;
        }
    }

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

vec2 sunAt() {
    return vec2(resolution.x * 0.14, -resolution.y * 0.20) + orbit(120.0, resolution.x * 0.04);
}

// Rising glowing embers with soft vertical thermal motion streaks.
float embers(vec2 px, float cellSize, float period, float parallaxMul, float boost) {
    vec2 p = px - parallax * parallaxMul + vec2(sin(px.y * 0.011 + cycle(20.0) * TAU) * 18.0, cycle(period) * cellSize * 3.0);
    vec2 cell = floor(p / cellSize);
    float seed = hash(cell + cellSize);
    if (seed < 0.78 - min(boost * 0.20, 0.28)) return 0.0;
    vec2 at = (cell + 0.30 + 0.40 * vec2(hash(cell + 3.1), hash(cell + 7.7))) * cellSize;
    vec2 dp = p - at;
    float d = length(vec2(dp.x, dp.y * 0.65));
    float env = smoothstep(cellSize * 0.28, cellSize * 0.05, d);
    float flicker = 0.55 + 0.45 * sin(cycle(6.0) * TAU + seed * 55.0);
    float core = (exp(-d / (1.5 + spread)) + 0.38 * exp(-d / (7.0 + spread))) * env;
    return core * flicker / (1.0 + 0.45 * spread);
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
    float shadow = 0.0, focusRounding = 0.0;
    vec3 light = vec3(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float elev = clamp(w.lift - w.impact * 0.25, 0.0, 1.2);
        shadow = max(shadow, windowShadow(px, w, vec2(0.55, 1.0), 12.0 + 24.0 * elev, 18.0 + 26.0 * elev));
        if (w.i == focusedIndex) focusRounding = w.rounding;
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    vec2 uv = px / resolution;
    vec4 sim = fieldAt(px);

    // Rich smoked-walnut dark studio backdrop with subtle warm wood/plaster patina.
    vec2 parPx = px - parallax * 0.16;
    vec2 parUv = parPx / resolution;
    float radial = length((parUv - vec2(0.5, 0.84)) * vec2(0.82, 1.12));
    float patina = fbm(parPx * vec2(0.0028, 0.0045) + orbit(120.0, 0.6));
    vec3 col = mix(WALNUT * (0.9 + 0.3 * patina), CHARCOAL, smoothstep(0.12, 0.96, radial));

    // Curling ambient hearth convection ribbons + live physics plumes.
    float breath = 0.80 + 0.20 * sin(cycle(12.0) * TAU);
    float swirl = fbm(vec2(parPx.x * 0.0032 + sim.b * 0.6, parPx.y * 0.0024 + cycle(20.0) * 3.0));
    float swirl2 = fbm(vec2(parPx.x * 0.0065 - swirl * 1.4, parPx.y * 0.0052 + cycle(12.0) * 4.0));
    float ribbon = smoothstep(0.32, 0.84, swirl * 0.55 + swirl2 * 0.45);
    float hearthGlow = exp(-pow((1.0 - uv.y) / 0.34, 1.5)) * (0.42 + 0.22 * voice) * breath;
    // Glowing fractured charcoal coal bed right along the bottom edge.
    float coals = exp(-pow((1.0 - uv.y) / 0.09, 1.8)) * smoothstep(0.38, 0.82, swirl2);
    col += mix(RED, ORANGE, clamp(ribbon * 1.1, 0.0, 1.0)) * hearthGlow * (0.36 + 0.42 * ribbon);
    col += mix(ORANGE, GOLD, 0.55) * coals * 0.48 * breath;
    col += mix(ORANGE, GOLD, clamp(sim.r * 0.6, 0.0, 1.0)) * sim.r * (0.18 + 0.28 * ribbon);
    col += mix(GOLD, CREAM, 0.45) * sim.g * (0.14 + 0.22 * ribbon);

    // Warm golden-hour studio shaft slanting from upper-left.
    vec2 dir = normalize(vec2(1.0, 0.78));
    vec2 sp = (px - parallax * 0.22) - sunAt();
    float along = dot(sp, dir);
    float across = dot(sp, vec2(-dir.y, dir.x)) / (resolution.x * (0.14 + 0.10 * along / resolution.x));
    float lamp = exp(-across * across) * exp(-max(along, 0.0) / (resolution.x * 1.25)) * step(0.0, along) * breath * (1.0 + 0.45 * voice);
    col += GOLD * lamp * 0.12;

    vec2 v = uv - 0.5;
    col *= (1.0 - 0.52 * shadow) * (1.0 - 0.32 * dot(v, v));

    float calm = 1.0 - inside;
    if (calm > 0.01) {
        float eFar = embers(px, 64.0, 30.0, 0.30, sim.g) * 0.72;
        float eNear = embers(px, 106.0, 15.0, 0.62, sim.g) * 1.05;
        light += mix(ORANGE, GOLD, 0.45) * eFar * (0.55 + 0.75 * sim.r + 0.55 * lamp) * calm;
        light += mix(GOLD, CREAM, 0.35) * eNear * (0.55 + 0.90 * sim.g + 0.55 * lamp) * calm;
    }

    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
        float down = clamp((px.y - focused.y) / max(focused.w, 1.0), 0.0, 1.0);
        light += mix(GOLD, ORANGE, down) * exp(-max(fd, 0.0) / 24.0) * step(0.0, fd) * (0.22 + 0.42 * flare + 0.14 * voice) * focusAlpha;
    }
    if (impulseCount > 0) light += answers(px) * mix(1.0, 0.6, inside);

    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += CREAM * 0.04 * glassStreak(px, o.rect) * o.alpha;
    }
    float below;
    if (atBar(px, below)) light += GOLD * glowLine(abs(below), 1.1) * 0.18;

    col += (1.0 - col) * (1.0 - exp(-light));
    return vec4(mix(col, underGlass(col), spread > 0.0 ? 1.0 : inside), 1.0);
}

vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 26.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float down = clamp((px.y - w.rect.y) / max(w.rect.w, 1.0), 0.0, 1.0);
    vec3 tint = focus ? mix(GOLD, ORANGE, down) : CREAM * 0.45;
    float facing = dot(n, normalize(sunAt() - w.rect.xy - w.rect.zw * 0.5));
    vec3 behind = d < 6.0 ? worldAt(px - n * 8.0).rgb : vec3(0.0);
    float side = glassSide(d, 3.0);
    float surge = clamp(abs(w.impact), 0.0, 1.0);
    float rim = (1.0 - smoothstep(0.35, 1.2, abs(d - 0.5))) * (focus ? 0.95 : 0.60) * (0.9 + 0.22 * w.lift + 0.25 * surge);
    float bevel = 1.0 - smoothstep(0.0, 1.0, abs(d + 1.2));
    float lit = bevel * max(facing, 0.0) * 0.34;
    float shade = bevel * max(-facing, 0.0) * 0.42;
    float glow = focus ? (0.18 * exp(-max(d, 0.0) / 5.0) + 0.08 * exp(-max(d, 0.0) / 14.0)) * step(0.0, d) * (1.0 + 0.35 * surge) : surge * exp(-max(d, 0.0) / 8.0) * step(0.0, d) * 0.25;
    vec3 col = behind * 1.15 * side * 0.85 + mix(tint, ORANGE, surge * 0.4) * rim + CREAM * lit + mix(GOLD, ORANGE, down) * glow;
    float a = clamp(max(max(side * 0.85, rim), max(max(lit, shade), glow)), 0.0, 1.0);
    return vec4(col, a);
}
