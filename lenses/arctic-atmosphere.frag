// omarchy-cinema contract 18
// Arctic Atmosphere (lens, from Nord): the wallpaper Omarchy shows, seen
// through a living arctic lens. The photograph itself is never redrawn and
// never smeared: every crag, ring, star and blind stays the pixel it was.
// What lives is the air in front of it, read from the picture's own light.
// Where it is luminous sky, slow translucent mist veils drift in two layers
// and cold shafts slant down from the upper left; deep darks (a black moon,
// black sand, a shadowed room) hold pitch obsidian, and the bright air
// hugging them breathes. Its own stars and ring dust twinkle where they are,
// and a few catch ice-cyan glints. Low, level, mid-light bands read as water
// and ripple, damped with distance. The air is real (stepField()): a dragged
// window swirls and parts the mist into eddies off its trailing corners, a
// landed one sends a calm ice-cyan frost wave out that bends the mist and
// lights the edges it crosses. Behind the glass the scene stills and rolls
// off under the 4.5:1 hold, in polar ice (specs/depth.md).

const vec3 LUMA    = vec3(0.2126, 0.7152, 0.0722);
#define POLAR   background                     // the theme's background: nord's #2e3440
const vec3 ARCTIC  = vec3(0.051, 0.067, 0.102); // #0d111a
const vec3 GLACIER = vec3(0.369, 0.506, 0.675); // #5e81ac
#define FROST   accent                         // the theme's accent: nord's #88c0d0
const vec3 MINT    = vec3(0.561, 0.737, 0.733); // #8fbcbb
const vec3 VIOLET  = vec3(0.706, 0.557, 0.678); // #b48ead
const vec3 SNOW    = vec3(0.925, 0.937, 0.957); // #eceff4
const vec3 CYAN_L  = vec3(0.30, 0.74, 0.94);
const vec3 VIOLET_L = vec3(0.62, 0.38, 0.86);
const vec3 MIST    = vec3(0.80, 0.87, 0.93);
// The cold light comes from the upper left, as in the black moon's sky.
const vec2 LIGHT   = vec2(-0.42, -0.91);

// The scene's light under the glass (sRGB luma): its own up to KNEE,
// rolling off toward CEILING, so muted #aeb7c9 holds 4.5:1 over 0.44 of it.
const float CEILING = 0.36;
const float KNEE    = 0.20;
vec3 underGlass(vec3 c) {
    float luma = dot(c, LUMA), over = max(luma - KNEE, 0.0);
    float held = luma - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    float fold = 1.0 - held / max(luma, 1e-4);
    vec3 ice = mix(GLACIER, FROST, 0.4);
    return mix(c * (1.0 - fold), ice * (held / dot(ice, LUMA)), 0.25 * fold);
}

bool hasPhoto() {
    return wallpaperSize.x > 0.0 && wallpaperSize.y > 0.0;
}

// With no wallpaper: deep Nordic slate, a polar night lifting to dusk over
// the horizon.
vec3 slate(vec2 px) {
    vec2 uv = px / resolution;
    float n = noise(px * 0.0016 + orbit(60.0, 0.4)) * 0.6 + noise(px * 0.004 + 3.7) * 0.4;
    float lift = clamp(0.25 + 0.6 * uv.y - 0.25 * abs(uv.x - 0.5) + (n - 0.5) * 0.25, 0.0, 1.0);
    return mix(ARCTIC, POLAR * 1.15, lift * lift);
}

// The photograph at px as wallpaperAt() places it, at mip `lod`.
vec3 photoLod(vec2 px, float lod) {
    if (!hasPhoto()) return slate(px);
    float scale = max(resolution.x / wallpaperSize.x, resolution.y / wallpaperSize.y);
    vec2 drawn = wallpaperSize * scale;
    vec2 uv = (px + (drawn - resolution) * 0.5) / drawn;
    return textureLod(wallpaper, clamp(uv, vec2(0.001), vec2(0.999)), lod).rgb;
}

// The photograph at px at its sharpest: as wallpaperAt() reads it, its mip
// level biased a third of a level finer, so the grain and the stars stay crisp
// where the screen draws it smaller than its pixels.
vec3 photoAt(vec2 px) {
    if (!hasPhoto()) return slate(px);
    float scale = max(resolution.x / wallpaperSize.x, resolution.y / wallpaperSize.y);
    vec2 drawn = wallpaperSize * scale;
    vec2 uv = (px + (drawn - resolution) * 0.5) / drawn;
    return texture(wallpaper, clamp(uv, vec2(0.001), vec2(0.999)), -0.3).rgb;
}

// Where the photograph is read for px: zoomed 2% so it can lean, breathing
// half a percent every 30 s, leaning away from the focused window.
vec2 recessed(vec2 px) {
    vec2 c = resolution * 0.5;
    float zoom = 1.02 + 0.005 * sin(cycle(30.0) * TAU);
    vec2 lean = (c - focused.xy - focused.zw * 0.5) * 0.01 * focusAlpha;
    return c + (px - c) / zoom + lean;
}

// The polar air (RGBA16F at 1/4 res): rg how fast it moves (px a second),
// ba how far the mist has been pushed (px), drifting back.
vec4 stepField(vec2 px) {
    vec2 texel = resolution / max(fieldSize, vec2(1.0));
    vec4 cur = fieldAt(px);
    vec4 from = fieldOffset(px, -cur.rg * dt / texel);
    vec4 around = 0.25 * (fieldOffset(px, vec2(1.0, 0.0)) + fieldOffset(px, vec2(-1.0, 0.0))
                        + fieldOffset(px, vec2(0.0, 1.0)) + fieldOffset(px, vec2(0.0, -1.0)));
    vec4 st = mix(from, around, 0.12);
    vec2 v = st.rg * (1.0 - dt / 0.9);
    vec2 push = st.ba;

    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        float speed = length(w.velocity);
        vec2 c = w.rect.xy + w.rect.zw * 0.5;
        if (speed > 20.0 && w.d > -4.0) {
            // The air it drags behind it, along where it was in the last 0.25 s.
            vec2 ab = -w.velocity * 0.25;
            float t = clamp(dot(px - c, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
            float dd = max(rectDistance(px - ab * t, w.rect, w.rounding), 0.0);
            float drag = exp(-dd / 40.0) * (1.0 - 0.6 * t) * w.alpha;
            v += (w.velocity * 0.5 - v) * min(drag * dt * 8.0, 1.0);
            // Counter-rotating frost-vapour eddies off its two trailing corners.
            vec2 dir = w.velocity / speed;
            for (int k = 0; k < 4; k++) {
                vec2 corner = w.rect.xy + w.rect.zw * vec2(float(k & 1), float(k >> 1));
                vec2 out_ = corner - c;
                float trailing = max(-dot(normalize(out_), dir), 0.0);
                vec2 r = px - corner;
                float dist = length(r);
                float spin = sign(dir.x * out_.y - dir.y * out_.x);
                vec2 swirl = vec2(-r.y, r.x) / max(dist, 1.0) * spin * min(speed, 1600.0) * 0.6;
                v += swirl * trailing * exp(-dist / 80.0) * smoothstep(0.0, 18.0, dist) * dt * 7.0 * w.alpha;
            }
        }
        // A resizing window's moving edges push the mist before them.
        if (dot(abs(w.sizeVelocity), vec2(1.0)) > 20.0 && w.d > -4.0) {
            vec2 n = edgeNormal(px, w.rect, w.rounding);
            vec2 moving = w.sizeVelocity * step(0.5, n);
            v += n * dot(n, moving) * exp(-max(w.d, 0.0) / 30.0) * dt * 6.0;
        }
    }
    // A landing window breathes the air out; a closing one draws it in.
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        if (e.z > 0.4) break;
        int kind = impulseKinds[k];
        if (kind != LAND && kind != CLOSE && kind != OPEN) continue;
        float d = max(impulseDistance(px, k), 0.0);
        vec4 r = impulseRect(k);
        vec2 n = normalize(px - r.xy - r.zw * 0.5 + 1e-3);
        float pulse = exp(-e.z * 10.0) * e.w;
        float sgn = kind == CLOSE ? -0.6 : (kind == OPEN ? 0.5 : 1.0);
        v += n * sgn * 4200.0 * pulse * exp(-d / 120.0) * dt;
    }
    push += v * dt * 0.35;
    push *= 1.0 - dt / 1.4;
    v /= max(1.0, length(v) / 1600.0);
    push /= max(1.0, length(push) / 40.0);
    return vec4(v, push);
}

// The air at px, its quarter-res texels smoothed into each other.
vec4 fieldSmooth(vec2 px) {
    if (fieldSize.x <= 0.0) return vec4(0.0);
    vec4 f = fieldAt(px);
    if (dot(abs(f), vec4(1.0)) < 0.02) return f;
    return 0.25 * (fieldOffset(px, vec2(0.7, 0.7)) + fieldOffset(px, vec2(-0.7, 0.7))
                 + fieldOffset(px, vec2(0.7, -0.7)) + fieldOffset(px, vec2(-0.7, -0.7)));
}

// A mist veil at p: long silky wisps stretched level, warped by a slower
// field so they curl as they drift, 0 to 1.
float veil(vec2 p, float drift, float seed) {
    vec2 q = p * vec2(0.0009, 0.0026) + vec2(drift, seed);
    vec2 warp = vec2(noise(q * 0.6 + orbit(60.0, 0.5) + seed), noise(q * 0.6 - orbit(60.0, 0.5) + 4.1 + seed)) - 0.5;
    q += warp * 1.4;
    float n = noise(q) * 0.62 + noise(q * 2.3 + 1.7) * 0.28 + noise(q * 5.1 + 3.3) * 0.10;
    return smoothstep(0.42, 0.82, n);
}

// Backlit ice-haze shafts falling from the upper left: how bright at px.
float shafts(vec2 px) {
    vec2 src = vec2(-resolution.x * 0.15, -resolution.y * 0.3) + orbit(120.0, resolution.x * 0.04);
    vec2 dir = normalize(vec2(1.0, 0.55));
    vec2 p = px - src;
    float a = dot(p, vec2(-dir.y, dir.x)) / resolution.x;
    float s = noise(vec2(a * 11.0, 0.0) + orbit(120.0, 0.8)) * 0.7 + noise(vec2(a * 29.0, 5.0) - orbit(60.0, 0.5)) * 0.3;
    float along = max(dot(p, dir), 0.0) / resolution.x;
    return smoothstep(0.5, 0.9, s) * exp(-along * 0.9);
}

// What happened lately, answered at px: light, and the frost wave's front
// (ring strength) and its outward direction.
vec3 answers(vec2 px, out float wave, out vec2 waveDir) {
    vec3 light = vec3(0.0);
    wave = 0.0;
    waveDir = vec2(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 2.6) break;
        if (kind == CLOSE) {
            if (age < 1.4) light += FROST * glowLine(closingFront(px, e), 1.5) * 0.45 * swell(age, 0.1, 1.2);
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0) continue;
        if (kind == LAND) {
            // A calm frost wave at 560 px a second, its harmonic trailing at
            // two thirds the speed.
            float fade = (1.0 - smoothstep(0.4, 2.6, age)) * e.w;
            float f1 = (d - age * 560.0) / (34.0 + age * 46.0);
            float f2 = (d - age * 373.0) / (28.0 + age * 36.0);
            float ring = exp(-f1 * f1) + 0.45 * exp(-f2 * f2);
            wave += ring * fade;
            vec4 r = impulseRect(k);
            waveDir += normalize(px - r.xy - r.zw * 0.5 + 1e-3) * ring * fade;
            light += FROST * exp(-d / (14.0 + age * 36.0)) * 0.2 * (1.0 - smoothstep(0.0, 1.0, age)) * e.w;
        } else if (age > 1.4) {
            continue;
        } else if (kind == OPEN) {
            light += mix(FROST, SNOW, 0.4) * glowLine(openingFront(d, min(age, 0.7)), 1.5) * 0.6 * swell(age, 0.1, 0.7);
        } else if (kind == FOCUS) {
            light += FROST * 0.45 * focusWarmth(d, e);
        }
    }
    return light;
}

// The photograph seen through the living air at px, with nothing in front
// of it: its colour, and how stirred the air is there.
vec3 scene(vec2 px, float calm, float wave, vec2 waveDir, out float stirred) {
    vec4 f = fieldSmooth(px);
    stirred = smoothstep(1.0, 16.0, length(f.ba)) + smoothstep(60.0, 700.0, length(f.rg));
    // The photograph never moves with the air: only the mist does.
    vec2 q0 = recessed(px);

    if (spread > 0.0) {
        float lod = log2(max(spread * max(wallpaperSize.x / resolution.x, wallpaperSize.y / resolution.y), 1.0));
        return photoLod(q0, lod);
    }
    if (calm <= 0.0) return photoAt(q0);

    // What kind of place this is, from the photograph read broad: the
    // luminous air, the deep darks, which way its edges run.
    const float H = 6.0;
    vec3 cr = photoLod(q0 + vec2(H, 0.0), 3.0), cl = photoLod(q0 - vec2(H, 0.0), 3.0);
    vec3 cd = photoLod(q0 + vec2(0.0, H), 3.0), cu = photoLod(q0 - vec2(0.0, H), 3.0);
    vec3 blur = 0.25 * (cr + cl + cd + cu);
    vec2 g = vec2(dot(cr - cl, LUMA), dot(cd - cu, LUMA));
    vec3 broad = photoLod(q0, 6.0);
    float by = dot(broad, LUMA);
    float bsat = max(broad.r, max(broad.g, broad.b)) - min(broad.r, min(broad.g, broad.b));
    float v = px.y / resolution.y;

    // Water: low, mid-light, cool, and level read broad (a mountain's
    // foot slopes, a shore's bands run flat), or smooth.
    float water = smoothstep(0.7, 0.82, v) * smoothstep(0.22, 0.3, dot(blur, LUMA)) * (1.0 - smoothstep(0.12, 0.22, bsat));
    if (water > 0.01) {
        const float B = 40.0;
        vec2 gb = vec2(dot(photoLod(q0 + vec2(B, 0.0), 5.0) - photoLod(q0 - vec2(B, 0.0), 5.0), LUMA),
                       dot(photoLod(q0 + vec2(0.0, B), 5.0) - photoLod(q0 - vec2(0.0, B), 5.0), LUMA));
        float strong = smoothstep(0.01, 0.04, length(gb));
        water *= mix(1.0, smoothstep(1.2, 3.0, abs(gb.y) / max(abs(gb.x), 1e-3)), strong);
    }
    vec2 q = q0;
    if (water > 0.01) {
        // Perspective: the nearer (lower) the water, the longer and wider
        // its ripples.
        float near = smoothstep(0.6, 1.0, v);
        float k = mix(0.32, 0.12, near);
        float amp = mix(0.4, 1.3, near) * water * calm;
        q.x += amp * sin(q0.y * k - cycle(5.0) * TAU + noise(q0 * vec2(0.008, 0.04)) * 6.0);
        q.y += amp * 0.35 * sin(q0.y * k * 1.7 + q0.x * 0.012 - cycle(4.0) * TAU);
    }

    vec3 c0 = photoAt(q);
    float l0 = dot(c0, LUMA);
    float lb = dot(blur, LUMA);
    vec3 col = c0;

    // Obsidian: the deep darks are held as they are, mist and all.
    float obsidian = 1.0 - smoothstep(0.08, 0.17, min(l0, lb + 0.04));
    // The luminous air the mist lives in, upper and middle.
    float air = smoothstep(0.22, 0.46, mix(lb, by, 0.5)) * (1.0 - smoothstep(0.62, 0.92, v)) * (1.0 - obsidian);
    // The bright air hugging a broad dark mass: the moon's halo, a lit
    // ridge line, the glow inside a dark window frame.
    float halo = (1.0 - smoothstep(0.12, 0.42, by)) * smoothstep(0.26, 0.46, lb) * (1.0 - obsidian);

    // Mist, two veils drifting right at different speeds for depth, swirled
    // and parted by the air the windows stir, bent by the frost wave.
    // Frost vapour: where the air runs fast, the near veil streams silky
    // and bright along it.
    float running = smoothstep(80.0, 700.0, length(f.rg)) * (1.0 - obsidian);
    float mist = 0.0, vapour = 0.0, shaft = 0.0;
    if (air > 0.004 || running > 0.004) {
        vec2 mp = px - f.ba * 3.0 - waveDir * 14.0;
        float far = veil(mp * 0.7, cycle(120.0) * 2.0, 0.0);
        float nearV = veil(mp + vec2(0.0, 40.0 * sin(cycle(60.0) * TAU)), cycle(60.0) * 2.0, 11.0);
        float parted = 1.0 - 0.75 * smoothstep(0.2, 1.0, stirred);
        mist = (0.55 * far + 0.45 * nearV) * air * parted;
        vapour = running * (0.35 + 0.65 * nearV) * (0.2 + 0.8 * air);
        shaft = shafts(px) * air;
    }
    // Ice haze breathes over the halo every 12 s.
    float breath = 0.5 + 0.5 * sin(cycle(12.0) * TAU);

    vec3 lit = vec3(0.0);
    lit += MIST * mist * 0.16 + mix(MIST, FROST, 0.35) * vapour * 0.32;
    lit += mix(MIST, FROST, 0.3) * shaft * 0.07;
    lit += mix(FROST, SNOW, 0.5) * halo * (0.025 + 0.05 * breath);
    // Mist veils lift the darks under them a little more than the lights.
    col = mix(col, MIST * max(lb, 0.3) * 1.1, mist * 0.18);

    // The photograph's own fine lights (stars, ring dust, foam): each
    // twinkles where it is, its pixels unmoved.
    // Only points far brighter than all round them (not the grain, not
    // the snow) count, and a third of them twinkle at a time.
    vec3 fine = c0 - blur;
    float spark = smoothstep(0.14, 0.32, dot(fine, LUMA)) * smoothstep(0.45, 0.7, l0);
    vec2 cell = floor(q / 4.0);
    float seed = hash(cell);
    float tw = smoothstep(0.4, 1.0, sin(cycle(4.0) * TAU * (0.5 + seed) + seed * 40.0)) - 0.2;
    col += max(fine, 0.0) * spark * (0.5 * tw + 0.25 * stirred + 1.2 * wave);

    // Ice-crystal glints: rare four-point stars on the brightest fine lights,
    // cyan to snow.
    vec2 gp = q / 46.0;
    vec2 gc = floor(gp);
    float gs = hash(gc + 17.0);
    vec2 gd = (fract(gp) - 0.5) * 46.0;
    float pulse = max(sin(cycle(4.0) * TAU + gs * 50.0), 0.0);
    float star = exp(-abs(gd.x) * 0.9) * exp(-abs(gd.y) * 0.18) + exp(-abs(gd.y) * 0.9) * exp(-abs(gd.x) * 0.18);
    float glint = step(0.9, gs) * star * pulse * pulse * spark;
    lit += mix(FROST, SNOW, fract(gs * 13.0)) * glint * (0.5 + 1.5 * wave);

    // Water: glints dancing on bright ripples, cold.
    vec2 wp = q * vec2(0.2, 0.55) + vec2(cycle(6.0) * 12.0, 0.0);
    vec2 wc = floor(wp);
    float ws = hash(wc);
    float wt = max(sin(cycle(2.0) * TAU + ws * 40.0), 0.0);
    float wg = step(0.82, ws) * exp(-length(fract(wp) - 0.5) * 7.0) * wt * wt;
    lit += mix(FROST, SNOW, 0.5) * wg * water * smoothstep(0.0, 0.1, l0 - lb + 0.04) * 0.5;

    // The frost wave catches the edges it crosses.
    lit += mix(FROST, SNOW, 0.35) * wave * (0.06 * air + 0.5 * spark * dot(max(fine, 0.0), LUMA) + 0.05);

    return col + lit * calm;
}

vec4 backdrop(vec2 px) {
    // One pass over the windows: the glass px is behind, their cool glacial
    // shadows cast away from the light, and the frost vapour a moving window
    // trails.
    Seen seen = UNSEEN;
    float shadow = 0.0, focusRounding = 0.0;
    vec3 light = vec3(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        shadow = max(shadow, windowShadow(px, w, -LIGHT, 12.0 + 22.0 * w.lift, 20.0 + 26.0 * w.lift));
        if (w.i == focusedIndex) focusRounding = w.rounding;
        float speed = length(w.velocity);
        if (speed > 40.0 && w.d > 0.0) {
            float s = wakeStrength(w, 1400.0);
            vec2 c = w.rect.xy + w.rect.zw * 0.5;
            vec2 ab = -w.velocity * 0.3;
            float t = clamp(dot(px - c, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
            float dd = max(rectDistance(px - ab * t, w.rect, w.rounding), 0.0);
            light += mix(SNOW, FROST, t) * exp(-dd / 16.0) * (1.0 - t) * 0.12 * s;
        }
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    float calm = 1.0 - inside;

    float wave;
    vec2 waveDir;
    vec3 answered = answers(px, wave, waveDir);
    float stirred;
    vec3 col = scene(px, calm, wave, waveDir, stirred);

    vec2 c = px / resolution - 0.5;
    col *= mix(vec3(1.0), vec3(0.50, 0.58, 0.72), shadow) * (1.0 - 0.12 * dot(c, c));
    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
        float out_ = step(0.0, fd);
        light += mix(FROST, MINT, 0.3) * exp(-max(fd, 0.0) / 22.0) * out_ * (0.16 + 0.4 * flare + 0.12 * voice) * focusAlpha;
    }
    light += answered * mix(1.0, 0.6, inside);
    float below;
    if (reserved.x > 0.5 && atBar(px, below)) light += FROST * glowLine(abs(below), 1.0, vec2(0.15, 4.0)) * 0.05;

    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += SNOW * 0.04 * glassStreak(px, o.rect) * o.alpha;
    }

    col += (1.0 - col) * (1.0 - exp(-light));
    return vec4(mix(col, underGlass(col), spread > 0.0 ? 1.0 : inside), 1.0);
}

// How bright the ice bevel's catchlight is `d` px from a window's edge: a
// fine rim just outside and a lip just inside, both brightest facing the
// light.
float bevel(float d, float lit, bool focus) {
    float rim = clamp(1.0 - abs(d - 0.5) / 1.0, 0.0, 1.0);
    float lip = clamp(1.0 - abs(d + 1.2) / 0.8, 0.0, 1.0);
    return min(rim * (0.35 + 0.55 * lit) * (focus ? 1.0 : 0.6) + lip * (0.15 + 0.85 * lit), 1.0);
}

// Each window's edge: carved polar ice. Its thin side shows the scene bent
// through and, on the focused one, split cyan and violet; a frost-white
// catchlight along the edges facing the light, cyan breaking out past it
// and violet folding in under it, and on the focused one a frost ring.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 32.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float flare = windowFlare(w.i, 0.6);
    float surge = clamp(abs(w.impact), 0.0, 1.0);
    float lit = max(dot(n, LIGHT), 0.0);
    lit *= lit;

    float side = glassSide(d, 6.0);
    vec3 bent = vec3(0.0);
    if (side > 0.0) {
        float split = focus ? 1.0 : 0.35;
        bent = vec3(worldAt(px - n * (7.0 + 8.0 * split)).r, worldAt(px - n * 10.0).g, worldAt(px - n * (13.0 - 5.0 * split)).b);
        bent = clamp(bent + (bent - dot(bent, LUMA)) * 0.5 * split, 0.0, 1.0) * 1.2;
        bent = mix(bent, SNOW, 0.08 + 0.22 * lit);
    }

    float fan = (focus ? 0.12 + 0.28 * lit * focusAlpha : 0.05) * (1.0 + 0.5 * surge);
    float core = bevel(d, lit, focus);
    float inner = max(bevel(d + fan, lit, focus) - core, 0.0), outer = max(bevel(d - fan, lit, focus) - core, 0.0);
    float spec = min((core + inner + outer) * (1.0 + 0.6 * surge), 1.0);

    float run = 0.5 + 0.5 * sin(around(px, w.rect) * TAU * 2.0 - cycle(20.0) * TAU);
    vec3 iris = mix(mix(FROST, CYAN_L, run), VIOLET, 0.25 * (1.0 - run) * (1.0 - lit));
    float ring = focus ? clamp(1.0 - abs(d - 2.6) / 1.1, 0.0, 1.0) * (0.70 + 0.30 * flare) * focusAlpha : 0.0;
    float aura = focus ? step(1.5, d) * (0.18 + 0.30 * flare + 0.2 * surge) * exp(-(d - 1.5) / 7.0) * focusAlpha : surge * 0.25 * exp(-max(d, 0.0) / 8.0);

    float a = side * 0.85;
    vec3 col = bent * a;
    col = col * (1.0 - aura) + iris * aura;
    a = a + aura * (1.0 - a);
    col = col * (1.0 - ring) + iris * ring;
    a = a + ring * (1.0 - a);
    vec3 shine = mix(mix(FROST, SNOW, 0.5), SNOW, lit);
    col = col * (1.0 - spec) + (shine * core + CYAN_L * outer + VIOLET_L * inner) * (spec / max(core + inner + outer, 1e-4));
    a = a + spec * (1.0 - a);
    return vec4(min(col, vec3(a)), a);
}
