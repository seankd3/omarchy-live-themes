# Omarchy Live Themes

A live-theming toolkit, fourteen showcase themes, and live material upgrades
for 24 stock [Omarchy](https://omarchy.org) themes whose background is alive
and drawn around your windows, in the same frame as the windows. Windows turn
to glass with their text kept solid, and Files, its folders, btop, T3 Code,
the shell bar, and the dictation popup take the theme's full material look.
The world keeps moving while you can see it, and holds still with *No
animations*.

## Live in motion

| | |
|---|---|
| ![Tron Legacy live](assets/tron-legacy-live.gif) **Tron Legacy** in motion | ![Wii live](assets/wii-live.gif) **Wii** in motion |
| ![Dictation OSD live](assets/dictation-osd-live.gif) **Themed dictation OSD** | |

The themes come in the families of [`themes/families.toml`](themes/families.toml),
which the Theme Studio's pickers group them by, in the same order as here.

## Showcase worlds

| | |
|---|---|
| ![Jarvis](themes/jarvis/preview.png) **Jarvis** (Iron Man) | ![Tron Legacy](themes/tron-legacy/preview.png) **Tron Legacy** |
| ![Oblivion](themes/oblivion/preview.png) **Oblivion** | ![Evangelion](themes/evangelion/preview.png) **Evangelion** |
| ![The Matrix](themes/the-matrix/preview.png) **The Matrix** | ![Roadster](themes/roadster/preview.png) **Roadster** (the 2026 Tesla Roadster's UI) |
| ![Wii](themes/wii/preview.png) **Wii** (Nintendo Wii System Menu) | ![Nancy Grace Roman](themes/nancy-grace-roman/preview.png) **Nancy Grace Roman** (NASA Roman & JWST deep-space mosaics with twinkling starlight glass) |

## Showcase materials

| | |
|---|---|
| ![Liquid Glass](themes/liquid-glass/preview.png) **Liquid Glass** (optical frosted crystal & chromatic rims) | ![Ferrofluid](themes/ferrofluid/preview.png) **Ferrofluid** (heavy black magnetic fluid that heaves toward nearby windows) |
| ![Zen Pond](themes/zen-pond/preview.png) **Zen Pond** (a shallow-water pond over an ink-jade bed, with koi under the glass) | ![Optical Prism](themes/optical-prism/preview.png) **Optical Prism** (flint glass on an anodized optical bench) |
| ![Drafting Table](themes/drafting-table/preview.png) **Drafting Table** (archival vellum and a non-photo-blue grid) | ![Tektronix](themes/tektronix/preview.png) **Tektronix** (an oscilloscope graticule in P31 phosphor) |

## Upgraded stock Omarchy themes (24)

Every stock Omarchy theme gets a live world, its own `backdrop.frag` or a lens
from `lenses/` named in `colors.toml` (`lens = "oil-brushstrokes"`), material
tokens in `colors.toml`, custom folder silhouette, and themed dictation popup. `./install`
overlays them through `~/.config/omarchy/themes/` (keeping each stock theme's
editor themes and skipping hardware-gated themes on non-matching machines), and
`./install --uninstall` restores pure stock Omarchy cleanly.

- **Flagship dark:** `tokyo-night`, `catppuccin`, `nord`, `gruvbox`
- **Light and paper:** `catppuccin-latte`, `flexoki-light`, `rose-pine`, `lupine`, `white`
- **Botanical and warm dark:** `everforest`, `kanagawa`, `jade-horse`, `miasma`, `ristretto`
- **Sci-fi, retro and atmospheric:** `lumon`, `retro-82`, `hackerman`, `starship`, `ethereal`
- **Monochrome, obsidian and tactical:** `matte-black`, `vantablack`, `solitude`, `last-horizon`, `anduril-bluechip`

## Theme Studio

Tune a theme on the desktop it changes, in either of two places that share one
editing model:

- **The panel** (Omarchy menu, *Appearance > Theme Studio*): a card over
  the desktop with the surface, the palette and the world. Search the theme
  picker by name, family, mode or material.
- **The workbench** (`tools/live-theme studio`, or *Open Web Workbench* in
  the panel): the same theme on a drawn desktop, with every material token,
  the shader editor, wallpapers, new themes and new materials.

A control you drag shows on the desktop as you drag it. When you let go, the
change is kept. Each change is a version of the theme, kept in
`~/.local/state/omarchy-cinema/versions/`, with the theme as the Studio first
found it as the oldest. **Undo** (Ctrl+Z) goes back one version, in either
place and after a restart. **Versions** in the workbench lists them all and
restores any of them. A change you make to a theme's files by hand becomes a
version too. A shader is kept when it compiles and you press **Use shader**.
An Omarchy theme is never written: the first change goes into your own copy
in `~/.config/omarchy/themes/`, and a new theme goes there as well.

## Material icon sets

Three app icon sets that follow every theme: `glass` (a frosted squircle with
a lens highlight and a lit rim), `hud` (a chamfered obsidian tile with a lit
bevel and reticle ticks) and `porcelain` (a glazed ceramic tile with a silver
lip). Each one lays every glyph of Omarchy's papercraft set, about 180 apps, in
its tile. `./install` also tiles each installed app that papercraft does not
draw, from that app's own SVG or PNG, so no app icon is left unstyled.

The sets are Omarchy templates in its icon roles (`icon_main`, `icon_paper`,
`icon_contrast` and the rest), so one set takes the colors of whichever theme
is applied, all 32 here and every stock one. `./install` puts them in
`~/.config/omarchy/icons/`. Pick one in the icon set switcher, or with
`omarchy icons set glass` (`hud`, `porcelain`, or `papercraft` to go back).

`tools/live-theme icons build` writes them again after Omarchy adds icons or
you install an app. `tools/live-theme icons list-gaps` lists the installed apps
papercraft does not draw, with the icon each one has, as a starting point for a
vector glyph sent upstream to Omarchy.

## Install

Needs Omarchy's edge channel, with Hyprland 0.57: Omarchy stable still
ships Hyprland 0.56, which the engine does not build against. This is a
beta, used on one aarch64 laptop with an NVIDIA GPU; CI builds it on
x86_64 and aarch64 against Omarchy edge's Hyprland every day, and
it is untested on other GPUs. The backdrop is a Hyprland plugin, which
starts only at a login:

1. `git clone https://github.com/seankd3/omarchy-live-themes ~/omarchy-live-themes`
2. `~/omarchy-live-themes/install` (it builds the plugin, about a minute).
3. Log out and in.
4. Pick a theme in the theme menu (Super+Ctrl+T), or `omarchy theme set wii`.

After a Hyprland update the plugin rebuilds itself in the background and a
notification says to log out and in: the plugin loads only into the Hyprland
it was built for. If the notification says the rebuild failed, run
`~/omarchy-live-themes/install` to see why.

Omarchy's own toggles tune it: *Glassy windows* or *Opaque windows*, and
*No animations*, which holds the backdrop still.

The Matrix rains its own code, or the text your Claude Code and Codex agents
write, read from their logs on this machine and kept only in memory. That is
off, since whatever an agent prints, secrets included, would show on your
desktop and in a screen share. To turn it on:
`systemctl --user enable --now omarchy-cinema-agents` (`disable --now` turns
it off).

## Uninstall

Log out, and from the console (step 2):
`~/omarchy-live-themes/install --uninstall`. It takes away what the install added
and only that, keeps what you changed since, and puts back the Voxtype settings
it changed. An overlaid stock theme refreshes back to its stock self; a
standalone showcase theme gives way to stock Tokyo Night.

## Materials

A theme's physical look is data. `material = "lacquer"` in `colors.toml`
picks one of the engine's `materials/*.toml` (paper, porcelain, metal,
phosphor, smoked, crystal, lacquer, liquid-glass, frosted, etched). Each is a
file of `colors.toml`'s own keys: glass, frost, elevation and motion, plus the
pane's surface (`tooth`, `specular`, `gloss`, `rim`, `refract`, `emission`).
Make your own in `~/.config/omarchy/materials/<name>.toml`. A theme can ship a
`material.toml` with `base = "liquid-glass"` and its own changes, and
`colors.toml` always has the last word. No C++ or Lua is needed
([SPEC.md](SPEC.md), "Materials").

Switching between live themes compiles none of Hyprland's shaders. The glass
reads the theme from one uniform block and cross-fades to the new look in
280 ms. Each monitor draws only as much as it must: Off under a fullscreen
window, Still when nothing moves, Paced for slow ambient motion (60 Hz on AC,
6 Hz on battery), Live while you drag. A GPU watchdog steps a film that is
too heavy down to smaller, then slower, then still, so no shader can wedge
the desktop. `hyprctl cinema` shows what each monitor is doing.

## Make your own theme or add app support

Creating a new theme or wiring an open-source app into Omarchy Live Themes takes
minutes:

- **One CLI (`tools/live-theme`):**
  - `tools/live-theme new my-theme --light` (or `--dark`) scaffolds a working
    live theme with material tokens and a contract-16 starter shader.
  - `tools/live-theme check themes/my-theme` compiles the shader and verifies
    all four guarantees (glass gap >= 10/255, WCAG text >= 4.5:1, control
    contrast >= 3:1, zero-blur elevation).
  - `tools/live-theme build themes/my-theme` generates `theme.json`,
    `theme.css`, `gtk.css`, `btop.theme`, `t3code.json`, `t3code.css`,
    `shell.toml`, `shell.bar.toml`, `icons/`, and the app themes for
    Obsidian, VS Code, Qt, Chromium, Helix, and Claude Code from
    `colors.toml` alone.
  - `tools/live-theme check-app path/to/app.css` audits any third-party app's
    stylesheet against light (`wii`) and dark (`tron-legacy`) contracts.
- **Universal app protocol:** [docs/theme-protocol.md](docs/theme-protocol.md)
  documents `~/.local/state/omarchy/current/theme/theme.css` and `theme.json`
  with 10-line integration recipes for Electron/Web/Tailwind, GTK4, Qt/QML, and
  TUIs.
- **Drop-in coding agent prompts:**
  - [prompts/adopt-app.md](prompts/adopt-app.md): wire any open-source app to
    inherit every Omarchy theme automatically.
  - [prompts/create-theme.md](prompts/create-theme.md): design, build, verify,
    and publish a new live theme.
- **Upstream Omarchy plan:** [UPSTREAM.md](UPSTREAM.md) details how this
  integrates cleanly into Omarchy core and `omarchy-pkgs`.

The [playground](https://seankd3.github.io/omarchy-live-themes/play/) draws a
live theme in the browser around windows you drag, with nothing installed: pick
one, edit its `backdrop.frag` and watch it change. Load your own repo by its
GitHub URL, and give it the topic `omarchy-live-theme` (or `omarchy-cinema`) to
list it there. The second line of `backdrop.frag` names the theme, up to its
first colon or full stop: `// Tron Legacy: the Grid. ...`.

`tools/live-theme preview <theme-dir>` draws a theme off screen, once you lock
the screen or it sleeps: benches yield to the person at the screen
(`tools/yield`). [SPEC.md](SPEC.md) is the design and [the shader contract](https://seankd3.github.io/omarchy-live-themes/play/contract.html)
(`plugin/contract.glsl`) lists everything a shader can read.

## Credits

These themes are fan homages. Iron Man and J.A.R.V.I.S. (Marvel), Tron:
Legacy (Disney), Oblivion (Universal Pictures), Neon Genesis Evangelion
(khara), The Matrix (Warner Bros.), Tesla Roadster (Tesla) and Wii (Nintendo) belong to
their owners. This project is not affiliated with or endorsed by any of
them, and it ships no film imagery: every wallpaper
(`themes/*/backgrounds/0-*.png`) is that film's own `backdrop.frag` drawn by
`tools/preview.py`, each `preview.png` is a capture of a hidden desktop by
`tools/theme-previews`, the folder icons are drawn by `tools/folders.py`, and
The Matrix's `glyphs.png` is JetBrains Mono (SIL Open Font License 1.1)
drawn by `tools/glyphs.py`.

MIT licence (LICENSE).
