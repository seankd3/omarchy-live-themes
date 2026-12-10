// omarchy-cinema contract 19
// Nocturnal Twilight (lens, from Tokyo Night). Whatever twilight the
// wallpaper is (the sunset lake, the winding road, the Oma cityscape), it is
// shown crisp, every silhouette and gradient its own, and brought alive by
// reading the picture itself: its brightest magenta, coral and cyan breathe
// with slow atmospheric light and bloom a little, sideways, like a lens; the
// bright reflective water and wet road low in it shimmer and catch dancing
// glints; out-of-focus orbs and tiny humid glints of the night's neon drift
// before it, leaning away from the focused window.
//
// The picture is a wet surface the windows move (stepField): a dragged window
// ripples it and sheds silky cyan-to-magenta neon off its trailing corners; a
// dropped one sends a liquid-neon shock front out that bends the picture and
// flares the bright twilight it crosses. Each window is a slab of dark indigo
// acrylic over a soft indigo shadow, a cyan catchlight at its top left and a
// magenta one at its bottom right, the focused one in a sapphire-violet aura.

const vec3 NIGHT   = vec3(0.059, 0.067, 0.110); // #0f111c
#define STORM   background                     // the theme's background: tokyo-night's #1a1b26
#define BLUE    accent                         // the theme's accent: tokyo-night's #7aa2f7
const vec3 VIOLET  = vec3(0.733, 0.604, 0.969); // #bb9af7
const vec3 CYAN    = vec3(0.490, 0.812, 1.000); // #7dcfff
const vec3 PINK    = vec3(0.969, 0.463, 0.557); // #f7768e
const vec3 PEARL   = vec3(0.900, 0.930, 1.000);
const vec3 INDIGO  = vec3(0.110, 0.090, 0.260);
const vec3 LUMA    = vec3(0.2126, 0.7152, 0.0722);
const vec2 LIGHT   = vec2(-0.7071, -0.7071);
vec3 neon(int i) { return i == 0 ? CYAN : i == 1 ? BLUE : i == 2 ? VIOLET : PINK; }

// The world is lit in linear light (each colour squared) and shown again as
// its square root, so a point nothing lights shows the picture exactly.
vec3 lin(vec3 c) { return c * c; }

// The world as the glass reads it, folded under a ceiling in linear light so
// muted text holds 4.5:1 on the frost, its hue kept and a little richer.
const float KNEE = 0.03, CEILING = 0.092;
vec3 underGlass(vec3 l) {
    float y = dot(l, LUMA);
    l = max(vec3(y) + (l - y) * 1.35, 0.0);
    y = dot(l, LUMA) + 1e-6;
    float over = max(y - KNEE, 0.0);
    float held = y - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    return l * (held / y);
}

float line(float d, float w) {
    return clamp(1.0 - abs(d) / w, 0.0, 1.0);
}

// With no wallpaper: midnight indigo rising to a violet-pink neon horizon.
vec3 midnight(vec2 px) {
    vec2 uv = px / resolution;
    float n = noise(px * 0.0018 + orbit(120.0, 0.7)) * 0.6 + noise(px * 0.005 - orbit(60.0, 0.5)) * 0.4;
    float horizon = exp(-pow((uv.y - 0.62) * 6.0, 2.0));
    vec3 c = mix(NIGHT, INDIGO, smoothstep(0.0, 0.62, uv.y));
    c = mix(c, mix(VIOLET, PINK, uv.x), horizon * (0.35 + 0.25 * n));
    return mix(c, NIGHT * 0.8, smoothstep(0.66, 1.0, uv.y));
}

bool hasArt() {
    return wallpaperSize.x > 0.0 && wallpaperSize.y > 0.0;
}

// The picture at px as wallpaperAt() places it, at mip `lod`, in sRGB.
vec3 artLod(vec2 px, float lod) {
    if (!hasArt()) return midnight(px);
    float scale = max(resolution.x / wallpaperSize.x, resolution.y / wallpaperSize.y);
    vec2 drawn = wallpaperSize * scale;
    vec2 uv = (px + (drawn - resolution) * 0.5) / drawn;
    return textureLod(wallpaper, clamp(uv, vec2(0.001), vec2(0.999)), lod).rgb;
}

vec3 artAt(vec2 px) {
    return hasArt() ? wallpaperAt(px) : midnight(px);
}

// The mip the picture is broad at for a span of `px` screen pixels.
float lodFor(float px) {
    float s = hasArt() ? max(wallpaperSize.x / resolution.x, wallpaperSize.y / resolution.y) : 1.0;
    return log2(max(px * s, 1.0));
}

// Where the picture is read for px: zoomed 1.5% so it can lean, breathing
// 0.3% every 30 s, leaning away from the focused window by `depth`.
vec2 lean(float depth) {
    vec2 c = resolution * 0.5;
    return (c - focused.xy - focused.zw * 0.5) * 0.006 * depth * focusAlpha;
}

vec2 recessed(vec2 px) {
    vec2 c = resolution * 0.5;
    float zoom = 1.015 + 0.003 * sin(cycle(30.0) * TAU);
    return c + (px - c) / zoom + lean(1.0);
}

// How neon a colour of the picture is (sRGB): bright and saturated magenta,
// coral or cyan light, not its white sun core nor its dark silhouettes.
float neonOf(vec3 c) {
    float y = dot(c, LUMA);
    float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    return smoothstep(0.32, 0.62, y) * smoothstep(0.12, 0.38, sat);
}

// ---------------------------------------------------------------------------
// The wet surface (RGBA16F, a quarter of the screen's size):
//   r  ripple height, g its velocity: a damped wave the windows push and ring
//   b  neon a moving window sheds onto it, fading over about 2 s
//   a  how hot it was laid, 0 a slow drag's magenta to 1 a fling's cyan;
//      from -1 down (-1 - heat) where glass covered the surface last frame
// Neon is laid only where a window's trailing edge has just uncovered the
// surface, so it follows where the glass truly went: a window that has not
// moved yet lays none, and a fast one lays a strip as wide as its stride.

float heatOf(float a) {
    return a < 0.0 ? clamp(-a - 1.0, 0.0, 1.0) : a;
}

vec4 stepField(vec2 px) {
    vec4 here = fieldAt(px);
    vec4 l = fieldOffset(px, vec2(-1.0, 0.0)), r = fieldOffset(px, vec2(1.0, 0.0));
    vec4 u = fieldOffset(px, vec2(0.0, -1.0)), d = fieldOffset(px, vec2(0.0, 1.0));
    float h = min(dt, 1.0 / 60.0);
    bool was = here.a < -0.5, covered = false;
    float push = 0.0, laid = 0.0, way = 0.0;
    // The surface turns round each ripple (the curl of its height), in px a
    // second, and a moving window draws the surface just behind it after it.
    vec2 flow = vec2(d.r - u.r, l.r - r.r) * 600.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        float edge = edgeDistance(w);
        if (edge < -24.0 || edge > 90.0) continue;
        covered = covered || (edge < 0.0 && w.alpha > 0.5);
        float band = clamp(1.0 - abs(edge - 6.0) / 30.0, 0.0, 1.0) * w.alpha;
        float shed = smoothstep(-2.0, 6.0, edge) * exp(-edge / 22.0) * w.alpha;
        float speed = length(w.velocity);
        if (speed > 20.0) {
            vec2 dir = w.velocity / speed, side = vec2(-dir.y, dir.x);
            float k = smoothstep(20.0, 1400.0, speed);
            float lead = dot(edgeNormal(px, w.rect, w.rounding), dir);
            float trail = max(-lead, 0.0);
            push += lead * k * band * 40.0;
            flow += w.velocity * 0.6 * shed * trail;
            if (was && edge >= 0.0) {
                // Off the trailing bevel, most from its two corners, where
                // the surface parts round the slab into a pair of streaks.
                float along = dot(px, dir);
                float fibre = noise(vec2(dot(px, side) * 0.035, along * 0.004 + time * 0.3));
                float across = abs(dot(px - w.rect.xy - 0.5 * w.rect.zw, side)) / (0.5 * dot(abs(side), w.rect.zw))
                             - 0.94 + 0.07 * sin(along * 0.011 + time * 1.7);
                float lay = (0.3 + 0.7 * k) * trail * trail * (0.025 + 1.2 * exp(-across * across * 60.0)) * (0.5 + fibre) * w.alpha;
                laid = max(laid, lay);
                way = k;
            }
        }
        // A resizing window's moving edges push the surface before them.
        if (dot(abs(w.sizeVelocity), vec2(1.0)) > 20.0) {
            vec2 n = edgeNormal(px, w.rect, w.rounding);
            push += dot(n, w.sizeVelocity * step(0.5, n)) * band * 0.04;
        }
        push += band * max(w.impact, 0.0) * 120.0 * (edge > 0.0 ? 1.0 : -0.4);
    }
    // A damped wave, about 130 px a second.
    float lap = l.r + r.r + u.r + d.r - 4.0 * here.r;
    float v = (here.g + (lap * 1100.0 + push - 1.6 * here.g - 18.0 * here.r) * h) * (1.0 - 0.6 * h);
    float height = clamp(here.r + v * h, -1.5, 1.5);
    // The neon is carried on the flow, spreads a little and fades, and the
    // surface just uncovered takes its new lay, never past full.
    vec4 carried = fieldOffset(px, -flow * h * fieldSize / resolution);
    float glow = mix(carried.b, (l.b + r.b + u.b + d.b) * 0.25, 0.3) * (1.0 - 0.75 * h);
    laid = min(laid, 1.0) * max(1.0 - glow, 0.0);
    float heat = mix(heatOf(carried.a), way, laid / max(glow + laid, 1e-3));
    heat = clamp(heat, 0.0, 1.0);
    return vec4(height, clamp(v, -20.0, 20.0), min(glow + laid, 1.0), covered ? -1.0 - heat : heat);
}

// Neon laid over the picture as colour, not only light, so it reads as
// cyan and magenta on the bright sky as on the night: premultiplied, summed.
void lay(inout vec4 neon, vec3 c, float a) {
    neon += vec4(c, 1.0) * a;
}

// The light the desktop's answers send across the world, the neon they lay,
// how far (`bend`, px) they bend the picture, and how much they flare its
// bright twilight.
vec3 answers(vec2 px, inout vec4 neon, inout vec2 bend, inout float flare) {
    vec3 light = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.4) break;
        if (kind == CLOSE) {
            if (age > 1.0) continue;
            float f = closingFront(px, e) * sign(length(px - e.xy) - 40.0 - age * 240.0);
            float g = swell(age, 0.06, 1.0), ring = exp(-f * f / 300.0);
            light += (lin(PINK) * exp(-(f - 8.0) * (f - 8.0) / 30.0) + lin(VIOLET) * 0.5 * exp(-(f + 8.0) * (f + 8.0) / 30.0)) * 0.22 * g;
            bend += normalize(px - e.xy + 1e-3) * f * ring * 1.4 * g;
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 760.0) continue;
        int wi = impulseWindows[k];
        vec2 n = wi < 0 ? normalize(px - e.xy + 1e-3) : edgeNormal(px, impulseRect(k), 6.0);
        if (kind == LAND) {
            // A liquid-neon shock front, cyan ahead and magenta behind, that
            // bends the picture it crosses and flares its bright twilight.
            float f = d - age * 520.0 + 7.0 * sin(dot(px - e.xy, vec2(0.011, 0.017)) + 4.0 * age);
            float g = (1.0 - smoothstep(0.0, 1.4, age)) * e.w;
            lay(neon, lin(CYAN), exp(-(f - 8.0) * (f - 8.0) / 30.0) * 0.75 * g);
            lay(neon, lin(BLUE), exp(-f * f / 30.0) * 0.4 * g);
            lay(neon, lin(PINK), exp(-(f + 8.0) * (f + 8.0) / 30.0) * 0.7 * g);
            light += lin(PEARL) * exp(-(f - 4.0) * (f - 4.0) / 12.0) * 0.12 * g;
            bend += n * f * exp(-f * f / 800.0) * 1.8 * g;
            flare += exp(-f * f / 2400.0) * g;
        } else if (kind == OPEN) {
            if (age > 0.8) continue;
            float f = openingFront(d, age), g = swell(age, 0.08, 0.8);
            light += (lin(CYAN) * exp(-f * f / 60.0) * 0.30 + lin(VIOLET) * 0.10 / (1.0 + f * f * 0.01)) * g;
            bend -= n * 14.0 * exp(-f * f / 600.0) * g;
        } else if (kind == FOCUS) {
            light += mix(lin(BLUE), lin(VIOLET), 0.5) * focusWarmth(d, e) * 0.22;
        }
    }
    return light;
}

// ---------------------------------------------------------------------------
// The air before the picture, in linear light: out-of-focus orbs in the
// night's neon at two depths, each circling its place and leaning further
// from the focused window the nearer it is, and tiny humid glints of light
// drifting down through it.
vec3 air(vec2 px, float lit) {
    vec3 col = vec3(0.0);
    for (int i = 0; i < 2; i++) {
        float size = i == 0 ? 210.0 : 340.0;
        vec2 p = px + lean(i == 0 ? 3.0 : 6.0) * 2.0 + vec2(cycle(120.0) * size * (i == 0 ? 1.0 : -1.0), 0.0);
        vec2 g = p / size + float(i) * 3.7, cell = floor(g);
        float k = hash(cell);
        if (k < 0.72) continue;
        float j = hash(cell + 11.3);
        vec2 c = 0.5 + (vec2(j, hash(cell + 5.1)) - 0.5) * 0.4 + orbit(60.0, 0.08) * vec2(cos(k * 40.0), sin(j * 40.0));
        float rad = 0.12 + 0.12 * j, dist = length(fract(g) - c);
        float soft = 0.03 + 0.03 * float(i);
        float disc = smoothstep(rad, rad - soft, dist) * (0.65 + 0.35 * smoothstep(rad * 0.5, rad - soft * 0.5, dist));
        float pulse = 0.6 + 0.4 * sin(cycle(12.0) * TAU + k * 50.0);
        col += lin(neon(int(j * 16.0) % 3)) * disc * (k - 0.72) * (i == 0 ? 0.12 : 0.08) * pulse * (0.6 + 0.8 * lit);
    }
    // Glints: one in a few 46 px cells, drifting down and twinkling.
    vec2 p = px + lean(2.0) + vec2(8.0 * sin(px.y * 0.004 + cycle(20.0) * TAU), -cycle(30.0) * 92.0);
    vec2 cell = floor(p / 46.0);
    float s = hash(cell + 31.0);
    if (s > 0.9) {
        vec2 at = (cell + 0.2 + 0.6 * vec2(hash(cell + 3.1), hash(cell + 7.7))) * 46.0;
        vec2 o = (p - at) * vec2(1.0, 0.35);
        float tw = max(sin(cycle(4.0) * TAU + s * 80.0), 0.0);
        col += lin(neon(int(s * 97.0) % 4)) * exp(-length(o) / (0.9 + spread)) * tw * tw * 0.5 / (1.0 + spread);
    }
    return col;
}

vec4 backdrop(vec2 px) {
    // Each window that reaches px, once: what every film asks of it, and the
    // soft indigo shadow it casts away from the light.
    Seen seen = UNSEEN;
    float shade = 0.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        shade = max(shade, windowShadow(px, w, vec2(0.3, 1.0), 10.0 + 16.0 * w.lift, 40.0 + 12.0 * w.lift));
    }

    // At full size, under a window the glass hides the world.
    float nearest = seen.nearest;
    if (spread == 0.0 && nearest < -4.0) return vec4(sqrt(lin(NIGHT)), 1.0);

    vec2 bend = vec2(0.0);
    float flare = 0.0;
    vec3 light = vec3(0.0);
    vec4 neon = vec4(0.0);
    if (impulseCount > 0) light = answers(px, neon, bend, flare);

    // The wet surface: its ripples bend the picture and catch the glow, and
    // the neon a window sheds onto it lies there as silk.
    float energy = 0.0;
    if (fieldSize.x > 0.0) {
        vec4 wet = fieldAt(px);
        vec4 rx = fieldOffset(px, vec2(1.0, 0.0)), ry = fieldOffset(px, vec2(0.0, 1.0));
        vec2 slope = vec2(rx.r - wet.r, ry.r - wet.r);
        vec2 streak = vec2(rx.b, ry.b) - wet.b;
        bend += slope * 80.0 + streak * 120.0;
        energy = wet.b;
        // The silk: its hue by how hot it was laid, a pearl core only where
        // it lies thickest, split cyan on one flank and magenta on the other.
        vec3 ink = mix(mix(lin(PINK), lin(CYAN), heatOf(wet.a)), lin(PEARL), 0.12 * smoothstep(0.7, 1.0, energy));
        float fringe = (streak.x + streak.y) * 6.0;
        lay(neon, ink, smoothstep(0.03, 0.7, energy) * 0.7);
        lay(neon, lin(CYAN), min(max(fringe, 0.0), 1.0) * 0.5);
        lay(neon, lin(PINK), min(max(-fringe, 0.0), 1.0) * 0.5);
        light += ink * energy * 0.12;
        light += (lin(CYAN) * max(slope.x - slope.y, 0.0) + lin(PINK) * max(slope.y - slope.x, 0.0)) * 0.3;
    }

    vec2 q0 = recessed(px) - bend;
    vec3 col;
    float lit = 0.0;
    if (spread > 0.0) {
        // Drawn coarse for the frost: the plain picture, at the mip its
        // pixels cover.
        col = lin(artLod(q0, lodFor(spread)));
    } else {
        // What kind of place this is, from the picture read broad: how neon
        // its light is, and whether it is the bright reflective water or wet
        // road low in it.
        vec3 broad = artLod(q0, lodFor(24.0));
        float by = dot(broad, LUMA);
        float low = smoothstep(0.52, 0.72, px.y / resolution.y);
        float mirror = low * smoothstep(0.16, 0.34, by);

        // The surface shimmers where it is reflective and smooth both ways,
        // never across a silhouette or a stripe: a fine horizontal ripple of
        // a pixel or so.
        vec3 art = artAt(q0);
        float l0 = dot(art, LUMA);
        float fine = lodFor(2.0);
        float lc = dot(artLod(q0, fine), LUMA);
        float lx = dot(artLod(q0 + vec2(4.0, 0.0), fine), LUMA), ly = dot(artLod(q0 + vec2(0.0, 4.0), fine), LUMA);
        float detail = abs(lx - lc) * 2.0 + abs(ly - lc) * 0.7 + abs(l0 - lc);
        float shimmer = mirror * (1.0 - smoothstep(0.008, 0.03, detail));
        if (shimmer > 0.01) {
            float ph = noise(q0 * vec2(0.008, 0.04)) * 6.0;
            vec2 q = q0 + vec2(shimmer * (1.2 * sin(q0.y * 0.23 - cycle(5.0) * TAU + ph) + 0.5 * sin(q0.y * 0.61 + q0.x * 0.01 - cycle(3.0) * TAU)), 0.0);
            art = artAt(q);
        }
        col = lin(art);

        // Atmospheric light breathing on the picture's own neon: a slow,
        // wandering swell of its brightest magenta, coral and cyan.
        float neon = neonOf(art);
        lit = neonOf(broad);
        float breath = 0.5 + 0.5 * sin(cycle(12.0) * TAU + noise(q0 * 0.0016 + orbit(60.0, 0.8)) * 5.0);
        light += col * neon * (0.05 + 0.08 * breath + 0.3 * flare);

        // The lens: the neon blooms softly and streaks a little sideways,
        // like anamorphic glass, rising with the breath and a landing's flare.
        float sw = lodFor(60.0), lw = lodFor(150.0);
        vec3 b0 = artLod(q0, sw);
        vec3 bl = artLod(q0 - vec2(140.0, 0.0), lw), br = artLod(q0 + vec2(140.0, 0.0), lw);
        vec3 bloom = lin(b0) * neonOf(b0) * 0.6 + (lin(bl) * neonOf(bl) + lin(br) * neonOf(br)) * 0.25;
        light += bloom * (0.05 + 0.06 * breath + 0.4 * flare + 0.3 * energy);

        // Dancing twilight glints where the low, bright surface holds a
        // highlight of its own: the lake's sparkle lines, the road's paint,
        // the city's lit windows.
        float above = mirror * smoothstep(0.015, 0.06, l0 - lc + 0.5 * (l0 - by));
        if (above > 0.01) {
            vec2 gp = q0 * vec2(0.12, 0.45) + vec2(cycle(6.0) * 7.2, 0.0);
            vec2 gc = floor(gp);
            float gs = hash(gc);
            float tw = max(sin(cycle(2.0) * TAU + gs * 40.0), 0.0);
            float glint = step(0.7, gs) * exp(-length((fract(gp) - 0.5) * vec2(1.0, 2.2)) * 5.0) * tw * tw;
            vec3 tint = mix(lin(art) / max(dot(lin(art), LUMA), 0.02) * 0.3, lin(PEARL), 0.45);
            light += tint * glint * above * (0.7 + 0.8 * flare);
        }
        light += air(px, lit);
    }

    // The windows float: each casts a soft deep indigo shadow.
    col = mix(col, col * lin(INDIGO) * 6.0, 0.55 * shade);
    float focusD = seen.focus;
    if (focusedIndex >= 0 && focusD > 0.0) {
        vec2 rel = (px - focused.xy) / max(focused.zw, vec2(1.0));
        vec3 aura = mix(lin(BLUE), lin(VIOLET), clamp(0.5 * (rel.x + rel.y), 0.0, 1.0));
        light += aura * exp(-focusD / 22.0) * (0.14 + 0.22 * windowFlare(focusedIndex, 0.6) + 0.10 * voice) * focusAlpha;
    }

    // The neon lies over the picture, and light gathers on both without
    // ever clipping, under a soft shoulder.
    col = mix(col, neon.rgb / max(neon.a, 1e-4), min(neon.a, 0.85));
    col = 1.0 - (1.0 - min(col, 1.0)) * exp(-light);

    // Under the glass the light lifts in its own hue, with the slide of a
    // reflection, held under the ceiling its text needs; warm sunset light
    // turns indigo-violet first, so it never greys to olive as it is held.
    if (spread > 0.0) {
        if (seen.over >= 0) {
            col = col * 1.15 + lin(mix(BLUE, VIOLET, 0.4)) * 0.02;
            col += lin(PEARL) * 0.02 * glassStreak(px, window(px, seen.over).rect);
        }
        float held = 1.0 - smoothstep(0.0, 28.0, nearest);
        vec3 rose = lin(mix(VIOLET, BLUE, 0.3));
        col = mix(col, dot(col, LUMA) / dot(rose, LUMA) * rose, 0.6 * held);
        col = mix(col, underGlass(col), held);
    }

    // The bar: a hair of violet light on its lower lip, only with a bar.
    float below;
    if (reserved.x > 0.5 && atBar(px, below)) {
        if (below < 0.0) col = mix(col, underGlass(col), 0.7);
        col += mix(lin(VIOLET), lin(PINK), px.x / resolution.x) * (line(below, 1.0) * 0.18 + 0.02 * exp(-max(below, 0.0) / 10.0));
    }
    return vec4(sqrt(clamp(col, 0.0, 1.0)), 1.0);
}

// The slab's edge, wet neon acrylic: its thin side shows the twilight beyond
// bent through dark indigo and split into colours; a cyan catchlight at the
// top left and a magenta one at the bottom right; the focused one wears a
// sapphire-to-violet ring and aura.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 44.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float flare = windowFlare(w.i, 0.7);
    float lit = max(dot(n, LIGHT), 0.0), counter = max(-dot(n, LIGHT), 0.0);
    lit = lit * lit * lit;
    counter *= counter;

    float side = glassSide(d, 6.0);
    vec3 bent = vec3(0.0);
    if (side > 0.0) {
        bent = lin(vec3(worldAt(px - n * 16.0).r, worldAt(px - n * 10.0).g, worldAt(px - n * 4.0).b));
        bent = max(bent + (bent - dot(bent, LUMA)) * 0.8, 0.0) * 1.4 + lin(STORM) * 0.3;
    }
    vec2 rel = (px - w.rect.xy) / max(w.rect.zw, vec2(1.0));
    float diag = clamp(0.5 * (rel.x + rel.y), 0.0, 1.0);
    vec3 tint = mix(lin(CYAN), lin(PINK), diag);
    vec3 halo = mix(lin(BLUE), lin(VIOLET), diag);

    // The rim splits the light like a prism, magenta outside and cyan
    // within; catchlights sit where the light strikes it nearest the top
    // left and, counter to it, the bottom right, sliding as the window moves.
    float lip = line(d + 1.2, 0.8) * smoothstep(-2.0, -1.5, d);
    vec2 strike = w.rect.xy + w.rect.zw * vec2(0.10, 0.06) * (0.4 + 1.2 * w.rect.x / resolution.x);
    vec2 back = w.rect.xy + w.rect.zw * (1.0 - vec2(0.10, 0.06) * (0.4 + 1.2 * (1.0 - w.rect.x / resolution.x)));
    float facing = max(dot(n, LIGHT), 0.0), away = max(-dot(n, LIGHT), 0.0);
    float catchlight = facing * facing * (0.15 + 0.85 * exp(-length(px - strike) / 160.0));
    float countercatch = away * away * (0.1 + 0.9 * exp(-length(px - back) / 140.0));
    float rim = line(d - 0.5, 1.1 + 0.9 * max(catchlight, countercatch));
    float spec = min(rim * (0.30 + 0.70 * catchlight + 0.55 * countercatch) + lip * (0.10 + 0.90 * catchlight), 1.0);
    float prism = (0.25 + 0.75 * max(lit, counter)) * (focus ? 1.0 : 0.6);
    float ring = focus ? line(d - 2.4, 1.1) * (0.85 + 0.15 * flare) : 0.0;
    float aura = focus ? step(1.0, d) * (0.16 + 0.24 * flare + 0.08 * voice) * exp(-d / 8.0) * (1.0 - d / 44.0) : 0.0;

    float a = side * 0.85;
    vec3 col = (bent * 0.8 + tint * 0.05 * side) * a;
    col = col * (1.0 - aura) + halo * aura;
    a += aura * (1.0 - a);
    col = col * (1.0 - ring) + halo * 1.15 * ring;
    a += ring * (1.0 - a);
    float split = line(d - 1.7, 0.9) * prism;
    col = col * (1.0 - split) + lin(PINK) * split;
    a += split * (1.0 - a);
    vec3 shine = mix(mix(lin(PINK), lin(CYAN), lit) * 0.85, lin(PEARL), catchlight);
    shine = mix(shine, lin(PINK) * 1.1, smoothstep(0.1, 0.6, countercatch)) * (focus ? 1.0 : 0.6);
    col = col * (1.0 - spec) + shine * spec;
    a += spec * (1.0 - a);
    float inner = line(d + 0.4, 0.8) * prism * 0.8;
    col = col * (1.0 - inner) + lin(CYAN) * inner;
    a += inner * (1.0 - a);
    float glint = line(d - 0.3, 1.8) * smoothstep(0.15, 0.6, catchlight) * (focus ? 1.0 : 0.55);
    col = col * (1.0 - glint) + lin(PEARL) * 1.2 * glint;
    a += glint * (1.0 - a);
    return vec4(sqrt(max(col, 0.0) / max(a, 1e-4)) * a, a);
}
