-- The film themes' Hyprland setup, the same for every film: every window made
-- of glass over the live backdrop, room round the windows and the film's glow.
-- ~/.config/hypr/hyprland.lua calls it on every config load, just after
-- Omarchy's defaults, where a theme's own hyprland.lua would run, so the
-- user's config and Omarchy's toggles still come after it. A theme with no
-- backdrop.frag is not a film, and gets nothing from it. A film theme then
-- holds no Lua, which `omarchy theme install` drops: its borders come from
-- Omarchy's own template, and what differs by film is in its colors.toml,
-- whose keys plugin/contract.glsl's header names.
--
-- It is installed with the plugin (plugin/Makefile's install: the package in
-- /usr/lib/omarchy-cinema, ./install in ~/.local/lib/omarchy-cinema), and
-- loads it: the Hyprland config's one line for the engine runs this file.

local state = (os.getenv("XDG_STATE_HOME") or (os.getenv("HOME") .. "/.local/state")) .. "/omarchy"
local theme = state .. "/current/theme"

-- Omarchy stores active user toggles as files under state/toggles/hypr/.
local function toggle_on(name)
  local f = io.open(state .. "/toggles/hypr/" .. name .. ".lua")
  if f then
    f:close()
    return true
  end
  return false
end

-- The plugin beside this file.
local plugin = debug.getinfo(1, "S").source:match("^@(.*)/[^/]*$") .. "/backdrop.so"

return function()
-- Native code loads only while Hyprland starts, when its first config loads
-- come before it knows any screen, and stays loaded on every load after: a
-- load into a running Hyprland once hung the desktop (2026-10-28), so an
-- install in a session takes effect at the next login. Hyprland unloads a
-- plugin no config load names, so this runs for every theme.
local loaded = false
for _, p in ipairs(hl.get_loaded_plugins()) do
  loaded = loaded or p.name == "backdrop"
end
if loaded or #hl.get_monitors() == 0 then
  hl.plugin.load(plugin)
end

local shader = io.open(theme .. "/backdrop.frag")
if not shader then
  return
end
shader:close()

local colors = {}
local file = io.open(theme .. "/colors.toml")
if file then
  for line in file:lines() do
    local key, value = line:match('^%s*([%w_]+)%s*=%s*"(.-)"')
    if key then
      colors[key] = value
    end
  end
  file:close()
end

-- An accent "#rrggbb" as rgba with the given alpha, for the glow.
local function glow(alpha)
  return "rgba(" .. (colors.accent or "#ffffff"):sub(2) .. alpha .. ")"
end

-- Every window is glass over the backdrop: its background turns to glass and
-- its text stays opaque. The plugin draws that in Hyprland's window
-- shader at the theme's glass, in the version Hyprland uses for windows it
-- blurs, which is the one use_shader_blur_blend selects. Hyprland blurs only
-- behind windows it can see through, so glass windows are 0.999 opaque: no
-- visible fade, but blurred behind. Browsers and Chromium web apps stay solid
-- with blur off: on Wayland their ARGB buffers would otherwise still enter the
-- blur shader at opacity 1 and turn dark webpage and image pixels into glass.
-- Terminals keep their text crisp the same way; Glassy mode clears their
-- background.
local solid = (tonumber(colors.glass) or 0.85) >= 1
local opaque = toggle_on("window-opaque") or solid
local no_anim = toggle_on("no-animations")
local corners_set = toggle_on("corners-rounded") or toggle_on("corners-sharp")
local elev = colors.elevation or "glow"
local shadow_color = elev == "glow" and glow("40") or (elev == "flat" and "rgba(12161c22)" or "rgba(12161c36)")
local shadow_inactive = elev == "glow" and glow("10") or "rgba(12161c16)"
local theme_radius = tonumber(colors.radius)

if solid then
  -- An opaque film (glass = "1") keeps every window solid over the live
  -- backdrop, overriding Omarchy's default terminal/app transparency.
  o.window(".*", { opacity = "1 1", no_blur = true, tag = "-transparent-window" })
elseif not opaque and not no_anim then
  require("default.hypr.glass")()
  o.transparent_window(".*", "0.999 0.999")
  o.transparent_window({ tag = "terminal" }, "0.999 0.999")
  local function solid_browser(match)
    o.window(match, { opacity = "1 1", no_blur = true, tag = "-transparent-window" })
  end
  solid_browser({ tag = "chromium-based-browser" })
  solid_browser({ tag = "firefox-based-browser" })
  solid_browser("^(chrome|chromium|brave|msedge|vivaldi)-.*")
end

-- Room around and between the windows for the backdrop's light to play in,
-- in proportion to the screen: 64 px for each 1440 of the smallest screen's
-- shorter side, the side a column of windows runs out of (64 at 2304x1440,
-- 48 at 1920x1080, 34 at 1366x768).
local function room()
  local short
  for _, m in ipairs(hl.get_monitors()) do
    local side = math.min(m.width, m.height) / m.scale
    short = math.min(short or side, side)
  end
  return math.floor((short or 1440) * 64 / 1440 + 0.5)
end
local gaps = room()
-- Which gaps are still film.lua's: none of the config after it has set them.
local ours = { gaps_out = true, gaps_in = true }
-- gaps_in is each window's side of the gap, so half of gaps_out makes the
-- space between windows match the screen's edge.
local function space(config)
  config({ general = { gaps_out = ours.gaps_out and gaps or nil, gaps_in = ours.gaps_in and gaps // 2 or nil } })
end
space(hl.config)

-- Hyprland loads its config before it knows its screens, so the gaps that are
-- still film.lua's follow the screens as they come and change. The user's
-- config, the toggles and anything later set gaps through hl.config, which
-- notes it; Lua starts afresh at every load, and so does this.
local config = hl.config
function hl.config(values)
  local general = type(values) == "table" and values.general
  if type(general) == "table" then
    ours.gaps_out = ours.gaps_out and general.gaps_out == nil
    ours.gaps_in = ours.gaps_in and general.gaps_in == nil
  end
  return config(values)
end
hl.on("monitor.layout_changed", function()
  if room() ~= gaps then
    gaps = room()
    space(config)
  end
end)

hl.config({
  -- Shadow follows the theme's elevation (glow vs bevel/shadow/flat), and
  -- rounding follows colors.toml's radius unless a Corners toggle is active.
  decoration = {
    rounding = (not corners_set and theme_radius) and theme_radius or nil,
    shadow = not no_anim and { enabled = true, range = 22, render_power = 3, color = shadow_color, color_inactive = shadow_inactive } or nil,
  },
  render = { use_shader_blur_blend = not opaque and not no_anim },
})
-- A light frost: text on the glass is opaque, so nothing behind it competes,
-- and the backdrop's lines should read through (the heavier 8 x 3 frost
-- smeared Tron's grid to black). Omarchy's glass toggles load after the theme
-- and set their own, so this is set once the whole config has loaded.
-- Glassy mode also fades Files whole, text included; under a film theme its
-- background turns to glass like every other window's instead.
-- A light film's frost keeps its light: Omarchy's glass dims the blur to 0.75,
-- which on white glass leaves apps' dimmed secondary text under 4.5:1
-- (Oblivion); a dark film keeps Omarchy's dimming.
local frost = { size = tonumber(colors.frost) or 3, passes = 2, brightness = colors.mode == "light" and 1 or nil }
hl.on("config.reloaded", function()
  if not solid and not no_anim then
    hl.config({ decoration = { blur = frost } })
  end
  if not opaque and not no_anim then
    o.window("org\\.gnome\\.Nautilus", { opacity = "0.999 0.999" })
  end
  if solid then
    -- Opaque films skip frosted glass on shell strips too, so empty dock and
    -- notification layers do not trigger a full-screen live blur at rest.
    hl.layer_rule({ match = { namespace = "^omarchy-(bar|dock|notifications|background)$" }, blur = false })
    return
  end
  -- A shell surface's card is glass, and its scrim stays a plain dim over
  -- the screen. The shell draws its scrims 0.5 to 0.78 opaque and its cards
  -- 0.95 to 1, and a layer pixel's share of glass and frost rises smoothly
  -- with its own alpha from a layer's ignore_alpha, here 0.8, above every
  -- scrim, to 0.95, so a card fading in passes through every look between
  -- (Omarchy's 0.3, set after the theme, would frost the scrims).
  hl.layer_rule({ match = { namespace = ".*" }, xray = true, ignore_alpha = 0.8 })
  -- Every surface of Omarchy's shell is glass, as every window is, also those
  -- Glassy mode's list leaves out (the launcher). Its wallpaper is not: a
  -- bottom or background layer always blurs live (#11). A surface over the
  -- windows frosts what is under it, the windows too, by Hyprland's live
  -- blur, every frame it is drawn. The bar keeps the room it takes, so only
  -- the world is under it, and the dock and the notifications' strip stay
  -- mapped while empty, where a live blur would run at rest (#37): these read
  -- the world's frost the backdrop makes (specs/smoothness.md, "Frame budget").
  hl.layer_rule({ match = { namespace = "^omarchy-.*" }, blur = true, xray = false })
  hl.layer_rule({ match = { namespace = "^omarchy-(bar|dock|notifications)$" }, xray = true })
  hl.layer_rule({ match = { namespace = "^omarchy-background$" }, blur = false })
end)
end
