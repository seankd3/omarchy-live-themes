// omarchy-cinema contract 19
// Retro 82: Retro 82's own wallpapers, kept crystal clear, played back on a
// warm 1982 deck. The picture breathes a little closer and back once a
// minute and leans toward the focused window; a soft analog sheen sweeps
// across it now and then, and the tape's rows show only where the screen's
// pixels can hold them. The windows stand in the low sunset: each casts its
// shadow down and a little right, the focused one wears a warm amber glow,
// a dragged one leaves amber and teal ghosts of its edge and bends the
// picture behind it, and a landing one makes the tape lose tracking for a
// moment. Each edge bends the picture through it as a prism, amber and teal
// apart, in a chrome trim lit by the sunset. Behind the glass the picture
// keeps its own colours and folds its light just under what the glass can
// show with muted text at 4.5:1, so a low sun glows through the pane and
// never turns flat grey (specs/depth.md).

const vec3 GOLD = vec3(1.0, 0.86, 0.62);
const vec3 EMBER = vec3(0.97, 0.33, 0.15);
const vec3 TEAL = vec3(0.01, 0.51, 0.57);
const float ROW = 4.0; // the tape's rows, in px
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
// The picture's light under the glass, in linear luminance: its own up to
// KNEE, rolling off toward CEILING, a little under the most a pane of glass
// = 0.50 over #05182e shows with muted #8cbfb8 at 4.5:1 on it (0.19), a
// margin left for the frost's dither.
const float KNEE = 0.085, CEILING = 0.17;

// Behind the glass: the picture's colour a touch richer, so the navy of the
// pane does not wash it out, and its light eased under CEILING in its own
// hue, so a low sun or a cream triangle shows as itself, never flat grey.
vec3 underGlass(vec3 c) {
    vec3 l = pow(c, vec3(2.2));
    float y = dot(l, LUMA);
    l = max(mix(vec3(y), l, 1.2), 0.0);
    float held = y < KNEE ? y : KNEE + (CEILING - KNEE) * (1.0 - exp((KNEE - y) / (CEILING - KNEE)));
    return pow(l * held / max(dot(l, LUMA), 1e-6), vec3(1.0 / 2.2));
}

// The tape's rows at y, their swing the mean over the width each pixel
// stands for (contract.glsl's spread), so the frost never beats against them.
float rows(float y) {
    float a = 3.14159265 * spread / ROW + 1e-4;
    return 0.5 + 0.5 * cos(y / ROW * TAU) * max(sin(a) / a, 0.0);
}

// Where the picture is read for px: breathing 1.2 to 1.8% closer once a
// minute round the screen's middle, leaning up to 10 px toward the focused
// window, and bent by `stir`. The lean stays inside the breath's margin, so
// the picture's edge never shows.
vec2 lens(vec2 px, vec2 stir) {
    vec2 mid = resolution * 0.5;
    float zoom = 0.015 + 0.003 * sin(cycle(60.0) * TAU);
    vec2 lean = (focused.xy + focused.zw * 0.5 - mid) / resolution * vec2(14.0, 9.0) * focusAlpha;
    return mid + (px - mid) * (1.0 - zoom) + lean + stir;
}

// What happened lately, answered at px: the light it gives, and how far it
// shifts the picture (`stir`, px).
vec3 answers(vec2 px, out vec2 stir) {
    vec3 light = vec3(0.0);
    stir = vec2(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.5) break;
        if (kind == CLOSE) {
            // Dusk: a teal ring spreads where the window was and fades.
            float front = closingFront(px, e);
            if (front > 100.0) continue;
            light += mix(TEAL, GOLD, 0.25) * (glowLine(front, 1.2) * 0.45 + 0.05 * exp(-front / 30.0)) * swell(age, 0.1, 1.0);
            continue;
        }
        vec4 rect = impulseRect(k);
        float d = rectDistance(px, rect, 0.0);
        if (kind == LAND) {
            // Tracking: for half a second the rows round the window slip
            // sideways, a band rolling down through them, and settle.
            if (age > 0.5 || d > 120.0) continue;
            float fade = (1.0 - age / 0.5) * e.w * exp(-max(d, 0.0) / 60.0);
            float band = exp(-abs(px.y - rect.y - age / 0.5 * rect.w) / 18.0);
            stir.x += (sin(px.y * 0.21 + age * 40.0) * 2.0 + band * 7.0) * fade;
            light += mix(accent, GOLD, 0.3) * band * 0.12 * fade;
        } else if (kind == OPEN) {
            // Sunrise: warm light rises round the window as it opens.
            if (age > 0.9 || d < -2.0) continue;
            light += mix(accent, GOLD, 0.4) * (glowLine(openingFront(d, min(age, 0.7)), 1.2) * 0.4 + 0.18 * exp(-d / 40.0)) * swell(age, 0.12, 0.9);
        } else if (kind == FOCUS) {
            if (d < 0.0) continue;
            light += accent * 0.35 * focusWarmth(d, e);
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    // One pass over the windows: the glass this point is behind, the shadows
    // the low sun throws down and a little right (longer as focus lifts a
    // window), and a moving window's prism wake: amber and teal ghosts of its
    // edge where it was 0.04 and 0.08 s ago, the picture bent behind it.
    Seen seen = UNSEEN;
    float shadow = 0.0, focusRounding = 0.0;
    vec2 stir = vec2(0.0);
    vec3 trail = vec3(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        shadow = max(shadow, windowShadow(px, w, vec2(0.3, 1.0), 14.0 + 26.0 * w.lift, 16.0 + 26.0 * w.lift));
        if (length(w.velocity) > 40.0 && w.d > 0.0) {
            float s = wakeStrength(w, 1500.0);
            float amber = glowLine(abs(rectDistance(px, ago(w, 0.04), w.rounding)), 1.1);
            float teal = glowLine(abs(rectDistance(px, ago(w, 0.08), w.rounding)), 1.1);
            trail += (accent * amber + TEAL * 1.4 * teal) * 0.5 * s;
            float bend = s * exp(-max(rectDistance(px, ago(w, 0.08), w.rounding), 0.0) / 50.0) * exp(-w.d / 90.0);
            stir -= w.velocity / max(length(w.velocity), 1.0) * 6.0 * bend;
        }
        if (w.i == focusedIndex) focusRounding = w.rounding;
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    vec2 answered_stir;
    vec3 answered = answers(px, answered_stir);

    vec3 col = wallpaperAt(lens(px, stir + answered_stir));

    // The deck: its rows faint, and a soft warm sheen sweeping across the
    // picture on the diagonal every twenty seconds, brighter as you speak.
    float across = dot(px / resolution, vec2(0.6, 0.4));
    float sheen = exp(-pow((fract(across - cycle(20.0)) - 0.5) * 7.0, 2.0));
    col *= (0.98 + 0.02 * rows(px.y)) * (1.0 + (0.04 + 0.06 * voice) * sheen);
    col *= 1.0 - 0.5 * shadow;

    // The focus: a warm sunset glow round the focused window, as present
    // as it, swelling as it takes the focus and as you speak.
    vec3 light = vec3(0.0);
    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        if (fd > -1.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
            float low = smoothstep(focused.y, focused.y + focused.w, px.y);
            vec3 sun = mix(GOLD, mix(accent, EMBER, 0.3), low);
            light += sun * (exp(-fd / 26.0) * (0.24 + 0.4 * flare) + exp(-fd / 100.0) * 0.08 * voice) * step(0.0, fd) * focusAlpha;
        }
    }
    light += trail * (1.0 - inside);
    light += answered * mix(1.0, 0.6, inside);

    // The glass catches the sunset low on it and the sky high on it.
    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        vec4 r = o.rect;
        light += (mix(accent, EMBER, 0.3) * 0.05 * exp(-(r.y + r.w - px.y) / 120.0) + GOLD * 0.025 * glassStreak(px, r)) * o.alpha;
    }

    // The bar rests on a fine amber line, with a teal one under it.
    float underBar;
    if (atBar(px, underBar)) {
        light += accent * glowLine(abs(underBar), 1.0) * 0.3;
        light += TEAL * glowLine(abs(underBar - 3.0), 0.8) * 0.25;
    }

    vec2 vignette = px / resolution - 0.5;
    col *= 1.0 - 0.3 * dot(vignette, vignette);
    col += (1.0 - col) * (1.0 - exp(-light * 1.3));
    // On the screen the picture folds behind each pane. The world drawn for
    // the frost folds past each pane and under the bar as far as the frost's
    // blur reaches, so a pane's edge never frosts the bright picture beside it.
    float fold = inside;
    if (spread > 0.0) fold = 1.0 - smoothstep(12.0, 40.0, min(seen.nearest, reserved.x > 0.0 ? px.y - reserved.x : FAR));
    if (fold > 0.0) col = mix(col, underGlass(col), fold);
    return vec4(col, 1.0);
}

// Each window's edge (specs/depth.md, part 2): a slab of 80s smoked acrylic
// in a chrome trim. Its outer pixels bend the picture behind it as a prism,
// amber pulled further than teal. Its rim is a crisp hairline with a teal
// ghost a few pixels out, as the bar's line has: sunset on the focused
// window, gold high on it and ember low, and teal at rest. The trim's top
// catches the light, a glint runs slowly round it, and a small 45 degree cut
// crosses each corner, as on the hardware of the day.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 20.0) return vec4(0.0);
    vec4 r = w.rect;
    vec2 n = edgeNormal(px, r, w.rounding);
    bool focus = w.i == focusedIndex;
    float low = clamp((px.y - r.y) / max(r.w, 1.0), 0.0, 1.0);
    float top = clamp(-n.y, 0.0, 1.0);
    float side = glassSide(d, 6.0);
    vec3 behind = vec3(worldAt(px - n * 11.0).r, worldAt(px - n * 8.0).g, worldAt(px - n * 5.0).b);

    float k = fract(around(px, r) - cycle(14.0) - float(w.i) * 0.37) - 0.5;
    float glint = exp(-k * k * 1600.0) * (focus ? 1.0 : 0.6);
    vec3 sun = mix(mix(GOLD, accent, 0.4), EMBER, 0.6 * low);
    vec3 tint = focus ? sun : mix(TEAL, vec3(0.55, 0.75, 0.72), 0.35);
    tint = mix(tint, vec3(1.0, 0.95, 0.85), 0.15 * top + 0.55 * glint);
    float rim = (1.0 - smoothstep(0.6, 1.5, abs(d - 0.5))) * (focus ? 1.0 : 0.8);
    float ghost = (1.0 - smoothstep(0.2, 1.0, abs(d - 3.2))) * (focus ? 0.5 : 0.3);
    vec2 q = abs(px - r.xy - r.zw * 0.5) - r.zw * 0.5;
    float cut = abs(q.x + q.y - 9.0) * 0.7071;
    float token = (1.0 - smoothstep(0.5, 1.5, cut)) * step(-1.0, q.x) * step(-1.0, q.y) * step(q.x, 10.0) * step(q.y, 10.0) * (focus ? 1.0 : 0.55);

    // Layered from the glass's side out: the prism, the teal ghost, the
    // rim and its corner cuts; then the light they spill past the trim,
    // added, so the rim keeps its own colour.
    vec4 edge = vec4(behind * (focus ? 1.2 : 0.95), 1.0) * side * 0.85;
    edge = vec4(TEAL * ghost, ghost) + edge * (1.0 - ghost);
    float trim = max(rim, token);
    edge = vec4(mix(tint, mix(tint, GOLD, 0.3), token) * trim, trim) + edge * (1.0 - trim);
    float past = smoothstep(1.0, 2.5, d), out_ = max(d, 0.0);
    vec3 spill = (focus ? sun * (0.42 + 0.3 * windowFlare(w.i, 0.6)) * exp(-out_ / 8.0) : vec3(0.0)) + tint * glint * exp(-out_ / 5.0) * 0.4;
    return vec4(edge.rgb + spill * past, edge.a);
}
