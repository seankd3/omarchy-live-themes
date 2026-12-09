// The glass, in Hyprland's window shader after the theme's CINEMA_ constants
// and dither.glsl (main.cpp, glassShaderSource(); tools/preview.py;
// play/play.js). CINEMA_BACKGROUNDS are colors.toml's background,
// lighter_background, dark_background and darker_background, in that order (a
// shade it does not name is its background), and each is a layer of glass:
// lighter_background as clear as the background's, CINEMA_GLASS; the dark
// shades apps put sidebars and recessed panes in thicker, nearer opaque and
// over a frost twice as wide (CINEMA_FROST_DEEP_LEVEL), so a sidebar reads as
// its own pane of glass however near its shade is to the background's. The
// darkest, which the shell's menu and launcher are drawn in, is near solid, so
// a bright seam behind a menu never reaches its text.
const float CINEMA_GLASSES[4] = float[](CINEMA_GLASS, CINEMA_GLASS, mix(CINEMA_GLASS, 1.0, 0.35), mix(CINEMA_GLASS, 1.0, 0.72));
const int   CINEMA_FROSTS[4]  = int[](CINEMA_FROST_LEVEL, CINEMA_FROST_LEVEL, CINEMA_FROST_DEEP_LEVEL, CINEMA_FROST_DEEP_LEVEL);
vec3 cinemaLinear(vec3 c) {
    return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}
// Its inverse: linear light back to sRGB.
vec3 cinemaEncode(vec3 l) {
    return mix(l * 12.92, 1.055 * pow(l, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, l));
}
float cinemaLuminance(vec3 c) {
    return dot(cinemaLinear(c), vec3(0.2126, 0.7152, 0.0722));
}
// The theme's background shade nearest a colour, and how far off it is
// (`off`, its largest channel's difference); of equal ones the first, so a
// shade the theme does not name is the background's layer.
float cinemaDistance(vec3 a, vec3 b) {
    vec3 e = abs(a - b);
    return max(max(e.r, e.g), e.b);
}
// Palette entries are 8-bit colors. This radius leaves room for the
// floating-point error when Hyprland scales a premultiplied pixel.
const float CINEMA_SAME_SHADE = 0.49 / 255.0;
const float CINEMA_SHADE_EDGE = 2.5 / 255.0;
const int CINEMA_RECHECK = -2;
int cinemaShade(vec3 rgb, out float off) {
    int nearest = 0;
    off = cinemaDistance(rgb, CINEMA_BACKGROUNDS[0]);
    if (off < CINEMA_SAME_SHADE) return nearest;
    for (int i = 1; i < 4; i++) {
        float d = cinemaDistance(rgb, CINEMA_BACKGROUNDS[i]);
        if (d < off) {
            nearest = i;
            off     = d;
        }
    }
    return nearest;
}
// A pixel as shown, held so that muted text keeps 4.5:1 (WCAG) on it: one
// past that, as the display shows it in whole 8-bit levels, moves in linear
// light toward `safe` (its background shade drawn solid), dimming in its own
// hue on a dark theme, until it meets 4.5:1 on a whole level. Where that
// shade, drawn solid, is itself short of 4.5:1, it goes as far as the shade:
// the pane never reads worse than the theme drawn solid.
vec4 cinemaLimit(vec4 c, vec3 safe) {
#ifdef CINEMA_GREY
    float side  = CINEMA_SIDE, limit = CINEMA_LIMIT, grey = CINEMA_GREY;
#else
    float m     = cinemaLuminance(CINEMA_MUTED), side = sign(m - cinemaLuminance(CINEMA_BACKGROUND));
    float limit = side > 0.0 ? (m + 0.05) / 4.5 - 0.05 : 4.5 * (m + 0.05) - 0.05;
    float grey  = cinemaEncode(vec3(max(limit, 0.0))).r;
#endif
    // A pixel with every channel on the safe side of the grey that is
    // exactly at the limit is within it: most of any pane stops here.
    float edge = side > 0.0 ? max(max(c.r, c.g), c.b) : min(min(c.r, c.g), c.b);
    if ((round(edge * 255.0) / 255.0 - grey) * side <= 0.0) return c;
    vec3  shown = round(c.rgb * 255.0) / 255.0;
    vec3  linear = cinemaLinear(shown);
    float y     = dot(linear, vec3(0.2126, 0.7152, 0.0722));
    if ((y - limit) * side <= 0.0) return c;
    vec3  linearSafe = cinemaLinear(safe);
    float s    = dot(linearSafe, vec3(0.2126, 0.7152, 0.0722));
    vec3  held = mix(linearSafe, linear, (s - limit) * side < 0.0 ? (limit - s) / (y - s) : 0.0);
    held       = cinemaEncode(held) * 255.0;
    return vec4((side > 0.0 ? floor(held) : ceil(held)) / 255.0, c.a);
}
// The pane's own surface (SPEC.md, "The pane's surface"): colors.toml's
// material, as main.cpp defines only the terms above 0. It is laid on ground
// pixels alone, the theme's background shades, never on ink, so text and
// controls keep their exact levels, and each term is bounded (tooth 7%,
// specular 9%, rim 6%) and comes before cinemaLimit().
#ifdef CINEMA_SURFACE
// A stable hash (PCG), the same on every GPU, 0 to 1.
uint cinemaPcg(uint v) {
    uint s = v * 747796405u + 2891336453u;
    uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
    return (w >> 22u) ^ w;
}
float cinemaHash(ivec2 p) {
    return float(cinemaPcg(uint(p.x) ^ cinemaPcg(uint(p.y)))) * (1.0 / 4294967295.0);
}
#ifdef CINEMA_TOOTH
// The microsurface at a pixel of the window's buffer, -0.5 to 0.5: value
// noise in cells of tooth_scale px (1 film grain, 3 paper fibre, 6 pitted
// stone), drawn out across the light into streaks by tooth_stretch (brushed
// metal), and toward a regular lattice of scanlines by tooth_order.
float cinemaTooth(vec2 px) {
    vec2  across = vec2(-CINEMA_LIGHT.y, CINEMA_LIGHT.x);
    vec2  p = (CINEMA_TOOTH_STRETCH > 0.0 ? vec2(dot(px, across) * exp2(-5.0 * CINEMA_TOOTH_STRETCH), dot(px, CINEMA_LIGHT)) : px - 0.5) / CINEMA_TOOTH_SCALE;
    vec2  i = floor(p), f = p - i;
    ivec2 c = ivec2(i);
    f       = f * f * (3.0 - 2.0 * f);
    float n = mix(mix(cinemaHash(c), cinemaHash(c + ivec2(1, 0)), f.x), mix(cinemaHash(c + ivec2(0, 1)), cinemaHash(c + ivec2(1, 1)), f.x), f.y);
    return mix(n, step(0.5, fract(px.y / (2.0 * CINEMA_TOOTH_SCALE))), CINEMA_TOOTH_ORDER) - 0.5;
}
#endif
#ifdef CINEMA_RIM
// How far inside the pane's edge a pixel is, in px: the rounded box Hyprland
// clips the window with (rounding.glsl), or the buffer's edge without one.
float cinemaInside() {
#if USE_ROUNDING
    vec2 q = abs(gl_FragCoord.xy - topLeft - fullSize * 0.5) - (fullSize * 0.5 - radius);
    return radius - distanceWithRounding(max(q, 0.0), roundingPower) - min(max(q.x, q.y), 0.0);
#else
    vec2 size = vec2(textureSize(tex, 0)), p = v_texcoord * size;
    return min(min(p.x, p.y), min(size.x - p.x, size.y - p.y));
#endif
}
// How much the pane's edge nearest a pixel faces the key light, 0 to 1: its
// outward normal (rounded over a corner wider than the rim, so it turns
// smoothly) against CINEMA_LIGHT, in the buffer's coordinates as the
// specular's.
float cinemaFacing() {
    vec2 half_ = vec2(textureSize(tex, 0)) * 0.5, p = (v_texcoord - 0.5) * half_ * 2.0;
    vec2 q = abs(p) - half_ + 2.0 * CINEMA_RIM_WIDTH + 8.0;
    vec2 n = q.x > 0.0 && q.y > 0.0 ? normalize(q) : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
    return 0.5 + 0.5 * dot(n * sign(p), CINEMA_LIGHT);
}
#endif
// `c` premultiplied, a ground pixel as composited.
vec4 cinemaSurface(vec4 c) {
#ifdef CINEMA_TOOTH
    c.rgb *= 1.0 + cinemaTooth(v_texcoord * vec2(textureSize(tex, 0))) * CINEMA_TOOTH * 0.14;
#endif
#ifdef CINEMA_SPECULAR
    // The key light reflected across the pane, brightest at the side facing
    // it: a broad softbox at gloss 0, a tight clearcoat streak at gloss 1.
    float facing = clamp(0.5 + dot(v_texcoord - 0.5, CINEMA_LIGHT), 0.0, 1.0);
    c.rgb       += (c.a - c.rgb) * pow(facing, mix(2.0, 40.0, CINEMA_GLOSS)) * CINEMA_SPECULAR * 0.09;
#endif
#ifdef CINEMA_RIM
    // The pane's edge over rim_width px: a chamfer's glint toward white above
    // 0, a varnish's falloff into shadow below, full on the side facing the
    // key light and a quarter on the far side.
    float band = (1.0 - smoothstep(0.0, CINEMA_RIM_WIDTH, cinemaInside())) * CINEMA_RIM * 0.06 * mix(0.25, 1.0, cinemaFacing());
    c.rgb      = band > 0.0 ? c.rgb + (c.a - c.rgb) * band : c.rgb * (1.0 + band);
#endif
    return c;
}
#if !USE_BLUR
// A pane with no frost under it (an opaque film's windows, a solid browser):
// its ground pixels get the surface, held toward their shade drawn solid.
vec4 cinemaSolid(vec4 pix) {
    if (pix.a <= 0.0) return pix;
    float off;
    int   own = cinemaShade(pix.rgb / pix.a, off);
    return off < CINEMA_SAME_SHADE ? cinemaLimit(cinemaSurface(pix), CINEMA_BACKGROUNDS[own] * pix.a) : pix;
}
#endif
#endif
#if USE_BLUR
#ifdef CINEMA_VERTEX_FROST
flat in highp vec4 cinemaFrostSizes;
#endif
// The frost under a pixel, read at `level` of blurredBG (CINEMA_FROSTS) by a
// cubic B-spline as four bilinear reads: read bilinear, a glow pulses by up
// to 4% as the light under it crosses the frost's texels; read this way, by
// 0.1% (tools/frost-check).
vec4 cinemaFrost(vec2 uv, int level) {
    float lod  = float(level);
#ifdef CINEMA_BILINEAR_FROST
    return textureLod(blurredBG, uv, lod);
#else
#ifdef CINEMA_VERTEX_FROST
    vec2 size = level == CINEMA_FROST_LEVEL ? cinemaFrostSizes.xy : cinemaFrostSizes.zw;
#else
    vec2 size = vec2(max(textureSize(blurredBG, 0) >> level, ivec2(1)));
#endif
    vec2  t = uv * size - 0.5, i = floor(t), f = t - i, g = 1.0 - f;
    vec2  w0 = g * g * g / 6.0, w1 = 2.0 / 3.0 - f * f * (1.0 - 0.5 * f), w3 = f * f * f / 6.0;
    vec2  a = w0 + w1, b = 1.0 - a;
    vec2  p = (i - 0.5 + w1 / a) / size, q = (i + 1.5 + w3 / b) / size;
    return a.y * (a.x * textureLod(blurredBG, p, lod) + b.x * textureLod(blurredBG, vec2(q.x, p.y), lod)) +
        b.y * (a.x * textureLod(blurredBG, vec2(p.x, q.y), lod) + b.x * textureLod(blurredBG, q, lod));
#endif
}
// A pixel composited over the frost of its layer (pix plus k of frost), held
// by cinemaLimit() toward its background shade drawn solid (a pixel of
// anything else, toward itself with the theme's background in place of the
// frost): the glass never reads worse than the theme drawn solid, over
// either frost.
vec4 cinemaHold(vec4 pix, vec2 uv, float k, int own) {
    // No frost and nothing of the app's: not drawn (the bar's layer is screen-sized).
    if (k <= 0.0 && pix == vec4(0.0)) discard;
    // Where the frost cannot move a pixel a level (k to 1/255: an opaque
    // pixel of a 0.999 window) it is the app's, so text and solid controls keep
    // their exact level without paying for the 4-tap B-spline frost read.
    if (k * 255.0 <= 1.0) return pix;
    // Color management, tint and pixels near a shade edge can change which
    // shade wins. The hold uses the color that reaches the composite.
    if (pix.a <= 0.0)
        own = 0;
    else if (own == CINEMA_RECHECK) {
        float off;
        own = cinemaShade(pix.rgb / pix.a, off);
        if (off > CINEMA_SHADE_EDGE) own = -1;
    }
    bool  shade = own >= 0;
    int   level = shade ? CINEMA_FROSTS[own] : CINEMA_FROST_LEVEL;
    vec4  c     = pix + cinemaFrost(uv, level) * k;
    c          += vec4(vec3(cinemaDither() * min(k * 255.0 - 1.0, 1.0)), 0.0);
#ifdef CINEMA_REFRACT
    // Light bends apart at the pane's curved edge: the frost's red and blue
    // read a texel or two apart, outward from the pane's middle, so a bright
    // seam behind the glass splits into a fine fringe and flat frost stays.
    vec2 bend = (v_texcoord - 0.5) * CINEMA_REFRACT * 3.0 / vec2(max(textureSize(blurredBG, 0) >> level, ivec2(1)));
    vec3 split = textureLod(blurredBG, uv + bend, float(level)).rgb - textureLod(blurredBG, uv - bend, float(level)).rgb;
    c.rgb      = max(c.rgb + vec3(split.r, 0.0, -split.b) * 0.5 * k, 0.0);
#endif
#ifdef CINEMA_SURFACE
    if (shade) c = cinemaSurface(c);
#endif
    return cinemaLimit(c, shade ? CINEMA_BACKGROUNDS[own] * (pix.a + k) : pix.rgb + CINEMA_BACKGROUND * k);
}
vec4 cinemaHold(vec4 pix, vec2 uv, float k) {
    return cinemaHold(pix, uv, k, CINEMA_RECHECK);
}
#if USE_CM || USE_TINT
#define cinemaComposite(pix, uv, k, own) cinemaHold(pix, uv, k)
#else
#define cinemaComposite(pix, uv, k, own) cinemaHold(pix, uv, k, own)
#endif
#endif
vec4 cinemaGlass(vec4 c, out int layer) {
    // Nothing to judge where the app drew nothing.
    layer = 0;
    if (c.a <= 0.0) return c;
    // Judged by colour alone, before the app's own alpha: a terminal that
    // draws its background half see-through gets the same glass as a window
    // that draws it solid.
    vec3  rgb = c.a == 1.0 ? c.rgb : c.rgb / c.a;
    // Only a background colour itself is background, within a step or two of
    // rounding. Panels, cards, fields, rows and dividers are shaded a few
    // steps off it, and they are interface, not background: they keep their
    // opacity with the text, icons and lines. Its colour is known to those two
    // steps only where the app drew it at least a fifth opaque (8 bits divided
    // by its alpha), so below that it turns to glass less, and under a tenth
    // (an antialiased edge, a faint shadow) keeps its own alpha: such a pixel
    // would flicker between glass and not, and a shadow in the background's
    // shade would turn to a slab of glass.
    float off;
    int own = cinemaShade(rgb, off);
    layer = off < CINEMA_SAME_SHADE ? own : off > 2.51 / 255.0 ? -1 : CINEMA_RECHECK;
    if (off > CINEMA_SHADE_EDGE)
        return vec4(rgb * c.a, c.a);
    float background = (1.0 - smoothstep(0.5 / 255.0, CINEMA_SHADE_EDGE, off)) * smoothstep(0.1, 0.2, c.a);
    float a          = mix(c.a, CINEMA_GLASSES[own], background);
    return vec4(rgb * a, a);
}
vec4 cinemaGlass(vec4 c) {
    int own;
    return cinemaGlass(c, own);
}
