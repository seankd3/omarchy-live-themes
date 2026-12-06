// omarchy-cinema contract 17
// Liquid Glass — Sapphire Tahoe: four sheets of glass sweep up across a deep
// indigo sea, back to front, each a ribbon of light: a crisp sunlit ridge on
// its crest, brightest where the crest rises toward the light, a caustic
// filament folded just inside it, and its body sinking from aqua into
// sapphire down to the next crest, so every crest stands out bright against
// the deepest part of the sheet behind it. They slide past one another
// slowly. Every window is a slab of clear crystal floating over them: the
// light pours through it lifted and luminous in its own hue, bends at its
// curved rim, and the slab's thin side splits it into colours under a pearl
// catchlight.
//
// Built for the GPU it must run on (Intel TGL GT1, 16 EUs), where a pixel
// pays for every instruction it runs and for the program's size: each window
// that reaches a pixel is met once, in one loop with one body; the world is
// drawn once (where the glass bends it to), from four sines, as the one sheet
// in front of the pixel, by additive light, with no exp(), pow() or division
// on the way; and at full size, under an opaque window that hides it, not at
// all.

const vec3 LUMA     = vec3(0.2126, 0.7152, 0.0722);
const vec2 LIGHT    = vec2(-0.7071, -0.7071);
const vec3 SKY      = vec3(0.300, 0.700, 1.000);
const vec3 AZURE    = vec3(0.100, 0.480, 0.950);
const vec3 COBALT   = vec3(0.030, 0.260, 0.700);
const vec3 SAPPHIRE = vec3(0.016, 0.110, 0.420);
const vec3 INDIGO   = vec3(0.012, 0.024, 0.120);
const vec3 AQUA     = vec3(0.220, 0.640, 1.000);
const vec3 PEARL    = vec3(0.925, 0.970, 1.000);
const vec3 SHADOW   = vec3(0.004, 0.012, 0.050);
const vec3 RIM_COOL = vec3(0.760, 0.860, 0.980);
const vec3 RING     = vec3(0.000, 0.443, 0.890);

// The sheets' colours as one curve over how many crests a point is past (0
// the sky, 4 the front sheet): sky, cobalt and indigo at 0, 2 and 4, azure
// and sapphire between.
const vec3 PAL2     = (SKY - 2.0 * COBALT + INDIGO) / 8.0;
const vec3 PAL1     = (COBALT - SKY) / 2.0 - 2.0 * PAL2;

// The sheets, back to front, along a line rising 20 degrees to the right, in
// screen heights: where each crest rests across it, how far it swings, how
// fast it swings along it (radians a screen height) and where it starts; and
// how its swing travels with the 120 s and 90 s cycles.
const vec2 ALONG    = vec2(0.9397, -0.3420);
const vec2 ACROSS   = vec2(0.3420, 0.9397);
const vec4 REST     = vec4(0.20, 0.50, 0.82, 1.14);
const vec4 SWING    = vec4(0.075, 0.100, 0.090, 0.110);
const vec4 WAVE     = vec4(2.2, 3.0, 2.5, 3.4);
const vec4 START    = vec4(0.4, 2.1, 4.0, 5.3);
const vec4 DRIFT_A  = vec4(1.0, 0.0, 2.0, -1.0);
const vec4 DRIFT_B  = vec4(0.0, -1.0, 0.0, -1.0);
// How deep into a sheet (screen heights) its body takes to sink, its crest's
// glow to fade, and its caustic to fold.
const float BODY    = 0.260;
const float CREST   = 0.060;
const float FOLD    = 0.044;

// The world at px: the sheet in front of it (the last whose crest it is past,
// blended over a pixel at each crest) in its colour, sinking from its crest
// into its body, with its sheen, sunlit ridge and caustic added as light.
// `fw` is a pixel's width in logical px, `lean` the focused window's
// sideways pull, `ripple` the light a landing sends through.
vec3 liquidWorld(vec2 px, float fw, float lean, float ripple) {
    float h = resolution.y;
    float s = dot(px, ALONG) / h, across = dot(px, ACROSS);
    float a = cycle(120.0) * TAU + 0.5 * lean, b = cycle(90.0) * TAU;
    vec4 swing = sin(WAVE * s + (START + DRIFT_A * a + DRIFT_B * b));
    vec4 past = across - (REST * h + SWING * h * swing);
    vec4 on = clamp(past / fw + 0.5, 0.0, 1.0);
    vec4 front = on - vec4(on.yzw, 0.0);
    float u = on.x + on.y + on.z + on.w;
    float depth = dot(front, past) / h;
    float rise = dot(front, swing);

    float sink = clamp(depth * (1.0 / BODY), 0.0, 1.0);
    vec3 col = (SKY + u * (PAL1 + u * PAL2)) * (1.12 - 0.52 * sink * (2.0 - sink));

    // The light falls from the top left: down each crest's face a glow, on
    // its lip a sunlit ridge, brightest where it rises toward the light, and
    // just inside it the soft caustic it folds. A line narrower than a pixel
    // spreads over it, dimmed as much.
    float lit = 0.62 - 0.38 * rise;
    float crest = clamp(1.0 - depth * (1.0 / CREST), 0.0, 1.0);
    crest *= crest;
    float w = max(1.4, fw), d = depth * h;
    float ridge = clamp(1.0 - abs(d - 1.4) / w, 0.0, 1.0) * (1.4 / w);
    float fold = clamp(1.0 - abs(depth - FOLD - 0.016 * rise) * (1.0 / 0.010), 0.0, 1.0);
    col += AQUA * (crest * (0.12 + 0.30 * lit) * on.x);
    col += PEARL * ((crest * crest * 0.40 + ridge * 0.95 + fold * fold * 0.16) * lit + ridge * 0.15) * (1.0 + ripple) * on.x;
    return col * (1.14 - 0.30 * across / h - 0.06 * s);
}

// The light the glass reads: in linear light each colour's luminance y is
// carried to LIFT + (1 - LIFT) y, so the darkest sapphire reads through the
// glass at LIFT, where muted text holds 4.5:1, and every step of the ribbons'
// light above it still shows; it keeps its hue and CHROMA of its colour (as
// much as the gamut allows, clipping toward ice), so the glass reads as clear
// crystal tinted by the light behind it, never grey and never milk.
const float LIFT = 0.34;
const float CHROMA = 0.50;
const vec3 ICE = vec3(0.861, 1.022, 1.184);
vec3 frosted(vec3 c) {
    vec3 l = c * c;
    float y = dot(l, LUMA) + 1e-4;
    float want = LIFT + (1.0 - LIFT) * y;
    vec3 s = mix(ICE * want, l * (want / y), CHROMA);
    float top = max(max(s.r, s.g), s.b);
    s = mix(s, ICE * want, clamp((top - 1.0) / max(top - want * ICE.b, 1e-4), 0.0, 1.0));
    return sqrt(s);
}

// A line `w` px wide `dist` px away, on screen pixels.
float line(float dist, float w) {
    return clamp(1.0 - abs(dist) / w, 0.0, 1.0);
}

// One-shot liquid impulse answers: x = specular white swell, y = sapphire rim,
// z = light sent through the ribbons.
vec3 answers(vec2 px) {
    vec3 a = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.2) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            float front = closingFront(px, e);
            if (front > 130.0) continue;
            float g = swell(age, 0.08, 0.85);
            float soft = clamp(1.0 - front / 90.0, 0.0, 1.0);
            a.x += soft * soft * 0.40 * g;
            a.y += line(front, 1.8) * 0.56 * g;
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 380.0) continue;
        if (kind == OPEN) {
            if (age > 0.75) continue;
            float on = openingFront(d, age);
            float g = swell(age, 0.10, 0.75);
            float soft = clamp(1.0 - on / 60.0, 0.0, 1.0);
            a.y += (line(on, 2.0) * 0.72 + 0.24 * soft * soft) * g;
            a.x += soft * soft * 0.46 * g;
        } else if (kind == LAND) {
            float front = abs(d - age * 440.0);
            float g = (1.0 - smoothstep(0.0, 1.2, age)) * (1.0 - age * 0.62) * e.w;
            float near = clamp(1.0 - front / 70.0, 0.0, 1.0), far = clamp(1.0 - front / 200.0, 0.0, 1.0);
            a.x += (near * near * 0.85 + far * far * 0.26) * g;
            a.y += line(abs(front - 12.0), 2.2) * 0.72 * g;
            a.z += far * 1.4 * g;
        } else if (kind == FOCUS) {
            float warm = focusWarmth(d, e);
            a.y += 0.62 * warm;
            a.x += 0.30 * warm;
        }
    }
    return a;
}

// A dragged window's wake: light trailing from its corners, and the ghosts of
// its edge where it just was; x white, y sapphire.
vec2 wake(vec2 px, Window w) {
    float k = wakeStrength(w, 1200.0);
    vec4 r = w.rect;
    vec2 tail = -w.velocity * 0.26, trail = vec2(0.0);
    float span = 1.0 / max(dot(tail, tail), 1e-3);
    for (int c = 0; c < 4; c++) {
        vec2 a = r.xy + r.zw * vec2(float(c & 1), float(c >> 1));
        float t = clamp(dot(px - a, tail) * span, 0.0, 1.0);
        float dist = length(px - a - tail * t);
        float width = 2.5 + 15.0 * t;
        float core = clamp(1.0 - dist / (3.0 * width), 0.0, 1.0), halo = clamp(1.0 - dist / (6.0 * width), 0.0, 1.0);
        trail += vec2(core * core * 0.92, halo * halo * 0.50) * (1.0 - t) * k;
    }
    for (int g = 1; g <= 3; g++) {
        float d = rectDistance(px, ago(w, 0.045 * float(g)), w.rounding);
        trail.y += line(d - 3.0, 1.4) * (1.0 - 0.28 * float(g)) * k * 0.40;
    }
    return trail;
}

// What the windows that reach a point leave there, gathered by meet() as the
// loop meets each: what every film asks (see()); whether an opaque window
// hides it; and how far it is from the windows' shadows, as distances, so
// the shadows are worked out once after the loop: a window's elevation
// shadow reaches further below it than above, and further while it has
// focus; its contact shadow is tight at its foot. A window casts no shadow
// under its own glass, and as it fades its distance recedes, and its shadow
// with it.
struct Met {
    Seen seen;
    bool hidden;
    float lifted, foot;
};

void meet(inout Met m, vec2 px, Window w) {
    see(m.seen, w);
    bool under = w.d < -2.0;
    m.hidden = m.hidden || (under && w.alpha >= 0.999);
    float below = clamp((px.y - w.rect.y - 0.5 * w.rect.w) * (1.0 / 192.0) + 0.5, 0.0, 1.0);
    float off = 12.0 + 16.0 * w.lift;
    m.lifted = min(m.lifted, under ? FAR : (w.d + off - 2.0 * off * below) * (1.0 - 0.375 * w.lift));
    m.foot = min(m.foot, under ? FAR : w.d + 3.0 - 6.0 * below);
}

// The pearl light the glass gathers under window o, at px `into` px inside
// its edge facing `n`: a bevel just inside the rim, brightest facing the
// light; the light falling on its top; a reflection sliding with it; and the
// focused one's sapphire edge.
vec3 glassLight(vec3 col, vec2 px, Window o, vec2 n, float into) {
    float lit = max(dot(n, LIGHT), 0.0), counter = max(-dot(n, LIGHT), 0.0);
    lit *= lit * lit;
    counter *= counter * counter;
    col = mix(col, PEARL, (0.20 + 0.60 * lit + 0.28 * counter) / (1.0 + into * into * (1.0 / 40.0)));
    float top = 1.0 / (1.0 + max(px.y - o.rect.y, 0.0) * (1.0 / 60.0));
    float across = fract(dot(px - o.rect.xy, vec2(0.6247, -0.7809)) / max(o.rect.z, 1.0) * 0.7 + o.rect.x / resolution.x * 0.56 + 0.15) - 0.5;
    float streak = clamp(1.0 - across * across * 60.0, 0.0, 1.0);
    col = mix(col, PEARL, (0.18 * streak * streak + 0.16 * top) * o.alpha);
    float focus = o.i == focusedIndex ? focusAlpha : 0.0;
    return mix(col, AZURE, 0.14 * focus * o.alpha / (1.0 + into * (1.0 / 30.0)));
}

vec4 backdrop(vec2 px) {
    float fw = abs(dFdx(px.x));

    // Each window that reaches px, once, in one body. On this GPU a branch
    // costs a pixel what a dozen instructions do and an indexed read many
    // more, so the first four windows are met without either, by constant
    // index from the GPU's registers (one that is not there, or does not
    // reach px, meets it from too far to leave anything); the rest through
    // windowsAt().
    Met m = Met(UNSEEN, false, FAR, FAR);
    if (windowCount > 0) {
        for (int i = 0; i < 4; i++) {
            Window w = window(px, i);
            if (i >= windowCount) w.d = FAR;
            meet(m, px, w);
        }
        if (windowCount > 4) {
            uint left = windowsAt(px) & ~15u;
            for (int i = 3; next(left, i);) meet(m, px, window(px, i));
        }
    }
    Seen seen = m.seen;
    float nearest = seen.nearest;

    // At full size an opaque window hides the world under it whole (its
    // glass reads only the frost, drawn coarse), so it is not drawn there.
    float below;
    if (spread == 0.0 && m.hidden && !atBar(px, below)) return vec4(SAPPHIRE, 1.0);

    float leanX = clamp(focusVelocity().x * 0.0005, -1.0, 1.0);
    vec3 a = vec3(0.0), col;
    vec2 trail = vec2(0.0);
    bool moving = focusedIndex >= 0 && dot(focusVelocity(), focusVelocity()) > 1600.0;
    bool lively = impulseCount > 0 || voice > 0.005 || moving;
    if (lively) a = answers(px);

    // Drawn coarse for the frost, the world under a window's glass is bent
    // by its thick curved rim, seen from further out the nearer the edge,
    // gathers pearl light, and is lifted with the world just outside it the
    // frost reaches to the light the glass reads.
    if (spread > 0.0) {
        col = liquidWorld(px, fw, leanX, a.z);
        if (seen.over >= 0) {
            Window o = window(px, seen.over);
            float into = max(-edgeDistance(o), 0.0);
            vec2 n = edgeNormal(px, o.rect, o.rounding);
            float lens = 1.0 - smoothstep(0.0, 46.0, into);
            if (lens > 0.0) col = liquidWorld(px + n * lens * lens * 52.0, fw, leanX, a.z);
            col = mix(col, glassLight(col, px, o, n, into), 1.0 - smoothstep(-1.0, 1.0, nearest));
        }
    } else {
        col = liquidWorld(px, fw, leanX, a.z);
    }

    // Around the windows: their shadows, so each floats, and the focused
    // one's sapphire bloom, flaring as it opens, lands or takes focus.
    if (windowCount > 0) {
        float soft = clamp(1.0 - m.lifted * (1.0 / 60.0), 0.0, 1.0), tight = clamp(1.0 - m.foot * (1.0 / 9.0), 0.0, 1.0);
        col = mix(col, SHADOW, 0.46 * soft * soft + 0.30 * tight * tight);
        float fd = seen.focus, flare = windowFlare(max(focusedIndex, 0), 0.5);
        float bloom = clamp(1.0 - fd * (1.0 / 60.0), 0.0, 1.0) / (1.0 + max(fd, 0.0) * 0.1) * step(-1.0, fd);
        col = mix(col, AZURE, min(bloom * (0.30 + 0.24 * flare) * focusAlpha, 0.60));
    }

    // The light the desktop's answers, a drag and the voice leave.
    if (lively) {
        if (moving) trail = wake(px, window(px, focusedIndex));
        if (nearest > -1.0) {
            col = mix(col, COBALT, min(a.y + trail.y, 1.0) * 0.72 * smoothstep(5.0, 16.0, nearest));
            col = mix(col, vec3(1.0), min(a.x + trail.x, 1.0) * 0.86);
        }
        vec2 uv = px / resolution;
        float fromFoot = max(resolution.y - px.y, 0.0);
        float x = (uv.x - 0.5) * 2.1;
        float span = voice / (1.0 + x * x * (1.2 + x * x));
        float shimmer = 0.85 + 0.15 * sin(uv.x * 16.0 - cycle(6.0) * TAU);
        float rise = clamp(1.0 - fromFoot / (90.0 + 150.0 * voice), 0.0, 1.0);
        col = mix(col, AZURE, min(rise * rise * span * shimmer * 0.78, 0.78));
        col = mix(col, vec3(1.0), clamp(1.0 - fromFoot * (1.0 / 12.0), 0.0, 1.0) * span * 0.82);
    }
    if (spread > 0.0) col = mix(col, frosted(col), 1.0 - smoothstep(0.0, 10.0, nearest));

    // A clear glass bar with a crisp catchlight on its lower lip.
    if (atBar(px, below)) {
        col = mix(col, frosted(col), 0.80 * step(below, 0.0));
        col = mix(col, vec3(1.0), line(below + 1.2, 0.9) * 0.85);
        col = mix(col, RIM_COOL, line(below, 1.1) * 0.65);
    }

    return vec4(col, 1.0);
}

// The slab's edge above the window: its thin curved side shows the world
// beyond it bent through, split into its colours (red bent furthest); a rim
// and an inner lip catch pearl light, brightest on the side facing the light
// and softer on the one away; and on the focused window a sapphire ring and
// aura that flare as it opens, lands or takes focus.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -3.0 || d > 40.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float flare = windowFlare(w.i, 0.6);
    float lit = max(dot(n, LIGHT), 0.0), counter = max(-dot(n, LIGHT), 0.0);
    lit *= lit;
    counter *= counter * counter;

    float side = glassSide(d, 6.0);
    vec3 bent = vec3(0.0);
    if (side > 0.0) {
        bent = vec3(worldAt(px + n * 20.0).r, worldAt(px + n * 13.0).g, worldAt(px + n * 7.0).b);
        bent = clamp(bent + (bent - dot(bent, LUMA)) * 0.45, 0.0, 1.0);
        bent = mix(bent, PEARL, 0.10 + 0.25 * lit);
    }

    float rim = line(d - 0.5, 1.0);
    float lip = line(d + 1.3, 0.8);
    float bevel = side / (1.0 + max(d, 0.0) * 0.5);
    float spec = min(rim * (0.50 + 0.50 * lit + 0.30 * counter) + lip * (0.20 + 0.80 * lit + 0.26 * counter)
                     + bevel * (0.55 * lit + 0.18 * counter), 1.0);

    float ring = focus ? line(d - 2.6, 1.0) * (0.75 + 0.25 * flare) : 0.0;
    float aura = focus ? step(1.0, d) * (0.24 + 0.30 * flare) * (1.0 - d / 40.0) / (1.0 + max(d - 2.0, 0.0) / 6.0) : 0.0;

    float a = side * 0.90;
    vec3 col = bent * a;
    col = col * (1.0 - aura) + AZURE * aura;
    a = a + aura * (1.0 - a);
    col = col * (1.0 - ring) + RING * ring;
    a = a + ring * (1.0 - a);
    vec3 shine = mix(RIM_COOL, vec3(1.0), lit);
    col = col * (1.0 - spec) + shine * spec;
    a = a + spec * (1.0 - a);
    return vec4(min(col, vec3(a)), a);
}
