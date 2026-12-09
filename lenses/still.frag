// omarchy-cinema contract 18
// Still (lens): the wallpaper Omarchy shows, exactly as Omarchy draws it, and
// nothing that moves on its own, so the engine draws only when a window does.
// Each window casts a soft shadow away from the default key light (upper
// left), deeper while it has focus. Under the glass the wallpaper rolls off
// toward the theme's background, so the glass's 4.5:1 hold seldom steps in.
// The frame is a hairline bevel that catches the light on its lit side.

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
const vec2 LIGHT = vec2(-0.7071, -0.7071);

vec3 underGlass(vec3 c) {
    float b = dot(background, LUMA), y = dot(c, LUMA), side = b < 0.5 ? 1.0 : -1.0;
    float knee = b + side * 0.12, over = max((y - knee) * side, 0.0);
    float held = knee + side * 0.08 * (1.0 - exp(-over / 0.08));
    if (over <= 0.0) return c;
    return side > 0.0 ? c * held / max(y, 1e-4) : mix(c, vec3(1.0), (held - y) / max(1.0 - y, 1e-4));
}

vec4 backdrop(vec2 px) {
    Seen seen = UNSEEN;
    float shade = 0.0;
    uint left = windowsAt(px);
    for (int i = -1; next(left, i);) {
        Window w = window(px, i);
        see(seen, w);
        shade = max(shade, windowShadow(px, w, -LIGHT, 4.0 + 6.0 * w.lift, 14.0 + 10.0 * w.lift) * (0.22 + 0.12 * w.lift));
    }
    vec3 col = wallpaperAt(px) * (1.0 - shade);
    float under = spread > 0.0 ? 1.0 : 1.0 - smoothstep(-1.0, 1.0, seen.nearest);
    return vec4(mix(col, underGlass(col), under), 1.0);
}

vec4 frame(vec2 px, Window w) {
    float d = edgeDistance(w);
    if (d < -2.0 || d > 3.0) return vec4(0.0);
    float lit = max(dot(edgeNormal(px, w.rect, w.rounding), LIGHT), 0.0);
    float line = (1.0 - smoothstep(0.3, 1.0, abs(d - 0.5))) * (0.18 + 0.32 * lit + 0.25 * float(w.i == focusedIndex) * focusAlpha);
    vec3 col = mix(worldAt(px).rgb, mix(accent, vec3(1.0), 0.5 + 0.5 * lit), 0.7);
    return vec4(col * line, line);
}
