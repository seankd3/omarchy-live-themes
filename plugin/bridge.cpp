// Hyprland owns the plugin, window decorations and event registrations for
// the session. Only this file hands work to the current Cinema renderer.
#define WLR_USE_UNSTABLE
#include <hyprland/src/Compositor.hpp>
#include <hyprland/src/desktop/state/WindowState.hpp>
#include <hyprland/src/desktop/view/window/Window.hpp>
#include <hyprland/src/managers/SessionLockManager.hpp>
#include <hyprland/src/output/Monitor.hpp>
#include <hyprland/src/plugins/PluginAPI.hpp>
#include <hyprland/src/render/OpenGL.hpp>
#include <hyprland/src/render/Renderer.hpp>
#include <hyprland/src/state/MonitorState.hpp>
#include <dlfcn.h>
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>
#include <filesystem>
#include <fstream>
#include <glib.h>
#include "bridge.hpp"
#include "bridge.inc"

#define STRINGIFY_IMPL(x) #x
#define STRINGIFY(x) STRINGIFY_IMPL(x)

namespace {
    using Render::GL::g_pHyprOpenGL;
    HANDLE plugin;
    std::string directory;
    SP<IPC::Socket1::SCommand> command;
    std::vector<CHyprSignalListener> listeners;
    const SRenderer* active = nullptr;
    uint64_t generation = 0;

    struct Module {
        int fd = -1;
        void* library = nullptr;
        struct stat file{};
        ~Module() {
            if (library)
                dlclose(library);
            if (fd >= 0)
                close(fd);
        }
    };
    std::unique_ptr<Module> current;

    // Reject torn, truncated and incompatible installations before even
    // running the loader. Only read the pinned file, never a theme path.
    std::string verify(const Module& module) {
        std::ifstream manifest(directory + "/renderer.id");
        std::string entry, expected;
        if (!(manifest >> entry >> expected))
            return "rejected: missing renderer identity";
        if (entry != STRINGIFY(CINEMA_ENTRY))
            return "rejected: different Hyprland or bridge";
        const auto size = module.file.st_size;
        if (size <= 0 || size > 64 * 1024 * 1024)
            return "rejected: invalid renderer size";
        std::vector<guchar> bytes(size);
        if (pread(module.fd, bytes.data(), bytes.size(), 0) != size)
            return "rejected: incomplete renderer";
        auto* digest = g_compute_checksum_for_data(G_CHECKSUM_SHA256, bytes.data(), bytes.size());
        const bool matches = digest && expected == digest;
        g_free(digest);
        return matches ? "" : "rejected: renderer checksum mismatch";
    }

    // Run synchronously on Hyprland's main loop, outside a render. Pin
    // the exact inode across a racing install and give dlopen a distinct
    // name while the old object is still mapped. No path comes from IPC,
    // the theme, or the working directory.
    std::string update() {
        auto next = std::make_unique<Module>();
        next->fd = open((directory + "/renderer.so").c_str(), O_RDONLY | O_CLOEXEC | O_NOFOLLOW | O_NONBLOCK);
        if (next->fd < 0 || fstat(next->fd, &next->file) || !S_ISREG(next->file.st_mode))
            return "rejected: missing renderer";
        if (current && current->file.st_dev == next->file.st_dev && current->file.st_ino == next->file.st_ino)
            return "ok";
        if (auto error = verify(*next); !error.empty())
            return error;
        if (active && (!g_pHyprRenderer || !g_pHyprOpenGL || g_pHyprRenderer->context().active() || !active->drain()))
            return "rejected: renderer busy";
        next->library = dlopen(std::format("/proc/self/fd/{}", next->fd).c_str(), RTLD_NOW | RTLD_LOCAL);
        if (!next->library || (current && next->library == current->library))
            return "rejected: cannot load renderer";
        const auto entry = reinterpret_cast<const SRenderer* (*)()>(dlsym(next->library, STRINGIFY(CINEMA_ENTRY)));
        if (!entry)
            return "rejected: different Hyprland or bridge";
        const auto candidate = entry();
        if (!candidate || candidate == active)
            return "rejected: invalid renderer";
        if (active)
            g_pHyprOpenGL->makeEGLCurrent();

        bool ready = false, triedGlass = false;
        try {
            ready = candidate->prepare(plugin, directory, generation + 1, active ? active->time() : 0);
            if (ready && active) {
                triedGlass = true;
                ready = candidate->glass(active);
            }
        } catch (...) {
            ready = false;
        }
        if (!ready) {
            candidate->stop(false);
            if (triedGlass && !active->glass(nullptr))
                return "rejected: could not restore glass";
            return "rejected: renderer preparation failed";
        }
        if (active)
            active->stop(false);
        active = candidate;
        current = std::move(next);
        ++generation;
        active->start();
        return "ok";
    }

    std::string answer(std::string_view request) {
        if (const auto at = request.find("cinema"); at != std::string_view::npos)
            request.remove_prefix(at + std::string_view("cinema").size());
        const auto start = request.find_first_not_of(" \t\r\n");
        request = start == std::string_view::npos ? std::string_view() : request.substr(start, request.find_last_not_of(" \t\r\n") - start + 1);
        if (request.empty())
            return active->describe();
        if (request == "update")
            return update() + "\n";
        if (request == "live") {
            active->theme(true);
            return "ok\n";
        }
        return "unknown\n";
    }

    // The film's part of every window, drawn in the window's own pass and
    // taking no room and no input: at DECORATION_LAYER_UNDER, under its
    // surface and after its shadow, the glass that a frosted window makes
    // opaque (CGlassPass); at DECORATION_LAYER_OVER, above it and below its
    // popups, its frame (CFramePass). Neither is drawn in a workspace drawn
    // on its own (a capture or snapshot): its scene is not the monitor's,
    // and the backdrop is not drawn there.
    class CFilmDecoration : public IHyprWindowDecoration {
      public:
        CFilmDecoration(PHLWINDOW window, eDecorationLayer layer) : IHyprWindowDecoration(window), m_layer(layer) {}

        SDecorationPositioningInfo getPositioningInfo() override {
            SDecorationPositioningInfo info;
            info.policy         = DECORATION_POSITION_ABSOLUTE;
            info.desiredExtents = {{FRAME_BAND, FRAME_BAND}, {FRAME_BAND, FRAME_BAND}};
            info.edges          = DECORATION_EDGE_BOTTOM | DECORATION_EDGE_LEFT | DECORATION_EDGE_RIGHT | DECORATION_EDGE_TOP;
            return info;
        }
        void onPositioningReply(const SDecorationPositioningReply&) override {}
        void draw(Render::CRenderContext& ctx, PHLMONITOR monitor, float const& a, const Render::SWindowRenderPresentation& drawn) override {
            if (active)
                active->draw(owningWindow(), m_layer, ctx, monitor, a, drawn);
        }
        eDecorationType getDecorationType() override {
            return DECORATION_CUSTOM;
        }
        void updateWindow(PHLWINDOW) override {}
        void damageEntire() override {
            if (const auto window = owningWindow())
                g_pHyprRenderer->damageBox(window->getFullWindowBoundingBox().expand(FRAME_BAND));
        }
        eDecorationLayer getDecorationLayer() override {
            return m_layer;
        }
        uint64_t getDecorationFlags() override {
            return DECORATION_NON_SOLID;
        }
        std::string getDisplayName() override {
            return m_layer == DECORATION_LAYER_OVER ? "cinema frame" : "cinema glass";
        }

      private:
        eDecorationLayer m_layer;
    };

    void decorate(const PHLWINDOW& window) {
        if (window)
            for (const auto layer : {DECORATION_LAYER_UNDER, DECORATION_LAYER_OVER})
                HyprlandAPI::addWindowDecoration(plugin, window, makeShared<CFilmDecoration>(window, layer));
    }

    void watch(const PHLMONITOR& monitor) {
        listeners.push_back(monitor->m_events.dpmsChanged.listen([] { active->settle(); }));
        listeners.push_back(monitor->m_events.presented.listen([ref = PHLMONITORREF{monitor}](const Time::steady_tp& shown) {
            if (const auto monitor = ref.lock())
                active->presented(monitor, shown);
        }));
    }
} // namespace

APICALL EXPORT std::string PLUGIN_API_VERSION() {
    return HYPRLAND_API_VERSION;
}

APICALL EXPORT PLUGIN_DESCRIPTION_INFO PLUGIN_INIT(HANDLE handle) {
    if (__hyprland_api_get_hash() != std::string(__hyprland_api_get_client_hash())) {
        HyprlandAPI::addNotification(handle, "[backdrop] built for another Hyprland: rebuild it (omarchy-cinema/install, or the package), then log out and in", CHyprColor{1.0, 0.2, 0.2, 1.0}, 15000);
        throw std::runtime_error("[backdrop] version mismatch");
    }

    plugin = handle;
    Dl_info info{};
    if (!dladdr(reinterpret_cast<void*>(&update), &info) || !info.dli_fname || !std::filesystem::path(info.dli_fname).is_absolute())
        throw std::runtime_error("[backdrop] missing installation directory");
    directory = std::filesystem::path(info.dli_fname).parent_path().string();
    if (auto reply = update(); reply != "ok")
        throw std::runtime_error("[backdrop] " + reply);

    command = HyprlandAPI::registerHyprCtlCommand(
        handle, {.name = "cinema", .match = IPC::Socket1::COMMAND_MATCH_PREFIX,
                 .handler = [](const IPC::Socket1::SRequest& request) { return IPC::Socket1::SResponse(answer(request.command)); }});

    auto& events = Event::bus()->m_events;
    listeners.push_back(events.render.pre.listen([](PHLMONITOR monitor) { active->pre(monitor); }));
    listeners.push_back(events.render.stage.listen([](const Event::SRenderStageEvent& event) { active->stage(event); }));
    listeners.push_back(events.window.close.listen([](PHLWINDOW window) { active->closed(window); }));
    listeners.push_back(events.window.open.listen([](PHLWINDOW window) {
        decorate(window);
        active->opened(window);
    }));
    for (const auto& window : Desktop::windowState()->windows())
        decorate(window);
    listeners.push_back(events.window.active.listen([](PHLWINDOW window, Desktop::eFocusReason) { active->focused(window); }));
    listeners.push_back(events.config.reloaded.listen([] { active->theme(false); }));
    listeners.push_back(events.config.props_refreshed.listen([](bool) { active->settle(); }));
    listeners.push_back(g_pSessionLockManager->m_events.lock.listen([] { active->lock(); }));
    listeners.push_back(events.window.fullscreen.listen([](PHLWINDOW) { active->settle(); }));
    for (const auto& monitor : State::monitorState()->monitors())
        watch(monitor);
    listeners.push_back(events.monitor.added.listen([](PHLMONITOR monitor) {
        watch(monitor);
        active->settle();
    }));
    listeners.push_back(events.monitor.removed.listen([](PHLMONITOR monitor) { active->removed(monitor); }));
    return {"backdrop", "Draws the current Omarchy theme's backdrop between the wallpaper and the windows.", "Sean", "0.3"};
}

APICALL EXPORT void PLUGIN_EXIT() {
    listeners.clear();
    if (command)
        HyprlandAPI::unregisterHyprCtlCommand(plugin, command);
    command.reset();
    if (active) {
        active->drain();
        active->stop(true);
        active = nullptr;
        current.reset();
    }
}
