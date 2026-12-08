// omarchy-cinema contract 18
// Roadster: the 2026 Roadster's cockpit, drawn like a fighter jet's display.
// A floor of red dots runs out to a thin white horizon and rushes toward the
// viewer, with streaks of speed along it. A wireframe wedge turns slowly on
// the floor behind the focused window and glides after it. Every window sits
// in faint red corner brackets; a tighter, brighter lock frame holds the
// focused one, slides to the next window when focus moves, and fades as the
// focus does. The windows stand on the floor in the horizon's light
// (specs/depth.md).

const vec3 WHITE = vec3(1.0, 0.94, 0.94);
const float CAMERA = 15.0; // the eye's height over the floor, in grid cells

// The light the glass reads: each colour's chroma raised by half in linear
// light, then each colour brighter than KNEE folded smoothly under CEILING,
// keeping its hue, so the floor and the wedge glow through the glass in red
// and white-hot, and the glass holds muted text at 4.5:1 over all of it.
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
const float KNEE = 0.06, CEILING = 0.10;
vec3 underGlass(vec3 c) {
    vec3 l = c * c;
    float y = dot(l, LUMA);
    l = max(vec3(y) + (l - y) * 1.5, 0.0);
    y = dot(l, LUMA);
    float over = max(y - KNEE, 0.0);
    float held = y - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    return sqrt(l * held / max(y, 1e-6));
}

// Distance to four corner brackets around a rect pushed out by `gap`, each
// arm `arm` pixels long. Folding into one quadrant draws all four at once.
float brackets(vec2 px, vec4 rect, float gap, float arm) {
    vec2 p = abs(px - rect.xy - rect.zw * 0.5) - rect.zw * 0.5 - gap;
    return min(length(vec2(p.x - clamp(p.x, -arm, 0.0), p.y)), length(vec2(p.x, p.y - clamp(p.y, -arm, 0.0))));
}

// One side of the wedge, nose to tail: the other side mirrors it.
const vec3 SIDE[8] = vec3[8](
    vec3(1.00, 0.06, 0.30),   // nose, low
    vec3(1.04, 0.13, 0.28),   // nose, top
    vec3(0.50, 0.24, 0.44),   // front fender
    vec3(0.20, 0.26, 0.36),   // foot of the windscreen
    vec3(-0.10, 0.40, 0.25),  // roof, front
    vec3(-0.44, 0.37, 0.26),  // roof, back
    vec3(-0.94, 0.25, 0.42),  // tail, top
    vec3(-0.98, 0.07, 0.42)   // tail, low
);

// A point of the wedge as the viewer sees it: turned about its upright axis
// (c and s are the cosine and sine of the turn), seen from 20 degrees above,
// in perspective. xy is on screen (y up) from the wedge's centre, z is depth,
// above zero on the far side.
vec3 view(vec3 p, float c, float s) {
    p = vec3(p.x * c + p.z * s, p.y - 0.2, -p.x * s + p.z * c);
    const float PITCH_C = 0.94, PITCH_S = 0.34;
    p = vec3(p.x, p.y * PITCH_C + p.z * PITCH_S, p.z * PITCH_C - p.y * PITCH_S);
    return vec3(p.xy * 6.0 / (6.0 + p.z), p.z);
}

// The wedge's edge from a to b, as seen: q's squared distance to it, filed
// near (x) or far (y) by its depth.
void edge(inout vec2 d, vec2 q, vec3 a, vec3 b) {
    vec2 ab = b.xy - a.xy, aq = q - a.xy;
    vec2 e = aq - ab * clamp(dot(aq, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    if (a.z + b.z < 0.0) d.x = min(d.x, dot(e, e)); else d.y = min(d.y, dot(e, e));
}

// Distance in pixels to the wedge's near and far edges, the wedge `size`
// pixels to a unit, stood at `at`, turned by `turn` (cosine, sine), its
// corners met one at a time.
vec2 wedge(vec2 px, vec2 at, float size, vec2 turn) {
    float c = turn.x, s = turn.y;
    vec2 q = (px - at) / size * vec2(1.0, -1.0);
    const vec3 MIRROR = vec3(1.0, 1.0, -1.0);
    vec3 l0 = view(SIDE[0], c, s), r0 = view(SIDE[0] * MIRROR, c, s), l = l0, r = r0;
    vec2 d = vec2(FAR);
    // Each side's outline, and ribs joining the sides: across the nose, the
    // windscreen, the roof and the tail (not the fender, which would cut the
    // hood in two).
    edge(d, q, l, r);
    for (int i = 1; i < 8; i++) {
        vec3 nl = view(SIDE[i], c, s), nr = view(SIDE[i] * MIRROR, c, s);
        edge(d, q, l, nl);
        edge(d, q, r, nr);
        if (i != 2) edge(d, q, nl, nr);
        l = nl;
        r = nr;
    }
    edge(d, q, l, l0);
    edge(d, q, r, r0);
    return sqrt(d) * size;
}

// The cockpit answering what happened lately, briefly and softly, at px: the
// light it draws, and how much it lights the floor's dots (`lit`). Typing and
// voice get no answer.
vec3 answers(vec2 px, vec3 red, float horizon, out float lit) {
    vec3 light = vec3(0.0);
    lit = 0.0;
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.2) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            // One red ring spreads where the window was and fades.
            float front = closingFront(px, e);
            if (front > 120.0) continue;
            light += red * (glowLine(front, 1.2) * 0.5 + 0.08 * exp(-front / 30.0)) * swell(age, 0.1, 0.9);
            continue;
        }
        vec4 rect = impulseRect(k);
        if (kind == LAND) {
            // Touchdown, the end of a move, which may shine: the seams round
            // the window flash, and a shock runs out over the floor from its
            // foot, flaring the dots as it passes, all within 1.2 s.
            float d = rectDistance(px, rect, 0.0);
            light += mix(red, WHITE, 0.3) * exp(-max(d, 0.0) / 45.0) * step(0.0, d) * exp(-age * 5.0) * 1.6 * e.w;
            if (px.y < horizon) continue;
            vec2 foot = vec2(clamp(px.x, rect.x, rect.x + rect.z), rect.y + rect.w);
            float front = abs(length((px - foot) * vec2(1.0, 2.4)) - age * 900.0);
            if (front > 400.0) continue;
            float glow = (1.0 - smoothstep(0.0, 1.2, age)) * exp(-age * 1.8) * e.w;
            lit += 6.0 * exp(-front / 40.0) * glow;
            light += red * (glowLine(front, 2.0) + 0.45 * exp(-front / 60.0)) * glow;
            continue;
        }
        float d = rectDistance(px, rect, 0.0);
        if (d < 0.0 || d > 200.0) continue;
        if (kind == OPEN) {
            // Faint target brackets close onto the window from 60 px out.
            if (age > 0.6) continue;
            float t = age / 0.6;
            float gap = mix(60.0, 12.0, t * t);
            if (abs(d - gap) < 60.0) light += mix(red, WHITE, 0.3) * glowLine(brackets(px, rect, gap, 48.0), 1.2) * 0.6 * swell(age, 0.15, 0.6);
        } else if (kind == FOCUS) {
            // The window's edge warms softly.
            light += red * 0.3 * focusWarmth(d, e);
        }
    }
    return light;
}

// A moving window's speed lines, which may shine: streaks of light back from
// its trailing edge across its width, and the flight path marker riding ahead
// of it. Only a moving window is met here.
vec3 speedLines(vec2 px, Window w, vec3 red) {
    vec3 light = vec3(0.0);
    vec2 v = w.velocity;
    float speed = length(v);
    float k = wakeStrength(w, 1200.0);
    vec4 r = w.rect;
    vec2 n = v / max(speed, 1e-3);
    vec2 side = vec2(-n.y, n.x);
    vec2 q = px - r.xy - r.zw * 0.5;
    float ext = 0.5 * (abs(n.x) * r.z + abs(n.y) * r.w);
    float wide = 0.5 * (abs(side.x) * r.z + abs(side.y) * r.w);
    float off = dot(q, side);
    float back = -dot(q, n) - ext;
    if (back > 0.0 && abs(off) < wide) {
        float edgeFade = smoothstep(wide, wide * 0.72, abs(off));
        float lane = floor(off / 18.0);
        float seed = hash(vec2(lane, float(w.i) + 3.1));
        float start = seed * 40.0;
        float len = speed * (0.06 + 0.14 * hash(vec2(lane, 9.7)));
        float across = abs(fract(off / 18.0) - 0.5) * 18.0;
        float streak = step(0.35, seed) * step(start, back) * (1.0 - smoothstep(start, start + len, back))
            * (1.0 - smoothstep(0.5, 1.4, across));
        light += mix(red, WHITE, 0.55 + 0.4 * seed) * streak * 1.2 * k * edgeFade;
        light += red * exp(-back / (speed * 0.12)) * 0.22 * k * edgeFade;
    }
    // The flight path marker: a ring with wings and a fin ahead of the
    // leading edge, as present as the speed, drawn only within its glow's
    // reach past its 25 px wings.
    vec2 m = px - (r.xy + r.zw * 0.5 + n * (ext + 50.0 + speed * 0.02));
    if (length(m) > 25.0 + glowReach(0.42, 7.0)) return light;
    float ring = abs(length(m) - 9.0);
    float wings = abs(m.y) + max(abs(abs(m.x) - 17.0) - 8.0, 0.0);
    float fin = abs(m.x) + max(abs(m.y + 13.0) - 4.0, 0.0);
    float marker = glowLine(min(ring, min(wings, fin)), 1.4);
    light += mix(red, WHITE, 0.7) * marker * smoothstep(150.0, 600.0, speed) * 1.3 * w.alpha;
    return light;
}


vec4 backdrop(vec2 px) {
    vec3 red = accent;
    float horizon = resolution.y * 0.42;
    vec3 light = vec3(0.0);

    // One pass over the windows: the nearest edge, how near any is, their
    // shadows on the floor (cast toward the viewer, further and softer with
    // lift), faint corner brackets 22 to 31 px out on every window but the
    // focused one, which the lock frame holds, the floor's lanes bowing round
    // each window's foot (`bend`, px across), and a moving window's speed
    // lines.
    Seen seen = UNSEEN;
    float near = 0.0, shadow = 0.0, bend = 0.0;
    vec3 speeding = vec3(0.0);
    vec2 vanish = vec2(resolution.x * 0.5, horizon);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float a = w.alpha, d = w.d;
        float e = exp(-max(d, 0.0) / 120.0);
        near += e;
        vec4 r = w.rect;
        float lift = w.lift;
        shadow = max(shadow, windowShadow(px, w, vec2(0.0, 1.0), 26.0 + 44.0 * lift, 18.0 + 34.0 * lift));
        if (i != focusedIndex && abs(edgeDistance(w) - 22.0) < 54.0 + w.rounding) light += red * glowLine(brackets(px, r, 22.0, 34.0), 1.0) * 0.4 * a;
        float side = px.x < r.x + r.z * 0.5 ? -1.0 : 1.0;
        bend += side * 34.0 * e * e * smoothstep(r.y, r.y + r.w, px.y) * (1.0 - 0.6 * lift) * a;
        if (length(w.velocity) >= 40.0) speeding += speedLines(px, w, red);
    }
    // Only a window standing on the floor (its foot below the horizon) has
    // floor lines, and they run on from the corner, never back, past its
    // reach: every window is met for them, below the horizon.
    for (int i = 0; i < (px.y > horizon ? windowCount : 0); i++) {
        Window w = window(px, i);
        vec4 r = w.rect;
        float foot = r.y + r.w;
        for (int k = 0; k < (px.y > foot && foot > horizon ? 2 : 0); k++) {
            vec2 corner = vec2(r.x + r.z * float(k), foot);
            vec2 dir = normalize(corner - vanish + vec2(0.0, 1e-3));
            float off = abs(dot(px - corner, vec2(-dir.y, dir.x)));
            if (off > glowReach(0.04, 20.0)) continue;
            float run = dot(px - corner, dir);
            light += red * (glowLine(off, 1.0) * 0.5 + 0.04 * exp(-off / 20.0)) * exp(-max(run, 0.0) / 260.0) * step(0.0, run) * w.alpha;
        }
    }
    float nearest = seen.nearest;
    float shade = 1.0 - 0.85 * shadow;
    float lit;
    vec3 answered = answers(px, red, horizon, lit) + speeding;
    float inside = 1.0 - smoothstep(-1.0, 1.0, nearest);
    // Behind a window's smoked glass most of the light shows, behind the bar's
    // a trace.
    float veil = mix(mix(1.0, 0.9, inside), 0.16, step(px.y, reserved.x));
    near = min(near, 1.0);

    // The floor: a red dot at every crossing of a grid, in perspective,
    // coming toward the viewer a cell a second (16 cells every 16 seconds,
    // so the hourly wrap moves it by whole cells). Dots too close together to
    // draw cleanly fade out toward the horizon.
    float below = px.y - horizon;
    if (below > 0.0) {
        float drive = cycle(16.0) * 16.0;
        float depth = CAMERA * resolution.y / below;
        // A dragged window pulls the floor after it (in cells, so near rows
        // shift more); the lanes bow round the windows' feet.
        float lean = focusVelocity().x * 0.0006;
        vec2 fp = vec2(px.x - bend, px.y);
        vec2 cell = vec2((fp.x - resolution.x * 0.5) * CAMERA / below + lean, depth + drive);
        // The nearest dot projected back onto the screen, so every dot is
        // round wherever the floor slants away.
        vec2 c = floor(cell + 0.5);
        float dotBelow = CAMERA * resolution.y / (c.y - drive);
        vec2 dotAt = vec2(resolution.x * 0.5 + (c.x - lean) * dotBelow / CAMERA, horizon + dotBelow);
        float radius = clamp(0.06 * below / CAMERA, 0.6, 2.6);
        float dot_ = 1.0 - smoothstep(radius - 0.6, radius + 0.6, length(fp - dotAt));
        // Where rows crowd closer than a few pixels the dots give way to
        // their average, a faint red sheen running into the horizon.
        float rows = below * below / (CAMERA * resolution.y);
        float clean = smoothstep(1.7, 4.0, rows);
        float fade = exp(-depth / 140.0);
        // What lit the floor flares its dots toward white.
        vec3 tint = mix(red, WHITE, min(lit * 0.25, 0.7));
        light += tint * (dot_ * clean + 0.05 * (1.0 - clean)) * fade * (0.5 + 0.6 * near + lit) * veil * shade;
        light += red * 0.04 * lit * fade * veil * shade;
        // The lanes the dots stand in, faint red lines running into the
        // horizon. Drawn coarse for the glass's frost they widen and
        // brighten, so the floor's perspective reads through every window.
        float lanePx = below / CAMERA;
        float across = abs(fract(cell.x + 0.5) - 0.5) * lanePx;
        light += red * glowLine(across, 0.6 + 0.5 * spread) * (0.05 + 0.16 * spread) * smoothstep(3.0, 12.0, lanePx) * fade * veil * shade;

        // Streaks of speed: in a few lanes between the dots, a white dash
        // races in from the distance every three seconds.
        float lane = floor(cell.x);
        float seed = hash(vec2(lane, 5.3));
        if (seed > 0.86) {
            float head = (1.0 - fract(cycle(3.0) + seed * 9.0)) * 160.0;
            float behind = depth - head;
            float across = abs(fract(cell.x) - 0.5) * below / CAMERA;
            float dash = step(0.0, behind) * exp(-behind / 8.0) * (1.0 - smoothstep(0.4, 1.2, across));
            light += mix(red, WHITE, 0.6) * dash * fade * 0.6 * veil * shade;
        }
    }

    // The horizon: a thin white line in a red haze, ultra-fine fighter-jet
    // range ticks along it, and a calm deep-crimson atmospheric glow rising
    // into the black sky.
    float toHorizon = abs(below);
    light += WHITE * glowLine(toHorizon, 0.9) * 0.58 * veil;
    light += red * (0.20 * exp(-toHorizon / 42.0) + 0.065 * exp(-toHorizon / 320.0)) * veil;
    if (toHorizon < 9.0) {
        float tickStep = 72.0;
        float tx = abs(mod(px.x - resolution.x * 0.5 + tickStep * 0.5, tickStep) - tickStep * 0.5);
        float major = step(abs(mod(px.x - resolution.x * 0.5 + tickStep * 2.0, tickStep * 4.0) - tickStep * 2.0), tickStep * 0.5);
        float th = mix(3.0, 6.5, major);
        float tick = (1.0 - smoothstep(0.4, 1.2, tx)) * (1.0 - smoothstep(th - 1.0, th + 0.5, toHorizon));
        light += mix(red, WHITE, 0.45) * tick * 0.28 * veil;
    }
    if (below < 0.0) {
        float skyGlow = exp(-(-below) / (resolution.y * 0.34));
        float centerArc = exp(-pow((px.x / resolution.x - 0.5) * 2.2, 2.0));
        light += red * skyGlow * (0.024 + 0.026 * centerArc) * veil;
    }
    // Voice telemetry pulse along the horizon beneath the focused window.
    if (voice > 0.005 && focusAlpha > 0.0) {
        float fcx = focused.x + focused.z * 0.5;
        float span = exp(-abs(px.x - fcx) / max(focused.z * 0.45, 160.0));
        light += mix(red, WHITE, 0.45) * exp(-toHorizon / 10.0) * span * voice * 0.48 * focusAlpha * veil;
    }

    // The wedge turns once a minute on the floor behind the focused window,
    // gliding with the eased focus rect, its turning box fitted to that rect
    // as low as the floor allows. Only what lies on the focused window shows
    // (on any window while none here is focused), so it never crosses a seam:
    // a faint ghost behind the glass, as present as the focus, and the hero
    // of an empty screen, crossfading as the first window opens or the last
    // fades (only then is the windows' summed opacity under 1). Only pixels
    // in the box it fills at this turn (its nearest corner 1.23 times as big)
    // pay for its edges; a window too small to hold it shows none.
    float size = min(focused.z / 2.8, focused.w / 1.4);
    vec2 at = vec2(focused.x + focused.z * 0.5,
                   clamp(horizon + size * 0.5, focused.y + 0.7 * size, focused.y + focused.w - 0.7 * size));
    vec2 turn = vec2(cos(cycle(60.0) * TAU), sin(cycle(60.0) * TAU)), t = abs(turn);
    vec2 reach = abs(px - at) - 1.23 * vec2(1.04 * t.x + 0.44 * t.y, 0.19 + 0.34 * (1.04 * t.y + 0.44 * t.x)) * size;
    if (size > 8.0 && max(reach.x, reach.y) < 24.0) {
        float on = focusedIndex < 0 ? inside : 1.0 - smoothstep(-1.0, 1.0, edgeDistance(window(px, focusedIndex)));
        // The windows' summed opacity, a fact of the desktop, not of px.
        float present = 0.0;
        for (int i = 0; i < windowCount; i++) present += window(px, i).alpha;
        float shown = mix(1.0, 0.42 * focusAlpha * on, min(present, 1.0));
        // Off the window it lies on it shows nothing, so it is not worked out.
        if (shown > 0.0) {
            // Soft crimson floor underglow grounding the rotating wedge,
            // tapered strictly inside the wedge's bounding box so it never clips.
            float inBox = smoothstep(24.0, -16.0, max(reach.x, reach.y));
            vec2 wp = (px - (at + vec2(0.0, size * 0.18))) / vec2(size * 0.52, size * 0.14);
            light += red * exp(-dot(wp, wp) * 2.2) * 0.11 * inBox * shown;
            vec2 d = wedge(px, at, size, turn);
            light += mix(red, WHITE, 0.68) * glowLine(d.x, 1.3) * shown;
            light += red * glowLine(d.y, 1.0) * 0.42 * shown;
        }
    }

    // The lock frame: fine light brackets close round the focused window,
    // tightening subtly and brightening with voice while dictating.
    if (focusAlpha > 0.0) {
        float d = brackets(px, focused, 12.0 - 2.5 * voice, 48.0 + 6.0 * voice);
        light += mix(red, WHITE, 0.30 + 0.25 * voice) * glowLine(d, 1.2) * (0.82 + 0.35 * voice) * focusAlpha;
    }

    // The answers read through the glass more than the scene does: more than
    // half their light shows behind it.
    light += answered * mix(1.0, 0.6, inside);

    // The glass catches the cockpit's light: behind each window the world
    // draws the sheen on it, the streak and the horizon's glow along its
    // upper glass. Only the glass shows it; the window's text stays over it.
    int over = seen.over;
    if (over >= 0) {
        Window o = window(px, over);
        vec4 r = o.rect;
        float top = exp(-(px.y - r.y) / 90.0);
        light += mix(red, WHITE, 0.5) * (0.07 * glassStreak(px, r) + 0.09 * top) * o.alpha;
    }

    // The bar's lower edge: a red line with a white marker sweeping along it,
    // starting and ending off screen so its wrap never shows.
    float underBar;
    if (atBar(px, underBar)) {
        float edge = glowLine(abs(underBar), 1.1);
        float marker = exp(-abs(px.x + 300.0 - cycle(8.0) * (resolution.x + 600.0)) / 45.0);
        light += red * edge * 0.8;
        light += WHITE * edge * marker * 2.5;
        light += red * 0.05 * step(underBar, 0.0);
    }

    // A lens's falloff: the corners dim, so the eye rests on the windows.
    vec2 lens = px / resolution - 0.5;
    light *= 1.0 - 0.6 * dot(lens, lens);

    // Bright light saturates toward white, as it does on film. Drawn coarse,
    // the world is the glass's alone (its frost and the frames' sides), and
    // it is folded to the light the glass reads.
    vec3 col = background + (1.0 - exp(-light * 1.3));
    return vec4(spread > 0.0 ? underGlass(col) : col, 1.0);
}

// Each window's edge (specs/depth.md, part 2): a cockpit display's bezel. A
// fine, quiet red line traces it, as the border was, brighter on the side
// facing the horizon it is lit from and as focus lifts it; the floor bends
// through its outer pixels; light passing behind the window, a ring or a
// warming focus, runs into the line; and the window glows a little red, as
// Hyprland's shadow made it.
vec4 frame(vec2 px, Window w) {
    vec4 r = w.rect;
    float d = edgeDistance(w);
    if (d < -2.0 || d > 22.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    float flare = windowFlare(w.i, 1.4);
    float breath = focus ? voice : 0.0;
    vec3 tint = focus ? vec3(1.0, 0.18, 0.18) : vec3(0.45, 0.13, 0.13);
    // Smooth outer taper to exact 0 before d = 22 so no hard band edge ever shows.
    float outerFade = 1.0 - smoothstep(10.0, 22.0, d);
    vec3 col = accent * exp(-max(d, 0.0) / 7.5) * step(0.0, d) * outerFade * (focus ? 0.18 * (1.0 + 0.6 * flare + 0.45 * breath) : 0.04);
    float a = 0.0;
    if (d < 10.0) {
        vec2 n = edgeNormal(px, r, w.rounding);
        float horizon = resolution.y * 0.42;
        float toward = 0.55 + 0.45 * max(dot(n, vec2(0.0, r.y + r.w * 0.5 > horizon ? -1.0 : 1.0)), 0.0);
        // One look at the world 12 px in behind the glass: what the edge
        // bends into view, and what light is passing there.
        vec3 behind = worldAt(px - n * 12.0).rgb;
        float passing = smoothstep(0.04, 0.24, dot(behind, vec3(0.3, 0.5, 0.2)));
        float line = glowLine(abs(d - 0.5), 0.9) * toward * (focus ? 0.58 : 0.48) * (1.0 + 0.6 * w.lift + 0.5 * flare + 0.35 * breath);
        float edge = glassSide(d, 4.5);
        col += behind * 1.25 * edge * 0.88 + tint * line + mix(tint, WHITE, 0.55) * line * (passing * 2.0 + 0.35 * flare + 0.25 * breath);
        a = clamp(max(edge * 0.88, line * (1.0 + passing)), 0.0, 1.0);
    }
    return vec4(col, a);
}
