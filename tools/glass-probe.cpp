// tools/check-glass's probe: writes the installed Hyprland's own shaders
// (Shaders.hpp) into a directory, and its surface.frag and tex300.vert
// patched by plugin/glass.hpp exactly as the plugin patches them, as
// cinema-surface.frag and cinema-tex300.vert.
//
//   glass-probe <checkout> <out-dir>
#include <hyprland/src/render/shaders/Shaders.hpp>

#include <filesystem>
#include <format>
#include <fstream>
#include <iostream>
#include <optional>
#include <regex>
#include <sstream>
#include <string>

#include "../plugin/glass.hpp"

int main(int argc, char** argv) {
    if (argc != 3)
        return 2;
    const std::filesystem::path checkout = argv[1], out = argv[2];
    const auto                  read     = [](const std::filesystem::path& path) {
        std::stringstream text;
        text << std::ifstream(path).rdbuf();
        return text.str();
    };
    const auto shader = [](std::string_view name) {
        const auto found = std::ranges::find(SHADERS, name, [](const auto& pair) { return pair.first; });
        return found == SHADERS.end() ? std::string() : std::string(found->second);
    };
    std::filesystem::create_directories(out);
    for (const auto& [name, text] : SHADERS)
        std::ofstream(out / name) << text;
    const auto sources = glassSources(shader("surface.frag"), shader("tex300.vert"), read(checkout / "plugin/dither.glsl") + read(checkout / "plugin/glass.glsl"), 1);
    if (!sources) {
        std::cerr << "glass-probe: this Hyprland's window shader has changed shape\n";
        return 1;
    }
    std::ofstream(out / "cinema-surface.frag") << sources->fragment;
    std::ofstream(out / "cinema-tex300.vert") << sources->vertex;
}
