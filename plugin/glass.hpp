// The glass patched into Hyprland's own window shaders (SPEC.md, "Glass"):
// its surface.frag with cinemaGlass() after the window's pixel is read and
// cinemaHold() where the frost is composited (blur variant), or cinemaSolid()
// (the other), for a pane with no frost; and its tex300.vert telling each
// pixel its frost's size once a primitive. Standard library only, so
// tools/check-glass patches the installed Hyprland's shaders exactly as the
// plugin does and compiles every variant; main.cpp includes it inside its
// namespace.

struct SGlassSources {
    std::string fragment, vertex; // the vertex shader empty where it has changed shape
};

// `surface` and `texVertex` as this Hyprland build has them, `glass` the
// glass's own code (dither.glsl and glass.glsl), and `outLevel` the first of
// the two levels of Hyprland's blur texture the frosts are made in. None
// when the window shader no longer has the shape the patch expects.
inline std::optional<SGlassSources> glassSources(std::string surface, std::string texVertex, std::string_view glass, int outLevel) {
    const std::string output = "layout(location = 0) out vec4 fragColor;";
    const std::string read   = "#if USE_DISCARD && !USE_BLUR";
    const std::string frost  = "pixColor += blurredPixColor * pixBlurBgAlpha;";
    const auto        at     = surface.find(output);
    if (at == std::string::npos || surface.find(output, at + 1) != std::string::npos || surface.find(read) == std::string::npos ||
        surface.find(frost) == std::string::npos)
        return std::nullopt;
    const std::string entry = "void main() {";
    if (const auto pos = texVertex.find(entry); pos != std::string::npos)
        texVertex.replace(pos, entry.size(), std::format(R"(uniform sampler2D blurredBG;
flat out highp vec4 cinemaFrostSizes;
void main() {{
    ivec2 cinemaBase = textureSize(blurredBG, 0);
    cinemaFrostSizes = vec4(max(cinemaBase >> {}, ivec2(1)), max(cinemaBase >> {}, ivec2(1)));)", outLevel, outLevel + 1));
    else
        texVertex.clear();
    surface.insert(at, std::format("// omarchy-cinema glass: see the backdrop plugin.\n#define CINEMA_THEME_UBO\nconst int CINEMA_FROST_LEVEL = {}, CINEMA_FROST_DEEP_LEVEL = {};\n{}",
                                   outLevel, outLevel + 1, texVertex.empty() ? "" : "#define CINEMA_VERTEX_FROST\n") +
                       std::string(glass));
    surface.insert(surface.find(read),
                   "float cinemaOwn = pixColor.a, cinemaCard = 1.0;\n#if USE_BLUR\n    int cinemaLayer;\n#if USE_DISCARD\n    if (discardAlpha) cinemaCard = "
                   "smoothstep(discardAlphaValue, 0.95, cinemaOwn);\n#endif\n    pixColor = mix(pixColor, cinemaGlass(pixColor, cinemaLayer), cinemaCard);\n#else\n    if "
                   "(cinemaSurfaced()) pixColor = cinemaSolid(pixColor);\n#endif\n\n");
    surface = std::regex_replace(surface, std::regex(R"(\w+\.a <= discardAlphaValue)"), "cinemaOwn <= discardAlphaValue");
    // The frost is held where Hyprland composites it, for the window's pixel
    // and, when it mirrors, the mirror's.
    static const std::regex COMPOSITE(R"((pixColor|mirrorColor) \+= (blurred\w+) \* (\w+);)");
    surface = std::regex_replace(surface, COMPOSITE, "$1 = cinemaComposite($1, blurUV, $3 * cinemaCard, cinemaLayer);");
    return SGlassSources{surface, texVertex};
}
