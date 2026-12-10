// A theme's settings with its material under them (SPEC.md, "Materials"):
// the same rule as materials.lua and tools/materials.py, which
// tools/check-materials holds them to. Standard library only, so the check
// builds it alone; main.cpp includes it inside its namespace.
//
// Each file is colors.toml's flat `key = "value"` lines, or a bare number or
// word as Omarchy's materials write them (`rounding_power = 3.5`). Later layers win:
// the engine's materials/<name>.toml, the user's
// ~/.config/omarchy/materials/<name>.toml, the theme's own material.toml,
// and the theme's colors.toml. <name> is colors.toml's `material`, else
// material.toml's `base`, and only [a-z0-9-]+, so a name is never a path.
// grain, sheen and dispersion are the older names of tooth, specular and
// refract, and surface_alpha Omarchy's name for glass.

using SSettings = std::map<std::string, std::string, std::less<>>;

// A file's settings by their current names, and whether it is there.
inline std::pair<SSettings, bool> readSettings(const std::string& path) {
    static const std::regex LINE(R"re(^\s*([a-z0-9_]+)\s*=\s*(?:"([^"]*)"|([A-Za-z0-9_.+-]+)\s*(?:#|$)))re");
    static const std::array<std::pair<std::string_view, std::string_view>, 4> ALIASES{
        {{"grain", "tooth"}, {"sheen", "specular"}, {"dispersion", "refract"}, {"surface_alpha", "glass"}}};
    std::ifstream                                                             file(path);
    const bool                                                                there = file.is_open();
    SSettings                                                                 out;
    for (std::string line; std::getline(file, line);) {
        std::smatch match;
        if (!std::regex_search(line, match, LINE))
            continue;
        auto       key   = match[1].str();
        const auto alias = std::ranges::find(ALIASES, key, &std::pair<std::string_view, std::string_view>::first);
        if (alias != ALIASES.end())
            key = alias->second;
        auto       value = match[2].matched ? match[2].str() : match[3].str();
        const auto first = value.find_first_not_of(" \t"), last = value.find_last_not_of(" \t");
        out[key] = first == std::string::npos ? "" : value.substr(first, last - first + 1);
    }
    return {out, there};
}

inline std::string userMaterialsDir() {
    const char* config = getenv("XDG_CONFIG_HOME");
    const char* home   = getenv("HOME");
    return (config && *config ? std::string(config) : std::string(home ? home : "") + "/.config") + "/omarchy/materials";
}

// The theme's settings over its material's, and whether it names a material
// at all (a film, as film.lua reads it).
inline std::pair<SSettings, bool> settingsOf(const std::string& theme, const std::string& engine) {
    static const std::regex NAME("[a-z0-9-]+");
    const auto [colors, _]       = readSettings(theme + "/colors.toml");
    const auto [own, ownFile]    = readSettings(theme + "/material.toml");
    const auto named             = colors.find("material");
    const auto base              = own.find("base");
    const auto name              = named != colors.end() ? named->second : base != own.end() ? base->second : "";
    SSettings  merged;
    const auto over = [&](const SSettings& layer) {
        for (const auto& [key, value] : layer)
            merged.insert_or_assign(key, value);
    };
    if (std::regex_match(name, NAME)) {
        over(readSettings(engine + "/" + name + ".toml").first);
        over(readSettings(userMaterialsDir() + "/" + name + ".toml").first);
    }
    for (const auto& [key, value] : own)
        if (key != "base")
            merged.insert_or_assign(key, value);
    over(colors);
    return {merged, named != colors.end() || ownFile};
}
