// Theme, shader, glyph atlas, and wallpaper loading.
// Included inside main.cpp's anonymous namespace after SState and forward decls.

inline std::string stateDir() {
    const char* state = getenv("XDG_STATE_HOME");
    const char* home  = getenv("HOME");
    return (state && *state ? std::string(state) : std::string(home ? home : "") + "/.local/state") + "/omarchy";
}

inline std::string themeDir() {
    return stateDir() + "/current/theme";
}

inline std::string readFile(const std::string& path) {
    std::ifstream     file(path);
    std::stringstream buffer;
    if (file)
        buffer << file.rdbuf();
    return buffer.str();
}

inline std::array<float, 3> hexColor(const std::string& hex) {
    const auto value = std::stoul(hex, nullptr, 16);
    return {((value >> 16) & 0xff) / 255.F, ((value >> 8) & 0xff) / 255.F, (value & 0xff) / 255.F};
}

inline std::string contractOf(std::string_view line) {
    static const std::regex                              VERSION(R"(// omarchy-cinema contract ([1-9][0-9]*)[ \t\r]*)");
    line = line.substr(0, line.find('\n'));
    std::match_results<std::string_view::const_iterator> match;
    return std::regex_match(line.begin(), line.end(), match, VERSION) ? match[1].str() : "";
}

inline float glassOf(std::string value) {
    if (value.starts_with('+') && value.size() > 1 && value[1] != '-' && value[1] != '+')
        value.erase(0, 1);
    float      glass        = 0;
    const auto [end, error] = std::from_chars(value.data(), value.data() + value.size(), glass);
    return error == std::errc{} && end == value.data() + value.size() && std::isfinite(glass) ? std::clamp(glass, 0.F, 1.F) : 0.85F;
}

// A plain decimal number, signed or not, or none.
inline std::optional<float> numberOf(std::string value) {
    if (value.starts_with('+'))
        value.erase(0, 1);
    float      number       = 0;
    const auto [end, error] = std::from_chars(value.data(), value.data() + value.size(), number);
    if (error != std::errc{} || end != value.data() + value.size() || !std::isfinite(number))
        return std::nullopt;
    return number;
}

inline float amountOf(const std::string& value, float otherwise) {
    static const std::regex AMOUNT(R"([0-9]{1,5}(\.[0-9]{0,3})?)");
    if (std::regex_match(value, AMOUNT))
        std::from_chars(value.data(), value.data() + value.size(), otherwise);
    return otherwise;
}

inline void readGlyphs(const std::string& path) {
    std::error_code error;
    const auto      size  = std::filesystem::file_size(path, error);
    const auto      mtime = error ? std::filesystem::file_time_type{} : std::filesystem::last_write_time(path, error);
    const auto      stamp = error ? std::string() : std::format("{}:{}:{}", path, size, mtime.time_since_epoch().count());
    if (!stamp.empty() && stamp == g->glyphStamp)
        return;
    g->glyphStamp = stamp;
    g->glyphPixels.clear();
    g->glyphWidth = g->glyphHeight = 0;
    if (stamp.empty())
        return;

    std::ifstream           file(path, std::ios::binary);
    std::array<uint8_t, 24> header{};
    if (!file.read(reinterpret_cast<char*>(header.data()), header.size()) || std::memcmp(header.data() + 12, "IHDR", 4) != 0)
        return;
    const auto big = [&](int at) { return uint32_t(header[at]) << 24 | uint32_t(header[at + 1]) << 16 | uint32_t(header[at + 2]) << 8 | header[at + 3]; };
    if (big(16) > GLYPHS_MAX_WIDTH || big(20) > GLYPHS_MAX_HEIGHT)
        return;

    const auto image = cairo_image_surface_create_from_png(path.c_str());
    if (cairo_surface_status(image) == CAIRO_STATUS_SUCCESS && cairo_image_surface_get_format(image) == CAIRO_FORMAT_ARGB32) {
        const int  width = cairo_image_surface_get_width(image), height = cairo_image_surface_get_height(image);
        const int  stride = cairo_image_surface_get_stride(image);
        const auto pixels = cairo_image_surface_get_data(image);
        g->glyphPixels.resize(size_t(width) * height);
        for (int y = 0; y < height; y++)
            for (int x = 0; x < width; x++)
                g->glyphPixels[size_t(y) * width + x] = (reinterpret_cast<const uint32_t*>(pixels + size_t(y) * stride)[x]) >> 24;
        g->glyphWidth  = width;
        g->glyphHeight = height;
    }
    cairo_surface_destroy(image);
}

// The lenses installed beside this plugin (plugin/Makefile's install).
inline std::string lensesDir() {
    Dl_info info{};
    return dladdr(reinterpret_cast<void*>(&lensesDir), &info) && info.dli_fname ? (std::filesystem::path(info.dli_fname).parent_path() / "lenses").string() : "";
}

// A theme's shaders for a wallpaper with none of its own, in the order they
// win (SPEC.md, "Which shader"): the lens colors.toml names, its own
// backdrop.frag, and the still lens. A lens is a bare name inside the
// installed lenses/, never a path, so a theme cloned from anywhere gets a
// live world with no code of its own. A theme that names neither lens nor
// material and has no backdrop.frag is no film, and has none.
inline std::vector<std::string> filmShaders(const std::string& dir, const std::string& lens, bool material) {
    static const std::regex NAME("[a-z0-9-]+");
    std::error_code         error;
    const bool              named = std::regex_match(lens, NAME);
    if (!named && !material && !std::filesystem::is_regular_file(dir + "/backdrop.frag", error))
        return {};
    std::vector<std::string> films;
    if (named)
        films.push_back(lensesDir() + "/" + lens + ".frag");
    films.push_back(dir + "/backdrop.frag");
    films.push_back(lensesDir() + "/still.frag");
    return films;
}

// The shader for a wallpaper: its sibling <stem>.frag, else the first of the
// theme's films that is there; empty for no film.
inline std::string resolveShaderPath(const std::vector<std::string>& films, const std::string& bgPath) {
    if (films.empty())
        return "";
    std::error_code error;
    auto            sibling = std::filesystem::path(bgPath);
    sibling.replace_extension(".frag");
    if (!bgPath.empty() && std::filesystem::is_regular_file(sibling, error))
        return sibling.string();
    const auto found = std::ranges::find_if(films, [&](const std::string& film) { return std::filesystem::is_regular_file(film, error); });
    return found == films.end() ? films.back() : *found;
}

inline void loadShader(const std::string& dir, const std::string& shaderPath, bool force = false) {
    std::error_code error;
    const bool      exists = std::filesystem::is_regular_file(shaderPath, error);
    const auto      stamp  = exists ? std::format("{}:{}:{}", shaderPath, std::filesystem::file_size(shaderPath, error),
                                                  std::filesystem::last_write_time(shaderPath, error).time_since_epoch().count())
                                    : std::string();
    if (!force && shaderPath == g->shaderPath && stamp == g->shaderStamp)
        return;
    g->shaderPath  = shaderPath;
    g->shaderStamp = stamp;
    auto              shader  = exists ? readFile(shaderPath) : std::string();
    static const auto ours    = contractOf(std::string_view(CONTRACT).substr(std::string_view(CONTRACT).find('\n') + 1));
    const auto        written = contractOf(shader);
    if (exists && written != ours) {
        const auto refused = readFile(dir + ".name") + "\n" + shaderPath + "\n" + written;
        if (refused != g->refused) {
            const bool newer = written.size() != ours.size() ? written.size() > ours.size() : written > ours;
            const auto said  = written.empty() ? std::string("does not say which contract it is written for") : std::format("is written for contract {}", written);
            const auto fix   = newer ? "log in again to run the engine installed now, or update omarchy-cinema" : "update the theme";
            warn(std::format("{} {}, and this engine draws contract {}: {}", std::filesystem::path(shaderPath).filename().string(), said, ours, fix));
        }
        g->refused = refused;
        shader.clear();
    } else
        g->refused.reset();
    g->source = shader.empty() ? "" : std::string(CONTRACT) + "\n#line 1\n" + shader;
    static const std::regex FRAME(R"(\bvec4\s+frame\s*\()");
    static const std::regex FIELD(R"(\bvec4\s+stepField\s*\()");
    static const std::regex MOTION(R"(\b(?:cycle|orbit)\s*\(|\btime\b)");
    static const std::regex GATED(R"(\bif\s*\([^)]*\b(?:voice|velocity|wake|impulse|flare)\b)");
    static const std::regex CURSOR(R"(\bcursor\b)");
    g->framed      = std::regex_search(shader, FRAME);
    g->hasField    = std::regex_search(shader, FIELD);
    g->usesWorldAt = shader.find("worldAt") != std::string::npos;
    g->restMoves   = false;
    g->usesCursor  = false;
    for (size_t pos = 0; pos < shader.size();) {
        const auto nl   = shader.find('\n', pos);
        const auto end  = nl == std::string::npos ? shader.size() : nl;
        auto       line = shader.substr(pos, end - pos);
        pos             = nl == std::string::npos ? shader.size() : nl + 1;
        if (const auto comment = line.find("//"); comment != std::string::npos)
            line.resize(comment);
        if (!g->restMoves && std::regex_search(line, MOTION) && !std::regex_search(line, GATED))
            g->restMoves = true;
        if (!g->usesCursor && std::regex_search(line, CURSOR))
            g->usesCursor = true;
    }

    std::string words;
    for (const char c : shader)
        if (c > ' ' && c <= '~')
            words += c;
        else if (!words.empty() && words.back() != ' ')
            words += ' ';
    if (!words.empty() && words.back() == ' ')
        words.pop_back();
    words       = words.substr(words.size() - std::min(words.size(), FEED_RING));
    g->ownCount = words.size();
    std::ranges::fill(g->own, ' ');
    std::ranges::copy(words, g->own.begin());
    if (!g->agents)
        ownWords();
    g->generation++;
}

inline void readWallpaper() {
    std::error_code error;
    auto            path  = std::filesystem::canonical(stateDir() + "/current/background", error).string();
    const auto      mtime = error ? std::filesystem::file_time_type{} : std::filesystem::last_write_time(path, error);
    const auto      seen  = std::format("{}:{}:{}", g->generation, path, mtime.time_since_epoch().count());
    if (seen == g->wallpaperSeen)
        return;
    g->wallpaperSeen = seen;
    if (path.empty() || !Hyprgraphics::CImage::isImageFile(path)) {
        path.clear();
        for (auto file = std::filesystem::directory_iterator(themeDir() + "/backgrounds", error); !error && file != std::filesystem::directory_iterator{};
             file.increment(error))
            if (const auto name = file->path().string(); file->path().filename() != "omarchy.webp" && (path.empty() || name < path) &&
                Hyprgraphics::CImage::isImageFile(name))
                path = name;
    }
    const auto wantedShader  = resolveShaderPath(g->films, path);
    const bool shaderSwapped = wantedShader != g->shaderPath;
    if (shaderSwapped) {
        loadShader(themeDir(), wantedShader);
        g->wallpaperSeen = std::format("{}:{}:{}", g->generation, path, mtime.time_since_epoch().count());
        settle();
    }
    const auto size  = path.empty() ? 0 : std::filesystem::file_size(path, error);
    const auto stamp = path.empty() || error ? std::string() : std::format("{}:{}:{}", path, size, std::filesystem::last_write_time(path, error).time_since_epoch().count());
    if (stamp == g->wallpaperStamp) {
        if (shaderSwapped)
            for (const auto& monitor : State::monitorState()->monitors())
                redraw(monitor);
        return;
    }
    g->wallpaperStamp = stamp;
    g->wallpaperPixels.clear();
    g->wallpaperWidth = g->wallpaperHeight = 0;
    if (!stamp.empty()) {
        Hyprgraphics::CImage image(path);
        const auto           surface = image.success() ? image.cairoSurface() : nullptr;
        const auto           format  = surface ? cairo_image_surface_get_format(surface->cairo()) : CAIRO_FORMAT_INVALID;
        if (format == CAIRO_FORMAT_ARGB32 || format == CAIRO_FORMAT_RGB24) {
            cairo_surface_flush(surface->cairo());
            const int  width = cairo_image_surface_get_width(surface->cairo()), height = cairo_image_surface_get_height(surface->cairo());
            const int  stride = cairo_image_surface_get_stride(surface->cairo());
            const auto pixels = cairo_image_surface_get_data(surface->cairo());
            g->wallpaperPixels.resize(size_t(width) * height * 4);
            for (int y = 0; y < height; y++)
                for (int x = 0; x < width; x++) {
                    const uint32_t p = reinterpret_cast<const uint32_t*>(pixels + size_t(y) * stride)[x];
                    const uint32_t a = format == CAIRO_FORMAT_ARGB32 ? p >> 24 : 255;
                    uint8_t*       o = &g->wallpaperPixels[(size_t(y) * width + x) * 4];
                    for (int c = 0; c < 3; c++) {
                        const uint32_t v = (p >> (16 - 8 * c)) & 0xff;
                        o[c]             = a == 0 || a == 255 ? v : std::min<uint32_t>(v * 255 / a, 255);
                    }
                    o[3] = a;
                }
            g->wallpaperWidth  = width;
            g->wallpaperHeight = height;
        }
    }
    for (const auto& monitor : State::monitorState()->monitors())
        redraw(monitor);
}

inline void readTheme() {
    const auto              dir = themeDir();
    static const std::regex PALETTE(R"re(^\s*([a-z_]+)\s*=\s*"#([0-9a-fA-F]{6})")re");
    static const std::regex SETTING(R"re(^\s*([a-z_]+)\s*=\s*"\s*([^"\s]*)\s*")re");
    std::istringstream      colors(readFile(dir + "/colors.toml"));
    g->shades = {};
    g->glass  = 0.85F;
    g->reach  = INFINITY;
    g->restRateOverride.reset();
    // The material's row, then the theme's own keys over it, in either order.
    std::string_view                                 material = "flat";
    std::string                                      lens;
    bool                                             named = false;
    std::vector<std::pair<const SMaterialKey*, float>> own;
    for (std::string line; std::getline(colors, line);) {
        std::smatch match;
        if (std::regex_search(line, match, SETTING)) {
            const auto key = match[1].str();
            const auto surface = std::ranges::find(MATERIAL_KEYS, key, &SMaterialKey::key);
            if (key == "glass")
                g->glass = glassOf(match[2]);
            else if (key == "lens")
                lens = match[2];
            else if (key == "material") {
                named = true;
                if (const auto row = std::ranges::find(MATERIALS, match[2].str(), &std::pair<std::string_view, SMaterial>::first); row != MATERIALS.end())
                    material = row->first;
            } else if (surface != MATERIAL_KEYS.end()) {
                if (const auto value = numberOf(match[2]))
                    own.emplace_back(&*surface, std::clamp(*value, surface->low, surface->high));
            } else if (key == "rest_fps") {
                if (const float fps = amountOf(match[2], -1.F); fps >= 0.F)
                    g->restRateOverride = double(fps);
            } else if (key == "reach")
                g->reach = amountOf(match[2], INFINITY);
        }
        if (!std::regex_search(line, match, PALETTE))
            continue;
        const auto name  = match[1].str();
        const auto value = hexColor(match[2]);
        if (name == "accent")
            g->accent = value;
        else if (name == "muted")
            g->muted = value;
        if (const auto shade = std::ranges::find(SHADES, name); shade != SHADES.end())
            g->shades[shade - SHADES.begin()] = value;
    }
    g->material = std::ranges::find(MATERIALS, material, &std::pair<std::string_view, SMaterial>::first)->second;
    for (const auto& [key, value] : own)
        g->material.*(key->field) = value;

    std::error_code error;
    g->films = filmShaders(dir, lens, named);
    loadShader(dir, resolveShaderPath(g->films, std::filesystem::canonical(stateDir() + "/current/background", error).string()), true);

    readGlyphs(dir + "/glyphs.png");
    if (!g->source.empty())
        readWallpaper();
    g->oweSettled = false;
    g->oweChecked = {};
    settle();
}
