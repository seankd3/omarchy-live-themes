// omarchy-cinema contract 18
// Oil Brushstrokes (lens, from Gruvbox): the wallpaper Omarchy shows,
// repainted live in oil. Whatever painting it is, each point reads which way
// the painting's own edges run there (a structure tensor of its light) and
// lays thick bristled strokes along them: round a figure's dress, down the
// reeds, flat across water, curling with the clouds. The strokes smear the
// painting only along its edges and only where it is broad, so faces and
// figures stay crisp. A low golden sun from the top left rakes their impasto,
// catching cream and gold on the ridges as it wanders. Foliage sways in
// gusts, water ripples and glints, clouds drift, shafts of light carry dust.
// The paint is wet: a dragged window stirs it into eddies off its trailing
// corners and the paint springs back (stepField()); a landed window sends a
// breeze and a ripple of sheen across the canvas. Behind the glass the
// painting stills and rolls off under the 4.5:1 hold, in its own warm colours
// (specs/depth.md).

const vec3 CREAM = vec3(0.922, 0.859, 0.698);   // #ebdbb2
#define GOLD accent                               // the theme's accent: gruvbox's #d8a657
const vec3 SUNGOLD = vec3(0.980, 0.741, 0.184); // #fabd2f
const vec3 ORANGE = vec3(0.906, 0.541, 0.306);  // #e78a4e
const vec3 UMBER = vec3(0.24, 0.16, 0.10);
#define AMBER mix(GOLD, ORANGE, 0.3)
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
// The painting's light under the glass (sRGB luma): its own up to KNEE,
// rolling off toward CEILING, under the most a pane of glass = 0.52 over
// lighter_background (#32302f) shows with muted #bdae93 at 4.5:1 on it
// (0.346), less a margin for the frost's dither.
const float KNEE = 0.2, CEILING = 0.31;
// The brush: dabs on a STROKE px grid in the painting's own space.
const float STROKE = 26.0;

vec3 underGlass(vec3 c) {
    float y = dot(c, LUMA);
    float held = y < KNEE ? y : KNEE + (CEILING - KNEE) * (1.0 - exp((KNEE - y) / (CEILING - KNEE)));
    return mix(c, AMBER * y / dot(AMBER, LUMA), 0.2) * held / max(y, 1e-4);
}

// With no wallpaper: a warm oil glaze, umber pooling to amber light.
vec3 glaze(vec2 px) {
    vec2 uv = px / resolution;
    vec2 p = px * 0.0022;
    float n = noise(p) * 0.6 + noise(p * 2.3 + 5.1) * 0.4;
    float lit = clamp(1.05 - 0.75 * uv.y - 0.35 * uv.x + (n - 0.5) * 0.5, 0.0, 1.0);
    return mix(vec3(0.13, 0.09, 0.06), vec3(0.62, 0.45, 0.22), lit * lit);
}

bool hasPainting() {
    return wallpaperSize.x > 0.0 && wallpaperSize.y > 0.0;
}

// The painting at px as wallpaperAt() places it, at mip `lod`.
vec3 paintLod(vec2 px, float lod) {
    if (!hasPainting()) return glaze(px);
    float scale = max(resolution.x / wallpaperSize.x, resolution.y / wallpaperSize.y);
    vec2 drawn = wallpaperSize * scale;
    vec2 uv = (px + (drawn - resolution) * 0.5) / drawn;
    return textureLod(wallpaper, clamp(uv, vec2(0.001), vec2(0.999)), lod).rgb;
}

vec3 paintAt(vec2 px) {
    return hasPainting() ? wallpaperAt(px) : glaze(px);
}

// Where the painting is read for px: zoomed 3% so it can move, breathing
// 0.8% every 30 s, leaning away from the focused window.
vec2 recessed(vec2 px) {
    vec2 c = resolution * 0.5;
    float zoom = 1.03 + 0.008 * sin(cycle(30.0) * TAU);
    vec2 lean = (c - focused.xy - focused.zw * 0.5) * 0.012 * focusAlpha;
    return c + (px - c) / zoom + lean;
}

vec2 sunAt() {
    return vec2(resolution.x * 0.1, -resolution.y * 0.25) + orbit(120.0, resolution.x * 0.05);
}

// The sun's broad beam slanting down and right, and the shafts in it.
float beam(vec2 px) {
    vec2 dir = normalize(vec2(1.0, 0.8));
    vec2 p = px - sunAt();
    float along = dot(p, dir);
    float across = dot(p, vec2(-dir.y, dir.x)) / (resolution.x * (0.12 + 0.1 * along / resolution.x));
    return exp(-across * across) * exp(-max(along, 0.0) / (resolution.x * 1.2)) * step(0.0, along);
}

float shafts(vec2 px) {
    vec2 dir = normalize(vec2(1.0, 0.8));
    float a = dot(px - sunAt(), vec2(-dir.y, dir.x)) / resolution.x;
    float s = noise(vec2(a * 9.0, 0.0) + orbit(120.0, 0.9)) * 0.7 + noise(vec2(a * 23.0, 3.0) - orbit(60.0, 0.6)) * 0.3;
    return smoothstep(0.45, 0.85, s);
}

// Dust motes: 54 px cells drifting two right and one down a minute.
float motes(vec2 px) {
    vec2 p = px - vec2(cycle(60.0) * 108.0, cycle(60.0) * 54.0) + vec2(sin(px.y * 0.013 + cycle(20.0) * TAU), cos(px.x * 0.011 + cycle(30.0) * TAU)) * 10.0;
    vec2 cell = floor(p / 54.0);
    float seed = hash(cell);
    vec2 at = (cell + 0.2 + 0.6 * vec2(hash(cell + 3.1), hash(cell + 7.7))) * 54.0;
    float shimmer = 0.5 + 0.5 * sin(cycle(8.0) * TAU + seed * 40.0);
    return step(0.86, seed) * exp(-length(p - at) / (1.0 + spread)) * shimmer / (1.0 + 0.5 * spread);
}

// The wet paint and the air over it (RGBA16F at 1/4 res): rg how fast it
// moves (px a second), ba how far it has been pushed (px), springing back.
vec4 stepField(vec2 px) {
    vec2 texel = resolution / max(fieldSize, vec2(1.0));
    vec4 cur = fieldAt(px);
    vec4 from = fieldOffset(px, -cur.rg * dt / texel);
    vec4 around = 0.25 * (fieldOffset(px, vec2(1.0, 0.0)) + fieldOffset(px, vec2(-1.0, 0.0))
                        + fieldOffset(px, vec2(0.0, 1.0)) + fieldOffset(px, vec2(0.0, -1.0)));
    vec4 st = mix(from, around, 0.1);
    vec2 v = st.rg * (1.0 - dt / 0.7);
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
            float drag = exp(-dd / 34.0) * (1.0 - 0.6 * t) * w.alpha;
            v += (w.velocity * 0.55 - v) * min(drag * dt * 9.0, 1.0);
            // Counter-rotating eddies shed off its two trailing corners.
            vec2 dir = w.velocity / speed;
            for (int k = 0; k < 4; k++) {
                vec2 corner = w.rect.xy + w.rect.zw * vec2(float(k & 1), float(k >> 1));
                vec2 out_ = corner - c;
                float trailing = max(-dot(normalize(out_), dir), 0.0);
                vec2 r = px - corner;
                float dist = length(r);
                float spin = sign(dir.x * out_.y - dir.y * out_.x);
                vec2 swirl = vec2(-r.y, r.x) / max(dist, 1.0) * spin * min(speed, 1600.0) * 0.6;
                v += swirl * trailing * exp(-dist / 70.0) * smoothstep(0.0, 18.0, dist) * dt * 7.0 * w.alpha;
            }
        }
        // A resizing window's moving edges push the paint before them.
        if (dot(abs(w.sizeVelocity), vec2(1.0)) > 20.0 && w.d > -4.0) {
            vec2 n = edgeNormal(px, w.rect, w.rounding);
            vec2 moving = w.sizeVelocity * step(0.5, n);
            v += n * dot(n, moving) * exp(-max(w.d, 0.0) / 30.0) * dt * 6.0;
        }
    }
    // A landing window breathes out a breeze; a closing one draws the air in.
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
        v += n * sgn * 5200.0 * pulse * exp(-d / 110.0) * dt;
    }
    // The wet paint goes a third of the way the air does, and springs back.
    push += v * dt * 0.3;
    push *= 1.0 - dt / 1.2;
    v /= max(1.0, length(v) / 1600.0);
    push /= max(1.0, length(push) / 28.0);
    return vec4(v, push);
}

// The field at px, its quarter-res texels smoothed into each other.
vec4 fieldSmooth(vec2 px) {
    if (fieldSize.x <= 0.0) return vec4(0.0);
    vec4 f = fieldAt(px);
    if (dot(abs(f), vec4(1.0)) < 0.02) return f;
    return 0.25 * (fieldOffset(px, vec2(0.6, 0.6)) + fieldOffset(px, vec2(-0.6, 0.6))
                 + fieldOffset(px, vec2(0.6, -0.6)) + fieldOffset(px, vec2(-0.6, -0.6)));
}

// A line field's direction from its doubled angle (cos 2a, sin 2a).
vec2 halfAngle(vec2 j) {
    j = normalize(j + vec2(1e-6, 0.0));
    return j.x >= 0.0 ? normalize(vec2(1.0 + j.x, j.y)) : normalize(vec2(j.y, 1.0 - j.x)) * (j.y < 0.0 ? -1.0 : 1.0);
}

// Value noise and its slope (n, dn/dx, dn/dy).
vec3 noised(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
    float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
    float k = a - b - c + d;
    return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * (vec2(b - a, c - a) + k * u.yx));
}

// The impasto at painting point q, as height and its slope (h, dh/dx,
// dh/dy), and how loaded the brush was there (0 to 1): paint dragged along
// T in strokes about STROKE px long and a third as wide, bristle grooves
// 2.6 to 4.4 px apart down them. Each is noise stretched along T in a
// local frame, four frames overlapping, so the strokes bend with the
// painting without swirling. Every 20 s the paint creeps a few px up and
// down its strokes.
vec4 impasto(vec2 q, vec2 T) {
    const float FRAME = STROKE * 1.6;
    const vec2 BODY = vec2(1.0 / STROKE, 3.0 / STROKE);
    const float GROOVE = 1.9;
    vec2 N = vec2(-T.y, T.x);
    vec2 b = q / FRAME - 0.5;
    vec2 i0 = floor(b), f = fract(b);
    vec2 wf = f * f * (3.0 - 2.0 * f);
    vec4 acc = vec4(0.0);
    float sum = 0.0;
    for (int k = 0; k < 4; k++) {
        vec2 o = vec2(float(k & 1), float(k >> 1));
        float w = mix(1.0 - wf.x, wf.x, o.x) * mix(1.0 - wf.y, wf.y, o.y);
        if (w < 0.04) continue;
        vec2 at = i0 + o;
        float seed = hash(at);
        vec2 d = q - (at + 0.5) * FRAME;
        float creep = 3.0 * sin(cycle(20.0) * TAU + seed * TAU);
        vec2 ln = vec2(dot(d, T) + creep, dot(d, N));
        vec3 body = noised(ln * BODY + seed * vec2(37.0, 91.0));
        vec2 db = body.yz * BODY;
        // The grooves show where the brush was loaded, fading where it ran dry.
        float pitch = GROOVE * (0.75 + 0.5 * fract(seed * 7.3));
        float phase = pitch * ln.y + 1.5 * body.x + seed * 20.0;
        float bite = 0.14 * smoothstep(0.4, 0.85, body.x);
        float groove = 0.5 + 0.5 * cos(phase);
        vec2 dg = -0.5 * sin(phase) * (vec2(0.0, pitch) + 1.5 * db);
        float h = body.x + bite * groove;
        vec2 dh = db + bite * dg;
        acc += w * vec4(h, dh.x * T + dh.y * N, body.x);
        sum += w;
    }
    return acc / sum;
}

// What happened lately, answered at px: light, and the sheen it wakes on
// the ridges.
vec3 answers(vec2 px, out float wave) {
    vec3 light = vec3(0.0);
    wave = 0.0;
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 2.4) break;
        if (kind == CLOSE) {
            if (age < 1.4) light += GOLD * glowLine(closingFront(px, e), 1.5) * 0.45 * swell(age, 0.1, 1.2);
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0) continue;
        if (kind == LAND) {
            // A ripple of sheen rolling out across the paint at 640 px a second.
            float front = (d - age * 640.0) / (50.0 + age * 60.0);
            wave += exp(-front * front) * (1.0 - smoothstep(0.4, 2.4, age)) * e.w;
            light += ORANGE * exp(-d / (12.0 + age * 40.0)) * 0.22 * (1.0 - smoothstep(0.0, 1.2, age)) * e.w;
        } else if (age > 1.4) {
            continue;
        } else if (kind == OPEN) {
            light += GOLD * glowLine(openingFront(d, min(age, 0.7)), 1.5) * 0.6 * swell(age, 0.1, 0.7);
        } else if (kind == FOCUS) {
            light += GOLD * 0.45 * focusWarmth(d, e);
        }
    }
    return light;
}

// The painting repainted at px, with nothing in front of it: its colour, and
// how much its paint has been stirred.
vec3 painting(vec2 px, float calm, float sun, float waveSheen, out float stirred) {
    vec4 f = fieldSmooth(px);
    stirred = smoothstep(1.0, 14.0, length(f.ba)) + smoothstep(60.0, 700.0, length(f.rg));
    vec2 q0 = recessed(px) - f.ba * 0.9;

    // Drawn coarse for the frost, or still under the glass, it is the plain
    // painting, stirred.
    if (spread > 0.0) {
        float lod = log2(max(spread * max(wallpaperSize.x / resolution.x, wallpaperSize.y / resolution.y), 1.0));
        return paintLod(q0, lod);
    }
    if (calm <= 0.0) return paintAt(q0);

    // What kind of place this is, from the painting blurred broad: leaves
    // and grass sway, cool dark water ripples, a pale sky drifts.
    vec3 broad = paintLod(q0, 4.5);
    float by = dot(broad, LUMA);
    float bsat = max(broad.r, max(broad.g, broad.b)) - min(broad.r, min(broad.g, broad.b));
    float low = smoothstep(0.35, 0.6, px.y / resolution.y);
    float foliage = smoothstep(0.015, 0.07, broad.g - broad.b) * (1.0 - smoothstep(0.55, 0.8, by)) * (1.0 - smoothstep(1.18, 1.35, broad.r / max(broad.g, 1e-3)));
    float water = low * smoothstep(0.6, 0.85, broad.b / max(broad.g, 1e-3)) * (1.0 - smoothstep(1.0, 1.15, broad.r / max(broad.g, 1e-3))) * (1.0 - smoothstep(0.42, 0.62, by));
    float sky = (1.0 - smoothstep(0.12, 0.5, px.y / resolution.y)) * smoothstep(0.3, 0.55, by) * (1.0 - smoothstep(0.12, 0.26, bsat)) * (1.0 - foliage);

    // Gusts roll in from the left every 12 s; leaves flutter within them.
    vec2 q = q0;
    float gust = 0.0;
    if (foliage > 0.01) {
        float ph = noise(q0 * 0.006) * TAU * 2.0;
        gust = 0.5 + 0.5 * sin(dot(q0, vec2(0.0042, 0.0011)) * TAU - cycle(12.0) * TAU + noise(q0 * 0.002) * 3.0);
        gust = gust * gust * (1.0 + 0.8 * waveSheen);
        q += foliage * (0.7 + 2.6 * gust) * vec2(0.7 * sin(cycle(6.0) * TAU + ph) + 0.3 * sin(cycle(2.0) * TAU + ph * 1.7),
                                                 0.35 * sin(cycle(4.0) * TAU + ph * 1.3));
    }
    if (water > 0.01) {
        q += water * vec2(1.4 * sin(q0.y * 0.21 - cycle(5.0) * TAU + noise(q0 * vec2(0.01, 0.05)) * 6.0),
                          0.5 * sin(q0.y * 0.37 + q0.x * 0.015 - cycle(4.0) * TAU));
    }
    if (sky > 0.01) {
        q += sky * vec2(4.0 * sin(cycle(60.0) * TAU + q0.y * 0.004) + 1.5 * (noise(q0 * 0.005 + orbit(30.0, 0.6)) - 0.5),
                        1.2 * sin(cycle(20.0) * TAU + q0.x * 0.003));
    }
    q = mix(q0, q, calm);

    // The way its edges run: a structure tensor of its light, read broad
    // so the strokes run straight within a dab.
    const float H = 6.0;
    vec3 cr = paintLod(q + vec2(H, 0.0), 3.0), cl = paintLod(q - vec2(H, 0.0), 3.0);
    vec3 cd = paintLod(q + vec2(0.0, H), 3.0), cu = paintLod(q - vec2(0.0, H), 3.0);
    vec2 g = vec2(dot(cr - cl, LUMA), dot(cd - cu, LUMA)) / (2.0 * H);
    float g2 = dot(g, g);
    // Tangents, doubled: along the edge is across the gradient.
    vec2 jt = -vec2(g.x * g.x - g.y * g.y, 2.0 * g.x * g.y) / max(g2, 1e-9);
    float aligned = smoothstep(1e-6, 2e-5, g2);
    // Where the paint is flat, the painter's own hatching: flat on water,
    // a slow wandering diagonal elsewhere.
    float hatch = 0.55 + (noise(q * 0.0035) - 0.5) * 2.2 + (noise(q * 0.011 + 7.0) - 0.5) * 1.6;
    vec2 jf = mix(vec2(cos(2.0 * hatch), sin(2.0 * hatch)), vec2(1.0, 0.0), water);
    vec2 T = halfAngle(mix(jf, jt, aligned));

    // The painting itself, crisp, and how much fine detail it holds there.
    vec3 c0 = paintAt(q);
    float l0 = dot(c0, LUMA);
    float l1 = dot(paintLod(q, 1.0), LUMA);
    vec2 gl = vec2(dot(paintLod(q + vec2(2.0, 0.0), 1.0), LUMA) - l1, dot(paintLod(q + vec2(0.0, 2.0), 1.0), LUMA) - l1) / 2.0;
    vec3 blur = 0.25 * (cr + cl + cd + cu);
    float fine = max(max(smoothstep(0.003, 0.012, sqrt(g2)) * 0.7, smoothstep(0.012, 0.04, length(gl))), smoothstep(0.07, 0.2, length(c0 - blur)));

    // Where it is broad, smear it a little along its edges, never across.
    float reach = mix(5.5, 1.0, fine);
    vec3 along = paintLod(q + T * reach, 0.0) + paintLod(q - T * reach, 0.0);
    vec3 col = mix(c0, along * 0.5, 0.5 * (1.0 - fine) * (1.0 - fine));

    // The impasto: the strokes, and the painting's own brushwork raised as
    // paint, thicker where it is lighter. Each stroke's load tints it a
    // little, warm or cool, as paint is never quite mixed.
    vec4 imp = impasto(q, T);
    float load = (imp.w - 0.5) * (1.0 - fine) * calm;
    col *= 1.0 + vec3(0.07, 0.05, 0.02) * load;
    // Thick where the painting is busy (leaves, grass, water), thin over
    // a smooth sky and over fine detail.
    float busy = smoothstep(0.015, 0.07, length(blur - broad));
    vec2 strokes = imp.yz * mix(0.5, 1.3, busy) * (1.0 - 0.6 * fine) * calm;
    vec2 slope = strokes + gl * (1.5 + 1.5 * l1) * calm;

    // A low golden sun from the top left rakes it, wandering a little every
    // minute so its catchlights travel the ridges.
    float wander = 0.22 * sin(cycle(60.0) * TAU);
    vec2 lxy = mat2(cos(wander), sin(wander), -sin(wander), cos(wander)) * vec2(-0.62, -0.5);
    vec3 L = normalize(vec3(lxy, 0.6));
    vec3 n = normalize(vec3(-slope, 1.0));
    float rel = dot(n, L) / L.z - 1.0;
    col *= clamp(1.0 + 0.6 * rel, 0.75, 1.3);
    // A landing's ripple catches every ridge facing the sun as it passes.
    col += GOLD * max(rel, 0.0) * waveSheen * 0.5 * calm;

    // The varnish shines off the strokes' own ridges: where a ridge tilts
    // about 12 degrees toward the sun, it catches it.
    n = normalize(vec3(-strokes, 1.0));
    vec3 Hv = normalize(normalize(vec3(lxy * 0.55, 1.0)) + vec3(0.0, 0.0, 1.0));
    float nh = max(dot(n, Hv), 0.0);
    float y = dot(col, LUMA);
    float gloss = (0.3 + 0.7 * smoothstep(0.1, 0.55, y)) * (0.45 + 1.1 * sun) * (1.0 + 0.8 * foliage * gust)
                * (1.0 + 2.0 * stirred + 2.0 * waveSheen) * calm;
    float spec = max(pow(nh, 48.0) - pow(Hv.z, 48.0), 0.0) * 0.55 + max(pow(nh, 10.0) - pow(Hv.z, 10.0), 0.0) * 0.06;
    vec3 sheen = mix(CREAM, SUNGOLD, 0.25 + 0.35 * stirred + 0.3 * waveSheen);
    col += sheen * spec * gloss * (0.35 + 0.65 * y);

    // Glints dancing on bright ripples.
    vec2 gp = q * vec2(0.22, 0.6) + vec2(cycle(6.0) * 13.2, 0.0);
    vec2 gc = floor(gp);
    float gs = hash(gc);
    float twinkle = max(sin(cycle(2.0) * TAU + gs * 40.0), 0.0);
    float glint = step(0.8, gs) * exp(-length(fract(gp) - 0.5) * 7.0) * twinkle * twinkle;
    col += mix(CREAM, SUNGOLD, 0.3) * glint * water * smoothstep(0.02, 0.12, l0 - by + 0.05) * calm * 0.6;
    return col;
}

vec4 backdrop(vec2 px) {
    // One pass over the windows: the glass px is behind, their shadows cast
    // away from the sun, and the dust a moving window stirs.
    Seen seen = UNSEEN;
    float shadow = 0.0, focusRounding = 0.0, stir = 0.0;
    vec3 light = vec3(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        shadow = max(shadow, windowShadow(px, w, vec2(0.6, 1.0), 14.0 + 26.0 * w.lift, 22.0 + 30.0 * w.lift));
        if (w.i == focusedIndex) focusRounding = w.rounding;
        float speed = length(w.velocity);
        if (speed > 40.0 && w.d > 0.0) {
            float s = wakeStrength(w, 1400.0);
            vec2 c = w.rect.xy + w.rect.zw * 0.5;
            vec2 ab = -w.velocity * 0.3;
            float t = clamp(dot(px - c, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
            float dd = max(rectDistance(px - ab * t, w.rect, w.rounding), 0.0);
            stir = max(stir, exp(-dd / 30.0) * (1.0 - t) * s);
            light += mix(GOLD, ORANGE, t) * exp(-dd / 12.0) * (1.0 - t) * 0.16 * s;
        }
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    float calm = 1.0 - inside;

    float wave;
    vec3 answered = answers(px, wave);
    float stirred;
    float beamed = beam(px);
    vec3 col = painting(px, calm, beamed, wave, stirred);

    // Golden-hour sun: the beam warms the paint, its shafts warmer still.
    float sun = beamed * (0.75 + 0.25 * sin(cycle(12.0) * TAU)) * (1.0 + 0.6 * voice);
    float shaft = beamed > 0.01 ? shafts(px) * beamed : 0.0;
    col *= 1.0 + sun * vec3(0.2, 0.12, 0.02) + shaft * vec3(0.16, 0.1, 0.02) * calm;
    vec2 v = px / resolution - 0.5;
    col *= mix(vec3(1.0), vec3(0.42, 0.33, 0.25), shadow) * (1.0 - 0.35 * dot(v, v));

    light += GOLD * (sun * 0.04 + shaft * 0.035) * calm;
    light += mix(CREAM, GOLD, 0.4) * motes(px) * (0.15 + 0.85 * sun + 1.5 * stir + 1.2 * stirred + 0.8 * wave) * calm;
    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
        float down = clamp((px.y - focused.y) / max(focused.w, 1.0), 0.0, 1.0);
        float out_ = step(0.0, fd);
        light += mix(GOLD, ORANGE, down) * exp(-max(fd, 0.0) / 24.0) * out_ * (0.18 + 0.4 * flare + 0.12 * voice) * focusAlpha;
        // A warm pool of Vermeer amber round it.
        col *= 1.0 + vec3(0.2, 0.12, 0.02) * exp(-max(fd, 0.0) / 140.0) * out_ * focusAlpha;
    }
    light += answered * mix(1.0, 0.6, inside);
    float below;
    if (reserved.x > 0.5 && atBar(px, below)) light += GOLD * glowLine(abs(below), 1.0, vec2(0.15, 4.0)) * 0.05;

    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += CREAM * 0.04 * glassStreak(px, o.rect) * o.alpha;
    }

    col += (1.0 - col) * (1.0 - exp(-light));
    return vec4(mix(col, underGlass(col), spread > 0.0 ? 1.0 : inside), 1.0);
}

// Each window's edge: heavy smoked museum glass. The painting bends dark
// through its thick side, an antique-gold catchlight runs along the edges
// facing the sun, warm umber shade along the others, and the focused one's
// rim burns gold to orange.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 30.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float down = clamp((px.y - w.rect.y) / max(w.rect.w, 1.0), 0.0, 1.0);
    vec3 tint = focus ? mix(GOLD, ORANGE, down) : mix(GOLD, CREAM, 0.4) * 0.5;
    float facing = dot(n, normalize(vec2(-0.6, -1.0)));
    vec3 behind = d < 8.0 ? worldAt(px - n * 10.0).rgb : vec3(0.0);
    float side = glassSide(d, 5.0);
    vec3 smoked = mix(behind, behind * vec3(0.78, 0.66, 0.5), 0.6) * 0.85;
    float rim = (1.0 - smoothstep(0.35, 1.2, abs(d - 0.5))) * (focus ? 0.95 : 0.6) * (0.9 + 0.2 * w.lift);
    float bevel = 1.0 - smoothstep(0.0, 1.6, abs(d + 1.0));
    float catchlight = (1.0 - smoothstep(0.0, 1.0, abs(d - 3.2))) * max(facing, 0.0);
    float lit = bevel * max(facing, 0.0) * 0.38 + catchlight * 0.3;
    float shade = bevel * max(-facing, 0.0) * 0.5;
    float glow = focus ? (0.18 * exp(-max(d, 0.0) / 5.0) + 0.08 * exp(-max(d, 0.0) / 14.0)) * step(0.0, d) : 0.0;
    vec3 col = smoked * side + tint * rim + mix(GOLD, CREAM, 0.55) * lit + UMBER * shade * 0.4 + mix(GOLD, ORANGE, down) * glow;
    float a = clamp(max(max(side * 0.9, rim), max(lit, shade)), 0.0, 1.0);
    return vec4(col, a);
}
