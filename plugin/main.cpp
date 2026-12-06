// The backdrop plugin: SPEC.md is its design, specs/smoothness.md its cost.
// What only the code says: Hyprland 0.57's internals it leans on, cited
// beside each use, and the GL state it borrows (SGuest).

#define WLR_USE_UNSTABLE

#include <hyprland/src/Compositor.hpp>
#include <hyprland/src/config/ConfigValue.hpp>
#include <hyprland/src/workspace/HLWorkspace.hpp>
#include <hyprland/src/desktop/state/Fadeout.hpp>
#include <hyprland/src/desktop/state/FadingOutState.hpp>
#include <hyprland/src/desktop/state/FocusState.hpp>
#include <hyprland/src/desktop/state/WindowState.hpp>
#include <hyprland/src/desktop/view/window/Window.hpp>
#include <hyprland/src/desktop/view/window/WindowEffectsController.hpp>
#include <hyprland/src/desktop/view/window/WindowPresentation.hpp>
#include <hyprland/src/event/EventBus.hpp>
#include <hyprland/src/managers/SessionLockManager.hpp>
#include <hyprland/src/managers/fullscreen/FullscreenController.hpp>
#include <hyprland/src/output/Monitor.hpp>
#include <hyprland/src/plugins/PluginAPI.hpp>
#include <hyprland/src/render/OpenGL.hpp>
#include <hyprland/src/render/Renderer.hpp>
#include <hyprland/src/render/SceneResources.hpp>
#include <hyprland/src/render/Shader.hpp>
#include <hyprland/src/render/WindowRenderPresentation.hpp>
#include <hyprland/src/render/decorations/IHyprWindowDecoration.hpp>
#include <hyprland/src/render/pass/PassElement.hpp>
#include <hyprland/src/render/shaders/Shaders.hpp>
#include <hyprland/src/state/MonitorState.hpp>
#include <hyprland/src/state/workspace/State.hpp>

#include <hyprland/src/render/Framebuffer.hpp>
#include <hyprland/src/output/MonitorResources.hpp>
#include <GLES3/gl32.h>
#include <cairo/cairo.h>
#include <hyprgraphics/image/Image.hpp>
#include <fcntl.h>
#include <poll.h>
#include <sys/file.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <unistd.h>

#include <array>
#include <chrono>
#include <charconv>
#include <cstring>
#include <deque>
#include <cmath>
#include <filesystem>
#include <format>
#include <fstream>
#include <numeric>
#include <regex>
#include <sstream>
#include <unordered_map>

using namespace Render::GL;

namespace {

    using Clock = std::chrono::steady_clock;

    // A span of the clock in seconds.
    double seconds(Clock::duration d) {
        return std::chrono::duration<double>(d).count();
    }

    using enum Desktop::View::IGeometric::eGeometricValueType;

    constexpr double FOCUS_EASE  = 0.32; // seconds
    // A window's velocity eases over this long, so one late frame does not
    // spike it.
    constexpr double VELOCITY_EASE = 0.08; // seconds
    // What happened lately (specs/depth.md, part 1): the last IMPULSES things,
    // each gone IMPULSE_LIFE after it happened. Kinds as contract.glsl names them.
    constexpr size_t IMPULSES     = 32;
    constexpr double IMPULSE_LIFE = 3.0; // seconds
    enum eImpulse : int {
        IMPULSE_OPEN = 1,
        IMPULSE_CLOSE,
        IMPULSE_LAND,
        IMPULSE_FOCUS,
    };
    // colors.toml's background shades, in the order glass.glsl's layers of
    // glass take them (CINEMA_BACKGROUNDS): the background first.
    constexpr std::array<std::string_view, 4> SHADES{"background", "lighter_background", "dark_background", "darker_background"};
    // The most windows a monitor's scene holds: the contract's Windows block
    // has room for this many, three vec4s each.
    constexpr size_t WINDOWS_MAX = 256;
    // The feed's snapshot: "CFD1", generation (u64), count and next position
    // (u32), little-endian like this machine, then the ring of characters.
    constexpr size_t FEED_RING   = 16384;
    constexpr size_t FEED_HEADER = 20;
    constexpr int    FEED_BUDGET = 8; // datagrams taken per wakeup, at most
    constexpr auto   FEED_STALE  = std::chrono::seconds(10);
    // Voice (specs/depth.md): "CVO1", loudness (f32, 0 to 1), speaking (u32).
    // A reading older than VOICE_STALE is silence: the feed or Voxtype stopped.
    constexpr size_t VOICE_SIZE  = 12;
    constexpr auto   VOICE_STALE = std::chrono::milliseconds(500);
    // At rest (no window motion, impulse or voice for REST_AFTER), kinetic
    // films pace to these ceilings on AC and battery; slower ambient shaders
    // pace further from their fastest cycle/orbit period. On AC power, animated
    // backgrounds stay continuously alive at low GPU via exposed-only rest
    // ticks and decoupled frost refresh (FROST_REST_INTERVAL). On battery,
    // idle settles to 0 Hz after BATTERY_IDLE_SETTLE to protect battery life.
    constexpr double PACED_RATE_AC       = 12.0; // Hz
    constexpr double PACED_RATE_BATTERY  = 6.0;  // Hz
    constexpr auto   REST_AFTER          = std::chrono::milliseconds(250);
    constexpr auto   BATTERY_IDLE_SETTLE = std::chrono::seconds(15);
    constexpr auto   FROST_REST_INTERVAL = std::chrono::milliseconds(1000);
    // How often we check for owed.sock while waiting for owed.service to start.
    constexpr auto   OWE_CHECK_EVERY = std::chrono::seconds(2);
    // How often the power supply is read, at most.
    constexpr auto   POWER_EVERY = std::chrono::seconds(5);
    // The lettering is 16 by 6 cells; anything larger than this is not an
    // atlas, and is refused from its header before it is decoded.
    constexpr uint32_t GLYPHS_MAX_WIDTH = 1024, GLYPHS_MAX_HEIGHT = 512;
    // How often the wallpaper's link is looked at, at most, so another
    // wallpaper (Super+Ctrl+Space) reaches the world without a theme switch.
    constexpr auto WALLPAPER_EVERY = std::chrono::milliseconds(200);

    const char* CONTRACT =
#include "contract.inc"
        ;

    // `area` is what is drawn, in logical px from the screen's top left
    // (origin, size): the whole screen for the backdrop, a window's band for
    // its frame. `proj` places it in the target, render modifiers included.
    const char* VERTEX = R"(#version 300 es
uniform mat3 proj;
uniform vec4 area;
in vec2 pos;
out vec2 v_px;
void main() {
    gl_Position = vec4(proj * vec3(pos, 1.0), 1.0);
    v_px = area.xy + pos * area.zw;
}
)";

    // The two things a film's shader can draw: the world, and (if it defines
    // frame()) each window's edge in it (main-backdrop.glsl, main-frame.glsl).
    const char* DITHER =
#include "dither.inc"
        ;
    const char* BACKDROP_MAIN =
#include "dither.inc"
#include "main-backdrop.inc"
        ;
    const char* FRAME_MAIN =
#include "main-frame.inc"
        ;
    const char* GLASS =
#include "glass.inc"
        ;
    const char* FROST =
#include "frost.inc"
        ;
    // How far outside a window its frame may draw, in logical px.
    constexpr double FRAME_BAND = 48.0;

    using Rect = std::array<float, 4>;

    // A window as the backdrop sees it: where it is drawn, how faded, how round,
    // how it moves, how far it is lifted toward the viewer, how deep in the
    // stack it sits (0 on top).
    struct SShape {
        Rect                 rect{};
        float                alpha    = 1;
        float                rounding = 0;
        std::array<float, 2> velocity{};
        float                lift  = 0;
        float                depth = 0;
        uint64_t             id    = 0; // the window's stable id, kept by its fadeout; 0 for none
        bool                 operator==(const SShape&) const = default;
    };

    // What the backdrop shows on one monitor, apart from its own motion.
    struct SScene {
        std::vector<SShape> shapes;
        int                 focusedIndex = -1;
        Rect                focus{};
        float               focusAlpha = 0; // how present the focus is (contract.glsl)
        Rect                reserved{}; // room the bar and other panels keep: top, right, bottom, left
        bool                operator==(const SScene&) const = default;
    };

    // What the world shows besides the windows: what it answers (specs/depth.md,
    // part 3), whose text it reads and its own clock. A change here draws it
    // again, glass and all, whether or not its clock may run.
    struct SAnswer {
        uint64_t             impulses = 0; // the impulse ring's generation
        float                voice    = 0; // speech loudness, 0 to 1
        bool                 agents   = false; // the agents' text, not the theme's own
        float                time     = 0; // the world's clock (contract.glsl, `time`)
        bool                 operator==(const SAnswer&) const = default;
    };

    // How something moves between frames, so its velocity is known and its
    // lift eases. Kept by a window's stable id.
    struct SMotion {
        Vector2D                              at;
        std::array<float, 2>                  velocity{};
        float                                 lift   = 0;
        bool                                  moving = false;
        Clock::time_point seen;
    };

    // A closed window as its fadeout still needs it.
    struct SClosed {
        float    rounding = 0;
        uint64_t id       = 0;
    };

    struct SImpulse {
        Vector2D                              at; // global logical px
        Clock::time_point start;
        float                                 strength = 1;
        int                                   kind     = 0;
        uint64_t                              window   = 0; // the stable id of the window it happened to, 0 for none
    };

    struct SMonitor {
        SScene                                pending; // read for the frame being drawn
        SScene                                drawn;
        SAnswer                               answer; // read for the frame being drawn
        SAnswer                               answered;
        // What the focus decoration follows: the focused window, or, once it
        // has closed with nothing else focused here, its fadeout until that
        // has faded. A source is a window's stable id, which its fadeout
        // keeps; 0 is none. Any change of source eases from what was drawn.
        PHLWINDOWREF                          focusedWindow;
        WP<Desktop::IFadeout>                 focusFadeout;
        uint64_t                              source         = 0;
        Rect                                  focusFrom{};
        float                                 alphaFrom = 0;
        Clock::time_point focusMoved;
        bool                                  seen = false;
        // Whether the world changed since its coarse world was drawn here, and
        // when the glass frost was last refreshed at rest.
        bool                                  stale = true;
        Clock::time_point                     lastFrost;
        // Whether the frame being drawn is one the plugin asked for, which
        // alone moves time while the world is paced; and the timer that asks
        // for the next paced frame (onPresented()), while it is armed.
        bool                                  asked = false, armed = false;
        wl_event_source*                      pace  = nullptr;
    };

    // One of the plugin's programs (the film's backdrop and frame, the frost) and where
    // its uniforms are, each named as its shader names it; one a program
    // lacks is -1, which GL ignores.
#define UNIFORMS(X)                                                                                                                                               \
    X(proj) X(area) X(resolution) X(time) X(accent) X(background) X(focused) X(reserved) X(windowCount) X(focusedIndex) X(focusAlpha) X(feed)     \
        X(feedCount) X(feedPos) X(glyphs) X(impulses) X(impulseKinds) X(impulseWindows) X(impulseCount) X(voice) X(frameWindow) X(frameAlpha) X(frameBorder) \
            X(drawnWorld) X(worldProj) X(spread) X(source) X(kernel) X(along) X(sigma) X(wallpaper) X(wallpaperSize)
    struct SProgram {
        GLuint id = 0;
#define DECLARE(name) GLint name = -1;
        UNIFORMS(DECLARE)
    };

    // How a monitor's frosts are made (frost(), plugin/frost.glsl, and
    // play/scene.js's frost(), which it follows): the level of Hyprland's
    // blur texture the glass reads the frost at (the deep frost, twice as
    // wide, one below it), the sizes of the textures they are made through
    // (the world drawn for them, the levels that is halved to, then one the
    // size of each level a Gaussian runs at), and the steps. A step reads
    // texture `from` into `to` by its kernel (0 halves, 1 is a Gaussian
    // `sigma` texels wide along `along`, 2 doubles); READ and DEEP are the
    // two levels the glass reads.
    constexpr int READ = -1, DEEP = -2;
    struct SFrostStep {
        int                  kernel = 0, from = 0, to = 0;
        float                sigma  = 0;
        std::array<float, 2> along{};
        bool                 operator==(const SFrostStep&) const = default;
    };
    struct SFrostPlan {
        int                             read = 1;
        std::vector<std::array<int, 2>> sizes;
        std::vector<SFrostStep>         steps;
        bool                            operator==(const SFrostPlan&) const = default;
    };

    // A monitor's world as it was last drawn whole, kept until the world
    // changes, with the levels its frost is made through; `proj` places the
    // monitor in it, for the frames that read it (worldAt()). With it, the
    // agents' text it was drawn with
    // (the feed change, its count and next position), so a part of the
    // screen drawn again while the world stands still shows the text the
    // kept world does.
    struct SCoarse {
        SFrostPlan plan;
        // What the plan was made for: the frost's width and the monitor's
        // pixels (replan()).
        std::optional<std::pair<double, Vector2D>> planned;
        // A frost can be current only after its world was drawn.
        enum class EContents { Stale, World, Frost } contents = EContents::Stale;
        // A texture and its framebuffer for each of the plan's sizes (the
        // world first), and the framebuffers of the two levels the glass
        // reads (READ, then DEEP).
        std::vector<GLuint>   textures, fbos;
        std::array<GLuint, 2> frostFbos{};
        GLuint                feed = 0;
        // Logical-resolution backdrop cache for HiDPI (scale >= 1.5) when large
        // unoccluded areas are damaged (e.g., empty desktop): cuts 4K shading 4x.
        GLuint                hiTex = 0, hiFbo = 0;
        std::array<int, 2>    hiSize{};
        Mat3x3              proj;
        uint64_t            feedUploaded = 0;
        uint32_t            feedCount = 0, feedPos = 0;
        // The glass's texture holding the frost, as its levels were made.
        WP<Render::ITexture>                 frosted;
        std::tuple<Vector2D, DRMFormat, int> frostedAs;

        GLuint world() const {
            return textures.empty() ? 0 : textures[0];
        }
        // The framebuffer a step draws into.
        GLuint fbo(int to) const {
            return to < 0 ? frostFbos[READ - to] : fbos[to];
        }
    };

    // Clears Hyprland's cached GL program binding (m_currentProgram) and
    // unbinds any shader from the GL context. Hyprland's initShaders()
    // destroys the previous SPreparedShaders without clearing
    // m_currentProgram (Hyprland 0.57.2 src/render/OpenGL.cpp:988, 2418):
    // a deleted-while-bound program stays alive until SGuest switches away,
    // is then freed, and on NVIDIA its numeric ID is immediately reused for
    // the next compiled shader (e.g. passthru.frag). useShader() then sees
    // m_currentProgram == prog->program(), skips glUseProgram(), and the
    // shader's first proj upload lands on the wrong program while its C++
    // uniform cache locks the constant monitor matrix in—freezing scanout
    // forever while mirrorFB (surface.frag) keeps updating (issue #43).
    void clearProgram() {
        if (!g_pHyprOpenGL)
            return;
        g_pHyprOpenGL->makeEGLCurrent();
        const auto none = makeShared<CShader>();
        g_pHyprOpenGL->useShader(none);
        glUseProgram(0);
    }

    // A pass is a guest in Hyprland's GL context. Hyprland skips binding a
    // program or texture unit it believes is still current, so a pass holds
    // one of these from its first GL call to its last, uploads included, and
    // leaves all it changes as it found it: the program, the vertex array,
    // the textures on the films' units 4 to 7, the active unit and the
    // uniform buffer bindings.
    struct SGuest {
        GLint                program = 0, vao = 0, unit = 0, uniforms = 0, block = 0;
        std::array<GLint, 4> textures{};
        SGuest() {
            glGetIntegerv(GL_CURRENT_PROGRAM, &program);
            if (program) {
                GLint deleted = 0;
                glGetProgramiv(program, GL_DELETE_STATUS, &deleted);
                if (deleted) {
                    if (g_pHyprOpenGL) {
                        const auto none = makeShared<CShader>();
                        g_pHyprOpenGL->useShader(none);
                    }
                    glUseProgram(0);
                    program = 0;
                }
            }
            glGetIntegerv(GL_VERTEX_ARRAY_BINDING, &vao);
            glGetIntegerv(GL_ACTIVE_TEXTURE, &unit);
            glGetIntegerv(GL_UNIFORM_BUFFER_BINDING, &uniforms);
            glGetIntegeri_v(GL_UNIFORM_BUFFER_BINDING, 0, &block);
            for (int i = 0; i < int(textures.size()); i++) {
                glActiveTexture(GL_TEXTURE4 + i);
                glGetIntegerv(GL_TEXTURE_BINDING_2D, &textures[i]);
            }
        }
        ~SGuest() {
            glBindVertexArray(vao);
            glUseProgram(program);
            glBindBufferBase(GL_UNIFORM_BUFFER, 0, block);
            glBindBuffer(GL_UNIFORM_BUFFER, uniforms);
            for (int i = 0; i < int(textures.size()); i++) {
                glActiveTexture(GL_TEXTURE4 + i);
                glBindTexture(GL_TEXTURE_2D, textures[i]);
            }
            glActiveTexture(unit);
        }
    };

    // The glass's texture given back to Hyprland: its level 0 read again.
    void unfrost(SCoarse& coarse) {
        if (const auto frosted = coarse.frosted.lock()) {
            const SGuest guest;
            glActiveTexture(GL_TEXTURE4);
            glBindTexture(GL_TEXTURE_2D, frosted->m_texID);
            glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAX_LEVEL, 1000);
            glTexParameterf(GL_TEXTURE_2D, GL_TEXTURE_MIN_LOD, -1000.F);
            glTexParameterf(GL_TEXTURE_2D, GL_TEXTURE_MAX_LOD, 1000.F);
            frosted->minFilter = GL_LINEAR;
            frosted->setTexParameter(GL_TEXTURE_MIN_FILTER, GL_LINEAR);
        }
        coarse.frosted.reset();
        coarse.frostedAs = {};
        if (coarse.contents == SCoarse::EContents::Frost)
            coarse.contents = SCoarse::EContents::World;
    }

    // Its world and levels deleted, for a new plan's.
    void forgetLevels(SCoarse& coarse) {
        unfrost(coarse);
        glDeleteTextures(coarse.textures.size(), coarse.textures.data());
        glDeleteFramebuffers(coarse.fbos.size(), coarse.fbos.data());
        glDeleteFramebuffers(coarse.frostFbos.size(), coarse.frostFbos.data());
        coarse.textures.clear();
        coarse.fbos.clear();
        coarse.frostFbos = {};
    }

    // Its GL objects deleted, and the glass's texture given back to Hyprland.
    void forget(SCoarse coarse) {
        forgetLevels(coarse);
        if (coarse.feed)
            glDeleteTextures(1, &coarse.feed);
        if (coarse.hiTex)
            glDeleteTextures(1, &coarse.hiTex);
        if (coarse.hiFbo)
            glDeleteFramebuffers(1, &coarse.hiFbo);
    }

    // The windows' uniform block as contract.glsl's Windows lays it out.
    struct SWindowsBlock {
        std::array<float, WINDOWS_MAX * 12> shapes{};
        std::array<uint32_t, 32 * 32>       tiles{};
    };
    // The impulses as the film's programs read them.
    struct SImpulseUniforms {
        std::array<float, 4 * IMPULSES> impulses{};
        std::array<int, IMPULSES>       kinds{}, windows{};
        int                             count = 0;
    };

    // What the film's programs draw with: the unit square, the windows'
    // uniform buffer, filled once a frame by the backdrop and read by every
    // frame after it, and the lettering.
    struct SGpu {
        GLuint   vao = 0, vbo = 0, windows = 0, glyphs = 0;
        bool     glyphsUploaded = false;
        SProgram backdrop, frame, frost;
        std::unordered_map<MONITORID, SCoarse> coarse;
        // What the windows' buffer and the programs' impulses hold now, so a
        // frame that would upload the same skips it. One buffer serves every
        // monitor in turn, so this is what was uploaded last, not a
        // monitor's.
        std::optional<SWindowsBlock>    windowsUploaded;
        std::optional<SImpulseUniforms> impulsesUploaded;
    };

    struct SState {
        HANDLE                                  handle = nullptr;
        std::string                             source; // the theme's shader, empty when it has none
        std::optional<std::string>              refused; // the theme and contract last refused, said once
        std::array<float, 3>                    accent{1, 1, 1}, muted{1, 1, 1};
        // The colours the theme paints backgrounds in, as SHADES names them:
        // these turn to glass, the background keeping `glass` of itself
        // (colors.toml's, 0.85 without one) and the others as glass.glsl
        // layers them.
        std::array<std::optional<std::array<float, 3>>, SHADES.size()> shades;
        float                                   glass = 0.85F;
        uint64_t                                generation = 1;
        uint64_t                                compiled   = 0;
        bool                                    framed      = false; // the film's shader defines frame()
        bool                                    usesWorldAt = false; // the film's shader reads worldAt()
        double                                  restRate    = PACED_RATE_AC; // Hz at rest, derived from shader motion
        std::optional<double>                   restRateOverride; // optional colors.toml rest_fps override
        float                                   reach       = INFINITY; // colors.toml's, in px (contract.glsl, REACH)
        SGpu                                    gpu;
        // Each monitor's frames shown, and its sleep and wake, which can pass
        // without a frame.
        std::vector<CHyprSignalListener>        watches;
        std::string                             glassShader;  // the surface shader in use, empty for Hyprland's own
        std::string                             glassVertex;  // the paired vertex shader in use
        WP<SPreparedShaders>                    glassShaders; // live weak handle to Hyprland's bundle when our pair was loaded
        wl_event_source*                        settling = nullptr; // a settle() waiting for the loop
        // The world's clock (advance()): seconds of its own motion, wrapping
        // hourly, and when it last ran on (none once the world stood still
        // everywhere).
        double                                  time = 0;
        Clock::time_point                       clocked;
        std::unordered_map<MONITORID, SMonitor> monitors;
        // When some monitor's scene last changed, and the power supply as last
        // read (onBattery()), for pacing().
        Clock::time_point                       changed;
        Clock::time_point                       powerRead;
        bool                                    battery = false;
        std::unordered_map<uint64_t, SMotion>   motion; // each window's, by stable id
        std::deque<SImpulse>                    impulses;
        uint64_t                                impulseGeneration = 0;
        // Voxtype's loudness, as the feed last sent it.
        float                                   voice = 0;
        Clock::time_point   voiceReceived;
        // Hyprland keeps a closed window's rounding inside its fadeout, out of
        // reach, and forgets which window it was, so the plugin keeps both
        // beside: each window fadeout's rounding and stable id from the moment
        // it is made until Hyprland lets it go (the config's rounding and no
        // id for one already running when the plugin loaded).
        std::unordered_map<const void*, SClosed> closed;
        // The window whose fadeout comes next, held until its radius is read:
        // a client can destroy it in the same call that closes it, and
        // rounding() reads only its rules and the config.
        PHLWINDOW                               closing;
        // Whether this plugin paused owe-render (Omarchy Wallpaper Engine)
        // because an opaque film backdrop covers owe-background, so we resume
        // it cleanly when leaving a film theme and never override a user pause.
        bool              owePausedByUs = false;
        bool              oweSettled    = false;
        Clock::time_point oweChecked;
        // The feed, and when any valid snapshot last came, which says it is
        // alive. The socket's path belongs to whichever Hyprland holds
        // feed.lock.
        int                                     feedFd     = -1, feedLock = -1;
        std::string                             feedPath;
        wl_event_source*                        feedSource = nullptr;
        // When what the feed last said runs out with no datagram to say so,
        // and what it said as last heard: voice and whether the agents' text
        // is read (heard()).
        wl_event_source*                        stale = nullptr;
        std::pair<float, bool>                  heard{0.F, false};
        Clock::time_point   feedReceived;
        // What the text reads (contract.glsl, `feed`), counted by changes: the
        // agents' newest text while the feed is alive and has some
        // (`agents`), else the theme's own words (`own`, ownWords()).
        std::vector<uint8_t>                    feedRing = std::vector<uint8_t>(FEED_RING, ' '), own = feedRing;
        uint32_t                                feedCount = 0, feedPos = 0, ownCount = 0;
        uint64_t                                feedChanges = 0;
        bool                                    agents = false;
        // The theme's lettering (glyphs.png) as coverage, one byte a pixel,
        // and the file it was decoded from, so an unchanged one is not
        // decoded again on every config reload.
        std::vector<uint8_t>                    glyphPixels;
        int                                     glyphWidth = 0, glyphHeight = 0;
        std::string                             glyphStamp;
        // The wallpaper (contract.glsl, `wallpaper`), readWallpaper()'s: its
        // size, 0 by 0 for none; its pixels as RGBA until they are uploaded
        // to its texture, which outlives the film's programs; the file it was
        // decoded from, and the link and theme as last looked at.
        int                                     wallpaperWidth = 0, wallpaperHeight = 0;
        std::vector<uint8_t>                    wallpaperPixels;
        GLuint                                  wallpaper = 0;
        std::string                             wallpaperStamp, wallpaperSeen;
        std::string                             shaderPath, shaderStamp;
        Clock::time_point                       wallpaperChecked;
    };

    UP<SState> g;

    void        settle();
    void        redraw(PHLMONITOR monitor, bool full = true);
    void        ownWords();
    std::string contractOf(std::string_view line);

    // Something the user must act on, said in red.
    void warn(const std::string& text) {
        HyprlandAPI::addNotification(g->handle, "[backdrop] " + text, CHyprColor{1.0, 0.2, 0.2, 1.0}, 15000);
    }

    std::string stateDir() {
        const char* state = getenv("XDG_STATE_HOME");
        const char* home  = getenv("HOME");
        return (state && *state ? std::string(state) : std::string(home ? home : "") + "/.local/state") + "/omarchy";
    }

    std::string themeDir() {
        return stateDir() + "/current/theme";
    }

    std::string readFile(const std::string& path) {
        std::ifstream     file(path);
        std::stringstream buffer;
        if (file)
            buffer << file.rdbuf();
        return buffer.str();
    }

    std::array<float, 3> hexColor(const std::string& hex) {
        const auto value = std::stoul(hex, nullptr, 16);
        return {((value >> 16) & 0xff) / 255.F, ((value >> 8) & 0xff) / 255.F, (value & 0xff) / 255.F};
    }

    // The lettering for drawing text, if the theme has any. A reload that
    // leaves the file as it was keeps what was decoded; a file over the atlas
    // bound is refused from its header, so a config reload never decodes
    // more than a small image. Cairo hands it over as premultiplied ARGB, of
    // which only the coverage is kept.
    void readGlyphs(const std::string& path) {
        std::error_code  error;
        const auto       size  = std::filesystem::file_size(path, error);
        const auto       mtime = error ? std::filesystem::file_time_type{} : std::filesystem::last_write_time(path, error);
        const auto       stamp = error ? std::string() : std::format("{}:{}:{}", path, size, mtime.time_since_epoch().count());
        if (!stamp.empty() && stamp == g->glyphStamp)
            return;
        g->glyphStamp = stamp;
        g->glyphPixels.clear();
        g->glyphWidth = g->glyphHeight = 0;
        if (stamp.empty())
            return;

        // PNG: an 8-byte signature, then IHDR's length and type, then its
        // width and height, big-endian.
        std::ifstream             file(path, std::ios::binary);
        std::array<uint8_t, 24>   header{};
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

    // The shader for the active background: a sibling <stem>.frag beside the
    // selected background image when present (letting a live theme ship
    // multiple reactive shader scenes cycled with Super+Ctrl+Space), else the
    // theme's own backdrop.frag.
    std::string resolveShaderPath(const std::string& dir, const std::string& bgPath) {
        if (!bgPath.empty()) {
            std::error_code error;
            auto            sibling = std::filesystem::path(bgPath);
            sibling.replace_extension(".frag");
            if (std::filesystem::is_regular_file(sibling, error))
                return sibling.string();
        }
        return dir + "/backdrop.frag";
    }

    // Loads and validates one film shader file against this engine's contract,
    // updating g->source, g->framed, the theme's fallback feed text, and
    // g->generation when the shader path or content changed.
    void loadShader(const std::string& dir, const std::string& shaderPath, bool force = false) {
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
        static const std::regex PERIOD(R"(\b(?:cycle|orbit)\s*\(\s*([0-9]+(?:\.[0-9]+)?))");
        static const std::regex TIME(R"(\btime\b)");
        g->framed      = std::regex_search(shader, FRAME);
        g->usesWorldAt = shader.find("worldAt") != std::string::npos;
        double fastest = INFINITY;
        for (auto it = std::sregex_iterator(shader.begin(), shader.end(), PERIOD), end = std::sregex_iterator(); it != end; ++it) {
            double v = 0;
            const auto s = (*it)[1].str();
            if (std::from_chars(s.data(), s.data() + s.size(), v).ec == std::errc{} && v > 0)
                fastest = std::min(fastest, v);
        }
        if (!std::isfinite(fastest))
            g->restRate = std::regex_search(shader, TIME) ? PACED_RATE_AC : 0.0;
        else if (fastest >= 20.0)
            g->restRate = 3.0;
        else if (fastest >= 12.0)
            g->restRate = 6.0;
        else if (fastest >= 6.0 && shader.find("wallpaperAt") != std::string::npos)
            g->restRate = 10.0;
        else
            g->restRate = PACED_RATE_AC;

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

    // The wallpaper Omarchy shows (current/background), or, while that is
    // no still image (a video loop), the theme's first still one by name
    // (omarchy.webp is Omarchy's own, no theme's). Looked at again only when
    // the link's file or the theme changed, and decoded only when the file
    // it settles on did; a new one draws the world again everywhere. If the
    // selected background has a sibling <stem>.frag, that scene shader swaps
    // in seamlessly too. Cairo hands it over as premultiplied ARGB, the
    // texture takes straight RGBA.
    void readWallpaper() {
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
        const auto dir          = themeDir();
        const auto wantedShader = resolveShaderPath(dir, path);
        const bool shaderSwapped = wantedShader != g->shaderPath;
        if (shaderSwapped && std::filesystem::is_regular_file(dir + "/backdrop.frag", error)) {
            loadShader(dir, wantedShader);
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

    // The contract version a line says, as digits, empty when it says none:
    // the line is "// omarchy-cinema contract N" and nothing else. A film's is
    // its first line; the contract's, the line after #version.
    std::string contractOf(std::string_view line) {
        static const std::regex VERSION(R"(// omarchy-cinema contract ([1-9][0-9]*)[ \t\r]*)");
        line = line.substr(0, line.find('\n'));
        std::match_results<std::string_view::const_iterator> match;
        return std::regex_match(line.begin(), line.end(), match, VERSION) ? match[1].str() : "";
    }

    // How much of a window's background a colors.toml's glass keeps: one
    // number (as Lua's tonumber reads it: spaces and a + allowed), 0 to 1;
    // 0.85 for anything else.
    float glassOf(std::string value) {
        // One sign at most: from_chars takes a minus, not a plus.
        if (value.starts_with('+') && value.size() > 1 && value[1] != '-' && value[1] != '+')
            value.erase(0, 1);
        float      glass        = 0;
        const auto [end, error] = std::from_chars(value.data(), value.data() + value.size(), glass);
        return error == std::errc{} && end == value.data() + value.size() && std::isfinite(glass) ? std::clamp(glass, 0.F, 1.F) : 0.85F;
    }

    // A film's reach in px: up to five ASCII digits,
    // and three after a point (as tools/preview.py reads it, and always a
    // float); anything else is `otherwise`.
    float amountOf(const std::string& value, float otherwise) {
        static const std::regex AMOUNT(R"([0-9]{1,5}(\.[0-9]{0,3})?)");
        if (std::regex_match(value, AMOUNT))
            std::from_chars(value.data(), value.data() + value.size(), otherwise);
        return otherwise;
    }

    // The theme's shader, palette and glass, from the theme Omarchy has just
    // applied. Any backdrop.frag makes the theme a film (as film.lua decides);
    // one written for another contract than this build's, or for none, is not
    // compiled: it would not draw what its film means, so the plugin says why
    // and draws nothing.
    void readTheme() {
        const auto      dir = themeDir();
        std::error_code error;
        const auto      bgPath = std::filesystem::canonical(stateDir() + "/current/background", error).string();
        const bool      isFilm = std::filesystem::is_regular_file(dir + "/backdrop.frag", error);
        loadShader(dir, isFilm ? resolveShaderPath(dir, bgPath) : dir + "/backdrop.frag", true);

        static const std::regex PALETTE(R"re(^\s*([a-z_]+)\s*=\s*"#([0-9a-fA-F]{6})")re");
        static const std::regex SETTING(R"re(^\s*(glass|reach|rest_fps)\s*=\s*"\s*([^"\s]*)\s*")re");
        std::istringstream      colors(readFile(dir + "/colors.toml"));
        g->shades = {};
        g->glass  = 0.85F;
        g->reach  = INFINITY;
        g->restRateOverride.reset();
        for (std::string line; std::getline(colors, line);) {
            std::smatch match;
            if (std::regex_search(line, match, SETTING)) {
                if (match[1] == "glass")
                    g->glass = glassOf(match[2]);
                else if (match[1] == "rest_fps")
                    g->restRateOverride = double(amountOf(match[2], float(PACED_RATE_AC)));
                else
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

        readGlyphs(dir + "/glyphs.png");
        if (!g->source.empty())
            readWallpaper();
        g->oweSettled = false;
        g->oweChecked = {};
        settle();
    }

    // Sends a single JSON command to owe's local UNIX socket without blocking
    // Hyprland's compositor loop (short poll timeout). Returns true on reply.
    bool oweRequest(std::string_view cmd, std::string* reply = nullptr) {
        const char* runtime = getenv("XDG_RUNTIME_DIR");
        if (!runtime || !*runtime)
            return false;
        const std::string path = std::string(runtime) + "/owe/owed.sock";
        sockaddr_un       addr{};
        if (path.size() >= sizeof(addr.sun_path))
            return false;
        const int fd = socket(AF_UNIX, SOCK_STREAM | SOCK_NONBLOCK | SOCK_CLOEXEC, 0);
        if (fd < 0)
            return false;
        addr.sun_family = AF_UNIX;
        std::memcpy(addr.sun_path, path.c_str(), path.size() + 1);
        if (connect(fd, reinterpret_cast<const sockaddr*>(&addr), sizeof(addr)) < 0 && errno != EINPROGRESS) {
            close(fd);
            return false;
        }
        pollfd pfd{fd, POLLOUT, 0};
        if (poll(&pfd, 1, 20) <= 0 || !(pfd.revents & POLLOUT)) {
            close(fd);
            return false;
        }
        int       err = 0;
        socklen_t len = sizeof(err);
        if (getsockopt(fd, SOL_SOCKET, SO_ERROR, &err, &len) < 0 || err != 0) {
            close(fd);
            return false;
        }
        const auto msg = std::format("{{\"cmd\":\"{}\"}}\n", cmd);
        if (send(fd, msg.data(), msg.size(), MSG_NOSIGNAL) != ssize_t(msg.size())) {
            close(fd);
            return false;
        }
        if (reply) {
            reply->clear();
            pfd.events = POLLIN;
            if (poll(&pfd, 1, 20) > 0 && (pfd.revents & POLLIN)) {
                std::array<char, 4096> buf{};
                const ssize_t          n = recv(fd, buf.data(), buf.size(), 0);
                if (n > 0)
                    reply->assign(buf.data(), size_t(n));
            }
        }
        close(fd);
        return true;
    }

    // While a film shader owns the backdrop, CBackdropPass covers Layer 0
    // (owe-background) opaquely. Pause owe-render so it does not decode 4K
    // video loops at 60 FPS and force full-screen Hyprland compositing behind
    // an opaque backdrop; resume only if we paused it when leaving a film.
    void syncOwe(bool active) {
        if (!g)
            return;
        if (!active) {
            if (g->owePausedByUs) {
                oweRequest("resume");
                g->owePausedByUs = false;
            }
            g->oweSettled = true;
            return;
        }
        std::string status;
        if (!oweRequest("status", &status) || status.empty())
            return;
        if (status.find("\"manual_pause\":false") != std::string::npos) {
            if (oweRequest("pause")) {
                g->owePausedByUs = true;
                g->oweSettled    = true;
            }
        } else if (status.find("\"manual_pause\":true") != std::string::npos) {
            // Respect an existing user pause without taking ownership of it.
            g->oweSettled = true;
        }
    }

    GLuint compileStage(GLenum stage, const std::string& source, std::string& log) {
        const GLuint shader = glCreateShader(stage);
        const char*  text   = source.c_str();
        glShaderSource(shader, 1, &text, nullptr);
        glCompileShader(shader);
        GLint ok = 0;
        glGetShaderiv(shader, GL_COMPILE_STATUS, &ok);
        if (!ok) {
            std::array<char, 2048> buffer{};
            glGetShaderInfoLog(shader, buffer.size(), nullptr, buffer.data());
            log = buffer.data();
            glDeleteShader(shader);
            return 0;
        }
        return shader;
    }

    void deleteProgram() {
        auto& gpu = g->gpu;
        for (const auto program : {gpu.backdrop.id, gpu.frame.id, gpu.frost.id})
            if (program)
                glDeleteProgram(program);
        for (const auto buffer : {gpu.vbo, gpu.windows})
            if (buffer)
                glDeleteBuffers(1, &buffer);
        if (gpu.vao)
            glDeleteVertexArrays(1, &gpu.vao);
        if (gpu.glyphs)
            glDeleteTextures(1, &gpu.glyphs);
        for (const auto& [id, coarse] : gpu.coarse)
            forget(coarse);
        gpu = {};
        // Hyprland blurs the glass itself again until a backdrop makes it.
        for (const auto& monitor : State::monitorState()->monitors())
            redraw(monitor);
    }

    // Compiles and links one of the programs from its fragment shader. A
    // failure is reported once and leaves `p` empty.
    bool link(SProgram& p, const std::string& fragment, const char* what) {
        std::string  log;
        const GLuint vert = compileStage(GL_VERTEX_SHADER, VERTEX, log);
        const GLuint frag = vert ? compileStage(GL_FRAGMENT_SHADER, fragment, log) : 0;
        if (!vert || !frag) {
            if (vert)
                glDeleteShader(vert);
            warn(std::format("{} does not compile: {}", what, log));
            return false;
        }
        p.id = glCreateProgram();
        glAttachShader(p.id, vert);
        glAttachShader(p.id, frag);
        glBindAttribLocation(p.id, 0, "pos");
        glLinkProgram(p.id);
        glDeleteShader(vert);
        glDeleteShader(frag);
        GLint ok = 0;
        glGetProgramiv(p.id, GL_LINK_STATUS, &ok);
        if (!ok) {
            warn(std::format("{} does not link", what));
            glDeleteProgram(p.id);
            p = {};
            return false;
        }
#define FIND(name) p.name = glGetUniformLocation(p.id, #name);
        UNIFORMS(FIND)
        if (const GLuint block = glGetUniformBlockIndex(p.id, "Windows"); block != GL_INVALID_INDEX)
            glUniformBlockBinding(p.id, block, 0);
        return true;
    }

    // Builds the film's programs once per theme read; called with the render
    // context current. A backdrop that does not compile leaves the plugin
    // idle until the theme is read again; a frame that does not compile
    // leaves the windows without one.
    bool program() {
        if (g->compiled == g->generation)
            return g->gpu.backdrop.id != 0;
        g->compiled = g->generation;
        deleteProgram();
        if (g->source.empty() || !link(g->gpu.backdrop, g->source + BACKDROP_MAIN, "the theme's backdrop.frag") || !link(g->gpu.frost, FROST, "the frost"))
            return false;
        if (g->framed)
            link(g->gpu.frame, g->source + FRAME_MAIN, "the theme's frame()");

        auto& gpu = g->gpu;
        {
            const SGuest guest;
            for (const auto* p : {&gpu.backdrop, &gpu.frame}) {
                if (!p->id)
                    continue;
                glUseProgram(p->id);
                glUniform1i(p->drawnWorld, 4);
                glUniform1i(p->glyphs, 5);
                glUniform1i(p->feed, 6);
                glUniform1i(p->wallpaper, 7);
                glUniform3fv(p->accent, 1, g->accent.data());
                glUniform3fv(p->background, 1, g->shades[0].value_or(std::array<float, 3>{}).data());
            }
            glUseProgram(gpu.frost.id);
            glUniform1i(gpu.frost.source, 4);
            glUniformMatrix3fv(gpu.frost.proj, 1, GL_TRUE, std::array<float, 9>{2, 0, -1, 0, 2, -1, 0, 0, 1}.data());
        }
        GLint vao = 0, buffer = 0;
        glGetIntegerv(GL_VERTEX_ARRAY_BINDING, &vao);
        glGetIntegerv(GL_ARRAY_BUFFER_BINDING, &buffer);
        // The unit square, as Hyprland's own quads are drawn.
        const std::array<float, 8> quad = {1, 0, 0, 0, 1, 1, 0, 1};
        glGenVertexArrays(1, &gpu.vao);
        glBindVertexArray(gpu.vao);
        glGenBuffers(1, &gpu.vbo);
        glBindBuffer(GL_ARRAY_BUFFER, gpu.vbo);
        glBufferData(GL_ARRAY_BUFFER, sizeof(quad), quad.data(), GL_STATIC_DRAW);
        glEnableVertexAttribArray(0);
        glVertexAttribPointer(0, 2, GL_FLOAT, GL_FALSE, 0, nullptr);
        glBindVertexArray(vao);
        glBindBuffer(GL_ARRAY_BUFFER, buffer);

        glGenBuffers(1, &gpu.windows);
        glGenTextures(1, &gpu.glyphs);
        return true;
    }

    float easeOut(float t) {
        return 1.F - std::pow(1.F - t, 3.F);
    }

    // Moves `m` to `at` as seen `now`: its velocity eases toward the move over
    // the time since it was last seen, and its lift toward `lifted`. Returns
    // whether it stopped this frame after moving. A first sighting, or one
    // after a long gap, starts still; a second reading in the same frame (a
    // window on two monitors) changes nothing.
    bool step(SMotion& m, const Vector2D& at, bool lifted, Clock::time_point now) {
        const double dt = seconds(now - m.seen);
        if (m.seen == Clock::time_point{} || dt > 0.25) {
            m = {.at = at, .lift = m.lift, .seen = now};
            return false;
        }
        if (dt < 0.001)
            return false;
        const bool   moving = at != m.at;
        const double k      = 1.0 - std::exp(-dt / VELOCITY_EASE);
        const auto   moved  = (at - m.at) / dt;
        m.velocity[0] += float((moved.x - m.velocity[0]) * k);
        m.velocity[1] += float((moved.y - m.velocity[1]) * k);
        if (!moving && std::hypot(m.velocity[0], m.velocity[1]) < 1.F)
            m.velocity = {};
        const float target = lifted ? 1.F : 0.F;
        m.lift += float((target - m.lift) * (1.0 - std::exp(-dt / (FOCUS_EASE / 3.0))));
        if (std::abs(target - m.lift) < 0.002F)
            m.lift = target;
        const bool landed = m.moving && !moving;
        m.moving          = moving;
        m.at              = at;
        m.seen            = now;
        return landed;
    }

    // Something happened at `at`: every film answers it its own way. The
    // monitor it happened on draws again now; its age rides the backdrop's
    // own frames after that.
    bool covered(PHLMONITOR monitor);

    // Whether the world moves on this monitor now: a theme with a backdrop,
    // animations on (Hyprland's animations:enabled is the one authority), the
    // session unlocked, and the monitor awake and not showing a fullscreen
    // window. Time stands still while it moves on no monitor.
    bool moves(const PHLMONITOR& monitor) {
        static auto ANIMATIONS = CConfigValue<Config::INTEGER>("animations:enabled");
        return g && !g->source.empty() && *ANIMATIONS && !g_pSessionLockManager->isSessionLocked() && monitor->m_enabled && monitor->m_dpmsStatus && !covered(monitor);
    }

    // Whether the world answers the desktop now, read at the moment it is
    // asked: the world moving on some monitor. Nothing is collected while it
    // does not.
    bool answering() {
        return g && std::ranges::any_of(State::monitorState()->monitors(), moves);
    }

    // Lets go of everything pending: impulses and the last voice reading.
    void letGo() {
        if (!g)
            return;
        if (!g->impulses.empty())
            g->impulseGeneration++;
        g->impulses.clear();
        g->voice = 0;
    }

    void addImpulse(const Vector2D& at, float strength, int kind, const PHLWINDOW& window) {
        if (!answering())
            return;
        const auto now = Clock::now();
        g->changed     = now;
        g->impulses.push_back(
            {.at = at, .start = now, .strength = strength, .kind = kind, .window = window ? window->metadata().stableID() : 0});
        if (g->impulses.size() > IMPULSES)
            g->impulses.pop_front();
        g->impulseGeneration++;
        if (const auto monitor = State::monitorState()->query().vec(at).run())
            g_pHyprRenderer->damageMonitor(monitor);
    }

    // A window's middle, where it is or where it is going, for the impulses it
    // makes; only for a window on a workspace being shown.
    void windowImpulse(const PHLWINDOW& w, Desktop::View::IGeometric::eGeometricValueType state, float strength, int kind) {
        if (!w || !w->m_workspace || !w->m_workspace->visible())
            return;
        addImpulse(w->position(state) + w->size(state) / 2.0, strength, kind, w);
    }

    bool isWindowFadeout(const SP<Desktop::IFadeout>& fadeout) {
        const auto plane = fadeout->plane();
        return plane == Desktop::FADEOUT_PLANE_WINDOW_TILED || plane == Desktop::FADEOUT_PLANE_WINDOW_FLOATING || plane == Desktop::FADEOUT_PLANE_WINDOW_OVER_FULLSCREEN;
    }

    // Hyprland emits window.close, then makes that window's fadeout in the
    // same call (Hyprland 0.57.0 src/desktop/view/window/Window.cpp:1623,
    // 1744), so the window fadeouts that appear after a close event belong to
    // the window it named. The radius is read here, once the fadeout exists, because in
    // between Hyprland may take the window out of fullscreen and apply its
    // rules again, as the fadeout's own copy sees. Run at each close event and
    // before reading a scene; forgets fadeouts Hyprland has let go.
    void claimFadeouts() {
        static auto ROUNDING = CConfigValue<Config::INTEGER>("decoration:rounding");
        const auto& fadeouts = Desktop::fadingOutState()->fadeouts();
        for (const auto& fadeout : fadeouts) {
            if (!isWindowFadeout(fadeout))
                continue;
            if (const auto [entry, fresh] = g->closed.try_emplace(fadeout.get(), SClosed{float(*ROUNDING)}); fresh && g->closing) {
                entry->second = {g->closing->presentation().rounding(), g->closing->metadata().stableID()};
                for (auto& [id, state] : g->monitors)
                    if (state.focusedWindow.lock() == g->closing)
                        state.focusFadeout = fadeout;
            }
        }
        g->closing.reset();
        std::erase_if(g->closed, [&](const auto& entry) { return std::ranges::none_of(fadeouts, [&](const auto& f) { return f.get() == entry.first; }); });
    }

    // Whether Hyprland, drawing window w with `drawn` in `ctx`, covers what is
    // under it opaque, its own pixels plus the frost under the rest. A film
    // session blends the frost in the window's own shader
    // (render:use_shader_blur_blend, which film.lua sets and the glass runs
    // in), where every pixel of a blurred surface comes out opaque, its colour
    // and alpha plus the frost under the rest, whatever its opacity or fade
    // (0.57.0 surface.frag, OpenGL.cpp:1488). What is left is whether
    // renderWindow draws w that way over all of its rect: blurred at all (not
    // in a snapshot, Renderer.cpp:663) with its plain blur (variant 0;
    // another may blur live or move on its own), not transformed, not
    // proportional, the client's visible region, if any, all of it, and a
    // surface smaller than its window not fading: renderWindow puts a frost of
    // its own under one, faded with the window (Renderer.cpp:740).
    bool wholeSurface(const PHLWINDOW& w) {
        const auto surface = w->wlSurface();
        return surface && surface->resource() &&
            (surface->m_visibleRegion.empty() || CRegion(CBox{{}, surface->resource()->m_current.bufferSize}).subtract(surface->m_visibleRegion).empty());
    }

    bool frostedSurface(const PHLWINDOW& w, const Render::SWindowRenderPresentation& drawn) {
        static auto BLEND        = CConfigValue<Config::INTEGER>("render:use_shader_blur_blend");
        static auto VARIANT      = CConfigValue<Config::INTEGER>("decoration:blur:variant");
        static auto PROPORTIONAL = CConfigValue<Config::INTEGER>("decoration:blur:proportional");
        const auto  surface      = w->wlSurface();
        const bool  small        = surface && surface->small() && !surface->m_fillIgnoreSmall;
        return *BLEND && *VARIANT == 0 && !*PROPORTIONAL && w->shouldBlur(drawn) && !w->effects().hasActiveTransformers() && wholeSurface(w) &&
            (!small || drawn.fadeAlpha >= 1.F);
    }

    bool frosted(Render::CRenderContext& ctx, const PHLWINDOW& w, const Render::SWindowRenderPresentation& drawn) {
        return !ctx.m_renderingSnapshot && frostedSurface(w, drawn);
    }

    bool solidOpaqueSurface(const PHLWINDOW& w, const Render::SWindowRenderPresentation& drawn) {
        return !w->shouldBlur(drawn) && !w->isFloating() && !w->effects().hasActiveTransformers() && wholeSurface(w) &&
            drawn.alpha >= 1.F && drawn.fadeAlpha >= 1.F;
    }

    bool solidOpaque(Render::CRenderContext& ctx, const PHLWINDOW& w, const Render::SWindowRenderPresentation& drawn) {
        return !ctx.m_renderingSnapshot && solidOpaqueSurface(w, drawn);
    }

    // Where renderWindow draws w on `monitor` with the presentation it draws
    // with (workspace slides and the floating offset included): its top left
    // and size, logical px.
    std::pair<Vector2D, Vector2D> drawnBox(const PHLWINDOW& w, const Render::SWindowRenderPresentation& drawn, const PHLMONITOR& monitor) {
        return {w->position(GEOMETRIC_CURRENT) + drawn.workspaceOffset + drawn.floatingOffset - monitor->m_position,
                w->size(GEOMETRIC_CURRENT)};
    }

    // The windows Hyprland draws on this monitor in this frame, and those
    // fading out after closing, where they are drawn, the first WINDOWS_MAX
    // of them; and where attention is: read into the monitor's pending
    // scene, whose storage every frame reuses.
    void readScene(PHLMONITOR monitor, SMonitor& state) {
        const auto now   = Clock::now();
        SScene&    scene = state.pending;
        scene.shapes.clear();
        scene.focusedIndex = -1;
        const auto focused = Desktop::focusState()->window();
        PHLWINDOW  focusedHere;
        // Each shape's place in the order Hyprland draws it, lowest first
        // (Hyprland 0.57.0 src/render/Renderer.cpp:354-575, 1294-1330): the
        // normal workspace, then each special one in workspace-list order,
        // then pinned windows. Within a workspace: its tiled windows (the
        // focused one last), its tiled fadeouts, its floating windows, its
        // floating fadeouts; and with a fullscreen window, after those the
        // fullscreen window, the windows allowed over it, and the fadeouts
        // over it.
        enum ePass : int { TILED, TILED_FADEOUTS, FLOATING, FLOATING_FADEOUTS, FULLSCREEN, OVER_FULLSCREEN, OVER_FULLSCREEN_FADEOUTS };
        static std::vector<double> stacking;
        static std::vector<size_t> rank;
        stacking.clear();
        const auto          drawOrder = [](const PHLWORKSPACE& workspace, int pass, double order) {
            int place = 0;
            if (workspace && workspace->type() == Workspace::eWorkspaceType::SPECIAL) {
                place = 1;
                for (const auto& other : State::Workspace::state()->workspaces()) {
                    if (other.lock() == workspace)
                        break;
                    place++;
                }
            }
            return place * 1e7 + pass * 1e6 + order;
        };
        double              order = 0;

        for (const auto& w : Desktop::windowState()->windows()) {
            order++;
            if (scene.shapes.size() == WINDOWS_MAX)
                break;
            if (!w->mapped() || w->isHidden() || !w->m_workspace || !g_pHyprRenderer->shouldRenderWindow(w, monitor))
                continue;
            // Where and how faded renderWindow draws it, from the presentation
            // it draws with, so the shape moves and fades with the window
            // through workspace slides, closing, fullscreen and layout changes.
            const auto drawn = w->presentation().renderPresentation();
            if (!drawn.alphaVisible)
                continue;
            // Its pass, as Hyprland chooses it; a floating window fading out
            // under a fullscreen one is drawn in none (pinned windows are
            // drawn in their own pass, whatever is fullscreen).
            const bool pinned     = (w->m_state & Desktop::View::WINDOW_STATE_PINNED) && w->isFloating();
            int        pass       = w->isFloating() ? FLOATING : TILED;
            const bool fullscreen = !pinned && Fullscreen::controller()->hasFullscreen(w->m_workspace);
            if (fullscreen && Fullscreen::controller()->isFullscreen(w))
                pass = FULLSCREEN;
            else if (fullscreen && w->isFloating()) {
                if (!w->shouldRenderOverFullscreen())
                    continue;
                pass = OVER_FULLSCREEN;
            }
            const auto [position, size] = drawnBox(w, drawn, monitor);
            if (w == focused) {
                scene.focusedIndex = scene.shapes.size();
                focusedHere        = w;
            }
            auto& motion = g->motion[w->metadata().stableID()];
            if (step(motion, position + monitor->m_position, w == focused, now))
                addImpulse(position + monitor->m_position + size / 2.0, std::clamp(float(std::hypot(motion.velocity[0], motion.velocity[1]) / 3000.0), 0.25F, 1.F),
                           IMPULSE_LAND, w);
            scene.shapes.push_back({{float(position.x), float(position.y), float(size.x), float(size.y)}, drawn.fadeAlpha, w->presentation().rounding(), motion.velocity,
                                    motion.lift, 0.F, w->metadata().stableID()});
            if (pinned) {
                stacking.push_back(1e9 + order);
                continue;
            }
            stacking.push_back(drawOrder(w->m_workspace, pass, order + (pass == TILED && w == focused ? 1e5 : 0)));
        }

        // Closed windows fading out, on the workspaces Hyprland draws them on:
        // the active one and every special workspace still visible, even one
        // being dismissed (Hyprland 0.57.0 src/render/Renderer.cpp:1300, 3598).
        claimFadeouts();
        for (const auto& fadeout : Desktop::fadingOutState()->fadeouts()) {
            const auto workspace = fadeout->workspace().lock();
            if (scene.shapes.size() == WINDOWS_MAX)
                break;
            if (fadeout->monitor() != monitor || !isWindowFadeout(fadeout) ||
                (workspace && workspace != monitor->m_activeWorkspace && !(workspace->type() == Workspace::eWorkspaceType::SPECIAL && workspace->m_alpha->value() > 0.F)))
                continue;
            const auto position = fadeout->position(GEOMETRIC_CURRENT) - monitor->m_position;
            const auto size     = fadeout->size(GEOMETRIC_CURRENT);
            if (!focusedHere && fadeout == state.focusFadeout.lock())
                scene.focusedIndex = scene.shapes.size();
            const auto window = g->closed[fadeout.get()];
            scene.shapes.push_back({{float(position.x), float(position.y), float(size.x), float(size.y)}, fadeout->alpha(), window.rounding, {}, 0, 0, window.id});
            const auto plane = fadeout->plane();
            stacking.push_back(drawOrder(workspace,
                                         plane == Desktop::FADEOUT_PLANE_WINDOW_TILED            ? TILED_FADEOUTS :
                                             plane == Desktop::FADEOUT_PLANE_WINDOW_FLOATING ? FLOATING_FADEOUTS :
                                                                                               OVER_FULLSCREEN_FADEOUTS,
                                         fadeout->zIndex()));
        }
        // Depth, 0 on top.
        rank.resize(stacking.size());
        std::iota(rank.begin(), rank.end(), 0);
        std::ranges::sort(rank, {}, [&](size_t k) { return stacking[k]; });
        for (size_t k = 0; k < rank.size(); k++)
            scene.shapes[rank[k]].depth = float(rank.size() - 1 - k);

        if (focusedHere || scene.focusedIndex < 0)
            state.focusFadeout.reset(); // a new focus, or the fadeout is over
        const uint64_t source = scene.focusedIndex >= 0 ? scene.shapes[scene.focusedIndex].id : 0;
        state.focusedWindow   = focusedHere;

        const Rect middle = {float(monitor->m_size.x * 0.3), float(monitor->m_size.y * 0.3), float(monitor->m_size.x * 0.4), float(monitor->m_size.y * 0.4)};
        const Rect target = scene.focusedIndex < 0 ? middle : scene.shapes[scene.focusedIndex].rect;

        // Focus moving to another window eases across; a focused window that
        // moves is followed exactly. Its presence is the window's own opacity,
        // fading with it after it closes; with nothing focused here (focus on
        // another screen, or the last window gone) it eases away.
        if (!state.seen) {
            state.seen       = true;
            state.focusFrom  = target;
            state.focusMoved = now - std::chrono::seconds(1);
        } else if (source != state.source) {
            state.focusFrom  = state.drawn.focus;
            state.alphaFrom  = state.drawn.focusAlpha;
            state.focusMoved = now;
        }
        state.source = source;

        const float k = easeOut(std::min(1.F, float(seconds(now - state.focusMoved) / FOCUS_EASE)));
        for (size_t i = 0; i < 4; i++)
            scene.focus[i] = state.focusFrom[i] + (target[i] - state.focusFrom[i]) * k;
        scene.focusAlpha = scene.focusedIndex >= 0 ? scene.shapes[scene.focusedIndex].alpha : state.alphaFrom * (1.F - k);
        const auto& area = monitor->m_reservedArea;
        scene.reserved   = {float(area.top()), float(area.right()), float(area.bottom()), float(area.left())};
    }

    // The impulse ring as it stands, after letting go of impulses that have
    // run out, voice, the agents' text and the world's clock.
    SAnswer readAnswer() {
        const auto now = Clock::now();
        while (!g->impulses.empty() && seconds(now - g->impulses.front().start) > IMPULSE_LIFE) {
            g->impulses.pop_front();
            g->impulseGeneration++;
        }
        // A window not drawn for ten seconds is closed or out of sight; it
        // starts still if it comes back.
        std::erase_if(g->motion, [&](const auto& entry) { return now - entry.second.seen > std::chrono::seconds(10); });
        if (!answering())
            letGo();
        const float voice = now - g->voiceReceived <= VOICE_STALE ? g->voice : 0.F;
        return {g->impulseGeneration, voice, g->agents, float(g->time)};
    }

    bool covered(PHLMONITOR monitor) {
        return Fullscreen::controller()->getFullscreenModes(monitor).internal == Fullscreen::FSMODE_FULLSCREEN;
    }

    bool hasFrostedWindow(const PHLMONITOR& monitor) {
        for (const auto& w : Desktop::windowState()->windows()) {
            if (!w->mapped() || w->isHidden() || !w->m_workspace || !g_pHyprRenderer->shouldRenderWindow(w, monitor))
                continue;
            const auto drawn = w->presentation().renderPresentation();
            if (drawn.alphaVisible && w->shouldBlur(drawn))
                return true;
        }
        return false;
    }

    // Whether an ambient rest tick should also refresh the frosted glass cache
    // (1 Hz when frosted windows are visible, so heavily blurred glass glides
    // smoothly without re-compositing every window interior on every tick).
    bool ambientTickFull(const PHLMONITOR& monitor, Clock::time_point now) {
        if (!g || g->glass >= 1.F)
            return false;
        const auto& state = g->monitors[monitor->m_id];
        if (state.lastFrost != Clock::time_point{} && now - state.lastFrost < FROST_REST_INTERVAL)
            return false;
        return hasFrostedWindow(monitor);
    }

    // Asks Hyprland to draw the monitor again in this frame. A full redraw
    // (scene change, interaction, or periodic ambient frost refresh) damages
    // the monitor and queues a frost refresh on frosted films. An ambient
    // exposed-only tick (`full == false`) damages only the exposed backdrop
    // strips and window frame rims outside tiled window interiors, keeping
    // stars, motes, and aurora rims continuously animated while skipping
    // redundant full-window re-compositing.
    void redraw(PHLMONITOR monitor, bool full) {
        const bool glass = !g || g->glass < 1.F;
        if (full) {
            g_pHyprRenderer->damageMonitor(monitor);
            if (glass) {
                monitor->m_blurFBDirty        = true;
                monitor->m_blurFBShouldRender = true;
            }
            if (g) {
                auto& state     = g->monitors[monitor->m_id];
                state.stale     = true;
                state.lastFrost = Clock::now();
            }
            return;
        }
        CRegion exposed(CBox{monitor->m_position, monitor->m_size});
        for (const auto& w : Desktop::windowState()->windows()) {
            if (!w->mapped() || w->isHidden() || w->isFloating() || !w->m_workspace || !g_pHyprRenderer->shouldRenderWindow(w, monitor))
                continue;
            const auto drawn = w->presentation().renderPresentation();
            // Subtract both frosted glass windows (whose opacity is 0.999 so
            // Hyprland runs the blur shader, yet CGlassPass makes their
            // interior opaque) and solid opaque windows.
            const bool covers = drawn.alphaVisible && drawn.fadeAlpha >= 1.F && (frostedSurface(w, drawn) || solidOpaqueSurface(w, drawn));
            if (!covers)
                continue;
            const auto [pos, size] = drawnBox(w, drawn, monitor);
            const CBox interior    = CBox{monitor->m_position + pos, size}.expand(-w->presentation().rounding() - 3.0);
            if (interior.w > 0 && interior.h > 0)
                exposed.subtract(interior);
        }
        if (!exposed.empty())
            g_pHyprRenderer->damageRegion(exposed);
    }

    // How wide Hyprland's blur of `size` and `passes` spreads a point: a
    // Gaussian's sigma in the screen's pixels (play/scene.js's frostWidth(),
    // which says how it was found).
    double frostWidth(int64_t size, int64_t passes) {
        return passes > 0 ? std::exp2(double(std::min<int64_t>(passes, 8))) * (0.66 * std::max<int64_t>(size, 0) + 0.2) : 0;
    }

    // The level of Hyprland's blur texture the glass reads the frost at, the
    // same on every monitor (Hyprland's blur is as wide in each one's
    // pixels): the world is drawn at its size, at most a quarter of the
    // screen's, so the frost is at least two of its texels wide. The deep
    // frost, twice as wide, is read at the level below it.
    int frostLevel() {
        static auto SIZE   = CConfigValue<Config::INTEGER>("decoration:blur:size");
        static auto PASSES = CConfigValue<Config::INTEGER>("decoration:blur:passes");
        return std::clamp(int(std::floor(std::log2(std::max(frostWidth(*SIZE, *PASSES) / 2, 1.0)))), 1, 2);
    }

    // The frosts for `sigma` screen pixels over `pixels`, worked out as
    // play/scene.js's frost() works them: each halves the world to its own
    // size and on while that leaves room, a Gaussian takes the rest, and it
    // is doubled back; the deep one goes first, so the other finds the first
    // halving made.
    SFrostPlan frostPlan(double sigma, const Vector2D& pixels) {
        SFrostPlan plan;
        plan.read        = frostLevel();
        const auto halve = [](std::array<int, 2> size, int by) { return std::array{(size[0] + (1 << by) - 1) >> by, (size[1] + (1 << by) - 1) >> by}; };
        const auto texel = [&](std::array<int, 2> size) { return pixels.x / size[0]; };
        auto&      sizes = plan.sizes;
        sizes.push_back(halve({int(pixels.x), int(pixels.y)}, plan.read));
        // A frost `width` wide into `out`, read `first` halvings below the world.
        struct STier {
            int   out, first, depth;
            float g;
        };
        const auto tier = [&](int out, double width, int first) {
            while (int(sizes.size()) <= first)
                sizes.push_back(halve(sizes.back(), 1));
            double spent = texel(sizes[0]) * texel(sizes[0]) / 12 + texel(sizes[first]) * texel(sizes[first]) / 3;
            for (int k = 0; k < first; k++)
                spent += 1.75 * texel(sizes[k]) * texel(sizes[k]);
            int depth = first;
            for (;;) {
                const auto next = halve(sizes[depth], 1);
                const auto cost = 1.75 * texel(sizes[depth]) * texel(sizes[depth]) + 0.6875 * texel(next) * texel(next);
                if (std::min(next[0], next[1]) < 2 || spent + cost > width * width)
                    break;
                if (int(sizes.size()) == depth + 1)
                    sizes.push_back(next);
                depth++;
                spent += cost;
            }
            return STier{out, first, depth, float(std::max(std::sqrt(std::max(width * width - spent, 0.0)) / texel(sizes[depth]), 0.25))};
        };
        const std::array tiers{tier(DEEP, 2 * sigma, 1), tier(READ, sigma, 0)};
        // Levels 1 to `halved` hold the world halved; a Gaussian or a
        // doubling over a level leaves it holding a frost instead.
        std::vector<int> temps(sizes.size(), -1);
        int              halved = 0;
        for (const auto& [out, first, depth, g] : tiers) {
            for (int k = halved + 1; k <= depth; k++)
                plan.steps.push_back({.kernel = 0, .from = k - 1, .to = k});
            halved = std::max(halved, depth);
            if (temps[depth] < 0) {
                const auto size = sizes[depth];
                temps[depth]    = sizes.size();
                sizes.push_back(size);
            }
            plan.steps.push_back({.kernel = 1, .from = depth, .to = temps[depth], .sigma = g, .along = {1, 0}});
            plan.steps.push_back({.kernel = 1, .from = temps[depth], .to = depth == first ? out : depth, .sigma = g, .along = {0, 1}});
            for (int k = depth; k > first; k--)
                plan.steps.push_back({.kernel = 2, .from = k, .to = k == first + 1 ? out : k - 1});
            if (depth > first)
                halved = std::min(halved, first);
        }
        return plan;
    }

    // The monitor's frost planned again as Hyprland's blur is set (film.lua
    // sets its size from the film's frost), only when that or the monitor's
    // size changed; whether it did. New sizes let go of the old levels.
    bool replan(SCoarse& coarse, const PHLMONITOR& monitor) {
        static auto SIZE   = CConfigValue<Config::INTEGER>("decoration:blur:size");
        static auto PASSES = CConfigValue<Config::INTEGER>("decoration:blur:passes");
        const std::pair planned{frostWidth(*SIZE, *PASSES), monitor->m_transformedSize};
        if (coarse.planned == planned)
            return false;
        auto plan = frostPlan(planned.first, planned.second);
        if (plan.sizes != coarse.plan.sizes)
            forgetLevels(coarse);
        coarse.plan    = std::move(plan);
        coarse.planned = planned;
        return true;
    }

    // Fills the texture bound on the active unit from `data`, with the
    // unpack state set plainly and put back after, since Hyprland's own
    // uploads rely on what they set.
    void upload(GLint format, GLsizei width, GLsizei height, GLenum layout, GLenum type, const void* data, GLint filter) {
        GLint unpackBuffer = 0, rowLength = 0, skipRows = 0, skipPixels = 0, alignment = 0;
        glGetIntegerv(GL_PIXEL_UNPACK_BUFFER_BINDING, &unpackBuffer);
        glGetIntegerv(GL_UNPACK_ROW_LENGTH, &rowLength);
        glGetIntegerv(GL_UNPACK_SKIP_ROWS, &skipRows);
        glGetIntegerv(GL_UNPACK_SKIP_PIXELS, &skipPixels);
        glGetIntegerv(GL_UNPACK_ALIGNMENT, &alignment);
        glBindBuffer(GL_PIXEL_UNPACK_BUFFER, 0);
        glPixelStorei(GL_UNPACK_ROW_LENGTH, 0);
        glPixelStorei(GL_UNPACK_SKIP_ROWS, 0);
        glPixelStorei(GL_UNPACK_SKIP_PIXELS, 0);
        glPixelStorei(GL_UNPACK_ALIGNMENT, 1);

        glTexImage2D(GL_TEXTURE_2D, 0, format, width, height, 0, layout, type, data);
        glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, filter);
        glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, filter);
        glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE);
        glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);

        glBindBuffer(GL_PIXEL_UNPACK_BUFFER, unpackBuffer);
        glPixelStorei(GL_UNPACK_ROW_LENGTH, rowLength);
        glPixelStorei(GL_UNPACK_SKIP_ROWS, skipRows);
        glPixelStorei(GL_UNPACK_SKIP_PIXELS, skipPixels);
        glPixelStorei(GL_UNPACK_ALIGNMENT, alignment);
    }

    // What every draw of this frame reads alike: the windows' block (0,
    // bound; contract.glsl's Windows, a shape a window) and the impulses,
    // kept by the film's programs, aged by the monotonic clock (not `time`,
    // which wraps), each naming its window by its place in `shapes`. Each is
    // uploaded only when it differs from what GL holds: at rest, neither.
    void uploadShapes(const PHLMONITOR& monitor, const std::vector<SShape>& shapes) {
        const auto       size = monitor->m_size;
        const auto       now  = Clock::now();
        SWindowsBlock    block;
        SImpulseUniforms u;
        const auto tile = [](double v, double across) { return int(std::clamp(std::floor(v / across * 32), 0.0, 31.0)); };
        for (size_t i = 0; i < shapes.size(); i++) {
            const auto& s  = shapes[i];
            const auto  at = block.shapes.begin() + i * 12;
            std::ranges::copy(std::array{s.rect[0], s.rect[1], s.rect[2], s.rect[3], s.alpha, s.rounding, s.lift, s.depth, s.velocity[0], s.velocity[1]}, at);
            const float r = g->reach + 0.3F * std::hypot(s.velocity[0], s.velocity[1]);
            for (int y = tile(s.rect[1] - r, size.y); i < 32 && y <= tile(s.rect[1] + s.rect[3] + r, size.y); y++)
                for (int x = tile(s.rect[0] - r, size.x); x <= tile(s.rect[0] + s.rect[2] + r, size.x); x++)
                    block.tiles[y * 32 + x] |= 1U << i;
        }
        auto& [impulses, kinds, windows, count] = u;
        for (const auto& e : g->impulses) {
            const auto  found = e.window ? std::ranges::find(shapes, e.window, &SShape::id) : shapes.end();
            const int   i     = found == shapes.end() ? -1 : int(found - shapes.begin());
            const float age   = std::chrono::duration<float>(now - e.start).count();
            const auto  at    = e.at - monitor->m_position;
            std::ranges::copy(std::array{float(at.x), float(at.y), age, e.strength}, impulses.begin() + 4 * count);
            kinds[count]     = e.kind;
            windows[count++] = i;
            if (i < 0 || age > 1.F)
                continue;
            float*      flare = &block.shapes[i * 12 + 10];
            const float rise  = std::clamp(age / 0.12F, 0.F, 1.F);
            if (e.kind == IMPULSE_LAND)
                flare[1] += e.strength * std::exp(-age * 4.F);
            else if (e.kind != IMPULSE_CLOSE)
                flare[0] += 0.6F * rise * rise * (3.F - 2.F * rise) * std::exp(-age * 3.5F) * (e.kind == IMPULSE_OPEN ? 1.F : e.strength);
        }
        auto& gpu = g->gpu;
        // A new buffer when it changed, not a write into the one the last
        // frame's draws may still be reading: no wait on the GPU.
        if (!gpu.windowsUploaded || std::memcmp(&*gpu.windowsUploaded, &block, sizeof(block)) != 0) {
            glBufferData(GL_UNIFORM_BUFFER, sizeof(block), &block, GL_STREAM_DRAW);
            gpu.windowsUploaded = block;
        }
        if (gpu.impulsesUploaded && std::memcmp(&*gpu.impulsesUploaded, &u, sizeof(u)) == 0)
            return;
        gpu.impulsesUploaded = u;
        for (const auto* p : {&gpu.backdrop, &gpu.frame}) {
            if (!p->id)
                continue;
            glUseProgram(p->id);
            glUniform4fv(p->impulses, IMPULSES, impulses.data());
            glUniform1iv(p->impulseKinds, IMPULSES, kinds.data());
            glUniform1iv(p->impulseWindows, IMPULSES, windows.data());
            glUniform1i(p->impulseCount, count);
        }
    }

    // A voice reading: the loudness now (whether speech is on, which the
    // feed also sends, no film answers).
    void onVoice(const uint8_t* data) {
        float level = 0;
        std::memcpy(&level, data, 4);
        if (!std::isfinite(level))
            return;
        g->voice         = answering() ? std::clamp(level, 0.F, 1.F) : 0.F;
        g->voiceReceived = Clock::now();
    }

    // Puts `count` characters in the text read (the next going at `pos`),
    // counted as a change only when it is one.
    void setText(const uint8_t* ring, uint32_t count, uint32_t pos) {
        if (count == g->feedCount && pos == g->feedPos && std::equal(ring, ring + FEED_RING, g->feedRing.begin()))
            return;
        std::copy(ring, ring + FEED_RING, g->feedRing.begin());
        g->feedCount = count;
        g->feedPos   = pos;
        g->feedChanges++;
    }

    // The text read is the theme's own words again.
    void ownWords() {
        g->agents = false;
        setText(g->own.data(), g->ownCount, g->ownCount % FEED_RING);
    }

    // What the feed says now, as the world hears it: voice until it is
    // VOICE_STALE old, and the agents' text until the feed is FEED_STALE
    // quiet, the theme's own words once it is. When that changes every
    // monitor is asked for a frame and draws its world again (onPre(), the
    // answer changed), so voice answers and the agents' text leaves the
    // screen at once, animations or not; the timer waits for the next end.
    void heard() {
        const auto now   = Clock::now();
        const bool voice = g->voice > 0 && now - g->voiceReceived <= VOICE_STALE;
        if (g->agents && now - g->feedReceived > FEED_STALE)
            ownWords();
        const std::pair<float, bool> heard{voice ? g->voice : 0.F, g->agents};
        if (heard != g->heard) {
            g->changed = now;
            for (const auto& monitor : State::monitorState()->monitors())
                g_pHyprRenderer->damageMonitor(monitor);
        }
        g->heard  = heard;
        auto ends = Clock::time_point::max();
        if (voice)
            ends = g->voiceReceived + VOICE_STALE;
        if (g->agents)
            ends = std::min(ends, g->feedReceived + FEED_STALE);
        // Each end is still to come (`voice`, and the staleness just
        // checked), so the wait is at least a millisecond; 0 disarms.
        const auto ms = ends == Clock::time_point::max() ? 0 : std::chrono::ceil<std::chrono::milliseconds>(ends - now).count() + 1;
        wl_event_source_timer_update(g->stale, int(ms));
    }

    int onStale(void*) {
        if (g)
            heard();
        return 0;
    }

    // Takes the newest valid snapshot waiting on the feed socket, at most
    // FEED_BUDGET datagrams a wakeup, never waiting: a truncated, oversized or
    // malformed one is dropped, and any valid one, a repeat too, says the
    // feed is alive.
    int onFeed(int fd, uint32_t, void*) {
        if (!g)
            return 0;
        std::array<uint8_t, FEED_HEADER + FEED_RING> buffer;
        for (int i = 0; i < FEED_BUDGET; i++) {
            const ssize_t length = recv(fd, buffer.data(), buffer.size(), MSG_DONTWAIT | MSG_TRUNC);
            if (length < 0)
                break;
            if (size_t(length) == VOICE_SIZE && std::memcmp(buffer.data(), "CVO1", 4) == 0) {
                onVoice(buffer.data() + 4);
                continue;
            }
            if (size_t(length) != buffer.size() || std::memcmp(buffer.data(), "CFD1", 4) != 0)
                continue;
            uint32_t count = 0, pos = 0;
            std::memcpy(&count, buffer.data() + 12, 4);
            std::memcpy(&pos, buffer.data() + 16, 4);
            if (count > FEED_RING || pos >= FEED_RING)
                continue;
            // Every valid snapshot is the feed's whole state: a restarted feed
            // repeats generations, so only the content says whether it
            // changed. An empty one (no agent running) gives the text back to
            // the theme.
            g->feedReceived = Clock::now();
            if (count == 0) {
                ownWords();
                continue;
            }
            g->agents = true;
            setText(buffer.data() + FEED_HEADER, count, pos);
        }
        heard();
        return 0;
    }

    // The socket the feed sends to, private to the user; without a runtime
    // directory or a socket there is simply no text. One Hyprland at a time
    // owns its path, the one holding feed.lock for as long as it runs: it
    // alone replaces a stale socket and removes it at exit, so a second
    // Hyprland in the session (a nested test) neither takes the feed nor
    // deletes the first one's socket.
    void openFeed() {
        const char* runtime = getenv("XDG_RUNTIME_DIR");
        if (!runtime || !*runtime)
            return;
        const std::string dir = std::string(runtime) + "/omarchy-cinema";
        mkdir(dir.c_str(), 0700);
        const int lock = open((dir + "/feed.lock").c_str(), O_RDWR | O_CREAT | O_CLOEXEC, 0600);
        if (lock < 0)
            return;
        if (flock(lock, LOCK_EX | LOCK_NB) != 0) {
            close(lock);
            return;
        }
        g->feedLock = lock;
        sockaddr_un address{};
        address.sun_family = AF_UNIX;
        const auto path    = dir + "/feed.sock";
        if (path.size() >= sizeof(address.sun_path))
            return;
        std::memcpy(address.sun_path, path.c_str(), path.size() + 1);
        const int fd = socket(AF_UNIX, SOCK_DGRAM | SOCK_NONBLOCK | SOCK_CLOEXEC, 0);
        if (fd < 0)
            return;
        unlink(path.c_str());
        if (bind(fd, reinterpret_cast<sockaddr*>(&address), sizeof(address)) != 0) {
            close(fd);
            return;
        }
        chmod(path.c_str(), 0600);
        g->feedFd     = fd;
        g->feedPath   = path;
        g->feedSource = wl_event_loop_add_fd(g_pCompositor->m_wlEventLoop, fd, WL_EVENT_READABLE, onFeed, nullptr);
        g->stale      = wl_event_loop_add_timer(g_pCompositor->m_wlEventLoop, onStale, nullptr);
    }

    void closeFeed() {
        for (const auto source : {g->feedSource, g->stale})
            if (source)
                wl_event_source_remove(source);
        if (g->feedFd >= 0) {
            close(g->feedFd);
            unlink(g->feedPath.c_str());
        }
        if (g->feedLock >= 0)
            close(g->feedLock);
    }

    // The glass (SPEC.md, "Glass"): Hyprland's own surface shader from this
    // build, with cinemaGlass() after the window's pixel is read (blur
    // variant only) and cinemaHold() where the frost is composited. Hyprland
    // reads shaders from a directory before its built-in ones, so it is
    // written to one of the plugin's and loaded with reloadShaders.
    std::string glassShaderSource(std::string& vertex) {
        const auto glass = g->glass;
        if (g->source.empty() || glass >= 1.F || !g->shades[0])
            return "";
        const auto found = std::ranges::find(SHADERS, std::string_view{"surface.frag"}, [](const auto& pair) { return pair.first; });
        if (found == SHADERS.end())
            return "";
        std::string source{found->second};
        const std::string output = "layout(location = 0) out vec4 fragColor;";
        const std::string read   = "#if USE_DISCARD && !USE_BLUR";
        const std::string frost  = "pixColor += blurredPixColor * pixBlurBgAlpha;";
        const auto        at     = source.find(output);
        if (at == std::string::npos || source.find(output, at + 1) != std::string::npos || source.find(read) == std::string::npos ||
            source.find(frost) == std::string::npos) {
            HyprlandAPI::addNotification(g->handle, "[backdrop] this Hyprland's window shader has changed shape; windows stay solid", CHyprColor{1.0, 0.6, 0.2, 1.0}, 10000);
            return "";
        }
        const auto vec3   = [](const std::array<float, 3>& c) { return std::format("vec3({:.6f}, {:.6f}, {:.6f})", c[0], c[1], c[2]); };
        const auto toLin  = [](float v) { return v <= 0.04045F ? v / 12.92F : std::pow((v + 0.055F) / 1.055F, 2.4F); };
        const auto lumaOf = [&](const std::array<float, 3>& c) { return 0.2126F * toLin(c[0]) + 0.7152F * toLin(c[1]) + 0.0722F * toLin(c[2]); };
        const auto toSrgb = [](float l) { return l <= 0.0031308F ? l * 12.92F : 1.055F * std::pow(l, 1.0F / 2.4F) - 0.055F; };
        const float mLum  = lumaOf(g->muted);
        const float bLum  = lumaOf(*g->shades[0]);
        const float side  = mLum > bLum ? 1.0F : (mLum < bLum ? -1.0F : 0.0F);
        const float limit = side > 0.0F ? (mLum + 0.05F) / 4.5F - 0.05F : 4.5F * (mLum + 0.05F) - 0.05F;
        const float grey  = toSrgb(std::max(limit, 0.0F));
        std::string keys;
        for (const auto& c : g->shades)
            keys += (keys.empty() ? "" : ", ") + vec3(c.value_or(*g->shades[0]));
        const int level = frostLevel();
        const auto texVertex = std::ranges::find(SHADERS, std::string_view{"tex300.vert"}, [](const auto& pair) { return pair.first; });
        const std::string entry = "void main() {";
        if (texVertex != SHADERS.end()) {
            vertex = texVertex->second;
            if (const auto pos = vertex.find(entry); pos != std::string::npos)
                vertex.replace(pos, entry.size(), std::format(R"(uniform sampler2D blurredBG;
flat out highp vec4 cinemaFrostSizes;
void main() {{
    ivec2 cinemaBase = textureSize(blurredBG, 0);
    cinemaFrostSizes = vec4(max(cinemaBase >> {}, ivec2(1)), max(cinemaBase >> {}, ivec2(1)));)", level, level + 1));
            else
                vertex.clear();
        }
        source.insert(at, std::format(R"(// omarchy-cinema glass: see the backdrop plugin.
const vec3  CINEMA_BACKGROUNDS[{}] = vec3[]({});
const float CINEMA_GLASS = {:.4f};
const int   CINEMA_FROST_LEVEL = {}, CINEMA_FROST_DEEP_LEVEL = {};
const vec3  CINEMA_BACKGROUND = {}, CINEMA_MUTED = {};
#define CINEMA_GREY {:.6f}
const float CINEMA_SIDE = {:.1f}, CINEMA_LIMIT = {:.6f};
)",
                                      SHADES.size(), keys, glass, level, level + 1, vec3(*g->shades[0]), vec3(g->muted), grey, side, limit) +
                              (vertex.empty() ? "" : "#define CINEMA_VERTEX_FROST\n") + DITHER + GLASS);
        source.insert(source.find(read), "float cinemaOwn = pixColor.a, cinemaCard = 1.0;\n#if USE_BLUR\n    int cinemaLayer;\n#if USE_DISCARD\n    if (discardAlpha) cinemaCard = smoothstep(discardAlphaValue, 0.95, cinemaOwn);\n#endif\n    pixColor = mix(pixColor, cinemaGlass(pixColor, cinemaLayer), cinemaCard);\n#endif\n\n");
        source = std::regex_replace(source, std::regex(R"(\w+\.a <= discardAlphaValue)"), "cinemaOwn <= discardAlphaValue");
        // The frost is held where Hyprland composites it, for the window's
        // pixel and, when it mirrors, the mirror's.
        static const std::regex COMPOSITE(R"((pixColor|mirrorColor) \+= (blurred\w+) \* (\w+);)");
        source = std::regex_replace(source, COMPOSITE, "$1 = cinemaComposite($1, blurUV, $3 * cinemaCard, cinemaLayer);");
        return source;
    }

    std::string glassDir() {
        const char* runtime = getenv("XDG_RUNTIME_DIR");
        return std::string(runtime && *runtime ? runtime : "/tmp") + "/omarchy-cinema/shaders";
    }

    bool glassAttached() {
        return g && !g->glassShader.empty() && g_pHyprOpenGL && g->glassShaders.lock() == g_pHyprOpenGL->m_shaders;
    }

    void clearGlassFiles() {
        std::error_code ec;
        std::filesystem::remove(glassDir() + "/surface.frag", ec);
        std::filesystem::remove(glassDir() + "/tex300.vert", ec);
    }

    // Loads the glass shader the theme asks for, or Hyprland's own, when that
    // changed or Hyprland replaced its prepared shader bundle (reloadshaders).
    void applyGlass() {
        std::string vertex;
        const auto  wanted  = glassShaderSource(vertex);
        const bool  matched = g_pHyprOpenGL && g->glassShaders.lock() == g_pHyprOpenGL->m_shaders;
        if (wanted == g->glassShader && vertex == g->glassVertex && (wanted.empty() || matched))
            return;
        if (wanted.empty()) {
            clearGlassFiles();
            for (auto& [id, coarse] : g->gpu.coarse)
                unfrost(coarse);
        } else {
            std::filesystem::create_directories(glassDir());
            std::error_code ec;
            if (!vertex.empty())
                std::ofstream(glassDir() + "/tex300.vert") << vertex;
            else
                std::filesystem::remove(glassDir() + "/tex300.vert", ec);
            std::ofstream(glassDir() + "/surface.frag") << wanted;
        }
        clearProgram();
        if (g_pHyprRenderer->reloadShaders(wanted.empty() ? "" : glassDir())) {
            g->glassShader = wanted;
            g->glassVertex = vertex;
            if (wanted.empty() || !g_pHyprOpenGL)
                g->glassShaders.reset();
            else
                g->glassShaders = g_pHyprOpenGL->m_shaders;
        }
    }

    // Everything else the contract gives a film (uploadShapes()), for program
    // `p`, drawing `area` (logical px) placed by `proj` on `monitor`, at the
    // screen's size. The textures are on units 4 to 7: the coarse world, the
    // lettering, the feed and the wallpaper.
    void setUniforms(const SProgram& p, const PHLMONITOR& monitor, const SScene& scene, const SAnswer& answer, const Mat3x3& proj, const CBox& area) {
        const auto& gpu  = g->gpu;
        const auto& kept = g->gpu.coarse[monitor->m_id];
        glUseProgram(p.id);
        glUniformMatrix3fv(p.proj, 1, GL_TRUE, proj.getMatrix().data());
        glUniform4f(p.area, area.x, area.y, area.w, area.h);
        glUniform2f(p.resolution, monitor->m_size.x, monitor->m_size.y);
        glUniform1f(p.time, answer.time);
        glUniform4fv(p.focused, 1, scene.focus.data());
        glUniform4fv(p.reserved, 1, scene.reserved.data());
        glUniformMatrix3fv(p.worldProj, 1, GL_TRUE, kept.proj.getMatrix().data());
        glUniform1i(p.windowCount, scene.shapes.size());
        glUniform1i(p.focusedIndex, scene.focusedIndex);
        glUniform1f(p.focusAlpha, scene.focusAlpha);
        glUniform2f(p.wallpaperSize, g->wallpaperWidth, g->wallpaperHeight);
        glUniform1i(p.feedCount, gpu.glyphsUploaded && kept.feedUploaded ? int(kept.feedCount) : 0);
        glUniform1i(p.feedPos, int(kept.feedPos));
        glUniform1f(p.voice, answer.voice);
        glUniform1f(p.spread, 0);
    }

    // Binds the film's textures, with the kept world's text, and the coarse
    // world unless that is being drawn (`drawing`), and the windows, sets the
    // program's state with `set` and binds the square.
    void prepare(const SCoarse& kept, bool drawing, const std::function<void()>& set) {
        auto& gpu = g->gpu;
        const std::array textures{drawing ? 0 : kept.world(), gpu.glyphs, kept.feed, g->wallpaper};
        for (size_t unit = 0; unit < textures.size(); unit++) {
            glActiveTexture(GL_TEXTURE4 + unit);
            glBindTexture(GL_TEXTURE_2D, textures[unit]);
        }
        glBindBufferBase(GL_UNIFORM_BUFFER, 0, gpu.windows);
        set();
        glBindVertexArray(gpu.vao);
    }

    // Draws the square over each rect of `where`, a part of the damage.
    void drawSquare(Render::CRenderContext& ctx, const SCoarse& kept, const CRegion& where, const std::function<void()>& set) {
        if (where.empty())
            return;
        prepare(kept, false, set);
        where.forEachRect([&ctx](const auto& rect) {
            g_pHyprOpenGL->scissor(ctx, &rect, ctx.m_data.transformDamage);
            glDrawArrays(GL_TRIANGLE_STRIP, 0, 4);
        });
        g_pHyprOpenGL->disableScissor();
    }

    // Whether `blur`'s texture holds the frost's levels as they were made:
    // Hyprland makes its level 0 again for a new size or format.
    bool frosts(const SCoarse& coarse, const SP<Render::IFramebuffer>& blur) {
        return blur->getTexture() == coarse.frosted.lock() && coarse.frostedAs == std::tuple{blur->m_size, blur->m_drmFormat, coarse.plan.read};
    }

    // The glass's frosts: the world drawn for them, through the plan's steps
    // (frost.glsl), into levels `read` and `read` + 1 of Hyprland's blur
    // texture, which every read of it is held to (a plain read, by its
    // screen-sized coordinates, to `read`), so each reader samples it by its
    // own coordinates and nothing is drawn screen-sized. Every step reads one
    // of the plan's own textures, never the blur texture it draws into.
    // Level 0 stays Hyprland's (forget()). It leaves the viewport and the
    // draw framebuffer its own.
    void frost(SCoarse& coarse, const SP<Render::IFramebuffer>& blur) {
        const auto  glass = blur->getTexture();
        const auto& plan  = coarse.plan;
        glActiveTexture(GL_TEXTURE4);
        if (!frosts(coarse, blur)) {
            // Its levels down to the deep one, made from level 0 as it is.
            glBindTexture(GL_TEXTURE_2D, glass->m_texID);
            glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAX_LEVEL, plan.read + 1);
            glGenerateMipmap(GL_TEXTURE_2D);
            glTexParameterf(GL_TEXTURE_2D, GL_TEXTURE_MIN_LOD, plan.read);
            glTexParameterf(GL_TEXTURE_2D, GL_TEXTURE_MAX_LOD, plan.read + 1);
            glass->minFilter = GL_LINEAR_MIPMAP_NEAREST;
            glass->setTexParameter(GL_TEXTURE_MIN_FILTER, glass->minFilter);
            for (int level = 0; level < 2; level++) {
                glBindFramebuffer(GL_DRAW_FRAMEBUFFER, coarse.frostFbos[level]);
                glFramebufferTexture2D(GL_DRAW_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, glass->m_texID, plan.read + level);
            }
            coarse.frosted   = glass;
            coarse.frostedAs = {blur->m_size, blur->m_drmFormat, plan.read};
        }
        const auto& p = g->gpu.frost;
        glUseProgram(p.id);
        // The two levels' sizes, as GL makes them from level 0.
        const auto       sized = [&](int by) { return std::array{std::max(int(blur->m_size.x) >> by, 1), std::max(int(blur->m_size.y) >> by, 1)}; };
        const std::array read{sized(plan.read), sized(plan.read + 1)};
        for (const auto& step : plan.steps) {
            const auto size = step.to < 0 ? read[READ - step.to] : plan.sizes[step.to];
            glBindTexture(GL_TEXTURE_2D, coarse.textures[step.from]);
            glBindFramebuffer(GL_DRAW_FRAMEBUFFER, coarse.fbo(step.to));
            glViewport(0, 0, size[0], size[1]);
            glUniform2f(p.resolution, size[0], size[1]);
            glUniform1i(p.kernel, step.kernel);
            if (step.kernel == 1) {
                glUniform1f(p.sigma, step.sigma);
                glUniform2f(p.along, step.along[0], step.along[1]);
            }
            glDrawArrays(GL_TRIANGLE_STRIP, 0, 4);
        }
    }

    // What the plugin's passes share: they read no blur of Hyprland's, and
    // they are drawn as Hyprland draws any custom element.
    class CPass : public IPassElement {
      public:
        bool needsLiveBlur(Render::CRenderContext&) override {
            return false;
        }
        bool needsPrecomputeBlur(Render::CRenderContext&) override {
            return false;
        }
        ePassElementType type() override {
            return EK_CUSTOM;
        }
        static std::optional<CBox> screen(const PHLMONITORREF& ref) {
            const auto monitor = ref.lock();
            return monitor ? std::optional<CBox>(CBox{0, 0, monitor->m_size.x, monitor->m_size.y}) : std::nullopt;
        }
    };

    class CBackdropPass : public CPass {
      public:
        CBackdropPass(PHLMONITOR monitor) : m_monitor(monitor) {}

        std::vector<UP<IPassElement>> draw(Render::CRenderContext& ctx) override {
            const auto monitor = m_monitor.lock();
            if (!monitor)
                return {};
            auto& gpu = g->gpu;
            auto& state = g->monitors[monitor->m_id];
            // The world drawn for the frost is kept, and drawn again only when
            // the world changed or for a new plan. The frost is made from it
            // only on a frame something reads it: Hyprland has queued its
            // precomputed blur for this frame's elements (CRenderPass::render
            // sets it from them all before any is drawn), so a frosted window
            // or layer that appears, moves or comes with a workspace reads a
            // frost made this frame.
            auto&      coarse    = gpu.coarse[monitor->m_id];
            using EContents = SCoarse::EContents;
            state.stale = replan(coarse, monitor) || state.stale;
            if (state.stale)
                coarse.contents = EContents::Stale;
            const auto resources = monitor->resources();
            const auto blur      = resources && resources->m_blurFB && resources->m_blurFB->isAllocated() ? resources->m_blurFB : nullptr;
            const auto scene     = ctx.sceneResources();
            const bool readers   = scene ? scene->blurQueued() : monitor->m_blurFBShouldRender;
            const bool frosting = glassAttached() && blur && readers && (coarse.contents != EContents::Frost || !frosts(coarse, blur));
            const bool drawWorld = coarse.contents == EContents::Stale && (frosting || (g->framed && g->usesWorldAt));
            if (ctx.m_data.damage.empty() && !frosting && !gpu.frame.id)
                return {};
            // The textures and windows for this frame, read by the passes after it.
            const SGuest guest;
            glBindBuffer(GL_UNIFORM_BUFFER, gpu.windows);
            uploadShapes(monitor, state.drawn.shapes);
            if (!g->glyphPixels.empty()) {
                glActiveTexture(GL_TEXTURE5);
                glBindTexture(GL_TEXTURE_2D, gpu.glyphs);
                if (!gpu.glyphsUploaded) {
                    upload(GL_R8, g->glyphWidth, g->glyphHeight, GL_RED, GL_UNSIGNED_BYTE, g->glyphPixels.data(), GL_LINEAR);
                    gpu.glyphsUploaded = true;
                }
                if (state.stale && coarse.feedUploaded != g->feedChanges) {
                    if (!coarse.feed)
                        glGenTextures(1, &coarse.feed);
                    glActiveTexture(GL_TEXTURE6);
                    glBindTexture(GL_TEXTURE_2D, coarse.feed);
                    upload(GL_R8, 128, FEED_RING / 128, GL_RED, GL_UNSIGNED_BYTE, g->feedRing.data(), GL_NEAREST);
                    coarse.feedUploaded = g->feedChanges;
                    coarse.feedCount    = g->feedCount;
                    coarse.feedPos      = g->feedPos;
                }
            }
            state.stale = false;
            if (!g->wallpaperPixels.empty()) {
                if (!g->wallpaper)
                    glGenTextures(1, &g->wallpaper);
                glActiveTexture(GL_TEXTURE7);
                glBindTexture(GL_TEXTURE_2D, g->wallpaper);
                const auto pixels = std::exchange(g->wallpaperPixels, {});
                upload(GL_RGBA8, g->wallpaperWidth, g->wallpaperHeight, GL_RGBA, GL_UNSIGNED_BYTE, pixels.data(), GL_LINEAR);
                // Trilinear, so fine detail drawn smaller than its pixels
                // (stipple, dot maps) blends instead of shimmering.
                glGenerateMipmap(GL_TEXTURE_2D);
                glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR_MIPMAP_LINEAR);
            }
            const auto proj = g_pHyprRenderer->projectBoxToTarget(ctx, CBox{0, 0, monitor->m_transformedSize.x, monitor->m_transformedSize.y});
            const auto set  = [&] { setUniforms(gpu.backdrop, monitor, state.drawn, state.answered, proj, CBox{0, 0, monitor->m_size.x, monitor->m_size.y}); };
            // The world over all of the monitor, on the same projection, at
            // the size of the level the glass reads, and the glass's frost
            // made from it (frost()); Hyprland's framebuffers and viewport put
            // back.
            if (drawWorld || frosting) {
                GLint draw = 0;
                glGetIntegerv(GL_DRAW_FRAMEBUFFER_BINDING, &draw);
                std::array<GLint, 4> viewport{};
                glGetIntegerv(GL_VIEWPORT, viewport.data());
                if (coarse.textures.empty()) {
                    // The world (which the frames read too, worldAt()), each
                    // level it is halved to, and the Gaussians' temporaries.
                    const auto& sizes = coarse.plan.sizes;
                    coarse.textures.resize(sizes.size());
                    coarse.fbos.resize(sizes.size());
                    glGenTextures(sizes.size(), coarse.textures.data());
                    glGenFramebuffers(sizes.size(), coarse.fbos.data());
                    glGenFramebuffers(coarse.frostFbos.size(), coarse.frostFbos.data());
                    glActiveTexture(GL_TEXTURE4);
                    for (size_t k = 0; k < sizes.size(); k++) {
                        glBindTexture(GL_TEXTURE_2D, coarse.textures[k]);
                        glTexStorage2D(GL_TEXTURE_2D, 1, GL_RGB10_A2, sizes[k][0], sizes[k][1]);
                        glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR);
                        glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
                        glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE);
                        glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
                        glBindFramebuffer(GL_DRAW_FRAMEBUFFER, coarse.fbos[k]);
                        glFramebufferTexture2D(GL_DRAW_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, coarse.textures[k], 0);
                    }
                }
                g_pHyprOpenGL->disableScissor();
                if (drawWorld) {
                    glBindFramebuffer(GL_DRAW_FRAMEBUFFER, coarse.fbos[0]);
                    glViewport(0, 0, coarse.plan.sizes[0][0], coarse.plan.sizes[0][1]);
                    coarse.proj = proj;
                    prepare(coarse, true, set);
                    glUniform1f(gpu.backdrop.spread, (1 << coarse.plan.read) / monitor->m_scale);
                    glDrawArrays(GL_TRIANGLE_STRIP, 0, 4);
                    coarse.contents = EContents::World;
                }
                if (frosting) {
                    glBindVertexArray(gpu.vao);
                    frost(coarse, blur);
                    coarse.contents = EContents::Frost;
                }
                glBindFramebuffer(GL_DRAW_FRAMEBUFFER, draw);
                glViewport(viewport[0], viewport[1], viewport[2], viewport[3]);
            }
            // At full size over the damage Hyprland leaves it: all of it but
            // what frosted/solid windows cover (CGlassPass). On HiDPI panels
            // (scale >= 1.5, unrotated), when the exposed damage covers a large
            // share of the screen (empty desktop or full-screen reveal), shade
            // the whole logical 1:1 FBO once with Hyprland's scissor disabled
            // and linearly blit through Hyprland's own scissor (~2.5x faster
            // than full 4K, zero uninitialized texels, zero GL shadow desync).
            // For small exposed strips on a tiled desktop, shade directly with
            // drawSquare() — crisp native 4K with no extra FBO/blit overhead.
            const int pw        = std::max(1, int(monitor->m_transformedSize.x)), ph = std::max(1, int(monitor->m_transformedSize.y));
            double    damagedPx = 0.0;
            ctx.m_data.damage.forEachRect([&](const auto& rect) {
                damagedPx += std::max(0.0, double(rect.x2 - rect.x1)) * std::max(0.0, double(rect.y2 - rect.y1));
            });
            const bool useLogical = monitor->m_scale >= 1.5F && monitor->m_transform == WL_OUTPUT_TRANSFORM_NORMAL && damagedPx > 0.35 * double(pw) * double(ph);
            if (useLogical) {
                const std::array<int, 2> want{std::max(1, int(std::round(monitor->m_size.x))), std::max(1, int(std::round(monitor->m_size.y)))};
                GLint                    draw = 0, read = 0;
                glGetIntegerv(GL_DRAW_FRAMEBUFFER_BINDING, &draw);
                glGetIntegerv(GL_READ_FRAMEBUFFER_BINDING, &read);
                std::array<GLint, 4> viewport{};
                glGetIntegerv(GL_VIEWPORT, viewport.data());
                if (!coarse.hiTex || coarse.hiSize != want) {
                    if (!coarse.hiTex)
                        glGenTextures(1, &coarse.hiTex);
                    if (!coarse.hiFbo)
                        glGenFramebuffers(1, &coarse.hiFbo);
                    glActiveTexture(GL_TEXTURE4);
                    glBindTexture(GL_TEXTURE_2D, coarse.hiTex);
                    glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, want[0], want[1], 0, GL_RGBA, GL_UNSIGNED_BYTE, nullptr);
                    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR);
                    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
                    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE);
                    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
                    glBindFramebuffer(GL_DRAW_FRAMEBUFFER, coarse.hiFbo);
                    glFramebufferTexture2D(GL_DRAW_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, coarse.hiTex, 0);
                    coarse.hiSize = want;
                }
                g_pHyprOpenGL->disableScissor();
                glBindFramebuffer(GL_DRAW_FRAMEBUFFER, coarse.hiFbo);
                glViewport(0, 0, want[0], want[1]);
                prepare(coarse, false, set);
                glDrawArrays(GL_TRIANGLE_STRIP, 0, 4);
                glBindFramebuffer(GL_READ_FRAMEBUFFER, coarse.hiFbo);
                glBindFramebuffer(GL_DRAW_FRAMEBUFFER, draw);
                glViewport(viewport[0], viewport[1], viewport[2], viewport[3]);
                ctx.m_data.damage.forEachRect([&](const auto& rect) {
                    g_pHyprOpenGL->scissor(ctx, &rect, ctx.m_data.transformDamage);
                    glBlitFramebuffer(0, 0, want[0], want[1], 0, 0, pw, ph, GL_COLOR_BUFFER_BIT, GL_LINEAR);
                });
                g_pHyprOpenGL->disableScissor();
                glBindFramebuffer(GL_READ_FRAMEBUFFER, read);
            } else {
                drawSquare(ctx, coarse, ctx.m_data.damage, set);
            }
            return {};
        }

        const char* passName() override {
            return "CBackdropPass";
        }
        // It makes the glass's frost, which Hyprland no longer does, so it
        // runs even when windows hide all of it.
        bool undiscardable(Render::CRenderContext&) override {
            return true;
        }
        // The backdrop covers the whole monitor, so Hyprland can skip drawing
        // the wallpaper under it.
        std::optional<CBox> boundingBox(Render::CRenderContext&) override {
            return screen(m_monitor);
        }
        CRegion opaqueRegion(Render::CRenderContext& ctx) override {
            const auto box = boundingBox(ctx);
            return box ? CRegion(*box) : CRegion{};
        }

      private:
        PHLMONITORREF m_monitor;
    };

    // A frosted window's glass, as Hyprland's own occlusion sees it: drawn
    // in the window's pass just under its surface, it says that what is under
    // the glass (all of it but its rounded corners and the pixel round its
    // edge) will be covered opaque, so Hyprland leaves it out of the damage of
    // everything drawn before, as it leaves out what any opaque surface
    // covers: the backdrop, the window's own shadow, the windows beneath. A
    // live blur reads the screen under it, and Hyprland draws what is under
    // the glass wherever one will (Hyprland 0.57.0 src/render/pass/Pass.cpp:85).
    // It draws nothing itself.
    class CGlassPass : public CPass {
      public:
        CGlassPass(PHLMONITOR monitor, const CBox& glass) : m_monitor(monitor), m_glass(glass) {}

        const char* passName() override {
            return "CGlassPass";
        }
        // Hyprland weighs an element's opaque region only when it has a box.
        std::optional<CBox> boundingBox(Render::CRenderContext&) override {
            return screen(m_monitor);
        }
        CRegion opaqueRegion(Render::CRenderContext&) override {
            return m_glass;
        }

      private:
        PHLMONITORREF m_monitor;
        CRegion       m_glass;
    };

    // A window's edge in the film's world (specs/depth.md, part 2): the
    // film's frame(px, w) over a band round the window, drawn in the window's
    // own pass, so it moves, tilts and fades with it. It reads the scene and
    // textures the backdrop drew this frame.
    class CFramePass : public CPass {
      public:
        CFramePass(PHLMONITOR monitor, uint64_t window, float alpha, float border) : m_monitor(monitor), m_window(window), m_alpha(alpha), m_border(border) {}

        std::vector<UP<IPassElement>> draw(Render::CRenderContext& ctx) override {
            const auto monitor = m_monitor.lock();
            if (!monitor || !g || !g->gpu.frame.id)
                return {};
            // The scene as the backdrop drew it this frame; nothing changes it
            // until the next frame's render stage.
            auto&       state  = g->monitors[monitor->m_id];
            const auto& shapes = state.drawn.shapes;
            const auto found  = std::ranges::find(shapes, m_window, &SShape::id);
            if (found == shapes.end())
                return {};
            const CBox area  = band(*found);
            const auto onTarget = [&](CBox logical) {
                ctx.m_data.renderModif.applyToBox(logical.scale(monitor->m_scale));
                return logical;
            };
            const CBox target = onTarget(area);
            auto damage = ctx.m_data.damage.copy();
            if (target.rot == 0.F) {
                // A frame draws nothing over 2 px inside its window (contract.glsl),
                // so the pixels wholly inside that are left out, as Hyprland's
                // border leaves out the window's inside; CRegion would truncate a
                // box's origin and size apart, so the pixels are counted here.
                const CBox    inside = onTarget(CBox{found->rect[0], found->rect[1], found->rect[2], found->rect[3]}.expand(-found->rounding - 3.0));
                const double  left = std::ceil(inside.x), top = std::ceil(inside.y);
                const CRegion within(left, top, std::max(std::floor(inside.x + inside.w) - left, 0.0), std::max(std::floor(inside.y + inside.h) - top, 0.0));
                damage.subtract(within);
                const double x = std::floor(target.x), y = std::floor(target.y);
                damage.intersect(x, y, std::ceil(target.x + target.w) - x, std::ceil(target.y + target.h) - y);
            }
            if (damage.empty())
                return {};
            const auto proj = g_pHyprRenderer->projectBoxToTarget(ctx, target);
            const SGuest guest;
            g_pHyprRenderer->blend(true);
            drawSquare(ctx, g->gpu.coarse[monitor->m_id], damage, [&] {
                setUniforms(g->gpu.frame, monitor, state.drawn, state.answered, proj, area);
                glUniform1i(g->gpu.frame.frameWindow, found - shapes.begin());
                glUniform1f(g->gpu.frame.frameAlpha, m_alpha);
                glUniform1f(g->gpu.frame.frameBorder, m_border);
            });
            return {};
        }

        const char* passName() override {
            return "CFramePass";
        }
        std::optional<CBox> boundingBox(Render::CRenderContext&) override {
            const auto monitor = m_monitor.lock();
            if (!monitor || !g)
                return std::nullopt;
            const auto& shapes = g->monitors[monitor->m_id].drawn.shapes;
            const auto  found  = std::ranges::find(shapes, m_window, &SShape::id);
            return found == shapes.end() ? std::nullopt : std::optional<CBox>(band(*found));
        }

      private:
        static CBox band(const SShape& shape) {
            return CBox{shape.rect[0], shape.rect[1], shape.rect[2], shape.rect[3]}.expand(FRAME_BAND);
        }

        PHLMONITORREF m_monitor;
        uint64_t      m_window;
        float         m_alpha;
        float         m_border;
    };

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
            const auto window = owningWindow();
            if (!g || g->source.empty() || !window || ctx.readOnlyEffects())
                return;
            if (m_layer == DECORATION_LAYER_OVER && g->framed)
                Render::IHyprRenderer::addPassElement(ctx, makeUnique<CFramePass>(monitor, window->metadata().stableID(), a, float(window->presentation().borderSize())));
            else if (m_layer == DECORATION_LAYER_UNDER && (frosted(ctx, window, drawn) || solidOpaque(ctx, window, drawn))) {
                const auto [position, size] = drawnBox(window, drawn, monitor);
                Render::IHyprRenderer::addPassElement(ctx, makeUnique<CGlassPass>(monitor, CBox{position, size}.expand(-window->presentation().rounding() - 2.0)));
            }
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
        if (g && window)
            for (const auto layer : {DECORATION_LAYER_UNDER, DECORATION_LAYER_OVER})
                HyprlandAPI::addWindowDecoration(g->handle, window, makeShared<CFilmDecoration>(window, layer));
    }

    // While the world moves nowhere, time stands still: the clock forgets
    // when it last ran, and the next frame the world moves in starts it
    // again from where it stood.
    void standStill() {
        if (!answering())
            g->clocked = {};
    }

    // The world's clock run on to `now` at the wall clock's speed
    // (contract.glsl, `time`).
    void advance(Clock::time_point now) {
        if (g->clocked != Clock::time_point{})
            g->time = std::fmod(g->time + seconds(now - g->clocked), 3600.0);
        g->clocked = now;
    }

    // Once Hyprland has finished a change that may move the glass or start
    // or stop the world (a theme read or config change; a lock or a monitor
    // leaving, both announced before Hyprland marks them; a window going
    // fullscreen; a monitor coming, sleeping or waking): the glass the theme
    // asks for; answers let go if the world no longer answers, so turning
    // animations off and on again brings nothing back; and the
    // world drawn whole where it moves, and standing still where it does not.
    void settled(void*) {
        if (!g)
            return;
        g->settling = nullptr;
        g->changed  = Clock::now();
        applyGlass();
        syncOwe(!g->source.empty());
        if (!answering())
            letGo();
        for (const auto& monitor : State::monitorState()->monitors())
            if (moves(monitor))
                redraw(monitor);
        standStill();
    }

    void settle() {
        if (g && !g->settling)
            g->settling = wl_event_loop_add_idle(g_pCompositor->m_wlEventLoop, settled, nullptr);
    }

    // Whether this machine runs on its battery: a battery of the system's own
    // (not a mouse's or a headset's, whose scope is Device) discharging. Read
    // at most every POWER_EVERY, so frames between read no file.
    bool onBattery(Clock::time_point now) {
        if (g->powerRead != Clock::time_point{} && now - g->powerRead < POWER_EVERY)
            return g->battery;
        g->powerRead = now;
        g->battery   = false;
        std::error_code error;
        for (auto supply = std::filesystem::directory_iterator("/sys/class/power_supply", error); !error && supply != std::filesystem::directory_iterator{};
             supply.increment(error)) {
            const auto read = [&](const char* name) { return readFile(supply->path() / name); };
            if (read("type").starts_with("Battery") && !read("scope").starts_with("Device") && read("status").starts_with("Discharging"))
                g->battery = true;
        }
        return g->battery;
    }

    // Whether the world is paced now: desktop at rest (no scene changed for
    // REST_AFTER, no impulse alive, no voice). Anything active draws at the
    // panel's full refresh rate on the very frame it starts.
    bool pacing(Clock::time_point now) {
        const bool voice = g->voice > 0 && now - g->voiceReceived <= VOICE_STALE;
        return now - g->changed >= REST_AFTER && g->impulses.empty() && !voice;
    }

    bool continuousMotion() {
        static const bool always = [] {
            const char* v = getenv("OMARCHY_CINEMA_CONTINUOUS");
            return v && *v && std::string_view(v) != "0";
        }();
        return always;
    }

    bool idleFreezeOnAC() {
        static const bool freeze = [] {
            const char* v = getenv("OMARCHY_CINEMA_IDLE_FREEZE");
            return v && *v && std::string_view(v) != "0";
        }();
        return freeze;
    }

    double targetRestRate(Clock::time_point now) {
        if (g->restRateOverride)
            return *g->restRateOverride;
        const bool battery = onBattery(now);
        if (!continuousMotion()) {
            if (battery && now - g->changed >= BATTERY_IDLE_SETTLE)
                return 0.0;
            if (!battery && idleFreezeOnAC() && now - g->changed >= BATTERY_IDLE_SETTLE)
                return 0.0;
        }
        const double cap = battery ? PACED_RATE_BATTERY : PACED_RATE_AC;
        return std::min(g->restRate, cap);
    }

    // How many of the monitor's vblanks a paced frame lasts: 0 means static
    // at rest (no timer armed); otherwise a whole number of vblanks.
    int pacedVblanks(const PHLMONITOR& monitor, Clock::time_point now) {
        const double rate = targetRestRate(now);
        if (rate <= 0.0)
            return 0;
        return std::max(1, int(std::floor(monitor->m_refreshRate / rate + 0.05)));
    }

    // Asks for a frame of the world moving here.
    void ask(const PHLMONITOR& monitor, SMonitor& state, bool full = true) {
        state.asked = true;
        redraw(monitor, full);
    }

    int onPace(void* data) {
        if (!g)
            return 0;
        const auto id    = MONITORID(reinterpret_cast<intptr_t>(data));
        auto&      state = g->monitors[id];
        state.armed      = false;
        const auto now   = Clock::now();
        for (const auto& monitor : State::monitorState()->monitors())
            if (monitor->m_id == id && moves(monitor))
                ask(monitor, state, ambientTickFull(monitor, now));
        return 0;
    }

    // A frame shown asks for the next wherever the world moves: at once at
    // full rate; paced, from a timer a quarter vblank after the vblank before
    // the one it is drawn for, late enough not to be shown at that one and
    // early enough to be drawn for the next. A frame shown meanwhile for a
    // client's damage leaves the timer as it is, so the steps stay even.
    // Otherwise nothing asks.
    void onPresented(const PHLMONITOR& monitor, Time::steady_tp shown) {
        if (!g || g->source.empty())
            return;
        if (!moves(monitor)) {
            standStill();
            return;
        }
        auto&      state   = g->monitors[monitor->m_id];
        const auto now     = Clock::now();
        const auto period  = std::chrono::duration_cast<Clock::duration>(std::chrono::duration<double>(1.0 / std::max(monitor->m_refreshRate, 1.F)));
        const bool rest    = pacing(now);
        const int  vblanks = rest ? pacedVblanks(monitor, now) : 1;
        if (rest && vblanks == 0) {
            if (state.armed)
                wl_event_source_timer_update(state.pace, 0);
            state.armed = false;
            standStill();
            return;
        }
        if (vblanks < 2 || !rest) {
            if (state.armed)
                wl_event_source_timer_update(state.pace, 0);
            state.armed = false;
            ask(monitor, state, true);
            return;
        }
        if (state.armed)
            return;
        // The frame's own vblank, when the backend says it plainly.
        const auto at   = shown <= now && now - shown < period ? shown : now;
        const auto wait = std::chrono::ceil<std::chrono::milliseconds>(at + period * (vblanks - 1) + period / 4 - now).count();
        if (!state.pace)
            state.pace = wl_event_loop_add_timer(g_pCompositor->m_wlEventLoop, onPace, reinterpret_cast<void*>(intptr_t(monitor->m_id)));
        if (wait <= 0 || !state.pace) {
            ask(monitor, state, ambientTickFull(monitor, now));
            return;
        }
        wl_event_source_timer_update(state.pace, int(wait));
        state.armed = true;
    }

    void onPre(PHLMONITOR monitor) {
        if (!g || g->source.empty())
            return;
        auto&      state = g->monitors[monitor->m_id];
        const auto now   = Clock::now();
        if (now - g->wallpaperChecked >= WALLPAPER_EVERY) {
            g->wallpaperChecked = now;
            readWallpaper();
        }
        if (!g->oweSettled && (g->oweChecked == Clock::time_point{} || now - g->oweChecked >= OWE_CHECK_EVERY)) {
            g->oweChecked = now;
            syncOwe(true);
        }
        readScene(monitor, state);
        if (state.pending != state.drawn)
            g->changed = now;
        // The world's clock runs on while it moves here, each frame at its
        // render.pre, just after the vblank before the one it is shown at;
        // paced, only on the frames the plugin asked for, so a client's
        // frame between shows the world as it was.
        if (moves(monitor) && (state.asked || !pacing(now)))
            advance(now);
        state.asked  = false;
        state.answer = readAnswer();
        // A change of the scene changes it everywhere; a clock-only tick at
        // rest damages only the exposed backdrop strips unless the periodic
        // ambient frost refresh is due.
        if (state.pending != state.drawn)
            redraw(monitor, true);
        else if (state.answer != state.answered)
            redraw(monitor, !pacing(now) || ambientTickFull(monitor, now));
    }

    // The backdrop is drawn in the monitor's own frames. A workspace captured
    // or snapshotted on its own draws in an isolated scene, without it, as
    // its windows there are not where the monitor's scene has them.
    void onStage(const Event::SRenderStageEvent& event) {
        if (!g || event.stage != RENDER_POST_WALLPAPER || !event.context || !event.monitor)
            return;
        // A theme that is no film (or one that does not compile) gives the
        // glass back to Hyprland here, on its first frame (program()).
        auto& ctx = event.context->get();
        if (ctx.readOnlyEffects() || !program())
            return;
        // Only suppress Hyprland's native blur when our prepared glass shader
        // pair is the one actually loaded; if a bare `hyprctl reloadshaders`
        // detached it, restore linear level-0 sampling on the blur texture,
        // keep native blur active, and schedule reinstallation.
        if (glassAttached()) {
            event.monitor->m_blurFBDirty = false;
        } else if (!g->glassShader.empty()) {
            if (const auto coarse = g->gpu.coarse.find(event.monitor->m_id); coarse != g->gpu.coarse.end())
                unfrost(coarse->second);
            settle();
        }
        auto& state    = g->monitors[event.monitor->m_id];
        state.drawn    = state.pending;
        state.answered = state.answer;
        Render::IHyprRenderer::addPassElement(ctx, makeUnique<CBackdropPass>(event.monitor));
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

    g         = makeUnique<SState>();
    g->handle = handle;
    openFeed();
    readTheme();
    claimFadeouts();

    static auto PRE      = Event::bus()->m_events.render.pre.listen([](PHLMONITOR monitor) { onPre(monitor); });
    static auto STAGE    = Event::bus()->m_events.render.stage.listen([](const Event::SRenderStageEvent& event) { onStage(event); });
    static auto CLOSE    = Event::bus()->m_events.window.close.listen([](PHLWINDOW window) {
        if (!g)
            return;
        windowImpulse(window, GEOMETRIC_CURRENT, 1.F, IMPULSE_CLOSE);
        claimFadeouts();
        g->closing = window;
    });
    static auto OPEN = Event::bus()->m_events.window.open.listen([](PHLWINDOW window) {
        decorate(window);
        windowImpulse(window, GEOMETRIC_GOAL, 1.F, IMPULSE_OPEN);
    });
    for (const auto& window : Desktop::windowState()->windows())
        decorate(window);
    static auto ACTIVE = Event::bus()->m_events.window.active.listen(
        [](PHLWINDOW window, Desktop::eFocusReason) { windowImpulse(window, GEOMETRIC_CURRENT, 0.6F, IMPULSE_FOCUS); });
    static auto RELOADED = Event::bus()->m_events.config.reloaded.listen([] {
        if (!g)
            return;
        readTheme();
    });
    static auto REFRESHED = Event::bus()->m_events.config.props_refreshed.listen([](bool) { settle(); });
    // Every way the world starts or stops settles it, whether or not a frame
    // is drawn then. A lock also lets the answers go at once, before Hyprland
    // marks the session locked.
    static auto LOCKED     = g_pSessionLockManager->m_events.lock.listen([] {
        letGo();
        settle();
    });
    static auto FULLSCREEN = Event::bus()->m_events.window.fullscreen.listen([](PHLWINDOW) { settle(); });
    const auto  watch = [](const PHLMONITOR& monitor) {
        if (!g || !monitor)
            return;
        g->watches.push_back(monitor->m_events.dpmsChanged.listen([] { settle(); }));
        g->watches.push_back(monitor->m_events.presented.listen([ref = PHLMONITORREF{monitor}](const Time::steady_tp& shown) {
            if (const auto monitor = ref.lock())
                onPresented(monitor, shown);
        }));
    };
    for (const auto& monitor : State::monitorState()->monitors())
        watch(monitor);
    static auto ADDED   = Event::bus()->m_events.monitor.added.listen([watch](PHLMONITOR monitor) {
        watch(monitor);
        settle();
    });
    // A monitor that leaves takes its coarse world and its pacing with it.
    static auto REMOVED = Event::bus()->m_events.monitor.removed.listen([](PHLMONITOR monitor) {
        if (const auto state = g->monitors.find(monitor->m_id); state != g->monitors.end() && state->second.pace) {
            wl_event_source_remove(state->second.pace);
            state->second.pace  = nullptr;
            state->second.armed = false;
        }
        if (const auto coarse = g->gpu.coarse.find(monitor->m_id); coarse != g->gpu.coarse.end()) {
            g_pHyprOpenGL->makeEGLCurrent();
            forget(coarse->second);
            g->gpu.coarse.erase(coarse);
        }
        settle();
    });

    return {"backdrop", "Draws the current Omarchy theme's backdrop between the wallpaper and the windows.", "Sean", "0.2"};
}

APICALL EXPORT void PLUGIN_EXIT() {
    syncOwe(false);
    closeFeed();
    if (g->settling)
        wl_event_source_remove(g->settling);
    for (const auto& [id, state] : g->monitors)
        if (state.pace)
            wl_event_source_remove(state.pace);
    clearProgram();
    clearGlassFiles();
    if (!g->glassShader.empty())
        g_pHyprRenderer->reloadShaders("");
    g_pHyprRenderer->context().m_pass.removeAllOfType("CBackdropPass");
    deleteProgram();
    if (g->wallpaper)
        glDeleteTextures(1, &g->wallpaper);
    g.reset();
}
