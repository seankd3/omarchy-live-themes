// omarchy-cinema contract 19
// Flexoki Light: ink on vellum, on a writing desk in the morning. The
// wallpaper Omarchy shows is the sheet on the desk, breathing a hair closer
// and back and leaning toward the focus; its fibres breathe faintly in the
// light and a slow sunbeam sweeps across it through a mullioned window.
// Windows are vellum sheets lying on the desk with long soft sun shadows,
// the artwork reading through each as soft graphite.
// Opening one, a pen inks its outline; closing one leaves a fading ink wash;
// a landing lifts the grain; dragging smudges graphite behind the sheet;
// dictation sets dust motes glinting in the sunbeam. Focus is cobalt ink,
// one crisp rule feathered into the paper fibres.

const vec3 PAPER = vec3(1.0, 0.988, 0.941);
const vec3 BASE300 = vec3(0.718, 0.710, 0.675);
const vec3 BASE600 = vec3(0.435, 0.431, 0.412);
const vec3 INK = vec3(0.063, 0.059, 0.059);
const vec3 COBALT = vec3(0.125, 0.369, 0.651);
const vec3 OCHRE = vec3(0.816, 0.635, 0.082);
const vec3 SUNLIGHT = vec3(1.0, 0.982, 0.918);
const vec2 SUN = vec2(-0.55, -0.83);
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

// How deep the ink may be under the vellum, 0 paper to 1 black ink: at glass
// 0.55 over Flexoki paper, muted text (base-700) keeps 4.5:1 on the frost of
// ink this deep with room for the dither. Ink deeper than KNEE bends
// smoothly toward CEILING; paper and pencil-light work stay as drawn.
const float KNEE = 0.2;
const float CEILING = 0.36;

// How much of the fine work (grain, stipple, motes) the frost can carry:
// none once a pixel takes the mean over a few px.
float fineness() {
    return 1.0 - smoothstep(0.8, 3.0, spread);
}

// The sunbeam: a broad warm band through a window, its two panes split by a
// soft mullion, sweeping slowly across the desk. 1 in full sun.
float sunbeam(vec2 px) {
    vec2 across = normalize(vec2(0.83, -0.55));
    float s = dot(px / resolution.y, across) - 0.16 * sin(cycle(120.0) * TAU) - 0.05 * sin(cycle(600.0) * TAU);
    float beam = smoothstep(-0.05, 0.14, s) * (1.0 - smoothstep(0.55, 0.80, s));
    float mullion = exp(-pow((s - 0.33) / 0.018, 2.0));
    return beam * (1.0 - 0.55 * mullion);
}

// The wallpaper at q as the desk holds it: 2% closer than Omarchy draws it,
// so it can lean, breathing 0.5% closer and back every 30 s; four taps a
// pixel on the exposed desk so the orb's stipple stays dots, one tap under
// frost where the blur washes out sub-pixel jitter.
vec3 room(vec2 q, bool fast) {
    vec2 c = resolution * 0.5;
    vec2 at = c + (q - c) / (1.02 + 0.005 * sin(cycle(30.0) * TAU));
    if (fast) return wallpaperAt(at);
    return 0.25 * (wallpaperAt(at + vec2(-0.125, -0.375)) + wallpaperAt(at + vec2(0.375, -0.125))
                 + wallpaperAt(at + vec2(0.125, 0.375)) + wallpaperAt(at + vec2(-0.375, 0.125)));
}

// Where the desk leans: a few px toward the focus and against how fast it
// moves, as the eye follows it.
vec2 lean() {
    vec2 toward = (focused.xy + focused.zw * 0.5 - resolution * 0.5) * 0.008 * focusAlpha;
    vec2 p = toward - focusVelocity() * 0.005;
    float len = length(p);
    return len > 10.0 ? p * 10.0 / len : p;
}

// The desk at q: the wallpaper as vellum, its fibres breathing faintly in
// the light, the sunbeam warming what it crosses and the rest of the room a
// shade cooler.
vec3 desk(vec2 px, vec2 q, bool fast, out float beam) {
    vec3 col = room(q, fast);
    float fine = fineness();
    float fibre = fine > 0.0 ? noise(px * vec2(0.08, 0.9)) * 0.6 + noise(px * 0.21 + 7.0) * 0.4 : 0.5;
    float pulp = noise(px * 0.012 + orbit(60.0, 0.8));
    float breath = 0.5 + 0.5 * sin(cycle(12.0) * TAU);
    col *= 1.0 - (0.012 + 0.008 * breath) * (pulp + mix(0.5, fibre, fine) - 0.6);

    beam = sunbeam(px);
    col = mix(col * vec3(0.975, 0.968, 0.950), min(col * vec3(1.02, 1.01, 0.985), SUNLIGHT) + SUNLIGHT * 0.02, beam * 0.9);
    return col;
}

// Vellum: under a sheet the artwork reads through as it is drawn, and only
// its deepest ink lifts toward the paper, along the line from paper to that
// ink, so black stays warm graphite and never turns grey. Drawn coarse
// (spread above 0), the world is the glass's alone, so all its ink lifts
// there and the glass's blur never finds unlifted ink at an edge; the
// screen round each sheet shows the artwork as it is drawn. The film's own
// strokes draw over it as they are.
vec3 vellum(vec3 col, float nearest) {
    float depth = dot(PAPER - col, LUMA) / dot(PAPER - INK, LUMA);
    if (depth <= KNEE) return col;
    float held = KNEE + (CEILING - KNEE) * (1.0 - exp(-(depth - KNEE) / (CEILING - KNEE)));
    return mix(col, PAPER - (PAPER - col) * (held / depth), spread > 0.0 ? 1.0 : 1.0 - smoothstep(-1.0, 1.0, nearest));
}

// Brief answers: x paper light, y cobalt ink, z graphite wash, w ochre dust.
vec4 answers(vec2 px) {
    vec4 a = vec4(0.0);
    float fine = fineness();
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        float age = e.z;
        if (age > 1.4) break;
        int kind = impulseKinds[k];
        if (kind == CLOSE) {
            // An ink wash spreading where it was, its rim feathered by the
            // paper and drying to nothing.
            float feather = (noise(px * 0.09) - 0.5) * 14.0 * mix(0.5, 1.0, fine);
            float front = abs(length(px - e.xy) - 30.0 - age * 190.0 + feather);
            if (front > 90.0) continue;
            float g = swell(age, 0.12, 1.3);
            a.z += (exp(-front / 4.0) * 0.55 + exp(-front / 30.0) * 0.18) * g;
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < -2.0 || d > 420.0) continue;
        if (kind == OPEN) {
            // A pen inks the window's outline once round, from its top left.
            if (age > 1.0) continue;
            float drawn = step(around(px, impulseRect(k)), smoothstep(0.0, 0.55, age));
            float g = 1.0 - smoothstep(0.55, 1.0, age);
            a.y += (1.0 - smoothstep(0.6, 1.6, abs(d - 5.0))) * drawn * 0.75 * g;
        } else if (kind == LAND) {
            float front = d - age * 480.0;
            float g = exp(-age * 2.6) * e.w;
            a.x += exp(-abs(front) / 36.0) * 0.55 * g;
            a.w += exp(-abs(front - 18.0) / 22.0) * 0.30 * g * mix(0.6, noise(px * 0.3), fine);
        } else if (kind == FOCUS) {
            a.y += 0.40 * focusWarmth(d, e);
        }
    }
    return a;
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float shadow = 0.0, smudge = 0.0, focusRounding = 0.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        // A sheet's long soft shadow, away from the sun, longer as it lifts.
        shadow = max(shadow, windowShadow(px, w, -SUN, 9.0 + 16.0 * w.lift, 12.0 + 22.0 * w.lift));
        // Dragged, a sheet's trailing edges smudge graphite where they were.
        float k = wakeStrength(w, 1100.0);
        if (k > 0.0) {
            vec4 then = ago(w, 0.1);
            float was = rectDistance(px, then, w.rounding);
            float trailing = smoothstep(0.1, -0.6, dot(edgeNormal(px, then, w.rounding), normalize(w.velocity)));
            smudge = max(smudge, k * trailing * exp(-abs(was + 3.0) / 7.0) * smoothstep(0.0, 14.0, w.d));
        }
        if (w.i == focusedIndex) focusRounding = w.rounding;
    }

    float beam;
    float nearest = seen.nearest;
    bool fast = spread > 0.0 || nearest <= -1.0;
    vec3 col = vellum(desk(px, px - lean(), fast, beam), nearest);
    float fine = fineness();

    // Dictation: dust motes glinting in the sunbeam, the beam warming.
    if (voice > 0.005 && beam > 0.02) {
        col = mix(col, SUNLIGHT * vec3(1.0, 0.99, 0.95), beam * voice * 0.35);
        vec2 drift = px + vec2(0.0, cycle(60.0) * 120.0) + orbit(30.0, 6.0);
        vec2 g = floor(drift / 22.0);
        vec2 at = (g + 0.2 + 0.6 * vec2(hash(g), hash(g + 9.0))) * 22.0;
        float mote = (1.0 - smoothstep(0.4, 1.6, length(drift - at))) * step(0.55, hash(g + 4.0));
        col = mix(col, mix(SUNLIGHT, OCHRE, 0.25), mix(0.06, mote, fine) * beam * voice * 0.9);
    }

    if (nearest > -1.0) {
        vec4 a = impulseCount > 0 ? answers(px) : vec4(0.0);
        col *= mix(vec3(1.0), vec3(0.87, 0.85, 0.81), shadow * (0.62 - 0.22 * beam));
        col = mix(col, BASE600, smudge * 0.30 * mix(0.6, 0.3 + 0.7 * noise(px * vec2(0.06, 0.4)), fine));

        // Cobalt ink feathering into the fibres round the focused sheet.
        float fd = focusAlpha > 0.0 ? rectDistance(px, focused, focusRounding) : FAR;
        if (fd > -1.0 && fd < 30.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.5) : 0.0;
            float fibres = mix(0.75, 0.45 + 0.7 * noise(px * vec2(0.12, 0.5)), fine);
            float bleed = exp(-max(fd, 0.0) / 6.0) * fibres * (0.20 + 0.18 * flare) * focusAlpha;
            col = mix(col, mix(COBALT, PAPER, 0.35), clamp(bleed, 0.0, 0.5));
        }

        float clear = smoothstep(3.0, 9.0, nearest);
        col = mix(col, COBALT, min(a.y, 1.0) * 0.85 * smoothstep(1.0, 3.0, nearest));
        col = mix(col, mix(INK, COBALT, 0.3), min(a.z, 1.0) * 0.35 * clear);
        col = mix(col, OCHRE, min(a.w, 1.0) * 0.35 * clear);
        col = mix(col, SUNLIGHT, min(a.x, 1.0) * 0.7);
    }

    // The bar: a strip of the same paper ruled off with one ink hairline.
    float below;
    if (atBar(px, below)) {
        col = mix(col, PAPER, 0.8 * step(below, 0.0));
        col = mix(col, INK, (1.0 - smoothstep(0.35, 1.0, abs(below - 0.5))) * 0.55);
    }
    return vec4(col, 1.0);
}

// Each window's edge: an editorial hairline in Flexoki's base-300 at rest;
// with focus, one crisp 1.5 px cobalt rule whose ink feathers a few px into
// the paper. The sheet's cut edge catches the sun as a paler line.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 14.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float lit = max(dot(n, SUN), 0.0);
    float flare = windowFlare(w.i, 0.5);

    float edge = glassSide(d, 2.5);
    vec3 cut = mix(worldAt(px + n * 4.0).rgb, PAPER, 0.6 + 0.3 * lit);

    float line = focus
        ? (1.0 - smoothstep(0.75, 1.45, abs(d - 0.75))) * 0.98
        : (1.0 - smoothstep(0.25, 0.95, abs(d - 0.5))) * 0.85;
    vec3 tint = focus ? COBALT : mix(BASE300, BASE600, 0.25 * (1.0 - lit));
    float bleed = focus ? exp(-max(d - 1.5, 0.0) / 3.5) * step(1.5, d) * (0.16 + 0.14 * flare) : 0.0;

    float a = clamp(max(max(edge * 0.55, line), bleed), 0.0, 1.0);
    vec3 col = cut * edge * 0.55 * (1.0 - line) + tint * line + mix(COBALT, PAPER, 0.3) * bleed * (1.0 - line);
    return vec4(min(col, vec3(a)), a);
}
