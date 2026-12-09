// omarchy-cinema contract 18
// Kanagawa: a living sumi-e woodblock ocean on indigo washi. A pale moon hangs
// over Mount Fuji and drifting mist bands while three parallaxed Prussian-blue
// woodblock wave strata roll across the sea with crisp ink outlines and
// curling foam crests. Dragging or resizing windows strokes feathery sumi-e
// ink ribbons and gold-leaf flecks onto wet paper; landing stamps a gold crest.

const vec3 LACQUER   = vec3(0.048, 0.050, 0.076);
const vec3 INDIGO    = vec3(0.112, 0.158, 0.238);
const vec3 PRUSSIAN  = vec3(0.130, 0.245, 0.360);
const vec3 WAVE      = vec3(0.180, 0.325, 0.430);
const vec3 FOAM_BLUE = vec3(0.450, 0.625, 0.715);
const vec3 GOLD      = vec3(0.863, 0.843, 0.729);
const vec3 CARP      = vec3(0.902, 0.765, 0.518);
const vec3 HAIRLINE  = vec3(0.330, 0.330, 0.427);
const float CEILING  = 0.26;
const vec2 LIGHT     = vec2(0.25, 1.0);

float luma(vec3 c) {
    return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

vec3 underGlass(vec3 col, float foam) {
    vec3 c = col * (CEILING * 1.3 / (luma(col) + 0.3));
    return mix(c, WAVE * (luma(c) / luma(WAVE)), 0.5 * foam);
}

// Persistent wet-washi sumi-e ink & gold-leaf diffusion buffer (RGBA16F at 1/4 res).
vec4 stepField(vec2 px) {
    vec4 cur = fieldAt(px);
    vec2 drift = vec2(0.22, 0.04 * sin(px.x * 0.008 + cycle(20.0) * TAU)) + cur.ba * 0.9;
    vec4 adv = fieldOffset(px, -drift);
    vec4 bleed = 0.28 * (fieldOffset(px, vec2(1.0, 0.0)) + fieldOffset(px, vec2(-1.0, 0.0)))
               + 0.22 * (fieldOffset(px, vec2(0.0, 1.0)) + fieldOffset(px, vec2(0.0, -1.0)));
    vec4 st = mix(mix(cur, adv, 0.45), bleed, 0.22);
    float ink = st.r * 0.980;
    float leaf = st.g * 0.972;
    vec2 flow = st.ba * 0.955;

    // Bristle-like brush texture so ink trails read as organic calligraphy wash.
    float bristle = 0.35 + 0.95 * noise(px * vec2(0.025, 0.07) + orbit(20.0, 1.0));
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
            leaf = min(leaf + k * 0.22 * (0.4 + 0.6 * w.lift), 1.2);
            if (speed > 26.0) flow += normalize(w.velocity) * k * 0.22;
        }
        if (abs(w.impact) > 0.04 && abs(d) < 50.0) {
            float k = abs(w.impact) * exp(-abs(d) / 22.0) * w.alpha * bristle;
            leaf = min(leaf + k * 0.56, 1.2);
            ink = min(ink + k * 0.32, 1.4);
        }
    }

    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        if (e.z > 0.18) break;
        float d = impulseKinds[k] == CLOSE ? length(px - e.xy) - 24.0 : impulseDistance(px, k);
        if (abs(d) < 36.0) {
            float s = (1.0 - abs(d) / 36.0) * e.w * (1.0 - e.z / 0.18) * bristle;
            ink = min(ink + s * 0.38, 1.4);
            if (impulseKinds[k] == LAND || impulseKinds[k] == FOCUS) leaf = min(leaf + s * 0.40, 1.2);
        }
    }

    return vec4(clamp(ink, 0.0, 1.4), clamp(leaf, 0.0, 1.2), clamp(flow, vec2(-1.0), vec2(1.0)));
}

// Hokusai woodblock wave stratum:
//   x = body mask, y = scalloped foam crest, z = crisp sumi-ink contour outline, w = cel-banded woodblock shading.
vec4 woodblockWave(vec2 px, float baseY, float amp, float freq, float period, float phase, float liftBend) {
    vec2 uv = px / resolution;
    float t = cycle(period) * TAU;
    float x = uv.x * freq + t + phase;
    float swellH = baseY + amp * (sin(x) + 0.38 * sin(2.0 * x - 0.65) + 0.16 * sin(3.0 * x - 1.25)) + liftBend;
    float dist = uv.y - swellH;
    float aa = 0.0020 + spread * 0.0012;
    float body = smoothstep(-aa, aa, dist);
    // Scalloped woodblock foam fingers curling along the wave ridge.
    float claws = 0.006 + 0.009 * pow(0.5 + 0.5 * sin(uv.x * 52.0 + t * 2.0 + phase * 5.0), 1.6);
    float foam = smoothstep(-aa, aa, dist + claws) * (1.0 - smoothstep(0.0, claws * 1.25 + aa, dist));
    // Crisp dark sumi-ink contour line separating crest from sky and foam from body.
    float outline = exp(-abs(dist + claws) / (0.0022 + spread * 0.0008)) + exp(-abs(dist) / (0.0020 + spread * 0.0008)) * 0.7;
    // Stepped ukiyo-e flow bands inside the wave body (woodblock print striations).
    float flowLine = sin((dist * 58.0) + sin(uv.x * freq * 2.0 + t + phase) * 0.9);
    float band = smoothstep(-0.15, 0.15, flowLine);
    return vec4(body, foam, clamp(outline, 0.0, 1.0), band);
}

vec2 answers(vec2 px) {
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
            float f = d - age * 260.0;
            float g = (1.0 - smoothstep(0.0, 1.5, age)) * exp(-age * 1.3) * e.w;
            a.y += exp(-abs(f - 10.0) / 18.0) * 0.55 * g;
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
            wavePart += exp(-d / 55.0) * (0.018 + 0.014 * w.lift + 0.022 * w.impact) * w.alpha;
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
    vec2 farPx = px - parallax * 0.14;
    vec2 midPx = px - parallax * 0.34;
    vec2 nearPx = px - parallax * 0.56;

    // Indigo washi-paper sky with delicate horizontal laid-paper fibres and pale gold dusk band.
    float fibre = spread < 3.0 ? (noise(px * vec2(0.03, 0.24)) - 0.5) * 0.028 * (1.0 - smoothstep(1.0, 3.0, spread)) : 0.0;
    vec3 col = mix(LACQUER * 1.15, INDIGO * 1.25, smoothstep(0.0, 0.62, uv.y)) + fibre;
    // Soft ukiyo-e cloud mist bands drifting horizontally behind Mount Fuji.
    float cloudBand = smoothstep(0.45, 0.78, noise(vec2(farPx.x * 0.0022 - cycle(60.0) * 1.2, farPx.y * 0.014)))
                    * exp(-pow((uv.y - 0.44) / 0.14, 2.0));
    col = mix(col, mix(GOLD, FOAM_BLUE, 0.55) * 0.42, cloudBand * 0.40);

    // Pale washi moon and Mount Fuji silhouette on the far plane.
    vec2 farUv = farPx / resolution;
    vec2 moonPos = vec2(0.76, 0.21);
    float aspect = resolution.x / max(resolution.y, 1.0);
    float moonD = length((farUv - moonPos) * vec2(aspect, 1.0));
    float moon = 1.0 - smoothstep(0.056, 0.060 + spread * 0.002, moonD);
    col += GOLD * exp(-moonD / 0.20) * 0.11;
    col = mix(col, mix(GOLD, CARP, 0.22) * 0.94, moon * 0.88);

    float fx = abs(farUv.x - 0.50);
    float fujiY = 0.58 - 0.19 * exp(-pow(fx / 0.14, 1.45));
    if (farUv.y > fujiY && farUv.y < 0.63) {
        float snowCap = smoothstep(0.465, 0.415, farUv.y + 0.014 * sin(farUv.x * 110.0));
        vec3 fuji = mix(INDIGO * 0.78, mix(GOLD, FOAM_BLUE, 0.30) * 0.78, snowCap);
        float rimLine = exp(-abs(farUv.y - fujiY) / 0.0025);
        fuji = mix(fuji, LACQUER, rimLine * 0.55);
        col = mix(col, fuji, smoothstep(fujiY, fujiY + 0.003, farUv.y));
    }

    // Three parallaxed Hokusai woodblock ocean strata with crisp sumi ink outlines.
    float voiceSwell = 1.0 + voice * 0.45;
    float foamMask = 0.0;

    vec4 w1 = woodblockWave(farPx, 0.60, 0.028 * voiceSwell, 5.5, 24.0, 0.4, wavePart * 0.5);
    vec3 c1 = mix(PRUSSIAN * 0.84, WAVE * 0.96, w1.w * 0.55);
    col = mix(col, c1, w1.x);
    col = mix(col, mix(FOAM_BLUE, GOLD, 0.35), w1.y * 0.75);
    col = mix(col, LACQUER, w1.z * 0.55);
    foamMask = max(foamMask, w1.y * 0.65);

    vec4 w2 = woodblockWave(midPx + sim.ba * 16.0, 0.72, 0.042 * voiceSwell, 4.2, 16.0, 2.1, wavePart);
    vec3 c2 = mix(INDIGO * 1.05, PRUSSIAN * 1.22, w2.w * 0.60);
    col = mix(col, c2, w2.x);
    col = mix(col, mix(FOAM_BLUE, GOLD, 0.48), w2.y * 0.85);
    col = mix(col, LACQUER, w2.z * 0.65);
    foamMask = max(foamMask, w2.y * 0.85);

    vec4 w3 = woodblockWave(nearPx + sim.ba * 24.0, 0.85, 0.050 * voiceSwell, 3.1, 12.0, 4.0, wavePart * 1.3);
    vec3 c3 = mix(LACQUER * 1.35, WAVE * 1.02, w3.w * 0.62);
    col = mix(col, c3, w3.x);
    col = mix(col, mix(GOLD, FOAM_BLUE, 0.30), w3.y * 0.92);
    col = mix(col, LACQUER, w3.z * 0.72);
    foamMask = max(foamMask, w3.y);

    // Feathery persistent sumi-e ink strokes and gold-leaf flecks from stepField().
    float paperGrain = 0.45 + 0.75 * noise(px * vec2(0.03, 0.09));
    col = mix(col, mix(WAVE, FOAM_BLUE, 0.55), clamp(sim.r * 0.30 * paperGrain, 0.0, 0.42));
    col += mix(GOLD, CARP, 0.45) * sim.g * paperGrain * (spread > 0.0 ? 0.14 : 0.36);

    vec2 a = impulseCount > 0 ? answers(px) : vec2(0.0);

    if (nearest > -1.0) {
        vec3 world = col;
        float sweep = dot(uv, vec2(0.86, 0.5)) - (cycle(20.0) * 2.0 - 0.45);
        float gleam = exp(-sweep * sweep * 60.0) * 0.18 + exp(-max(nearest, 0.0) / 40.0) * 0.22 + voice * 0.14;
        world = mix(world, GOLD, foamMask * gleam);

        world *= 1.0 - near * 0.12;
        world = mix(world, LACQUER, shadow * 0.55);
        world = mix(world, GOLD, lifted * 0.04);

        float fd = focusAlpha > 0.0 ? rectDistance(px, focused, focusRounding) : FAR;
        if (fd > -1.0 && fd < 50.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.4) : 0.0;
            world = mix(world, GOLD, exp(-max(fd, 0.0) / 14.0) * (0.18 + 0.16 * flare + 0.10 * voice) * focusAlpha);
        }

        float clear = smoothstep(4.0, 14.0, nearest);
        world = mix(world, CARP, min(a.y, 1.0) * 0.55 * clear);
        world = mix(world, FOAM_BLUE, min(a.x, 1.0) * 0.60 * clear);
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
        col = mix(col, GOLD, (0.04 * glassStreak(px, r) + 0.03 * top) * o.alpha * inside);
    }

    float below;
    if (atBar(px, below)) {
        col = mix(col, LACQUER, 0.4 * step(below, 0.0));
        col = mix(col, WAVE, (1.0 - smoothstep(0.3, 1.1, abs(below))) * 0.8);
        col = mix(col, GOLD, (1.0 - smoothstep(0.3, 1.0, abs(below + 2.0))) * 0.12);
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
    vec3 bent = mix(outside, INDIGO, 0.25);
    vec3 tint = focus ? mix(GOLD, CARP, 0.2 * (1.0 - gleam)) : mix(HAIRLINE, WAVE * 1.6, 0.3 * gleam);
    float line = focus
        ? (1.0 - smoothstep(0.5, 1.5, abs(d - 0.7))) * 0.95
        : (1.0 - smoothstep(0.35, 1.1, abs(d - 0.5))) * 0.80;
    float glint = line * gleam * (0.18 + 0.22 * surge);
    float halo = focus ? exp(-max(d, 0.0) / 7.0) * step(0.0, d) * (0.14 + 0.16 * flare + 0.14 * w.lift + 0.20 * surge) : surge * exp(-max(d, 0.0) / 7.0) * step(0.0, d) * 0.20;

    float a = clamp(max(max(edge * 0.6, line), halo), 0.0, 1.0);
    vec3 col = bent * edge * 0.6 * (1.0 - line) + tint * line + GOLD * glint + GOLD * halo;
    return vec4(min(col, vec3(a)), a);
}
