// tools/check-materials's probe: a theme's settings as plugin/materials.hpp
// resolves them, as JSON in tools/materials.py's form.
//
//   materials-probe <theme-dir> <engine-materials-dir>
#include <algorithm>
#include <array>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <map>
#include <regex>
#include <string>
#include <string_view>

#include "../plugin/materials.hpp"

int main(int argc, char** argv) {
    if (argc != 3)
        return 2;
    const auto [settings, named] = settingsOf(argv[1], argv[2]);
    std::cout << "{\"named\": " << (named ? "true" : "false") << ", \"settings\": {";
    bool first = true;
    for (const auto& [key, value] : settings) {
        std::cout << (first ? "" : ", ") << '"' << key << "\": \"" << value << '"';
        first = false;
    }
    std::cout << "}}\n";
}
