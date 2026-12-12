"""The themes a person tunes on the desktop they change: where each is, the
family it is shown in, what an edit may set, the one door every change to a
theme goes through (both Theme Studios call it: the shell panel by
tools/studio-ctl, the browser by tools/studio), and the theme's versions.

A theme is read where Omarchy stages it from: the user's folder (a link into
a checkout followed and edited there), else this checkout's, else Omarchy's
own, which is never written: its colors.toml is copied into the user's folder
first, which Omarchy lays over its own.

Every change (`edit`) is a version, in
~/.local/state/omarchy-cinema/versions/<slug>.jsonl: one JSON line a change,
the files it wrote and their text after it (null for a file taken away). The
first line is the theme as the Studio found it, and a change made to the
files outside the Studio becomes a version of its own before the next one, so
every state the theme was in can be put back. Undo puts back the version
before the one the theme is now, counted from the one a restore put back.

A preview (`preview`) is the one write that is no version: a control being
dragged, written into the applied theme as Omarchy staged it, which Hyprland
shows at once.
"""

import fcntl
import importlib.util
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import tomllib
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

import materials

ROOT = Path(__file__).resolve().parent.parent
CHECKOUT = ROOT / "themes"
LENSES = ROOT / "lenses"
STOCK = Path(os.environ.get("OMARCHY_PACKAGED_THEMES_PATH") or "/usr/share/omarchy/themes")
USER_THEMES = Path.home() / ".config/omarchy/themes"
STATE = Path.home() / ".local/state/omarchy"
STAGED = STATE / "current/theme"
VERSIONS = Path.home() / ".local/state/omarchy-cinema/versions"
FOOT_HOOK = Path.home() / ".config/omarchy/hooks/theme-set.d/omarchy-cinema-foot"
SLUG = re.compile(r"[a-z0-9][a-z0-9-]{0,47}")
RELOAD_EVERY = 0.12


class Refused(ValueError):
    """An edit the door will not make, and why, in words for the person."""


_builder = None


def builder():
    """tools/theme-build.py, loaded on first use, so a preview never waits
    for it."""
    global _builder
    if _builder is None:
        spec = importlib.util.spec_from_file_location("theme_build", ROOT / "tools/theme-build.py")
        _builder = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(_builder)
    return _builder


# ---- What an edit may set

def number(lo, hi, step, default):
    return {"kind": "number", "min": lo, "max": hi, "step": step, "default": default}


def choice(default, *options):
    return {"kind": "choice", "options": list(options), "default": default}


COLOUR = {"kind": "colour"}
INKS = ("background", "dark_background", "darker_background", "lighter_background", "selection",
        "foreground", "muted", "dark_foreground", "light_foreground", "bright_foreground",
        "accent", "active_border_color", "active_tab_background")
SYNTAX = ("red", "orange", "yellow", "green", "cyan", "blue", "magenta", "brown",
          "bright_red", "bright_yellow", "bright_green", "bright_cyan", "bright_blue", "bright_magenta")
# Each setting either Studio sets, and what its value must be: a number on
# its span (the span the engine clamps it to, plugin/main.cpp's
# MATERIAL_KEYS, film.lua and theme-build.py, and its value with no setting),
# one of its words, a colour, a Hyprland border, or a material or lens that
# exists. Glass starts at 0.2: under it no text on the glass holds 4.5:1.
FIELDS = {
    "mode": choice("dark", "dark", "light"),
    "material": {"kind": "material"},
    "lens": {"kind": "lens"},
    "light_angle": number(0, 359, 1, 135),
    **{k: COLOUR for k in INKS + SYNTAX},
    "hyprland_active_border": {"kind": "border"},
    "hyprland_inactive_border": {"kind": "border"},
    "glass": number(0.2, 1, 0.01, 0.85),
    "frost": number(0, 8, 1, 3),
    "reach": number(0, 1200, 50, 600),
    "tooth": number(0, 1, 0.01, 0),
    "tooth_scale": number(1, 32, 0.5, 1),
    "tooth_stretch": number(0, 1, 0.01, 0),
    "tooth_order": number(0, 1, 0.01, 0),
    "specular": number(0, 1, 0.01, 0),
    "gloss": number(0, 1, 0.01, 0),
    "rim": number(-1, 1, 0.01, 0),
    "rim_width": number(1, 64, 1, 4),
    "refract": number(0, 1, 0.01, 0),
    "emission": number(0, 1, 0.01, 0),
    "radius": number(0, 24, 1, 0),
    "rounding_power": number(2, 5, 0.1, 2),
    "elevation": choice("flat", "flat", "bevel", "shadow", "glow"),
    "shadow_sharp": choice("false", "false", "true"),
    "motion": choice("glide", "glide", "snap", "spring", "step"),
    "density": choice("balanced", "tight", "balanced", "airy"),
    "control_shape": choice("match", "match", "pill"),
    "line": choice("foreground", "foreground", "accent"),
    "line_width": choice("1", "1", "2"),
    "label_font": choice("mono", "mono", "sans"),
    "label_case": choice("none", "none", "upper"),
    "label_tracking": number(0, 0.2, 0.01, 0.04),
    "label_weight": choice("500", "300", "400", "500", "600", "700"),
    "alert": choice("red", "red", "orange", "yellow", "cyan", "accent", "foreground"),
}
# What a material may hold: every setting that is no colour and names no
# material or lens (SPEC.md, "Materials").
MATERIAL_KEYS = {k for k, f in FIELDS.items() if f["kind"] in ("number", "choice") and k != "mode"}
# The surface: what no app's palette reads, so a change to it alone rebuilds
# no folder icon and refreshes no app.
SURFACE = {"glass", "frost", "refract", "specular", "rim", "tooth", "radius", "light_angle"}
# What a preview may show: the surface, and the inks the engine reads.
PREVIEW = SURFACE | {"background", "accent", "muted"}
ENGINE = PREVIEW - {"radius"}
HEX = re.compile(r"#[0-9a-fA-F]{6}")
BORDER = re.compile(r"(?:rgba?\([0-9a-fA-F]{6,8}\)\s*)+(?:\d{1,3}deg)?")


def checked(key, value, *, snap=True):
    """A value for key as colors.toml holds it; None takes the key out."""
    key = materials.ALIASES.get(key, key)
    field = FIELDS.get(key)
    if field is None:
        raise Refused(f"{key!r} is not a setting the Studio sets")
    if value is None or value == "":
        return None
    kind = field["kind"]
    if kind == "number":
        try:
            n = float(value)
        except (TypeError, ValueError):
            raise Refused(f"{key} must be a number") from None
        if not field["min"] <= n <= field["max"]:
            raise Refused(f"{key} must be between {field['min']} and {field['max']}")
        # A material captures the existing number, even between slider stops.
        if not snap:
            return str(int(n)) if n.is_integer() else str(n)
        return f"{round(round(n / field['step']) * field['step'], 6):g}"
    text = str(value) if isinstance(value, (str, int)) else ""
    ok = {
        "choice": lambda: text in field["options"],
        "colour": lambda: HEX.fullmatch(text),
        "border": lambda: BORDER.fullmatch(text),
        "material": lambda: materials.NAME.fullmatch(text) and materials.material(text),
        "lens": lambda: text in lens_names(),
    }[kind]()
    if not ok:
        raise Refused(f"{key} cannot be {value!r}")
    return text.lower() if kind == "colour" else text


# ---- Where themes are, and which a person is offered

def active_slug():
    try:
        return (STATE / "current/theme.name").read_text().strip()
    except OSError:
        return ""


def locate(slug):
    """(folder, stock): where a theme's colors.toml is, and whether that is
    Omarchy's own folder, read only."""
    if not SLUG.fullmatch(slug or ""):
        raise Refused(f"no theme {slug!r}")
    for folder in ((USER_THEMES / slug).resolve(), CHECKOUT / slug, STOCK / slug):
        if (folder / "colors.toml").is_file():
            return folder, folder == STOCK / slug
    raise Refused(f"no theme {slug!r}")


def offered(slug):
    """Whether Omarchy offers the theme on this machine: one made for other
    hardware is not, as omarchy-theme-list reads it."""
    if (USER_THEMES / slug).exists() or not (STOCK / slug / "hardware").is_file():
        return True
    return bool(shutil.which("omarchy-theme-available")) and subprocess.run(
        ["omarchy-theme-available", slug], capture_output=True).returncode == 0


def families():
    """themes/families.toml: each family's title and themes, in order."""
    return tomllib.loads((CHECKOUT / "families.toml").read_text())


def label(slug):
    return slug.replace("-", " ").title()


def is_film(folder, settings, named):
    """film.lua's rule (tools/film): a backdrop.frag, a material.toml, or a
    lens or material named."""
    return (folder / "backdrop.frag").is_file() or named or bool(materials.NAME.fullmatch(settings.get("lens", "")))


def catalog():
    """Every theme Omarchy offers here, in family order and by name within
    one: its family, mode, material, world, and whether it is applied."""
    active, data = active_slug(), families()
    fams = {slug: (key, fam["title"]) for key, fam in data.items() for slug in fam["themes"]}
    order = [*data, "omarchy", "yours"]
    slugs = {d.name for base in (USER_THEMES, CHECKOUT, STOCK) if base.is_dir() for d in base.iterdir()
             if SLUG.fullmatch(d.name) and (d / "colors.toml").is_file()}
    out = []
    for slug in slugs:
        if not offered(slug):
            continue
        folder, stock = locate(slug)
        settings, named = materials.settings(folder)
        family, title = fams.get(slug) or (("omarchy", "Omarchy") if (STOCK / slug).is_dir() else ("yours", "Yours"))
        live = is_film(folder, settings, named)
        material = materials.name_of(materials.read(folder / "colors.toml"), materials.read(folder / "material.toml"))
        out.append({
            "slug": slug, "label": label(slug), "family": family, "familyTitle": title,
            "mode": "light" if settings.get("mode") == "light" else "dark",
            "material": material, "world": world(folder, settings), "live": live,
            "accent": settings.get("accent", ""), "background": settings.get("background", ""),
            "stockOnly": stock, "active": slug == active,
            "description": " · ".join([title, "Light" if settings.get("mode") == "light" else "Dark",
                                       material.replace("-", " ") if material else "no material"]
                                      + ([] if live else ["still"])),
        })
    out.sort(key=lambda t: (order.index(t["family"]), t["label"]))
    return out


# ---- Lenses, materials and a theme's world

def lens_names():
    return sorted(p.stem for p in LENSES.glob("*.frag"))


def lenses():
    """The engine's lenses, each with its title and first sentence (its
    header comment, "// Woodblock Sea (lens, from Kanagawa): the ...")."""
    out = []
    for path in sorted(LENSES.glob("*.frag")):
        head = []
        for line in path.read_text().splitlines()[1:]:
            if not line.startswith("//"):
                break
            head.append(line[2:].strip())
        text = " ".join(head)
        m = re.match(r"^([^(:.]+?)\s*(?:\(([^)]*)\))?[:.]\s*(.*)$", text)
        title, origin, rest = (m.group(1), m.group(2) or "", m.group(3)) if m else (path.stem, "", text)
        sentence = re.split(r"(?<=[.!?;:])\s", rest, maxsplit=1)[0].rstrip(";:")
        out.append({"name": path.stem, "title": title, "origin": origin.replace("lens, ", "").replace("lens", "").strip(), "description": sentence})
    return out


def lens_source(name):
    path = LENSES / f"{name}.frag"
    return path.read_text() if materials.NAME.fullmatch(name or "") and path.is_file() else None


def world(folder, settings):
    """The film a theme's backgrounds without a sibling .frag draw
    (tools/film): its lens, else its backdrop.frag, else the still lens."""
    lens = settings.get("lens", "")
    if lens in lens_names():
        return lens
    return "backdrop.frag" if (folder / "backdrop.frag").is_file() else "still"


def material_catalog():
    """Every material a theme can name: the engine's and the user's, each
    with its settings as the rule reads them (engine file under user file),
    where it comes from, and the line its file opens with."""
    user = materials.user_materials()
    names = {p.stem for d in (materials.ENGINE, user) if d.is_dir() for p in d.glob("*.toml") if materials.NAME.fullmatch(p.stem)}
    out = []
    for name in sorted(names):
        builtin = (materials.ENGINE / f"{name}.toml").is_file()
        own = (user / f"{name}.toml").is_file()
        first = ((user if own else materials.ENGINE) / f"{name}.toml").read_text().split("\n", 1)[0]
        base = re.search(r"\bstarted from ([a-z0-9-]+)", first)
        out.append({
            "name": name, "label": label(name),
            "source": "builtin" if builtin else "user",
            "customized": builtin and own,
            "base": base.group(1) if base else None,
            "description": re.sub(r"^#\s*[^:]*:\s*", "", first) if first.startswith("#") else "",
            "settings": materials.material(name),
        })
    return out


def resolve(colors, own):
    """A theme's settings by the engine's rule (tools/materials.py), what
    its colors.toml leaves to the layers under it (inherited), and which
    layer each key comes from: colors, theme (material.toml), user or
    builtin."""
    name = materials.name_of(colors, own)
    inherited = materials.merge({"material": colors["material"]} if "material" in colors else {}, own)
    inherited.pop("material", None)
    engine = materials.read(materials.ENGINE / f"{name}.toml") if name else {}
    user = materials.read(materials.user_materials() / f"{name}.toml") if name else {}
    layer = {k: "theme" if k in own else "user" if k in user else "builtin" for k in inherited if k in own or k in user or k in engine}
    resolved = materials.merge(colors, own)
    return resolved, inherited, {k: "colors" if k in colors else layer[k] for k in resolved}, layer


# The contrasts each Studio shows, and the floor theme-build.py holds each to.
FLOORS = {"fgOnGlass": 4.5, "mutedOnGlass": 4.5, "onAccent": 4.5, "focusOnGlass": 3, "minGlassGap": 10}


def look(slug, colors, own):
    """What the theme looks like with these colors.toml settings over its
    material.toml (`own`): its settings and where each comes from, its
    contract, its flat tokens and its contrasts."""
    tb = builder()
    colors = {k: str(v) for k, v in colors.items() if v is not None and str(v) != ""}
    resolved, inherited, sources, layer = resolve(colors, own)
    contract, flat = tb.resolve_material(resolved, slug)
    glasses = [contract["glass"][k] for k in ("base", "raised", "sunken", "deep")]
    surfaces = [contract["surface"][k] for k in ("base", "hover", "selected", "muted", "overlay")]
    return {
        "resolved": resolved, "inherited": inherited, "sources": sources, "inheritedSources": layer,
        "material": materials.name_of(colors, own), "contract": contract, "flat": flat,
        "metrics": {
            "fgOnGlass": round(min(tb.contrast(contract["text"]["base"], g) for g in glasses), 2),
            "mutedOnGlass": round(min(tb.contrast(contract["text"]["muted"], g) for g in glasses), 2),
            "onAccent": round(tb.contrast(contract["text"]["onAccent"], contract["accent"]["fill"]), 2),
            "focusOnGlass": round(tb.contrast(contract["focus"], contract["glass"]["base"]), 2),
            "minGlassGap": int(min(tb.glass_gap(s, glasses) for s in surfaces)),
        },
        "floors": FLOORS,
    }


def wallpaper_dirs(folder):
    """Where a theme's backgrounds are: its own, the user's for it, and the
    stock theme's of its name (SPEC.md, "The wallpaper")."""
    return (folder / "backgrounds", Path.home() / ".config/omarchy/backgrounds" / folder.name, STOCK / folder.name / "backgrounds")


def wallpapers(folder):
    found = []
    for base in wallpaper_dirs(folder):
        if base.is_dir():
            for p in sorted(base.iterdir()):
                if p.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp") and p.name != "omarchy.webp" and p.name not in found:
                    found.append(p.name)
    return found


# ---- The theme's files, and its versions

def own_files(folder):
    """The theme's own files the Studio writes, by name, and their text."""
    names = ["colors.toml", "material.toml", "backdrop.frag"]
    if (folder / "backgrounds").is_dir():
        names += [f"backgrounds/{p.name}" for p in sorted((folder / "backgrounds").glob("*.frag"))]
    return {n: (folder / n).read_text() for n in names if (folder / n).is_file()}


def writable(name):
    return name in ("colors.toml", "material.toml", "backdrop.frag") or bool(re.fullmatch(r"backgrounds/[a-z0-9][a-z0-9._-]{0,63}\.frag", name))


@contextmanager
def history(slug, write=False):
    """The panel and browser share one log. Hold its lock from reading the
    theme through publishing it so neither editor can overwrite the other."""
    if not SLUG.fullmatch(slug or ""):
        raise Refused(f"no theme {slug!r}")
    path = VERSIONS / f"{slug}.jsonl"
    if not write and not path.exists():
        yield None, []
        return
    if write:
        VERSIONS.mkdir(parents=True, exist_ok=True)
    with path.open("a+" if write else "r", encoding="utf-8") as log:
        fcntl.flock(log, fcntl.LOCK_EX if write else fcntl.LOCK_SH)
        log.seek(0)
        yield log, [json.loads(line) | {"id": n} for n, line in enumerate(log)]


def files_at(entries, version):
    """The theme's files as they were at a version: for each, the text the
    latest version up to it wrote."""
    out = {}
    for entry in entries[:version + 1]:
        out.update(entry["files"])
    return {k: v for k, v in out.items() if v is not None}


def changes(before, after):
    return {k: after.get(k) for k in before.keys() | after.keys() if before.get(k) != after.get(k)}


def record(log, entries, label, files, restores=None):
    """One version more: the files a change wrote, and when."""
    entry = {"at": datetime.now().astimezone().isoformat(timespec="seconds"), "label": label, "files": files}
    if restores is not None:
        entry["restores"] = restores
    log.write(json.dumps(entry) + "\n")
    log.flush()
    entries.append(entry | {"id": len(entries)})


def origin(entry):
    return entry.get("restores", entry["id"])


def previous(entries):
    return origin(entries[-1]) - 1 if entries and origin(entries[-1]) > 0 else None


def versions(slug, limit=40):
    """The theme's versions, newest first, and which Undo would put back."""
    with history(slug) as (_, entries):
        target = previous(entries)
    return {
        "versions": [{"id": e["id"], "at": e["at"], "label": e["label"], "current": e is entries[-1]} for e in reversed(entries[-limit:])],
        "undo": target,
    }


def editable(slug):
    """The theme's folder to write, Omarchy's colors.toml copied into the
    user's first when only Omarchy has it."""
    folder, stock = locate(slug)
    if stock:
        mine = USER_THEMES / slug
        mine.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(folder / "colors.toml", mine / "colors.toml")
        folder = mine
    return folder


def check_shader(name, text):
    """Check the contract and compile with the same engine as tools/check-film."""
    if not isinstance(text, str) or not text.startswith("// omarchy-cinema contract"):
        raise Refused(f"{name}: its first line must be // omarchy-cinema contract <n>")
    if not shutil.which("glslangValidator"):
        raise Refused("Install glslang to check shaders before saving them")
    with tempfile.NamedTemporaryFile(mode="w", suffix=".frag") as tmp:
        tmp.write(text)
        tmp.flush()
        done = subprocess.run([str(ROOT / "tools/check-film"), tmp.name], capture_output=True, text=True)
    if done.returncode != 0:
        raise Refused(f"{name} does not compile: " + " ".join((done.stderr or done.stdout).replace(tmp.name, name).split())[:600])


def describe(patch, texts):
    words = [f"{k} {v}" if v is not None else f"{k} reset" for k, v in patch.items()] + sorted(texts)
    return ", ".join(words)[:120] or "change"


def edit(slug, patch=None, texts=None, label=None, refresh=True):
    """The one door every change to a theme goes through: each setting
    checked, the theme's files written, the change kept as a version, the
    files built from colors.toml, and the desktop shown it when the theme is
    applied. A patch's "_clear" lists keys to take out with it (a material
    picked lands whole). `texts` are whole files: shaders, which must
    compile, and material.toml."""
    patch = dict(patch or {})
    clear = patch.pop("_clear", [])
    if not isinstance(clear, list) or not all(isinstance(k, str) and re.fullmatch(r"[a-z0-9_]+", k) for k in clear):
        raise Refused("_clear is a list of setting names")
    settings = {materials.ALIASES.get(k, k): None for k in clear}
    for key, value in patch.items():
        settings[materials.ALIASES.get(key, key)] = checked(key, value)
    texts = dict(texts or {})
    for name, text in texts.items():
        if not writable(name) or name == "colors.toml":
            raise Refused(f"the Studio does not write {name!r} whole")
        if name.endswith(".frag") and text is not None:
            check_shader(name, text)

    with history(slug, write=True) as (log, entries):
        return write_version(slug, log, entries, settings, texts, label or describe(patch, texts), refresh)


def write_version(slug, log, entries, settings, texts, label, refresh, restores=None):
    folder = editable(slug)
    before = own_files(folder)
    if not entries:
        record(log, entries, "As found", before)
    elif outside := changes(files_at(entries, len(entries) - 1), before):
        record(log, entries, "Changed outside the Studio", outside)
    after = dict(before) | texts
    if settings:
        text = before.get("colors.toml", "")
        after["colors.toml"] = materials.serialize(text, {k: v for k, v in (materials.parse(text) | settings).items() if v is not None})
    after = {k: v for k, v in after.items() if v is not None}
    changed = changes(before, after)
    if not changed:
        return folder
    for name, text in changed.items():
        if text is None:
            (folder / name).unlink(missing_ok=True)
        else:
            (folder / name).parent.mkdir(parents=True, exist_ok=True)
            materials.write_atomic(folder / name, text)
    record(log, entries, label, changed, restores)
    # A restore has no slider patch. Classify the files it actually changed.
    surface = changed.keys() == {"colors.toml"} and surface_only(folder, before["colors.toml"], after["colors.toml"])
    publish(slug, folder, surface, refresh)
    return folder


def restore(slug, version, refresh=True):
    """Restore a numbered version, or its predecessor for Undo."""
    with history(slug, write=True) as (log, entries):
        if version == "undo":
            version = previous(entries)
            if version is None:
                raise Refused(f"{label(slug)} has no change to undo")
        if type(version) is not int or not 0 <= version < len(entries):
            raise Refused(f"{slug} has no version {version!r}")
        entry = entries[version]
        folder, _ = locate(slug)
        target = files_at(entries, version)
        texts = {k: target.get(k) for k in own_files(folder).keys() | target.keys() if writable(k)}
        when = datetime.fromisoformat(entry["at"]).strftime("%H:%M")
        return write_version(slug, log, entries, {}, texts, f"Back to {entry['label']} ({when})", refresh, origin(entry))


def save_material(name, base, scope, settings, slug=""):
    """A material of the user's own (~/.config/omarchy/materials/<name>.toml)
    or the theme's own (its material.toml, on `base`, through the door):
    only the keys a material holds, each checked as an edit checks it. A
    library material holds every setting, its base's under its own, since
    the rule gives a user's file no base; a theme's names its base and holds
    what differs."""
    if not SLUG.fullmatch(name or ""):
        raise Refused("A material's name is lowercase letters, digits and hyphens (e.g. my-glaze)")
    if base and not (SLUG.fullmatch(base) and materials.material(base)):
        raise Refused(f"No material '{base}' to start from")
    if scope not in ("user", "theme") or not isinstance(settings, dict):
        raise Refused("Scope is user or theme")
    own = {}
    for key, value in settings.items():
        if key not in MATERIAL_KEYS:
            raise Refused(f"'{key}' is not a material setting")
        if (v := checked(key, value, snap=False)) is not None:
            own[key] = v
    head = f"# {name.replace('-', ' ').capitalize()}: made in Theme Studio" + (f", started from {base}" if base else "") + ".\n"
    if scope == "theme":
        edit(slug, {"material": None, "_clear": list(own)},
             texts={"material.toml": head + (f'base = "{base}"\n' if base else "") + "".join(f'{k} = "{v}"\n' for k, v in own.items())},
             label=f"material.toml on {base or 'nothing'}")
        return locate(slug)[0] / "material.toml"
    folder = materials.user_materials()
    merged = {k: v for k, v in ((materials.material(base) if base else {}) | own).items() if k in MATERIAL_KEYS}
    folder.mkdir(parents=True, exist_ok=True)
    materials.write_atomic(folder / f"{name}.toml", head + "".join(f'{k} = "{v}"\n' for k, v in merged.items()))
    return folder / f"{name}.toml"


# ---- Building and showing

def surface_only(folder, before, after):
    old, new = materials.parse(before), materials.parse(after)
    if not changes(old, new).keys() <= SURFACE:
        return False
    # Crossing into or out of opaque glass also changes terminal settings.
    material = materials.read(folder / "material.toml")
    try:
        was, now = (float(materials.merge(values, material).get("glass", 0.85)) >= 1 for values in (old, new))
        return was == now
    except ValueError:
        return False


def build(folder):
    """The files colors.toml makes, Omarchy's own winning where it keeps
    one (theme-build.py's TARGETS)."""
    tb = builder()
    _, files = tb.generate_files(folder)
    stock = STOCK / folder.resolve().name
    for name, stock_wins in tb.TARGETS:
        if stock_wins and (stock / name).is_file():
            files.pop(name, None)
            (folder / name).unlink(missing_ok=True)
    for name, content in files.items():
        materials.write_atomic(folder / name, content)
    return list(files)


def rebuild(folder):
    """Every file a theme's colors.toml makes: its app themes, its folder
    icons, and its dictation popup's QML."""
    written = build(folder)
    subprocess.run([sys.executable, str(ROOT / "tools/folders.py"), str(folder)], check=False, capture_output=True)
    osd = folder / f"osd-{folder.name}"
    if (folder / "voxtype-osd.toml").is_file() and osd.is_dir():
        shutil.copy2(ROOT / "osd/FilmOsd.qml", osd / "FilmOsd.qml")
    return written


@contextmanager
def staged_theme(slug):
    """Use omarchy-theme-set's own lock. A switch cannot replace the
    staged directory between checking its name and writing its files."""
    lock = Path(os.environ.get("XDG_RUNTIME_DIR") or "/tmp") / "omarchy-theme-set.lock"
    with lock.open("a") as handle:
        fcntl.flock(handle, fcntl.LOCK_EX)
        yield bool(slug) and slug == active_slug()


def publish(slug, folder, surface, refresh):
    """The theme's files built after a change, and, when it is applied, the
    desktop shown it: a surface change restaged and Hyprland's config
    reloaded, any other through omarchy-theme-refresh, so every app takes
    its palette."""
    if surface:
        names = ["colors.toml", *build(folder)]
        if not refresh:
            return
        with staged_theme(slug) as active:
            if not active:
                return
            for name in names:
                if (STAGED / name).is_file():
                    materials.write_atomic(STAGED / name, (folder / name).read_text())
            hypr("/reload")
        return
    rebuild(folder)
    if refresh and slug == active_slug():
        subprocess.run(["omarchy-theme-refresh"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
        if FOOT_HOOK.is_file():
            subprocess.run(["bash", str(FOOT_HOOK)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)


def switch(slug):
    """The theme applied: a checkout's theme Omarchy has not been given is
    linked into the user's folder first, as ./install links it."""
    folder, _ = locate(slug)
    if folder == CHECKOUT / slug and not (USER_THEMES / slug).exists():
        USER_THEMES.mkdir(parents=True, exist_ok=True)
        (USER_THEMES / slug).symlink_to(folder)
    if not shutil.which("omarchy-theme-set"):
        raise Refused("omarchy-theme-set is not installed")
    done = subprocess.run(["omarchy-theme-set", slug], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    if done.returncode != 0:
        raise Refused(done.stderr.strip() or f"omarchy-theme-set {slug} failed")


def hypr(request):
    """Hyprland's answer on its socket, "" with no Hyprland to ask."""
    path = Path(os.environ.get("XDG_RUNTIME_DIR", "/nonexistent")) / "hypr" / os.environ.get("HYPRLAND_INSTANCE_SIGNATURE", "") / ".socket.sock"
    try:
        with socket.socket(socket.AF_UNIX) as s:
            s.settimeout(2)
            s.connect(str(path))
            s.sendall(request.encode())
            return b"".join(iter(lambda: s.recv(65536), b"")).decode(errors="replace")
    except OSError:
        return ""


# Whether the plugin in Hyprland reads the theme on `cinema live`, asked once
# a process; and when an older one last had Hyprland's config reloaded, which
# is held to once each RELOAD_EVERY seconds.
engine = {"live": True, "reloaded": -RELOAD_EVERY}


def tell_engine():
    """The plugin reads the staged theme again: at once where it answers
    `cinema live`; one loaded before it, until the next login, by a config
    reload, waited for so the latest preview always lands."""
    if engine["live"]:
        engine["live"] = not hypr("/cinema live").startswith("unknown")
        if engine["live"]:
            return
    time.sleep(max(0, engine["reloaded"] + RELOAD_EVERY - time.monotonic()))
    engine["reloaded"] = time.monotonic()
    hypr("/reload")


def show(changes):
    """Hyprland shows the staged theme's surface at once: the plugin reads it
    again with no cross-fade, and the corners and frost are set as film.lua
    sets them, the corners not while a Corners toggle holds them."""
    lua = []
    if "radius" in changes and not any((STATE / f"toggles/hypr/corners-{s}.lua").is_file() for s in ("rounded", "sharp")):
        lua.append(f"rounding = {changes['radius']}")
    if "frost" in changes:
        lua.append(f"blur = {{ size = {changes['frost']} }}")
    if lua:
        hypr(f"/eval hl.config({{ decoration = {{ {', '.join(lua)} }} }})")
    if changes.keys() & ENGINE:
        tell_engine()


def preview(slug, patch):
    """A control being dragged, shown: its settings in the applied theme as
    Omarchy staged it, and Hyprland told. The theme's own folder is written
    when the control is let go (edit)."""
    if not isinstance(patch, dict) or not patch:
        raise Refused("a preview is a JSON object of settings")
    shown = {}
    for key, value in patch.items():
        key = materials.ALIASES.get(key, key)
        if key not in PREVIEW or value is None or value == "":
            raise Refused(f"{key!r} is not a setting a preview shows")
        shown[key] = checked(key, value)
    colors = STAGED / "colors.toml"
    with staged_theme(slug) as active:
        if not active or not colors.is_file():
            return
        text = colors.read_text()
        materials.write_atomic(colors, materials.serialize(text, materials.parse(text) | shown))
        show(shown)
