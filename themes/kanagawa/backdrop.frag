// omarchy-cinema contract 18
// Kanagawa: the theme's own wallpaper, Hokusai's Great Wave off Kanagawa,
// alive. The print breathes slowly and leans a little away from the focused
// window; the sea swells under it in a slow undulation and its currents part
// round every window. The foam's white catches a paper-gold gleam that
// travels across the print and gathers where a window's frame meets it.
// Windows cast soft sumi-lacquer shadows on the sea; the focused one wears
// one gold hairline. Through every window's sumi glass the whole print still
// reads, its wave, sky and foam. Dictating, the swell rises.

const vec3 LACQUER = vec3(0.050, 0.050, 0.075);
const vec3 INDIGO = vec3(0.118, 0.165, 0.243);
const vec3 WAVE = vec3(0.176, 0.310, 0.404);
const vec3 FOAM_BLUE = vec3(0.400, 0.560, 0.640);
const vec3 GOLD = vec3(0.863, 0.843, 0.729);
const vec3 CARP = vec3(0.902, 0.765, 0.518);
const vec3 HAIRLINE = vec3(0.330, 0.330, 0.427);
// The brightest the print shows under the glass (sRGB luma): paper white at
// glass 0.52 then sits under where glass.glsl holds muted text at 4.5:1 on
// the lightest shade, lighter_background (0.282), with room for the dither.
const float CEILING = 0.26;
// The light falls from above and a little to the left.
const vec2 LIGHT = vec2(0.25, 1.0);

float luma(vec3 c) {
    return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

// Where px reads the wallpaper: breathing 1% about the screen's middle over
// 40 s and leaning up to 14 px away from the focused window, held 2% in from
// the print's edges so the lean never runs off it; `sway` moves it further.
vec2 lens(vec2 px, vec2 sway) {
    vec2 mid = resolution * 0.5;
    float zoom = 1.025 + 0.005 * sin(cycle(40.0) * TAU);
    vec2 lean = (focused.xy + focused.zw * 0.5 - mid) * vec2(0.012, 0.008) * focusAlpha;
    return mid + (px - mid) / zoom + lean + sway;
}

// How much of px is the print's foam: its bright, unsaturated paper white,
// not the warm sky.
float foamOf(vec3 c) {
    float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    return smoothstep(0.62, 0.85, luma(c)) * (1.0 - smoothstep(0.08, 0.20, chroma));
}

// What the glass shows of the print: the whole woodblock, its light eased
// down a soft knee so paper white lands just under the glass's 4.5:1 hold
// (glass.glsl) instead of clipping to flat grey there. The sky keeps its
// washi peach and the wave its Prussian blue; the foam, `foam` of it, turns
// the wave's indigo, white paper seen through sumi glass.
vec3 underGlass(vec3 photo, float foam) {
    vec3 c = photo * (CEILING * 1.3 / (luma(photo) + 0.3));
    return mix(c, WAVE * (luma(c) / luma(WAVE)), 0.5 * foam);
}

// The sea's slow swell at px: two long waves rolling across each other,
// stronger toward the near sea and when the voice raises them, in px.
vec2 swellAt(vec2 px) {
    float grow = (0.5 + 0.5 * smoothstep(0.15, 0.75, px.y / resolution.y)) * (1.0 + voice * 0.8);
    return vec2(sin(px.x * 0.0065 + px.y * 0.0030 + cycle(12.0) * TAU),
                cos(px.y * 0.0090 - px.x * 0.0020 - cycle(10.0) * TAU)) * 1.3 * grow;
}

// One-shot answers: x = foam-blue ink, y = paper-gold light; `bend` moves
// where the print is read, the sea rippling.
vec2 answers(vec2 px, out vec2 bend) {
    vec2 a = vec2(0.0);
    bend = vec2(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.5) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            // A drop of ink lifted from the sea: its ring spreads and thins.
            float front = closingFront(px, e);
            if (front > 140.0) continue;
            float g = swell(age, 0.1, 1.0);
            bend += normalize(px - e.xy + 1e-3) * exp(-front / 30.0) * 2.0 * g;
            a.x += (1.0 - smoothstep(0.6, 2.0, front)) * 0.55 * g;
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 420.0) continue;
        if (kind == OPEN) {
            // Ink bleeds out round the new window and settles onto its edge.
            if (age > 0.8) continue;
            float on = openingFront(d, age);
            float g = swell(age, 0.15, 0.8);
            a.y += (1.0 - smoothstep(0.5, 1.8, on)) * 0.6 * g;
            a.x += exp(-on / 24.0) * 0.25 * g;
        } else if (kind == LAND) {
            // The window settles into the sea: the print ripples out from
            // it, the ripple's crest caught in gold.
            float f = d - age * 260.0;
            float g = (1.0 - smoothstep(0.0, 1.5, age)) * exp(-age * 1.3) * e.w;
            bend += normalize(px - e.xy + 1e-3) * sin(clamp(f / 30.0, -3.14159, 3.14159)) * exp(-abs(f) / 70.0) * 5.0 * g;
            a.y += exp(-abs(f - 10.0) / 18.0) * 0.55 * g;
        } else if (kind == FOCUS) {
            a.y += 0.6 * focusWarmth(d, e);
        }
    }
    return a;
}

// A moving window drags the sea after it: the print bends into its wake
// and a brush stroke trails from its corners.
void wake(vec2 px, Window w, inout float stroke_, inout vec2 flow) {
    float speed = length(w.velocity);
    if (speed < 40.0) return;
    float k = wakeStrength(w, 1100.0);
    vec4 r = w.rect;
    vec2 tail = -w.velocity * 0.3;
    for (int c = 0; c < 4; c++) {
        vec2 a = r.xy + r.zw * vec2(float(c & 1), float(c >> 1));
        float t = clamp(dot(px - a, tail) / max(dot(tail, tail), 1e-3), 0.0, 1.0);
        float dist = segment(px, a, a + tail);
        stroke_ += exp(-dist / (2.0 + 10.0 * t)) * (1.0 - t) * (1.0 - t) * 0.8 * k;
    }
    float behind = rectDistance(px, ago(w, 0.15), w.rounding);
    flow -= w.velocity * 0.006 * k * exp(-max(behind, 0.0) / 60.0);
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float near = 0.0, lifted = 0.0, focusRounding = 0.0, shadow = 0.0, brush = 0.0;
    vec2 flow = vec2(0.0);
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        float d = max(w.d, 0.0);
        near += exp(-d / 60.0) * w.alpha;
        // The current parts round each window and runs along its sides.
        if (d < 200.0 && w.d > -1.0) {
            vec2 n = edgeNormal(px, w.rect, w.rounding);
            flow -= (n * 2.4 * exp(-d / 50.0) + vec2(n.y, -n.x) * 1.6 * exp(-d / 36.0)) * w.alpha;
        }
        if (w.lift > 0.0) lifted = max(lifted, w.lift * exp(-d / 90.0) * w.alpha);
        if (w.i == focusedIndex) focusRounding = w.rounding;
        shadow = max(shadow, windowShadow(px, w, LIGHT, 12.0 + 22.0 * w.lift, 18.0 + 26.0 * w.lift));
        wake(px, w, brush, flow);
    }
    float nearest = seen.nearest;
    float inside = 1.0 - smoothstep(-1.0, 1.0, nearest);
    near = clamp(near, 0.0, 1.0);

    vec2 bend;
    vec2 a = answers(px, bend);
    vec3 photo = wallpaperAt(lens(px, swellAt(px) + flow + bend));

    float foam = foamOf(photo);
    vec3 col = photo;
    if (nearest > -1.0) {
        vec3 world = photo;
        vec2 uv = px / resolution;

        // The foam catches paper gold: a gleam travelling slowly across the
        // print every 20 s, and a steady one where a window's frame meets it.
        float sweep = dot(uv, vec2(0.86, 0.5)) - (cycle(20.0) * 2.0 - 0.45);
        float gleam = exp(-sweep * sweep * 60.0) * 0.16 + exp(-max(nearest, 0.0) / 40.0) * 0.20 + voice * 0.12;
        world = mix(world, GOLD, foam * gleam);

        // Grounded: soft sumi-lacquer shadows, the sea dimming as a window
        // nears it; a lifted window catches the gold.
        world *= 1.0 - near * 0.12;
        world = mix(world, LACQUER, shadow * 0.55);
        world = mix(world, GOLD, lifted * 0.04);

        // Paper-gold breath round the focused window.
        float fd = focusAlpha > 0.0 ? rectDistance(px, focused, focusRounding) : FAR;
        if (fd > -1.0 && fd < 50.0) {
            float flare = focusedIndex >= 0 ? windowFlare(focusedIndex, 0.4) : 0.0;
            world = mix(world, GOLD, exp(-max(fd, 0.0) / 14.0) * (0.16 + 0.14 * flare + 0.10 * voice) * focusAlpha);
        }

        float clear = smoothstep(4.0, 14.0, nearest);
        world = mix(world, CARP, min(a.y, 1.0) * 0.55 * clear);
        world = mix(world, FOAM_BLUE, min(a.x + brush, 1.0) * 0.6 * clear);

        // Voice: a line of paper light runs along the foot.
        if (voice > 0.005) {
            float foot = resolution.y - px.y;
            world = mix(world, GOLD, exp(-foot / (20.0 + 50.0 * voice)) * voice * 0.35 * clear);
        }
        col = mix(world, col, inside);
    }
    // Under the sumi glass the whole print shows, eased so text reads. Drawn
    // coarse (spread above 0), the world is the glass's alone, so all of it
    // eases there and the frost never blurs paper white in at an edge; the
    // screen round each window shows the print as it is.
    col = mix(col, underGlass(col, foam), spread > 0.0 ? 1.0 : inside);
    int over = seen.over;
    if (over >= 0) {
        Window o = window(px, over);
        vec4 r = o.rect;
        float top = exp(-max(px.y - r.y, 0.0) / 80.0);
        col = mix(col, GOLD, (0.04 * glassStreak(px, r) + 0.03 * top) * o.alpha * inside);
    }

    float below;
    if (atBar(px, below)) {
        col = mix(col, LACQUER, 0.4 * step(below, 0.0));
        col = mix(col, WAVE, (1.0 - smoothstep(0.3, 1.1, abs(below))) * 0.8);
        col = mix(col, GOLD, (1.0 - smoothstep(0.3, 1.0, abs(below + 2.0))) * 0.10);
    }
    return vec4(col, 1.0);
}

// Each window's edge: lacquered wood. The print just outside bends through
// its outer pixels, a fine lacquer hairline holds it at rest and gleams a
// little where it faces the light above, and the focused window wears one
// paper-gold hairline with a soft gold breath.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 16.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec2 n = edgeNormal(px, w.rect, w.rounding);
    float flare = windowFlare(w.i, 0.5);
    vec3 outside = worldAt(px + n * 9.0).rgb;
    float gleam = max(-n.y, 0.0);

    float edge = glassSide(d, 4.0);
    vec3 bent = mix(outside, INDIGO, 0.25);
    vec3 tint = focus ? mix(GOLD, CARP, 0.2 * (1.0 - gleam)) : mix(HAIRLINE, WAVE * 1.6, 0.3 * gleam);
    float line = focus
        ? (1.0 - smoothstep(0.5, 1.5, abs(d - 0.7))) * 0.95
        : (1.0 - smoothstep(0.35, 1.1, abs(d - 0.5))) * 0.80;
    float glint = line * gleam * 0.18;
    float halo = focus ? exp(-max(d, 0.0) / 7.0) * step(0.0, d) * (0.14 + 0.16 * flare) : 0.0;

    float a = clamp(max(max(edge * 0.6, line), halo), 0.0, 1.0);
    vec3 col = bent * edge * 0.6 * (1.0 - line) + tint * line + GOLD * glint + GOLD * halo;
    return vec4(min(col, vec3(a)), a);
}
