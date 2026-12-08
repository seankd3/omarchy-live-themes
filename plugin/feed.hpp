// Live agent-text feed, Voxtype voice loudness, and owe-render pause IPC.
// Included inside main.cpp's anonymous namespace after SState and helpers.

// Sends a single JSON command to owe's local UNIX socket without blocking
// Hyprland's compositor loop (short poll timeout). Returns true on reply.
inline bool oweRequest(std::string_view cmd, std::string* reply = nullptr) {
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
// (owe-background) opaquely. Pause owe-render so it does not decode video
// loops behind an opaque backdrop; resume only if we paused it.
inline void syncOwe(bool active) {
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
        g->oweSettled = true;
    }
}

inline void onVoice(const uint8_t* data) {
    float level = 0;
    std::memcpy(&level, data, 4);
    if (!std::isfinite(level))
        return;
    g->voice         = answering() ? std::clamp(level, 0.F, 1.F) : 0.F;
    g->voiceReceived = Clock::now();
}

inline void setText(const uint8_t* ring, uint32_t count, uint32_t pos) {
    if (count == g->feedCount && pos == g->feedPos && std::equal(ring, ring + FEED_RING, g->feedRing.begin()))
        return;
    std::copy(ring, ring + FEED_RING, g->feedRing.begin());
    g->feedCount = count;
    g->feedPos   = pos;
    g->feedChanges++;
}

inline void ownWords() {
    g->agents = false;
    setText(g->own.data(), g->ownCount, g->ownCount % FEED_RING);
}

inline void heard() {
    const auto now   = Clock::now();
    const bool voice = g->voice > 0 && now - g->voiceReceived <= VOICE_STALE;
    if (g->agents && now - g->feedReceived > FEED_STALE)
        ownWords();
    const std::pair<float, bool> heard{voice ? g->voice : 0.F, g->agents};
    if (heard != g->heard) {
        g->changed = now;
        for (const auto& monitor : State::monitorState()->monitors())
            redraw(monitor, false);
    }
    g->heard  = heard;
    auto ends = Clock::time_point::max();
    if (voice)
        ends = g->voiceReceived + VOICE_STALE;
    if (g->agents)
        ends = std::min(ends, g->feedReceived + FEED_STALE);
    const auto ms = ends == Clock::time_point::max() ? 0 : std::chrono::ceil<std::chrono::milliseconds>(ends - now).count() + 1;
    wl_event_source_timer_update(g->stale, int(ms));
}

inline int onStale(void*) {
    if (g)
        heard();
    return 0;
}

inline int onFeed(int fd, uint32_t, void*) {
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

inline void openFeed() {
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

inline void closeFeed() {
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
