#pragma once

#include <hyprland/src/event/EventBus.hpp>
#include <hyprland/src/render/decorations/IHyprWindowDecoration.hpp>

// Both halves are built against the same Hyprland headers. The entry point
// name includes the bridge and SDK fingerprint (Makefile). No renderer-owned
// object is kept in a decoration, listener or command across an update.
constexpr double FRAME_BAND = 48.0;

struct SRenderer {
    bool (*prepare)(void* plugin, const std::string& directory, uint64_t generation, double time);
    bool (*drain)();
    // Borrowed only during handover. Empty if Cinema owns no glass.
    std::pair<std::string_view, std::string_view> (*attached)();
    bool (*glass)(const SRenderer* previous);
    void (*start)();
    void (*stop)(bool exiting);
    double (*time)();
    std::string (*describe)();
    void (*theme)(bool instant);
    void (*settle)();
    void (*lock)();
    void (*pre)(PHLMONITOR);
    void (*stage)(const Event::SRenderStageEvent&);
    void (*presented)(const PHLMONITOR&, Time::steady_tp);
    void (*removed)(PHLMONITOR);
    void (*opened)(PHLWINDOW);
    void (*closed)(PHLWINDOW);
    void (*focused)(PHLWINDOW);
    void (*draw)(const PHLWINDOW&, eDecorationLayer, Render::CRenderContext&, PHLMONITOR, float, const Render::SWindowRenderPresentation&);
};
