// omarchy-cinema contract 19
// Lumon: the severed floor's own wallpaper, kept razor-clear, seen on a
// corporate CRT under the ceiling's fluorescent panels. The picture breathes
// a little closer and back once a minute and leans toward the focused window;
// the panels hum, a faint refresh band rolls down the tube, and its phosphor
// rows show only where the screen's pixels can hold them. Windows stand in
// the panels' light and cast their shadow straight down; the focused one
// blooms ice-blue inside four refinement brackets, a moving one bends the
// picture behind it, and speech brightens the tube round the focus. Behind
// the glass the picture keeps its own cool colours, its light eased just
// under what the glass can show and still hold muted text at 4.5:1, so the
// globe and the lettering read through a pane and never turn to flat grey
// (specs/depth.md).

const vec3 ICE = vec3(0.80, 0.94, 1.0);
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
const float ROW = 3.0; // the phosphor rows' spacing, in px

// The most light the world may show behind the glass, in linear luminance.
// glass.glsl holds muted text (#86b7d8) at 4.5:1: over glass 0.5 of the
// background it lets the frost reach 0.135 before it pulls a pixel toward
// grey. This sits under that, for the frost's dither.
const float CEILING = 0.115;

// Behind the glass: the colour keeps its hue, drawn a sixth of the way to
// the phosphor, and its light eases from half the ceiling up to it, so it
// never passes it.
vec3 settled(vec3 c) {
    float y0 = dot(c, LUMA);
    c = mix(c, accent * y0 / dot(accent, LUMA), 0.16);
    vec3 l = pow(max(c, 0.0), vec3(2.2));
    float y = dot(l, LUMA), knee = CEILING * 0.5;
    float held = y < knee ? y : knee + (CEILING - knee) * (1.0 - exp(-(y - knee) / (CEILING - knee)));
    return pow(l * (held / max(y, 1e-6)), vec3(1.0 / 2.2));
}

// The phosphor rows at y: a soft cosine whose swing is the mean over the
// width each pixel stands for (contract.glsl's spread), so the frost's coarse
// world draws them as their even glow and never beats against its pixels.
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

// The terminal answering what happened lately, at px: the light it draws,
// and how far it bends the picture (`stir`, px).
vec3 answers(vec2 px, out vec2 stir) {
    vec3 light = vec3(0.0);
    stir = vec2(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.4) break;
        if (kind == CLOSE) {
            // Binned: one fine ring carries the window's light out.
            float front = closingFront(px, e);
            if (front > 90.0) continue;
            light += ICE * glowLine(front, 1.0) * 0.3 * swell(age, 0.08, 1.1);
            continue;
        }
        vec4 rect = impulseRect(k);
        float d = rectDistance(px, rect, 0.0);
        if (kind == LAND) {
            // The tube refreshes where the window settles: one bright row
            // sweeps down over it and a little past, and the picture round it
            // gives once.
            if (age > 0.9) continue;
            float y = rect.y - 30.0 + age / 0.9 * (rect.w + 60.0);
            float across = max(rect.x - px.x, px.x - rect.x - rect.z);
            float band = exp(-abs(px.y - y) / 5.0) * (1.0 - smoothstep(0.0, 140.0, across));
            light += ICE * band * 0.5 * e.w * (1.0 - age / 0.9);
            vec2 out_ = normalize(px - rect.xy - rect.zw * 0.5 + 1e-3);
            stir += out_ * 4.0 * exp(-max(d, 0.0) / 50.0) * exp(-age * 5.0) * e.w;
        } else if (kind == OPEN) {
            // Assigned: a fine line settles onto the window's edge.
            if (age > 0.7 || d < -2.0) continue;
            light += ICE * glowLine(openingFront(d, age), 1.0) * 0.35 * swell(age, 0.1, 0.7);
        } else if (kind == FOCUS) {
            // The window's edge cools to ice.
            if (d < 0.0) continue;
            light += ICE * 0.3 * focusWarmth(d, e);
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    // One pass over the windows: the glass this point is behind, the shadow
    // each casts straight down from the ceiling (deeper and softer as focus
    // lifts it), and how a moving window bends the picture behind it.
    Seen seen = UNSEEN;
    float shadow = 0.0, wake = 0.0, focusRounding = 0.0;
    vec2 stir = vec2(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        shadow = max(shadow, windowShadow(px, w, vec2(0.0, 1.0), 8.0 + 16.0 * w.lift, 12.0 + 22.0 * w.lift));
        if (length(w.velocity) > 40.0 && w.d > 0.0) {
            float s = wakeStrength(w, 1400.0) * exp(-max(rectDistance(px, ago(w, 0.08), w.rounding), 0.0) / 50.0) * exp(-w.d / 90.0);
            stir -= w.velocity / max(length(w.velocity), 1.0) * 6.0 * s;
            wake += s;
        }
        if (w.i == focusedIndex) focusRounding = w.rounding;
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    vec2 answered_stir;
    vec3 answered = answers(px, answered_stir);

    vec3 col = wallpaperAt(lens(px, stir + answered_stir));

    // The panels hum a little, and a soft refresh band rolls down the tube
    // every twelve seconds; its rows hold where the pixels can show them.
    float hum = 1.0 + 0.015 * sin(cycle(12.0) * TAU) + 0.04 * voice;
    float roll = exp(-abs(fract(px.y / resolution.y - cycle(12.0)) - 0.5) * 40.0);
    col *= hum * (0.985 + 0.015 * rows(px.y)) * (1.0 + 0.035 * roll);

    // The ceiling's light: the shadows fall straight down, the seams of the
    // picture a moving window leaves glow faintly.
    col *= 1.0 - 0.5 * shadow;
    vec3 light = ICE * 0.03 * exp(-px.y / (resolution.y * 0.5));
    light += mix(accent, ICE, 0.5) * min(wake, 1.0) * 0.05;

    // The focus blooms ice-blue round its window, swelling as it takes the
    // focus and as you speak.
    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        if (fd > -1.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
            float breath = 0.5 + 0.5 * sin(cycle(6.0) * TAU);
            light += mix(accent, ICE, 0.4) * (exp(-fd / 16.0) * (0.14 + 0.4 * flare + 0.04 * breath) + exp(-fd / 90.0) * (0.04 + 0.1 * voice)) * step(0.0, fd) * focusAlpha;
        }
    }
    light += answered * mix(1.0, 0.6, inside);

    // The glass catches the panels: a cool band along each window's upper
    // glass and a faint streak across it. Only the glass shows it.
    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += ICE * (0.025 * glassStreak(px, o.rect) + 0.04 * exp(-(px.y - o.rect.y) / 70.0)) * o.alpha;
    }

    // The bar rests on a fine line of the tube's light.
    float below;
    if (atBar(px, below)) {
        light += ICE * glowLine(abs(below), 1.0) * 0.25;
    }

    // The tube's face falls off a little toward its rounded edge.
    float tube = rectDistance(px, vec4(vec2(0.0), resolution), 160.0);
    col *= 1.0 - 0.18 * smoothstep(-resolution.y * 0.35, 0.0, tube);

    // Settled behind the glass. Drawn coarse (spread above 0), the world is
    // the glass's alone, so all of it settles there and the frost never
    // blurs unsettled light in at an edge; the screen round each window
    // shows the tube as it is.
    col += (1.0 - col) * (1.0 - exp(-light * 1.2));
    float behind = spread > 0.0 ? 1.0 : inside;
    if (behind > 0.0) col = mix(col, settled(col), behind);
    return vec4(col, 1.0);
}

// The four brackets the refiner's cursor draws round what it selects, one at
// each corner of `rect`, `gap` px outside it, each arm 16 px: the distance to
// the nearest.
float brackets(vec2 px, vec4 rect, float gap) {
    vec2 p = abs(px - rect.xy - rect.zw * 0.5);
    vec2 c = rect.zw * 0.5 + gap;
    return min(segment(p, c, c - vec2(16.0, 0.0)), segment(p, c, c - vec2(0.0, 16.0)));
}

// Each window's edge (specs/depth.md, part 2): the bevel of a mid-century
// terminal, frosted like the floor's corridor glass. The picture bends
// through the outer few pixels of the glass; the panels light its upper rim
// and its lower one sinks into shade. The focused window's rim is a crisp
// phosphor line, set off from its bloom by a dark keyline, and the refiner's
// brackets hold its corners: they open out as it takes the focus and settle
// back in, and trail a little behind it as it is dragged.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    bool focus = w.i == focusedIndex;
    if (d < -2.0 || d > (focus ? 44.0 : 24.0)) return vec4(0.0);
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float up = 0.5 - 0.5 * n.y;
    float side = glassSide(d, 5.0);
    vec3 behind = worldAt(px - n * (4.0 + 6.0 * side)).rgb;
    vec4 edge = vec4(mix(behind * 1.1, ICE * (0.22 + 0.2 * up), 0.16) * side * 0.85, side * 0.85);
    float rim = 1.0 - smoothstep(0.6, 1.6, abs(d - 0.5));
    if (!focus) {
        vec3 bevel = mix(vec3(0.17, 0.27, 0.33), vec3(0.62, 0.74, 0.82), up);
        return vec4(bevel * rim, rim) + edge * (1.0 - rim);
    }
    float flare = windowFlare(w.i, 0.6);
    float key = (1.0 - smoothstep(0.4, 1.2, abs(d - 2.2))) * 0.55;
    edge *= 1.0 - key;
    edge.a += key;
    vec3 tint = mix(accent, ICE, 0.4 + 0.35 * up) * (0.9 + 0.2 * w.lift);
    edge = vec4(tint * rim, rim) + edge * (1.0 - rim);

    vec2 trail = clamp(w.velocity * 0.012, vec2(-8.0), vec2(8.0));
    float b = brackets(px + trail, w.rect, 8.0 + 14.0 * flare);
    float mark = (1.0 - smoothstep(0.5, 1.3, b)) * (0.7 + 0.3 * flare);
    edge = vec4(mix(accent, ICE, 0.5) * mark, mark) + edge * (1.0 - mark);
    float bloom = exp(-max(d - 3.0, 0.0) / 10.0) * step(3.0, d) * (0.16 + 0.1 * w.lift + 0.25 * flare);
    return vec4(edge.rgb + accent * bloom + accent * exp(-b / 3.0) * 0.18, edge.a);
}
