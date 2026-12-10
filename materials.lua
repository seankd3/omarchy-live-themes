-- A theme's settings with its material under them (SPEC.md, "Materials"):
-- the same rule as plugin/materials.hpp and tools/materials.py, which
-- tools/check-materials holds them to. Installed beside film.lua, which runs
-- it; the engine's materials/ sit beside it too.
--
-- Each file is colors.toml's flat `key = "value"` lines, or a bare number or
-- word as Omarchy's materials write them (`rounding_power = 3.5`). Later layers win:
-- the engine's materials/<name>.toml, the user's
-- ~/.config/omarchy/materials/<name>.toml, the theme's own material.toml,
-- and the theme's colors.toml. <name> is colors.toml's `material`, else
-- material.toml's `base`, and only [a-z0-9-]+, so a name is never a path.
-- grain, sheen and dispersion are the older names of tooth, specular and
-- refract, and surface_alpha Omarchy's name for glass.
--
--   dofile(".../materials.lua")(theme_dir [, engine_materials_dir])
--     returns the settings table, and whether the theme names a material

local here = debug.getinfo(1, "S").source:match("^@(.*)/[^/]*$") or "."
local ALIASES = { grain = "tooth", sheen = "specular", dispersion = "refract", surface_alpha = "glass" }

local function read(path)
  local out = {}
  local file = io.open(path)
  if not file then
    return out, false
  end
  for line in file:lines() do
    local key, value = line:match('^%s*([%l%d_]+)%s*=%s*"([^"]*)"')
    if not key then
      local rest
      key, value, rest = line:match("^%s*([%l%d_]+)%s*=%s*([%w_%.%+%-]+)%s*(.*)$")
      if rest and rest ~= "" and rest:sub(1, 1) ~= "#" then
        key = nil
      end
    end
    if key then
      out[ALIASES[key] or key] = value:match("^%s*(.-)%s*$")
    end
  end
  file:close()
  return out, true
end

local function over(into, from, skip)
  for key, value in pairs(from) do
    if key ~= skip then
      into[key] = value
    end
  end
end

return function(theme, engine)
  engine = engine or (here .. "/materials")
  local config = os.getenv("XDG_CONFIG_HOME")
  if not config or config == "" then
    config = (os.getenv("HOME") or "") .. "/.config"
  end
  local colors = read(theme .. "/colors.toml")
  local own, local_file = read(theme .. "/material.toml")
  local name = colors.material or own.base or ""
  local merged = {}
  if name:match("^[a-z0-9-]+$") then
    over(merged, (read(engine .. "/" .. name .. ".toml")))
    over(merged, (read(config .. "/omarchy/materials/" .. name .. ".toml")))
  end
  over(merged, own, "base")
  over(merged, colors)
  return merged, colors.material ~= nil or local_file
end
