# Prompt: Create a new Omarchy Live Theme

Copy and paste this prompt into Claude Code, Codex, Antigravity, or Cursor inside a clone of `seankd3/omarchy-live-themes`.

---

```text
Goal: Create a new Omarchy Live Theme named "<THEME_NAME>" inspired by
"<INSPIRATION>" under themes/<slug>/, following the repo's design rules.

Steps:
1. Scaffold the starter theme:
     tools/live-theme new <slug> --<light|dark>
2. Craft themes/<slug>/colors.toml:
   - Keep all keys flat and quoted (no [table] headers, zero executable code).
   - Set the palette (mode, accent, selection, muted, background,
     dark_background, darker_background, lighter_background, foreground,
     dark_foreground, light_foreground, bright_foreground, ANSI colors) plus
     glass, frost, reach, and the 10 material tokens:
     radius, control_shape, line, line_width, elevation, label_font,
     label_case, label_tracking, label_weight, alert.
   - Reserve accent for focus and active selection; keep resting surfaces calm
     and high contrast.
   - Optionally add minimal themes/<slug>/overrides/folders.json (outline and
     inherits only) if the theme wants a distinctive folder silhouette.
3. Craft themes/<slug>/backdrop.frag against plugin/contract.glsl:
   - Line 1 must match plugin/contract.glsl's contract header verbatim.
   - Line 2 names the theme up to the first colon: "// <Name>: ...".
   - ZERO fake UI elements: no fake buttons, fake docks, fake empty tiles, or
     HUD readouts. Every real window IS the UI.
   - Calm at rest with gentle ambient motion on cycle() periods that divide
     3600; responsive one-shot answers to OPEN, CLOSE, LAND, FOCUS impulses,
     window drag wakes, and voice dictation.
   - Define frame(px, w) for the window's glass/material edge using worldAt()
     and w.rounding, with a single crisp resting hairline and one clear focus
     treatment (never double borders).
   - Keep pixels behind windows clean and readable so text contrast stays high.
   - Never call dFdx/dFdy/fwidth inside divergent branches; attenuate fine
     patterns with `spread` so frost never moires.
4. Optional dictation popup: add themes/<slug>/voxtype-osd.toml and
   osd-<slug>/VoxtypeOsd.qml building on FilmOsd.qml.
5. Build and verify mathematically:
     tools/live-theme check themes/<slug>
     tools/live-theme build themes/<slug>
   Fix every glass-gap, WCAG 4.5:1 text, 3:1 control, elevation, or GLSL
   warning until exit code is 0.
6. Visually inspect rendered empty workspace, tiled windows + glass + frames,
   4-panel answers storyboard, folder icon sheet, and (if present) OSD popups.
   Refine until calm, cohesive, and unmistakable.
7. Generate themes/<slug>/backgrounds/0-<name>.png (2880x1800) and
   themes/<slug>/preview.png (2560x1440), register the theme in README.md and
   SPEC.md, and run ./install && omarchy theme set <slug> to verify live.
```
