// Omarchy Theme Studio: live visual theme editor powered directly by the
// repo's WebGL2 contract shaders (/plugin/*.glsl, /play/scene.js) and the
// local theme-build.py backend (/api/*).

const $ = id => document.getElementById(id);
const BAR = 26, BORDER = 2, BAND = 48;
const FOCUS_EASE = 0.32, VELOCITY_EASE = 0.08, IMPULSE_LIFE = 3, FADE = 0.2;

const PALETTE_GROUPS = [
  {
    title: "Surfaces (Glass Layers)",
    keys: [
      ["background", "Main canvas & base glass"],
      ["lighter_background", "Raised glass"],
      ["dark_background", "Sidebar / sunken glass"],
      ["darker_background", "Deepest glass"],
    ],
  },
  {
    title: "Ink",
    keys: [
      ["foreground", "Primary text"],
      ["muted", "Secondary / dimmed text"],
      ["dark_foreground", "Soft foreground"],
      ["light_foreground", "Light foreground"],
      ["bright_foreground", "Bright / pure ink"],
    ],
  },
  {
    title: "Accent & Window Borders",
    keys: [
      ["accent", "Primary brand accent"],
      ["selection", "Selection highlight"],
      ["active_border_color", "Active border color"],
      ["active_tab_background", "Active tab fill"],
      ["hyprland_active_border", "Hyprland active border", "text"],
      ["hyprland_inactive_border", "Hyprland inactive border", "text"],
    ],
  },
  {
    title: "Semantic & ANSI",
    keys: [
      ["red", "Red / Error"],
      ["orange", "Orange"],
      ["yellow", "Yellow / Warning"],
      ["green", "Green / Success"],
      ["cyan", "Cyan"],
      ["blue", "Blue"],
      ["magenta", "Magenta"],
      ["brown", "Brown"],
    ],
  },
  {
    title: "Bright ANSI",
    keys: [
      ["bright_red", "Bright Red"],
      ["bright_yellow", "Bright Yellow"],
      ["bright_green", "Bright Green"],
      ["bright_cyan", "Bright Cyan"],
      ["bright_blue", "Bright Blue"],
      ["bright_magenta", "Bright Magenta"],
    ],
  },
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
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function hexToRgb01(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec((hex || "").trim());
  if (!m) return null;
  const h = m[1];
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
}
function hexToRgb255(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec((hex || "").trim());
  if (!m) return [12, 16, 22];
  return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
}
function rgb255ToHex(rgb) {
  return "#" + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}
function mixHex(a, b, t) {
  const ra = hexToRgb255(a), rb = hexToRgb255(b);
  return rgb255ToHex(ra.map((v, i) => v + (rb[i] - v) * t));
}
function colorsToTomlText(colors) {
  return Object.entries(colors)
    .filter(([, v]) => v !== undefined && v !== null && String(v) !== "")
    .map(([k, v]) => `${k} = "${String(v).replace(/"/g, '\\"')}"`)
    .join("\n") + "\n";
}

// ---- WebGL2 Engine (reusing /plugin/*.glsl and /play/scene.js)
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

const RING = `#version 300 es
precision highp float;
in vec2 v_px;
uniform vec4 rect;
uniform vec4 colour;
uniform float width;
uniform float rounding;
layout(location = 0) out vec4 fragColor;
void main() {
    vec2 halfSize = rect.zw * 0.5;
    float r = min(rounding, min(halfSize.x, halfSize.y));
    vec2 q = abs(v_px - rect.xy - halfSize) - (halfSize - vec2(r));
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
    fragColor = colour * (d > 0.0 && d <= width ? 1.0 : 0.0);
}`;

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
  const block = gl.getUniformBlockIndex(p, "Windows");
  if (block !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, block, 0);
  return { p, at, type };
}

const vec3 = c => `vec3(${c.map(v => v.toFixed(6)).join(", ")})`;

function glassSource(palette, glassAmount) {
  const shades = Scene.shades(palette);
  const held = glassAmount < 1 && shades.length;
  return `#version 300 es
#define USE_BLUR 1
precision highp float;
in vec2 v_px;
in vec2 v_texcoord;
uniform sampler2D tex;
uniform sampler2D blurredBG;
uniform vec2 resolution;
uniform float alpha;
uniform vec4 rect;
uniform float rounding;
layout(location = 0) out vec4 fragColor;
` + (held ? `const vec3 CINEMA_BACKGROUNDS[${shades.length}] = vec3[](${shades.map(vec3).join(", ")});
const float CINEMA_GLASS = ${Math.min(Math.max(glassAmount, 0), 1).toFixed(4)};
const int CINEMA_FROST_LEVEL = 0, CINEMA_FROST_DEEP_LEVEL = 1;
const vec3 CINEMA_BACKGROUND = ${vec3(palette.background)}, CINEMA_MUTED = ${vec3(palette.muted || [0.5, 0.5, 0.5])};
${engine.dither}${engine.glass}` : "") + `
void main() {
    if (rounding > 0.0) {
        vec2 halfSize = rect.zw * 0.5;
        float r = min(rounding, min(halfSize.x, halfSize.y));
        vec2 q = abs(v_px - rect.xy - halfSize) - (halfSize - vec2(r));
        float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
        if (d > 0.5) discard;
    }
    vec4 pix = texture(tex, v_texcoord);
    vec2 blurUV = vec2(v_px.x / resolution.x, 1.0 - v_px.y / resolution.y);
` + (held ? `    pix = cinemaGlass(pix) * alpha;
    fragColor = cinemaHold(pix, blurUV, 1.0 - pix.a);` : `    pix *= alpha;
    fragColor = pix;`) + `
}`;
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
const vao = gl.createVertexArray();
gl.bindVertexArray(vao);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
const ubo = gl.createBuffer();
const ringProg = compile(RING);
const frostProg = compile(engine.frost);

let programs = null;
let glyphTex = null, feedTex = null, feedCount = 0;
let wallpaperTex = makeTexture(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
let wallpaperDims = [0, 0];

// ---- Studio State
const state = {
  themes: [],
  slug: "",
  activeScene: "backdrop.frag",
  activeWallpaper: "",
  originalColors: {},
  originalScenes: {},
  colors: {},
  scenes: {},
  palette: {},
  contract: null,
  metrics: null,
  problems: [],
  dirty: false,
  emptyView: false,
  hasGlyphs: false,
  glyphImg: null,
};

let coarse = null;
const apps = new Map();
let barTex = null, barKey = "";
let size = [1, 1], scale = 1, tiled = true;
let windows = [], order = [], focusedId = null;
let focus = { from: null, moved: -1e9, alphaFrom: 0, source: null };
let impulses = [];
let clock = { time: 12, clocked: 0 };
let voice = 0, speaking = false, nextId = 1;
const now = () => performance.now() / 1000;
const byId = id => windows.find(w => w.id === id);

document.addEventListener("visibilitychange", () => { clock.clocked = 0; });

function currentRadius() {
  const r = Number(state.colors.radius ?? 0);
  return Number.isFinite(r) ? Math.max(0, Math.min(24, r)) : 0;
}
function currentGlass() {
  const g = Number(state.colors.glass ?? 0.85);
  return Number.isFinite(g) ? Math.max(0, Math.min(1, g)) : 0.85;
}
function currentFrost() {
  const f = Number(state.colors.frost ?? 3);
  return Number.isFinite(f) ? Math.max(0, Math.min(8, f)) : 3;
}
function currentReach() {
  const r = Number(state.colors.reach ?? 600);
  return Number.isFinite(r) ? Math.max(0, r) : Infinity;
}

function buildPaletteObj() {
  const out = {};
  for (const [k, v] of Object.entries(state.colors)) {
    const rgb = hexToRgb01(v);
    if (rgb) out[k] = rgb;
  }
  return out;
}

function dropPrograms() {
  if (programs) for (const p of [programs.backdrop, programs.frame, programs.glass]) if (p) gl.deleteProgram(p.p);
  programs = null;
}

function rebuildShaders() {
  const source = state.scenes[state.activeScene] || "";
  state.palette = buildPaletteObj();
  const written = (/^\/\/ omarchy-cinema contract (\d+)\s*$/.exec(source.split("\n")[0] || "") || [])[1];
  const logEl = $("shaderLog");
  logEl.textContent = "";
  logEl.classList.remove("has-error");
  try {
    if (written !== CONTRACT_VERSION) {
      throw new Error(`First line must be // omarchy-cinema contract ${CONTRACT_VERSION}`);
    }
    const head = engine.contract + "\n#line 1\n" + source;
    const next = {
      backdrop: compile(head + engine.dither + engine["main-backdrop"]),
      frame: /\bvec4\s+frame\s*\(/.test(source) ? compile(head + engine["main-frame"]) : null,
      glass: compile(glassSource(state.palette, currentGlass())),
    };
    dropPrograms();
    programs = { ...next, slug: state.slug };
    const modeLabel = currentGlass() >= 1 ? "Opaque" : `Glass ${currentGlass().toFixed(2)} · Frost ${currentFrost()}`;
    $("shaderStatus").textContent = `${state.slug} · ${modeLabel}`;
  } catch (e) {
    if (programs && programs.slug !== state.slug) dropPrograms();
    logEl.textContent = e.message.replace(/\0/g, "").trim();
    logEl.classList.add("has-error");
    $("shaderStatus").textContent = `${state.slug} · shader error`;
  }

  // Update glyph / feed textures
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

  invalidateAppTextures();
  wake();
}

function rebuildGlassOnly() {
  state.palette = buildPaletteObj();
  if (programs) {
    try {
      const nextGlass = compile(glassSource(state.palette, currentGlass()));
      if (programs.glass) gl.deleteProgram(programs.glass.p);
      programs.glass = nextGlass;
      const modeLabel = currentGlass() >= 1 ? "Opaque" : `Glass ${currentGlass().toFixed(2)} · Frost ${currentFrost()}`;
      $("shaderStatus").textContent = `${state.slug} · ${modeLabel}`;
    } catch {}
  }
  for (const w of windows) w.rounding = currentRadius();
  invalidateAppTextures();
  wake();
}

function invalidateAppTextures() {
  for (const t of apps.values()) gl.deleteTexture(t);
  apps.clear();
  barKey = "";
}

async function loadWallpaperTexture(slug, filename) {
  if (!filename) {
    wallpaperDims = [0, 0];
    return;
  }
  const img = await new Promise(resolve => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => resolve(null);
    i.src = `/api/wallpaper/${encodeURIComponent(slug)}/${encodeURIComponent(filename)}`;
  });
  if (!img) {
    wallpaperDims = [0, 0];
    return;
  }
  if (wallpaperTex) gl.deleteTexture(wallpaperTex);
  wallpaperTex = makeTexture(img.width, img.height, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img, gl.LINEAR_MIPMAP_LINEAR);
  gl.bindTexture(gl.TEXTURE_2D, wallpaperTex);
  gl.generateMipmap(gl.TEXTURE_2D);
  wallpaperDims = [img.width, img.height];
}

// ---- Desktop Window Simulation
const layoutGap = (s = size) => Math.max(12, Math.round(Math.min(...s) * 52 / 1440));
function clampRect([x, y, rw, rh], s = size, pad = 0) {
  const maxW = Math.max(1, s[0] - 2 * pad);
  const maxH = Math.max(1, s[1] - BAR - 2 * pad);
  const w = Math.min(Math.max(1, Math.round(rw)), maxW);
  const h = Math.min(Math.max(1, Math.round(rh)), maxH);
  const nx = Math.min(Math.max(pad, Math.round(x)), Math.max(pad, s[0] - w - pad));
  const ny = Math.min(Math.max(BAR + pad, Math.round(y)), Math.max(BAR + pad, s[1] - h - pad));
  return [nx, ny, w, h];
}
function impulse(w, kind, strength) {
  const [x, y, ww, hh] = w.rect;
  impulses.push({ at: [x + ww / 2, y + hh / 2], start: now(), strength, kind, id: w.id });
  if (impulses.length > 32) impulses.shift();
}
function openWindow(rect, title) {
  const w = { id: nextId++, rect, alpha: 0, rounding: currentRadius(), lift: 0, velocity: [0, 0], moving: false, at: rect.slice(0, 2), opened: now(), closed: null, title };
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
  const gap = layoutGap(next);
  if (first) {
    Scene.layout(size, BAR, gap).forEach((r, i) => openWindow(r, ["Terminal", "Files", "T3 Code"][i]));
    focusOn(windows[0]);
    impulses = [];
    tiled = true;
    return;
  }
  if (tiled) {
    const rects = Scene.layout(size, BAR, gap);
    windows.forEach((w, i) => {
      if (!rects[i]) return;
      w.rect = rects[i];
      w.at = rects[i].slice(0, 2);
      w.velocity = [0, 0];
      w.moving = false;
    });
  } else {
    const sx = next[0] / Math.max(1, prev[0]);
    const sy = Math.max(1, next[1] - BAR) / Math.max(1, prev[1] - BAR);
    for (const w of windows) {
      const r = clampRect([w.rect[0] * sx, BAR + (w.rect[1] - BAR) * sy, w.rect[2] * sx, w.rect[3] * sy], next, gap);
      w.rect = r;
      w.at = r.slice(0, 2);
      w.velocity = [0, 0];
      w.moving = false;
    }
  }
  focus.drawn = null;
  focus.from = null;
  focus.source = null;
}

function step(t, dt) {
  const rad = currentRadius();
  for (const w of windows) {
    w.rounding = rad;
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
  impulses = impulses.filter(e => t - e.start <= IMPULSE_LIFE);
  voice += ((speaking ? 0.55 + 0.35 * Math.sin(t * 9) * Math.sin(t * 2.3) : 0) - voice) * Math.min(1, dt * 12);
  if (voice < 0.002) voice = 0;
  if (clock.clocked) clock.time = (clock.time + t - clock.clocked) % 3600;
  clock.clocked = t;
}

function buildScene(t, empty) {
  if (empty) {
    return { time: clock.time, size, reserved: [BAR, 0, 0, 0], focused: -1, focusAlpha: 0, voice: 0, windows: [], impulses: [] };
  }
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
  return {
    time: clock.time, size, reserved: [BAR, 0, 0, 0], focused, focus: focus.drawn, focusAlpha: focus.alpha, voice,
    windows: shown.map((w, i) => ({ rect: w.rect, alpha: w.alpha, rounding: w.rounding, lift: w.lift, depth: shown.length - 1 - i, velocity: w.velocity })),
    impulses: impulses.map(e => ({ at: e.at, age: t - e.start, strength: e.strength, kind: e.kind, window: index.has(e.id) ? index.get(e.id) : -1 })),
  };
}

function targets(target) {
  const plan = Scene.frost(currentFrost(), 2, [target.width, target.height]);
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

function appTex(w) {
  const [pw, ph] = [Math.max(1, Math.round(w.rect[2] * scale)), Math.max(1, Math.round(w.rect[3] * scale))];
  const key = `${w.id} ${pw} ${ph}`;
  if (apps.has(key)) return apps.get(key);
  for (const [k, t] of apps) if (k.startsWith(w.id + " ")) { gl.deleteTexture(t); apps.delete(k); }
  const c = new OffscreenCanvas(pw, ph), x = c.getContext("2d");
  const css = n => state.colors[n] || "#ffffff";
  x.fillStyle = css("background");
  x.fillRect(0, 0, pw, ph);
  x.scale(scale, scale);
  const side = w.rect[2] >= 180 ? Math.round(w.rect[2] / 4) : 0;
  if (side) {
    x.fillStyle = state.colors.dark_background || css("background");
    x.fillRect(0, 0, side, w.rect[3]);
  }
  x.fillStyle = css("foreground");
  x.font = "600 13px ui-monospace, monospace";
  x.fillText(w.title, side + 18, 26);
  x.fillText("×", w.rect[2] - 24, 26);
  // Accent pill in focused window
  x.fillStyle = css("accent");
  x.fillRect(side + 18, 36, 48, 4);
  for (let row = 0; row < 6; row++) {
    const y = 54 + row * 28;
    if (y + 18 > w.rect[3]) break;
    if (side > 40) {
      x.fillStyle = row % 2 ? css("muted") : css("foreground");
      x.fillRect(14, y, Math.max(8, side - 28 - 12 * (row % 3)), 8);
    }
    x.fillStyle = row % 3 === 2 ? css("muted") : css("foreground");
    x.fillRect(side + 18, y, Math.max(16, (w.rect[2] - side) * (0.74 - 0.08 * (row % 3)) - 18), 8);
  }
  const t = makeTexture(pw, ph, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
  apps.set(key, t);
  return t;
}

function barTexture() {
  const minute = new Date().toTimeString().slice(0, 5);
  const key = `${size} ${scale} ${minute} ${state.colors.background} ${state.colors.foreground}`;
  if (key === barKey) return barTex;
  if (barTex) gl.deleteTexture(barTex);
  const c = new OffscreenCanvas(Math.round(size[0] * scale), Math.round(BAR * scale)), x = c.getContext("2d");
  const isLight = state.colors.mode === "light";
  x.fillStyle = (isLight && state.colors.dark_background) ? state.colors.dark_background : (state.colors.background || "#000");
  x.fillRect(0, 0, c.width, c.height);
  x.scale(scale, scale);
  x.fillStyle = state.colors.foreground || "#fff";
  x.font = "12px ui-monospace, monospace";
  x.textAlign = "center";
  x.fillText(minute, size[0] / 2, 17);
  x.textAlign = "left";
  x.fillText("1  2  3", 14, 17);
  barTex = makeTexture(c.width, c.height, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
  barKey = key;
  return barTex;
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
  gl.useProgram(prog.p);
  setUniforms(prog, {
    ...u.values, area, spread, feedCount, feedPos: feedCount % 16384,
    accent: state.palette.accent || [1, 1, 1],
    background: state.palette.background || [0, 0, 0],
    glyphs: 0, feed: 1, drawnWorld: 2, worldProj: [2, 0, 0, 0, -2, 0, -1, 1, 1],
    wallpaper: 3, wallpaperSize: wallpaperDims,
  });
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, glyphTex);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, feedTex);
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, wallpaperTex);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, coarse.texture);
}
const drawQuad = () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

function glassBox(tex, box, alpha, rounding) {
  gl.useProgram(programs.glass.p);
  setUniforms(programs.glass, { resolution: size, area: box, rect: box, rounding, alpha, tex: 0, blurredBG: 1 });
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, coarse.frostTex);
  drawQuad();
}

function render(t, target = { fb: null, width: canvas.width, height: canvas.height }, bare = state.emptyView) {
  const u = Scene.uniforms(buildScene(t, bare), currentReach());
  const all = [0, 0, ...size];
  const c = targets(target);
  gl.bindBuffer(gl.UNIFORM_BUFFER, ubo);
  const data = new Uint8Array(16384);
  data.set(new Uint8Array(u.windows.texels.buffer), 0);
  data.set(new Uint8Array(u.windows.tiles.buffer), 12288);
  gl.bufferData(gl.UNIFORM_BUFFER, data, gl.STREAM_DRAW);
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo);
  gl.disable(gl.BLEND);

  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, c.fbs[0]);
  gl.viewport(0, 0, ...c.sizes[0]);
  filmProgram(programs.backdrop, u, all, size[0] / c.sizes[0][0]);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
  drawQuad();

  gl.useProgram(frostProg.p);
  for (const stepItem of c.plan.steps) {
    gl.bindTexture(gl.TEXTURE_2D, c.textures[stepItem.from]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, c.fbs[stepItem.to]);
    gl.viewport(0, 0, ...c.sizes[stepItem.to]);
    setUniforms(frostProg, {
      resolution: c.sizes[stepItem.to],
      area: [0, 0, ...c.sizes[stepItem.to]],
      source: 2,
      kernel: stepItem.kernel,
      sigma: stepItem.sigma || 0,
      along: stepItem.along || [0, 0],
    });
    drawQuad();
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb);
  gl.viewport(0, 0, target.width, target.height);
  filmProgram(programs.backdrop, u, all, 0);
  drawQuad();
  if (bare) return;

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const shown = order.map(byId);
  shown.forEach((w, i) => {
    const r = w.rect, k = w.closed ? 1 - 0.1 * (1 - w.alpha) : 0.85 + 0.15 * Math.min(1, w.alpha);
    const box = [r[0] + r[2] * (1 - k) / 2, r[1] + r[3] * (1 - k) / 2, r[2] * k, r[3] * k];
    glassBox(appTex(w), box, 0.999 * w.alpha, w.rounding);
    const lit = w.id === focusedId;
    const accent = state.palette.accent || [1, 1, 1];
    gl.useProgram(ringProg.p);
    setUniforms(ringProg, {
      resolution: size,
      area: [r[0] - BORDER, r[1] - BORDER, r[2] + 2 * BORDER, r[3] + 2 * BORDER],
      rect: r,
      width: BORDER,
      rounding: w.rounding,
      colour: accent.map(v => v * (lit ? 1 : 0.45) * w.alpha).concat(w.alpha),
    });
    drawQuad();
    if (programs.frame) {
      filmProgram(programs.frame, u, [r[0] - BAND, r[1] - BAND, r[2] + 2 * BAND, r[3] + 2 * BAND], 0);
      setUniforms(programs.frame, { frameWindow: i, frameAlpha: w.alpha, frameBorder: BORDER });
      drawQuad();
    }
  });
  glassBox(barTexture(), [0, 0, size[0], BAR], 0.999, 0);
}

let frameAsked = false, lastTime = 0;
function wake() { if (!frameAsked) { frameAsked = true; requestAnimationFrame(tick); } }
function tick() {
  frameAsked = false;
  if (!programs) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.clearColor(0.05, 0.06, 0.08, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return;
  }
  const t = now(), dt = lastTime ? t - lastTime : 0;
  lastTime = t;
  step(t, dt);
  render(t);
  wake();
}

// ---- Live Preview / Contract Refresh
let previewTimer = 0;
function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(runPreview, 90);
}

async function runPreview() {
  if (!state.slug) return;
  try {
    const res = await api("/api/preview", { slug: state.slug, colors: state.colors });
    state.contract = res.contract;
    state.metrics = res.metrics;
    renderSpecimen(res.themeCss, res.contract, res.metrics);
    updateHealthBadge();
  } catch (e) {
    console.error(e);
  }
}

function renderSpecimen(themeCss, contract, metrics) {
  $("specimen-theme-css").textContent = themeCss || "";
  $("specimenTitle").textContent = state.slug.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase());

  // Glass layer swatches
  const swEl = $("glassLayerSwatches");
  swEl.innerHTML = "";
  for (const [name, hex] of Object.entries(contract.glass)) {
    if (typeof hex !== "string" || !hex.startsWith("#")) continue;
    const div = document.createElement("div");
    div.className = "spec-swatch";
    div.style.background = hex;
    div.style.color = contract.text.base;
    div.innerHTML = `<strong>${name}</strong><br>${hex}`;
    swEl.append(div);
  }

  // Metrics
  const mEl = $("specimenMetrics");
  const rows = [
    ["FG / Glass", `${metrics.fgOnGlass}:1`, metrics.fgOnGlass >= 4.5],
    ["Muted / Glass", `${metrics.mutedOnGlass}:1`, metrics.mutedOnGlass >= 4.5],
    ["On Accent", `${metrics.onAccent}:1`, metrics.onAccent >= 4.5],
    ["Focus / Glass", `${metrics.focusOnGlass}:1`, metrics.focusOnGlass >= 3.0],
    ["Glass Gap", `${metrics.minGlassGap}/255`, metrics.minGlassGap >= 10],
  ];
  mEl.innerHTML = rows.map(([label, val, ok]) =>
    `<div class="metric-row"><span>${label}</span><span class="${ok ? "pass" : "fail"}">${val}</span></div>`
  ).join("");

  // Terminal ANSI preview
  const c = state.colors;
  $("termPreview").innerHTML =
    `<span style="color:${c.green || "#3f9"}">sean@omarchy</span> <span style="color:${c.cyan || "#5df"}">~/Projects/omarchy-live-themes</span>\n` +
    `<span style="color:${c.accent || "#3cf"}">❯</span> git status -sb\n` +
    `<span style="color:${c.green || "#3f9"}">M</span>  themes/${state.slug}/colors.toml\n` +
    `<span style="color:${c.yellow || "#fd5"}">??</span> themes/${state.slug}/backdrop.frag\n` +
    `<span style="color:${c.red || "#f66"}">ERR</span> <span style="color:${c.muted || "#89a"}">0 errors · contract ${CONTRACT_VERSION}</span>`;

  const ansiKeys = ["red", "orange", "yellow", "green", "cyan", "blue", "magenta", "brown",
                    "bright_red", "bright_yellow", "bright_green", "bright_cyan", "bright_blue", "bright_magenta", "accent", "foreground"];
  $("ansiSwatches").innerHTML = ansiKeys.map(k =>
    `<div class="ansi-chip" style="background:${c[k] || "#333"}" title="${k}: ${c[k] || ""}"></div>`
  ).join("");
}

function updateHealthBadge() {
  const badge = $("healthBadge");
  const m = state.metrics;
  const metricIssues = [];
  if (m) {
    if (m.fgOnGlass < 4.5) metricIssues.push(`Foreground on glass contrast ${m.fgOnGlass}:1 < 4.5:1`);
    if (m.mutedOnGlass < 4.5) metricIssues.push(`Muted text on glass contrast ${m.mutedOnGlass}:1 < 4.5:1`);
    if (m.onAccent < 4.5) metricIssues.push(`Text on accent contrast ${m.onAccent}:1 < 4.5:1`);
    if (m.minGlassGap < 10) metricIssues.push(`Minimum surface glass gap ${m.minGlassGap}/255 < 10/255`);
  }
  const allProblems = [...metricIssues, ...(state.problems || [])];
  if ($("shaderLog").classList.contains("has-error")) {
    badge.className = "health-badge err";
    badge.textContent = "Shader Error";
  } else if (allProblems.length) {
    badge.className = "health-badge warn";
    badge.textContent = `${allProblems.length} Check${allProblems.length > 1 ? "s" : ""}`;
  } else {
    badge.className = "health-badge ok";
    badge.textContent = "Checks OK";
  }
}

function markDirty(flag = true) {
  state.dirty = flag;
  $("resetBtn").disabled = !flag;
  $("saveBtn").textContent = flag ? "Save •" : "Save";
  $("tomlPreview").textContent = colorsToTomlText(state.colors);
}

// ---- Inspector Sync & Controls
function setSegmented(id, val) {
  const el = $(id);
  if (!el) return;
  el.querySelectorAll(".seg").forEach(b => b.classList.toggle("active", b.dataset.val === String(val)));
}

function syncInspectorFromState() {
  const c = state.colors;
  const g = currentGlass();
  const isOpaque = g >= 1;
  $("themeDot").style.background = c.accent || "#38bdf8";

  setSegmented("modeControl", c.mode === "light" ? "light" : "dark");
  setSegmented("opaqueControl", isOpaque ? "opaque" : "glass");
  $("glassRange").value = g;
  $("glassVal").textContent = g.toFixed(2);
  $("frostRange").value = currentFrost();
  $("frostVal").textContent = String(currentFrost());
  $("frostField").classList.toggle("disabled", isOpaque);
  $("reachRange").value = Math.min(1200, Number(c.reach ?? 600));
  $("reachVal").textContent = String(Number(c.reach ?? 600));

  $("radiusRange").value = currentRadius();
  $("radiusVal").textContent = String(currentRadius());
  setSegmented("controlShapeControl", c.control_shape || "match");
  $("elevationSelect").value = c.elevation || "glow";
  $("motionSelect").value = c.motion || "glide";
  setSegmented("lineControl", c.line || "foreground");
  setSegmented("lineWidthControl", String(c.line_width || "1"));
  setSegmented("labelFontControl", c.label_font || "mono");
  setSegmented("labelCaseControl", c.label_case || "none");
  const tr = Number(c.label_tracking ?? 0.04);
  $("trackingRange").value = tr;
  $("trackingVal").textContent = tr.toFixed(2);
  $("weightSelect").value = String(c.label_weight || "500");
  $("alertSelect").value = c.alert || "red";

  renderPaletteControls();
  $("shaderSource").value = state.scenes[state.activeScene] || "";
  $("tomlPreview").textContent = colorsToTomlText(state.colors);
}

function renderPaletteControls() {
  const container = $("paletteGroups");
  container.innerHTML = "";
  for (const grp of PALETTE_GROUPS) {
    const section = document.createElement("div");
    section.className = "group";
    section.innerHTML = `<h3>${grp.title}</h3>`;
    for (const [key, desc, kind] of grp.keys) {
      const val = state.colors[key] || "";
      const row = document.createElement("div");
      if (kind === "text") {
        row.className = "color-row text-row";
        row.innerHTML = `<div class="color-label">${key.replace(/^hyprland_/, "")}<small>${desc}</small></div>`;
        const inp = document.createElement("input");
        inp.type = "text";
        inp.className = "text-input";
        inp.value = val;
        inp.addEventListener("input", () => {
          state.colors[key] = inp.value;
          markDirty(true);
          schedulePreview();
        });
        row.append(inp);
      } else {
        row.className = "color-row";
        row.innerHTML = `<div class="color-label">${key}<small>${desc}</small></div>`;
        const picker = document.createElement("input");
        picker.type = "color";
        picker.value = /^#[0-9a-f]{6}$/i.test(val) ? val : "#000000";
        const hex = document.createElement("input");
        hex.type = "text";
        hex.className = "hex-input";
        hex.value = val;
        hex.spellcheck = false;

        const applyColor = nextHex => {
          if (!/^#[0-9a-f]{6}$/i.test(nextHex)) return;
          const lower = nextHex.toLowerCase();
          state.colors[key] = lower;
          picker.value = lower;
          hex.value = lower;
          if (key === "accent") $("themeDot").style.background = lower;
          markDirty(true);
          rebuildGlassOnly();
          schedulePreview();
        };
        picker.addEventListener("input", () => applyColor(picker.value));
        hex.addEventListener("change", () => {
          let v = hex.value.trim();
          if (/^[0-9a-f]{6}$/i.test(v)) v = "#" + v;
          if (/^#[0-9a-f]{6}$/i.test(v)) applyColor(v);
          else hex.value = state.colors[key] || "";
        });
        row.append(picker, hex);
      }
      section.append(row);
    }
    container.append(section);
  }
}

function updateColorKey(key, value, { rebuildGlass = false, clearIfEmpty = false } = {}) {
  if (clearIfEmpty && (value === "" || value === null)) {
    delete state.colors[key];
  } else {
    state.colors[key] = String(value);
  }
  markDirty(true);
  if (rebuildGlass) rebuildGlassOnly();
  schedulePreview();
}

// ---- Theme Loading & Actions
async function refreshThemeList(selectSlug) {
  const data = await api("/api/themes");
  state.themes = data.themes;
  const sel = $("themeSelect");
  const cloneSel = $("newBaseSelect");
  sel.innerHTML = "";
  cloneSel.innerHTML = `<option value="">Blank Starter</option>`;

  const showcase = data.themes.filter(t => t.showcase);
  const stock = data.themes.filter(t => !t.showcase);
  const addGroup = (label, list) => {
    if (!list.length) return;
    const og = document.createElement("optgroup");
    og.label = label;
    const cog = document.createElement("optgroup");
    cog.label = `Clone: ${label}`;
    for (const t of list) {
      const opt = document.createElement("option");
      opt.value = t.slug;
      opt.textContent = `${t.displayName}${t.active ? " (Live)" : ""}`;
      og.append(opt);
      const copt = document.createElement("option");
      copt.value = t.slug;
      copt.textContent = t.displayName;
      cog.append(copt);
    }
    sel.append(og);
    cloneSel.append(cog);
  };
  addGroup("Showcase Themes", showcase);
  addGroup("Stock Themes", stock);

  const pick = selectSlug || state.slug || data.active || (data.themes[0]?.slug ?? "tron-legacy");
  sel.value = pick;
  return pick;
}

async function loadTheme(slug) {
  const data = await api(`/api/theme/${encodeURIComponent(slug)}`);
  state.slug = data.slug;
  state.colors = { ...data.colors };
  state.originalColors = { ...data.colors };
  state.scenes = { ...data.scenes };
  state.originalScenes = { ...data.scenes };
  state.activeScene = "backdrop.frag";
  state.problems = data.problems || [];
  state.contract = data.contract;
  state.metrics = data.metrics;
  state.hasGlyphs = data.hasGlyphs;
  state.glyphImg = null;

  if (data.hasGlyphs) {
    state.glyphImg = await new Promise(resolve => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = `/themes/${encodeURIComponent(slug)}/glyphs.png`;
    });
  }

  // Scene selector
  const sceneSel = $("sceneSelect");
  const sceneKeys = Object.keys(state.scenes);
  sceneSel.innerHTML = sceneKeys.map(k => `<option value="${k}">${k}</option>`).join("");
  sceneSel.hidden = sceneKeys.length <= 1;

  // Wallpaper selector
  const wpSel = $("wallpaperSelect");
  wpSel.innerHTML = data.wallpapers.map(w => `<option value="${w}">${w}</option>`).join("");
  wpSel.hidden = data.wallpapers.length === 0;
  state.activeWallpaper = data.wallpapers[0] || "";
  await loadWallpaperTexture(slug, state.activeWallpaper);

  $("themeSelect").value = slug;
  markDirty(false);
  syncInspectorFromState();
  renderSpecimen(data.themeCss, data.contract, data.metrics);
  rebuildShaders();
  updateHealthBadge();
}

async function saveTheme() {
  try {
    $("saveBtn").disabled = true;
    const res = await api(`/api/theme/${encodeURIComponent(state.slug)}/save`, {
      colors: state.colors,
      scenes: state.scenes,
    });
    state.originalColors = { ...state.colors };
    state.originalScenes = { ...state.scenes };
    state.problems = [...(res.problems || []), ...(res.shaderErrors || [])];
    markDirty(false);
    updateHealthBadge();
    toast(res.ok ? `Saved & built ${state.slug}` : `Saved with ${state.problems.length} check warning(s)`);
  } catch (e) {
    toast(`Save failed: ${e.message}`);
  } finally {
    $("saveBtn").disabled = false;
  }
}

async function applyThemeLive() {
  try {
    $("applyBtn").disabled = true;
    const res = await api(`/api/theme/${encodeURIComponent(state.slug)}/apply`, {
      colors: state.colors,
      scenes: state.scenes,
    });
    state.originalColors = { ...state.colors };
    state.originalScenes = { ...state.scenes };
    if (res.save) state.problems = [...(res.save.problems || []), ...(res.save.shaderErrors || [])];
    markDirty(false);
    updateHealthBadge();
    await refreshThemeList(state.slug);
    toast(res.ok ? `Applied ${state.slug} live to desktop` : `Apply error: ${res.apply?.stderr || res.apply?.error || "failed"}`);
  } catch (e) {
    toast(`Apply failed: ${e.message}`);
  } finally {
    $("applyBtn").disabled = false;
  }
}

// ---- Wire Events
$("themeSelect").addEventListener("change", e => loadTheme(e.target.value));
$("sceneSelect").addEventListener("change", e => {
  state.activeScene = e.target.value;
  $("shaderSource").value = state.scenes[state.activeScene] || "";
  rebuildShaders();
});
$("wallpaperSelect").addEventListener("change", async e => {
  state.activeWallpaper = e.target.value;
  await loadWallpaperTexture(state.slug, state.activeWallpaper);
  wake();
});

// View switcher
document.querySelectorAll(".topbar-center .seg").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".topbar-center .seg").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    $("stage").className = `stage view-${btn.dataset.view}`;
    requestAnimationFrame(arrange);
  });
});

// Inspector tabs
document.querySelectorAll(".inspector-tabs .tab").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".inspector-tabs .tab").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    $(`tab-${btn.dataset.tab}`).classList.add("active");
  });
});

// Material controls
function bindSegmented(id, cb) {
  $(id).querySelectorAll(".seg").forEach(b => {
    b.addEventListener("click", () => {
      setSegmented(id, b.dataset.val);
      cb(b.dataset.val);
    });
  });
}

bindSegmented("modeControl", val => updateColorKey("mode", val, { rebuildGlass: true }));
bindSegmented("opaqueControl", val => {
  if (val === "opaque") {
    $("glassRange").value = "1";
    $("glassVal").textContent = "1.00";
    $("frostField").classList.add("disabled");
    delete state.colors.frost;
    updateColorKey("glass", "1", { rebuildGlass: true });
  } else {
    const g = currentGlass() >= 1 ? 0.50 : currentGlass();
    $("glassRange").value = String(g);
    $("glassVal").textContent = g.toFixed(2);
    $("frostField").classList.remove("disabled");
    if (!state.colors.frost) state.colors.frost = "3";
    $("frostRange").value = state.colors.frost;
    $("frostVal").textContent = state.colors.frost;
    updateColorKey("glass", String(g), { rebuildGlass: true });
  }
});

$("glassRange").addEventListener("input", e => {
  const g = Number(e.target.value);
  $("glassVal").textContent = g.toFixed(2);
  setSegmented("opaqueControl", g >= 1 ? "opaque" : "glass");
  $("frostField").classList.toggle("disabled", g >= 1);
  if (g >= 1) delete state.colors.frost;
  updateColorKey("glass", g >= 1 ? "1" : g.toFixed(2), { rebuildGlass: true });
});
$("frostRange").addEventListener("input", e => {
  $("frostVal").textContent = e.target.value;
  updateColorKey("frost", e.target.value, { rebuildGlass: true });
});
$("reachRange").addEventListener("input", e => {
  $("reachVal").textContent = e.target.value;
  updateColorKey("reach", e.target.value);
  wake();
});
$("radiusRange").addEventListener("input", e => {
  $("radiusVal").textContent = e.target.value;
  updateColorKey("radius", e.target.value, { rebuildGlass: true });
});
bindSegmented("controlShapeControl", val => updateColorKey("control_shape", val));
$("elevationSelect").addEventListener("change", e => updateColorKey("elevation", e.target.value));
$("motionSelect").addEventListener("change", e => updateColorKey("motion", e.target.value));
bindSegmented("lineControl", val => updateColorKey("line", val));
bindSegmented("lineWidthControl", val => updateColorKey("line_width", val));
bindSegmented("labelFontControl", val => updateColorKey("label_font", val));
bindSegmented("labelCaseControl", val => updateColorKey("label_case", val));
$("trackingRange").addEventListener("input", e => {
  const v = Number(e.target.value);
  $("trackingVal").textContent = v.toFixed(2);
  updateColorKey("label_tracking", String(v));
});
$("weightSelect").addEventListener("change", e => updateColorKey("label_weight", e.target.value));
$("alertSelect").addEventListener("change", e => updateColorKey("alert", e.target.value));

// Auto-derive shades helper
$("deriveShadesBtn").addEventListener("click", () => {
  const bg = state.colors.background || "#0d1117";
  const fg = state.colors.foreground || "#eef4ff";
  const acc = state.colors.accent || "#38bdf8";
  const isLight = state.colors.mode === "light";
  state.colors.lighter_background = mixHex(bg, isLight ? "#ffffff" : fg, isLight ? 0.45 : 0.06);
  state.colors.dark_background = mixHex(bg, isLight ? "#000000" : "#000000", isLight ? 0.08 : 0.35);
  state.colors.darker_background = mixHex(bg, isLight ? "#000000" : acc, isLight ? 0.14 : 0.14);
  state.colors.selection = mixHex(bg, acc, isLight ? 0.20 : 0.25);
  state.colors.muted = mixHex(bg, fg, isLight ? 0.65 : 0.60);
  state.colors.active_border_color = acc;
  state.colors.active_tab_background = acc;
  const aHex = acc.replace("#", "");
  const a2 = mixHex(acc, fg, 0.35).replace("#", "");
  const dim = mixHex(bg, fg, 0.30).replace("#", "");
  state.colors.hyprland_active_border = `rgba(${aHex}ee) rgba(${a2}ee) 90deg`;
  state.colors.hyprland_inactive_border = `rgba(${dim}aa)`;
  markDirty(true);
  syncInspectorFromState();
  rebuildGlassOnly();
  schedulePreview();
  toast("Derived glass shades, selection, muted ink, and borders");
});

// Shader editing & presets
let shaderTimer = 0;
$("shaderSource").addEventListener("input", () => {
  state.scenes[state.activeScene] = $("shaderSource").value;
  markDirty(true);
  clearTimeout(shaderTimer);
  shaderTimer = setTimeout(() => { rebuildShaders(); updateHealthBadge(); }, 300);
});
$("applyPresetBtn").addEventListener("click", async () => {
  const preset = $("presetSelect").value;
  const res = await api(`/api/presets/${encodeURIComponent(preset)}/${encodeURIComponent(state.slug)}`);
  state.scenes[state.activeScene] = res.source;
  $("shaderSource").value = res.source;
  markDirty(true);
  rebuildShaders();
  toast(`Loaded ${preset} shader preset`);
});

// Save, Reset, Apply
$("saveBtn").addEventListener("click", saveTheme);
$("applyBtn").addEventListener("click", applyThemeLive);
$("resetBtn").addEventListener("click", () => {
  state.colors = { ...state.originalColors };
  state.scenes = { ...state.originalScenes };
  markDirty(false);
  syncInspectorFromState();
  rebuildShaders();
  schedulePreview();
  toast("Reset unsaved changes");
});

// Health dialog
$("healthBadge").addEventListener("click", () => {
  const body = $("healthBody");
  const issues = [...(state.problems || [])];
  if ($("shaderLog").classList.contains("has-error")) issues.unshift($("shaderLog").textContent);
  body.innerHTML = issues.length
    ? `<ul class="problem-list">${issues.map(p => `<li>${p}</li>`).join("")}</ul>`
    : `<p style="margin:0;color:var(--s-ok)">All WCAG 4.5:1 contrast, 10/255 glass-gap, and contract ${CONTRACT_VERSION} shader checks pass.</p>`;
  $("healthDialog").showModal();
});

// New / Clone theme dialog
$("newThemeBtn").addEventListener("click", () => {
  $("newSlug").value = "";
  $("newThemeError").textContent = "";
  $("newBaseSelect").value = "";
  $("blankStarterOpts").hidden = false;
  $("newThemeDialog").showModal();
  $("newSlug").focus();
});
$("newBaseSelect").addEventListener("change", e => {
  $("blankStarterOpts").hidden = Boolean(e.target.value);
});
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
    toast(`Created theme ${res.theme.slug}`);
  } catch (err) {
    $("newThemeError").textContent = err.message;
  }
});

document.querySelectorAll("[data-close]").forEach(btn => {
  btn.addEventListener("click", () => $(btn.dataset.close).close());
});

// Desktop canvas interactions
let drag = null;
const capture = (el, id) => { try { el.setPointerCapture?.(id); } catch {} };
const canvasAt = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const hit = ([x, y]) => order.map(byId).reverse().find(w => !w.closed && x >= w.rect[0] && x < w.rect[0] + w.rect[2] && y >= w.rect[1] && y < w.rect[1] + w.rect[3]);

canvas.addEventListener("pointerdown", e => {
  if (state.emptyView) return;
  const p = canvasAt(e), w = hit(p);
  if (!w) return;
  if (p[0] > w.rect[0] + w.rect[2] - 30 && p[1] < w.rect[1] + 30) return closeWindow(w);
  focusOn(w);
  drag = { w, from: p, rect: w.rect.slice(), moved: false };
  capture(canvas, e.pointerId);
});
canvas.addEventListener("pointermove", e => {
  if (!drag) return;
  const p = canvasAt(e), dx = p[0] - drag.from[0], dy = p[1] - drag.from[1];
  if (!drag.moved && Math.hypot(dx, dy) < 3) return;
  drag.moved = true;
  tiled = false;
  drag.w.rect = clampRect([drag.rect[0] + dx, drag.rect[1] + dy, drag.rect[2], drag.rect[3]], size, 0);
});
canvas.addEventListener("pointerup", () => { drag = null; });
canvas.addEventListener("pointercancel", () => { drag = null; });

$("openWinBtn").addEventListener("click", () => {
  state.emptyView = false;
  $("emptyBtn").classList.remove("active");
  tiled = false;
  const gap = layoutGap(), n = windows.length;
  const w = Math.round(size[0] * 0.38), h = Math.round(size[1] * 0.44);
  const x = size[0] * 0.18 + (n * 37) % Math.max(1, size[0] * 0.42);
  const y = BAR + 36 + (n * 29) % Math.max(1, size[1] * 0.30);
  openWindow(clampRect([x, y, w, h], size, gap), "Window " + nextId);
});
$("speakBtn").addEventListener("pointerdown", e => { capture($("speakBtn"), e.pointerId); speaking = true; });
$("speakBtn").addEventListener("pointerup", () => { speaking = false; });
$("speakBtn").addEventListener("pointercancel", () => { speaking = false; });
$("pulseBtn").addEventListener("click", () => {
  const target = byId(focusedId) || windows[0];
  if (target) impulse(target, Scene.LAND, 0.9);
});
$("emptyBtn").addEventListener("click", () => {
  state.emptyView = !state.emptyView;
  $("emptyBtn").classList.toggle("active", state.emptyView);
});
$("captureBgBtn").addEventListener("click", async () => {
  const prevEmpty = state.emptyView;
  state.emptyView = true;
  render(now(), { fb: null, width: canvas.width, height: canvas.height }, true);
  const dataUrl = canvas.toDataURL("image/png");
  state.emptyView = prevEmpty;
  try {
    const res = await api(`/api/theme/${encodeURIComponent(state.slug)}/wallpaper`, { dataUrl });
    toast(`Saved wallpaper ${res.filename}`);
  } catch (e) {
    toast(`Wallpaper capture failed: ${e.message}`);
  }
});

addEventListener("keydown", e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    saveTheme();
    return;
  }
  const tag = e.target?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  if (e.key === "v" && !e.repeat) speaking = true;
  if (e.key === "n") $("openWinBtn").click();
});
addEventListener("keyup", e => { if (e.key === "v") speaking = false; });

new ResizeObserver(() => arrange()).observe(canvas);

// Boot
arrange();
const initial = await refreshThemeList();
await loadTheme(initial);
