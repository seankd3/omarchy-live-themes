// The desktop's apps as Omarchy's own theme previews show them
// (themes/*/preview.png): Neovim, btop, a terminal and Files, under the bar.
// Each is painted in colors.toml's colours. Every flat ground is one of the
// four background shades exactly, snapped to whole device pixels, so the
// glass (plugin/glass.glsl, cinemaShade()) layers each as it does a real
// app's; ink is opaque over it.

const MONO = '"JetBrainsMono Nerd Font", "JetBrains Mono", ui-monospace, monospace';
const SANS = '"Adwaita Sans", Inter, system-ui, sans-serif';

// What a key falls back to when colors.toml leaves it out, as the engine
// reads a missing shade: its background's layer.
const FALLBACK = {
  dark_background: "background", darker_background: "dark_background", lighter_background: "background",
  selection: "lighter_background", muted: "foreground", light_foreground: "foreground",
  dark_foreground: "muted", accent: "blue", orange: "yellow", magenta: "blue", cyan: "blue",
};
export const INKS = ["background", "dark_background", "darker_background", "lighter_background", "selection", "foreground",
  "light_foreground", "dark_foreground", "muted", "accent", "red", "orange", "yellow", "green", "cyan", "blue", "magenta"];
const HEX = /^#[0-9a-f]{6}$/i;

export function inks(get) {
  const out = {};
  const of = k => HEX.test(get(k) || "") ? get(k) : FALLBACK[k] ? of(FALLBACK[k]) : k === "background" ? "#000000" : "#808080";
  for (const k of INKS) out[k] = of(k);
  return out;
}

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => "#" + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, "0")).join("");
const luma = hex => { const [r, g, b] = rgb(hex); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };

// A pen over a 2D context scaled to logical px: grounds and rules snapped to
// device pixels, text on a monospace grid of `cw` by `lh`.
function pen(x, s, ink, fs) {
  const snap = v => Math.round(v * s) / s;
  x.font = `${fs}px ${MONO}`;
  const cw = x.measureText("0").width, lh = Math.round(fs * 1.5);
  x.textBaseline = "middle";
  const p = {
    x, s, ink, fs, cw, lh, snap,
    fill(c, rx, ry, rw, rh) {
      const x0 = snap(rx), y0 = snap(ry), x1 = snap(rx + rw), y1 = snap(ry + rh);
      if (x1 <= x0 || y1 <= y0) return;
      x.fillStyle = ink[c] || c;
      x.fillRect(x0, y0, x1 - x0, y1 - y0);
    },
    // A one device pixel rule, horizontal or vertical.
    hline(c, x0, x1, y) { p.fill(c, x0, snap(y), x1 - x0, 1 / s); },
    vline(c, xx, y0, y1) { p.fill(c, snap(xx), y0, 1 / s, y1 - y0); },
    font(spec = "") { x.font = `${spec} ${fs}px ${MONO}`.trim(); },
    // Text whose row starts at `ty`, `lh` tall.
    text(c, str, tx, ty, align = "left") {
      x.fillStyle = ink[c] || c;
      x.textAlign = align;
      x.fillText(str, snap(tx), snap(ty + lh / 2));
    },
    // Coloured runs on the grid from column `col`: [[colour, text, font?], ...].
    runs(list, ox, ty, col = 0) {
      for (const [c, str, f] of list) {
        if (f) p.font(f);
        if (str.trim()) p.text(c, str, ox + col * cw, ty);
        if (f) p.font();
        col += [...str].length;
      }
      return col;
    },
    clip(rx, ry, rw, rh, draw) {
      x.save();
      x.beginPath();
      x.rect(snap(rx), snap(ry), snap(rw), snap(rh));
      x.clip();
      draw();
      x.restore();
    },
    path(draw, { stroke, fill, width = 1.2 } = {}) {
      x.beginPath();
      draw(x);
      if (fill) { x.fillStyle = ink[fill] || fill; x.fill(); }
      if (stroke) { x.strokeStyle = ink[stroke] || stroke; x.lineWidth = width; x.lineCap = "round"; x.lineJoin = "round"; x.stroke(); }
    },
  };
  return p;
}

// ---- Neovim (LazyVim): neo-tree, the buffer, lualine

const TREE = [
  [0, "open", "omarchy"],
  [1, "open", "bin"],
  [2, "sh", "omarchy-theme-bg-next"],
  [2, "sh", "omarchy-theme-bg-set"],
  [2, "sh", "omarchy-theme-color", "M"],
  [2, "sh", "omarchy-theme-current"],
  [2, "sh", "omarchy-theme-install"],
  [2, "sh", "omarchy-theme-list"],
  [2, "sh", "omarchy-theme-set", "M", true],
  [2, "sh", "omarchy-theme-set-browser"],
  [2, "sh", "omarchy-theme-set-foot"],
  [2, "sh", "omarchy-theme-set-gnome"],
  [2, "sh", "omarchy-theme-set-keyboard"],
  [1, "dir", "config"],
  [1, "dir", "default"],
  [1, "open", "themes"],
  [2, "open", "kanagawa"],
  [3, "toml", "colors.toml", "M"],
  [3, "toml", "material.toml", "U"],
  [3, "png", "preview.png"],
  [2, "dir", "tokyo-night"],
  [2, "dir", "wii"],
  [1, "md", "README.md"],
  [1, "file", "version"],
];
const TREE_ICON = {
  open: ["\uf07c", "blue"], dir: ["\uf07b", "blue"], sh: ["\ue795", "green"], toml: ["\ue615", "muted"],
  png: ["\uf1c5", "magenta"], md: ["\uf48a", "blue"], file: ["\uf15b", "foreground"],
};
const GIT = { M: "yellow", U: "green" };

// omarchy-theme-set, lines 122 to 150, as upstream has them.
const CODE_FIRST = 122, CODE_CURSOR = 146;
const CODE = String.raw`local current_theme_backgrounds="$CURRENT_THEME_PATH/backgrounds"
local backgrounds=()
local current_background remembered_background state_file index next_index i

CHOSEN_THEME_BACKGROUND=""
mapfile -d '' -t backgrounds < <(
  find -L "$HOME/.config/omarchy/backgrounds/$THEME_NAME/" "$theme_path/backgrounds/" -maxdepth 1 -type f \
    \( -iname '*.jpg' -o -iname '*.jpeg' -o -iname '*.png' -o -iname '*.gif' -o -iname '*.webp' \
       -o -iname '*.mp4' -o -iname '*.m4v' -o -iname '*.mov' -o -iname '*.webm' \) \
    -print0 2>/dev/null | sort -z
)

(( ${"$"}{#backgrounds[@]} > 0 )) || return 1

if [[ $PREVIOUS_THEME_NAME == "$THEME_NAME" ]]; then
  current_background=$(readlink "$CURRENT_BACKGROUND_LINK" 2>/dev/null || true)
  if [[ $theme_path != $CURRENT_THEME_PATH && ${"$"}{current_background%/*} == $current_theme_backgrounds ]]; then
    current_background="$theme_path/backgrounds/${"$"}{current_background##*/}"
  fi

  index=-1
  for i in "${"$"}{!backgrounds[@]}"; do
    if [[ ${"$"}{backgrounds[$i]} == $current_background ]]; then
      index=$i
      break
    fi
  done

  if (( index != -1 )); then`.split("\n");

// Bash as LazyVim's treesitter colours it, a rule list in order.
const BASH = [
  ["muted", /^#.*/],
  ["string", /^"(?:\\.|[^"\\])*"/],
  ["green", /^'[^']*'/],
  ["cyan", /^\$\{[^}]*\}|^\$[\w#@!?*]+/],
  ["muted", /^\$\(\(?/],
  ["magenta", /^(?:local|if|then|fi|for|in|do|done|return|else|elif|while)\b/],
  ["blue", /^(?:mapfile|find|readlink|sort|true)\b/],
  ["yellow", /^-{1,2}[a-zA-Z][\w-]*/],
  ["orange", /^-?\d+\b/],
  ["red", /^(?:==|!=|&&|\|\||2>|>|<|\|)/],
  ["muted", /^(?:\[\[|\]\]|\(\(|\)\)|[()[\]{};=%\\])/],
  ["foreground", /^[\w./~*]+|^\s+|^./],
];
function bash(line) {
  const out = [];
  for (let rest = line; rest;) {
    const [c, m] = BASH.map(([c, re]) => [c, re.exec(rest)]).find(([, m]) => m);
    const word = m[0];
    if (c === "string") for (const part of word.split(/(\$\{[^}]*\}|\$\w+)/)) part && out.push([part[0] === "$" ? "cyan" : "green", part]);
    else out.push([c, word, c === "magenta" || (c === "muted" && word[0] === "#") ? "italic" : ""]);
    rest = rest.slice(word.length);
  }
  return out;
}

function neovim(p, W, H) {
  const { cw, lh } = p;
  p.fill("background", 0, 0, W, H);
  const body = H - lh, top = Math.round(lh * 0.3);
  const side = Math.min(Math.round(cw * 30), Math.round(W * 0.38));
  p.fill("dark_background", 0, 0, side, body);
  const rows = Math.max(1, Math.floor((body - top) / lh));
  p.clip(0, 0, side, body, () => TREE.slice(0, rows).forEach(([depth, kind, name, git, active], i) => {
    const y = top + i * lh;
    if (active) {
      p.fill("selection", 0, y, side, lh);
      p.fill("accent", 0, y, 2, lh);
    }
    for (let d = 1; d <= depth; d++) p.vline("selection", cw * (2 * d + 0.5), y, y + lh);
    const [glyph, colour] = TREE_ICON[kind];
    const col = 2 + 2 * depth;
    if (kind === "open" || kind === "dir") p.text("muted", kind === "open" ? "\uf47c" : "\uf460", cw * (col - 1.6), y);
    p.text(colour, glyph, cw * col, y);
    p.font(active ? "bold" : "");
    p.text(active ? "accent" : kind === "open" || kind === "dir" ? "blue" : git ? GIT[git] : "foreground", name, cw * (col + 2), y);
    p.font();
    if (git) p.text(GIT[git], git, side - cw * 1.6, y);
  }));

  // The buffer scrolled to keep the cursor three lines off the bottom.
  const nums = side + cw * 0.5, code = nums + cw * 6;
  const first = Math.max(0, Math.min(CODE_CURSOR - CODE_FIRST + 4 - rows, CODE.length - rows));
  p.clip(side, 0, W - side, body, () => CODE.slice(first, first + rows).forEach((line, i) => {
    const y = top + i * lh, n = CODE_FIRST + first + i, here = n === CODE_CURSOR;
    if (here) p.fill("lighter_background", side, y, W - side, lh);
    p.font(here ? "bold" : "");
    p.text(here ? "accent" : "muted", String(n), nums + cw * 4, y, "right");
    p.font();
    const indent = line.match(/^ */)[0].length;
    for (let g = 0; g + 2 <= indent; g += 2) p.vline("selection", code + cw * (g + 0.5), y, y + lh);
    p.runs(bash(line), code, y);
    if (here) {
      p.fill("foreground", code + cw * indent, y + 1, cw, lh - 2);
      p.text("background", line.trim()[0], code + cw * indent, y);
    }
  }));

  // lualine: mode, branch and file on the left, place and clock on the right.
  const y = body;
  p.fill("darker_background", 0, y, W, lh);
  p.font("bold");
  const mode = " NORMAL ";
  p.fill("accent", 0, y, cw * mode.length, lh);
  p.text("background", mode, 0, y);
  p.font();
  let x = cw * mode.length;
  const arrow = (c, at, right = true) => p.path(g => {
    const a = p.snap(at), w = lh * 0.45;
    g.moveTo(a, p.snap(y)); g.lineTo(right ? a + w : a - w, y + lh / 2); g.lineTo(a, p.snap(y + lh)); g.closePath();
  }, { fill: c });
  const branch = "  \ue725 main ";
  p.fill("lighter_background", x, y, cw * branch.length, lh);
  arrow("accent", x);
  p.text("foreground", branch, x, y);
  x += cw * branch.length;
  arrow("lighter_background", x);
  const clock = " \uf017 20:22 ", place = " 27%  146:1  ";
  const right = W - cw * clock.length, mid = right - cw * place.length;
  p.fill("lighter_background", mid, y, right - mid, lh);
  p.fill("accent", right, y, W - right, lh);
  arrow("lighter_background", mid, false);
  arrow("accent", right, false);
  p.text("foreground", place, mid, y);
  p.font("bold");
  p.text("background", clock, right, y);
  p.font();
  p.clip(x + cw, y, mid - x - cw * 2, lh, () => p.runs([["blue", "\ue795 "], ["foreground", "omarchy/bin/omarchy-theme-set"], ["muted", "  [+]"]], x + cw, y));
}

// ---- btop: cpu, mem and disks, net and proc, as Omarchy's btop.theme colours them

// A steady pseudo-random wave, 0 to 1.
const wave = (i, seed) => Math.min(0.97, Math.max(0.03,
  0.3 + 0.18 * Math.sin(i * 0.37 + seed) + 0.12 * Math.sin(i * 1.3 + seed * 2) + 0.12 * Math.abs(Math.sin(i * 12.9898 + seed * 78.2) * 43758.5) % 1 - 0.06));

// A box btop draws: rounded, its titles cut into its top edge like ┐¹cpu┌.
function box(p, colour, x0, y0, x1, y1, titles = [], rights = [], bottoms = []) {
  const { cw, lh, s, x } = p, h = 0.5 / s;
  const cx0 = p.snap(x0 + cw / 2) + h, cy0 = p.snap(y0 + lh / 2) + h, cx1 = p.snap(x1 - cw / 2) + h, cy1 = p.snap(y1 - lh / 2) + h;
  x.beginPath();
  x.roundRect(cx0, cy0, cx1 - cx0, cy1 - cy0, cw * 0.6);
  x.strokeStyle = p.ink[colour];
  x.lineWidth = 1 / s;
  x.stroke();
  const cut = (list, at, row, fromRight) => {
    let col = at;
    for (const [text, c = "foreground", sup] of list) {
      const n = [...text].length + (sup ? 1 : 0);
      const left = fromRight ? x1 - cw * (col + n + 1) : x0 + cw * col;
      if (left < x0 + cw || left + cw * (n + 1) > x1 - cw) return;
      p.fill("background", left, row, cw * (n + 1), lh / 2 + 1);
      p.vline(colour, left + cw / 2, row + lh / 2, row + lh * 0.82);
      p.vline(colour, left + cw * (n + 0.5), row + lh / 2, row + lh * 0.82);
      p.hline(colour, left, left + cw / 2, row + lh / 2);
      p.hline(colour, left + cw * (n + 0.5), left + cw * (n + 1), row + lh / 2);
      p.fill("background", left + cw * 0.5 + 1 / s, row, cw * n - 1 / s, lh);
      if (sup) p.text("accent", sup, left + cw * 0.5, row);
      p.font("bold");
      p.text(c, text, left + cw * (sup ? 1.5 : 0.5), row);
      p.font();
      col += n + 1;
    }
  };
  cut(titles, 1, y0, false);
  cut(rights, 1, y0, true);
  cut(bottoms, 1, y1 - lh, false);
}

// A meter of cells, filled to `v` along its gradient (colour names).
function meter(p, x0, y, cells, v, grad) {
  const { cw, lh, fs } = p, filled = Math.round(v * cells);
  for (let i = 0; i < cells; i++) {
    const c = i < filled ? grad[Math.min(grad.length - 1, Math.floor(i / cells * grad.length))] : "selection";
    p.fill(c, x0 + i * cw + cw * 0.12, y + (lh - fs * 0.62) / 2, cw * 0.76, fs * 0.62);
  }
}

// A braille graph btop draws: two columns of four dots a cell, filled up
// from the bottom (or down from the top), coloured by height.
function graph(p, x0, y0, cols, rows, series, grad, down = false) {
  const { cw, lh } = p, dot = Math.max(1 / p.s, Math.min(cw, lh / 2) * 0.24);
  const sx = cw / 2, sy = lh / 4;
  for (let c = 0; c < cols; c++) for (let half = 0; half < 2; half++) {
    const k = Math.round(series(c * 2 + half) * rows * 4);
    for (let d = 0; d < k; d++) {
      const row = Math.floor(d / 4), cell = rows - 1 - row, yIn = 3 - d % 4;
      const ty = down ? y0 + (row * 4 + d % 4) * sy : y0 + cell * lh + yIn * sy;
      const band = grad[Math.min(grad.length - 1, Math.floor(row / rows * grad.length))];
      p.fill(band, x0 + c * cw + half * sx + (sx - dot) / 2, ty + (sy - dot) / 2, dot, dot);
    }
  }
}

const PROCS = [
  [2206746, "nvim", "nvim --embed /home/dhh/omarchy", "71M", 0.2],
  [2196331, "quickshell", "quickshell -n -p /usr/share/omarchy", "473M", 1.4],
  [2217351, "foot", "foot --app-id=omarchy-theme", "22M", 0.0],
  [2217353, "btop", "btop", "7.4M", 0.8],
  [2206747, "nautilus", "nautilus --new-window", "140M", 0.0],
  [1604520, "claude", "claude --permission-mode auto", "338M", 2.1],
  [2527390, "t3-code", "t3-code --ozone-platform=wayland", "412M", 1.2],
  [689010, "Hyprland", "Hyprland", "210M", 3.4],
  [1810185, "herdr", "/usr/bin/herdr server", "34M", 0.0],
  [83518, "node", "/usr/bin/node --max-old-space", "895M", 0.3],
  [2178972, "kworker/", "", "0B", 0.0, "root"],
  [766, "dmcrypt_", "", "0B", 0.0, "root"],
];
const CPU = ["cyan", "blue", "magenta"], HEAT = ["green", "yellow", "red"];

function btop(p, W, H) {
  const { cw, lh } = p;
  p.fill("background", 0, 0, W, H);
  const C = Math.floor(W / cw - 2), R = Math.floor(H / lh - 0.6);
  if (C < 30 || R < 12) return;
  const ox = (W - C * cw) / 2, oy = (H - R * lh) / 2;
  const X = c => ox + c * cw, Y = r => oy + r * lh;
  const cpuR = Math.max(8, Math.round(R * 0.38)), L = Math.round(C * 0.46);
  const memR = Math.max(6, Math.round((R - cpuR) * 0.52));

  // ¹cpu: its graph on the left, the package and its cores on the right.
  box(p, "magenta", X(0), Y(0), X(C), Y(cpuR), [["cpu", "foreground", "¹"], ["menu"], ["preset *"]], [["+"], ["2000ms"], ["-"]]);
  const P = Math.min(C - 14, Math.max(30, Math.round(C * 0.54))), pc = C - 1 - P;
  box(p, "magenta", X(pc), Y(1), X(C - 1), Y(cpuR - 1), [["Ryzen 9 9955HX"]], [["1.5 GHz"]]);
  p.fill("background", X(C / 2 - 5), Y(0), cw * 10, lh / 2 + 1);
  p.text("foreground", "20:22:54", X(C / 2), Y(0), "center");
  graph(p, X(1), Y(1), pc - 2, cpuR - 3, i => wave(i, 1.7), CPU);
  p.text("muted", "up 24d 07:34", X(1.2), Y(cpuR - 2));
  const inner = P - 2, coreRows = Math.max(1, cpuR - 6), perCol = Math.ceil(16 / coreRows);
  const colW = Math.floor(inner / perCol);
  p.runs([["accent", "CPU "]], X(pc + 1), Y(2));
  const totalCells = Math.max(4, inner - 15);
  meter(p, X(pc + 5), Y(2), totalCells, 0.32, HEAT);
  p.runs([["foreground", " 32%"], ["green", " 65°C"]], X(pc + 5 + totalCells), Y(2));
  for (let k = 0; k < 16; k++) {
    const col = Math.floor(k / coreRows), row = k % coreRows;
    if (col >= perCol || colW < 9) break;
    const x0 = X(pc + 1 + col * colW), y = Y(3 + row), v = wave(k * 3, 4.1);
    const temp = colW >= 16;
    const cells = colW - (temp ? 13 : 8);
    p.text("accent", "C" + k, x0, y);
    meter(p, x0 + cw * 3, y, cells, v, HEAT);
    p.text("foreground", `${Math.round(v * 100)}%`.padStart(4), x0 + cw * (3 + cells), y);
    if (temp) p.text(HEAT[v > 0.66 ? 2 : v > 0.4 ? 1 : 0], `${48 + Math.round(v * 30)}°C`, x0 + cw * (8 + cells), y);
  }
  p.text("foreground", "Load avg: 0.38 0.40 0.27", X(C - 2.5), Y(cpuR - 3), "right");

  // ²mem with its disks beside it, ³net under them.
  const top = cpuR, D = Math.round(L * 0.55);
  box(p, "green", X(0), Y(top), X(L), Y(top + memR), [["mem", "foreground", "²"]]);
  box(p, "green", X(D - 1), Y(top), X(L), Y(top + memR), [["disks"]]);
  const mem = [["Total:", "91.9G", 0], ["Used:", "57.2G", 0.62, ["green", "cyan", "blue"]], ["Avail:", "34.7G", 0.38, ["yellow", "red"]],
    ["Cached:", "21.6G", 0.24, ["blue", "cyan", "magenta"]], ["Free:", "16.9G", 0.18, ["magenta", "blue", "cyan"]]];
  const memW = D - 3;
  p.clip(X(1), Y(top + 1), X(D - 1) - X(1), Y(memR - 2), () => mem.forEach(([label, value, v, grad], i) => {
    const y = Y(top + 1 + i);
    p.text("foreground", label, X(1), y);
    p.text("foreground", value, X(1 + memW), y, "right");
    const cells = memW - 14;
    if (grad && cells >= 2) meter(p, X(8), y, cells, v, grad);
  }));
  const disks = [["root", "1.81T"], ["Used:", "7%", 0.07], ["swap", "183G"], ["Used:", "1%", 0.01], ["home", "1.81T"], ["Used:", "7%", 0.07]];
  const diskW = L - D - 1;
  p.clip(X(D), Y(top + 1), X(L - 1) - X(D), Y(memR - 2), () => disks.forEach(([label, value, v], i) => {
    const y = Y(top + 1 + i);
    p.text(v === undefined ? "foreground" : "muted", label, X(D), y);
    p.text("foreground", value, X(D + diskW - 1), y, "right");
    if (v !== undefined && diskW - 11 >= 2) meter(p, X(D + 6), y, diskW - 11, v, ["green", "cyan", "blue"]);
  }));
  const nt = top + memR;
  box(p, "red", X(0), Y(nt), X(L), Y(R), [["net", "foreground", "³"], ["sync"]], [["enp4s0"]]);
  const nr = R - nt - 2, gw = Math.max(4, L - 18), half = Math.max(1, Math.floor(nr / 2));
  graph(p, X(1), Y(nt + 1), gw, half, i => wave(i, 9) * 0.9, ["red"]);
  graph(p, X(1), Y(nt + 1 + half), gw, nr - half, i => wave(i, 3) * 0.7, ["cyan"], true);
  p.clip(X(gw + 1), Y(nt + 1), X(L - 1) - X(gw + 1), Y(nr), () => {
    const lines = [["red", "▼ 374 KiB/s"], ["foreground", "▼ Total 25.2G"], ["cyan", "▲ 367 KiB/s"], ["foreground", "▲ Total 15.0G"]];
    lines.forEach(([c, t], i) => i < nr && p.text(c, t, X(gw + 2), Y(nt + 1 + (i < 2 ? i : nr - 4 + i))));
  });

  // ⁴proc: the table, its selected row lit.
  box(p, "accent", X(L), Y(top), X(C), Y(R), [["proc", "foreground", "⁴"], ["filter"]], [["lazy"], ["cpu"]],
    [["select ↓", "muted"], ["info", "muted"]]);
  const pw = C - L - 2, fixed = 8 + 10 + 5 + 5 + 5, cmd = pw - fixed;
  const cols = [["Pid:", 8, "right"], ["Program:", 10], ...(cmd >= 8 ? [["Command:", cmd]] : []), ["User:", 5], ["MemB", 5, "right"], ["Cpu%", 5, "right"]];
  const layoutRow = (cells, y, colours) => {
    let at = L + 1;
    cols.forEach(([, width, align], i) => {
      const text = String(cells[i]).slice(0, width - 1);
      p.text(colours[i], text, X(align === "right" ? at + width - 1 : at), y, align || "left");
      at += width;
    });
  };
  p.clip(X(L + 1), Y(top + 1), X(C - 1) - X(L + 1), Y(R - top - 2), () => {
    p.font("bold");
    layoutRow(cols.map(c => c[0]), Y(top + 1), cols.map(() => "foreground"));
    p.font();
    PROCS.forEach(([pid, name, command, memb, cpu, user = "dhh"], i) => {
      const y = Y(top + 2 + i), lit = i === 0;
      if (lit) p.fill("selection", X(L + 1), y, X(C - 1) - X(L + 1), lh);
      const cells = [pid, name, ...(cmd >= 8 ? [command || name] : []), user, memb, cpu.toFixed(1)];
      const heat = CPU[cpu > 2 ? 2 : cpu > 0.5 ? 1 : 0];
      layoutRow(cells, y, lit ? cells.map(() => "accent") : cells.map((_, k) => k === 1 ? "blue" : k === cells.length - 1 ? heat : user === "root" ? "muted" : "foreground"));
    });
  });
  p.text("muted", `0/${617}`, X(C - 2.5), Y(R - 1), "right");
}

// ---- A terminal: eza -la in the project, then the prompt

const EZA = [
  ["drwxr-xr-x", "-", " 9 Dec 09:12", "agents", "dir"],
  [".rw-r--r--", "11k", "10 Oct 18:25", "AGENTS.md", "md"],
  ["drwxr-xr-x", "-", "10 Oct 20:10", "bin", "dir"],
  ["drwxr-xr-x", "-", " 8 Oct 13:12", "config", "dir"],
  ["lrwxrwxrwx", "-", " 9 Dec 09:12", "current", "link", "themes/kanagawa"],
  ["drwxr-xr-x", "-", "10 Oct 20:10", "default", "dir"],
  ["drwxr-xr-x", "-", "10 Oct 20:10", "docs", "dir"],
  [".rw-r--r--", "1.6k", "15 Sep 10:08", "icon.png", "png"],
  [".rwxr-xr-x", "4.2k", "10 Oct 20:10", "install", "exe"],
  ["drwxr-xr-x", "-", " 9 Dec 09:12", "lenses", "dir"],
  [".rw-r--r--", "1.1k", "15 Sep 10:08", "LICENSE", "file"],
  ["drwxr-xr-x", "-", " 9 Dec 09:12", "materials", "dir"],
  ["drwxr-xr-x", "-", "10 Oct 20:10", "migrations", "dir"],
  [".rw-r--r--", "2.7k", "25 Sep 08:14", "README.md", "readme"],
  ["drwxr-xr-x", "-", " 9 Oct 11:03", "themes", "dir"],
  [".rw-r--r--", "12", "15 Sep 10:08", "version", "file"],
];
const PERM = { d: "blue", l: "cyan", r: "yellow", w: "red", x: "green", "-": "muted", ".": "muted" };
const EZA_NAME = {
  dir: ["\uf07b", "blue", "bold"], md: ["\uf48a", "foreground"], png: ["\uf1c5", "magenta"], exe: ["\uf489", "green", "bold"],
  file: ["\uf15b", "foreground"], readme: ["\uf48a", "yellow", "underline"], link: ["\uf481", "cyan"],
};

function terminal(p, W, H) {
  const { cw, lh } = p;
  p.fill("background", 0, 0, W, H);
  const prompt = cmd => [["accent", "omarchy", "bold"], ["foreground", " "], ["green", "main", "italic"], ["foreground", " "], ["green", "❯ "], ["foreground", cmd]];
  const lines = [prompt("eza -la"), ...EZA.map(([perm, size, date, name, kind, target]) => {
    const [icon, colour, style] = EZA_NAME[kind];
    return [...[...perm].map(ch => [PERM[ch], ch]), ["foreground", " "], [size === "-" ? "muted" : "green", size.padStart(4)],
      ["foreground", " "], ["yellow", "dhh"], ["foreground", " "], ["blue", date], ["foreground", " "], [colour, icon + " "],
      [colour, name, style === "bold" ? "bold" : ""], ...(target ? [["muted", " -> "], ["blue", target]] : []), style === "underline" ? ["underline", name] : null].filter(Boolean);
  }), [], prompt("")];
  const pad = Math.round(cw * 1.5), rows = Math.floor((H - pad) / lh);
  const shown = lines.slice(Math.max(0, lines.length - rows));
  shown.forEach((runs, i) => {
    const y = pad * 0.6 + i * lh;
    const under = runs.find(r => r[0] === "underline");
    const at = p.runs(runs.filter(r => r[0] !== "underline"), pad, y);
    if (under) p.hline("yellow", pad + cw * (at - under[1].length), pad + cw * at, y + lh * 0.82);
    if (i === shown.length - 1) p.fill("accent", pad + at * cw, y + 1, cw, lh - 2);
  });
}

// ---- Files (Nautilus, GTK4): sidebar, headerbar, the home folder's grid

// A glyph in a box `sz` wide at (cx, cy), stroked in `c`.
const ICON = {
  home: (g, k) => { g.moveTo(-k, -0.05 * k); g.lineTo(0, -0.9 * k); g.lineTo(k, -0.05 * k); g.moveTo(-0.7 * k, -0.3 * k); g.lineTo(-0.7 * k, 0.85 * k); g.lineTo(0.7 * k, 0.85 * k); g.lineTo(0.7 * k, -0.3 * k); g.moveTo(-0.2 * k, 0.85 * k); g.lineTo(-0.2 * k, 0.3 * k); g.lineTo(0.2 * k, 0.3 * k); g.lineTo(0.2 * k, 0.85 * k); },
  recent: (g, k) => { g.arc(0, 0, 0.85 * k, 0, Math.PI * 2); g.moveTo(0, -0.5 * k); g.lineTo(0, 0); g.lineTo(0.4 * k, 0.3 * k); },
  starred: (g, k) => { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.4 * k : 0.95 * k; i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); },
  network: (g, k) => { g.roundRect(-0.85 * k, -0.8 * k, 1.7 * k, 0.65 * k, 0.15 * k); g.roundRect(-0.85 * k, 0.15 * k, 1.7 * k, 0.65 * k, 0.15 * k); },
  trash: (g, k) => { g.moveTo(-0.85 * k, -0.55 * k); g.lineTo(0.85 * k, -0.55 * k); g.moveTo(-0.3 * k, -0.55 * k); g.lineTo(-0.3 * k, -0.85 * k); g.lineTo(0.3 * k, -0.85 * k); g.lineTo(0.3 * k, -0.55 * k); g.moveTo(-0.65 * k, -0.55 * k); g.lineTo(-0.55 * k, 0.9 * k); g.lineTo(0.55 * k, 0.9 * k); g.lineTo(0.65 * k, -0.55 * k); g.moveTo(-0.2 * k, -0.2 * k); g.lineTo(-0.2 * k, 0.6 * k); g.moveTo(0.2 * k, -0.2 * k); g.lineTo(0.2 * k, 0.6 * k); },
  downloads: (g, k) => { g.moveTo(0, -0.9 * k); g.lineTo(0, 0.4 * k); g.moveTo(-0.45 * k, 0); g.lineTo(0, 0.45 * k); g.lineTo(0.45 * k, 0); g.moveTo(-0.85 * k, 0.9 * k); g.lineTo(0.85 * k, 0.9 * k); },
  projects: (g, k) => { g.moveTo(-0.35 * k, -0.6 * k); g.lineTo(-0.9 * k, 0); g.lineTo(-0.35 * k, 0.6 * k); g.moveTo(0.35 * k, -0.6 * k); g.lineTo(0.9 * k, 0); g.lineTo(0.35 * k, 0.6 * k); g.moveTo(0.15 * k, -0.8 * k); g.lineTo(-0.15 * k, 0.8 * k); },
  pictures: (g, k) => { g.roundRect(-0.9 * k, -0.75 * k, 1.8 * k, 1.5 * k, 0.2 * k); g.moveTo(-0.9 * k, 0.55 * k); g.lineTo(-0.25 * k, -0.1 * k); g.lineTo(0.25 * k, 0.4 * k); g.lineTo(0.5 * k, 0.15 * k); g.lineTo(0.9 * k, 0.55 * k); g.moveTo(0.6 * k, -0.35 * k); g.arc(0.45 * k, -0.35 * k, 0.15 * k, 0, Math.PI * 2); },
  search: (g, k) => { g.arc(-0.15 * k, -0.15 * k, 0.6 * k, 0, Math.PI * 2); g.moveTo(0.3 * k, 0.3 * k); g.lineTo(0.85 * k, 0.85 * k); },
  menu: (g, k) => { for (const y of [-0.6, 0, 0.6]) { g.moveTo(-0.8 * k, y * k); g.lineTo(0.8 * k, y * k); } },
  back: (g, k) => { g.moveTo(0.3 * k, -0.7 * k); g.lineTo(-0.4 * k, 0); g.lineTo(0.3 * k, 0.7 * k); },
  forward: (g, k) => { g.moveTo(-0.3 * k, -0.7 * k); g.lineTo(0.4 * k, 0); g.lineTo(-0.3 * k, 0.7 * k); },
  grid: (g, k) => { for (const [a, b] of [[-1, -1], [0.15, -1], [-1, 0.15], [0.15, 0.15]]) g.rect(a * 0.85 * k, b * 0.85 * k, 0.7 * k, 0.7 * k); },
  list: (g, k) => { for (const y of [-0.6, 0, 0.6]) { g.moveTo(-0.85 * k, y * k); g.lineTo(-0.6 * k, y * k); g.moveTo(-0.3 * k, y * k); g.lineTo(0.85 * k, y * k); } },
  chevron: (g, k) => { g.moveTo(-0.5 * k, -0.2 * k); g.lineTo(0, 0.3 * k); g.lineTo(0.5 * k, -0.2 * k); },
  close: (g, k) => { g.moveTo(-0.4 * k, -0.4 * k); g.lineTo(0.4 * k, 0.4 * k); g.moveTo(0.4 * k, -0.4 * k); g.lineTo(-0.4 * k, 0.4 * k); },
  dots: (g, k) => { for (const y of [-0.6, 0, 0.6]) { g.moveTo(0.12 * k, y * k); g.arc(0, y * k, 0.12 * k, 0, Math.PI * 2); } },
  // The bar's tray.
  keyboard: (g, k) => { g.roundRect(-0.95 * k, -0.6 * k, 1.9 * k, 1.2 * k, 0.2 * k); for (const [x, y] of [[-0.55, -0.2], [-0.15, -0.2], [0.25, -0.2], [0.6, -0.2]]) { g.moveTo(x * k, y * k); g.lineTo((x + 0.05) * k, y * k); } g.moveTo(-0.45 * k, 0.25 * k); g.lineTo(0.45 * k, 0.25 * k); },
  wifi: (g, k) => { for (const r of [0.35, 0.7, 1.05]) { g.moveTo(Math.cos(-2.4) * r * k, 0.75 * k + Math.sin(-2.4) * r * k); g.arc(0, 0.75 * k, r * k, -2.4, -0.74); } },
  bluetooth: (g, k) => { g.moveTo(-0.45 * k, -0.4 * k); g.lineTo(0.4 * k, 0.4 * k); g.lineTo(0, 0.85 * k); g.lineTo(0, -0.85 * k); g.lineTo(0.4 * k, -0.4 * k); g.lineTo(-0.45 * k, 0.4 * k); },
  volume: (g, k) => { g.moveTo(-0.9 * k, -0.3 * k); g.lineTo(-0.5 * k, -0.3 * k); g.lineTo(0, -0.75 * k); g.lineTo(0, 0.75 * k); g.lineTo(-0.5 * k, 0.3 * k); g.lineTo(-0.9 * k, 0.3 * k); g.closePath(); g.moveTo(0.35 * k, -0.35 * k); g.quadraticCurveTo(0.6 * k, 0, 0.35 * k, 0.35 * k); g.moveTo(0.6 * k, -0.65 * k); g.quadraticCurveTo(1.05 * k, 0, 0.6 * k, 0.65 * k); },
  battery: (g, k) => { g.roundRect(-1 * k, -0.5 * k, 1.75 * k, 1 * k, 0.18 * k); g.moveTo(0.95 * k, -0.2 * k); g.lineTo(0.95 * k, 0.2 * k); },
  cloud: (g, k) => { g.moveTo(-0.6 * k, 0.55 * k); g.arc(-0.55 * k, 0.15 * k, 0.4 * k, Math.PI / 2, Math.PI * 1.5); g.arc(0.05 * k, -0.15 * k, 0.5 * k, Math.PI, Math.PI * 1.9); g.arc(0.55 * k, 0.2 * k, 0.35 * k, -Math.PI / 2, Math.PI / 2); g.closePath(); },
};
function icon(p, name, cx, cy, k, colour, width) {
  p.x.save();
  p.x.translate(cx, cy);
  p.path(g => ICON[name](g, k), { stroke: colour, width: width ?? Math.max(1, k * 0.16) });
  p.x.restore();
}

// An Adwaita folder: its back and tab, its front, and the badge on it.
const BADGE = {
  document: (g, k) => { g.moveTo(-0.35 * k, -0.45 * k); g.lineTo(0.12 * k, -0.45 * k); g.lineTo(0.35 * k, -0.22 * k); g.lineTo(0.35 * k, 0.45 * k); g.lineTo(-0.35 * k, 0.45 * k); g.closePath(); for (const y of [-0.05, 0.12, 0.29]) { g.moveTo(-0.18 * k, y * k); g.lineTo(0.18 * k, y * k); } },
  downloads: (g, k) => { g.moveTo(0, -0.45 * k); g.lineTo(0, 0.18 * k); g.moveTo(-0.25 * k, -0.05 * k); g.lineTo(0, 0.2 * k); g.lineTo(0.25 * k, -0.05 * k); g.moveTo(-0.35 * k, 0.42 * k); g.lineTo(0.35 * k, 0.42 * k); },
  music: (g, k) => { g.moveTo(-0.12 * k, 0.32 * k); g.lineTo(-0.12 * k, -0.4 * k); g.lineTo(0.32 * k, -0.5 * k); g.lineTo(0.32 * k, 0.22 * k); g.moveTo(-0.12 * k, -0.22 * k); g.lineTo(0.32 * k, -0.32 * k); g.moveTo(-0.13 * k, 0.32 * k); g.arc(-0.24 * k, 0.32 * k, 0.11 * k, 0, Math.PI * 2); g.moveTo(0.31 * k, 0.22 * k); g.arc(0.2 * k, 0.22 * k, 0.11 * k, 0, Math.PI * 2); },
  pictures: (g, k) => { g.moveTo(-0.45 * k, 0.4 * k); g.lineTo(-0.1 * k, -0.15 * k); g.lineTo(0.12 * k, 0.15 * k); g.lineTo(0.25 * k, 0); g.lineTo(0.45 * k, 0.4 * k); g.closePath(); g.moveTo(0.37 * k, -0.3 * k); g.arc(0.25 * k, -0.3 * k, 0.12 * k, 0, Math.PI * 2); },
  code: (g, k) => { g.moveTo(-0.15 * k, -0.3 * k); g.lineTo(-0.45 * k, 0); g.lineTo(-0.15 * k, 0.3 * k); g.moveTo(0.15 * k, -0.3 * k); g.lineTo(0.45 * k, 0); g.lineTo(0.15 * k, 0.3 * k); g.moveTo(0.08 * k, -0.4 * k); g.lineTo(-0.08 * k, 0.4 * k); },
};
function folder(p, cx, top, size, tint, badge) {
  const w = size, h = size * 0.8, x0 = cx - w / 2, ink = p.ink[tint];
  const back = mix(ink, p.ink.background, 0.35), front = ink;
  const mark = luma(ink) > 0.35 ? mix(ink, "#000000", 0.45) : mix(ink, "#ffffff", 0.55);
  p.path(g => { g.roundRect(x0, top, w * 0.42, h * 0.3, w * 0.06); g.roundRect(x0, top + h * 0.08, w, h * 0.8, w * 0.07); }, { fill: back });
  p.path(g => g.roundRect(x0, top + h * 0.2, w, h * 0.8, w * 0.07), { fill: front });
  if (!badge) return;
  p.x.save();
  p.x.translate(cx, top + h * 0.6);
  p.path(g => BADGE[badge](g, w * 0.5), { stroke: mark, width: Math.max(1.2, w * 0.045) });
  p.x.restore();
}

const PLACES = [["home", "Home"], ["recent", "Recent"], ["starred", "Starred"], ["network", "Network"], ["trash", "Trash"], null,
  ["downloads", "Downloads"], ["projects", "Projects"], ["pictures", "Pictures"]];
const HOME = [["Documents", "document"], ["Downloads", "downloads"], ["Music", "music"], ["omarchy", null, "accent"], ["Pictures", "pictures"], ["Projects", "code"]];

function files(p, W, H) {
  const { x, fs } = p, sf = Math.round(fs * 1.2), k = sf * 0.55;
  const sans = (weight = 400) => { x.font = `${weight} ${sf}px ${SANS}`; };
  const hb = Math.round(sf * 3.2), side = Math.max(Math.round(sf * 9), Math.round(W * 0.24));
  p.fill("background", 0, 0, W, H);
  p.fill("dark_background", 0, 0, side, H);
  p.fill("dark_background", side, 0, W - side, hb);
  p.vline("darker_background", side, 0, H);
  p.hline("darker_background", side, W, hb);
  const mid = hb / 2;
  sans(700);
  x.textAlign = "center";
  x.fillStyle = p.ink.foreground;
  x.fillText("Files", side / 2, p.snap(mid));
  icon(p, "search", sf * 1.4, mid, k, "foreground");
  icon(p, "menu", side - sf * 1.4, mid, k * 0.9, "foreground");

  // The sidebar's places, Home lit.
  const rowH = Math.round(sf * 2.4);
  let y = hb + sf * 0.5;
  for (const place of PLACES) {
    if (!place) { p.hline("darker_background", sf * 0.6, side - sf * 0.6, y + sf * 0.5); y += sf; continue; }
    const [glyph, label] = place;
    if (glyph === "home") p.path(g => g.roundRect(sf * 0.5, y, side - sf, rowH - 4, sf * 0.5), { fill: "selection" });
    icon(p, glyph, sf * 1.6, y + (rowH - 4) / 2, k * 0.85, "foreground");
    sans(glyph === "home" ? 600 : 400);
    x.textAlign = "left";
    x.fillStyle = p.ink.foreground;
    x.fillText(label, sf * 2.8, p.snap(y + (rowH - 4) / 2));
    y += rowH;
  }

  // The headerbar: back and forward, the path, the view and the close button.
  const tools = W - side > sf * 22;
  let right = W - sf * 1.4;
  p.path(g => g.arc(right, mid, sf * 0.85, 0, Math.PI * 2), { fill: "lighter_background" });
  icon(p, "close", right, mid, k * 0.9, "foreground");
  if (tools) for (const name of ["chevron", "list", "grid"]) { right -= sf * 2; icon(p, name, right, mid, k * 0.8, "foreground"); }
  const pathX = side + sf * 4.2, pathW = Math.max(sf * 4, right - sf * 1.6 - pathX);
  icon(p, "back", side + sf * 1.3, mid, k * 0.8, "muted");
  icon(p, "forward", side + sf * 2.8, mid, k * 0.8, "muted");
  p.path(g => g.roundRect(pathX, mid - sf * 0.95, pathW, sf * 1.9, sf * 0.5), { fill: "lighter_background" });
  icon(p, "home", pathX + sf * 1.1, mid, k * 0.8, "foreground");
  sans(700);
  x.textAlign = "left";
  x.fillStyle = p.ink.foreground;
  x.fillText("Home", pathX + sf * 2.1, p.snap(mid));
  icon(p, "dots", pathX + pathW - sf * 0.9, mid, k * 0.8, "foreground");

  // The home folder, three across.
  const cw = W - side, ch = H - hb, across = cw > sf * 18 ? 3 : 2, down = Math.ceil(HOME.length / across);
  const cellW = cw / across, cellH = Math.max(sf * 6, Math.min(ch / down, cellW * 0.95));
  const size = Math.min(cellW * 0.5, cellH * 0.55, 96);
  HOME.forEach(([label, badge, tint = "blue"], i) => {
    const cx = side + cellW * (i % across + 0.5), cy = hb + sf * 1.2 + cellH * Math.floor(i / across);
    if (cy > H) return;
    folder(p, cx, cy, size, tint, badge);
    sans(400);
    x.textAlign = "center";
    x.fillStyle = p.ink.foreground;
    x.fillText(label, cx, p.snap(cy + size * 0.8 + sf * 1.2));
  });
}

// ---- The bar: workspaces, the date and the tray, on the darkest glass

export const BAR = 26;

export function paintBar(x, W, H, s, ink, date) {
  const p = pen(x, s, ink, 12);
  p.fill("darker_background", 0, 0, W, H);
  const y = (H - p.lh) / 2, k = H * 0.24;
  icon(p, "grid", 16, H / 2, k * 0.8, "foreground", 1.2);
  [1, 2, 3, 4, 5].forEach(n => {
    const cx = 36 + (n - 1) * 20;
    if (n === 1) p.path(g => g.roundRect(cx - 8, H / 2 - 8, 16, 16, 8), { fill: "accent" });
    p.font(n === 1 ? "bold" : "");
    p.text(n === 1 ? "darker_background" : "foreground", String(n), cx, y, "center");
  });
  p.font();
  const label = `${date.toLocaleDateString("en-US", { weekday: "long" })} ${date.toTimeString().slice(0, 5)}`;
  p.text("foreground", label, W / 2 + 10, y, "center");
  icon(p, "cloud", W / 2 - p.cw * label.length / 2 - 4, H / 2, k * 0.85, "foreground", 1.2);
  ["battery", "volume", "bluetooth", "wifi", "keyboard"].forEach((name, i) => icon(p, name, W - 18 - i * 24, H / 2 + (name === "wifi" ? -1 : 0), k, "foreground", 1.2));
}

// ---- Omarchy's menu at its root (shell/plugins/menu/Menu.qml), in the
// shell's menu colours (templates/shell.toml.tpl): the deepest glass ground,
// a 2 px line.control border, and the cursor's row in focus, its text accent.

const MENU = [["\u{f003b}", "Apps"], ["\u{f03d8}", "Appearance", "›"], ["\u{f14de}", "Trigger", "›"], ["\u{e615}", "Setup", "›"], ["\u{f0249}", "Install", "›"],
  ["\u{f0b4c}", "Remove", "›"], ["\u{f021}", "Update", "›"], ["\u{f09d1}", "Learn", "›"], ["\u{f011}", "System", "›"]];
const PAD = 18, HEAD = 34, ROW = 50, GAP = 3, LIST = PAD + HEAD + 6;
export const menuRow = i => [PAD, LIST + i * (ROW + GAP), 300 - 2 * PAD, ROW];

// The card centred on the desk below the bar; rows past 70% of it scroll.
export function menuBox(W, H) {
  const h = LIST + PAD + Math.min(MENU.length * (ROW + GAP) - GAP, Math.round((H - BAR) * 0.7));
  return [Math.round((W - 300) / 2), Math.round(BAR + Math.max(10, (H - BAR - h) / 2)), 300, h];
}

export function paintMenu(x, W, H, s, c) {
  const p = pen(x, s, {}, 16);
  p.fill(c.ground, 0, 0, W, H);
  p.path(g => g.roundRect(1, 1, W - 2, H - 2, Math.max(0, c.radius - 1)), { stroke: c.border, width: 2 });
  const line = (colour, str, tx, ty, alpha = 1, align = "left") => {
    x.globalAlpha = alpha;
    p.text(colour, str, tx, ty - p.lh / 2, align);
    x.globalAlpha = 1;
  };
  line(c.text, "Go…", PAD, PAD + HEAD / 2, 0.58);
  p.clip(PAD, LIST, W - 2 * PAD, H - LIST - PAD, () => MENU.forEach(([glyph, label, more], i) => {
    const [, y, w] = menuRow(i), mid = y + ROW / 2, ink = i ? c.text : c.cursorText;
    if (!i) p.path(g => g.roundRect(PAD, y, w, ROW, c.radius), { fill: c.cursor });
    x.font = `18px ${MONO}`;
    line(ink, glyph, PAD + 26, mid, 1, "center");
    x.font = `500 16px ${MONO}`;
    line(ink, label, PAD + 50, mid);
    x.font = `16px ${MONO}`;
    if (more) line(ink, more, W - PAD - 10, mid, 0.36, "right");
  }));
}

// ---- The apps, in the order the desktop opens them

export const APPS = [
  { name: "Neovim", paint: neovim },
  { name: "btop", paint: btop },
  { name: "Terminal", paint: terminal },
  { name: "Files", paint: files },
];

// An app at `w` by `h` logical px, at `s` device px each, its text `fs` px.
export function paintApp(app, x, w, h, s, ink, fs) {
  app.paint(pen(x, s, ink, fs), w, h);
}
