// omarchy-cinema contract 19
// White: a gallery in daylight. The wallpaper Omarchy shows, its white
// architectural paper kept pure, breathes a hair closer and back and leans
// toward the focus, while a pool of skylight caustics sweeps slowly across
// it. Windows are frosted crystal plates hung in front: a contact shadow and a
// long soft paper drop shadow, deeper for the focused plate, lagging behind
// a dragged plate as a held object's would. Opening sets a plate down onto
// its shadow, closing leaves a soft fold of shade, a landing presses a
// ripple through the wallpaper, and dictation opens the skylight. No colour
// anywhere: focus is a graphite hairline and a deeper lift. The wallpaper
// reads through the plates as Omarchy draws it; only what is darker than KNEE
// lifts, smoothly toward FLOOR, so muted ink keeps 4.5:1 on all four glass
// shades without the glass's hold (plugin/glass.glsl) stepping in.

const vec3 WHITE = vec3(1.0);
const vec3 HAIRLINE = vec3(0.80);
const vec3 GRAPHITE = vec3(0.18);
const vec3 SHADE = vec3(0.80);
const vec2 LIGHT = vec2(-0.30, -0.95);
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

// The darkest the wallpaper may be under glass: at glass 0.55 the hold on
// muted (#5c5c5c) starts at 0.65 on lighter_background's shade, so FLOOR
// leaves room for a shadow's edge and the dither. 94 to 99.5% of each stock
// White paper is lighter than KNEE and untouched; only the deepest shadow
// lines between its folds, and Omarchy's logo, lift.
const float FLOOR = 0.68;
const float KNEE = 0.78;

// The wallpaper at q as the gallery hangs it: 2% closer than Omarchy draws
// it, so it can lean, breathing 0.5% closer and back every 30 s; four taps
// a pixel on the exposed backdrop, single tap behind frosted glass or coarse.
vec3 room(vec2 q, bool fast) {
    vec2 c = resolution * 0.5;
    vec2 at = c + (q - c) / (1.02 + 0.005 * sin(cycle(30.0) * TAU));
    if (fast) return wallpaperAt(at);
    return 0.25 * (wallpaperAt(at + vec2(-0.125, -0.375)) + wallpaperAt(at + vec2(0.375, -0.125))
                 + wallpaperAt(at + vec2(0.125, 0.375)) + wallpaperAt(at + vec2(-0.375, 0.125)));
}

// Where the gallery leans: a few px toward the focus and against how fast
// it moves, as the eye follows it.
vec2 lean() {
    vec2 toward = (focused.xy + focused.zw * 0.5 - resolution * 0.5) * 0.008 * focusAlpha;
    vec2 p = toward - focusVelocity() * 0.005;
    float len = length(p);
    return len > 10.0 ? p * 10.0 / len : p;
}

// Daylight through a skylight: soft caustic lines in a pool of light that
// sweeps slowly across the room, wider while dictating.
float skylight(vec2 px) {
    vec2 uv = px / resolution;
    vec2 p = px * 0.0075 + orbit(120.0, 0.6);
    for (int i = 0; i < 3; i++) {
        p += 0.55 * vec2(sin(p.y * 1.3 + cycle(60.0) * TAU), cos(p.x * 1.1 - cycle(90.0) * TAU));
    }
    float lines = pow(1.0 - abs(sin(p.x) * sin(p.y)), 10.0);
    vec2 centre = vec2(0.5 + 0.32 * sin(cycle(180.0) * TAU), 0.30 + 0.08 * cos(cycle(180.0) * TAU));
    float pool = exp(-dot((uv - centre) * vec2(1.0, 1.4), (uv - centre) * vec2(1.0, 1.4)) * (5.0 - 3.0 * voice));
    return lines * pool * (0.30 + 0.45 * voice);
}

// Brief answers: x shade, y light; `bend` is how far a landing presses the
// wallpaper out (px).
vec2 answers(vec2 px, out vec2 bend) {
    vec2 a = vec2(0.0);
    bend = vec2(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        float age = e.z;
        if (age > 1.6) break;
        int kind = impulseKinds[k];
        if (kind == CLOSE) {
            if (age > 1.0) continue;
            float front = closingFront(px, e);
            if (front > 120.0) continue;
            float g = swell(age, 0.1, 1.0);
            a.x += exp(-front / 22.0) * 0.30 * g;
            a.y += exp(-front / 60.0) * 0.25 * g;
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 560.0) continue;
        if (kind == OPEN) {
            if (age > 0.7) continue;
            float on = openingFront(d, age);
            a.x += exp(-on / 14.0) * 0.32 * swell(age, 0.12, 0.7);
        } else if (kind == LAND) {
            float front = d - age * 340.0;
            float g = exp(-age * 2.0) * e.w;
            vec4 r = impulseRect(k);
            vec2 out_ = px - r.xy - r.zw * 0.5;
            bend += out_ / max(length(out_), 1.0) * sin(front * 0.045) * exp(-abs(front) / 80.0) * 7.0 * g;
            a.x += exp(-d / 10.0) * 0.35 * g * (1.0 - smoothstep(0.0, 0.5, age));
        } else if (kind == FOCUS) {
            a.x += 0.30 * focusWarmth(d, e);
        }
    }
    return a;
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float contact = 0.0, cast_ = 0.0;
    vec2 wakePull = vec2(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        contact = max(contact, windowShadow(px, w, -LIGHT, 1.5, 3.5));
        // The long shadow, from where the plate was a moment ago while it
        // moves, so it trails the plate like a held object's, and a subtle
        // draft shifts the skylight paper wake behind a dragged plate.
        Window held = w;
        held.rect = ago(w, 0.09);
        cast_ = max(cast_, windowShadow(px, held, -LIGHT, 12.0 + 22.0 * w.lift, 22.0 + 34.0 * w.lift) * (0.55 + 0.45 * w.lift));
        if (length(w.velocity) > 35.0 && w.d > 0.0 && w.d < 180.0) {
            wakePull += w.velocity * 0.03 * wakeStrength(w, 1200.0) * exp(-w.d / 120.0);
        }
    }
    float wakeLen = length(wakePull);
    if (wakeLen > 18.0) wakePull *= 18.0 / wakeLen;

    float nearest = seen.nearest;
    float inside = 1.0 - smoothstep(-1.0, 1.0, nearest);
    bool fast = spread > 0.0 || inside > 0.99;

    vec2 bend = vec2(0.0);
    vec2 a = (impulseCount > 0 && !fast) ? answers(px, bend) : vec2(0.0);
    vec3 col = room(px - lean() - bend - wakePull, fast);
    if (!fast) col = mix(col, WHITE, skylight(px - wakePull));

    // Under the glass what is darker than KNEE lifts toward white, the darker
    // the more, never below FLOOR. Drawn coarse (spread above 0), the world
    // is the glass's alone, so all of it lifts there and the frost never
    // blurs an unlifted line in at an edge; the screen round each plate shows
    // the paper as Omarchy draws it.
    float y = dot(col, LUMA), under = max(KNEE - y, 0.0);
    float lifted = y + under - (KNEE - FLOOR) * (1.0 - exp(-under / (KNEE - FLOOR)));
    col = mix(col, WHITE, (lifted - y) / max(1.0 - y, 1e-4) * (spread > 0.0 ? 1.0 : 1.0 - smoothstep(-1.0, 1.0, nearest)));

    if (nearest > -1.0) {
        float shade = min(contact * 0.55 + cast_ * 0.40 + a.x, 0.9);
        col *= mix(vec3(1.0), SHADE, shade);
        col = mix(col, WHITE, min(a.y, 1.0) * 0.6);
    }

    // The bar: white, a grey hairline under it and a breath of shadow.
    float below;
    if (atBar(px, below)) {
        col = mix(col, WHITE, 0.9 * step(below, 0.0));
        col = mix(col, HAIRLINE, (1.0 - smoothstep(0.3, 1.0, abs(below - 0.5))) * 0.9);
        col *= 1.0 - 0.05 * step(1.0, below) * exp(-(below - 1.0) / 5.0);
    }
    return vec4(col, 1.0);
}

// Each window's edge: a pale hairline at rest whose top catches the
// daylight; with focus, one crisp graphite hairline. The plate's matte edge
// shows the paper behind it, a little brighter.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 8.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float lit = max(dot(n, LIGHT), 0.0);

    float edge = glassSide(d, 2.5);
    vec3 matte = mix(worldAt(px + n * 5.0).rgb, WHITE, 0.5);

    float line = focus
        ? (1.0 - smoothstep(0.7, 1.4, abs(d - 0.7))) * 1.0
        : (1.0 - smoothstep(0.3, 1.0, abs(d - 0.5))) * 0.9;
    vec3 tint = focus ? GRAPHITE : mix(HAIRLINE, vec3(0.93), lit * 0.6);

    float a = clamp(max(edge * 0.6, line), 0.0, 1.0);
    vec3 col = matte * edge * 0.6 * (1.0 - line) + tint * line;
    return vec4(min(col, vec3(a)), a);
}
