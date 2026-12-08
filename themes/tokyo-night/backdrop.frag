// omarchy-cinema contract 18
// Tokyo Night: the wallpaper Omarchy shows, its neon twilight kept clear and
// brought to life behind the glass. It breathes slowly between indigo and
// violet and leans away from the focused window, recessed behind the
// windows; out-of-focus city lights drift down the wet glass in front of it,
// brighter as you speak. Every window is a pane of dark indigo glass: a blue
// and violet glint slides round its edge as a reflection would, it casts a
// soft shadow down onto the wallpaper, and the focused one wears an electric
// blue aura. Behind the glass the wallpaper leans toward Storm indigo and its
// light folds under the glass's ceiling in its own hue, so every pane reads
// as Tokyo Night glass with the neon clear through it and text reads easily
// (specs/depth.md).

const vec3 BLUE = vec3(0.478, 0.635, 0.969);   // #7aa2f7
const vec3 VIOLET = vec3(0.733, 0.604, 0.969); // #bb9af7
const vec3 CYAN = vec3(0.490, 0.812, 1.0);     // #7dcfff
const vec3 NIGHT = mix(BLUE, VIOLET, 0.3);
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

// The light the glass reads: each colour's chroma raised by half in linear
// light and drawn a quarter of the way toward Storm indigo at its own
// luminance, so a pane over a sunset reads as Tokyo Night glass and never as
// muddy red, then each colour brighter than KNEE folded smoothly under
// CEILING, keeping its hue, so the neon reads through the glass and the
// glass holds muted text at 4.5:1 over any wallpaper.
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

// Where the wallpaper is read for px: zoomed 3% so it can move, breathing
// 0.8% every 30 s, leaning away from the focused window by 1.2% of its
// distance from the middle.
vec2 recessed(vec2 px) {
    vec2 c = resolution * 0.5;
    float zoom = 1.03 + 0.008 * sin(cycle(30.0) * TAU);
    vec2 lean = (c - focused.xy - focused.zw * 0.5) * 0.012 * focusAlpha;
    return c + (px - c) / zoom + lean;
}

// The neon of window i's aura, round its edge (0 to 1 from its top left).
vec3 aura(float along) {
    return mix(BLUE, VIOLET, 0.5 + 0.5 * sin((along - cycle(20.0)) * TAU));
}

// City lights drifting down the wet glass: 150 px cells sliding two cells
// every 30 s (seamless: the grid repeats), one in five a soft disc with a
// brighter rim, as bokeh is.
vec3 bokeh(vec2 px) {
    vec2 p = px + orbit(60.0, 20.0) - vec2(0.0, cycle(30.0) * 300.0);
    vec2 cell = floor(p / 150.0);
    float seed = hash(cell);
    vec2 at = (cell + 0.3 + 0.4 * vec2(hash(cell + 3.1), hash(cell + 7.7))) * 150.0;
    float r = 8.0 + 18.0 * hash(cell + 1.9);
    float d = length(p - at);
    float disc = 1.0 - smoothstep(r - 2.0 - spread, r + spread, d);
    float rim = exp(-abs(d - r + 1.5) / (1.2 + spread)) * 0.6;
    float twinkle = 0.65 + 0.35 * sin(cycle(10.0) * TAU + seed * 40.0);
    vec3 ink = mix(BLUE, mix(VIOLET, CYAN, step(0.6, hash(cell + 5.3))), hash(cell + 9.1));
    return ink * step(0.8, seed) * (disc * 0.5 + rim) * twinkle;
}

// What happened lately, answered at px.
vec3 answers(vec2 px) {
    vec3 light = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.4) break;
        if (kind == CLOSE) {
            // A violet ring spreads where the window was.
            float front = closingFront(px, e);
            light += VIOLET * glowLine(front, 1.5) * 0.7 * swell(age, 0.1, 1.2);
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0) continue;
        if (kind == LAND) {
            // A ripple spreads across the wet street from where it landed.
            light += CYAN * glowLine(abs(d - age * 260.0), 1.5) * 0.6 * (1.0 - smoothstep(0.0, 1.2, age)) * e.w;
        } else if (kind == OPEN) {
            light += BLUE * glowLine(openingFront(d, min(age, 0.7)), 1.5) * 0.6 * swell(age, 0.1, 0.7);
        } else if (kind == FOCUS) {
            light += BLUE * 0.45 * focusWarmth(d, e);
        }
    }
    return light;
}

vec4 backdrop(vec2 px) {
    // One pass over the windows: the glass px is behind, their shadows cast
    // down onto the wallpaper, a glint sliding round each edge, and a moving
    // window's neon trail.
    Seen seen = UNSEEN;
    float shadow = 0.0, focusRounding = 0.0;
    vec3 light = vec3(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        shadow = max(shadow, windowShadow(px, w, vec2(0.1, 1.0), 14.0 + 24.0 * w.lift, 22.0 + 26.0 * w.lift));
        if (w.i == focusedIndex) focusRounding = w.rounding;
        if (w.d > 0.0 && w.d < 40.0) {
            float along = around(px, w.rect);
            float k = fract(along - cycle(12.0) - float(w.i) * 0.29) - 0.5;
            light += aura(along) * exp(-k * k * 900.0) * exp(-w.d / 5.0) * 0.5 * w.alpha;
        }
        float speed = length(w.velocity);
        if (speed > 40.0 && w.d > 0.0) {
            float s = wakeStrength(w, 1400.0);
            vec2 c = w.rect.xy + w.rect.zw * 0.5;
            vec2 ab = -w.velocity * 0.25;
            float t = clamp(dot(px - c, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
            float dd = max(rectDistance(px - ab * t, w.rect, w.rounding), 0.0);
            light += mix(BLUE, VIOLET, t) * exp(-dd / 10.0) * (1.0 - t) * 0.35 * s;
        }
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);

    // The wallpaper, breathing between indigo and violet every 12 s, the sky
    // above it a little more so.
    vec3 col = wallpaperAt(recessed(px));
    float breath = 0.5 + 0.5 * sin(cycle(12.0) * TAU);
    float sky = 1.0 - px.y / resolution.y;
    col *= 1.0 + (0.04 + 0.05 * sky * sky) * mix(vec3(-0.6, -0.8, 1.0), vec3(0.4, -0.7, 1.0), breath);
    // Shaded by the windows, a little vignetted.
    float luma = dot(col, LUMA);
    vec2 v = px / resolution - 0.5;
    col *= (1.0 - 0.55 * shadow) * (1.0 - 0.35 * dot(v, v));

    // The city lights show against the dark of the sky and the street, as
    // bokeh does, and fade over bright cloud where they would read as dust.
    light += bokeh(px) * (0.16 + 0.25 * voice) * (1.0 - inside) * (1.0 - smoothstep(0.2, 0.6, luma));
    if (focusAlpha > 0.0) {
        float fd = rectDistance(px, focused, focusRounding);
        float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.6) : 0.0;
        light += aura(around(px, focused)) * exp(-max(fd, 0.0) / 26.0) * step(0.0, fd) * (0.2 + 0.4 * flare + 0.15 * voice) * focusAlpha;
    }
    light += answers(px) * mix(1.0, 0.6, inside);

    // The glass catches a cool streak.
    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += mix(BLUE, VIOLET, 0.4) * 0.05 * glassStreak(px, o.rect) * o.alpha;
    }

    // Drawn coarse, the world is the glass's alone (its frost and the
    // frames' sides), and all of it is folded to the light the glass reads.
    col += (1.0 - col) * (1.0 - exp(-light));
    return vec4(spread > 0.0 ? underGlass(col) : col, 1.0);
}

// Each window's edge (specs/depth.md, part 2): a dark indigo glass bevel. Its
// top catches a pale light a pixel in, the glass bends the wallpaper through
// its outer pixels, and the focused window's rim burns with the aura.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 30.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    vec3 tint = focus ? aura(around(px, w.rect)) : vec3(0.26, 0.29, 0.43);
    float top = clamp(-n.y, 0.0, 1.0);
    vec3 behind = d < 8.0 ? worldAt(px - n * 9.0).rgb : vec3(0.0);
    float bevel = glassSide(d, 5.0) * (0.65 + 0.35 * top);
    float rim = (1.0 - smoothstep(0.35, 1.3, abs(d - 0.5))) * (focus ? 0.85 : 0.6) * (0.85 + 0.3 * w.lift);
    float catchLight = (1.0 - smoothstep(0.2, 1.0, abs(d + 1.2))) * top * 0.3;
    float glow = focus ? (0.16 * exp(-max(d, 0.0) / 4.0) + 0.12 * exp(-max(d, 0.0) / 16.0)) * step(0.0, d) * (1.0 + 0.4 * w.lift) : 0.0;
    vec3 col = behind * 1.2 * bevel * 0.85 + tint * rim + vec3(0.78, 0.82, 1.0) * catchLight + tint * glow;
    float a = clamp(max(max(bevel * 0.85, rim), catchLight), 0.0, 1.0);
    return vec4(col, a);
}
