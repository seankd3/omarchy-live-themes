#!/usr/bin/env python3
"""A theme's settings with its material under them (SPEC.md, "Materials"):
the same rule as plugin/materials.hpp and materials.lua, which
tools/check-materials holds them to.

Each file is colors.toml's flat `key = "value"` lines, or a bare number or
word as Omarchy's materials write them (`rounding_power = 3.5`). Later layers win:
1. the engine's materials/<name>.toml,
2. the user's ~/.config/omarchy/materials/<name>.toml,
3. the theme's own material.toml,
4. the theme's colors.toml.
<name> is colors.toml's `material`, else material.toml's `base`, and only
[a-z0-9-]+, so a name is never a path. grain, sheen and dispersion are the
older names of tooth, specular and refract, and surface_alpha Omarchy's name
for glass.

    tools/materials.py <theme-dir>   prints the settings as JSON
"""

import json
import os
import re
import sys
from pathlib import Path

ENGINE = Path(__file__).resolve().parent.parent / "materials"
LINE = re.compile(r'^\s*([a-z0-9_]+)\s*=\s*(?:"([^"]*)"|([A-Za-z0-9_.+-]+)\s*(?:#|$))')
NAME = re.compile(r"[a-z0-9-]+")
ALIASES = {"grain": "tooth", "sheen": "specular", "dispersion": "refract", "surface_alpha": "glass"}


def parse(text):
    """A file's text as its settings in order, by their current names."""
    out = {}
    for line in text.splitlines():
        if m := LINE.match(line):
            key = ALIASES.get(m.group(1), m.group(1))
            out.pop(key, None)
            out[key] = (m.group(2) if m.group(2) is not None else m.group(3)).strip()
    return out


def read(path):
    """A file's settings in order, by their current names; none for no file."""
    try:
        return parse(Path(path).read_text())
    except OSError:
        return {}


def user_materials():
    config = os.environ.get("XDG_CONFIG_HOME") or os.path.join(os.environ.get("HOME", ""), ".config")
    return Path(config) / "omarchy/materials"


def name_of(colors, own):
    """The material a theme rests on: colors.toml's, else material.toml's base;
    none for a name that is not [a-z0-9-]+."""
    name = colors.get("material", own.get("base", ""))
    return name if NAME.fullmatch(name) else ""


def material(name, engine=ENGINE):
    """A material's own settings: the engine's file under the user's."""
    return read(Path(engine) / f"{name}.toml") | read(user_materials() / f"{name}.toml") if NAME.fullmatch(name) else {}


def merge(colors, own, engine=ENGINE):
    """colors.toml's settings over material.toml's (own) over their material's."""
    return material(name_of(colors, own), engine) | {k: v for k, v in own.items() if k != "base"} | colors


def settings(theme, engine=ENGINE):
    """(settings, named): the theme's settings over its material's, and
    whether it names a material at all (a film, as film.lua reads it)."""
    theme = Path(theme)
    colors = read(theme / "colors.toml")
    own = read(theme / "material.toml")
    return merge(colors, own, engine), "material" in colors or (theme / "material.toml").is_file()


def text(theme):
    """The settings as colors.toml lines, for readers of colors.toml's text."""
    return "".join(f'{k} = "{v}"\n' for k, v in settings(theme)[0].items())


if __name__ == "__main__":
    merged, named = settings(sys.argv[1], *sys.argv[2:3])
    print(json.dumps({"named": named, "settings": dict(sorted(merged.items()))}, sort_keys=True))
