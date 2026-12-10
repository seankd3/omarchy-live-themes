// omarchy-cinema contract 19
// Solitude: Omarchy's own Solitude photographs (the figure on the pole, the
// wreckage, the climb, the ether, the eye) kept as they are, overcast and
// monochrome, brought alive. Behind the glass the paper's light folds down in
// its own warm hue under the glass's 4.5:1 hold, so the figure reads through
// every pane and never flattens to grey. The picture breathes a percent
// nearer and back every 60 s and leans toward the window in hand; mist
// drifts slowly across it, thicker near the ground, and now and then a thin
// glint of rain runs down it. The light is soft and comes from everywhere
// above, so the windows cast only a low diffuse shadow beneath them. Every
// window has the soft 6 px corners of stock Solitude and its border's
// slate-to-mist gradient at 45 degrees. A landing sends ripples out across
// the picture, bending it as water does; speaking brings the rain on a
// little harder.

const vec3 MIST = vec3(0.79, 0.80, 0.80);   // #cacccc, overcast light
const vec3 SLATE = vec3(0.475, 0.506, 0.525); // #798186, the stock accent
const vec3 WET = vec3(0.62, 0.66, 0.69);
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

// The brightest the world may be where the glass reads it: muted (#9aa0a4)
// keeps 4.5:1 over it on the lightest glass shade (lighter_background at
// glass 0.52), with room for the frost's dither. Lighter than KNEE, light
// bends smoothly toward CEILING in its own hue (sRGB luma).
const float KNEE = 0.18, CEILING = 0.32;

vec3 underGlass(vec3 c) {
    float y = dot(c, LUMA), over = max(y - KNEE, 0.0);
    float held = y - over + (CEILING - KNEE) * (1.0 - exp(-over / (CEILING - KNEE)));
    return c * held / max(y, 1e-4);
}

// The wallpaper, alive: drawn 0.5% to 1.5% nearer, breathing every 60 s, and
// leaning toward the focused window within the margin that leaves, so its
// edge never shows; `bend` moves where it is read, for ripples.
vec3 wall(vec2 px, vec2 bend) {
    float zoom = 1.01 + 0.005 * sin(cycle(60.0) * TAU);
    vec2 mid = resolution * 0.5;
    vec2 toward = (focused.xy + focused.zw * 0.5 - mid) / mid * focusAlpha;
    return wallpaperAt(mid + (px + bend - mid) / zoom + toward * mid * (1.0 - 1.0 / zoom) * 0.8);
}

// A thin line `d` px off, `w` wide on screen, its mean taken over the
// world's coarser pixels for the frost, so the mean stays and nothing beats.
float thread(float d, float w) {
    float wide = max(w, spread);
    return (1.0 - smoothstep(0.0, wide, d)) * w / wide;
}

// Mist drifting across the picture: two layers sliding on slow circles,
// gathering toward the ground. 0 to 1.
float mist(vec2 px) {
    vec2 p = px / vec2(900.0, 380.0);
    float a = noise(p + orbit(600.0, 1.6));
    float b = noise(p * 2.1 + vec2(5.2, 1.3) - orbit(360.0, 1.1));
    float low = smoothstep(0.35, 1.0, px.y / resolution.y);
    return smoothstep(0.35, 0.9, a * 0.65 + b * 0.35) * (0.35 + 0.65 * low);
}

// Rain glinting down the picture: in one column of eleven in seven, a drop
// runs down once every 12 to 30 s, wobbling a little, its thread of water
// fading behind it. Speaking brings it on harder.
float rain(vec2 px) {
    float col = floor(px.x / 11.0);
    float seed = hash(vec2(col, 7.0));
    if (seed < 0.86) return 0.0;
    float periods[6] = float[6](12.0, 15.0, 18.0, 20.0, 24.0, 30.0);
    float period = periods[int(hash(vec2(col, 3.0)) * 5.99)];
    float span = resolution.y + 400.0;
    float head = fract(cycle(period) + hash(vec2(col, 1.0))) * span - 200.0;
    float x = (col + 0.5) * 11.0 + sin(px.y * 0.013 + seed * 40.0) * 1.6;
    float behind = head - px.y;
    float trail = behind >= 0.0 ? exp(-behind / (90.0 + 160.0 * hash(vec2(col, 2.0)))) : 0.0;
    float drop = exp(-behind * behind / 18.0) * 1.6;
    return thread(abs(px.x - x), 1.0) * (trail + drop) * (1.0 + 1.5 * voice);
}

// The picture answering what happened lately, softly: silver light at px
// (x), and mist gathering or thinning (y); `bend` is how far a ripple moves
// the picture there.
vec2 answers(vec2 px, out vec2 bend) {
    vec2 a = vec2(0.0);
    bend = vec2(0.0);
    for (int k = impulseCount - 1; k >= 0; k--) {
        vec4 e = impulses[k];
        int kind = impulseKinds[k];
        float age = e.z;
        if (age > 1.6) break;
        if (age > 1.0 && kind != LAND) continue;
        if (kind == CLOSE) {
            // The mist it held thins away as a soft ring.
            float front = closingFront(px, e);
            if (front > 160.0) continue;
            a.y += exp(-front / 50.0) * 0.45 * swell(age, 0.15, 1.0);
            continue;
        }
        float d = impulseDistance(px, k);
        if (d < 0.0 || d > 560.0) continue;
        if (kind == OPEN) {
            // Mist condenses onto the new window's edge.
            if (age > 0.7) continue;
            a.y += exp(-openingFront(d, age) / 12.0) * 0.55 * swell(age, 0.15, 0.7);
        } else if (kind == LAND) {
            // Ripples out across the picture: three rings, each a little
            // behind and fainter than the last, lit along their crests and
            // bending the picture across them, up to 2.5 px, as water would.
            float glow = (1.0 - smoothstep(0.0, 1.6, age)) * e.w;
            vec2 outward = edgeNormal(px, impulseRect(k), 0.0);
            for (int j = 0; j < 3; j++) {
                float r = age * 300.0 - float(j) * 34.0;
                if (r <= 0.0) continue;
                float fade = exp(-r / 220.0) * (1.0 - 0.28 * float(j)) * glow;
                float x = (d - r) / 10.0;
                a.x += glowLine(abs(d - r), 1.0, vec2(0.3, 6.0)) * 0.42 * fade;
                bend += outward * x * exp(-0.5 * x * x) * 4.0 * fade;
            }
        } else if (kind == FOCUS) {
            a.x += 0.35 * focusWarmth(d, e);
        }
    }
    return a;
}

vec4 backdrop(vec2 px) {
    vec2 uv = px / resolution;

    // One pass over the windows: the one this point is under, the soft shadow
    // the overcast casts beneath each, and the mist a moving window draws
    // after itself.
    Seen seen = UNSEEN;
    float shadow = 0.0, drawn = 0.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        shadow = max(shadow, windowShadow(px, w, vec2(0.0, 1.0), 16.0 + 30.0 * w.lift, 34.0 + 30.0 * w.lift));
        float speed = length(w.velocity);
        if (speed >= 40.0 && w.d > 0.0 && edgeDistance(w) < 60.0 + speed * 0.2) {
            vec2 n = w.velocity / speed;
            vec4 r = w.rect;
            float ext = 0.5 * (abs(n.x) * r.z + abs(n.y) * r.w);
            float back = speed * 0.2;
            float along = clamp(dot(px - r.xy - r.zw * 0.5, -n) - ext, 0.0, back);
            float t = rectDistance(px + n * along, r, w.rounding);
            drawn = max(drawn, exp(-max(t, 0.0) / 26.0) * (1.0 - along / back) * wakeStrength(w, 1200.0));
        }
    }
    float inside = 1.0 - smoothstep(-1.0, 1.0, seen.nearest);

    // The picture, rippled where a landing passes and darker in the soft
    // shadows, with the mist drifting over it.
    vec2 bend;
    vec2 a = answers(px, bend);
    vec3 col = wall(px, bend) * (1.0 - 0.45 * shadow);
    float through = mix(1.0, 0.35, inside);
    float m = mist(px) * (1.0 + 0.6 * voice * smoothstep(0.6, 1.0, uv.y)) + a.y + 1.6 * drawn;
    col = mix(col, MIST * 0.72, min(m * 0.16 * through, 0.5));

    // Rain and answers are light over it; behind the glass they soften to a
    // little of themselves.
    vec3 light = WET * rain(px) * 0.26 * (1.0 - 0.5 * shadow) * through;
    light += MIST * a.x * mix(1.0, 0.55, inside);

    // The focused window's edge holds a little more of the overcast light.
    if (focusAlpha > 0.0 && inside < 1.0 && focusedIndex >= 0) {
        float fd = rectDistance(px, focused, window(px, focusedIndex).rounding);
        if (fd > -1.0 && fd < 100.0) light += MIST * exp(-max(fd, 0.0) / 18.0) * 0.06 * focusAlpha * (1.0 - inside);
    }

    // Under the glass only the sky's even light: a soft streak that slides
    // with the window, and a little more along its upper glass.
    int over = seen.over;
    if (over >= 0) {
        Window o = window(px, over);
        vec4 rr = o.rect;
        light += MIST * (0.018 * glassStreak(px, rr) + 0.018 * exp(-(px.y - rr.y) / 80.0)) * o.alpha * inside;
    }

    // The bar's lower edge: the border's gradient, slate to mist, as a fine
    // line, a little brighter while you speak.
    float below;
    if (atBar(px, below)) {
        float line = 1.0 - smoothstep(0.3, 1.1, abs(below));
        light += mix(SLATE, MIST, uv.x) * line * (0.32 + 0.3 * voice);
    }
    vec3 shown = 1.0 - (1.0 - col) * exp(-light * 1.2);

    // Drawn coarse, the world is the glass's alone (its frost, and the frames'
    // glass), so the paper's light folds under the hold there and nowhere
    // else.
    return vec4(spread > 0.0 ? underGlass(shown) : shown, 1.0);
}

// Each window's edge (specs/depth.md, part 2): a pane with soft 6 px corners.
// Its outer four pixels show the picture bent through the glass; one
// hairline traces it in stock Solitude's border gradient, slate to mist at
// 45 degrees, quiet on the others and clear on the window in hand, which
// holds a faint halo of mist. The overcast falls from above, so each
// hairline holds the most light along its top edge, and light passing
// behind the edge catches it.
vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 24.0) return vec4(0.0);
    bool focus = w.i == focusedIndex;
    vec4 r = w.rect;
    vec2 n = edgeNormal(px, r, w.rounding);
    vec3 behind = worldAt(px + n * 10.0).rgb;
    // The world is drawn folded under the hold (backdrop()), so the paper's
    // light reads up to CEILING there.
    float passing = smoothstep(KNEE - 0.04, CEILING, dot(behind, LUMA));
    float sky = 0.5 - 0.5 * n.y;
    float diag = clamp(dot(px - r.xy, vec2(0.7071)) / max(0.7071 * (r.z + r.w), 1.0), 0.0, 1.0);
    vec3 gradient = mix(SLATE, MIST, diag);
    vec3 tint = focus ? gradient : mix(vec3(0.15, 0.16, 0.17), gradient, 0.2 + 0.25 * w.lift + 0.25 * sky);
    float hair = 1.0 - smoothstep(0.35, 1.25, abs(d - 0.5));
    float rim = min(hair * (focus ? 0.95 : 0.8) * (0.85 + 0.3 * sky) * (1.0 + 0.5 * passing), 1.0);
    float side = glassSide(d, 4.0);
    float halo = focus ? exp(-max(d, 0.0) / 9.0) * step(0.0, d) * 0.14 : 0.0;
    vec3 col = behind * 1.05 * side * 0.85 * (1.0 - hair) + tint * rim + MIST * halo;
    float a = clamp(max(max(side * 0.85, rim), halo), 0.0, 1.0);
    return vec4(min(col, vec3(a)), a);
}
