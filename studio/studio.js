// Theme Studio: a theme's material and world, drawn as the engine draws them.
// The world is the theme's film or lens (plugin/contract.glsl, lenses/), the
// windows are the plugin's own glass (plugin/glass.glsl) compiled once with
// its CinemaTheme block filled as plugin/main.cpp fills it, so dragging a
// setting rewrites 240 bytes and recompiles nothing. Its settings are the
// engine's one rule (tools/materials.py, through tools/studio): what
// colors.toml leaves to its material comes from the server, colors.toml's
// own keys win over it here.

import { APPS, BAR, INKS, inks, menuBox, paintApp, paintBar, paintMenu } from "./apps.js";

const $ = id => document.getElementById(id);
const BAND = 48;
const FOCUS_EASE = 0.32, VELOCITY_EASE = 0.08, IMPULSE_LIFE = 3, FADE = 0.2;
const NAME = /^[a-z0-9-]+$/;
const HEX = /^#[0-9a-f]{6}$/i;
const params = new URLSearchParams(location.search);

// ---- The settings, as data

// The inspector's rows, by group. A range's fallback is what the engine reads
// without the key (main.cpp's SMaterial, film.lua).
const range = (key, label, min, max, step, fallback, extra = {}) => ({ kind: "range", key, label, min, max, step, fallback, ...extra });
const choice = (kind, key, label, options, fallback) => ({ kind, key, label, options, fallback });
const opaque = s => num(s, "glass", 0.85) >= 1;
const MATERIAL_GROUPS = [
  { title: "Surface & Opacity", rows: [
    range("glass", "Glass", 0, 1, 0.01, 0.85, { hint: "1 is opaque" }),
    range("frost", "Frost", 0, 8, 1, 3, { off: opaque }),
  ] },
  { title: "Microsurface", rows: [
    range("tooth", "Tooth", 0, 1, 0.01, 0),
    range("tooth_scale", "Tooth scale", 1, 32, 0.5, 1, { unit: "px" }),
    range("tooth_stretch", "Stretch", 0, 1, 0.01, 0),
    range("tooth_order", "Order", 0, 1, 0.01, 0),
  ] },
  { title: "Specular & Edge", rows: [
    range("specular", "Specular", 0, 1, 0.01, 0),
    range("gloss", "Gloss", 0, 1, 0.01, 0),
    range("rim", "Rim", -1, 1, 0.01, 0),
    range("rim_width", "Rim width", 1, 64, 1, 4, { unit: "px" }),
    range("refract", "Refract", 0, 1, 0.01, 0, { off: opaque }),
    range("emission", "Emission", 0, 1, 0.01, 0),
  ] },
  { title: "Form, Chrome & Motion", closed: true, rows: [
    range("radius", "Radius", 0, 24, 1, 0, { unit: "px" }),
    range("rounding_power", "Squircle power", 2, 5, 0.1, 2),
    choice("seg", "elevation", "Elevation", [["flat", "Flat"], ["bevel", "Bevel"], ["shadow", "Shadow"], ["glow", "Glow"]], "flat"),
    choice("seg", "shadow_sharp", "Shadow edge", [["false", "Soft"], ["true", "Hard offset"]], "false"),
    choice("seg", "motion", "Motion", [["glide", "Glide"], ["snap", "Snap"], ["spring", "Spring"], ["step", "Step"]], "glide"),
    choice("seg", "density", "Density", [["tight", "Tight"], ["balanced", "Balanced"], ["airy", "Airy"]], "balanced"),
    choice("seg", "control_shape", "Controls", [["match", "Match"], ["pill", "Pill"]], "match"),
    choice("seg", "line", "Line", [["foreground", "Neutral"], ["accent", "Accent"]], "foreground"),
    choice("seg", "line_width", "Line width", [["1", "1 px"], ["2", "2 px"]], "1"),
  ] },
  { title: "Typography", closed: true, rows: [
    choice("seg", "label_font", "Label font", [["mono", "Mono"], ["sans", "Sans"]], "mono"),
    choice("seg", "label_case", "Label case", [["none", "Normal"], ["upper", "UPPER"]], "none"),
    range("label_tracking", "Tracking", 0, 0.2, 0.01, 0.04, { unit: "em" }),
    choice("select", "label_weight", "Label weight", [["400", "400 Regular"], ["500", "500 Medium"], ["600", "600 Semibold"], ["700", "700 Bold"]], "500"),
    choice("select", "alert", "Alert colour", [["red", "Red"], ["orange", "Orange"], ["yellow", "Yellow"], ["accent", "Accent"]], "red"),
  ] },
];
const WORLD_ROWS = [range("reach", "Shader reach", 0, 1200, 50, 600, { unit: "px" })];
// What a new material takes from the theme: its surface and how its windows
// stand and move, the keys the engine's own materials hold.
const CAPTURED = new Set([...MATERIAL_GROUPS.slice(0, 3).flatMap(g => g.rows.map(r => r.key)), "rounding_power", "elevation", "shadow_sharp", "motion", "density", "line"]);

// main.cpp's MATERIAL_KEYS: each surface term, without its key, and its range.
const TERMS = {
  tooth: [0, 0, 1], tooth_scale: [1, 1, 32], tooth_stretch: [0, 0, 1], tooth_order: [0, 0, 1],
  specular: [0, 0, 1], gloss: [0, 0, 1], rim: [0, -1, 1], rim_width: [4, 1, 64],
  light_angle: [135, 0, 360], refract: [0, 0, 1], emission: [0, 0, 1],
};
// film.lua's ELEVATION and LIFT: each window's shadow (range px, render
// power, its colour's alpha focused and not) and how far it falls from the
// key light; a glow is the accent's and stays centred. A sharp shadow
// (shadow_sharp) is a flat card spread SHARP_RANGE px, as film.lua sets it.
const ELEVATION = {
  bevel: { range: 10, power: 4, rgb: "#080a0f", on: 0x55, off: 0x26, lift: 3 },
  shadow: { range: 32, power: 3, rgb: "#080a0f", on: 0x44, off: 0x1e, lift: 8 },
  glow: { range: 26, power: 3, rgb: null, on: 0x44, off: 0x14, lift: 0 },
};
const SHARP_RANGE = 2;
const DENSITY = { tight: 0.55, balanced: 1, airy: 1.25 };
const LIGHT_PRESETS = [["NW", 135], ["N", 90], ["NE", 45], ["W", 180], ["SE", 315], ["S", 270]];
const LENS_LOOK = {
  "woodblock-sea": "linear-gradient(160deg, #e9dcc0 0 30%, #2b4a6f 30% 55%, #1c2b45 55%)",
  "oil-brushstrokes": "linear-gradient(135deg, #d79921, #9d4a1a 55%, #3c2a1d)",
  "arctic-atmosphere": "linear-gradient(180deg, #e5f2ff, #88c0d0 50%, #2e3a4c)",
  "nocturnal-twilight": "linear-gradient(170deg, #ff7a93 0%, #7a5cff 45%, #141a33 90%)",
  still: "linear-gradient(135deg, #3a3b42, #1b1c20)",
};

const PALETTE_GROUPS = [
  { title: "Surfaces", on: "foreground", keys: [
    ["background", "Base glass"], ["lighter_background", "Raised glass"], ["dark_background", "Sidebar glass"], ["darker_background", "Menu glass"], ["selection", "Selected rows"]] },
  { title: "Ink", on: "background", keys: [
    ["foreground", "Primary text"], ["muted", "Secondary text"], ["dark_foreground", "Soft foreground"], ["light_foreground", "Light foreground"], ["bright_foreground", "Brightest ink"]] },
  { title: "Accent & borders", on: "background", keys: [
    ["accent", "Brand accent"], ["active_border_color", "Active border"], ["active_tab_background", "Active tab"],
    ["hyprland_active_border", "Hyprland active border", "text"], ["hyprland_inactive_border", "Hyprland inactive border", "text"]] },
  { title: "Semantic & ANSI", on: "background", keys: [
    ["red", "Error"], ["orange", "Orange"], ["yellow", "Warning"], ["green", "Success"], ["cyan", "Cyan"], ["blue", "Blue"], ["magenta", "Magenta"], ["brown", "Brown"]] },
  { title: "Bright ANSI", on: "background", closed: true, keys: [
    ["bright_red", "Bright red"], ["bright_yellow", "Bright yellow"], ["bright_green", "Bright green"], ["bright_cyan", "Bright cyan"], ["bright_blue", "Bright blue"], ["bright_magenta", "Bright magenta"]] },
];

// ---- Helpers

async function fetchText(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.text();
}
// The studio's secret for this run, in the page it served (tools/studio):
// every write carries it.
const STUDIO_TOKEN = document.querySelector('meta[name="studio-token"]')?.content ?? "";
async function api(url, body) {
  const opts = body !== undefined
    ? { method: "POST", headers: { "Content-Type": "application/json", "X-Studio-Token": STUDIO_TOKEN }, body: JSON.stringify(body) }
    : {};
  const r = await fetch(url, opts);
  const data = await r.json();
  if (!r.ok || data.error) throw new Error(data.error || `HTTP ${r.status}`);
  return data;
}

let toastTimer = 0;
function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
}

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const title = s => s.replace(/[-_]/g, " ").replace(/\b\w/g, c => c.toUpperCase());
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
const rgb01 = hex => HEX.test(hex || "") ? [0, 2, 4].map(i => parseInt(hex.slice(1 + i, 3 + i), 16) / 255) : null;
const rgb255 = hex => (rgb01(hex) || [0.05, 0.06, 0.08]).map(v => v * 255);
const toHex = rgb => "#" + rgb.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("");
const mixHex = (a, b, t) => { const ra = rgb255(a), rb = rgb255(b); return toHex(ra.map((v, i) => v + (rb[i] - v) * t)); };
const linear = v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
const luma = rgb => 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2]);
const contrast = (a, b) => { const la = luma(a), lb = luma(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
function num(settings, key, fallback) {
  const v = Number(settings[key]);
  return settings[key] !== undefined && settings[key] !== "" && Number.isFinite(v) ? v : fallback;
}
const tomlText = colors => Object.entries(colors).map(([k, v]) => `${k} = "${String(v).replace(/"/g, '\\"')}"`).join("\n") + "\n";

// ---- State

const state = {
  themes: [],
  materials: [],
  lenses: [],
  userDir: "~/.config/omarchy/materials",
  slug: "",
  raw: {},             // colors.toml's own keys: what Save writes
  original: {},
  inherited: {},       // what its material gives (tools/studio, resolve())
  inheritedSources: {},
  material: "",
  themeMaterial: {},
  hasThemeMaterial: false,
  settings: {},        // inherited under raw: what everything draws
  scenes: {},          // the theme's own shaders
  originalScenes: {},
  lensSources: {},
  wallpapers: [],
  wallpaper: "",
  scene: "",
  contract: null,
  metrics: null,
  problems: [],
  dirty: false,
  emptyView: false,
  gray: false,
  menu: false,
  glyphImg: null,
  wallpaperImg: null,
};
function settle() {
  state.settings = { ...state.inherited, ...state.raw };
}
const setting = (key, fallback) => state.settings[key] ?? fallback;
const sourceOf = key => key in state.raw ? "colors" : state.inheritedSources[key] || "default";
function sourceLabel(key) {
  const src = sourceOf(key);
  if (src === "colors") return "colors.toml";
  if (src === "theme") return "material.toml";
  if (src === "user") return `${state.material} · yours`;
  if (src === "builtin") return state.material;
  return "default";
}

// ---- WebGL2: the engine's programs

const engine = Object.fromEntries(
  await Promise.all(["contract", "dither", "glass", "main-backdrop", "main-frame", "frost"].map(async n => [n, await fetchText(`/plugin/${n}.glsl`)]))
);
const CONTRACT_VERSION = /^\/\/ omarchy-cinema contract (\d+)/m.exec(engine.contract)[1];

const canvas = $("desk");
const gl = canvas.getContext("webgl2", { antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true });

const VERTEX = `#version 300 es
uniform vec2 resolution;
uniform vec4 area;
in vec2 pos;
out vec2 v_px;
out vec2 v_texcoord;
void main() {
    v_px = area.xy + pos * area.zw;
    v_texcoord = pos;
    gl_Position = vec4(v_px.x / resolution.x * 2.0 - 1.0, 1.0 - v_px.y / resolution.y * 2.0, 0.0, 1.0);
}`;

// A rounded box's signed distance, its corners the superellipse Hyprland
// rounds with (rounding.glsl): roundingPower 2 a circle's arc, more a squircle.
const ROUNDED = `
uniform float roundingPower;
float roundedBox(vec2 p, vec4 r, float k) {
    vec2 h = r.zw * 0.5;
    float rr = min(k, min(h.x, h.y));
    vec2 q = abs(p - r.xy - h) - (h - vec2(rr)), o = max(q, 0.0);
    return pow(pow(o.x, roundingPower) + pow(o.y, roundingPower), 1.0 / roundingPower) + min(max(q.x, q.y), 0.0) - rr;
}`;

const RING = `#version 300 es
precision highp float;
in vec2 v_px;
uniform vec4 rect;
uniform vec4 colour;
uniform float width;
uniform float rounding;
layout(location = 0) out vec4 fragColor;
${ROUNDED}
void main() {
    float d = roundedBox(v_px, rect, rounding);
    fragColor = colour * (1.0 - smoothstep(width - 0.5, width + 0.5, d)) * smoothstep(-0.5, 0.5, d);
}`;

// A window's shadow as Hyprland draws one with film.lua's settings: its
// rounded box moved `offset` away from the key light, falling off over
// `range` px at `power`, or flat to `range` px when sharp, and never under
// the window itself.
const SHADOW = `#version 300 es
precision highp float;
in vec2 v_px;
uniform vec4 rect;
uniform vec2 offset;
uniform float rounding;
uniform float range;
uniform float power;
uniform float sharp;
uniform vec4 colour;
layout(location = 0) out vec4 fragColor;
${ROUNDED}
void main() {
    float d = roundedBox(v_px - offset, rect, rounding);
    float a = sharp > 0.5 ? 1.0 - smoothstep(range - 0.5, range + 0.5, d) : pow(1.0 - smoothstep(0.0, range, max(d, 0.0)), power);
    fragColor = colour * a * smoothstep(-0.5, 0.5, roundedBox(v_px, rect, rounding));
}`;

// The glass as glass.hpp patches it into Hyprland's window shader: the
// blur variant (cinemaGlass() then cinemaHold() over the frost) for a glass
// film, the other (cinemaSolid()) for an opaque one, each reading the theme
// from the CinemaTheme block, and Hyprland's rounding clip (rounding.glsl)
// in its own terms, so the rim follows the corner as it does on the desktop.
const glassSource = blur => `#version 300 es
#define USE_BLUR ${blur}
#define USE_ROUNDING 1
#define USE_CM 0
#define USE_TINT 0
#define CINEMA_THEME_UBO
precision highp float;
in vec2 v_px;
in vec2 v_texcoord;
uniform sampler2D tex;
uniform sampler2D blurredBG;
uniform vec2 resolution;
uniform float alpha;
uniform vec2 topLeft;
uniform vec2 fullSize;
uniform float radius;
uniform float roundingPower;
layout(location = 0) out vec4 fragColor;
const int CINEMA_FROST_LEVEL = 0, CINEMA_FROST_DEEP_LEVEL = 1;
float distanceWithRounding(vec2 q, float power) {
    return pow(pow(q.x, power) + pow(q.y, power), 1.0 / power);
}
${engine.dither}${engine.glass}
void main() {
    vec2 q = abs(gl_FragCoord.xy - topLeft - fullSize * 0.5) - (fullSize * 0.5 - radius);
    float edge = 1.0 - smoothstep(-0.5, 0.5, distanceWithRounding(max(q, 0.0), roundingPower) + min(max(q.x, q.y), 0.0) - radius);
    if (edge <= 0.0) discard;
    vec4 pix = texture(tex, v_texcoord);
#if USE_BLUR
    int layer;
    pix = cinemaGlass(pix, layer) * alpha;
    fragColor = cinemaHold(pix, vec2(v_px.x / resolution.x, 1.0 - v_px.y / resolution.y), 1.0 - pix.a, layer) * edge;
#else
    if (cinemaSurfaced()) pix = cinemaSolid(pix);
    fragColor = pix * alpha * edge;
#endif
}`;

const THEME_BINDING = 1;
function compile(fragment) {
  const make = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, make(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(p, make(gl.FRAGMENT_SHADER, fragment));
  gl.bindAttribLocation(p, 0, "pos");
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const at = {}, type = {};
  for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) {
    const u = gl.getActiveUniform(p, i), name = u.name.replace(/\[0\]$/, "");
    at[name] = gl.getUniformLocation(p, name);
    type[name] = u.type;
  }
  for (const [block, binding] of [["Windows", 0], ["CinemaTheme", THEME_BINDING]]) {
    const index = gl.getUniformBlockIndex(p, block);
    if (index !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, index, binding);
  }
  return { p, at, type };
}

function makeTexture(width, height, internal, format, type, data, filter = gl.LINEAR) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, format, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? gl.NEAREST : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

const quad = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, quad);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
gl.bindVertexArray(gl.createVertexArray());
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
const windowsUbo = gl.createBuffer();
const themeUbo = gl.createBuffer();
const ringProg = compile(RING);
const shadowProg = compile(SHADOW);
const frostProg = compile(engine.frost);
const glassProg = { glass: compile(glassSource(1)), solid: compile(glassSource(0)) };

let film = null;    // { backdrop, frame, scene }
let glyphTex = null, feedTex = null, feedCount = 0;
let wallpaperTex = makeTexture(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
let wallpaperDims = [0, 0];

// The hold muted text needs on a background (main.cpp's holdOf()).
function holdOf(muted, background) {
  const m = luma(muted), b = luma(background);
  const side = Math.sign(m - b);
  const limit = side > 0 ? (m + 0.05) / 4.5 - 0.05 : 4.5 * (m + 0.05) - 0.05;
  const l = Math.max(limit, 0);
  return [side, limit, l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055];
}
const term = key => clamp(num(state.settings, key, TERMS[key][0]), TERMS[key][1], TERMS[key][2]);
function lightAngle() { return term("light_angle"); }

// The CinemaTheme block as main.cpp's themeBlock() fills it at rest: one
// palette (both halves alike), its hold, the surface, the key light, the
// accent and glass, whether the frost is read bilinear, and the focused
// pane's box as Hyprland's topLeft and fullSize give it (everywhere with none).
function uploadTheme(bilinear) {
  const block = new Float32Array(68);
  const pal = palette();
  const shades = Scene.shades(pal);
  shades.forEach((c, i) => { block.set(c, 4 * i); block.set(c, 4 * (i + 4)); });
  const hold = holdOf(pal.muted || [0.5, 0.5, 0.5], pal.background || [0, 0, 0]);
  block.set(hold, 32);
  block.set(hold, 36);
  block.set([term("tooth"), term("tooth_scale"), term("tooth_stretch"), term("tooth_order")], 40);
  block.set([term("specular"), term("gloss"), term("rim"), term("rim_width")], 44);
  const a = lightAngle() * Math.PI / 180;
  block.set([Math.cos(a), -Math.sin(a), term("refract"), term("emission")], 48);
  block.set([...(pal.accent || [1, 1, 1]), clamp(num(state.settings, "glass", 0.85), 0, 1)], 52);
  block.set([1, bilinear ? 1 : 0, 1, 0], 56);
  const focused = byId(focusedId), lit = focused ? onScreen(paneBox(focused)) : [-1e6, -1e6, 2e6, 2e6];
  block.set([...lit, ...lit], 60);
  gl.bindBuffer(gl.UNIFORM_BUFFER, themeUbo);
  gl.bufferData(gl.UNIFORM_BUFFER, block, gl.DYNAMIC_DRAW);
  gl.bindBufferBase(gl.UNIFORM_BUFFER, THEME_BINDING, themeUbo);
}

function palette() {
  const out = {};
  for (const [k, v] of Object.entries(state.settings)) {
    const rgb = rgb01(v);
    if (rgb) out[k] = rgb;
  }
  return out;
}

// ---- The film: the theme's shader for the wallpaper shown

// The shader the engine draws over a wallpaper (plugin/theme.hpp's
// filmShaders(), tools/film): its sibling .frag, else the lens the settings
// name, else the theme's backdrop.frag, else the still lens.
function filmFor(wallpaper) {
  const sibling = `backgrounds/${wallpaper.replace(/\.[^.]+$/, "")}.frag`;
  if (wallpaper && sibling in state.scenes) return sibling;
  const lens = setting("lens", "");
  if (NAME.test(lens) && state.lenses.some(l => l.name === lens)) return `lenses/${lens}.frag`;
  if ("backdrop.frag" in state.scenes) return "backdrop.frag";
  return "lenses/still.frag";
}
const isLens = scene => scene.startsWith("lenses/");
const lensName = scene => scene.slice("lenses/".length, -".frag".length);
const sceneSource = scene => isLens(scene) ? state.lensSources[lensName(scene)] : state.scenes[scene];
async function ensureLens(scene) {
  if (!isLens(scene) || state.lensSources[lensName(scene)] !== undefined) return;
  state.lensSources[lensName(scene)] = await fetchText(`/api/lens/${encodeURIComponent(lensName(scene))}`);
}
function sceneLabel(scene) {
  if (isLens(scene)) return state.lenses.find(l => l.name === lensName(scene))?.title || lensName(scene);
  return scene;
}

async function chooseScene() {
  const scene = filmFor(state.wallpaper);
  await ensureLens(scene);
  if (scene !== state.scene) {
    state.scene = scene;
    buildFilm();
    syncShaderTab();
  }
}

function dropFilm() {
  if (film) for (const p of [film.backdrop, film.frame]) if (p) gl.deleteProgram(p.p);
  film = null;
}

function buildFilm() {
  const source = sceneSource(state.scene) || "";
  const written = (/^\/\/ omarchy-cinema contract (\d+)\s*$/.exec(source.split("\n")[0] || "") || [])[1];
  const log = $("shaderLog");
  log.textContent = "";
  log.classList.remove("has-error");
  try {
    if (written !== CONTRACT_VERSION) throw new Error(`First line must be // omarchy-cinema contract ${CONTRACT_VERSION}`);
    const head = engine.contract + "\n#line 1\n" + source;
    const next = {
      backdrop: compile(head + engine.dither + engine["main-backdrop"]),
      frame: /\bvec4\s+frame\s*\(/.test(source) ? compile(head + engine["main-frame"]) : null,
      slug: state.slug,
    };
    dropFilm();
    film = next;
  } catch (e) {
    if (film && film.slug !== state.slug) dropFilm();
    log.textContent = e.message.replace(/\0/g, "").trim();
    log.classList.add("has-error");
  }
  if (glyphTex) gl.deleteTexture(glyphTex);
  glyphTex = null;
  if (state.glyphImg) {
    const c = new OffscreenCanvas(state.glyphImg.width, state.glyphImg.height);
    const x = c.getContext("2d");
    x.drawImage(state.glyphImg, 0, 0);
    const rgba = x.getImageData(0, 0, c.width, c.height).data;
    const a = new Uint8Array(c.width * c.height);
    for (let i = 0; i < a.length; i++) a[i] = rgba[4 * i + 3];
    glyphTex = makeTexture(c.width, c.height, gl.R8, gl.RED, gl.UNSIGNED_BYTE, a);
  }
  const words = glyphTex ? Scene.words(source) : "";
  feedCount = words.length;
  const chars = new Uint8Array(16384).fill(32);
  for (let i = 0; i < words.length; i++) chars[i] = words.charCodeAt(i);
  if (feedTex) gl.deleteTexture(feedTex);
  feedTex = makeTexture(128, 128, gl.R8, gl.RED, gl.UNSIGNED_BYTE, chars, gl.NEAREST);
  syncStatus();
  updateHealthBadge();
  wake();
}

async function loadWallpaper(name) {
  state.wallpaper = name;
  state.wallpaperImg = null;
  wallpaperDims = [0, 0];
  if (name) {
    const img = await new Promise(resolve => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => resolve(null);
      i.src = `/api/wallpaper/${encodeURIComponent(state.slug)}/${encodeURIComponent(name)}`;
    });
    if (img && state.wallpaper === name) {
      if (wallpaperTex) gl.deleteTexture(wallpaperTex);
      wallpaperTex = makeTexture(img.width, img.height, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img, gl.LINEAR_MIPMAP_LINEAR);
      gl.bindTexture(gl.TEXTURE_2D, wallpaperTex);
      gl.generateMipmap(gl.TEXTURE_2D);
      wallpaperDims = [img.width, img.height];
      state.wallpaperImg = img;
    }
  }
  $("wallpaperSelect").value = name;
  await chooseScene();
  renderWallpapers();
  drawSwatches();
  wake();
}

// ---- The desktop: windows to drag, focus, open and close

let coarse = null;
const apps = new Map();
let bar = { key: "", tex: null }, menu = { key: "", tex: null };
let size = [1, 1], scale = 1, tiled = true;
let windows = [], order = [], focusedId = null;
let focus = { from: null, moved: -1e9, alphaFrom: 0, source: null };
let impulses = [];
const clock = { time: 12, clocked: 0 };
let voice = 0, speaking = false, nextId = 1;
const now = () => performance.now() / 1000;
const byId = id => windows.find(w => w.id === id);
document.addEventListener("visibilitychange", () => { clock.clocked = 0; });

const radius = () => clamp(num(state.settings, "radius", 0), 0, 24);
const roundingPower = () => clamp(num(state.settings, "rounding_power", 2), 1, 10);
const sharpShadow = () => setting("shadow_sharp", "false") === "true";
const border = () => setting("line_width", "1") === "2" ? 2 : 1;
// film.lua's room(): 64 px for each 1440 of the screen's shorter side, times
// the density.
const layoutGap = (s = size) => Math.max(6, Math.round(Math.min(...s) * 64 / 1440 * (DENSITY[setting("density", "balanced")] ?? 1)));

// Omarchy's own preview of a theme: four windows two by two under the bar,
// the top row the taller, or four stacked when the desk is narrow.
function tile(s = size, gap = layoutGap(s)) {
  const [w, h] = s, top = BAR + gap, full = Math.max(4, h - top - gap);
  if (Scene.isNarrow(s)) {
    const each = Math.max(1, Math.floor((full - 3 * gap) / 4));
    return [0, 1, 2, 3].map(i => [gap, top + i * (each + gap), Math.max(1, w - 2 * gap), i < 3 ? each : full - 3 * (each + gap)]);
  }
  const left = Math.round((w - 3 * gap) / 2), right = w - 3 * gap - left, x2 = 2 * gap + left;
  const upper = Math.round((full - gap) * 0.57), lower = full - gap - upper, y2 = top + upper + gap;
  return [[gap, top, left, upper], [x2, top, right, upper], [gap, y2, left, lower], [x2, y2, right, lower]];
}

function clampRect([x, y, rw, rh], s = size, pad = 0) {
  const w = Math.min(Math.max(1, Math.round(rw)), Math.max(1, s[0] - 2 * pad));
  const h = Math.min(Math.max(1, Math.round(rh)), Math.max(1, s[1] - BAR - 2 * pad));
  const nx = Math.min(Math.max(pad, Math.round(x)), Math.max(pad, s[0] - w - pad));
  const ny = Math.min(Math.max(BAR + pad, Math.round(y)), Math.max(BAR + pad, s[1] - h - pad));
  return [nx, ny, w, h];
}
function impulse(w, kind, strength) {
  const [x, y, ww, hh] = w.rect;
  impulses.push({ at: [x + ww / 2, y + hh / 2], start: now(), strength, kind, id: w.id });
  if (impulses.length > 32) impulses.shift();
}
// A window of the next app in turn: Neovim, btop, a terminal, Files.
function openWindow(rect) {
  const w = { id: nextId, rect, alpha: 0, lift: 0, velocity: [0, 0], moving: false, at: rect.slice(0, 2), opened: now(), closed: null, app: APPS[(nextId - 1) % APPS.length] };
  nextId++;
  windows.push(w);
  order.push(w.id);
  impulse(w, Scene.OPEN, 1);
  focusOn(w);
}
function closeWindow(w) {
  if (w.closed) return;
  tiled = false;
  w.closed = now();
  impulse(w, Scene.CLOSE, 1);
  const rest = order.filter(id => id !== w.id && !byId(id).closed);
  focusedId = null;
  if (rest.length) focusOn(byId(rest[rest.length - 1]));
}
function focusOn(w) {
  if (focusedId === w.id) return;
  focusedId = w.id;
  order = order.filter(id => id !== w.id).concat(w.id);
  impulse(w, Scene.FOCUS, 0.6);
}
function retile() {
  if (!tiled) return;
  tile().forEach((r, i) => {
    const w = windows[i];
    if (!w) return;
    w.rect = r;
    w.at = r.slice(0, 2);
    w.velocity = [0, 0];
    w.moving = false;
  });
}
function arrange() {
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return;
  const next = [Math.round(rect.width), Math.round(rect.height)];
  const nextScale = Math.min(window.devicePixelRatio || 1, 2);
  const prev = size, first = !windows.length;
  if (!first && next[0] === prev[0] && next[1] === prev[1] && nextScale === scale) return;
  scale = nextScale;
  canvas.width = Math.round(next[0] * scale);
  canvas.height = Math.round(next[1] * scale);
  size = next;
  if (first) {
    tile().forEach(r => openWindow(r));
    focusOn(windows[0]);
    impulses = [];
    tiled = true;
  } else if (tiled) {
    retile();
  } else {
    const sx = next[0] / Math.max(1, prev[0]);
    const sy = Math.max(1, next[1] - BAR) / Math.max(1, prev[1] - BAR);
    for (const w of windows) {
      w.rect = clampRect([w.rect[0] * sx, BAR + (w.rect[1] - BAR) * sy, w.rect[2] * sx, w.rect[3] * sy], next, layoutGap(next));
      w.at = w.rect.slice(0, 2);
      w.velocity = [0, 0];
      w.moving = false;
    }
  }
  focus = { from: null, moved: -1e9, alphaFrom: 0, source: null };
  wake();
}

function step(t, dt) {
  for (const w of windows) {
    w.alpha = w.closed ? Math.max(0, 1 - (t - w.closed) / FADE) : Math.min(1, (t - w.opened) / FADE);
    const moving = w.rect[0] !== w.at[0] || w.rect[1] !== w.at[1];
    if (dt > 0 && dt < 0.25) {
      const k = 1 - Math.exp(-dt / VELOCITY_EASE);
      w.velocity = w.velocity.map((v, i) => v + ((w.rect[i] - w.at[i]) / dt - v) * k);
      if (!moving && Math.hypot(...w.velocity) < 1) w.velocity = [0, 0];
      const target = w.id === focusedId ? 1 : 0;
      w.lift += (target - w.lift) * (1 - Math.exp(-dt / (FOCUS_EASE / 3)));
      if (Math.abs(target - w.lift) < 0.002) w.lift = target;
    }
    if (w.moving && !moving) impulse(w, Scene.LAND, Math.min(Math.max(Math.hypot(...w.velocity) / 3000, 0.25), 1));
    w.moving = moving;
    w.at = w.rect.slice(0, 2);
  }
  windows = windows.filter(w => !w.closed || w.alpha > 0);
  order = order.filter(id => byId(id));
  for (const [id, a] of apps) if (!byId(id)) { gl.deleteTexture(a.tex); apps.delete(id); }
  impulses = impulses.filter(e => t - e.start <= IMPULSE_LIFE);
  voice += ((speaking ? 0.55 + 0.35 * Math.sin(t * 9) * Math.sin(t * 2.3) : 0) - voice) * Math.min(1, dt * 12);
  if (voice < 0.002) voice = 0;
  if (clock.clocked) clock.time = (clock.time + t - clock.clocked) % 3600;
  clock.clocked = t;
}

function buildScene(t, empty) {
  if (empty) return { time: clock.time, size, reserved: [BAR, 0, 0, 0], focused: -1, focusAlpha: 0, voice: 0, windows: [], impulses: [] };
  const shown = order.map(byId);
  const index = new Map(shown.map((w, i) => [w.id, i]));
  const focused = index.has(focusedId) ? index.get(focusedId) : -1;
  const target = focused >= 0 ? shown[focused].rect : [size[0] * 0.3, size[1] * 0.3, size[0] * 0.4, size[1] * 0.4];
  if (focus.source !== focusedId) {
    focus.from = focus.drawn || target;
    focus.alphaFrom = focus.alpha || 0;
    focus.moved = focus.source === null && !focus.drawn ? t - 1 : t;
    focus.source = focusedId;
  }
  const k = 1 - Math.pow(1 - Math.min(1, (t - focus.moved) / FOCUS_EASE), 3);
  focus.drawn = target.map((v, i) => focus.from[i] + (v - focus.from[i]) * k);
  focus.alpha = focused >= 0 ? shown[focused].alpha : focus.alphaFrom * (1 - k);
  const r = radius();
  return {
    time: clock.time, size, reserved: [BAR, 0, 0, 0], roundingPower: roundingPower(), focused, focus: focus.drawn, focusAlpha: focus.alpha, voice,
    windows: shown.map((w, i) => ({ rect: w.rect, alpha: w.alpha, rounding: r, lift: w.lift, depth: shown.length - 1 - i, velocity: w.velocity })),
    impulses: impulses.map(e => ({ at: e.at, age: t - e.start, strength: e.strength, kind: e.kind, window: index.has(e.id) ? index.get(e.id) : -1 })),
  };
}

function targets(target) {
  const plan = Scene.frost(clamp(num(state.settings, "frost", 3), 0, 8), 2, [target.width, target.height]);
  const read = [target.width, target.height].map(p => Math.max(1, p >> plan.read));
  const key = JSON.stringify([plan, read]);
  if (coarse && coarse.key === key) return coarse;
  if (coarse) {
    [...coarse.textures, coarse.frostTex].forEach(t => gl.deleteTexture(t));
    Object.values(coarse.fbs).forEach(f => gl.deleteFramebuffer(f));
  }
  const textures = plan.sizes.map(([w, h]) => makeTexture(w, h, gl.RGB10_A2, gl.RGBA, gl.UNSIGNED_INT_2_10_10_10_REV, null));
  const frostTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, frostTex);
  gl.texStorage2D(gl.TEXTURE_2D, 2, gl.RGBA8, ...read);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fbs = {};
  const attach = (name, t, level) => {
    fbs[name] = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbs[name]);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, level);
  };
  textures.forEach((t, k) => attach(k, t, 0));
  attach("read", frostTex, 0);
  attach("deep", frostTex, 1);
  const sizes = { ...plan.sizes, read, deep: read.map(p => Math.max(1, p >> 1)) };
  coarse = { key, plan, sizes, textures, fbs, texture: textures[0], frostTex };
  return coarse;
}

// The text size every app shares: 10 px on a desk 1080 px wide.
const appFont = () => clamp(Math.round(size[0] / 108), 9, 13);
// What an app's or the bar's pixels are drawn from; a texture is redrawn
// only when it changes.
const look = () => INKS.map(k => setting(k, "")).join(" ");

function appTex(w, ink, key) {
  const [pw, ph] = [Math.max(1, Math.round(w.rect[2] * scale)), Math.max(1, Math.round(w.rect[3] * scale))];
  key = `${pw} ${ph} ${appFont()} ${key}`;
  const was = apps.get(w.id);
  if (was && was.key === key) return was.tex;
  if (was) gl.deleteTexture(was.tex);
  const c = new OffscreenCanvas(pw, ph), x = c.getContext("2d");
  x.scale(scale, scale);
  paintApp(w.app, x, pw / scale, ph / scale, scale, ink, appFont());
  const tex = makeTexture(pw, ph, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
  apps.set(w.id, { key, tex });
  return tex;
}

function barTexture(ink, key) {
  const date = new Date();
  key = `${size} ${scale} ${date.toTimeString().slice(0, 5)} ${key}`;
  if (key === bar.key) return bar.tex;
  if (bar.tex) gl.deleteTexture(bar.tex);
  const c = new OffscreenCanvas(Math.round(size[0] * scale), Math.round(BAR * scale)), x = c.getContext("2d");
  x.scale(scale, scale);
  paintBar(x, size[0], BAR, scale, ink, date);
  bar = { key, tex: makeTexture(c.width, c.height, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c) };
  return bar.tex;
}

// Omarchy's menu, a layer over whatever the desk shows.
function drawMenu() {
  if (!state.contract) return;
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const box = menuBox(...size);
  glassBox(menuTexture(box), box, 0.999, radius());
}

// The menu card in the shell's menu colours, from the contract as
// templates/shell.toml.tpl gives them.
function menuTexture(box) {
  const t = state.contract, light = t.mode === "light";
  const colours = {
    ground: t.glass.deep, text: t.text.base, border: t.line.control, cursorText: t.text.accent, radius: radius(),
    cursor: t.focus + Math.round((light ? 0.18 : 0.22) * 255).toString(16),
  };
  const key = `${box} ${scale} ${JSON.stringify(colours)}`;
  if (key === menu.key) return menu.tex;
  if (menu.tex) gl.deleteTexture(menu.tex);
  const c = new OffscreenCanvas(Math.round(box[2] * scale), Math.round(box[3] * scale)), x = c.getContext("2d");
  x.scale(scale, scale);
  paintMenu(x, box[2], box[3], scale, colours);
  menu = { key, tex: makeTexture(c.width, c.height, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c) };
  return menu.tex;
}

const SETTERS = {
  [gl.FLOAT]: "uniform1fv", [gl.FLOAT_VEC2]: "uniform2fv", [gl.FLOAT_VEC3]: "uniform3fv", [gl.FLOAT_VEC4]: "uniform4fv",
  [gl.INT]: "uniform1iv", [gl.SAMPLER_2D]: "uniform1iv",
};
function setUniforms(prog, values) {
  for (const [name, v] of Object.entries(values)) {
    if (!prog.at[name]) continue;
    if (prog.type[name] === gl.FLOAT_MAT3) gl.uniformMatrix3fv(prog.at[name], false, v);
    else gl[SETTERS[prog.type[name]]](prog.at[name], [v].flat());
  }
}
function filmProgram(prog, u, area, spread) {
  const pal = palette();
  gl.useProgram(prog.p);
  setUniforms(prog, {
    ...u.values, area, spread, feedCount, feedPos: feedCount % 16384,
    accent: pal.accent || [1, 1, 1],
    background: pal.background || [0, 0, 0],
    glyphs: 0, feed: 1, drawnWorld: 2, worldProj: [2, 0, 0, 0, -2, 0, -1, 1, 1],
    wallpaper: 3, wallpaperSize: wallpaperDims,
  });
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, glyphTex);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, feedTex);
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, wallpaperTex);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, coarse.texture);
}
const drawQuad = () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

// A pane of the plugin's glass over the frost: `box` in logical px, its
// rounding as Hyprland clips it, at the theme's rounding_power.
const onScreen = box => [box[0] * scale, (size[1] - box[1] - box[3]) * scale, box[2] * scale, box[3] * scale];
function paneBox(w) {
  const r = w.rect, k = w.closed ? 1 - 0.1 * (1 - w.alpha) : 0.85 + 0.15 * Math.min(1, w.alpha);
  return [r[0] + r[2] * (1 - k) / 2, r[1] + r[3] * (1 - k) / 2, r[2] * k, r[3] * k];
}
function glassBox(tex, box, alpha, rounding) {
  const prog = opaque(state.settings) ? glassProg.solid : glassProg.glass;
  const [x, y, w, h] = onScreen(box);
  gl.useProgram(prog.p);
  setUniforms(prog, {
    resolution: size, area: box, alpha, tex: 0, blurredBG: 1, topLeft: [x, y], fullSize: [w, h],
    radius: Math.min(rounding, box[2] / 2, box[3] / 2) * scale, roundingPower: roundingPower(),
  });
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, coarse.frostTex);
  drawQuad();
}

function shadowOf(r, lit, alpha) {
  const e = ELEVATION[setting("elevation", "flat")];
  if (!e) return;
  const a = lightAngle() * Math.PI / 180;
  const offset = [-Math.cos(a) * e.lift, Math.sin(a) * e.lift];
  const rgb = e.rgb ? rgb01(e.rgb) : palette().accent || [1, 1, 1];
  const k = (lit ? e.on : e.off) / 255 * alpha;
  const sharp = sharpShadow(), range = sharp ? SHARP_RANGE : e.range;
  const pad = range + e.lift + 2;
  gl.useProgram(shadowProg.p);
  setUniforms(shadowProg, {
    resolution: size, area: [r[0] - pad, r[1] - pad, r[2] + 2 * pad, r[3] + 2 * pad],
    rect: r, offset, rounding: radius(), roundingPower: roundingPower(), range, power: e.power, sharp: sharp ? 1 : 0, colour: [...rgb.map(v => v * k), k],
  });
  drawQuad();
}

function render(t, target = { fb: null, width: canvas.width, height: canvas.height }, bare = state.emptyView) {
  const u = Scene.uniforms(buildScene(t, bare), num(state.settings, "reach", Infinity));
  const all = [0, 0, ...size];
  const c = targets(target);
  uploadTheme(c.plan.preUpsample);
  gl.bindBuffer(gl.UNIFORM_BUFFER, windowsUbo);
  const data = new Uint8Array(16384);
  data.set(new Uint8Array(u.windows.texels.buffer), 0);
  data.set(new Uint8Array(u.windows.tiles.buffer), 12288);
  gl.bufferData(gl.UNIFORM_BUFFER, data, gl.STREAM_DRAW);
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, windowsUbo);
  gl.disable(gl.BLEND);

  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, c.fbs[0]);
  gl.viewport(0, 0, ...c.sizes[0]);
  filmProgram(film.backdrop, u, all, size[0] / c.sizes[0][0]);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
  drawQuad();

  gl.useProgram(frostProg.p);
  for (const s of c.plan.steps) {
    gl.bindTexture(gl.TEXTURE_2D, c.textures[s.from]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, c.fbs[s.to]);
    gl.viewport(0, 0, ...c.sizes[s.to]);
    setUniforms(frostProg, { resolution: c.sizes[s.to], area: [0, 0, ...c.sizes[s.to]], source: 2, kernel: s.kernel, sigma: s.sigma || 0, along: s.along || [0, 0] });
    drawQuad();
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb);
  gl.viewport(0, 0, target.width, target.height);
  filmProgram(film.backdrop, u, all, 0);
  drawQuad();
  if (bare) return;

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const accent = palette().accent || [1, 1, 1];
  const rounding = radius(), width = border();
  const key = look(), ink = inks(k => setting(k));
  order.map(byId).forEach((w, i) => {
    const r = w.rect, box = paneBox(w);
    const lit = w.id === focusedId;
    shadowOf(box, lit, w.alpha);
    glassBox(appTex(w, ink, key), box, 0.999 * w.alpha, rounding);
    gl.useProgram(ringProg.p);
    setUniforms(ringProg, {
      resolution: size, area: [box[0] - width - 1, box[1] - width - 1, box[2] + 2 * width + 2, box[3] + 2 * width + 2],
      rect: box, width, rounding, roundingPower: roundingPower(), colour: accent.map(v => v * (lit ? 1 : 0.45) * w.alpha).concat(w.alpha),
    });
    drawQuad();
    if (film.frame) {
      filmProgram(film.frame, u, [r[0] - BAND, r[1] - BAND, r[2] + 2 * BAND, r[3] + 2 * BAND], 0);
      setUniforms(film.frame, { frameWindow: i, frameAlpha: w.alpha, frameBorder: width });
      drawQuad();
    }
  });
  glassBox(barTexture(ink, key), [0, 0, size[0], BAR], 0.999, 0);
}

let frameAsked = false, lastTime = 0;
function wake() { if (!frameAsked) { frameAsked = true; requestAnimationFrame(tick); } }
function tick() {
  frameAsked = false;
  if (!film) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clearColor(0.03, 0.03, 0.04, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return;
  }
  const t = now(), dt = lastTime ? t - lastTime : 0;
  lastTime = t;
  step(t, dt);
  render(t);
  if (state.menu) drawMenu();
  wake();
}

// ---- Edits

let previewTimer = 0;
function schedulePreview(delay = 90) {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(runPreview, delay);
}
async function runPreview() {
  if (!state.slug) return;
  const slug = state.slug;
  try {
    const res = await api("/api/preview", { slug, colors: state.raw });
    if (slug !== state.slug) return;
    state.inherited = res.inherited;
    state.inheritedSources = res.inherited_sources;
    state.material = res.material;
    state.contract = res.contract;
    state.metrics = res.metrics;
    settle();
    renderSpecimen(res.themeCss, res.contract, res.metrics);
    syncAll();
    await chooseScene();
  } catch (e) {
    console.error(e);
  }
}

// One door for every edit: colors.toml's key set (or removed with null), the
// settings settled, and what reads it redrawn.
function edit(key, value) {
  if (value === null || value === undefined || value === "") delete state.raw[key];
  else state.raw[key] = String(value);
  settle();
  markDirty(true);
  if (key === "density") retile();
  const resolving = value === null || key === "material";
  schedulePreview(resolving ? 0 : 90);
  syncAll(key);
  if (key === "lens") chooseScene();
  wake();
}

function markDirty(flag) {
  state.dirty = flag;
  $("resetBtn").disabled = !flag;
  $("saveBtn").classList.toggle("dirty", flag);
  $("tomlPreview").textContent = tomlText(state.raw);
}

// ---- Inspector: rows built once a theme, synced on every edit

const rows = [];
function axisRow(spec) {
  const row = el("div", "axis" + (spec.kind === "select" ? " inline" : ""));
  const label = el("div", "axis-label");
  const dot = el("button", "override-dot");
  dot.type = "button";
  dot.addEventListener("click", () => { if (spec.key in state.raw) edit(spec.key, null); });
  const name = el("span", "", esc(spec.label));
  const src = el("span", "axis-src");
  label.append(dot, name, src);
  row.append(label);
  let control, readout;
  if (spec.kind === "range") {
    readout = el("span", "axis-value");
    row.append(readout);
    control = el("input", "control");
    Object.assign(control, { type: "range", min: spec.min, max: spec.max, step: spec.step });
    control.addEventListener("input", () => edit(spec.key, control.value));
    row.append(control);
  } else if (spec.kind === "seg") {
    control = el("div", "segmented small fill control");
    for (const [val, text] of spec.options) {
      const b = el("button", "seg", esc(text));
      b.type = "button";
      b.dataset.val = val;
      b.addEventListener("click", () => edit(spec.key, val));
      control.append(b);
    }
    row.append(control);
  } else {
    const wrap = el("span", "field-select control");
    control = el("select");
    control.innerHTML = spec.options.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("");
    control.addEventListener("change", () => edit(spec.key, control.value));
    wrap.append(control);
    row.append(wrap);
  }
  const sync = () => {
    const set = spec.key in state.raw;
    const value = setting(spec.key, String(spec.fallback));
    row.classList.toggle("set", set);
    row.classList.toggle("off", Boolean(spec.off?.(state.settings)));
    dot.classList.toggle("set", set);
    dot.title = set ? `Overridden in colors.toml. Click to reset to ${state.inheritedSources[spec.key] ? sourceLabel(spec.key) + "'s" : "the default"}` : `Inherited from ${sourceLabel(spec.key)}`;
    src.textContent = set ? "" : sourceLabel(spec.key) === "default" ? "" : sourceLabel(spec.key);
    if (spec.kind === "range") {
      const v = clamp(num(state.settings, spec.key, spec.fallback), spec.min, spec.max);
      if (document.activeElement !== control) control.value = v;
      control.style.setProperty("--p", `${((v - spec.min) / (spec.max - spec.min)) * 100}%`);
      const digits = spec.step < 0.1 ? 2 : spec.step < 1 ? 1 : 0;
      readout.textContent = v.toFixed(digits) + (spec.unit ? ` ${spec.unit}` : "") + (spec.hint && v >= spec.max ? " · opaque" : "");
    } else if (spec.kind === "seg") {
      control.querySelectorAll(".seg").forEach(b => b.classList.toggle("active", b.dataset.val === value));
    } else {
      control.value = value;
    }
  };
  rows.push({ key: spec.key, sync });
  return row;
}

function renderAxes() {
  rows.length = 0;
  const host = $("axisGroups");
  host.innerHTML = "";
  for (const group of MATERIAL_GROUPS) {
    const d = el("details", "group");
    d.open = !group.closed;
    const count = el("span", "count");
    const sum = el("summary", "", esc(group.title));
    sum.append(count);
    d.append(sum);
    const body = el("div", "group-body");
    group.rows.forEach(spec => body.append(axisRow(spec)));
    d.append(body);
    host.append(d);
    rows.push({ key: null, sync: () => {
      const n = group.rows.filter(r => r.key in state.raw).length;
      count.innerHTML = n ? `<b>${n}</b> overridden` : "";
    } });
  }
  const world = $("worldAxes");
  world.innerHTML = "";
  WORLD_ROWS.forEach(spec => world.append(axisRow(spec)));
}

function syncAll(changed) {
  for (const r of rows) r.sync();
  if (!changed || ["material", "glass", "frost"].includes(changed) || TERMS[changed] || HEX.test(state.raw[changed] || "")) drawSwatchesSoon();
  syncCompass();
  syncIdentity();
  syncStatus();
  if (!changed || changed === "lens") renderLenses();
  if (!changed || rgb01(state.raw[changed]) || changed === "mode") renderPaletteBadges();
}

function syncIdentity() {
  const mode = setting("mode", "dark") === "light" ? "Light" : "Dark";
  const mat = state.material ? title(state.material) : "No material";
  $("identityPill").innerHTML = `${mode} · <b>${esc(mat)}</b>`;
  $("themeDot").style.background = setting("accent", "#4c8dff");
  $("themeDot").style.color = setting("accent", "#4c8dff");
  const where = state.hasThemeMaterial ? `material.toml on ${state.themeMaterial.base || "nothing"}` : state.material ? `colors.toml names ${state.material}` : "colors.toml names none";
  $("materialSource").textContent = where;
}

function syncStatus() {
  const g = clamp(num(state.settings, "glass", 0.85), 0, 1);
  const mode = g >= 1 ? "Opaque" : `Glass ${g.toFixed(2)} · Frost ${clamp(num(state.settings, "frost", 3), 0, 8)}`;
  const broken = $("shaderLog").classList.contains("has-error");
  const status = $("shaderStatus");
  status.classList.toggle("error", broken);
  status.querySelector("b").textContent = broken ? "Shader error" : sceneLabel(state.scene || "");
  status.querySelector("em").textContent = mode;
}

// ---- Material grid

let swatchTimer = 0;
function drawSwatchesSoon() {
  clearTimeout(swatchTimer);
  swatchTimer = setTimeout(drawSwatches, 60);
}

function renderMaterials() {
  const grid = $("materialGrid");
  grid.innerHTML = "";
  const tiles = [{ name: "", label: "None", tag: "" }];
  if (state.hasThemeMaterial) tiles.push({ name: "@theme", label: "This theme", tag: "local" });
  for (const m of state.materials) tiles.push({ name: m.name, label: title(m.name), tag: m.source === "user" ? "yours" : m.customized ? "edited" : "", about: m.description });
  for (const t of tiles) {
    const b = el("button", "mat" + (t.name ? "" : " none"));
    b.type = "button";
    b.dataset.name = t.name;
    b.title = t.about || t.label;
    const cv = el("canvas");
    cv.width = 150;
    cv.height = 90;
    b.append(cv, el("span", "mat-name", esc(t.label)));
    if (t.tag) b.append(el("span", "mat-tag", t.tag));
    b.addEventListener("click", () => pickMaterial(t.name));
    grid.append(b);
  }
  syncMaterialGrid();
  drawSwatches();
}

function pickMaterial(name) {
  if (name === "@theme") return edit("material", null);
  if (name === "" && state.hasThemeMaterial) return edit("material", null);
  edit("material", name || null);
}

function activeTile() {
  if ("material" in state.raw) return state.raw.material;
  return state.hasThemeMaterial ? "@theme" : "";
}
function syncMaterialGrid() {
  const active = activeTile();
  $("materialGrid").querySelectorAll(".mat").forEach(b => b.classList.toggle("active", b.dataset.name === active));
}

// A material's look in miniature, in 2D: the wallpaper behind a pane of its
// glass and frost, its tooth, its specular toward the key light, its rim and
// glow, each drawn larger than the engine's few percent so they read at
// this size.
const noiseCache = new Map();
function noise(scaleCells, stretch, orderK, w, h) {
  const key = `${scaleCells} ${stretch} ${orderK} ${w} ${h}`;
  if (noiseCache.has(key)) return noiseCache.get(key);
  const c = new OffscreenCanvas(w, h), x = c.getContext("2d"), img = x.createImageData(w, h);
  const hash = (i, j) => { let s = (i * 374761393 + j * 668265263) ^ 0x5bd1e995; s = Math.imul(s ^ (s >>> 13), 1274126177); return ((s ^ (s >>> 16)) >>> 0) / 4294967295; };
  const cell = Math.max(1, scaleCells);
  for (let y = 0; y < h; y++) for (let x2 = 0; x2 < w; x2++) {
    const px = x2 * Math.pow(2, -5 * stretch) / cell, py = y / cell;
    const i = Math.floor(px), j = Math.floor(py), fx = px - i, fy = py - j;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const n = (hash(i, j) * (1 - sx) + hash(i + 1, j) * sx) * (1 - sy) + (hash(i, j + 1) * (1 - sx) + hash(i + 1, j + 1) * sx) * sy;
    const v = (n * (1 - orderK) + (Math.floor(y / cell) % 2) * orderK) * 255;
    const o = 4 * (y * w + x2);
    img.data[o] = img.data[o + 1] = img.data[o + 2] = v;
    img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  noiseCache.set(key, c);
  return c;
}

function materialSettings(name) {
  const own = Object.fromEntries(Object.entries(state.themeMaterial).filter(([k]) => k !== "base"));
  if (name === "@theme") return { ...(state.materials.find(m => m.name === state.themeMaterial.base)?.settings || {}), ...own };
  return state.materials.find(m => m.name === name)?.settings || {};
}

function drawSwatches() {
  const bg = setting("background", "#1a1b20"), accent = setting("accent", "#4c8dff"), fg = setting("foreground", "#eeeeee");
  const active = activeTile();
  $("materialGrid").querySelectorAll(".mat").forEach(b => {
    const cv = b.querySelector("canvas"), x = cv.getContext("2d"), W = cv.width, H = cv.height;
    // The tile that is the theme's own shows its settings as they are now.
    const s = b.dataset.name === active ? state.settings : { ...materialSettings(b.dataset.name) };
    const n = (k, f) => num(s, k, f);
    const world = () => {
      if (state.wallpaperImg) {
        const img = state.wallpaperImg, k = Math.max(W / img.width, H / img.height);
        x.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k);
      } else {
        const g = x.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, mixHex(bg, accent, 0.55));
        g.addColorStop(1, bg);
        x.fillStyle = g;
        x.fillRect(0, 0, W, H);
      }
    };
    x.save();
    x.clearRect(0, 0, W, H);
    world();
    const pane = [26, 18, W - 52, H - 36], r = 8;
    const path = () => { x.beginPath(); x.roundRect(...pane, r); };
    const elevation = s.elevation;
    if (ELEVATION[elevation]) {
      const e = ELEVATION[elevation], a = lightAngle() * Math.PI / 180;
      x.save();
      x.shadowColor = elevation === "glow" ? accent + "aa" : "rgba(0,0,0,0.6)";
      x.shadowBlur = s.shadow_sharp === "true" ? 0 : e.range / 2;
      x.shadowOffsetX = -Math.cos(a) * e.lift;
      x.shadowOffsetY = Math.sin(a) * e.lift;
      path();
      x.fillStyle = bg;
      x.fill();
      x.restore();
    }
    path();
    x.save();
    x.clip();
    const glass = clamp(n("glass", 0.85), 0, 1);
    if (glass < 1) {
      x.filter = `blur(${1 + n("frost", 3) * 1.4}px)`;
      world();
      x.filter = "none";
    }
    x.globalAlpha = glass;
    x.fillStyle = bg;
    x.fillRect(0, 0, W, H);
    x.globalAlpha = 1;
    const tooth = clamp(n("tooth", 0), 0, 1);
    if (tooth > 0) {
      x.globalCompositeOperation = "overlay";
      x.globalAlpha = Math.min(1, tooth * 1.6);
      x.drawImage(noise(clamp(n("tooth_scale", 1), 1, 32), clamp(n("tooth_stretch", 0), 0, 1), clamp(n("tooth_order", 0), 0, 1), W, H), 0, 0);
      x.globalAlpha = 1;
      x.globalCompositeOperation = "source-over";
    }
    const a = lightAngle() * Math.PI / 180, dir = [Math.cos(a), -Math.sin(a)];
    const spec = clamp(n("specular", 0), 0, 1);
    if (spec > 0) {
      const cx = pane[0] + pane[2] / 2, cy = pane[1] + pane[3] / 2, reach = Math.hypot(pane[2], pane[3]) / 2;
      const g = x.createLinearGradient(cx + dir[0] * reach, cy + dir[1] * reach, cx - dir[0] * reach, cy - dir[1] * reach);
      const gloss = clamp(n("gloss", 0), 0, 1);
      g.addColorStop(0, `rgba(255,255,255,${0.75 * spec})`);
      g.addColorStop(0.08 + 0.5 * (1 - gloss), "rgba(255,255,255,0)");
      x.fillStyle = g;
      x.fillRect(0, 0, W, H);
    }
    const emission = clamp(n("emission", 0), 0, 1);
    if (emission > 0) {
      x.globalCompositeOperation = "screen";
      x.globalAlpha = emission * 0.5;
      x.fillStyle = accent;
      x.fillRect(0, 0, W, H);
      x.globalAlpha = 1;
      x.globalCompositeOperation = "source-over";
    }
    x.fillStyle = fg;
    x.globalAlpha = 0.75;
    x.fillRect(pane[0] + 10, pane[1] + 11, 30, 3);
    x.globalAlpha = 0.4;
    x.fillRect(pane[0] + 10, pane[1] + 19, 46, 3);
    x.globalAlpha = 1;
    x.restore();
    const rim = clamp(n("rim", 0), -1, 1);
    if (rim !== 0) {
      const g = x.createLinearGradient(pane[0] + pane[2] / 2 + dir[0] * pane[2] / 2, pane[1] + pane[3] / 2 + dir[1] * pane[3] / 2, pane[0] + pane[2] / 2 - dir[0] * pane[2] / 2, pane[1] + pane[3] / 2 - dir[1] * pane[3] / 2);
      const tone = rim > 0 ? "255,255,255" : "0,0,0";
      g.addColorStop(0, `rgba(${tone},${Math.abs(rim) * 0.95})`);
      g.addColorStop(1, `rgba(${tone},${Math.abs(rim) * 0.25})`);
      x.strokeStyle = g;
      x.lineWidth = clamp(n("rim_width", 4), 1, 64) / 4 + 0.8;
      path();
      x.stroke();
    } else {
      x.strokeStyle = "rgba(255,255,255,0.12)";
      x.lineWidth = 1;
      path();
      x.stroke();
    }
    x.restore();
  });
}

// ---- World: the key light

const SVGNS = "http://www.w3.org/2000/svg";
const svg = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.append(e);
  return e;
};
const compass = { cx: 110, cy: 110, r: 84 };
function buildCompass() {
  const root = $("compass");
  root.innerHTML = "";
  const defs = svg("defs", {}, root);
  const grad = svg("linearGradient", { id: "beam", gradientUnits: "userSpaceOnUse" }, defs);
  svg("stop", { offset: "0", "stop-color": "#ffd27a", "stop-opacity": "0.9" }, grad);
  svg("stop", { offset: "1", "stop-color": "#ffd27a", "stop-opacity": "0" }, grad);
  svg("circle", { class: "ring", cx: compass.cx, cy: compass.cy, r: compass.r + 18 }, root);
  for (let d = 0; d < 360; d += 15) {
    const major = d % 90 === 0, a = d * Math.PI / 180, r0 = compass.r + (major ? 7 : 11), r1 = compass.r + 15;
    svg("line", { class: "tick" + (major ? " major" : ""), x1: compass.cx + r0 * Math.cos(a), y1: compass.cy - r0 * Math.sin(a), x2: compass.cx + r1 * Math.cos(a), y2: compass.cy - r1 * Math.sin(a) }, root);
  }
  for (const [label, d] of [["E", 0], ["N", 90], ["W", 180], ["S", 270]]) {
    const a = d * Math.PI / 180, r = compass.r - 6;
    const t = svg("text", { class: "card", x: compass.cx + r * Math.cos(a), y: compass.cy - r * Math.sin(a) }, root);
    t.textContent = label;
  }
  compass.arc = svg("path", { class: "arc" }, root);
  compass.beam = svg("line", { class: "beam" }, root);
  compass.shadow = svg("rect", { class: "pane-shadow", width: 52, height: 38, rx: 6 }, root);
  svg("rect", { class: "pane", x: compass.cx - 26, y: compass.cy - 19, width: 52, height: 38, rx: 6 }, root);
  compass.sun = svg("circle", { class: "sun", r: 9 }, root);

  const presets = $("lightPresets");
  presets.innerHTML = "";
  for (const [label, d] of LIGHT_PRESETS) {
    const b = el("button", "chip", `${label} ${d}°`);
    b.type = "button";
    b.dataset.deg = d;
    b.addEventListener("click", () => edit("light_angle", d));
    presets.append(b);
  }

  let dragging = false;
  const angleAt = e => {
    const box = root.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width * 220 - compass.cx, y = (e.clientY - box.top) / box.height * 220 - compass.cy;
    let d = Math.round(((Math.atan2(-y, x) * 180 / Math.PI) + 360) % 360);
    if (e.shiftKey) d = Math.round(d / 15) * 15 % 360;
    return d;
  };
  root.addEventListener("pointerdown", e => { dragging = true; root.setPointerCapture(e.pointerId); edit("light_angle", angleAt(e)); });
  root.addEventListener("pointermove", e => { if (dragging) edit("light_angle", angleAt(e)); });
  root.addEventListener("pointerup", () => { dragging = false; });
  root.addEventListener("pointercancel", () => { dragging = false; });
  root.addEventListener("keydown", e => {
    const step = e.shiftKey ? 15 : 1;
    const d = { ArrowLeft: step, ArrowUp: step, ArrowRight: -step, ArrowDown: -step }[e.key];
    if (d === undefined) return;
    e.preventDefault();
    edit("light_angle", (Math.round(lightAngle()) + d + 360) % 360);
  });
  $("lightReset").addEventListener("click", () => edit("light_angle", null));
}

function syncCompass() {
  const d = lightAngle(), a = d * Math.PI / 180;
  const sx = compass.cx + compass.r * Math.cos(a), sy = compass.cy - compass.r * Math.sin(a);
  compass.sun.setAttribute("cx", sx);
  compass.sun.setAttribute("cy", sy);
  compass.beam.setAttribute("x1", sx);
  compass.beam.setAttribute("y1", sy);
  compass.beam.setAttribute("x2", compass.cx + 26 * Math.cos(a));
  compass.beam.setAttribute("y2", compass.cy - 19 * Math.sin(a));
  const grad = $("beam");
  grad.setAttribute("x1", sx); grad.setAttribute("y1", sy);
  grad.setAttribute("x2", compass.cx); grad.setAttribute("y2", compass.cy);
  const e = ELEVATION[setting("elevation", "flat")], lift = (e?.lift ?? 3) * 1.6;
  compass.shadow.setAttribute("x", compass.cx - 26 - Math.cos(a) * lift);
  compass.shadow.setAttribute("y", compass.cy - 19 + Math.sin(a) * lift);
  const r = compass.r, start = a - 0.5, end = a + 0.5;
  compass.arc.setAttribute("d", `M ${compass.cx + r * Math.cos(start)} ${compass.cy - r * Math.sin(start)} A ${r} ${r} 0 0 0 ${compass.cx + r * Math.cos(end)} ${compass.cy - r * Math.sin(end)}`);
  $("compass").setAttribute("aria-valuenow", Math.round(d));
  $("lightValue").textContent = Math.round(d);
  const set = "light_angle" in state.raw;
  $("lightReset").hidden = !set;
  $("lightReset").classList.toggle("set", set);
  $("lightSource").textContent = set ? "colors.toml" : sourceOf("light_angle") === "default" ? "default · upper left" : sourceLabel("light_angle");
  $("lightPresets").querySelectorAll(".chip").forEach(b => b.classList.toggle("active", Number(b.dataset.deg) === Math.round(d)));
}

// ---- World: lenses and wallpapers

function renderLenses() {
  const list = $("lensList");
  list.innerHTML = "";
  const chosen = setting("lens", "");
  const active = NAME.test(chosen) && state.lenses.some(l => l.name === chosen) ? chosen : "";
  const own = "backdrop.frag" in state.scenes;
  const items = [...state.lenses.map(l => ({ name: l.name, title: l.title, origin: l.origin, desc: l.description.charAt(0).toUpperCase() + l.description.slice(1) })),
    { name: "", title: "Custom backdrop.frag", origin: own ? "this theme" : "", desc: own ? "The theme's own film, edited in the Shader tab." : "None yet. Pick it to fork the lens shown into one." }];
  for (const l of items) {
    const b = el("button", "lens" + (l.name === active ? " active" : ""));
    b.type = "button";
    const glyph = el("span", "lens-glyph");
    glyph.style.background = LENS_LOOK[l.name] || `linear-gradient(135deg, ${setting("accent", "#4c8dff")}, ${setting("background", "#111")})`;
    const text = el("span", "lens-text", `<div class="lens-title">${esc(l.title)}${l.origin ? `<em>${esc(l.origin)}</em>` : ""}</div><div class="lens-desc">${esc(l.desc)}</div>`);
    b.append(glyph, text, el("span", "lens-state", l.name === active ? "Live" : ""));
    b.addEventListener("click", () => pickLens(l.name));
    list.append(b);
  }
  const lensShown = isLens(state.scene) && state.scene !== "";
  $("lensMeta").textContent = active ? `lens = "${active}"` : own ? "backdrop.frag" : "still";
  $("forkLensBtn").disabled = !lensShown;
}

function pickLens(name) {
  if (name) return edit("lens", name);
  if (!("backdrop.frag" in state.scenes)) return forkLens();
  edit("lens", null);
}

// The lens shown, copied into the theme's own backdrop.frag, and the theme
// no longer naming one, so the copy is what it draws (tools/film's order).
async function forkLens() {
  const scene = isLens(state.scene) ? state.scene : filmFor(state.wallpaper);
  await ensureLens(scene);
  const source = sceneSource(scene);
  if (!source) return;
  state.scenes["backdrop.frag"] = source;
  delete state.raw.lens;
  settle();
  markDirty(true);
  await chooseScene();
  syncAll();
  toast(`Forked ${sceneLabel(scene)} into backdrop.frag. Save to keep it.`);
}

function renderWallpapers() {
  const strip = $("wallpaperStrip");
  strip.innerHTML = "";
  for (const name of state.wallpapers) {
    const b = el("button", "wp" + (name === state.wallpaper ? " active" : ""));
    b.type = "button";
    b.title = `${name} · ${sceneLabel(filmFor(name))}`;
    const img = el("img");
    img.loading = "lazy";
    img.alt = "";
    img.src = `/api/wallpaper/${encodeURIComponent(state.slug)}/${encodeURIComponent(name)}`;
    b.append(img, el("span", "wp-label", esc(name)));
    b.addEventListener("click", () => loadWallpaper(name));
    strip.append(b);
  }
  const add = el("button", "wp wp-add", "<b>+</b>Add image");
  add.type = "button";
  add.addEventListener("click", () => $("wallpaperFile").click());
  strip.append(add);
  $("wallpaperMeta").textContent = `${state.wallpapers.length} in backgrounds/`;
  const sel = $("wallpaperSelect");
  sel.innerHTML = state.wallpapers.length
    ? state.wallpapers.map(w => `<option value="${esc(w)}">${esc(w)}</option>`).join("")
    : `<option value="">No wallpaper</option>`;
  sel.value = state.wallpaper;
}

async function uploadWallpaper(file) {
  if (!file) return;
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return toast("Use a PNG, JPEG or WebP image.");
  if (file.size > 12 * 1024 * 1024) return toast("That image is larger than 12 MB.");
  const data = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
  try {
    const res = await api(`/api/theme/${encodeURIComponent(state.slug)}/upload-wallpaper`, { filename: file.name, data });
    state.wallpapers = res.wallpapers;
    await loadWallpaper(res.filename);
    toast(`Added ${res.filename} to backgrounds/`);
  } catch (e) {
    toast(`Upload failed: ${e.message}`);
  }
}

// ---- Palette

function renderPalette() {
  const host = $("paletteGroups");
  host.innerHTML = "";
  for (const grp of PALETTE_GROUPS) {
    const d = el("details", "group");
    d.open = !grp.closed;
    d.append(el("summary", "", esc(grp.title)));
    const body = el("div", "group-body");
    body.style.gap = "0";
    for (const [key, desc, kind] of grp.keys) {
      const row = el("div", "swatch-row");
      row.dataset.key = key;
      row.dataset.on = grp.on;
      const name = el("div", "swatch-name", `<div>${esc(key.replace(/^hyprland_/, "hypr "))}</div><small>${esc(desc)}</small>`);
      if (kind === "text") {
        row.style.gridTemplateColumns = "1fr";
        const inp = el("input", "hex wide");
        inp.value = setting(key, "");
        inp.spellcheck = false;
        inp.addEventListener("change", () => edit(key, inp.value.trim() || null));
        row.append(name, inp);
      } else {
        const sw = el("label", "swatch");
        const picker = el("input");
        picker.type = "color";
        const hex = el("input", "hex");
        hex.spellcheck = false;
        const badge = el("span", "wcag");
        const apply = v => { if (HEX.test(v)) edit(key, v.toLowerCase()); };
        picker.addEventListener("input", () => apply(picker.value));
        hex.addEventListener("change", () => {
          const v = hex.value.trim();
          apply(/^[0-9a-f]{6}$/i.test(v) ? "#" + v : v);
          hex.value = setting(key, "");
        });
        sw.append(picker);
        row.append(sw, name, hex, badge);
      }
      body.append(row);
    }
    d.append(body);
    host.append(d);
  }
  renderPaletteBadges();
}

function renderPaletteBadges() {
  $("paletteGroups").querySelectorAll(".swatch-row").forEach(row => {
    const key = row.dataset.key, value = setting(key, "");
    const sw = row.querySelector(".swatch");
    if (!sw) return;
    sw.style.background = HEX.test(value) ? value : "transparent";
    sw.querySelector("input").value = HEX.test(value) ? value : "#000000";
    const hex = row.querySelector(".hex");
    if (document.activeElement !== hex) hex.value = value;
    const badge = row.querySelector(".wcag");
    const on = setting(row.dataset.on, "");
    if (HEX.test(value) && HEX.test(on) && key !== row.dataset.on) {
      const r = contrast(rgb01(value), rgb01(on));
      const need = row.dataset.on === "foreground" || ["foreground", "muted"].includes(key) ? 4.5 : 3;
      badge.className = "wcag " + (r >= need ? "pass" : "fail");
      badge.textContent = `${r.toFixed(1)}:1`;
      badge.title = `${key} against ${row.dataset.on}: needs ${need}:1`;
    } else {
      badge.className = "wcag none";
      badge.textContent = "—";
      badge.title = "";
    }
  });
}

// ---- Shader tab

function syncShaderTab() {
  const lens = isLens(state.scene);
  const editor = $("shaderSource");
  editor.value = sceneSource(state.scene) || "";
  editor.readOnly = lens;
  $("lensBanner").hidden = !lens;
  $("lensBannerTitle").textContent = lens ? `${sceneLabel(state.scene)} is a shared lens` : "";
  $("shaderFile").textContent = state.scene;
  $("applyPresetBtn").disabled = lens;
  $("presetSelect").disabled = lens;
}

// ---- Specimen and checks

function renderSpecimen(themeCss, contract, metrics) {
  $("specimen-theme-css").textContent = themeCss || "";
  $("specimenTitle").textContent = title(state.slug);
  const swEl = $("glassLayerSwatches");
  swEl.innerHTML = "";
  for (const [name, hex] of Object.entries(contract.glass)) {
    if (typeof hex !== "string" || !hex.startsWith("#")) continue;
    const div = el("div", "spec-swatch", `<strong>${esc(name)}</strong><br>${esc(hex)}`);
    div.style.background = hex;
    div.style.color = contract.text.base;
    swEl.append(div);
  }
  const rowsHtml = [
    ["FG / Glass", `${metrics.fgOnGlass}:1`, metrics.fgOnGlass >= 4.5],
    ["Muted / Glass", `${metrics.mutedOnGlass}:1`, metrics.mutedOnGlass >= 4.5],
    ["On Accent", `${metrics.onAccent}:1`, metrics.onAccent >= 4.5],
    ["Focus / Glass", `${metrics.focusOnGlass}:1`, metrics.focusOnGlass >= 3.0],
    ["Glass Gap", `${metrics.minGlassGap}/255`, metrics.minGlassGap >= 10],
  ];
  $("specimenMetrics").innerHTML = rowsHtml.map(([label, val, ok]) => `<div class="metric-row"><span>${label}</span><span class="${ok ? "pass" : "fail"}">${val}</span></div>`).join("");
  const c = state.settings;
  $("termPreview").innerHTML =
    `<span style="color:${c.green || "#3f9"}">user@omarchy</span> <span style="color:${c.cyan || "#5df"}">~/themes/${esc(state.slug)}</span>\n` +
    `<span style="color:${c.accent || "#3cf"}">❯</span> git status -sb\n` +
    `<span style="color:${c.green || "#3f9"}">M</span>  colors.toml\n` +
    `<span style="color:${c.yellow || "#fd5"}">??</span> material.toml\n` +
    `<span style="color:${c.red || "#f66"}">ERR</span> <span style="color:${c.muted || "#89a"}">0 errors · contract ${CONTRACT_VERSION}</span>`;
  const ansi = ["red", "orange", "yellow", "green", "cyan", "blue", "magenta", "brown", "bright_red", "bright_yellow", "bright_green", "bright_cyan", "bright_blue", "bright_magenta", "accent", "foreground"];
  $("ansiSwatches").innerHTML = ansi.map(k => `<div class="ansi-chip" style="background:${c[k] || "#333"}" title="${k}: ${c[k] || ""}"></div>`).join("");
  updateHealthBadge();
}

function issues() {
  const m = state.metrics, out = [];
  if (m) {
    if (m.fgOnGlass < 4.5) out.push(`Foreground on glass is ${m.fgOnGlass}:1, under 4.5:1`);
    if (m.mutedOnGlass < 4.5) out.push(`Muted text on glass is ${m.mutedOnGlass}:1, under 4.5:1`);
    if (m.onAccent < 4.5) out.push(`Text on the accent is ${m.onAccent}:1, under 4.5:1`);
    if (m.minGlassGap < 10) out.push(`The closest glass layers are ${m.minGlassGap}/255 apart, under 10/255`);
  }
  return [...out, ...(state.problems || [])];
}
function updateHealthBadge() {
  const badge = $("healthBadge"), text = badge.querySelector("span");
  const list = issues();
  if ($("shaderLog").classList.contains("has-error")) {
    badge.className = "health err";
    text.textContent = "Shader error";
  } else if (list.length) {
    badge.className = "health warn";
    text.textContent = `${list.length} check${list.length > 1 ? "s" : ""}`;
  } else {
    badge.className = "health ok";
    text.textContent = `WCAG ${state.metrics ? state.metrics.mutedOnGlass.toFixed(1) : "–"}:1`;
  }
}

// ---- Themes

async function refreshThemeList(selectSlug) {
  const data = await api("/api/themes");
  state.themes = data.themes;
  const sel = $("themeSelect"), cloneSel = $("newBaseSelect");
  sel.innerHTML = "";
  cloneSel.innerHTML = `<option value="">Blank starter</option>`;
  const groups = [["Showcase", data.themes.filter(t => t.showcase)], ["Stock", data.themes.filter(t => !t.showcase)]];
  for (const [label, list] of groups) {
    if (!list.length) continue;
    const og = el("optgroup"), cog = el("optgroup");
    og.label = label;
    cog.label = `Clone ${label.toLowerCase()}`;
    for (const t of list) {
      const opt = el("option", "", esc(`${t.displayName}${t.active ? "  ·  live" : ""}`));
      opt.value = t.slug;
      og.append(opt);
      const copt = el("option", "", esc(t.displayName));
      copt.value = t.slug;
      cog.append(copt);
    }
    sel.append(og);
    cloneSel.append(cog);
  }
  const pick = selectSlug || state.slug || data.active || data.themes[0]?.slug;
  sel.value = pick;
  return pick;
}

async function refreshMaterials() {
  const data = await api("/api/materials");
  state.materials = data.materials;
  state.userDir = data.userDir;
}

async function loadTheme(slug) {
  const data = await api(`/api/theme/${encodeURIComponent(slug)}`);
  state.slug = data.slug;
  state.raw = { ...data.raw_colors };
  state.original = { ...data.raw_colors };
  state.inherited = data.inherited;
  state.inheritedSources = data.inherited_sources;
  state.material = data.material;
  state.themeMaterial = data.theme_material;
  state.hasThemeMaterial = data.has_theme_material;
  state.scenes = {};
  state.lensSources = {};
  for (const [k, v] of Object.entries(data.scenes)) {
    if (isLens(k)) state.lensSources[lensName(k)] = v;
    else state.scenes[k] = v;
  }
  state.originalScenes = { ...state.scenes };
  state.problems = data.problems || [];
  state.contract = data.contract;
  state.metrics = data.metrics;
  state.wallpapers = data.wallpapers;
  state.scene = "";
  state.glyphImg = data.hasGlyphs ? await new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = `/themes/${encodeURIComponent(slug)}/glyphs.png`;
  }) : null;
  settle();
  retile();
  $("themeSelect").value = slug;
  markDirty(false);
  renderMaterials();
  renderPalette();
  syncAll();
  renderSpecimen(data.themeCss, data.contract, data.metrics);
  const wanted = params.get("wallpaper");
  await loadWallpaper(state.wallpapers.includes(wanted) ? wanted : state.wallpapers[0] || "");
  syncShaderTab();
  $("themeMaterialPath").textContent = `themes/${slug}/material.toml`;
}

async function saveTheme() {
  try {
    $("saveBtn").disabled = true;
    const res = await api(`/api/theme/${encodeURIComponent(state.slug)}/save`, { colors: state.raw, scenes: state.scenes });
    state.original = { ...state.raw };
    state.originalScenes = { ...state.scenes };
    state.problems = [...(res.problems || []), ...(res.shaderErrors || [])];
    markDirty(false);
    updateHealthBadge();
    toast(res.ok ? `Saved and built ${state.slug}` : `Saved with ${state.problems.length} check warning${state.problems.length > 1 ? "s" : ""}`);
  } catch (e) {
    toast(`Save failed: ${e.message}`);
  } finally {
    $("saveBtn").disabled = false;
  }
}

async function applyThemeLive() {
  try {
    $("applyBtn").disabled = true;
    const res = await api(`/api/theme/${encodeURIComponent(state.slug)}/apply`, { colors: state.raw, scenes: state.scenes });
    state.original = { ...state.raw };
    state.originalScenes = { ...state.scenes };
    if (res.save) state.problems = [...(res.save.problems || []), ...(res.save.shaderErrors || [])];
    markDirty(false);
    updateHealthBadge();
    await refreshThemeList(state.slug);
    toast(res.ok ? `${title(state.slug)} is live on the desktop` : `Apply failed: ${res.apply?.stderr || res.apply?.error || "unknown error"}`);
  } catch (e) {
    toast(`Apply failed: ${e.message}`);
  } finally {
    $("applyBtn").disabled = false;
  }
}

// ---- Custom material

function tunedKeys() {
  return Object.keys(state.raw).filter(k => CAPTURED.has(k));
}
function openMaterialDialog() {
  $("materialName").value = "";
  $("materialError").textContent = "";
  const base = $("materialBase");
  base.innerHTML = `<option value="">Nothing</option>` + state.materials.map(m => `<option value="${esc(m.name)}">${esc(title(m.name))}${m.source === "user" ? " (yours)" : ""}</option>`).join("");
  base.value = state.material || "";
  $("userMaterialsDir").textContent = state.userDir + "/";
  const tuned = tunedKeys();
  $("materialCapture").innerHTML = tuned.length
    ? tuned.map(k => `<span>${esc(k)} <b>${esc(state.raw[k])}</b></span>`).join("")
    : `<span class="none">Nothing tuned yet. It starts as an exact copy of its base.</span>`;
  $("materialDialog").showModal();
  $("materialName").focus();
}

async function saveMaterial(e) {
  e.preventDefault();
  $("materialError").textContent = "";
  const name = $("materialName").value.trim().toLowerCase();
  const base = $("materialBase").value;
  const scope = document.querySelector('input[name="materialScope"]:checked').value;
  const tuned = tunedKeys();
  const settings = Object.fromEntries(tuned.map(k => [k, state.raw[k]]));
  try {
    const res = await api("/api/materials/save", { name, base, scope, slug: state.slug, settings });
    state.materials = res.materials;
    for (const k of tuned) delete state.raw[k];
    if (scope === "user") {
      state.raw.material = name;
    } else {
      delete state.raw.material;
      state.themeMaterial = { ...(base ? { base } : {}), ...settings };
      state.hasThemeMaterial = true;
    }
    settle();
    markDirty(true);
    $("materialDialog").close();
    renderMaterials();
    await runPreview();
    toast(scope === "user" ? `Saved ${name} to your library. Save the theme to use it.` : `Saved this theme's material.toml. Save the theme to keep colors.toml in step.`);
  } catch (err) {
    $("materialError").textContent = err.message;
  }
}

// ---- Wiring

$("themeSelect").addEventListener("change", e => loadTheme(e.target.value));
$("wallpaperSelect").addEventListener("change", e => loadWallpaper(e.target.value));

function setView(view) {
  $("viewControl").querySelectorAll(".seg").forEach(b => b.classList.toggle("active", b.dataset.val === view));
  $("stage").className = `stage view-${view}`;
  requestAnimationFrame(arrange);
}
$("viewControl").querySelectorAll(".seg").forEach(b => b.addEventListener("click", () => setView(b.dataset.val)));

function setTab(tab) {
  document.querySelectorAll(".tabs .tab").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".tab-panel").forEach(p => p.classList.toggle("active", p.id === `tab-${tab}`));
}
document.querySelectorAll(".tabs .tab").forEach(b => b.addEventListener("click", () => setTab(b.dataset.tab)));

$("deriveShadesBtn").addEventListener("click", () => {
  const bg = setting("background", "#0d1117"), fg = setting("foreground", "#eef4ff"), acc = setting("accent", "#38bdf8");
  const light = setting("mode") === "light";
  const derived = {
    lighter_background: mixHex(bg, light ? "#ffffff" : fg, light ? 0.45 : 0.06),
    dark_background: mixHex(bg, "#000000", light ? 0.08 : 0.35),
    darker_background: mixHex(bg, light ? "#000000" : acc, 0.14),
    selection: mixHex(bg, acc, light ? 0.2 : 0.25),
    muted: mixHex(bg, fg, light ? 0.65 : 0.6),
    active_border_color: acc,
    active_tab_background: acc,
    hyprland_active_border: `rgba(${acc.slice(1)}ee) rgba(${mixHex(acc, fg, 0.35).slice(1)}ee) 90deg`,
    hyprland_inactive_border: `rgba(${mixHex(bg, fg, 0.3).slice(1)}aa)`,
  };
  Object.assign(state.raw, derived);
  settle();
  markDirty(true);
  renderPalette();
  syncAll();
  schedulePreview(0);
  toast("Derived the glass shades, selection, muted ink and borders");
});

let shaderTimer = 0;
$("shaderSource").addEventListener("input", () => {
  if (isLens(state.scene)) return;
  state.scenes[state.scene] = $("shaderSource").value;
  markDirty(true);
  clearTimeout(shaderTimer);
  shaderTimer = setTimeout(buildFilm, 300);
});
$("applyPresetBtn").addEventListener("click", async () => {
  if (isLens(state.scene)) return;
  const preset = $("presetSelect").value;
  const res = await api(`/api/presets/${encodeURIComponent(preset)}/${encodeURIComponent(state.slug)}`);
  state.scenes[state.scene] = res.source;
  $("shaderSource").value = res.source;
  markDirty(true);
  buildFilm();
  toast(`Loaded the ${$("presetSelect").selectedOptions[0].textContent.toLowerCase()} preset`);
});
$("forkLensBtn").addEventListener("click", forkLens);
$("forkLensBtn2").addEventListener("click", forkLens);

$("saveBtn").addEventListener("click", saveTheme);
$("applyBtn").addEventListener("click", applyThemeLive);
$("resetBtn").addEventListener("click", async () => {
  state.raw = { ...state.original };
  state.scenes = { ...state.originalScenes };
  settle();
  markDirty(false);
  renderPalette();
  state.scene = "";
  await runPreview();
  syncShaderTab();
  toast("Reset unsaved changes");
});

$("healthBadge").addEventListener("click", () => {
  const list = issues();
  if ($("shaderLog").classList.contains("has-error")) list.unshift($("shaderLog").textContent);
  $("healthBody").innerHTML = list.length
    ? `<ul class="problem-list">${list.map(p => `<li>${esc(p)}</li>`).join("")}</ul>`
    : `<p style="margin:0;color:var(--ok)">Every WCAG 4.5:1 contrast, 10/255 glass gap and contract ${CONTRACT_VERSION} shader check passes.</p>`;
  $("healthDialog").showModal();
});

$("newThemeBtn").addEventListener("click", () => {
  $("newSlug").value = "";
  $("newThemeError").textContent = "";
  $("newBaseSelect").value = "";
  $("blankStarterOpts").hidden = false;
  $("newThemeDialog").showModal();
  $("newSlug").focus();
});
$("newBaseSelect").addEventListener("change", e => { $("blankStarterOpts").hidden = Boolean(e.target.value); });
$("newThemeForm").addEventListener("submit", async e => {
  e.preventDefault();
  $("newThemeError").textContent = "";
  try {
    const res = await api("/api/themes/create", {
      slug: $("newSlug").value.trim().toLowerCase(),
      cloneFrom: $("newBaseSelect").value,
      mode: $("newModeSelect").value,
      preset: $("newPresetSelect").value,
    });
    $("newThemeDialog").close();
    await refreshThemeList(res.theme.slug);
    await loadTheme(res.theme.slug);
    toast(`Created ${res.theme.slug}`);
  } catch (err) {
    $("newThemeError").textContent = err.message;
  }
});
$("newMaterialBtn").addEventListener("click", openMaterialDialog);
$("materialForm").addEventListener("submit", saveMaterial);
document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => $(b.dataset.close).close()));

$("wallpaperFile").addEventListener("change", e => { uploadWallpaper(e.target.files[0]); e.target.value = ""; });
const strip = $("wallpaperStrip");
strip.addEventListener("dragover", e => { e.preventDefault(); strip.classList.add("drop"); });
strip.addEventListener("dragleave", () => strip.classList.remove("drop"));
strip.addEventListener("drop", e => { e.preventDefault(); strip.classList.remove("drop"); uploadWallpaper(e.dataTransfer.files[0]); });

// The desktop
let drag = null;
const capture = (node, id) => { try { node.setPointerCapture?.(id); } catch {} };
const canvasAt = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const hit = ([x, y]) => order.map(byId).reverse().find(w => !w.closed && x >= w.rect[0] && x < w.rect[0] + w.rect[2] && y >= w.rect[1] && y < w.rect[1] + w.rect[3]);
// A window's corners: its top right closes it, its bottom right resizes it.
const corner = (w, [x, y]) => x > w.rect[0] + w.rect[2] - 30 && y < w.rect[1] + 30 ? "close"
  : x > w.rect[0] + w.rect[2] - 16 && y > w.rect[1] + w.rect[3] - 16 ? "resize" : "";
canvas.addEventListener("pointerdown", e => {
  if (state.emptyView) return;
  const p = canvasAt(e), w = hit(p);
  if (!w) return;
  const at = corner(w, p);
  if (at === "close") return closeWindow(w);
  focusOn(w);
  drag = { w, from: p, rect: w.rect.slice(), moved: false, resize: at === "resize" };
  capture(canvas, e.pointerId);
});
canvas.addEventListener("pointermove", e => {
  const p = canvasAt(e);
  if (!drag) {
    const w = !state.emptyView && hit(p), at = w ? corner(w, p) : "";
    canvas.style.cursor = at === "close" ? "pointer" : at === "resize" ? "nwse-resize" : "";
    return;
  }
  const dx = p[0] - drag.from[0], dy = p[1] - drag.from[1], [x, y, w, h] = drag.rect;
  if (!drag.moved && Math.hypot(dx, dy) < 3) return;
  drag.moved = true;
  tiled = false;
  drag.w.rect = drag.resize ? clampRect([x, y, Math.max(200, w + dx), Math.max(140, h + dy)], size, 0) : clampRect([x + dx, y + dy, w, h], size, 0);
});
canvas.addEventListener("pointerup", () => { drag = null; });
canvas.addEventListener("pointercancel", () => { drag = null; });

function setEmpty(on) {
  state.emptyView = on;
  $("emptyBtn").classList.toggle("active", on);
}
function setMenu(on) {
  state.menu = on;
  $("menuBtn").classList.toggle("active", on);
}
function setGray(on) {
  state.gray = on;
  canvas.classList.toggle("gray", on);
  $("grayBtn").classList.toggle("active", on);
}
$("openWinBtn").addEventListener("click", () => {
  setEmpty(false);
  tiled = false;
  const gap = layoutGap(), n = windows.length;
  const w = Math.round(size[0] * 0.38), h = Math.round(size[1] * 0.44);
  const x = size[0] * 0.18 + (n * 37) % Math.max(1, size[0] * 0.42);
  const y = BAR + 36 + (n * 29) % Math.max(1, size[1] * 0.3);
  openWindow(clampRect([x, y, w, h], size, gap));
});
$("speakBtn").addEventListener("pointerdown", e => { capture($("speakBtn"), e.pointerId); speaking = true; $("speakBtn").classList.add("active"); });
for (const ev of ["pointerup", "pointercancel"]) $("speakBtn").addEventListener(ev, () => { speaking = false; $("speakBtn").classList.remove("active"); });
$("pulseBtn").addEventListener("click", () => {
  const target = byId(focusedId) || windows[0];
  if (target) impulse(target, Scene.LAND, 0.9);
});
$("emptyBtn").addEventListener("click", () => setEmpty(!state.emptyView));
$("grayBtn").addEventListener("click", () => setGray(!state.gray));
$("menuBtn").addEventListener("click", () => setMenu(!state.menu));
$("captureBgBtn").addEventListener("click", async () => {
  render(now(), { fb: null, width: canvas.width, height: canvas.height }, true);
  const data = canvas.toDataURL("image/png");
  try {
    const res = await api(`/api/theme/${encodeURIComponent(state.slug)}/upload-wallpaper`, { filename: `${state.slug}-still.png`, data });
    state.wallpapers = res.wallpapers;
    renderWallpapers();
    toast(`Saved ${res.filename} to backgrounds/`);
  } catch (e) {
    toast(`Could not save the wallpaper: ${e.message}`);
  }
});

addEventListener("keydown", e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    saveTheme();
    return;
  }
  const tag = e.target?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "v" && !e.repeat) speaking = true;
  if (e.key === "n") $("openWinBtn").click();
  if (e.key === "g") setGray(!state.gray);
  if (e.key === "m") setMenu(!state.menu);
});
addEventListener("keyup", e => { if (e.key === "v") speaking = false; });
new ResizeObserver(() => arrange()).observe(canvas);

// ---- Boot, and the page's own address: ?theme=&tab=&view=&wallpaper=&gray=1&empty=1&menu=1&dialog=material|new

renderAxes();
buildCompass();
arrange();
const [lensData] = await Promise.all([api("/api/lenses"), refreshMaterials()]);
state.lenses = lensData.lenses;
const initial = await refreshThemeList(params.get("theme"));
await loadTheme(initial);
if (params.get("tab")) setTab(params.get("tab"));
if (params.get("view")) setView(params.get("view"));
if (params.get("gray") === "1") setGray(true);
if (params.get("empty") === "1") setEmpty(true);
if (params.get("menu") === "1") setMenu(true);
if (params.get("dialog") === "material") openMaterialDialog();
if (params.get("dialog") === "new") $("newThemeBtn").click();
document.documentElement.dataset.ready = "1";
