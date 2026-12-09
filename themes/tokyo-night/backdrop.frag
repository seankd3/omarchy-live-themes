// omarchy-cinema contract 18
// Tokyo Night: rain-slick nocturnal skyline seen through dark penthouse glass.
// Stepped storm-indigo towers with lit window grids, rooftop beacons, canyon
// neon mist, and vertical signboards shift across three parallax planes as
// workspaces slide; out-of-focus city bokeh drifts behind a persistent wet
// glass layer where gravity pulls glistening rain streaks downward. Moving or
// resizing windows smears organic wet neon trails, and dropping a window shakes
// droplets loose from its bottom sill.

const vec3 DEEP   = vec3(0.024, 0.028, 0.058);
const vec3 STORM  = vec3(0.078, 0.088, 0.155);
const vec3 BLUE   = vec3(0.478, 0.635, 0.969); // #7aa2f7
const vec3 VIOLET = vec3(0.733, 0.604, 0.969); // #bb9af7
const vec3 CYAN   = vec3(0.490, 0.812, 1.000); // #7dcfff
const vec3 PINK   = vec3(0.969, 0.463, 0.557); // #f7768e
const vec3 AMBER  = vec3(1.000, 0.620, 0.392); // #ff9e64
const vec3 NIGHT  = mix(BLUE, VIOLET, 0.3);
const vec3 LUMA   = vec3(0.2126, 0.7152, 0.0722);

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

// Persistent wet-glass rain and neon smear buffer (RGBA16F at 1/4 res):
//   r = falling rain streaks, g = smeared neon condensation,
//   ba = refraction vector dragged by gravity and moving windows.
vec4 stepField(vec2 px) {
    float wiggle = (noise(px * 0.04 + vec2(0.0, cycle(8.0) * 6.0)) - 0.5) * 0.22;
    vec4 adv = fieldOffset(px, vec2(wiggle, -0.72));
    vec4 cur = mix(fieldAt(px), adv, 0.62);
    float wet = cur.r * 0.984;
    float smear = cur.g * 0.955;
    vec2 refr = cur.ba * 0.962;

    // Fine falling raindrop heads streaking down narrow vertical lanes.
    float lane = floor(px.x / 20.0);
    float seed = hash(vec2(lane, 13.7));
    float period = 3.0 + 3.0 * seed;
    float dropY = fract(cycle(period) + seed * 7.3) * resolution.y;
    vec2 dropPos = vec2((lane + 0.2 + 0.6 * hash(vec2(lane, 3.1))) * 20.0 + sin(dropY * 0.03 + seed * 9.0) * 2.5, dropY);
    float dr = length(px - dropPos);
    if (dr < 6.5) {
        float b = 1.0 - dr / 6.5;
        wet = max(wet, b * b * 0.95);
        refr += (px - dropPos) / max(dr, 1.0) * b * 0.42;
    }

    float breakup = 0.45 + 0.85 * noise(px * vec2(0.06, 0.025) + orbit(20.0, 1.2));
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        float d = edgeDistance(w);
        if (d > 80.0) continue;
        float speed = length(w.velocity);
        float sizing = length(w.sizeVelocity);
        if ((speed > 30.0 || sizing > 30.0) && d > -6.0 && d < 56.0) {
            float k = (min(speed / 1200.0, 1.0) + min(sizing / 1200.0, 1.0)) * exp(-max(d, 0.0) / 22.0) * w.alpha * breakup;
            smear = min(smear + k * 0.26, 1.5);
            wet = max(wet, k * 0.65);
            if (speed > 30.0) refr += normalize(w.velocity) * k * 0.20;
        }
        if (abs(w.impact) > 0.04) {
            float belowSill = px.y - (w.rect.y + w.rect.w);
            float inX = step(w.rect.x - 10.0, px.x) * step(px.x, w.rect.x + w.rect.z + 10.0);
            if (inX > 0.5 && belowSill > -4.0 && belowSill < 48.0) {
                float s = exp(-abs(belowSill - 10.0) / 14.0) * abs(w.impact) * w.alpha * breakup;
                wet = max(wet, s * 1.15);
                smear = min(smear + s * 0.30, 1.5);
                refr.y += s * 0.48;
            }
        }
    }

    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        if (e.z > 0.16) break;
        float d = impulseKinds[k] == CLOSE ? length(px - e.xy) - 24.0 : impulseDistance(px, k);
        if (abs(d) < 30.0) {
            float s = (1.0 - abs(d) / 30.0) * e.w * (1.0 - e.z / 0.16) * breakup;
            smear = min(smear + s * 0.36, 1.5);
            wet = max(wet, s * 0.75);
        }
    }

    return vec4(clamp(wet, 0.0, 1.5), clamp(smear, 0.0, 1.5), clamp(refr, vec2(-1.0), vec2(1.0)));
}

// Stepped Tokyo skyline layer: returns rgb + alpha mask so thin rooftop spires
// and blinking aviation beacons blend cleanly over the glowing night sky.
vec4 skyline(vec2 px, float scale, float depthFade) {
    vec2 uv = px / resolution;
    float colW = 68.0 * scale;
    float idx = floor(px.x / colW);
    float lx = fract(px.x / colW);
    float s1 = hash(vec2(idx, scale * 17.3));
    float s2 = hash(vec2(idx, scale * 31.7));
    float baseH = 0.20 + 0.46 * s1;
    float inset = (lx > 0.24 && lx < 0.76 && s2 > 0.45) ? 0.055 * s2 : 0.0;
    float roofY = 1.0 - (baseH + inset);

    if (uv.y < roofY) {
        if (s2 > 0.68 && uv.y > roofY - 0.065) {
            float dx = abs(lx - 0.5) * colW;
            float spire = (1.0 - smoothstep(0.6, 1.5, dx)) * 0.75 * depthFade;
            float tipD = length(vec2(dx, (uv.y - (roofY - 0.062)) * resolution.y));
            float blink = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(cycle(4.0) * TAU + idx * 5.0), 4.0);
            float beacon = exp(-tipD / 2.2) * blink * depthFade;
            return vec4(STORM * spire + PINK * beacon * 1.1, clamp(max(spire, beacon), 0.0, 1.0));
        }
        return vec4(0.0);
    }

    vec3 neonPick = mix(BLUE, mix(VIOLET, mix(CYAN, PINK, step(0.66, hash(vec2(idx, 9.1)))), step(0.38, hash(vec2(idx, 4.7)))), hash(vec2(idx, 2.3)));
    float streetBounce = smoothstep(0.55, 1.0, uv.y);
    vec3 tower = mix(DEEP * 0.85, STORM * 0.65, depthFade) + neonPick * streetBounce * 0.08 * depthFade;
    float roofGlow = exp(-abs(uv.y - roofY) * resolution.y / 4.0);
    float edgeLit = exp(-min(lx, 1.0 - lx) * colW / 4.0);
    tower += neonPick * (roofGlow * 0.24 + edgeLit * 0.07) * (0.5 + 0.5 * depthFade);

    if (spread < 3.0) {
        vec2 winGrid = vec2(lx * 6.0, (uv.y - roofY) * resolution.y / (13.0 * scale));
        vec2 wCell = floor(winGrid);
        vec2 wF = fract(winGrid);
        float margin = step(0.14, lx) * step(lx, 0.86);
        float pane = smoothstep(0.16, 0.26, wF.x) * (1.0 - smoothstep(0.74, 0.84, wF.x))
                   * smoothstep(0.24, 0.34, wF.y) * (1.0 - smoothstep(0.66, 0.76, wF.y));
        float lit = step(0.66, hash(wCell + vec2(idx * 13.0, scale * 31.0)));
        float flicker = 0.78 + 0.22 * sin(cycle(20.0) * TAU + hash(wCell + idx) * 24.0);
        vec3 winCol = mix(mix(CYAN, BLUE, 0.5), mix(AMBER, PINK, step(0.85, hash(wCell + idx))), step(0.68, hash(wCell + vec2(idx, 5.9))));
        tower += winCol * pane * lit * margin * flicker * (0.28 + 0.28 * depthFade) * (1.0 - smoothstep(1.0, 3.0, spread));
    }

    if (hash(vec2(idx, scale * 5.1)) > 0.64) {
        float signX = 0.20 + 0.60 * hash(vec2(idx, 8.2));
        float signTop = roofY + 0.05;
        float signBot = min(roofY + 0.22 + 0.14 * hash(vec2(idx, 11.4)), 0.94);
        float inY = smoothstep(signTop, signTop + 0.012, uv.y) * (1.0 - smoothstep(signBot - 0.012, signBot, uv.y));
        float dx = abs(lx - signX) * colW;
        float bars = 0.7 + 0.3 * sin(uv.y * 160.0 + idx * 3.0);
        float pulse = 0.85 + 0.15 * sin(cycle(12.0) * TAU + idx * 3.7);
        tower += neonPick * (exp(-dx / 2.6) * 0.78 * bars + exp(-dx / 22.0) * 0.26) * inY * pulse * (0.5 + 0.5 * depthFade);
    }
    return vec4(tower, 1.0);
}

vec3 bokehLayer(vec2 px, float cellSize, float speed, float parallaxMul) {
    vec2 p = px - parallax * parallaxMul + orbit(60.0, 14.0) - vec2(0.0, cycle(speed) * cellSize * 2.0);
    vec2 cell = floor(p / cellSize);
    float seed = hash(cell + cellSize);
    if (seed < 0.76) return vec3(0.0);
    vec2 at = (cell + 0.25 + 0.5 * vec2(hash(cell + 3.1), hash(cell + 7.7))) * cellSize;
    float r = cellSize * (0.06 + 0.12 * hash(cell + 1.9));
    float d = length(p - at);
    float disc = 1.0 - smoothstep(r - 2.0 - spread, r + 2.0 + spread, d);
    float rim = exp(-abs(d - r + 1.5) / (1.5 + spread)) * 0.72;
    float twinkle = 0.68 + 0.32 * sin(cycle(10.0) * TAU + seed * 40.0);
    vec3 ink = mix(BLUE, mix(VIOLET, mix(CYAN, PINK, step(0.68, hash(cell + 2.7))), step(0.42, hash(cell + 5.3))), hash(cell + 9.1));
    return ink * (disc * 0.45 + rim) * twinkle;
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
    float shadow = 0.0, focusRounding = 0.0;
    vec3 light = vec3(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float elev = clamp(w.lift - w.impact * 0.25, 0.0, 1.2);
        shadow = max(shadow, windowShadow(px, w, vec2(0.1, 1.0), 14.0 + 24.0 * elev, 22.0 + 26.0 * elev));
        if (w.i == focusedIndex) focusRounding = w.rounding;
        if (w.d > 0.0 && w.d < 44.0) {
            float along = around(px, w.rect);
            float k = fract(along - cycle(12.0) - float(w.i) * 0.29) - 0.5;
            light += aura(along) * exp(-k * k * 900.0) * exp(-w.d / 5.5) * 0.55 * w.alpha;
        }
        float underY = px.y - (w.rect.y + w.rect.w);
        if (underY > 0.0 && underY < 70.0 && px.x > w.rect.x - 12.0 && px.x < w.rect.x + w.rect.z + 12.0) {
            float alongX = (px.x - w.rect.x) / max(w.rect.z, 1.0);
            float streak = exp(-underY / (22.0 + 18.0 * w.lift)) * (0.55 + 0.45 * sin(px.x * 0.09 + cycle(6.0) * TAU));
            light += mix(BLUE, VIOLET, alongX) * streak * 0.14 * w.alpha;
        }
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);

    vec4 sim = fieldAt(px);
    vec2 wetRefr = sim.ba * 14.0;
    vec2 uv = px / resolution;

    // Storm-indigo night sky with rich violet/cyan/pink neon city haze rising below.
    float breath = 0.5 + 0.5 * sin(cycle(12.0) * TAU);
    vec3 sky = mix(DEEP, STORM, smoothstep(0.0, 0.82, uv.y));
    float hazeBand = exp(-pow((uv.y - 0.68) / 0.28, 2.0));
    sky += mix(VIOLET, BLUE, breath) * hazeBand * (0.20 + 0.08 * voice);
    sky += PINK * exp(-pow((uv.x - 0.74 - parallax.x * 0.0001) / 0.28, 2.0)) * hazeBand * 0.11;
    sky += CYAN * exp(-pow((uv.x - 0.24 - parallax.x * 0.0001) / 0.28, 2.0)) * hazeBand * 0.10;

    // Subtle rain cloud streaks high in the twilight sky.
    float cloud = noise(vec2(px.x * 0.0022 - cycle(60.0) * 1.5, px.y * 0.007));
    sky += VIOLET * smoothstep(0.45, 0.85, cloud) * smoothstep(0.65, 0.10, uv.y) * 0.06;

    // Two parallaxed stepped skylines with street-level neon mist between them.
    vec2 farPx = px - parallax * 0.16 + wetRefr * 0.45;
    vec2 nearPx = px - parallax * 0.34 + wetRefr;
    vec4 farCity = skyline(farPx + vec2(37.0, 0.0), 0.72, 0.35);
    vec4 nearCity = skyline(nearPx, 1.15, 0.92);
    vec3 col = mix(sky, farCity.rgb, farCity.a * 0.86);
    // Atmospheric neon mist separating far and near skyline depth planes.
    col += mix(BLUE, VIOLET, 0.5) * exp(-pow((uv.y - 0.78) / 0.18, 2.0)) * 0.08;
    col = mix(col, nearCity.rgb, nearCity.a * 0.94);

    // Wet neon rain-slick lower street reflection shimmer.
    if (uv.y > 0.76) {
        float wetFloor = smoothstep(0.76, 0.98, uv.y);
        float ripple = 0.5 + 0.5 * sin(px.y * 0.24 - cycle(4.0) * TAU + noise(px * 0.03) * 4.0);
        col += mix(CYAN, PINK, smoothstep(0.25, 0.85, uv.x)) * wetFloor * 0.085 * (0.65 + 0.35 * ripple);
    }

    vec2 v = uv - 0.5;
    col *= (1.0 - 0.50 * shadow) * (1.0 - 0.26 * dot(v, v));

    // Crisp falling rain streaks + smeared wet neon trails from stepField().
    float streakTex = 0.5 + 0.5 * noise(px * vec2(0.14, 0.018));
    float rainShimmer = sim.r * (spread > 0.0 ? 0.18 : 0.72) * (0.6 + 0.6 * streakTex);
    light += mix(CYAN, BLUE, 0.4) * rainShimmer * 0.28 * (1.0 - inside * 0.65);
    light += mix(VIOLET, PINK, 0.35) * sim.g * streakTex * 0.24 * (1.0 - inside * 0.55);

    if (inside < 0.99) {
        vec3 b = bokehLayer(px + wetRefr, 145.0, 30.0, 0.45) * 0.80 + bokehLayer(px + wetRefr * 1.4, 225.0, 20.0, 0.70) * 0.52;
        light += b * (0.28 + 0.28 * voice) * (1.0 - inside);
    }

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

    float below;
    if (atBar(px, below)) light += BLUE * glowLine(abs(below), 1.1) * 0.22;

    col += (1.0 - col) * (1.0 - exp(-light));
    return vec4(spread > 0.0 ? underGlass(col) : col, 1.0);
}

vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 30.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    vec3 tint = focus ? aura(around(px, w.rect)) : vec3(0.26, 0.29, 0.43);
    float top = clamp(-n.y, 0.0, 1.0);
    vec3 behind = d < 8.0 ? worldAt(px - n * 9.0).rgb : vec3(0.0);
    float bevel = glassSide(d, 5.0) * (0.65 + 0.35 * top);
    float surge = clamp(abs(w.impact), 0.0, 1.0);
    float rim = (1.0 - smoothstep(0.35, 1.3, abs(d - 0.5))) * (focus ? 0.88 : 0.60) * (0.85 + 0.3 * w.lift + 0.25 * surge);
    float catchLight = (1.0 - smoothstep(0.2, 1.0, abs(d + 1.2))) * top * 0.32;
    float glow = focus ? (0.16 * exp(-max(d, 0.0) / 4.0) + 0.12 * exp(-max(d, 0.0) / 16.0)) * step(0.0, d) * (1.0 + 0.4 * w.lift + 0.35 * surge) : surge * exp(-max(d, 0.0) / 8.0) * step(0.0, d) * 0.25;
    vec3 col = behind * 1.2 * bevel * 0.85 + mix(tint, CYAN, surge * 0.4) * rim + vec3(0.78, 0.82, 1.0) * catchLight + tint * glow;
    float a = clamp(max(max(bevel * 0.85, rim), max(catchLight, glow)), 0.0, 1.0);
    return vec4(col, a);
}
