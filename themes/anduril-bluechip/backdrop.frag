// omarchy-cinema contract 18
// Anduril Bluechip: Omarchy's own Anduril Bluechip photographs (the Fury in
// its hangar, Old Glory, the Mojave) kept as they are, brought alive. The
// picture breathes a percent nearer and back every 60 s and leans toward
// the window in hand. Windows are disciplined smoked glass, the picture
// reading through them in its own colours, and edge-lit: each casts a crisp
// shadow away from the light, warm tungsten-titanium runs along the edges
// facing it, and the window in hand is tactical cobalt, its corners cut at
// 45 degrees in light. Moving a window, opening one, landing
// one or taking focus brackets it for a moment in cobalt precision ticks at
// its four corners, and a square front runs out from it. No text, no
// readouts: the windows are the only instruments.

const vec3 TUNGSTEN = vec3(0.84, 0.83, 0.80); // #d6d4cd, the stock foreground
const vec3 COBALT = vec3(0.24, 0.48, 1.0);    // #3d7bff, the stock accent
const vec2 TO_LIGHT = vec2(-0.3714, -0.9285); // up, a little to the left
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
// The most light (linear) the picture keeps under the glass, at white.
// glass.glsl holds muted text (#9a9b9d) at 4.5:1 where a pane (glass 0.54)
// shows more than 0.034; through the frost's blur this keeps every pane
// under that on all three stock photographs.
const float CEILING = 0.09;

// The wallpaper, alive: drawn 0.5% to 1.5% nearer, breathing every 60 s, and
// leaning toward the focused window within the margin that leaves, so its
// edge never shows.
vec3 wall(vec2 px) {
    float zoom = 1.01 + 0.005 * sin(cycle(60.0) * TAU);
    vec2 mid = resolution * 0.5;
    vec2 toward = (focused.xy + focused.zw * 0.5 - mid) / mid * focusAlpha;
    return wallpaperAt(mid + (px - mid) / zoom + toward * mid * (1.0 - 1.0 / zoom) * 0.8);
}

// The picture through the smoked glass: its light, in linear terms, taken
// down by a square root that keeps its shapes (a white stripe ten times its
// red neighbour's light stays three times as bright) to CEILING at white, in
// each pixel's own hue. Near black passes as it is.
vec3 smoked(vec3 c) {
    vec3 l = pow(c, vec3(2.2));
    float y = max(dot(l, LUMA), 1e-6);
    float held = pow(pow(y, -3.0) + pow(CEILING * sqrt(y), -3.0), -1.0 / 3.0);
    return pow(l * (held / y), vec3(1.0 / 2.2));
}

// Chebyshev distance from px to a rect's edge, negative inside: a square
// front, as a precise machine sends one.
float square(vec2 px, vec4 r) {
    vec2 q = abs(px - r.xy - r.zw * 0.5) - r.zw * 0.5;
    return max(q.x, q.y);
}

// Distance from px to the reticle round rect r: at each corner, 8 px out, an
// L of two 16 px ticks pointing back along the window's edges.
float reticle(vec2 px, vec4 r) {
    vec2 p = abs(px - r.xy - r.zw * 0.5) - r.zw * 0.5 - 8.0;
    return min(segment(p, vec2(-16.0, 0.0), vec2(0.0)), segment(p, vec2(0.0, -16.0), vec2(0.0)));
}

// What happened lately, briefly: the cobalt light of its square fronts.
float answers(vec2 px) {
    float a = 0.0;
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.3) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            // One square front runs out from where it was and is gone.
            float front = abs(square(px, vec4(e.xy, 0.0, 0.0)) - 30.0 - age * 280.0);
            if (front > 80.0) continue;
            a += glowLine(front, 0.9, vec2(0.2, 5.0)) * 0.35 * swell(age, 0.08, 0.9);
            continue;
        }
        float d = square(px, impulseRect(k));
        if (d < 0.0 || d > 520.0) continue;
        if (kind == OPEN) {
            // A square front closes onto the new window's edge.
            if (age > 0.7) continue;
            a += glowLine(openingFront(d, age), 0.9, vec2(0.2, 5.0)) * 0.45 * swell(age, 0.12, 0.7);
        } else if (kind == LAND) {
            // Set down: a square front runs out and is gone.
            float f = abs(d - age * 420.0);
            a += glowLine(f, 0.9, vec2(0.2, 5.0)) * 0.4 * (1.0 - smoothstep(0.0, 1.3, age)) * exp(-age * 1.4) * e.w;
        } else if (kind == FOCUS) {
            a += 0.5 * focusWarmth(d, e);
        }
    }
    return a;
}

vec4 backdrop(vec2 px) {
    // One pass over the windows: the one this point is under, the crisp
    // shadow each casts away from the light, the cobalt reticle bracketing
    // a window that moves or has just opened, landed or taken focus, and
    // the faint cobalt path a moving window sweeps over its last 0.2 s.
    Seen seen = UNSEEN;
    float shadow = 0.0, ticks = 0.0, swept = 0.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        shadow = max(shadow, windowShadow(px, w, -TO_LIGHT, 8.0 + 18.0 * w.lift, 8.0 + 18.0 * w.lift));
        float marked = min(wakeStrength(w, 600.0) + windowFlare(w.i, 1.0), 1.0) * w.alpha;
        if (marked > 0.01 && w.d > 0.0 && w.d < 40.0)
            ticks += glowLine(reticle(px, w.rect), max(1.2, 0.5 * spread), vec2(0.2, 4.0)) * marked;
        float speed = length(w.velocity);
        if (speed >= 40.0 && w.d > 0.0 && edgeDistance(w) < 60.0 + speed * 0.2) {
            vec2 n = w.velocity / speed;
            vec4 r = w.rect;
            float ext = 0.5 * (abs(n.x) * r.z + abs(n.y) * r.w);
            float back = speed * 0.2;
            float along = clamp(dot(px - r.xy - r.zw * 0.5, -n) - ext, 0.0, back);
            float t = rectDistance(px + n * along, r, w.rounding);
            swept = max(swept, exp(-max(t, 0.0) / 30.0) * (1.0 - along / back) * wakeStrength(w, 1200.0));
        }
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);

    vec3 col = wall(px) * (1.0 - 0.6 * shadow);

    // The window in hand holds a close cobalt glow outside its edge, a
    // little brighter while you speak.
    vec3 light = vec3(0.0);
    if (focusAlpha > 0.0 && inside < 1.0 && focusedIndex >= 0) {
        float fd = square(px, focused);
        if (fd > -1.0 && fd < 100.0) light += COBALT * exp(-max(fd, 0.0) / 12.0) * 0.12 * (1.0 + 0.8 * voice) * focusAlpha * (1.0 - inside);
    }

    // Ticks, path and fronts: crisp outside, a third behind the glass.
    light += COBALT * (1.4 * ticks + 0.14 * swept + answers(px)) * mix(1.0, 0.33, inside);

    // Under the glass: a cool streak that slides with the window, and the
    // tungsten edge light's spill along its upper glass.
    int over = seen.over;
    if (over >= 0) {
        Window o = window(px, over);
        vec4 r = o.rect;
        light += (TUNGSTEN * 0.02 * exp(-(px.y - r.y) / 60.0) + COBALT * 0.012 * glassStreak(px, r)) * o.alpha * inside;
    }

    // The bar's lower edge: a tungsten hairline, cobalt as you speak.
    float below;
    if (atBar(px, below)) {
        float line = 1.0 - smoothstep(0.3, 1.1, abs(below));
        light += mix(TUNGSTEN * 0.5, COBALT, voice) * line * (0.6 + 0.5 * voice);
    }
    col = 1.0 - (1.0 - col) * exp(-light * 1.3);
    // Under the glass the picture shows smoked, so the glass never has to
    // hold it. Drawn coarse (spread above 0), the world is the glass's alone,
    // so all of it is smoked there and the frost never blurs unsmoked light
    // in at an edge; the screen round each window shows the photograph as it
    // is.
    float smoke = spread > 0.0 ? 1.0 : inside;
    if (smoke > 0.0) col = mix(col, smoked(col), smoke);
    return vec4(col, 1.0);
}

// Each window's edge (specs/depth.md, part 2): edge-lit hardware. Its outer
// three pixels show the picture bent through it; one hairline traces it in
// warm tungsten-titanium, brightest on the edges facing the light. On the
// window in hand the hairline is tactical cobalt, white-hot where it meets
// the light, and each corner is cut at 45 degrees in light, 6 px off the
// corner. A front passing behind the edge brightens it.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 20.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec4 r = w.rect;
    vec2 n = edgeNormal(px, r, w.rounding);
    vec3 behind = worldAt(px + n * 8.0).rgb;
    float passing = smoothstep(0.06, 0.3, behind.b - 0.4 * behind.r);
    float facing = 0.5 + 0.5 * dot(n, TO_LIGHT);
    // On the window in hand, the light catches the cobalt where its top and
    // left edges meet and runs off along them.
    float sheen = exp(-(px.x - r.x + px.y - r.y) / 220.0);
    vec3 tint = focus ? mix(COBALT, vec3(0.86, 0.92, 1.0), 0.65 * sheen) : TUNGSTEN * (0.30 + 0.45 * facing);
    float hair = 1.0 - smoothstep(0.35, 1.2, abs(d - 0.5));
    float rim = min(hair * (focus ? 1.0 : 0.75 + 0.2 * w.lift) * (1.0 + 0.6 * passing), 1.0);
    // The cut corners: a 12 px stroke across each corner at 45 degrees.
    float cut = 0.0;
    if (focus) {
        vec2 q = abs(px - r.xy - r.zw * 0.5) - r.zw * 0.5;
        float diag = abs(q.x + q.y - 6.0) * 0.7071;
        float span = abs(q.x - q.y) * 0.7071;
        cut = (1.0 - smoothstep(0.4, 1.2, diag)) * (1.0 - smoothstep(6.0, 7.5, span)) * step(0.0, max(q.x, q.y));
    }
    float side = glassSide(d, 3.0);
    vec3 col = behind * 1.15 * side * 0.85 * (1.0 - hair) + tint * rim + mix(COBALT, vec3(1.0), 0.25) * cut;
    float a = clamp(max(max(side * 0.85, rim), cut), 0.0, 1.0);
    return vec4(min(col, vec3(a)), a);
}
