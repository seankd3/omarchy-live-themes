// omarchy-cinema contract 19
// Jarvis: a holographic globe in a gyroscope of rings, turning behind the
// focused window and sized to it. It glows through the glass and past the
// window's edges; light pools in the seams between windows and wakes the hex
// lattice near them; dust drifts through the beam. The arc reactor below the
// screen lights the workshop (specs/depth.md), so each window shades what lies
// beyond it; the holograms are light and cast no shadow.

const vec3 AMBER = vec3(1.0, 0.66, 0.22);
const vec3 GOLD = vec3(1.0, 0.80, 0.46); // amber's molten core
const vec3 HOT = vec3(0.88, 0.98, 1.0); // the reactor's white-hot core
const vec2 HALO = vec2(0.28, 5.0); // how the holograms' lines glow (glowLine)
const vec2 CRISP = vec2(0.20, 2.6); // tighter halo for fine telemetry ticks

// The light the glass reads: each colour's chroma raised by half in linear
// light, then each colour brighter than KNEE folded smoothly under CEILING,
// keeping its hue, so the globe and its rings glow through the glass in
// their own cyan and amber, and the glass holds muted text at 4.5:1 over
// all of it.
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
const float KNEE = 0.08, CEILING = 0.13;
vec3 underGlass(vec3 c) {
    vec3 l = c * c;
    float y = dot(l, LUMA);
    l = max(vec3(y) + (l - y) * 1.5, 0.0);
    y = dot(l, LUMA);
    float over = max(y - KNEE, 0.0);
    float held = y - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    return sqrt(l * held / max(y, 1e-6));
}

// The arc reactor, below the middle of the screen: the light everything here
// is lit from.
vec2 reactor() {
    return vec2(resolution.x * 0.5, resolution.y * 1.15);
}

// `count` dashes around a ring of radius `r` at angle `a`, `duty` of each lit,
// turned by `turn`. The edge is softened by the size of a pixel at that radius.
float dashes(float a, float r, float count, float duty, float turn) {
    float f = fract(a / TAU * count + turn);
    float aa = count / (TAU * max(r, 1.0)) * 1.5;
    return smoothstep(0.0, aa, f) * (1.0 - smoothstep(duty, duty + aa, f));
}

// A reticle's corner: arms `arm` px long along +x and +y from q = 0.
float bracket(vec2 q, float arm) {
    return min(segment(q, vec2(0.0), vec2(arm, 0.0)), segment(q, vec2(0.0), vec2(0.0, arm)));
}

// Dots on a hexagonal lattice, `size` pixels apart.
float hexDots(vec2 px, float size) {
    return 1.0 - smoothstep(0.03, 0.075, length(hexOffset(px / size)));
}

// Dust: a mote in some cells of a grid that rises a cell every 10 seconds.
// The pattern repeats every 24 cells, so the hourly wrap moves it by whole
// repeats and never shows.
float motes(vec2 px) {
    vec2 p = px / 70.0 + vec2(0.0, cycle(240.0) * 24.0);
    vec2 cell = floor(p);
    vec2 id = vec2(cell.x, mod(cell.y, 24.0));
    float seed = hash(id);
    if (seed < 0.82) return 0.0;
    vec2 at = vec2(hash(id + 7.1), hash(id + 3.7)) * 0.8 + 0.1;
    float twinkle = 0.5 + 0.5 * sin(TAU * (cycle(4.0) + seed * 9.0));
    return (1.0 - smoothstep(0.0, 0.06, length(fract(p) - at))) * twinkle;
}

// The globe: latitude and longitude every 15 degrees on a sphere of radius
// `R`, tilted toward the viewer and turning once a minute. The far side
// shows faintly through the near one. `rim` is the glow at its edge.
float globe(vec2 p, float R, out float rim) {
    vec2 q = p / R;
    float q2 = dot(q, q);
    rim = 0.0;
    if (q2 > 1.0) return 0.0;
    float z = sqrt(1.0 - q2);
    rim = (1.0 - z) * (1.0 - z) * (1.0 - z);
    float spin = cycle(60.0) * TAU;
    const float ct = cos(0.4), st = sin(0.4);
    float step_ = TAU / 24.0;
    float lines = 0.0;
    for (int side = 0; side < 2; side++) {
        vec3 P = vec3(q.x, q.y, side == 0 ? z : -z);
        P = vec3(P.x, P.y * ct - P.z * st, P.y * st + P.z * ct);
        float lon = atan(P.x, P.z) + spin;
        float y = clamp(P.y, -1.0, 1.0);
        float dLat = abs(fract(asin(y) / step_ + 0.5) - 0.5) * step_;
        float dLon = abs(fract(lon / step_ + 0.5) - 0.5) * step_ * sqrt(1.0 - y * y);
        // Lines crowd toward the edge, where the surface turns away.
        float d = min(dLat, dLon) * R * max(z, 0.15);
        float eq = 1.0 + 0.35 * exp(-abs(asin(y)) / 0.035) * (side == 0 ? 1.0 : 0.0);
        lines += glowLine(d, 0.85, HALO) * eq * (side == 0 ? 1.0 : 0.22);
    }
    return lines;
}

// A ring of radius `R` tipped `tilt` (0.7 to 1.3) out of the screen and
// turned `yaw` in it: p in the ring's plane (xy, y above zero on the half
// nearer the viewer) and its distance to the ring in pixels (z).
vec3 gyro(vec2 p, float R, float tilt, float yaw) {
    vec2 c = vec2(cos(yaw), sin(yaw));
    float ct = max(cos(tilt), 0.12);
    vec2 e = vec2(dot(p, c), (c.x * p.y - c.y * p.x) / ct);
    float len = max(length(e), 1e-3);
    return vec3(e, abs(len - R) * len / max(length(vec2(e.x, e.y / ct)), 1e-3));
}

// Holo lines holding window i: they run along its edges 10 px out and
// converge on its corners, brighter toward them, to a small node at each
// corner. They stand still.
vec3 holdLines(vec2 px, int i, vec3 cyan) {
    Window w = window(px, i);
    vec4 r = w.rect;
    vec2 p = abs(px - r.xy - r.zw * 0.5) - r.zw * 0.5;
    float toCorner = max(-min(p.x, p.y), 0.0);
    float o = abs(rectDistance(px, r, w.rounding) - 10.0);
    float f = fract(toCorner / 24.0);
    float dash = smoothstep(0.0, 0.1, f) * (1.0 - smoothstep(0.5, 0.6, f));
    float node = glowLine(abs(length(p - 10.0) - 3.5), 0.85, CRISP);
    vec3 tint = i == focusedIndex ? mix(cyan, AMBER, 0.38) : cyan;
    return tint * (glowLine(o, 0.85, CRISP) * (0.12 + 0.34 * dash) * exp(-toCorner / 160.0) + node * 0.55) * w.alpha;
}

// A moving window's wake, which may shine: dashed afterimages where it just
// was, over a wash of scanned light outside it, and the lattice it sweeps
// lit up (`lattice`). Gone as soon as it stops; drawn only within its
// dashes' reach of where it was in the last 0.16 s.
vec3 afterimage(vec2 px, Window w, vec3 cyan, inout float lattice) {
    vec3 light = vec3(0.0);
    vec2 v = w.velocity;
    float speed = length(v);
    // Only a moving window pays for its wake, and only where it reaches.
    if (speed >= 40.0 && w.d > 0.0 && edgeDistance(w) < glowReach(4.0 * 0.28, 7.5) + speed * 0.16) {
        vec3 tint = w.i == focusedIndex ? mix(cyan, HOT, 0.35) : cyan;
        float wash = 0.0;
        float k = wakeStrength(w, 1200.0);
        for (int g = 1; g <= 4; g++) {
            vec4 ghost = ago(w, 0.04 * float(g));
            float d = rectDistance(px, ghost, w.rounding);
            float fade = 1.0 - 0.22 * float(g);
            wash = max(wash, (1.0 - smoothstep(-30.0, 30.0, d)) * fade);
            // Dashes run along each edge of the outline.
            vec2 q = px - ghost.xy - ghost.zw * 0.5;
            float along = abs(q.x) * ghost.w > abs(q.y) * ghost.z ? q.y : q.x;
            if (abs(d) < glowReach(0.4, 7.5) && fract(along / 20.0) >= 0.4)
                light += tint * glowLine(abs(d), 1.5, HALO) * fade * 1.3 * k;
        }
        light += tint * wash * (0.55 + 0.45 * sin(px.y * TAU / 5.0)) * 0.5 * k;
        lattice += 3.0 * wash * k;
    }
    return light;
}

// The workshop answering what happened lately, briefly and softly: the light
// it adds, and how much more the lattice shows (`lattice`). Typing gets no
// answer; voice warms the globe's core and rings below.
vec3 answers(vec2 px, vec3 cyan, out float lattice) {
    vec3 light = vec3(0.0);
    lattice = 0.0;
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.2) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            // A faint dashed ring spreads from where the window was and fades.
            vec2 q = px - e.xy;
            float r = length(q);
            float front = closingFront(px, e);
            if (front > 120.0) continue;
            float glow = swell(age, 0.1, 0.9);
            light += cyan * (glowLine(front, 1.2, HALO) * dashes(atan(q.y, q.x), r, 40.0, 0.5, 0.0) * 0.5 + 0.1 * exp(-front / 24.0)) * glow;
            continue;
        }
        vec4 rect = impulseRect(k);
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 320.0) continue;
        if (kind == OPEN) {
            // A dashed ring settles onto the window's edge from 60 px out.
            if (age > 0.7) continue;
            float on = openingFront(d, age);
            vec2 q = px - rect.xy - rect.zw * 0.5;
            float dash = dashes(atan(q.y, q.x), length(q), 72.0, 0.5, 0.0);
            light += cyan * (glowLine(on, 1.2, HALO) * dash * 0.6 + 0.12 * exp(-on / 20.0)) * swell(age, 0.15, 0.7);
        } else if (kind == LAND) {
            // The end of a move, which may shine: a white-hot front in a
            // broad band runs out through the lattice, blazing it as it
            // passes, and the seams round the window flash, all within 1.2 s.
            float front = abs(d - age * 480.0);
            float glow = (1.0 - smoothstep(0.0, 1.2, age)) * exp(-age * 1.5) * e.w;
            light += (HOT * glowLine(front, 2.0, HALO) * 1.5 + cyan * 0.6 * exp(-front / 50.0)) * glow;
            lattice += 6.0 * exp(-front / 36.0) * glow;
            light += mix(HOT, cyan, 0.4) * exp(-d / 60.0) * exp(-age * 5.0) * 2.0 * e.w;
        } else if (kind == FOCUS) {
            // The window's edge warms softly in the reactor's light.
            light += mix(cyan, AMBER, 0.35) * 0.35 * focusWarmth(d, e);
        }
    }
    return light;
}


vec4 backdrop(vec2 px) {
    vec3 cyan = accent;
    // One pass over the windows: the nearest, the focused and the one whose
    // glass this point is behind, the light pooled round them (`near`, 1 at
    // an edge and adding up in the seams), their shadows from the reactor (1
    // in full shadow) and the wakes of the moving ones.
    vec2 arc = reactor();
    Seen seen = UNSEEN;
    float near = 0.0, shadow = 0.0, swept = 0.0;
    vec3 after = vec3(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        near += exp(-max(w.d, 0.0) / 110.0);
        shadow = max(shadow, windowShadow(px, w, w.rect.xy + w.rect.zw * 0.5 - arc + vec2(0.0, -1e-3), 36.0 + 56.0 * w.lift, 22.0 + 40.0 * w.lift));
        after += afterimage(px, w, cyan, swept);
    }
    near = min(near, 1.0);
    float edge = seen.nearest;
    int closest = seen.closest;
    // What the reactor reaches: the surfaces and the dust, not the holograms.
    // Its light falls off away from it, so the seams nearest it glow most.
    float shade = 1.0 - 0.85 * shadow;
    float lamp = 0.55 + 0.9 * exp(-length(px - arc) / (resolution.y * 0.8));
    float inside = 1.0 - smoothstep(-1.0, 1.0, edge);
    float nearFocus = exp(-max(seen.focus, 0.0) / 140.0);
    float gap = near * (1.0 - inside);

    float lattice;
    vec3 answered = answers(px, cyan, lattice);
    answered += after;
    lattice += swept;
    // The world as a dragged window pulls it: the hologram, nearest, moves
    // most; the lattice and the dust behind it less. Never the windows.
    vec2 pulled = focusVelocity();
    vec2 world = px + pulled * 0.003;
    vec2 holoAt = px + pulled * 0.01;

    // Everything is centred on the focused window and sized to it.
    vec2 c = focused.xy + focused.zw * 0.5;
    float reach = length(focused.zw) * 0.5;
    vec2 p = holoAt - c;
    float r = length(p);
    float Rg = reach * 0.45;
    // The rings swing with the focused window as it moves, like a carousel
    // pushed round, and settle back when it stops.
    float swing = clamp(pulled.x * 0.00016, -0.4, 0.4);

    // Deep navy, lifted around the globe and softly lit from the reactor below.
    float arcGlow = exp(-length(px - arc) / (resolution.y * 0.72));
    vec3 base = background * (0.58 + 0.62 * exp(-r / (reach * 1.8)) * mix(1.0, shade, 0.6));
    vec3 light = cyan * arcGlow * 0.055 * shade;

    light += cyan * hexDots(world, 26.0) * (0.03 + 0.3 * near + lattice) * shade;

    float rim;
    float g = globe(p, Rg, rim);
    float breathe = 0.92 + 0.08 * sin(cycle(12.0) * TAU);
    vec3 coreTint = mix(cyan, mix(HOT, AMBER, 0.35), voice * 0.65);
    light += cyan * (g * 0.52 + rim * (0.36 + 0.22 * voice));
    // Soft holographic energy heart inside the globe, warming gently with voice.
    light += coreTint * exp(-r / (Rg * 0.55)) * (0.085 * breathe + 0.18 * voice);
    light += cyan * 0.11 * exp(-max(r - Rg, 0.0) / (Rg * 0.14)) * step(Rg, r);
    // Voice harmonic ring around the globe when dictating.
    if (voice > 0.005) {
        float vr = abs(r - Rg * (1.08 + 0.12 * voice));
        light += mix(cyan, AMBER, 0.45) * glowLine(vr, 1.3, HALO) * voice * 0.55;
    }

    // The gyroscope: three rings tumbling about the globe, slowly and at
    // different rates. The far half of each ring is dim, and dimmer still
    // where the globe stands in front of it. Only pixels within a ring's
    // widest glow pay for it.
    for (int i = 0; i < (r < Rg * 1.75 ? 3 : 0); i++) {
        float fi = float(i);
        float tilt = 1.0 + 0.3 * sin(TAU * cycle(30.0 * (fi + 2.0)) + fi * 1.7);
        float yaw = TAU * cycle(40.0 * (fi + 1.0)) * (i == 1 ? -1.0 : 1.0) + fi * 2.1 + swing * (1.0 + fi);
        float R = Rg * (1.22 + 0.2 * fi);
        vec3 g = gyro(p, R, tilt, yaw);
        if (g.z > glowReach(0.1, 20.0)) continue;
        float shade_ = g.y >= 0.0 ? 1.0 : (r < Rg ? 0.12 : 0.4);
        float dash = dashes(atan(g.y, g.x), R, 12.0, 0.18, cycle(20.0));
        float vBoost = 1.0 + 0.25 * voice;
        light += cyan * (glowLine(g.z, 1.15, HALO) * 0.78 + glowLine(g.z, 2.8, CRISP) * dash * 0.42) * shade_ * vBoost;
    }

    // Flat rings in the screen's plane, out past the window's edges, paid for
    // within their glows' reach; crisp calibration ticks and a tapering amber
    // orbital scanner arc.
    vec3 flat_ = abs(r - reach * vec3(1.04, 1.12, 1.24));
    if (min(flat_.x, flat_.z) < glowReach(0.14, 5.0) || flat_.y < glowReach(0.14, 18.0)) {
        float a = atan(p.y, p.x), turned = a - swing;
        // Inner calibration dial: 120 fine ticks + 12 sharper cardinal ticks.
        float fineTicks = dashes(turned, r, 120.0, 0.42, -cycle(120.0));
        float majorTicks = dashes(turned, r, 12.0, 0.08, -cycle(120.0));
        light += cyan * (glowLine(flat_.x, 0.9, CRISP) * fineTicks * 0.52 + glowLine(flat_.x, 2.2, CRISP) * majorTicks * 0.48);
        // Middle track: faint continuous hairline + 6 crisp arc brackets + tapering amber scanner.
        light += cyan * glowLine(flat_.y, 0.7, CRISP) * 0.16;
        float six = dashes(a + swing * 2.0, r, 6.0, 0.06, cycle(24.0));
        if (six > 0.0) light += cyan * glowLine(flat_.y, 2.2, CRISP) * six * 0.72;
        float ahead = fract(turned / TAU - cycle(24.0));
        float tail = exp(-ahead * 22.0) * smoothstep(0.0, 0.004, ahead);
        if (tail > 0.01) {
            vec3 scanCol = mix(AMBER, HOT, exp(-ahead * 120.0) * 0.65);
            light += scanCol * glowLine(flat_.y, 1.8, CRISP) * tail * (1.15 + 0.4 * voice);
        }
        // Outermost hairline ring with subtle 4-quadrant calibration breaks.
        float quad = dashes(turned, r, 4.0, 0.94, 0.03);
        light += cyan * glowLine(flat_.z, 0.8, CRISP) * quad * 0.34;
    }

    // Light pools in the seams between windows and runs along them.
    if (gap > 0.004) {
        vec2 q = px * 0.0055;
        // One soft, wide layer: finer, stronger noise showed its grid as
        // blocks once the gaps widened to 64 px.
        float flow = noise(q * 0.9 + orbit(60.0, 3.0));
        light += cyan * gap * (0.08 + 0.4 * flow * flow) * shade * lamp;
    }
    light += mix(cyan, AMBER, 0.35) * nearFocus * (1.0 - inside) * 0.12 * shade;

    light += mix(cyan, vec3(1.0), 0.5) * motes(world) * (0.2 + 0.5 * near) * shade;

    light += answered;
    if (closest >= 0 && edge > 0.0 && edge < 30.0) light += holdLines(px, closest, cyan);

    // The glass catches the workshop's light: behind each window the world
    // draws the sheen on it, a faint streak and the reactor's glow along its
    // lower glass. Only the glass shows it; the window's text stays over it,
    // opaque.
    int over = seen.over;
    if (over >= 0) {
        Window o = window(px, over);
        vec4 r = o.rect;
        float low = exp(-(r.y + r.w - px.y) / 90.0);
        light += mix(cyan, HOT, 0.5) * (0.1 * glassStreak(px, r) + 0.3 * low) * o.alpha;
    }

    // The workshop's corners, below the bar: a reticle bracket with a short
    // tick off each arm, framing the screen as a HUD frames the view.
    vec2 corner = vec2(min(px.x, resolution.x - px.x), min(px.y - reserved.x, resolution.y - px.y)) - 22.0;
    if (max(corner.x, corner.y) < 56.0) {
        float arms = bracket(corner, 44.0);
        float ticks = min(segment(corner, vec2(44.0, 0.0), vec2(44.0, 5.0)), segment(corner, vec2(0.0, 44.0), vec2(5.0, 44.0)));
        light += cyan * (glowLine(arms, 1.0, CRISP) * 0.5 + glowLine(ticks, 0.8, CRISP) * 0.4) * shade;
    }

    // The bar's lower edge: a thin holographic line, a tick every 40 pixels
    // hanging from it, and an amber marker sweeping across.
    float below;
    if (atBar(px, below)) {
        light += cyan * glowLine(abs(below), 1.0, HALO) * 0.6;
        float tick = 1.0 - smoothstep(0.5, 1.5, abs(fract(px.x / 40.0 + 0.5) - 0.5) * 40.0);
        light += cyan * tick * step(0.0, below) * step(below, 6.0) * 0.45;
        float marker = exp(-abs(px.x - cycle(12.0) * resolution.x) / (50.0 + 30.0 * voice));
        light += AMBER * marker * glowLine(abs(below), 2.0, HALO) * (0.9 + 0.4 * voice);
        light += cyan * 0.04 * step(below, 0.0);
    }

    // A lens's falloff: the corners dim, so the eye rests on the windows.
    vec2 lens = px / resolution - 0.5;
    light *= 1.0 - 0.55 * dot(lens, lens);

    // Bright light saturates toward white, as it does on film. Drawn coarse,
    // the world is the glass's alone (its frost and the frames' sides), and
    // it is folded to the light the glass reads.
    vec3 col = base + (1.0 - exp(-light * 1.4));
    return vec4(spread > 0.0 ? underGlass(col) : col, 1.0);
}

// Each window's edge (specs/depth.md, part 2): a holographic pane. Its outer
// five pixels bend the workshop behind them, as a thick pane's side does; its
// rim is a crisp line of projected light, cyan running to amber across the
// focused window, dim blue on the others, brightest facing the reactor and as
// focus lifts it. Light passing behind runs into the rim, and the window
// glows a little in the reactor's light.
vec4 frame(vec2 px, Window w) {
    vec4 r = w.rect;
    float d = edgeDistance(w);
    if (d < -2.0 || d > 24.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    float flare = windowFlare(w.i, 1.2);
    float diag = clamp(dot(px - r.xy, vec2(0.7071)) / max((r.z + r.w) * 0.7071, 1.0), 0.0, 1.0);
    float warm = focus ? smoothstep(0.15, 0.92, diag) : 0.0;
    vec3 tint = focus ? mix(vec3(0.28, 0.84, 1.0), AMBER, warm) : vec3(0.15, 0.38, 0.56);
    vec3 col = tint * exp(-max(d, 0.0) / 9.0) * step(0.0, d) * (focus ? 0.22 + 0.12 * flare : 0.05);
    // A reticle bracket round each corner, 10 px out where the hold lines
    // meet: molten gold on the focused window, dim cyan on the rest.
    vec2 cq = abs(px - r.xy - r.zw * 0.5) - r.zw * 0.5;
    float br = glowLine(bracket(10.0 - cq, 22.0), 1.3, CRISP) * (focus ? 1.0 + 0.4 * flare : 0.5);
    col += 1.0 - exp(-(focus ? mix(AMBER, GOLD, 0.45) : vec3(0.2, 0.55, 0.78)) * br * 1.2);
    float a = min(br, 1.0);
    if (d < 12.0) {
        vec2 n = edgeNormal(px, r, w.rounding);
        float toward = 0.62 + 0.38 * max(dot(n, normalize(reactor() - r.xy - r.zw * 0.5 + vec2(0.0, 1e-3))), 0.0);
        // One look at the world 12 px in behind the glass: what the edge
        // bends into view, and what light is passing there.
        vec3 behind = worldAt(px - n * 12.0).rgb;
        float bright = dot(behind, vec3(0.3, 0.5, 0.2));
        float rim = glowLine(abs(d - 0.5), 0.95, CRISP) * toward * (focus ? 0.92 : 0.58) * (1.0 + 0.45 * w.lift + 0.55 * flare);
        float edge = glassSide(d, 5.0);
        // Light passing behind runs into the rim and makes it burn: the rim
        // keeps its own hue and rolls off toward a hot core, white-cyan on
        // the cool side and molten gold on the warm, never cream.
        float e = 1.0 - exp(-rim * (1.0 + 1.4 * smoothstep(0.12, 0.5, bright) * bright * 2.0) * 1.15);
        vec3 rimLight = mix(tint, mix(HOT, GOLD, warm), 0.45 * e * e) * e;
        // The rim covers the bent world where it burns, so its colour holds.
        col += behind * 1.08 * edge * 0.9 * (1.0 - 0.75 * min(rim, 1.0)) + rimLight;
        a = clamp(max(max(edge * 0.9, min(rim, 1.0)), a), 0.0, 1.0);
    }
    return vec4(col, a);
}
