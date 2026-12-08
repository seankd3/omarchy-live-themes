// omarchy-cinema contract 18
// Roadster, Afterburner Tunnel: the cockpit at cruise, past Mach. A thin
// white horizon banks slowly over a deep crimson haze, a fighter's pitch
// ladder floats round it, and fine crimson gates of a speed tunnel come out
// of the afterburner glow at the horizon's middle and slide past the viewer,
// with a few telemetry streaks racing out along the tunnel's rays. Every
// window sits in faint red corner brackets; the lock frame holds the focused
// one. Each pixel is worked out once, with no loop over the tunnel: it runs
// at 120 Hz on an integrated GPU.

const vec3 WHITE = vec3(1.0, 0.94, 0.94);
const float HORIZON = 0.46;  // of the screen's height, at the tunnel's middle
const float GATE = 640.0;    // a gate's half-height, in px, one depth unit out
const float RUNG = 120.0;    // the pitch ladder's rungs apart, in px

// The light the glass reads: each colour's chroma raised by half in linear
// light, then each colour brighter than KNEE folded smoothly under CEILING,
// keeping its hue, so the gates and the afterburner glow through the glass
// in red and white-hot, and the glass holds muted text at 4.5:1 over all of
// it.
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

// The point px as the banked cockpit sees it: from the tunnel's middle, x
// along the horizon, y below it.
vec2 banked(vec2 px) {
    float bank = 0.035 * sin(cycle(48.0) * TAU);
    vec2 q = px - resolution * vec2(0.5, HORIZON);
    return vec2(q.x * cos(bank) + q.y * sin(bank), q.y * cos(bank) - q.x * sin(bank));
}

// The tunnel, the horizon and the ladder at px, `veil` of it shown, `voice`
// brightening the gates and the afterburner.
vec3 cockpit(vec2 px, vec3 red, float veil) {
    vec2 h = banked(px);
    float r = length(h);
    vec3 light = vec3(0.0);

    // The horizon: a thin white line in a crimson haze, deeper below it.
    float toHorizon = abs(h.y);
    light += WHITE * glowLine(toHorizon, 0.9) * 0.5;
    light += red * (0.18 * exp(-toHorizon / 38.0) + (h.y > 0.0 ? 0.09 : 0.05) * exp(-toHorizon / 300.0));

    // The afterburner at the tunnel's middle: a white-hot core in a crimson
    // bloom, flaring with the voice.
    light += mix(red, WHITE, 0.6) * exp(-r / 14.0) * (0.5 + 0.5 * voice);
    light += red * exp(-r / 160.0) * (0.12 + 0.12 * voice);

    // The gates: a rect every depth unit, wide as the screen, sliding out of
    // the middle half a unit a second. A pixel's depth on the nearest gate
    // through it gives its distance to the gate in depth and, scaled by how
    // fast depth changes there, in px. Where gates crowd closer than a few
    // px they give way to the haze; near the viewer they fade out.
    float m = max(abs(h.x) / 1.6, abs(h.y));
    float z = GATE / max(m, 1.0);
    float f = fract(z + cycle(8.0) * 4.0);
    float apart = m * m / GATE;
    float gate = glowLine(min(f, 1.0 - f) * apart, 0.8 + 0.5 * spread) * (1.0 + 0.4 * spread);
    float present = smoothstep(4.0, 16.0, apart) * (1.0 - smoothstep(700.0, 1400.0, m));
    light += mix(red, WHITE, 0.15) * gate * present * 0.34 * (1.0 + 0.8 * voice);

    // Telemetry streaks: in a few of the tunnel's 120 rays, a dash races out
    // from the middle every five seconds.
    float rays = atan(h.y, h.x) / TAU * 120.0;
    float seed = hash(vec2(floor(rays), 2.7));
    if (seed > 0.9) {
        // Its head runs out at a steady speed in depth, so faster on screen
        // the further out it is, its tail an eighth as long as it is far,
        // fading as it nears the screen's edge.
        float head = 40.0 * exp(4.0 * fract(cycle(5.0) + seed * 7.0));
        float across = abs(fract(rays) - 0.5) * r * TAU / 120.0;
        float dash = step(r, head) * exp(-max(head - r, 0.0) / (0.12 * head)) * (1.0 - smoothstep(0.4, 1.3 + spread, across));
        light += mix(red, WHITE, 0.5) * dash * smoothstep(40.0, 160.0, r) * (1.0 - smoothstep(500.0, 1300.0, head)) * 0.6;
    }

    // The pitch ladder: rungs every RUNG px above and below the horizon,
    // three each way, a gap in the middle and a tick at each outer end
    // pointing to the horizon; those below are dashed.
    float k = floor(h.y / RUNG + 0.5);
    if (k != 0.0 && abs(k) <= 3.0) {
        float dy = h.y - k * RUNG, ax = abs(h.x);
        float bar = length(vec2(max(max(130.0 - ax, ax - 250.0), 0.0), dy));
        float tick = segment(vec2(ax, dy), vec2(250.0, 0.0), vec2(250.0, -sign(k) * 16.0));
        float dashed = k > 0.0 ? step(fract(ax / 22.0), 0.6) : 1.0;
        light += mix(red, WHITE, 0.5) * glowLine(min(bar, tick), 0.9 + 0.5 * spread) * dashed * (0.56 - 0.1 * abs(k));
    }
    return light * veil;
}

// The cockpit answering what happened lately, briefly and softly, at px: a
// red ring where a window closed, a flash round a landing window and a
// shock spreading from it, brackets closing onto an opening window, and an
// edge warming as focus takes it.
vec3 answers(vec2 px, vec3 red) {
    vec3 light = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.2) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            float front = closingFront(px, e);
            if (front > 120.0) continue;
            light += red * (glowLine(front, 1.2) * 0.5 + 0.08 * exp(-front / 30.0)) * swell(age, 0.1, 0.9);
            continue;
        }
        vec4 rect = impulseRect(k);
        float d = rectDistance(px, rect, 0.0);
        if (kind == LAND) {
            light += mix(red, WHITE, 0.3) * exp(-max(d, 0.0) / 45.0) * step(0.0, d) * exp(-age * 5.0) * 1.6 * e.w;
            float front = abs(d - age * 700.0);
            if (front > 300.0) continue;
            float glow = (1.0 - smoothstep(0.0, 1.2, age)) * exp(-age * 1.8) * e.w;
            light += red * (glowLine(front, 2.0) + 0.35 * exp(-front / 60.0)) * glow * step(0.0, d);
            continue;
        }
        if (d < 0.0 || d > 200.0) continue;
        if (kind == OPEN) {
            if (age > 0.6) continue;
            float t = age / 0.6;
            float gap = mix(60.0, 12.0, t * t);
            if (abs(d - gap) < 60.0) light += mix(red, WHITE, 0.3) * glowLine(brackets(px, rect, gap, 48.0), 1.2) * 0.6 * swell(age, 0.15, 0.6);
        } else if (kind == FOCUS) {
            light += red * 0.3 * focusWarmth(d, e);
        }
    }
    return light;
}

// A moving window's wake, which may shine: streaks back from its trailing
// edge across its width, and the flight path marker riding ahead of it.
vec3 wake(vec2 px, Window w, vec3 red) {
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
    vec2 m = px - (r.xy + r.zw * 0.5 + n * (ext + 50.0 + speed * 0.02));
    if (length(m) > 25.0 + glowReach(0.42, 7.0)) return light;
    float ring = abs(length(m) - 9.0);
    float wings = abs(m.y) + max(abs(abs(m.x) - 17.0) - 8.0, 0.0);
    float fin = abs(m.x) + max(abs(m.y + 13.0) - 4.0, 0.0);
    light += mix(red, WHITE, 0.7) * glowLine(min(ring, min(wings, fin)), 1.4) * smoothstep(150.0, 600.0, speed) * 1.3 * w.alpha;
    return light;
}

vec4 backdrop(vec2 px) {
    vec3 red = accent;
    vec3 light = vec3(0.0);

    // One pass over the windows: what px is behind, faint corner brackets on
    // every window but the focused one, and a moving window's wake.
    Seen seen = UNSEEN;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        if (i != focusedIndex && abs(edgeDistance(w) - 22.0) < 54.0 + w.rounding) light += red * glowLine(brackets(px, w.rect, 22.0, 34.0), 1.0) * 0.4 * w.alpha;
        if (length(w.velocity) >= 40.0) light += wake(px, w, red);
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    // Behind a window's smoked glass most of the light shows, behind the
    // bar's a trace.
    light += cockpit(px, red, mix(mix(1.0, 0.9, inside), 0.16, step(px.y, reserved.x)));

    // The voice: a pulse along the horizon beneath the focused window.
    if (voice > 0.005 && focusAlpha > 0.0) {
        float toHorizon = abs(banked(px).y);
        float span = exp(-abs(px.x - focused.x - focused.z * 0.5) / max(focused.z * 0.45, 160.0));
        light += mix(red, WHITE, 0.45) * exp(-toHorizon / 10.0) * span * voice * 0.48 * focusAlpha;
    }

    // The lock frame: fine light brackets close round the focused window,
    // tightening and brightening while dictating.
    if (focusAlpha > 0.0) {
        float d = brackets(px, focused, 12.0 - 2.5 * voice, 48.0 + 6.0 * voice);
        light += mix(red, WHITE, 0.30 + 0.25 * voice) * glowLine(d, 1.2) * (0.82 + 0.35 * voice) * focusAlpha;
    }

    // The answers read through the glass more than the scene does.
    light += answers(px, red) * mix(1.0, 0.6, inside);

    // The glass catches the cockpit's light along its upper edge.
    if (seen.over >= 0) {
        Window o = window(px, seen.over);
        light += mix(red, WHITE, 0.5) * (0.07 * glassStreak(px, o.rect) + 0.09 * exp(-(px.y - o.rect.y) / 90.0)) * o.alpha;
    }

    // The bar's lower edge: a red line with a white marker sweeping along it.
    float underBar;
    if (atBar(px, underBar)) {
        float edge = glowLine(abs(underBar), 1.1);
        float marker = exp(-abs(px.x + 300.0 - cycle(8.0) * (resolution.x + 600.0)) / 45.0);
        light += red * edge * 0.8 + WHITE * edge * marker * 2.5 + red * 0.05 * step(underBar, 0.0);
    }

    // A lens's falloff, and bright light saturating toward white as on film.
    // Drawn coarse, the world is the glass's alone (its frost and the frames'
    // sides), and it is folded to the light the glass reads.
    vec2 lens = px / resolution - 0.5;
    light *= 1.0 - 0.6 * dot(lens, lens);
    vec3 col = background + (1.0 - exp(-light * 1.3));
    return vec4(spread > 0.0 ? underGlass(col) : col, 1.0);
}

// Each window's edge: a cockpit display's bezel, a fine quiet red line,
// brighter on the side facing the horizon and as focus lifts it, the world
// bent through its outer pixels, and light passing behind running into it.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 22.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    float flare = windowFlare(w.i, 1.4);
    float breath = focus ? voice : 0.0;
    vec3 tint = focus ? vec3(1.0, 0.18, 0.18) : vec3(0.45, 0.13, 0.13);
    float outerFade = 1.0 - smoothstep(10.0, 22.0, d);
    vec3 col = accent * exp(-max(d, 0.0) / 7.5) * step(0.0, d) * outerFade * (focus ? 0.18 * (1.0 + 0.6 * flare + 0.45 * breath) : 0.04);
    float a = 0.0;
    if (d < 10.0) {
        vec4 r = w.rect;
        vec2 n = edgeNormal(px, r, w.rounding);
        float toward = 0.55 + 0.45 * max(dot(n, vec2(0.0, r.y + r.w * 0.5 > resolution.y * HORIZON ? -1.0 : 1.0)), 0.0);
        vec3 behind = worldAt(px - n * 12.0).rgb;
        float passing = smoothstep(0.04, 0.24, dot(behind, vec3(0.3, 0.5, 0.2)));
        float line = glowLine(abs(d - 0.5), 0.9) * toward * (focus ? 0.58 : 0.48) * (1.0 + 0.6 * w.lift + 0.5 * flare + 0.35 * breath);
        float edge = glassSide(d, 4.5);
        col += behind * 1.1 * edge + tint * line + mix(tint, WHITE, 0.55) * line * (passing * 2.0 + 0.35 * flare + 0.25 * breath);
        a = clamp(max(edge * 0.88, line * (1.0 + passing)), 0.0, 1.0);
    }
    return vec4(col, a);
}
