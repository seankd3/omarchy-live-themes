// omarchy-cinema contract 17
// Ferrofluid: a tray of black magnetic fluid under a dark studio. Every
// window is a magnet: past a critical field the fluid rises into the
// hexagonal Rosensweig lattice of cones, tallest along the focused window,
// leaning toward whatever pulls, and bridging the channel between two
// windows. With no window a magnet under the middle of the tray holds a crown
// of spikes. The surface is a glossy black mirror: black where it lies flat,
// every cone wearing a crisp silver streak from the softbox up and left and a
// cobalt sliver from the strip light down and right. Dragging a window smears
// a trail of spikes behind it, landing sends a surge of spikes out across the
// tray, closing one a ring, focus a swell along the window taking it, and
// speaking stands the spikes round the focused window up with the voice.
// Each frame is a chrome meniscus.

const vec3 SILVER   = vec3(0.88, 0.92, 1.00);
const vec3 COBALT   = vec3(0.18, 0.40, 1.00);
const vec3 ICE      = vec3(0.55, 0.74, 1.00);
const vec3 EMBER    = vec3(1.00, 0.56, 0.24);
const vec3 OBSIDIAN = vec3(0.004, 0.007, 0.014);
const vec3 LUMA     = vec3(0.2126, 0.7152, 0.0722);
// The cone lattice's pitch in px, and how steep a full cone's flanks stand.
const float CELL  = 34.0;
const float SPIKE = 1.9;
// How far a window's field reaches past its edge (a fifth of that inside).
const float FIELD = 140.0;
// Under the glass the world stays below this sRGB luma.
const float CEILING = 0.30;
// Where the softbox hangs, as the direction of a reflection's tilt.
const vec2 KEY = vec2(-0.55, -0.835);

// sin(TAU x) to within 6%, as two parabolas.
float wave(float x) {
    float u = fract(x) * 2.0 - 1.0;
    return 4.0 * u * (abs(u) - 1.0);
}

// Behind glass, held under CEILING with a soft knee, in its own hue.
vec3 underGlass(vec3 c) {
    float y = sqrt(dot(c * c, LUMA)), knee = CEILING * 0.55;
    if (y <= knee) return c;
    float t = (y - knee) / (CEILING - knee);
    return c * ((knee + (CEILING - knee) * t / (1.0 + t)) / y);
}

// What happened lately, as field the cones rise to and light: landing a
// surge running outward, closing a ring, opening a field settling onto the
// new window's edge, focus a swell along the window taking it.
float ferroAnswers(vec2 px, inout vec3 glow) {
    float field = 0.0;
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        if (e.z > 2.0) break;
        float d = kind == CLOSE ? length(px - e.xy) - 40.0 : impulseDistance(px, k);
        if (d < -4.0) continue;
        d = max(d, 0.0);
        float env = 0.0;
        if (kind == LAND || kind == CLOSE) {
            env = max(1.0 - abs(d - e.z * (kind == LAND ? 340.0 : 260.0)) / 100.0, 0.0);
            env *= env * (kind == LAND ? max(1.0 - e.z * 0.55, 0.0) * e.w * 1.3 : swell(e.z, 0.08, 1.6));
            glow += mix(ICE, EMBER, kind == LAND ? 0.45 : 0.0) * env * env * 0.3;
        } else if (kind == OPEN) {
            float front = openingFront(d, min(e.z, 0.7));
            env = max(1.0 - front / 50.0, 0.0) * swell(e.z, 0.12, 1.05);
            glow += SILVER * env * env * env * 0.25;
        } else if (kind == FOCUS) {
            env = focusWarmth(d, e);
            glow += ICE * env * 0.25;
        }
        field += env;
    }
    return field;
}

vec4 backdrop(vec2 px) {
    // At full size, behind an opaque window's glass the world is the
    // frost's alone (the plugin draws it there only where the window does
    // not cover it): the plain tray will do. Most of the screen is behind
    // the focused window.
    if (spread == 0.0 && focusedIndex >= 0) {
        Window f = window(px, focusedIndex);
        if (f.d < -3.0 && f.alpha >= 1.0) return vec4(OBSIDIAN * 2.0, 1.0);
    }
    // One pass over the windows reaching px, in index order so that what
    // the plugin says of each is read once for every pixel drawn together:
    // each pulls the fluid with its own field, strongest for the focused
    // one; where two pull across a channel the fluid bridges it; a moving
    // one drags a trail of spikes behind it.
    float field = 0.0, bridge = 0.0, dFocus = FAR, edge = FAR, deep = 0.0;
    uint left = windowsAt(px);
    for (int i = 0; i < windowCount; i++) {
        if (i < 32 && (left & (1u << i)) == 0u) continue;
        Window w = window(px, i);
        float x = max(1.0 - max(w.d, -5.0 * w.d) / FIELD, 0.0);
        float pull = w.alpha * (0.5 + 0.5 * w.lift) * x * x * x;
        if (dot(w.velocity, w.velocity) > 35.0 * 35.0 && w.d > 0.0) {
            float t = max(1.0 - max(rectDistance(px, ago(w, 0.16), w.rounding), 0.0) / 120.0, 0.0);
            pull += t * t * wakeStrength(w, 1300.0) * (1.0 - smoothstep(0.0, FIELD, w.d));
        }
        bridge += field * pull;
        field += pull;
        edge = min(edge, abs(w.d));
        if (w.d < -3.0) deep = max(deep, w.alpha);
        if (i == focusedIndex) dFocus = w.d;
    }
    if (spread == 0.0 && deep >= 1.0) return vec4(OBSIDIAN * 2.0, 1.0);
    field = (field + 1.6 * bridge) * (0.84 + 0.16 * wave(edge / 125.0 + cycle(4.0)));

    // With no window, a crown of spikes over a magnet under the middle.
    if (focusAlpha < 1.0) {
        float r = length(px - resolution * 0.5 - orbit(60.0, 30.0)) / 460.0;
        float x = max(1.0 - r, 0.0);
        field += (1.0 - focusAlpha) * 1.7 * x * x * (0.88 + 0.12 * wave(r * 1.9 - cycle(6.0)));
    }
    // Speaking stands the spikes round the focused window up.
    if (voice > 0.005 && focusAlpha > 0.0) field += voice * focusAlpha * 1.4 * max(1.0 - abs(dFocus) / 160.0, 0.0);
    vec3 light = vec3(0.0);
    if (impulseCount > 0) field += ferroAnswers(px, light);

    // The tray's slow swell under a faint dish: the surface's slope.
    vec2 slope = vec2(wave(dot(px, vec2(3.3e-4, 2.0e-4)) + cycle(60.0)), wave(dot(px, vec2(-1.7e-4, 4.3e-4)) - cycle(30.0))) * 0.08
        + (px / resolution - 0.5) * vec2(0.10, 0.07);
    // The field's gradient times the pixel's size squared, across the pixel
    // quad (the field is smooth): the way toward whatever pulls.
    vec2 pull = vec2(dFdx(field) * dFdx(px.x), dFdy(field) * dFdy(px.y));
    float pixel2 = dFdx(px.x) * dFdx(px.x);

    // A glossy black mirror shows what lies the way its reflection tilts,
    // against its slope. Flat, the black ceiling, lifting faintly where the
    // swell leans toward the softbox.
    vec3 col = OBSIDIAN * (1.0 + 4.0 * clamp(0.5 - 7.0 * dot(slope, KEY), 0.0, 1.0));
    // Past the critical field the fluid rises into the lattice of cones,
    // each leaning toward whatever pulls. In the frost's world they stay low,
    // so the frost reads deep, never grey. A cone's flank shows the
    // softbox's crisp silver streak up and left, the strip's cobalt sliver
    // down and right.
    float amp = smoothstep(0.14, 1.0, field) * (spread > 0.0 ? 0.45 : 1.0);
    if (amp > 0.0) {
        vec2 q = hexOffset(px / CELL) + pull * (0.12 * amp * inversesqrt(max(dot(pull, pull), 1.44e-4 * pixel2 * pixel2)));
        float r2 = 4.0 * dot(q, q) + 0.0064, ir = inversesqrt(r2);
        float base = 0.25 + amp * (0.7 + 0.2 * amp);
        slope -= q * (amp * SPIKE * 2.0 * ir * (1.0 - smoothstep(0.3 * base, base, r2)));
        float s2 = dot(slope, slope);
        float az = -dot(slope, KEY) * inversesqrt(max(s2, 1e-8));
        // The streak's edge a pixel wide: the azimuth turns fastest at the tip.
        float aa = max(0.02, 0.6 * max(spread, 0.8) * ir / CELL);
        float key = clamp((az - 0.955) / aa, 0.0, 1.0) * smoothstep(0.01, 0.045, s2);
        float rim = clamp((-az - 0.95) / aa, 0.0, 1.0) * smoothstep(0.045, 0.14, s2);
        float body = max(az, 0.0);
        body *= body;
        col = OBSIDIAN * (1.0 + 4.0 * clamp(0.5 - 7.0 * dot(slope, KEY) / (1.0 + s2), 0.0, 1.0))
            + (COBALT * 0.06 + ICE * 0.10 * body * body) * min(s2 * 6.0, 1.0)
            + SILVER * key * (0.6 + 0.4 * min(s2, 1.0)) + COBALT * rim * 0.7;
    }

    // The focused window's induction sheen, breathing along its edge.
    if (dFocus > 0.0 && dFocus < 90.0) {
        float x = 1.0 - dFocus / 90.0;
        light += ICE * x * x * x * focusAlpha * (0.10 + 0.04 * sin(cycle(10.0) * TAU) + 0.16 * voice + 0.3 * windowFlare(focusedIndex, 0.7));
    }
    // A machined hairline under the bar.
    float below;
    if (atBar(px, below)) light += SILVER * glowLine(abs(below), 1.1) * 0.22;

    col += light * (1.0 - col);
    // Drawn coarse (spread above 0) the world is the glass's alone: held
    // under it. At full size it is drawn only where no frosted glass covers it.
    return vec4(spread > 0.0 ? underGlass(col) : col, 1.0);
}

// A chrome meniscus climbing each window's bevel: the tray bent through the
// glass's side, a bright rim lit from the softbox's side, and for the focused
// window a cobalt halo.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 22.0) return vec4(0.0);
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    bool focus = w.i == focusedIndex;
    float side = glassSide(d, 7.5);
    vec3 behind = worldAt(px - n * (5.5 + 6.5 * side)).rgb;
    float rim = 1.0 - smoothstep(0.4, 1.7, abs(d - 0.5));
    float keyLit = max(dot(n, KEY), 0.0);
    float stripLit = max(-dot(n, KEY), 0.0);
    keyLit *= keyLit * keyLit;
    stripLit *= stripLit;
    float flare = focus ? windowFlare(w.i, 0.7) : 0.0;
    vec3 metal = focus
        ? mix(ICE * 0.7, SILVER * 1.15, keyLit) + COBALT * stripLit * (0.5 + 0.6 * flare)
        : mix(vec3(0.18, 0.22, 0.31), vec3(0.50, 0.57, 0.70), keyLit);
    float halo = focus ? exp(-max(d, 0.0) / 9.0) * step(0.0, d) * (0.16 + 0.12 * w.lift + 0.22 * flare) : 0.0;
    vec3 col = behind * 1.3 * side * 0.8 + metal * rim * (0.85 + 0.35 * keyLit) + COBALT * halo;
    float a = clamp(max(max(side * 0.8, rim), halo), 0.0, 1.0);
    return vec4(col, a);
}
