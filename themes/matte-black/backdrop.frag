// omarchy-cinema contract 19
// Matte Black: Omarchy's own Matte Black wallpapers (the ship at sea, the
// dark waters, the dot hands) kept as they are, brought alive. The picture
// breathes a percent nearer and back every 45 s and leans toward the window
// in hand, and a long soft light, combed like brushed metal, sways across it
// and back every four minutes. The windows are machined panels resting over
// it: each casts a short dark shadow away from the light and catches a steel
// glint on the chamfer that faces it, and the one in hand is traced in warm
// industrial safety amber and registered by titanium corner brackets. Through
// every panel's smoked glass the picture still reads, its light folded in
// its own hue. A dragged panel leaves a wake like heat off a cut; a landing
// rings the picture once.

const vec2 TO_LIGHT = vec2(-0.5812, -0.8137); // the soft-box, up and to the left
const vec3 STEEL = vec3(0.80, 0.81, 0.83);
const vec3 HOT = vec3(1.0, 0.78, 0.42); // amber run hot, where light is brightest
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
// The picture's light under the glass (linear luminance): raised by LIFT up
// to KNEE, so the dark waters read through the smoke, then folded on a
// straight line in log light toward CEILING, which full white reaches.
// glass.glsl holds muted #9a9a9d at 4.5:1 once glass 0.5 over #121212 lets
// the frost pass about 0.086; CEILING sits under that for the frost's blur,
// its dither and the light laid over the picture.
const float LIFT = 2.2, KNEE = 0.012, CEILING = 0.07;
const float FOLD = log(CEILING / (LIFT * KNEE)) / log(1.0 / KNEE);

// The wallpaper, alive: drawn 0.5% to 1.5% nearer, breathing every 45 s, and
// leaning toward the focused window within the margin that leaves, so its
// edge never shows.
vec3 wall(vec2 px) {
    float zoom = 1.01 + 0.005 * sin(cycle(45.0) * TAU);
    vec2 mid = resolution * 0.5;
    vec2 toward = (focused.xy + focused.zw * 0.5 - mid) / mid * focusAlpha;
    return wallpaperAt(mid + (px - mid) / zoom + toward * mid * (1.0 - 1.0 / zoom) * 0.8);
}

// What the smoked glass shows of the picture: dark passages raised through
// the smoke, and light folded down in its own hue, so the ship's sun stays
// brighter than its amber sky and the dot hands stay dots, never clipped flat
// grey. What folds furthest cools a touch toward steel.
vec3 underGlass(vec3 c) {
    vec3 l = pow(max(c, 0.0), vec3(2.2));
    float y = max(dot(l, LUMA), 1e-6);
    float held = LIFT * (y <= KNEE ? y : KNEE * pow(y / KNEE, FOLD));
    l = mix(l, STEEL * (y / dot(STEEL, LUMA)), 0.15 * max(1.0 - held / y, 0.0)) * (held / y);
    return pow(l, vec3(1.0 / 2.2));
}

// The soft-box's reflection on the picture: a broad band of light lying
// across it, swaying every four minutes, combed into fine streaks along its
// length as light lies on brushed metal; `lean` slides it after a dragged
// panel. Drawn coarse for the frost, the streaks fade with the spread.
float sheen(vec2 px, float lean) {
    vec2 dir = vec2(0.86, 0.51);
    float x = dot(px / resolution - 0.5, dir) - 0.30 * sin(cycle(240.0) * TAU) - lean;
    float band = 0.75 * exp(-x * x / 0.045) + 0.25 * exp(-x * x / 0.004);
    float brushed = (noise(vec2(dot(px, dir) * 0.7, dot(px, vec2(-dir.y, dir.x)) * 0.004)) - 0.5) / (1.0 + spread);
    return band * (1.0 + 0.9 * brushed);
}

// The picture answering what happened lately, briefly: steel light (x),
// amber light (y), and how far it dims, as a dent in the sheen (z).
vec3 answers(vec2 px) {
    vec3 a = vec3(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.4) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            // The panel lifts away: a soft dent spreads where it sat, edged
            // by a faint amber ring.
            float front = closingFront(px, e);
            if (front > 140.0) continue;
            float glow = swell(age, 0.1, 0.9);
            a.z += exp(-front / 45.0) * 0.35 * glow;
            a.y += glowLine(front, 1.0) * 0.22 * glow;
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 520.0) continue;
        if (kind == OPEN) {
            // A precision line settles onto the new panel's edge.
            if (age > 0.7) continue;
            a.y += glowLine(openingFront(d, age), 1.0) * 0.55 * swell(age, 0.12, 0.7);
        } else if (kind == LAND) {
            // The picture rings once: a broad steel swell runs out from the
            // panel, and its edge sparks amber where it met it.
            float f = d - age * 520.0;
            float glow = (1.0 - smoothstep(0.0, 1.4, age)) * exp(-age * 1.8) * e.w;
            a.x += (exp(-abs(f) / 34.0) * 0.32 + exp(-abs(f) / 120.0) * 0.1) * glow;
            a.y += exp(-d / 9.0) * exp(-age * 5.0) * 1.1 * e.w;
        } else if (kind == FOCUS) {
            a.y += 0.35 * focusWarmth(d, e);
        }
    }
    return a;
}

vec4 backdrop(vec2 px) {
    // One pass over the panels: which one this point is under, how lifted the
    // nearest are (the sheen gathers under a lifted panel), the shadow they
    // cast away from the light, and the warm wake a dragged panel leaves over
    // its last 0.15 s.
    Seen seen = UNSEEN;
    float shadow = 0.0, lifted = 0.0;
    vec3 wake = vec3(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        lifted = max(lifted, (0.35 + 0.65 * w.lift) * exp(-max(w.d, 0.0) / 110.0) * w.alpha);
        shadow = max(shadow, windowShadow(px, w, -TO_LIGHT, 10.0 + 22.0 * w.lift, 12.0 + 30.0 * w.lift));
        float speed = length(w.velocity);
        if (speed >= 40.0 && w.d > 0.0 && edgeDistance(w) < 40.0 + speed * 0.15) {
            // The panel swept back over its last 0.15 s: px slid forward
            // along the motion by up to that far meets the panel.
            vec2 n = w.velocity / speed;
            vec4 r = w.rect;
            float ext = 0.5 * (abs(n.x) * r.z + abs(n.y) * r.w);
            float reachBack = speed * 0.15;
            float along = clamp(dot(px - r.xy - r.zw * 0.5, -n) - ext, 0.0, reachBack);
            float t = rectDistance(px + n * along, r, w.rounding);
            float fade = 1.0 - along / reachBack;
            vec3 tint = w.i == focusedIndex ? mix(accent, HOT, 0.3) : STEEL * 0.6;
            wake += tint * exp(-max(t, 0.0) / 9.0) * fade * fade * 0.5 * wakeStrength(w, 1400.0);
        }
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);

    vec3 a = answers(px);
    float dent = min(a.z, 0.8);

    // The picture, grounded: darker in the panels' shadows and in a dent.
    vec3 col = wall(px) * (1.0 - 0.6 * shadow) * (1.0 - 0.3 * dent);

    // The soft-box's brushed sheen over it, raised by lifted panels.
    float shade = 1.0 - 0.6 * shadow;
    vec3 light = STEEL * sheen(px, focusVelocity().x * 0.00004) * (1.0 + 0.9 * lifted) * (1.0 - dent) * 0.05 * shade;

    // The focused panel's precision glow, warm and close to its edge, as
    // present as the focus and a little brighter while you dictate.
    if (focusAlpha > 0.0 && inside < 1.0 && focusedIndex >= 0) {
        float fd = rectDistance(px, focused, window(px, focusedIndex).rounding);
        if (fd > -1.0 && fd < 120.0)
            light += accent * exp(-max(fd, 0.0) / 16.0) * 0.12 * (1.0 + 0.8 * voice) * focusAlpha * (1.0 - inside);
    }

    // The answers and wakes read through the glass at half strength.
    light += (STEEL * a.x + accent * a.y + wake) * mix(1.0, 0.5, inside);

    // Under the glass only an even satin shows: a soft steel streak that
    // slides with the panel and a cool line of light along its upper glass.
    int over = seen.over;
    if (over >= 0) {
        Window o = window(px, over);
        vec4 r = o.rect;
        light += STEEL * (0.022 * glassStreak(px, r) + 0.02 * exp(-(px.y - r.y) / 70.0)) * o.alpha * inside;
    }

    // The bar sits in a milled slot: a dark groove under it, then a fine
    // amber safety line, and the line warms along its length as you speak.
    float below;
    if (atBar(px, below)) {
        col *= 1.0 - 0.45 * exp(-max(below, 0.0) / 3.0) * step(0.0, below);
        float line = 1.0 - smoothstep(0.3, 1.1, abs(below));
        float warm = exp(-abs(px.x / resolution.x - 0.5 - 0.5 * sin(cycle(20.0) * TAU)) * 3.0);
        light += accent * line * (0.30 + 0.20 * warm + 0.9 * voice);
        light += accent * exp(-abs(below) / 10.0) * 0.06 * voice;
    }

    // A lens's falloff: the corners rest darker.
    vec2 lens = px / resolution - 0.5;
    float fall = 1.0 - 0.5 * dot(lens, lens);
    col = 1.0 - (1.0 - col * fall) * exp(-light * fall * 1.25);
    // Drawn coarse (spread above 0), the world is the smoked glass's alone,
    // so all of it shows as the glass does and the frost never blurs
    // unfolded light in at an edge; the screen round each panel shows the
    // picture as it is.
    float smoke = spread > 0.0 ? 1.0 : inside;
    if (smoke > 0.0) col = mix(col, underGlass(col), smoke);
    return vec4(col, 1.0);
}

// Each panel's edge (specs/depth.md, part 2): a machined chamfer. The picture
// bends through its outer four pixels; one crisp hairline traces it, steel
// on the side facing the light and graphite on the far side; on the panel in
// hand that hairline is safety amber, running hot where it turns a corner,
// with a close warm glow outside it and titanium brackets at its corners.
// Light passing behind the edge catches it.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 26.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec4 r = w.rect;
    vec2 n = edgeNormal(px, r, w.rounding);
    float facing = 0.5 + 0.5 * dot(n, TO_LIGHT);
    vec3 behind = worldAt(px - n * 8.0).rgb;
    float passing = smoothstep(0.25, 0.7, max(behind.r, behind.g));
    // How close to a corner, along the edge: 1 at the corner.
    vec2 q = abs(px - r.xy - r.zw * 0.5) - r.zw * 0.5;
    float corner = exp(-max(-max(q.x, q.y), 0.0) / 6.0) * exp(-max(-min(q.x, q.y), 0.0) / 22.0);
    vec3 tint = focus ? mix(accent, HOT, 0.35 * corner) : mix(vec3(0.17), STEEL * 0.55, facing);
    float hair = 1.0 - smoothstep(0.35, 1.25, abs(d - 0.5));
    float rim = min(hair * (focus ? 0.85 + 0.15 * corner : 0.55 + 0.25 * w.lift) * (1.0 + 0.6 * passing), 1.0);
    float side = glassSide(d, 4.0);
    float halo = focus ? exp(-max(d, 0.0) / 6.0) * step(0.0, d) * 0.22 * (1.0 + 0.6 * voice) : 0.0;
    // The milled bevel just inside: a fine titanium line on the edges that
    // face the light.
    float bevel = (1.0 - smoothstep(0.2, 0.75, abs(d + 1.4))) * facing * facing * 0.45;
    // The panel in hand is registered at its corners by titanium brackets,
    // 14 px arms that seat inward from 14 px out to 6 px as it takes focus or
    // lands.
    float bracket = 0.0;
    if (focus) {
        float o = 6.0 + 8.0 * min(windowFlare(w.i, 0.5), 1.0);
        bracket = (1.0 - smoothstep(0.3, 1.0, abs(max(q.x, q.y) - o))) * (1.0 - smoothstep(13.0, 14.0, -min(q.x, q.y))) * (0.7 + 0.3 * voice);
    }
    vec3 col = behind * 1.1 * side * 0.85 * (1.0 - hair) + tint * rim + accent * halo + STEEL * (bevel + 0.9 * bracket);
    float a = clamp(max(max(max(side * 0.85, rim), halo), max(bevel, bracket)), 0.0, 1.0);
    return vec4(min(col, vec3(a)), a);
}
