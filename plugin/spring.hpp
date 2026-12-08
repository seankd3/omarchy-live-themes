// 2nd-order spring integrator and per-window physical motion state.
// Included inside main.cpp's anonymous namespace so every symbol stays
// translation-unit local while keeping physics logic isolated and testable.

struct SSpring {
    float value = 0.F;
    float vel   = 0.F;

    // Steps a damped harmonic oscillator toward `target` with angular frequency
    // `omega` (rad/s) and damping ratio `zeta` (< 1 slight overshoot, 1 critical).
    void step(float target, float omega, float zeta, double dt) {
        if (dt <= 0.0)
            return;
        const int   sub = std::clamp(int(std::ceil(dt / 0.008)), 1, 16);
        const float h   = float(dt / sub);
        for (int s = 0; s < sub; s++) {
            const float accel = -omega * omega * (value - target) - 2.F * zeta * omega * vel;
            vel += accel * h;
            value += vel * h;
        }
        if (std::abs(value - target) < 0.0015F && std::abs(vel) < 0.01F) {
            value = target;
            vel   = 0.F;
        }
    }

    void kick(float impulse) {
        vel += impulse;
    }

    bool settled(float target) const {
        return value == target && vel == 0.F;
    }
};

// How a window moves and settles between frames: position and size velocities,
// spring-driven focus lift, and damped landing impact proportional to speed
// and window mass. Kept by a window's stable id.
struct SMotion {
    Vector2D             at;
    Vector2D             size;
    std::array<float, 2> velocity{};
    std::array<float, 2> sizeVelocity{};
    SSpring              lift;
    SSpring              impact;
    bool                 moving = false;
    Clock::time_point    seen;
};

// Steps `m` to `(at, size)` as seen `now`: eases position and size velocities,
// integrates spring lift toward `lifted` and landing impact back to 0. Returns
// whether the window just landed after moving.
inline bool stepMotion(SMotion& m, const Vector2D& at, const Vector2D& size, bool lifted, Clock::time_point now) {
    const double dt = seconds(now - m.seen);
    if (m.seen == Clock::time_point{} || dt > 0.25) {
        m.at           = at;
        m.size         = size;
        m.velocity     = {};
        m.sizeVelocity = {};
        m.moving       = false;
        m.seen         = now;
        return false;
    }
    if (dt < 0.001)
        return false;
    const bool   moving = at != m.at;
    const bool   sizing = size != m.size;
    const double k      = 1.0 - std::exp(-dt / VELOCITY_EASE);
    const auto   moved  = (at - m.at) / dt;
    const auto   sized  = (size - m.size) / dt;
    m.velocity[0] += float((moved.x - m.velocity[0]) * k);
    m.velocity[1] += float((moved.y - m.velocity[1]) * k);
    if (!moving && std::hypot(m.velocity[0], m.velocity[1]) < 1.F)
        m.velocity = {};
    m.sizeVelocity[0] += float((sized.x - m.sizeVelocity[0]) * k);
    m.sizeVelocity[1] += float((sized.y - m.sizeVelocity[1]) * k);
    if (!sizing && std::hypot(m.sizeVelocity[0], m.sizeVelocity[1]) < 1.F)
        m.sizeVelocity = {};

    // Underdamped spring lift (slight ~4% overshoot on focus rise, crisp settle).
    m.lift.step(lifted ? 1.F : 0.F, 15.F, 0.72F, dt);
    m.impact.step(0.F, 19.F, 0.52F, dt);

    const bool landed = m.moving && !moving;
    if (landed) {
        const float speed = std::hypot(m.velocity[0], m.velocity[1]);
        const float area  = std::clamp(float((size.x * size.y) / (900.0 * 700.0)), 0.45F, 1.5F);
        const float hit   = std::clamp(speed / 2200.F, 0.25F, 1.F) * std::sqrt(area);
        m.impact.kick(hit * 14.F);
    }
    m.moving = moving;
    m.at     = at;
    m.size   = size;
    m.seen   = now;
    return landed;
}
