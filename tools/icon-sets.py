#!/usr/bin/env python3
"""Writes Omarchy icon sets of material tiles: each app's glyph from the
papercraft set, laid in a tile of glass, of HUD obsidian or of porcelain.

    tools/icon-sets.py [--source DIR] [--out DIR] [--sets glass,hud,porcelain]
                       [--fill-gaps]
    tools/icon-sets.py --list-gaps [--source DIR]

A set is M tiles by N glyphs: the tiles are the SHELLS below, the glyphs every
<icon name>.svg.tpl in --source (Omarchy's papercraft set). Each output is a
template Omarchy draws in the applied theme's colors, as it draws its own sets,
so one set follows every theme: `omarchy icons set glass`.

--fill-gaps also tiles each installed app whose Icon= has no glyph in the
source: its own SVG nested in the tile, or its PNG on a tinted badge. Such an
app shows its drawing in the theme's material instead of standing out unstyled.
--list-gaps prints those apps, with the icon each resolves to, so a vector
glyph can go to Omarchy's papercraft set upstream.

Each set is written whole beside the old one and renamed over it, so a draw of
the set never reads half of it. A set directory without .omarchy-live-themes
in it is a user's own, and stays.
"""

import argparse
import base64
import math
import os
import re
import shutil
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path
from string import Template
from xml.sax.saxutils import escape, quoteattr

SVG = "http://www.w3.org/2000/svg"
XLINK = "http://www.w3.org/1999/xlink"
STAMP = ".omarchy-live-themes"
SOURCE = Path(os.environ.get("OMARCHY_PATH", "/usr/share/omarchy")) / "icons/papercraft"
HOME = Path.home()
OUT = HOME / ".config/omarchy/icons"
# Omarchy links its drawn icons here; an icon that is one of them is no app's own.
DRAWN = (HOME / ".local/state/omarchy").resolve()


def superellipse(cx, cy, r, n=5.0, points=72):
    """The squircle of exponent n around (cx, cy), as a closed cubic path."""
    pts = []
    for i in range(points):
        t = 2 * math.pi * i / points
        c, s = math.cos(t), math.sin(t)
        pts.append((cx + r * math.copysign(abs(c) ** (2 / n), c), cy + r * math.copysign(abs(s) ** (2 / n), s)))
    d = [f"M{pts[0][0]:.2f} {pts[0][1]:.2f}"]
    for i in range(points):
        p0, p1, p2, p3 = (pts[(i + k) % points] for k in (-1, 0, 1, 2))
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d.append(f"C{c1[0]:.2f} {c1[1]:.2f} {c2[0]:.2f} {c2[1]:.2f} {p2[0]:.2f} {p2[1]:.2f}")
    return "".join(d) + "Z"


def chamfer(x0, y0, x1, y1, c):
    """The octagon of a rectangle with its corners cut c deep."""
    return (f"M{x0 + c} {y0}H{x1 - c}L{x1} {y0 + c}V{y1 - c}L{x1 - c} {y1}"
            f"H{x0 + c}L{x0} {y1 - c}V{y0 + c}Z")


def rounded(x0, y0, x1, y1, r):
    return (f"M{x0 + r} {y0}H{x1 - r}A{r} {r} 0 0 1 {x1} {y0 + r}V{y1 - r}"
            f"A{r} {r} 0 0 1 {x1 - r} {y1}H{x0 + r}A{r} {r} 0 0 1 {x0} {y1 - r}"
            f"V{y0 + r}A{r} {r} 0 0 1 {x0 + r} {y0}Z")


# The tiles. Each is an SVG body around $glyph, in Omarchy's icon roles:
# icon_paper is the light neutral and icon_contrast the dark one in any theme,
# so a tile that wants to be dark or light whatever the theme draws from those,
# and one that follows the theme draws from icon_body. "scale" is the share of
# the 512 square a glyph's viewBox is fitted to, around "center"; "badge" is
# the face a PNG sits on; "remap" redraws glyph roles for the tile.
GLASS_FACE = superellipse(256, 246, 210)
GLASS_INNER = superellipse(256, 246, 203)
HUD_FACE = chamfer(46, 36, 466, 456, 78)
HUD_INNER = chamfer(62, 52, 450, 440, 71)
PORCELAIN_LIP = rounded(42, 32, 470, 460, 112)
PORCELAIN_FACE = rounded(54, 42, 458, 446, 102)

SHELLS = {
    "glass": {
        "scale": 0.66,
        "center": (256, 246),
        "badge": rounded(150, 140, 362, 352, 56),
        "remap": {},
        "body": Template(f"""
  <defs>
    <radialGradient id="omt-drop" cx="256" cy="458" r="200" gradientTransform="translate(0 458) scale(1 .16) translate(0 -458)" gradientUnits="userSpaceOnUse">
      <stop stop-color="{{{{ icon_contrast }}}}" stop-opacity=".45"/>
      <stop offset="1" stop-color="{{{{ icon_contrast }}}}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="omt-face" x1="0" y1="0" x2="0" y2="1">
      <stop stop-color="{{{{ mix icon_body icon_paper 16% }}}}"/>
      <stop offset="1" stop-color="{{{{ icon_body }}}}"/>
    </linearGradient>
    <radialGradient id="omt-caustic" cx="380" cy="400" r="300" gradientUnits="userSpaceOnUse">
      <stop stop-color="{{{{ icon_main }}}}" stop-opacity=".34"/>
      <stop offset="1" stop-color="{{{{ icon_main }}}}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="omt-lens" x1="0" y1="36" x2="0" y2="250" gradientUnits="userSpaceOnUse">
      <stop stop-color="#ffffff" stop-opacity=".34"/>
      <stop offset=".4" stop-color="#ffffff" stop-opacity=".08"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="omt-edge" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="#ffffff" stop-opacity=".95"/>
      <stop offset=".35" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset=".7" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity=".45"/>
    </linearGradient>
    <linearGradient id="omt-rim" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="#ffffff" stop-opacity=".95"/>
      <stop offset=".45" stop-color="{{{{ icon_edge }}}}" stop-opacity=".35"/>
      <stop offset="1" stop-color="{{{{ icon_main }}}}" stop-opacity=".9"/>
    </linearGradient>
  </defs>
  <ellipse cx="256" cy="458" rx="200" ry="32" fill="url(#omt-drop)"/>
  <path d="{GLASS_FACE}" fill="{{{{ icon_contrast }}}}" fill-opacity=".22" transform="translate(0 6)"/>
  <path d="{GLASS_FACE}" fill="url(#omt-face)"/>
  <path d="{GLASS_FACE}" fill="url(#omt-caustic)"/>
  <path d="{GLASS_FACE}" fill="{{{{ icon_main }}}}" fill-opacity=".1"/>
  <path d="{GLASS_INNER}" fill="url(#omt-lens)"/>
$glyph
  <path d="{GLASS_INNER}" fill="none" stroke="url(#omt-edge)" stroke-width="3"/>
  <path d="{GLASS_FACE}" fill="none" stroke="url(#omt-rim)" stroke-width="5"/>
"""),
    },
    "hud": {
        "scale": 0.6,
        "center": (256, 246),
        "badge": chamfer(150, 140, 362, 352, 34),
        "remap": {"{{ icon_shadow }}": "{{ icon_contrast }}"},
        "body": Template(f"""
  <defs>
    <radialGradient id="omt-drop" cx="256" cy="462" r="210" gradientTransform="translate(0 462) scale(1 .14) translate(0 -462)" gradientUnits="userSpaceOnUse">
      <stop stop-color="{{{{ icon_contrast }}}}" stop-opacity=".55"/>
      <stop offset="1" stop-color="{{{{ icon_contrast }}}}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="omt-face" x1="0" y1="0" x2="0" y2="1">
      <stop stop-color="{{{{ mix icon_contrast icon_body 14% }}}}"/>
      <stop offset="1" stop-color="{{{{ icon_contrast }}}}"/>
    </linearGradient>
    <radialGradient id="omt-glow" cx="256" cy="246" r="190" gradientUnits="userSpaceOnUse">
      <stop stop-color="{{{{ icon_main }}}}" stop-opacity=".34"/>
      <stop offset=".6" stop-color="{{{{ icon_main }}}}" stop-opacity=".08"/>
      <stop offset="1" stop-color="{{{{ icon_main }}}}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="omt-bevel" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="{{{{ icon_main_end }}}}"/>
      <stop offset=".5" stop-color="{{{{ icon_main }}}}"/>
      <stop offset="1" stop-color="{{{{ icon_main_end }}}}"/>
    </linearGradient>
  </defs>
  <ellipse cx="256" cy="462" rx="210" ry="30" fill="url(#omt-drop)"/>
  <path d="{HUD_FACE}" fill="url(#omt-face)"/>
  <path d="{HUD_FACE}" fill="url(#omt-glow)"/>
  <path d="M64 120H448M64 372H448" stroke="{{{{ icon_main }}}}" stroke-opacity=".12" stroke-width="2"/>
$glyph
  <path d="{HUD_INNER}" fill="none" stroke="{{{{ icon_main }}}}" stroke-opacity=".3" stroke-width="2"/>
  <path d="{HUD_FACE}" fill="none" stroke="url(#omt-bevel)" stroke-width="5"/>
  <g fill="none" stroke="{{{{ icon_main }}}}" stroke-width="5" stroke-linecap="square">
    <path d="M46 114L124 36M388 36L466 114M466 378L388 456M124 456L46 378" stroke-width="9" stroke-linecap="round"/>
    <path d="M256 36V58M256 434V456M46 246H68M444 246H466"/>
  </g>
"""),
    },
    "porcelain": {
        "scale": 0.64,
        "center": (256, 244),
        "badge": rounded(150, 138, 362, 350, 60),
        "remap": {},
        "body": Template(f"""
  <defs>
    <radialGradient id="omt-drop" cx="256" cy="462" r="214" gradientTransform="translate(0 462) scale(1 .15) translate(0 -462)" gradientUnits="userSpaceOnUse">
      <stop stop-color="{{{{ icon_contrast }}}}" stop-opacity=".5"/>
      <stop offset="1" stop-color="{{{{ icon_contrast }}}}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="omt-lip" x1="0" y1="0" x2="0" y2="1">
      <stop stop-color="#ffffff"/>
      <stop offset=".5" stop-color="{{{{ mix icon_paper icon_edge 45% }}}}"/>
      <stop offset="1" stop-color="{{{{ mix icon_paper icon_edge 75% }}}}"/>
    </linearGradient>
    <linearGradient id="omt-face" x1="0" y1="0" x2="0" y2="1">
      <stop stop-color="{{{{ icon_paper }}}}"/>
      <stop offset="1" stop-color="{{{{ mix icon_paper icon_edge 14% }}}}"/>
    </linearGradient>
    <radialGradient id="omt-tint" cx="256" cy="300" r="240" gradientUnits="userSpaceOnUse">
      <stop stop-color="{{{{ icon_main }}}}" stop-opacity=".2"/>
      <stop offset="1" stop-color="{{{{ icon_main }}}}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="omt-sheen" x1="0" y1="0" x2="0" y2="1">
      <stop stop-color="#ffffff" stop-opacity=".95"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <ellipse cx="256" cy="462" rx="214" ry="32" fill="url(#omt-drop)"/>
  <path d="{PORCELAIN_LIP}" fill="{{{{ icon_contrast }}}}" fill-opacity=".3" transform="translate(0 5)"/>
  <path d="{PORCELAIN_LIP}" fill="url(#omt-lip)"/>
  <path d="{PORCELAIN_FACE}" fill="url(#omt-face)"/>
  <path d="{PORCELAIN_FACE}" fill="url(#omt-tint)"/>
$glyph
  <path d="{rounded(82, 54, 430, 196, 82)}" fill="url(#omt-sheen)" fill-opacity=".55"/>
  <path d="{PORCELAIN_FACE}" fill="none" stroke="{{{{ icon_contrast }}}}" stroke-opacity=".18" stroke-width="2"/>
"""),
    },
}


def local(name):
    return name.rsplit("}", 1)[-1]


def serialize(el, rename=None):
    """An element as SVG without namespace prefixes: elements and attributes of
    other namespaces (an editor's own, metadata) are left out, and xlink:href
    is written as href. rename maps an id to the one it is written as."""
    ns = el.tag[1:].split("}")[0] if el.tag.startswith("{") else SVG
    if ns != SVG or local(el.tag) in ("metadata", "script", "foreignObject"):
        return ""
    attrs = []
    for key, value in el.attrib.items():
        kns = key[1:].split("}")[0] if key.startswith("{") else None
        name = local(key)
        if kns not in (None, XLINK) or name.startswith("on"):
            continue
        if rename:
            if name == "id":
                value = rename.get(value, value)
            elif name == "href" and value.startswith("#"):
                value = "#" + rename.get(value[1:], value[1:])
            elif name == "href" and not value.startswith("data:"):
                continue
            value = re.sub(r"url\(\s*#([^)\s]+)\s*\)", lambda m: f"url(#{rename.get(m[1], m[1])})", value)
        attrs.append(f" {name}={quoteattr(value)}")
    text = escape(el.text or "")
    if rename and local(el.tag) == "style":
        text = re.sub(r"url\(\s*#([^)\s]+)\s*\)", lambda m: f"url(#{rename.get(m[1], m[1])})", text)
    inner = text + "".join(serialize(child, rename) + escape(child.tail or "") for child in el)
    tag = local(el.tag)
    return f"<{tag}{''.join(attrs)}>{inner}</{tag}>" if inner.strip() else f"<{tag}{''.join(attrs)}/>"


def wrap(shell, title, desc, glyph):
    remapped = glyph
    for role, to in shell["remap"].items():
        remapped = remapped.replace(role, to)
    head = f"  <title>{escape(title)}</title>\n" + (f"  <desc>{escape(desc)}</desc>\n" if desc else "")
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">\n'
            + head + shell["body"].substitute(glyph=remapped).strip("\n") + "\n</svg>\n")


def fitted(shell, root, share, rename=None):
    """An SVG's drawing as a group, its viewBox (else its width and height)
    fitted into a square of share of the tile's glyph box, centered on it."""
    box = [float(v) for v in re.split(r"[\s,]+", root.get("viewBox", "").strip()) if v] or [
        0, 0, _length(root.get("width")), _length(root.get("height"))]
    x, y, w, h = box
    cx, cy = shell["center"]
    s = 512 * shell["scale"] * share / max(w, h)
    body = "".join(serialize(el, rename) for el in root if local(el.tag) not in ("title", "desc"))
    return (f'  <g transform="translate({cx - s * (x + w / 2):.3f} {cy - s * (y + h / 2):.3f}) '
            f'scale({s:.5f})">{body}</g>')


def papercraft(shell, path):
    """A papercraft template's drawing in the tile."""
    root = ET.parse(path).getroot()
    title = root.findtext(f"{{{SVG}}}title") or path.name.removesuffix(".svg.tpl")
    return wrap(shell, title, root.findtext(f"{{{SVG}}}desc") or "", fitted(shell, root, 1))


def foreign(shell, name, path):
    """An app's own icon in the tile: its SVG with its ids made its own, or its
    PNG on a badge tinted with the theme's main color. An app's icon fills its
    square, where a papercraft glyph leaves a margin, so it is drawn smaller."""
    if path.suffix == ".svg":
        root = ET.parse(path).getroot()
        glyph = fitted(shell, root, 0.72, {el.get("id"): f"app-{el.get('id')}" for el in root.iter() if el.get("id")})
    else:
        cx, cy = shell["center"]
        size = 180
        data = base64.b64encode(path.read_bytes()).decode()
        glyph = (f'  <path d="{shell["badge"]}" fill="{{{{ icon_main }}}}" fill-opacity=".16" '
                 f'stroke="{{{{ icon_main }}}}" stroke-opacity=".4" stroke-width="3"/>\n'
                 f'  <image x="{cx - size / 2:g}" y="{cy - size / 2:g}" width="{size}" height="{size}" '
                 f'preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,{data}"/>')
    return wrap(shell, name, f"{name}'s own icon in the tile.", glyph)


def _length(value):
    m = re.match(r"\s*([0-9.]+)", value or "")
    return float(m[1]) if m else 512.0


# Installed apps and the icons they name.

def data_dirs():
    home = Path(os.environ.get("XDG_DATA_HOME") or HOME / ".local/share")
    dirs = [home] + [Path(d) for d in (os.environ.get("XDG_DATA_DIRS") or "/usr/local/share:/usr/share").split(":") if d]
    dirs += [home / "flatpak/exports/share", Path("/var/lib/flatpak/exports/share")]
    seen, out = set(), []
    for d in dirs:
        if d.is_dir() and d.resolve() not in seen:
            seen.add(d.resolve())
            out.append(d)
    return out


def desktop_entries():
    """Each shown app's desktop file id, name and Icon=, the first of an id in
    data-dir order winning, as the menu reads them."""
    apps = {}
    for base in data_dirs():
        root = base / "applications"
        for f in sorted(root.rglob("*.desktop")) if root.is_dir() else []:
            fid = str(f.relative_to(root)).replace("/", "-")
            if fid in apps:
                continue
            entry, group = {}, None
            try:
                lines = f.read_text(errors="replace").splitlines()
            except OSError:
                continue
            for line in lines:
                if line.startswith("["):
                    group = line.strip()
                elif group == "[Desktop Entry]" and "=" in line:
                    k, v = line.split("=", 1)
                    entry.setdefault(k.strip(), v.strip())
            apps[fid] = entry if entry.get("Type") == "Application" else None
    return [(fid, e.get("Name", fid), e["Icon"]) for fid, e in apps.items()
            if e and e.get("Icon") and e.get("NoDisplay") != "true" and e.get("Hidden") != "true"]


def resolve(name):
    """The installed icon file an icon name shows: hicolor's SVG, then its
    largest PNG, then any theme's or pixmaps'. None for none."""
    def own(p):
        return p.is_file() and DRAWN not in p.resolve().parents
    bases = [d / "icons" for d in data_dirs()] + [HOME / ".icons"]
    for theme in ["hicolor", "*"]:
        for base in bases:
            for p in sorted(base.glob(f"{theme}/scalable/apps/{name}.svg")):
                if own(p):
                    return p
            pngs = [p for p in base.glob(f"{theme}/*/apps/{name}.png") if own(p)]
            if pngs:
                return max(pngs, key=lambda p: _size(p.parent.parent.name))
    for d in data_dirs():
        for ext in ("svg", "png"):
            p = d / "pixmaps" / f"{name}.{ext}"
            if own(p):
                return p
    return None


def _size(dirname):
    m = re.match(r"(\d+)", dirname)
    return int(m[1]) if m else 0


def gaps(source):
    """(icon name, app name, icon file or None, why not tiled or "") for each
    shown app whose icon the source set does not draw."""
    drawn = {p.name.removesuffix(".svg.tpl") for p in source.glob("*.svg.tpl")}
    out = {}
    for fid, name, icon in desktop_entries():
        if icon in drawn or icon in out:
            continue
        if "/" in icon or re.search(r"\.(png|svg|xpm)$", icon):
            out[icon] = (name, None, "named by path, so no icon set reaches it")
        elif not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9._+-]*", icon):
            out[icon] = (name, None, "not an icon name")
        else:
            path = resolve(icon)
            out[icon] = (name, path, "" if path else "no installed icon")
    return sorted(((k, *v) for k, v in out.items()), key=lambda r: r[0].lower())


def write_set(target, files):
    """Set directory target holding exactly files ({name: text}), swapped in."""
    target = target.resolve() if target.is_symlink() else target
    if target.exists() and any(target.iterdir()) and not (target / STAMP).exists():
        print(f"icon-sets: {target} is not one of these sets, so it stays", file=sys.stderr)
        return False
    target.parent.mkdir(parents=True, exist_ok=True)
    fresh = Path(tempfile.mkdtemp(prefix=f".{target.name}.", dir=target.parent))
    for name, text in files.items():
        (fresh / name).write_text(text)
    (fresh / STAMP).write_text("Written by omarchy-live-themes tools/icon-sets.py; rewritten whole on every build.\n")
    fresh.chmod(0o755)
    old = target.with_name(f".{target.name}.old")
    shutil.rmtree(old, ignore_errors=True)
    if target.exists():
        try:
            target.rename(old)
        except OSError as exc:
            if exc.errno != 18:  # EXDEV on overlayfs lower-layer directory
                raise
            shutil.rmtree(target)
    fresh.rename(target)
    shutil.rmtree(old, ignore_errors=True)
    return True


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--source", type=Path, default=SOURCE)
    ap.add_argument("--out", type=Path, default=OUT)
    ap.add_argument("--sets", default=",".join(SHELLS))
    ap.add_argument("--fill-gaps", action="store_true")
    ap.add_argument("--list-gaps", action="store_true")
    args = ap.parse_args()

    if args.list_gaps:
        for icon, name, path, why in gaps(args.source):
            print(f"{icon}\t{name}\t{path or why}")
        return 0

    sets = args.sets.split(",")
    unknown = [s for s in sets if s not in SHELLS]
    if unknown:
        ap.error(f"no tile named {', '.join(unknown)} (tiles: {', '.join(SHELLS)})")
    sources = sorted(args.source.glob("*.svg.tpl"))
    if not sources:
        ap.error(f"{args.source} holds no .svg.tpl glyphs")
    extra = [(icon, path) for icon, _, path, _ in gaps(args.source) if path] if args.fill_gaps else []

    for name in sets:
        shell = SHELLS[name]
        files = {p.name: papercraft(shell, p) for p in sources}
        for icon, path in extra:
            try:
                files[f"{icon}.svg.tpl"] = foreign(shell, icon, path)
            except (ET.ParseError, OSError) as e:
                print(f"icon-sets: {icon}: {path} left out ({e})", file=sys.stderr)
        if write_set(args.out / name, files):
            print(f"{name}: {len(sources)} glyphs, {len(files) - len(sources)} installed apps tiled -> {args.out / name}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
