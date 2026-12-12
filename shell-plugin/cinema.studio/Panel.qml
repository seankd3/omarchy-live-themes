import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Hyprland
import Quickshell.Wayland
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// Theme Studio: a card in the top-right corner over the desktop it changes,
// in three tabs. Surface is what windows are made of, Color shapes the whole
// palette, World is the living background and the key light. Every read and
// write goes through studio-ctl (tools/studio-ctl), which answers with the
// theme's whole state; the panel draws that state, and a control's value from
// when it is moved until the answer to it comes.
//   omarchy-shell shell summon cinema.studio
Item {
  id: root

  property var shell: null
  property var manifest: null
  property bool opened: false

  // The theme's state as studio-ctl last gave it: its settings, its palette,
  // the themes to switch to, and the version Undo puts back (null for none),
  // kept by the door across panels, the browser workbench and logins.
  property var studio: null
  property string problem: ""

  // Calls wait in `queue` and run one at a time, in the order asked, each
  // once no preview is in flight. The settings of controls being dragged go
  // down studio-ctl's live pipe one line at a time: while one is in flight
  // the next wait in `pendingPreview`, the latest of each, and a call takes
  // out those it sets, so a preview never lands after the call it would undo.
  // `held` is each moved control's value until the answer to its call (seq)
  // comes; 0 while it is dragged.
  property var queue: []
  property var pendingPreview: null
  property bool liveBusy: false
  property var running: null
  property var held: ({})
  property int seq: 0

  property string ctl: Quickshell.env("HOME") + "/.local/share/omarchy-cinema/tools/studio-ctl"
  readonly property color ink: Commons.Color.popups.text
  readonly property color quiet: Qt.darker(ink, 1.4)
  readonly property color accent: Commons.Color.accent
  readonly property color surface: Commons.Color.popups.background
  readonly property bool editing: materialName.activeFocus || paletteFocus || themeMenu.popupOpen
  property bool paletteFocus: false

  // The tabs, 1, 2 and 3 on the keyboard.
  readonly property var tabs: ["surface", "color", "world"]
  property int tab: 0
  property bool fineTune: false

  // The surface, a slider each, as a person reads it: `ui = (engine -
  // offset) / scale`, each on whole steps, so Transparency is 1 - glass and
  // dragging right makes windows clearer. The rest wait under Fine-tune.
  readonly property var surfaceRows: [
    { key: "glass", min: 0, max: 80, unit: "%", offset: 1, scale: -0.01, gradient: "transparency" },
    { key: "frost", min: 0, max: 8, unit: "", offset: 0, scale: 1, gradient: "accent" },
    { key: "refract", min: 0, max: 100, unit: "%", offset: 0, scale: 0.01, gradient: "accent" },
    { key: "tooth", min: 0, max: 100, unit: "%", offset: 0, scale: 0.01, gradient: "accent" },
    { key: "radius", min: 0, max: 24, unit: "px", offset: 0, scale: 1, gradient: "accent" }
  ]
  readonly property var fineRows: [
    { key: "specular", min: 0, max: 100, unit: "%", offset: 0, scale: 0.01, gradient: "accent" },
    { key: "rim", min: -100, max: 100, unit: "%", offset: 0, scale: 0.01, gradient: "contrast" }
  ]

  // The contrasts the header pill reads, the first under its floor shown.
  readonly property var metrics: root.studio ? Object.keys(root.studio.floors) : []
  readonly property string failing: {
    if (!root.studio) return ""
    for (var i = 0; i < root.metrics.length; i++)
      if (root.studio.metrics[root.metrics[i]] < root.studio.floors[root.metrics[i]]) return root.metrics[i]
    return ""
  }

  // The key light's presets, degrees counterclockwise from the right.
  readonly property var lights: [
    { key: "topLeft", angle: 135 },
    { key: "top", angle: 90 },
    { key: "topRight", angle: 45 },
    { key: "rim", angle: 270 }
  ]

  // The palette's colour the picker edits, "" with the picker shut, and the
  // colours as studio-ctl gives them: the theme's inks, then its syntax.
  property string paletteKey: ""
  readonly property var paletteCore: root.studio ? root.studio.palette.core : []
  readonly property var paletteSemantic: root.studio ? root.studio.palette.semantic : []
  readonly property var swatches: paletteCore.concat(paletteSemantic)
  // The ribbon's order, dark to light and then the syntax.
  readonly property var ribbon: ["background", "selection", "muted", "foreground", "accent", "red", "orange", "yellow", "green", "cyan", "blue", "magenta", "brown"]

  // The grade: the whole palette turned, saturated, spread and lit as one in
  // OKLCH, from `paletteBase`, the palette as it was when the grade was last
  // at zero, so turns add up across drags until a theme is switched,
  // reverted or a colour picked.
  readonly property var grades: [
    { key: "hue", min: -180, max: 180, unit: "°", gradient: "hue" },
    { key: "vibrance", min: -50, max: 50, unit: "%", gradient: "accent" },
    { key: "contrast", min: -50, max: 50, unit: "%", gradient: "contrast" },
    { key: "brightness", min: -30, max: 30, unit: "%", gradient: "brightness" }
  ]
  readonly property var gradeZero: ({ hue: 0, vibrance: 0, contrast: 0, brightness: 0 })
  property var grade: gradeZero
  property var paletteBase: ({})
  readonly property bool grading: grades.some(function(g) { return root.grade[g.key] !== 0 })
  readonly property var graded: root.shifted(paletteBase, grade)
  // The hue track: the accent turned from -180° to +180°, the colour each
  // stop of the drag would make it.
  readonly property var hueTrack: {
    if (!root.paletteBase.accent) return []
    var c = root.oklch(root.paletteBase.accent), out = []
    for (var d = -180; d <= 180; d += 30) out.push(root.oklchHex(c.l, Math.max(c.c, 0.1), c.h + d * Math.PI / 180))
    return out
  }

  Commons.Translations { id: strings; directory: Qt.resolvedUrl("i18n") }

  function open(payloadJson) {
    root.opened = true
    root.problem = ""
    if (payloadJson) {
      try {
        var parsed = JSON.parse(String(payloadJson))
        if (parsed && typeof parsed.tab === "string") {
          var idx = root.tabs.indexOf(parsed.tab)
          if (idx !== -1) root.tab = idx
        }
      } catch (e) { }
    }
    root.run(["state"], true)
    Qt.callLater(function() { focusScope.forceActiveFocus() })
  }

  function close() {
    root.opened = false
    root.pendingPreview = null
    root.paletteKey = ""
  }

  function requestClose() {
    if (root.shell && typeof root.shell.hide === "function")
      root.shell.hide((root.manifest && root.manifest.id) || "cinema.studio")
    else root.close()
  }

  // A call that `anchors` gives the palette a new base: the grade starts
  // again from zero on the palette its answer brings.
  function run(args, anchors) {
    root.seq += 1
    root.queue = root.queue.concat([{ args: args, seq: root.seq, anchors: !!anchors }])
    root.pump()
    return root.seq
  }

  function pump() {
    if (ctlProcess.running || root.liveBusy || root.queue.length === 0) return
    root.running = root.queue[0]
    root.queue = root.queue.slice(1)
    ctlProcess.command = ["python3", root.ctl].concat(root.running.args)
    ctlProcess.running = true
  }

  function apply(patch, anchors) {
    root.unpend(Object.keys(patch))
    return root.run(["apply", "--theme", root.studio.slug, "--json", JSON.stringify(patch)], anchors)
  }

  // Settings shown on the desktop at once: down the live pipe now, or, with
  // a line in flight, merged into the next.
  function send(patch) {
    if (!root.studio) return
    var slug = root.studio.slug
    var pending = root.pendingPreview?.slug === slug ? root.pendingPreview.patch : {}
    root.pendingPreview = { slug: slug, patch: Object.assign({}, pending, patch) }
    root.flush()
  }

  function flush() {
    if (root.liveBusy || !liveProcess.running || !root.pendingPreview) return
    liveProcess.write(JSON.stringify(root.pendingPreview) + "\n")
    root.pendingPreview = null
    root.liveBusy = true
  }

  function unpend(keys) {
    if (!root.pendingPreview) return
    var next = Object.assign({}, root.pendingPreview.patch)
    keys.forEach(function(key) { delete next[key] })
    root.pendingPreview = Object.keys(next).length ? { slug: root.pendingPreview.slug, patch: next } : null
  }

  // The live pipe's answer to the line in flight.
  function answered(line) {
    var answer = null
    try { answer = JSON.parse(line) } catch (e) { }
    if (answer && answer.ok === false) root.problem = String(answer.error || "")
    root.liveBusy = false
    root.flush()
    root.pump()
  }

  function heldValue(key, otherwise) {
    var h = root.held[key]
    return h ? h.value : otherwise
  }

  function hold(key, value, seq) {
    var next = Object.assign({}, root.held)
    if (seq === undefined) delete next[key]
    else next[key] = { value: value, seq: seq }
    root.held = next
  }

  // A control moved: shown at once on the desktop. Skip duplicate snapped
  // values so moving within one step does not churn bindings or IPC.
  function preview(key, value) {
    var existing = root.held[key]
    if (existing && existing.seq === 0 && existing.value === value) return
    root.hold(key, value, 0)
    var p = {}
    p[key] = value
    root.send(p)
  }

  // A control let go: applied, or, where the theme already has it, its
  // preview put back.
  function release(key, value, current, anchors) {
    if (value === current) {
      root.preview(key, value)
      root.hold(key)
      return
    }
    var p = {}
    p[key] = value
    root.hold(key, value, root.apply(p, anchors))
  }

  // The answer to call `seq`: every control it applied shows the theme
  // again, and the grade starts from its palette where nothing holds it.
  function received(call, exitCode, out, err) {
    var next = {}
    for (var key in root.held)
      if (root.held[key].seq === 0 || root.held[key].seq > call.seq) next[key] = root.held[key]
    root.held = next
    if (exitCode !== 0) {
      root.problem = String(err || "").trim().replace(/^studio-ctl: /, "")
      return
    }
    var answer = null
    try { answer = JSON.parse(out) } catch (e) { }
    if (!answer || typeof answer.slug !== "string") return
    root.problem = ""
    var anchors = call.anchors || !root.grading || !root.studio || root.studio.slug !== answer.slug
    root.studio = answer
    if (anchors) root.anchor()
  }

  function anchor() {
    var base = {}
    root.swatches.forEach(function(e) { base[e.key] = e.value })
    root.paletteBase = base
    root.grade = root.gradeZero
  }

  // ---- The surface's sliders

  function control(key) {
    var controls = root.studio ? root.studio.controls : []
    for (var i = 0; i < controls.length; i++)
      if (controls[i].key === key) return controls[i]
    return null
  }

  function uiOf(row, engine) { return Math.round((engine - row.offset) / row.scale) }
  function engineOf(row, ui) {
    var c = root.control(row.key)
    return root.snap(row.offset + ui * row.scale, c ? c.step : 0.01)
  }

  // What the slider goes back to when the theme lets go of it: the
  // material's setting, else the engine's default.
  function materialValue(key) {
    var c = root.control(key)
    var list = root.studio ? root.studio.materials : []
    for (var i = 0; i < list.length; i++)
      if (list[i].name === root.studio.material) {
        var v = parseFloat(list[i].values[key])
        if (isFinite(v)) return v
      }
    return c ? c.default : 0
  }

  // Glass at 1 is solid: nothing shows through to blur.
  readonly property bool solid: {
    var c = root.control("glass")
    return !!c && root.heldValue("glass", c.value) >= 1
  }

  // A slider's value on its step, as studio-ctl stores it, so the value held
  // is the value the answer brings back.
  function snap(v, step) { return step > 0 ? Math.round(Math.round(v / step) * step * 1e6) / 1e6 : v }

  // A material picked lands whole: the theme's own settings of the keys it
  // holds go, as the browser workbench picks one.
  function pickMaterial(m) {
    root.apply({ material: m.name, _clear: Object.keys(m.values) })
  }

  function undo() {
    if (root.studio && root.studio.undo !== null) root.run(["undo", "--theme", root.studio.slug], true)
  }

  function saveMaterial() {
    var name = materialName.text.trim().toLowerCase().replace(/\s+/g, "-")
    if (!root.studio || name === "") return
    root.run(["save-material", "--theme", root.studio.slug, "--json", JSON.stringify({ name: name })])
    materialName.text = ""
    focusScope.forceActiveFocus()
  }

  // A material as a chip, painted from its own settings over a striped
  // backdrop: the glass's opacity, frost softening the stripes, its tooth
  // as grain, brushed or ruled, a glint where the key light falls, the rim
  // lit or sunk, the bevel's caustic and an emissive edge.
  function paintMaterial(ctx, w, h, values, bg, ac, ink, angle) {
    function n(k, d) { var x = parseFloat(values[k]); return isFinite(x) ? x : d }
    var glass = n("glass", 0.85), frost = n("frost", 3), tooth = n("tooth", 0)
    var stretch = n("tooth_stretch", 0), order = n("tooth_order", 0)
    var spec = n("specular", 0), gloss = n("gloss", 0.5), rim = n("rim", 0), refract = n("refract", 0), glow = n("emission", 0)
    var r = Math.min(4, h / 3)
    ctx.reset()
    ctx.beginPath()
    ctx.roundedRect(0, 0, w, h, r, r)
    ctx.clip()

    var soft = 1 - frost / 10
    for (var s = -h; s < w + h; s += 6) {
      ctx.fillStyle = (s / 6) % 2 ? Qt.rgba(ac.r, ac.g, ac.b, 0.9 * soft) : Qt.rgba(ink.r, ink.g, ink.b, 0.55 * soft)
      ctx.beginPath()
      ctx.moveTo(s, h); ctx.lineTo(s + h, 0); ctx.lineTo(s + h + 3, 0); ctx.lineTo(s + 3, h)
      ctx.fill()
    }
    ctx.fillStyle = Qt.rgba(bg.r, bg.g, bg.b, Math.min(1, glass))
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = Qt.rgba(ink.r, ink.g, ink.b, frost * 0.025 * (1 - glass))
    ctx.fillRect(0, 0, w, h)

    if (tooth > 0) {
      ctx.fillStyle = Qt.rgba(ink.r, ink.g, ink.b, 0.12 + tooth * 0.5)
      if (order > 0.5) {
        for (var y = 1; y < h; y += 2) ctx.fillRect(0, y, w, 0.6)
      } else {
        var count = Math.round(tooth * 80)
        for (var i = 0; i < count; i++) {
          var px = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * w
          var py = (Math.sin(i * 78.233) * 12543.1234 % 1 + 1) % 1 * h
          ctx.fillRect(px, py, stretch > 0.5 ? 3 + stretch * 6 : 1, stretch > 0.5 ? 0.6 : 1)
        }
      }
    }

    if (spec > 0) {
      var a = angle * Math.PI / 180
      var gx = w / 2 + Math.cos(a) * w * 0.45, gy = h / 2 - Math.sin(a) * h * 0.45
      var glint = ctx.createRadialGradient(gx, gy, 0, gx, gy, w * (1.0 - gloss * 0.6))
      glint.addColorStop(0, Qt.rgba(1, 1, 1, Math.min(0.9, spec)))
      glint.addColorStop(1, Qt.rgba(1, 1, 1, 0))
      ctx.fillStyle = glint
      ctx.fillRect(0, 0, w, h)
    }

    if (refract > 0) {
      var caustic = ctx.createLinearGradient(0, 0, w, h)
      caustic.addColorStop(0, Qt.rgba(1, 1, 1, refract * 0.8))
      caustic.addColorStop(0.5, Qt.rgba(ac.r, ac.g, ac.b, refract * 0.6))
      caustic.addColorStop(1, Qt.rgba(1, 1, 1, refract * 0.3))
      ctx.strokeStyle = caustic
      ctx.lineWidth = 2.5
      ctx.beginPath(); ctx.roundedRect(1.25, 1.25, w - 2.5, h - 2.5, r, r); ctx.stroke()
    }
    if (glow > 0) {
      ctx.strokeStyle = Qt.rgba(ac.r, ac.g, ac.b, glow)
      ctx.lineWidth = 3
      ctx.beginPath(); ctx.roundedRect(0, 0, w, h, r, r); ctx.stroke()
    }
    if (rim !== 0) {
      ctx.strokeStyle = rim > 0 ? Qt.rgba(1, 1, 1, rim * 0.85) : Qt.rgba(0, 0, 0, -rim * 0.85)
      ctx.lineWidth = 1
      ctx.beginPath(); ctx.roundedRect(0.5, 0.5, w - 1, h - 1, r, r); ctx.stroke()
    }
  }

  // ---- The palette

  // A palette colour as the panel shows it: held while picked, else graded.
  function colorOf(key, value) {
    return root.heldValue(key, root.graded[key] || value)
  }

  function setGrade(key, value) {
    var next = Object.assign({}, root.grade)
    next[key] = Math.round(value)
    root.grade = next
  }

  // The inks the engine reads, graded, on the desktop while a grade is
  // dragged.
  function previewGrade() {
    var p = {}
    root.swatches.forEach(function(e) { if (e.preview) p[e.key] = root.graded[e.key] || e.value })
    root.send(p)
  }

  // A grade let go: each colour that differs from the theme or from `from`
  // (the palette before it, so an apply not yet answered is not missed)
  // applied at once, or, with none, the inks it previewed put back.
  function commitGrade(from) {
    var p = {}, inks = {}
    root.swatches.forEach(function(e) {
      var v = root.graded[e.key] || e.value
      if (v !== e.value || v !== (from[e.key] || e.value)) p[e.key] = v
      if (e.preview) inks[e.key] = e.value
    })
    if (Object.keys(p).length > 0) root.apply(p)
    else root.send(inks)
  }

  // The grade back at zero: the palette as it was before it.
  function resetGrade() {
    var from = root.graded
    root.grade = root.gradeZero
    root.commitGrade(from)
  }

  // sRGB and OKLCH (Björn Ottosson's OKLab), and the palette graded in it.
  function linear(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) }
  function gamma(c) { return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055 }

  function oklch(hex) {
    var n = parseInt(hex.slice(1), 16)
    var r = root.linear((n >> 16 & 255) / 255), g = root.linear((n >> 8 & 255) / 255), b = root.linear((n & 255) / 255)
    var l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    var m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    var s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    var a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s
    var z = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    return { l: 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, c: Math.hypot(a, z), h: Math.atan2(z, a) }
  }

  // Linear sRGB of an OKLCH colour, out of [0, 1] where it is out of gamut.
  function oklchLinear(L, C, h) {
    var a = C * Math.cos(h), z = C * Math.sin(h)
    var l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * z, 3)
    var m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * z, 3)
    var s = Math.pow(L - 0.0894841775 * a - 1.2914855480 * z, 3)
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s]
  }

  // An OKLCH colour as #rrggbb; out of gamut, its chroma lowered until it
  // fits, so its lightness and hue hold.
  function oklchHex(L, C, h) {
    L = root.clamp01(L)
    function fits(c) { return root.oklchLinear(L, c, h).every(function(v) { return v >= -1e-4 && v <= 1 + 1e-4 }) }
    if (!fits(C)) {
      var lo = 0, hi = C
      for (var i = 0; i < 20; i++) {
        var mid = (lo + hi) / 2
        if (fits(mid)) lo = mid
        else hi = mid
      }
      C = lo
    }
    return "#" + root.oklchLinear(L, C, h).map(function(v) {
      var x = Math.round(root.gamma(root.clamp01(v)) * 255).toString(16)
      return x.length < 2 ? "0" + x : x
    }).join("")
  }

  // Each colour of `base` with its hue turned, its chroma scaled by the
  // vibrance, its lightness spread about the midpoint of background and
  // foreground by the contrast and then lifted by the brightness.
  function shifted(base, g) {
    if (!root.grades.some(function(x) { return g[x.key] !== 0 }) || !base.background || !base.foreground) return base
    var mid = (root.oklch(base.background).l + root.oklch(base.foreground).l) / 2
    var out = {}
    for (var key in base) {
      var c = root.oklch(base[key])
      out[key] = root.oklchHex(mid + (c.l - mid) * (1 + g.contrast / 100) + g.brightness / 100,
                               c.c * (1 + g.vibrance / 100), c.h + g.hue * Math.PI / 180)
    }
    return out
  }

  function metricText(key) {
    var v = root.studio ? root.studio.metrics[key] : 0
    return key === "minGlassGap" ? Commons.I18n.formatNumber(v, 0) : Commons.I18n.formatNumber(v, 1) + ":1"
  }

  function swatch(key) {
    for (var i = 0; i < root.swatches.length; i++)
      if (root.swatches[i].key === key) return root.swatches[i]
    return null
  }

  function togglePalette(key) { root.paletteKey = root.paletteKey === key ? "" : key }

  // A colour being picked: on the desktop at once where the engine reads it,
  // else held in the panel until it is let go.
  function pickColor(entry, hex) {
    if (entry.preview) root.preview(entry.key, hex)
    else root.hold(entry.key, hex, 0)
  }

  // A colour let go: applied, or, where the theme already has it, put back.
  function setColor(entry, hex) {
    if (!entry.preview && hex === entry.value) root.hold(entry.key)
    else root.release(entry.key, hex, entry.value, true)
  }

  function hsvHex(h, s, v) {
    function channel(n) {
      var k = (n + h * 6) % 6
      var c = Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16)
      return c.length < 2 ? "0" + c : c
    }
    return "#" + channel(5) + channel(3) + channel(1)
  }

  // A hex colour as {h, s, v}, each 0 to 1; h is -1 for a grey, which has none.
  function hexHsv(hex) {
    var n = parseInt(hex.slice(1), 16)
    var r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255
    var max = Math.max(r, g, b), d = max - Math.min(r, g, b)
    var h = d === 0 ? -1 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
    return { h: h < 0 ? -1 : h / 6, s: max === 0 ? 0 : d / max, v: max }
  }

  function clamp01(x) { return Math.max(0, Math.min(1, x)) }

  // A lens's one line, "" where en.json has none for it.
  function lensNote(value) {
    var key = "lensNote." + (value || "film")
    var note = strings.t(key)
    return note === key ? "" : note
  }

  // The picker scrolled into view as it opens.
  function reveal(item) {
    var bottom = item.mapToItem(body, 0, item.height).y
    if (bottom > scroller.contentY + scroller.height)
      scroller.contentY = Math.max(0, Math.min(bottom - scroller.height, scroller.contentHeight - scroller.height))
  }

  Process {
    id: ctlProcess
    running: false
    stdout: StdioCollector { id: ctlOut; waitForEnd: true }
    stderr: StdioCollector { id: ctlErr; waitForEnd: true }
    onExited: function(exitCode) {
      root.received(root.running, exitCode, ctlOut.text, ctlErr.text)
      root.pump()
    }
  }

  // studio-ctl live, open as long as the panel is: a preview a line in, an
  // answer a line out.
  Process {
    id: liveProcess
    command: ["python3", "-u", root.ctl, "live"]
    stdinEnabled: true
    running: root.opened
    stdout: SplitParser { onRead: function(line) { root.answered(line) } }
    onStarted: root.flush()
    onExited: {
      root.liveBusy = false
      root.pump()
    }
  }

  PanelWindow {
    id: window

    Binding { target: window.contentItem; property: "LayoutMirroring.enabled"; value: Commons.I18n.rightToLeft }
    Binding { target: window.contentItem; property: "LayoutMirroring.childrenInherit"; value: true }

    // A card as tall as what it holds, never past the screen.
    // The compositor positions the card inside the usable area. Limit its
    // height to that same area, including a bar on either horizontal edge.
    readonly property var monitor: screen ? Hyprland.monitorFor(screen) : null
    readonly property var reserved: monitor?.lastIpcObject?.reserved ?? [0, 0, 0, 0]
    readonly property real room: (screen ? screen.height : 1080) - reserved[1] - reserved[3] - 2 * Style.gapsOut
    readonly property real chrome: frame.inset * 2 + header.height + tabStrip.height + footer.height + frame.spacing * 3

    visible: root.opened || card.opacity > 0
    anchors { top: true; right: true }
    margins { top: Style.gapsOut; right: Style.gapsOut }
    implicitWidth: Style.space(348)
    implicitHeight: Math.ceil(window.chrome + scroller.height)
    exclusionMode: ExclusionMode.Normal
    exclusiveZone: 0
    color: "transparent"
    WlrLayershell.namespace: "cinema-studio"
    WlrLayershell.layer: WlrLayer.Overlay
    WlrLayershell.keyboardFocus: WlrKeyboardFocus.OnDemand

    FocusScope {
      id: focusScope
      anchors.fill: parent
      focus: true

      Keys.onPressed: function(event) {
        if (event.key === Qt.Key_Escape) {
          event.accepted = true
          if (root.editing) focusScope.forceActiveFocus()
          else if (root.paletteKey !== "") root.paletteKey = ""
          else root.requestClose()
        } else if (!root.editing && event.key === Qt.Key_Z && (event.modifiers & Qt.ControlModifier)) {
          event.accepted = true
          root.undo()
        } else if (!root.editing && event.key >= Qt.Key_1 && event.key < Qt.Key_1 + root.tabs.length) {
          event.accepted = true
          root.tab = event.key - Qt.Key_1
        }
      }

      Rectangle {
        id: card
        anchors.fill: parent
        radius: Style.cornerRadius
        color: root.surface
        border.color: Commons.Color.popups.border
        border.width: Math.max(1, Style.normalBorderWidth)
        opacity: root.opened ? 1 : 0
        scale: root.opened ? 1 : 0.97
        transformOrigin: Item.TopRight
        Behavior on opacity {
          NumberAnimation { duration: root.opened ? Style.duration(180) : Style.duration(120); easing.type: Easing.Bezier; easing.bezierCurve: Style.easeOut }
        }
        Behavior on scale {
          NumberAnimation { duration: root.opened ? Style.duration(180) : Style.duration(120); easing.type: Easing.Bezier; easing.bezierCurve: Style.easeOut }
        }

        // A click on the card's empty space ends an edit.
        MouseArea { anchors.fill: parent; onClicked: focusScope.forceActiveFocus() }

        Column {
          id: frame
          readonly property real inset: Style.spacing.xxxl
          anchors.fill: parent
          anchors.margins: inset
          spacing: Style.spacing.xl

          // ---- Header: the theme, its contrast, dark or light, close.
          Item {
            id: header
            width: parent.width
            height: Math.max(themeMenu.implicitHeight, closeButton.implicitHeight)

            SearchableDropdown {
              id: themeMenu
              anchors.left: parent.left
              anchors.right: pill.left
              anchors.rightMargin: Style.spacing.md
              anchors.verticalCenter: parent.verticalCenter
              showLabel: false
              value: root.studio ? root.studio.slug : ""
              options: root.studio ? root.studio.themes : []
              onChanged: function(value) { if (root.studio && value !== root.studio.slug) root.run(["switch", value]) }
            }

            // Contrast, quiet while every floor holds; the first that fails
            // named in the warning colour.
            Rectangle {
              id: pill
              readonly property color tone: root.failing === "" ? root.accent : Commons.Color.warning
              anchors.right: modeButton.left
              anchors.rightMargin: Style.spacing.xs
              anchors.verticalCenter: parent.verticalCenter
              visible: !!root.studio
              width: visible ? pillRow.implicitWidth + Style.spacing.lg * 2 : 0
              height: Style.space(22)
              radius: height / 2
              color: root.failing === "" ? "transparent" : Qt.rgba(tone.r, tone.g, tone.b, 0.14)
              border.color: Qt.rgba(tone.r, tone.g, tone.b, root.failing === "" ? 0.25 : 0.6)
              border.width: 1

              Row {
                id: pillRow
                anchors.centerIn: parent
                spacing: Style.spacing.sm

                Rectangle {
                  anchors.verticalCenter: parent.verticalCenter
                  width: Style.space(6)
                  height: width
                  radius: width / 2
                  color: pill.tone
                }
                Text {
                  textFormat: Text.PlainText
                  anchors.verticalCenter: parent.verticalCenter
                  text: root.failing === "" ? root.metricText("fgOnGlass")
                        : strings.t("metric." + root.failing).arg(root.metricText(root.failing))
                  color: root.failing === "" ? root.quiet : pill.tone
                  font.family: Style.font.family
                  font.pixelSize: Style.font.bodySmall
                  font.bold: root.failing !== ""
                }
              }
              MouseArea {
                id: pillMouse
                anchors.fill: parent
                hoverEnabled: true
                PanelToolTip {
                  visible: pillMouse.containsMouse
                  text: strings.t("contrast.tip").arg(root.metricText("fgOnGlass")).arg(root.metricText("mutedOnGlass")).arg(root.metricText("minGlassGap"))
                }
              }
            }

            Button {
              id: modeButton
              anchors.right: closeButton.left
              anchors.verticalCenter: parent.verticalCenter
              foreground: root.ink
              text: root.studio && root.studio.mode === "light" ? "󰖨" : "󰖔"
              fontSize: Style.font.icon
              tooltipText: strings.t(root.studio && root.studio.mode === "light" ? "mode.light" : "mode.dark")
              onClicked: if (root.studio) root.apply({ mode: root.studio.mode === "light" ? "dark" : "light" })
            }
            Button {
              id: closeButton
              anchors.right: parent.right
              anchors.verticalCenter: parent.verticalCenter
              text: "×"
              fontSize: Style.font.icon
              tooltipText: strings.t("close")
              foreground: root.ink
              onClicked: root.requestClose()
            }
          }

          // ---- The tabs: one pill slides under the chosen.
          Rectangle {
            id: tabStrip
            width: parent.width
            height: Style.space(30)
            radius: Math.min(Style.cornerRadius + Style.space(2), height / 2)
            color: Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.06)
            readonly property real cell: (width - Style.space(6)) / root.tabs.length

            Rectangle {
              x: Style.space(3) + tabStrip.cell * (LayoutMirroring.enabled ? root.tabs.length - 1 - root.tab : root.tab)
              y: Style.space(3)
              width: tabStrip.cell
              height: tabStrip.height - Style.space(6)
              radius: Math.max(0, tabStrip.radius - Style.space(3))
              color: Qt.rgba(root.accent.r, root.accent.g, root.accent.b, 0.18)
              border.color: Qt.rgba(root.accent.r, root.accent.g, root.accent.b, 0.55)
              border.width: 1
              Behavior on x {
                NumberAnimation { duration: Style.duration(160); easing.type: Easing.Bezier; easing.bezierCurve: Style.easeOut }
              }
            }

            Row {
              x: Style.space(3)
              y: Style.space(3)
              Repeater {
                model: root.tabs
                delegate: Item {
                  required property string modelData
                  required property int index
                  width: tabStrip.cell
                  height: tabStrip.height - Style.space(6)
                  Text {
                    textFormat: Text.PlainText
                    anchors.centerIn: parent
                    text: strings.t("tab." + parent.modelData)
                    color: root.tab === parent.index ? root.ink : root.quiet
                    font.family: Style.font.family
                    font.pixelSize: Style.font.body
                    font.bold: root.tab === parent.index
                  }
                  MouseArea {
                    anchors.fill: parent
                    cursorShape: Qt.PointingHandCursor
                    onClicked: root.tab = parent.index
                  }
                }
              }
            }
          }

          // ---- The chosen tab, scrolled only where the screen is short.
          Flickable {
            id: scroller
            width: parent.width
            height: Math.max(0, Math.min(body.implicitHeight, window.room - window.chrome))
            contentHeight: body.implicitHeight
            clip: true
            boundsBehavior: Flickable.StopAtBounds
            interactive: false

            WheelScroll { flickable: scroller }

            Item {
              id: body
              width: scroller.width
              implicitHeight: [surfaceTab, colorTab, worldTab][root.tab].implicitHeight

              // ==== Surface: what the windows are made of.
              Column {
                id: surfaceTab
                visible: root.tab === 0
                width: parent.width
                spacing: Style.spacing.xl

                Text {
                  textFormat: Text.PlainText
                  visible: !!root.studio && root.studio.stockOnly
                  width: parent.width
                  wrapMode: Text.WordWrap
                  text: strings.t("stockOnly")
                  color: root.quiet
                  font.family: Style.font.family
                  font.pixelSize: Style.font.caption
                }

                Grid {
                  width: parent.width
                  columns: 2
                  spacing: Style.spacing.md

                  Repeater {
                    model: root.studio ? root.studio.materials : []
                    delegate: Rectangle {
                      id: materialCard
                      required property var modelData
                      readonly property bool chosen: !!root.studio && root.studio.material === modelData.name
                      width: (surfaceTab.width - Style.spacing.md) / 2
                      height: Style.space(30)
                      radius: Style.cornerRadius
                      color: chosen ? Qt.rgba(root.accent.r, root.accent.g, root.accent.b, 0.14)
                           : materialMouse.containsMouse ? Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.06) : "transparent"
                      border.color: chosen ? root.accent : Qt.rgba(root.ink.r, root.ink.g, root.ink.b, materialMouse.containsMouse ? 0.3 : 0.14)
                      border.width: 1

                      Canvas {
                        id: chip
                        anchors.left: parent.left
                        anchors.leftMargin: Style.spacing.sm
                        anchors.verticalCenter: parent.verticalCenter
                        width: Style.space(28)
                        height: Style.space(20)
                        antialiasing: true
                        readonly property color bg: root.paletteBase.background || root.surface
                        readonly property color ac: root.paletteBase.accent || root.accent
                        readonly property color fg: root.paletteBase.foreground || root.ink
                        readonly property real angle: root.heldValue("light_angle", root.studio ? root.studio.lightAngle : 135)
                        onBgChanged: requestPaint()
                        onAcChanged: requestPaint()
                        onFgChanged: requestPaint()
                        onAngleChanged: requestPaint()
                        onPaint: root.paintMaterial(getContext("2d"), width, height, materialCard.modelData.values, bg, ac, fg, angle)
                      }
                      Text {
                        textFormat: Text.PlainText
                        anchors.left: chip.right
                        anchors.leftMargin: Style.spacing.md
                        anchors.right: parent.right
                        anchors.rightMargin: Style.spacing.sm
                        anchors.verticalCenter: parent.verticalCenter
                        elide: Text.ElideRight
                        text: materialCard.modelData.label
                        color: root.ink
                        font.family: Style.font.family
                        font.pixelSize: Style.font.bodySmall
                        font.bold: materialCard.chosen
                      }
                      MouseArea {
                        id: materialMouse
                        anchors.fill: parent
                        hoverEnabled: true
                        cursorShape: Qt.PointingHandCursor
                        onClicked: root.pickMaterial(materialCard.modelData)
                        PanelToolTip {
                          visible: materialMouse.containsMouse && materialCard.modelData.source === "user"
                          text: strings.t("material.yours")
                        }
                      }
                    }
                  }
                }

                // A surface slider: the row's span as a person reads it, the
                // theme's setting under it.
                Component {
                  id: surfaceSlider
                  StudioSlider {
                    required property var modelData
                    readonly property var setting: root.control(modelData.key)
                    width: surfaceTab.width
                    label: strings.t("control." + modelData.key)
                    minimum: modelData.min
                    maximum: modelData.max
                    step: 1
                    unit: modelData.unit
                    signed: modelData.min < 0
                    gradientMode: modelData.gradient
                    value: setting ? root.uiOf(modelData, root.heldValue(modelData.key, setting.value)) : modelData.min
                    defaultValue: root.uiOf(modelData, root.materialValue(modelData.key))
                    overridden: !!setting && setting.set
                    enabled: !!setting
                    opacity: !setting || modelData.key === "frost" && root.solid ? 0.45 : 1
                    accentColor: root.accent
                    inkColor: root.ink
                    quietColor: root.quiet
                    surfaceColor: root.surface
                    onMoved: function(v) { root.preview(modelData.key, root.engineOf(modelData, v)) }
                    onReleased: function(v) { root.release(modelData.key, root.engineOf(modelData, v), setting.value) }
                    onResetClicked: { var p = {}; p[modelData.key] = null; root.apply(p) }
                  }
                }

                Column {
                  width: parent.width
                  spacing: Style.spacing.sm

                  Repeater { model: root.surfaceRows; delegate: surfaceSlider }

                  Button {
                    foreground: root.quiet
                    fontSize: Style.font.bodySmall
                    horizontalPadding: 0
                    text: strings.t(root.fineTune ? "fineTune.less" : "fineTune.more")
                    onClicked: root.fineTune = !root.fineTune
                  }

                  // Fine-tune: Sheen and Edge light, and the surface saved
                  // as a material of the user's own.
                  Repeater { model: root.fineTune ? root.fineRows : []; delegate: surfaceSlider }

                  Row {
                    visible: root.fineTune
                    width: parent.width
                    spacing: Style.spacing.md

                    TextField {
                      id: materialName
                      width: parent.width - saveButton.width - parent.spacing
                      foreground: root.ink
                      placeholderText: strings.t("material.name")
                      onAccepted: root.saveMaterial()
                    }
                    Button {
                      id: saveButton
                      anchors.verticalCenter: parent.verticalCenter
                      bordered: true
                      foreground: root.ink
                      text: strings.t("material.save")
                      enabled: materialName.text.trim() !== ""
                      opacity: enabled ? 1 : 0.45
                      onClicked: root.saveMaterial()
                    }
                  }
                }
              }

              // ==== Color: the whole palette shaped as one.
              Column {
                id: colorTab
                visible: root.tab === 1
                width: parent.width
                spacing: Style.spacing.xl

                // The palette's DNA: every colour side by side, as graded.
                Rectangle {
                  width: parent.width
                  height: Style.space(26)
                  radius: Style.cornerRadius
                  color: "transparent"
                  border.color: Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.2)
                  border.width: 1
                  clip: true

                  Row {
                    anchors.fill: parent
                    anchors.margins: 1
                    Repeater {
                      model: root.ribbon
                      delegate: Rectangle {
                        required property string modelData
                        readonly property var entry: root.swatch(modelData)
                        width: parent.width / root.ribbon.length
                        height: parent.height
                        color: entry ? root.colorOf(modelData, entry.value) : "transparent"
                      }
                    }
                  }
                }

                Column {
                  width: parent.width
                  spacing: Style.spacing.sm

                  Item {
                    width: parent.width
                    height: Math.max(moodTitle.implicitHeight, gradeReset.height)

                    Text {
                      id: moodTitle
                      textFormat: Text.PlainText
                      anchors.left: parent.left
                      anchors.verticalCenter: parent.verticalCenter
                      text: strings.t("mood")
                      color: root.quiet
                      font.family: Style.font.family
                      font.pixelSize: Style.font.caption
                      font.bold: true
                      font.capitalization: Font.AllUppercase
                      font.letterSpacing: 0.6
                    }
                    Button {
                      id: gradeReset
                      anchors.right: parent.right
                      anchors.verticalCenter: parent.verticalCenter
                      visible: root.grading
                      bordered: true
                      foreground: root.ink
                      fontSize: Style.font.caption
                      verticalPadding: Style.spacing.xxs
                      text: strings.t("grade.reset")
                      tooltipText: strings.t("grade.resetTip")
                      onClicked: root.resetGrade()
                    }
                  }

                  // Every colour at once, on the desktop while dragged and
                  // applied in one apply when let go.
                  Repeater {
                    model: root.grades
                    delegate: StudioSlider {
                      required property var modelData
                      width: colorTab.width
                      label: strings.t("grade." + modelData.key)
                      minimum: modelData.min
                      maximum: modelData.max
                      step: 1
                      unit: modelData.unit
                      signed: true
                      gradientMode: modelData.gradient
                      trackColors: modelData.key === "hue" ? root.hueTrack : []
                      value: root.grade[modelData.key]
                      overridden: root.grade[modelData.key] !== 0
                      accentColor: root.accent
                      inkColor: root.ink
                      quietColor: root.quiet
                      surfaceColor: root.surface
                      onMoved: function(v) {
                        root.setGrade(modelData.key, v)
                        root.previewGrade()
                      }
                      onReleased: function(v) {
                        root.setGrade(modelData.key, v)
                        root.commitGrade(root.paletteBase)
                      }
                      onResetClicked: {
                        var from = root.graded
                        root.setGrade(modelData.key, 0)
                        root.commitGrade(from)
                      }
                    }
                  }
                }

                // The theme's inks, two by two: a click opens the picker on
                // one, a second click shuts it.
                Grid {
                  width: parent.width
                  columns: 2
                  spacing: Style.spacing.md

                  Repeater {
                    model: root.paletteCore
                    delegate: Rectangle {
                      id: coreSwatch
                      required property var modelData
                      readonly property string shown: root.colorOf(modelData.key, modelData.value)
                      readonly property bool chosen: root.paletteKey === modelData.key
                      width: (colorTab.width - Style.spacing.md) / 2
                      height: Style.space(28)
                      radius: Style.cornerRadius
                      color: chosen || coreMouse.containsMouse ? Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.07) : "transparent"
                      border.color: chosen ? root.accent : Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.14)
                      border.width: 1

                      Rectangle {
                        id: coreChip
                        anchors.left: parent.left
                        anchors.leftMargin: Style.spacing.sm
                        anchors.verticalCenter: parent.verticalCenter
                        width: Style.space(18)
                        height: width
                        radius: Math.min(Style.cornerRadius, width / 2)
                        color: coreSwatch.shown
                        border.color: Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.3)
                        border.width: 1
                      }
                      Text {
                        textFormat: Text.PlainText
                        anchors.left: coreChip.right
                        anchors.leftMargin: Style.spacing.md
                        anchors.right: coreHex.left
                        anchors.rightMargin: Style.spacing.xs
                        anchors.verticalCenter: parent.verticalCenter
                        elide: Text.ElideRight
                        text: strings.t("palette." + coreSwatch.modelData.key)
                        color: root.ink
                        font.family: Style.font.family
                        font.pixelSize: Style.font.bodySmall
                      }
                      Text {
                        id: coreHex
                        textFormat: Text.PlainText
                        anchors.right: parent.right
                        anchors.rightMargin: Style.spacing.md
                        anchors.verticalCenter: parent.verticalCenter
                        text: coreSwatch.shown.slice(1)
                        color: coreSwatch.modelData.optional && coreSwatch.modelData.set ? root.accent : root.quiet
                        font.family: Style.font.family
                        font.pixelSize: Style.font.caption
                      }
                      MouseArea {
                        id: coreMouse
                        anchors.fill: parent
                        hoverEnabled: true
                        cursorShape: Qt.PointingHandCursor
                        onClicked: root.togglePalette(coreSwatch.modelData.key)
                      }
                    }
                  }
                }

                // The theme's syntax and terminal colours, one dot each.
                Row {
                  id: semanticRow
                  width: parent.width
                  readonly property real chip: Style.space(20)
                  spacing: Math.max(0, (width - chip * root.paletteSemantic.length) / Math.max(1, root.paletteSemantic.length - 1))

                  Repeater {
                    model: root.paletteSemantic
                    delegate: Item {
                      id: semanticSwatch
                      required property var modelData
                      readonly property string shown: root.colorOf(modelData.key, modelData.value)
                      readonly property bool chosen: root.paletteKey === modelData.key
                      width: semanticRow.chip
                      height: width

                      Rectangle {
                        anchors.fill: parent
                        anchors.margins: -Style.space(3)
                        radius: width / 2
                        color: "transparent"
                        border.color: semanticSwatch.chosen ? root.accent : Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.4)
                        border.width: 2
                        visible: semanticSwatch.chosen || semanticMouse.containsMouse
                      }
                      Rectangle {
                        anchors.fill: parent
                        radius: width / 2
                        color: semanticSwatch.shown
                        border.color: Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.3)
                        border.width: 1
                      }
                      MouseArea {
                        id: semanticMouse
                        anchors.fill: parent
                        hoverEnabled: true
                        cursorShape: Qt.PointingHandCursor
                        onClicked: root.togglePalette(semanticSwatch.modelData.key)
                        PanelToolTip {
                          visible: semanticMouse.containsMouse
                          text: strings.t("palette." + semanticSwatch.modelData.key) + " " + semanticSwatch.shown
                        }
                      }
                    }
                  }
                }

                // The picker on the chosen colour: saturation across, value
                // down, hue below, each previewed while dragged and applied
                // when let go.
                Rectangle {
                  id: picker
                  readonly property var live: root.swatch(root.paletteKey)
                  property var entry: null
                  readonly property string shown: entry ? root.colorOf(entry.key, entry.value) : ""
                  property real hue: 0
                  property real sat: 0
                  property real val: 0
                  property bool dragging: false

                  function load() {
                    if (dragging || !/^#[0-9a-f]{6}$/.test(shown)) return
                    var c = root.hexHsv(shown)
                    if (c.h >= 0) hue = c.h
                    sat = c.s
                    val = c.v
                    if (!hexField.activeFocus) hexField.text = shown
                  }

                  function pick(h, s, v) {
                    hue = root.clamp01(h)
                    sat = root.clamp01(s)
                    val = root.clamp01(v)
                    dragging = true
                    root.pickColor(entry, root.hsvHex(hue, sat, val))
                  }

                  function commit() {
                    dragging = false
                    root.setColor(entry, root.hsvHex(hue, sat, val))
                  }

                  onLiveChanged: {
                    if (live) entry = live
                    if (live) Qt.callLater(function() { root.reveal(picker) })
                  }
                  onEntryChanged: load()
                  onShownChanged: load()

                  visible: !!live
                  width: parent.width
                  height: visible ? pickerColumn.implicitHeight + Style.spacing.md * 2 : 0
                  radius: Style.cornerRadius
                  color: Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.05)
                  border.color: Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.16)
                  border.width: 1

                  Column {
                    id: pickerColumn
                    anchors { top: parent.top; left: parent.left; right: parent.right; margins: Style.spacing.md }
                    spacing: Style.spacing.md

                    Row {
                      width: parent.width
                      spacing: Style.spacing.md

                      Text {
                        id: pickerName
                        textFormat: Text.PlainText
                        anchors.verticalCenter: parent.verticalCenter
                        width: Style.space(72)
                        elide: Text.ElideRight
                        text: picker.entry ? strings.t("palette." + picker.entry.key) : ""
                        color: root.ink
                        font.family: Style.font.family
                        font.pixelSize: Style.font.body
                        font.bold: true
                      }
                      TextField {
                        id: hexField
                        anchors.verticalCenter: parent.verticalCenter
                        width: parent.width - pickerName.width - (resetButton.visible ? resetButton.width + parent.spacing : 0)
                               - shutButton.width - parent.spacing * 2
                        foreground: root.ink
                        maximumLength: 7
                        placeholderText: strings.t("palette.hex")
                        onActiveFocusChanged: root.paletteFocus = activeFocus
                        onEditingFinished: {
                          var hex = text.trim().toLowerCase()
                          if (hex.charAt(0) !== "#") hex = "#" + hex
                          if (picker.entry && /^#[0-9a-f]{6}$/.test(hex) && hex !== picker.shown) root.setColor(picker.entry, hex)
                          else text = picker.shown
                        }
                      }
                      Button {
                        id: resetButton
                        anchors.verticalCenter: parent.verticalCenter
                        visible: !!picker.entry && picker.entry.optional && picker.entry.set
                        bordered: true
                        foreground: root.ink
                        text: strings.t("palette.reset")
                        tooltipText: strings.t("palette.resetTip")
                        onClicked: {
                          var p = {}
                          p[picker.entry.key] = null
                          root.hold(picker.entry.key)
                          root.apply(p, true)
                        }
                      }
                      Button {
                        id: shutButton
                        anchors.verticalCenter: parent.verticalCenter
                        text: "×"
                        fontSize: Style.font.icon
                        foreground: root.ink
                        tooltipText: strings.t("palette.close")
                        onClicked: root.paletteKey = ""
                      }
                    }

                    // Saturation across, value down.
                    Item {
                      id: field
                      width: parent.width
                      height: Style.space(96)

                      Canvas {
                        anchors.fill: parent
                        antialiasing: true
                        readonly property real hue: picker.hue
                        onHueChanged: requestPaint()
                        onWidthChanged: requestPaint()
                        onHeightChanged: requestPaint()

                        onPaint: {
                          var ctx = getContext("2d")
                          ctx.reset()
                          ctx.beginPath()
                          ctx.roundedRect(0, 0, width, height, Style.cornerRadius, Style.cornerRadius)
                          ctx.clip()
                          var across = ctx.createLinearGradient(0, 0, width, 0)
                          across.addColorStop(0, "#ffffff")
                          across.addColorStop(1, Qt.hsva(hue, 1, 1, 1))
                          ctx.fillStyle = across
                          ctx.fillRect(0, 0, width, height)
                          var down = ctx.createLinearGradient(0, 0, 0, height)
                          down.addColorStop(0, Qt.rgba(0, 0, 0, 0))
                          down.addColorStop(1, Qt.rgba(0, 0, 0, 1))
                          ctx.fillStyle = down
                          ctx.fillRect(0, 0, width, height)
                        }
                      }

                      Rectangle {
                        x: picker.sat * field.width - width / 2
                        y: (1 - picker.val) * field.height - height / 2
                        width: Style.space(14)
                        height: width
                        radius: width / 2
                        color: picker.shown
                        border.color: "#ffffff"
                        border.width: 2
                        Rectangle {
                          anchors.fill: parent
                          anchors.margins: -1
                          radius: width / 2
                          color: "transparent"
                          border.color: Qt.rgba(0, 0, 0, 0.6)
                          border.width: 1
                        }
                      }

                      MouseArea {
                        anchors.fill: parent
                        preventStealing: true
                        cursorShape: Qt.CrossCursor
                        onPressed: function(mouse) { picker.pick(picker.hue, mouse.x / width, 1 - mouse.y / height) }
                        onPositionChanged: function(mouse) { picker.pick(picker.hue, mouse.x / width, 1 - mouse.y / height) }
                        onReleased: picker.commit()
                        onCanceled: picker.commit()
                      }
                    }

                    // Hue, 0 to 360 degrees.
                    Item {
                      id: hueBar
                      width: parent.width
                      height: Style.space(14)

                      Canvas {
                        anchors.fill: parent
                        antialiasing: true
                        onWidthChanged: requestPaint()
                        onHeightChanged: requestPaint()

                        onPaint: {
                          var ctx = getContext("2d")
                          ctx.reset()
                          ctx.beginPath()
                          ctx.roundedRect(0, 0, width, height, height / 2, height / 2)
                          ctx.clip()
                          var rainbow = ctx.createLinearGradient(0, 0, width, 0)
                          for (var i = 0; i <= 6; i++) rainbow.addColorStop(i / 6, Qt.hsva((i % 6) / 6, 1, 1, 1))
                          ctx.fillStyle = rainbow
                          ctx.fillRect(0, 0, width, height)
                        }
                      }

                      Rectangle {
                        x: picker.hue * hueBar.width - width / 2
                        anchors.verticalCenter: parent.verticalCenter
                        width: Style.space(8)
                        height: hueBar.height + Style.space(4)
                        radius: width / 2
                        color: Qt.hsva(picker.hue, 1, 1, 1)
                        border.color: "#ffffff"
                        border.width: 2
                        Rectangle {
                          anchors.fill: parent
                          anchors.margins: -1
                          radius: width / 2
                          color: "transparent"
                          border.color: Qt.rgba(0, 0, 0, 0.6)
                          border.width: 1
                        }
                      }

                      MouseArea {
                        anchors.fill: parent
                        anchors.topMargin: -Style.space(4)
                        anchors.bottomMargin: -Style.space(4)
                        preventStealing: true
                        cursorShape: Qt.PointingHandCursor
                        onPressed: function(mouse) { picker.pick(mouse.x / width, picker.sat, picker.val) }
                        onPositionChanged: function(mouse) { picker.pick(mouse.x / width, picker.sat, picker.val) }
                        onReleased: picker.commit()
                        onCanceled: picker.commit()
                      }
                    }

                    // The theme's own colours, one click each.
                    Row {
                      id: quickRow
                      width: parent.width
                      readonly property real chip: Style.space(16)
                      spacing: Math.max(0, (width - chip * root.paletteSemantic.length) / Math.max(1, root.paletteSemantic.length - 1))

                      Repeater {
                        model: root.paletteSemantic
                        delegate: Rectangle {
                          id: quickChip
                          required property var modelData
                          readonly property string shown: root.colorOf(modelData.key, modelData.value)
                          width: quickRow.chip
                          height: width
                          radius: width / 2
                          color: shown
                          border.color: quickMouse.containsMouse ? root.ink : Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.3)
                          border.width: quickMouse.containsMouse ? 2 : 1

                          MouseArea {
                            id: quickMouse
                            anchors.fill: parent
                            hoverEnabled: true
                            cursorShape: Qt.PointingHandCursor
                            onClicked: if (picker.entry) root.setColor(picker.entry, quickChip.shown)
                            PanelToolTip {
                              visible: quickMouse.containsMouse
                              text: strings.t("palette." + quickChip.modelData.key) + " " + quickChip.shown
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }

              // ==== World: the living background and the light rig.
              Column {
                id: worldTab
                visible: root.tab === 2
                width: parent.width
                spacing: Style.spacing.xl

                Grid {
                  width: parent.width
                  columns: 2
                  spacing: Style.spacing.md

                  Repeater {
                    model: root.studio ? root.studio.lenses : []
                    delegate: Rectangle {
                      id: lensCard
                      required property var modelData
                      readonly property bool chosen: !!root.studio && root.studio.activeLens === modelData.value
                      readonly property string note: root.lensNote(modelData.value)
                      width: (worldTab.width - Style.spacing.md) / 2
                      height: lensColumn.implicitHeight + Style.spacing.md * 2
                      radius: Style.cornerRadius
                      color: chosen ? Qt.rgba(root.accent.r, root.accent.g, root.accent.b, 0.14)
                           : lensMouse.containsMouse ? Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.06) : "transparent"
                      border.color: chosen ? root.accent : Qt.rgba(root.ink.r, root.ink.g, root.ink.b, lensMouse.containsMouse ? 0.3 : 0.14)
                      border.width: 1

                      Column {
                        id: lensColumn
                        anchors.left: parent.left
                        anchors.right: parent.right
                        anchors.verticalCenter: parent.verticalCenter
                        anchors.margins: Style.spacing.lg
                        spacing: Style.spacing.xxs

                        Text {
                          textFormat: Text.PlainText
                          width: parent.width
                          elide: Text.ElideRight
                          text: lensCard.modelData.label
                          color: root.ink
                          font.family: Style.font.family
                          font.pixelSize: Style.font.bodySmall
                          font.bold: lensCard.chosen
                        }
                        Text {
                          textFormat: Text.PlainText
                          visible: lensCard.note !== ""
                          width: parent.width
                          elide: Text.ElideRight
                          text: lensCard.note
                          color: root.quiet
                          font.family: Style.font.family
                          font.pixelSize: Style.font.caption
                        }
                      }
                      MouseArea {
                        id: lensMouse
                        anchors.fill: parent
                        hoverEnabled: true
                        cursorShape: Qt.PointingHandCursor
                        onClicked: if (root.studio && !lensCard.chosen) root.apply({ lens: lensCard.modelData.value })
                      }
                    }
                  }
                }

                // The key light, degrees counterclockwise from the right as
                // film.lua and the glass read light_angle: drag the sun, and
                // the shadow falls opposite.
                Item {
                  id: compass
                  anchors.horizontalCenter: parent.horizontalCenter
                  width: Style.space(156)
                  height: width

                  readonly property real current: root.studio ? root.studio.lightAngle : 135
                  readonly property real angle: root.heldValue("light_angle", current)
                  readonly property real knob: Style.space(9)

                  function angleAt(x, y) {
                    var a = Math.atan2(height / 2 - y, x - width / 2) * 180 / Math.PI
                    return Math.round((a + 360) % 360) % 360
                  }

                  onAngleChanged: dial.requestPaint()

                  Canvas {
                    id: dial
                    anchors.fill: parent
                    antialiasing: true
                    readonly property color ink: root.ink
                    readonly property color accent: root.accent
                    onInkChanged: requestPaint()
                    onAccentChanged: requestPaint()

                    onPaint: {
                      var ctx = getContext("2d")
                      ctx.reset()
                      var cx = width / 2, cy = height / 2
                      var r = Math.min(cx, cy) - compass.knob - 2
                      var a = compass.angle * Math.PI / 180
                      var hx = cx + r * Math.cos(a), hy = cy - r * Math.sin(a)
                      var sx = cx - r * 0.72 * Math.cos(a), sy = cy + r * 0.72 * Math.sin(a)

                      var face = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
                      face.addColorStop(0, Qt.rgba(ink.r, ink.g, ink.b, 0.07))
                      face.addColorStop(1, Qt.rgba(ink.r, ink.g, ink.b, 0.02))
                      ctx.fillStyle = face
                      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill()

                      ctx.lineWidth = 1.5
                      ctx.strokeStyle = Qt.rgba(ink.r, ink.g, ink.b, 0.24)
                      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke()

                      ctx.strokeStyle = Qt.rgba(ink.r, ink.g, ink.b, 0.4)
                      for (var t = 0; t < 24; t++) {
                        var ta = t * Math.PI / 12, inner = t % 6 === 0 ? r - 8 : t % 2 === 0 ? r - 5 : r - 3
                        ctx.beginPath()
                        ctx.moveTo(cx + inner * Math.cos(ta), cy - inner * Math.sin(ta))
                        ctx.lineTo(cx + r * Math.cos(ta), cy - r * Math.sin(ta))
                        ctx.stroke()
                      }

                      // The shadow: a soft dark pool across from the sun.
                      var shade = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 0.42)
                      shade.addColorStop(0, Qt.rgba(0, 0, 0, 0.4))
                      shade.addColorStop(1, Qt.rgba(0, 0, 0, 0))
                      ctx.fillStyle = shade
                      ctx.beginPath(); ctx.arc(sx, sy, r * 0.42, 0, Math.PI * 2); ctx.fill()
                      ctx.strokeStyle = Qt.rgba(ink.r, ink.g, ink.b, 0.22)
                      ctx.lineWidth = 2
                      ctx.setLineDash([3, 4])
                      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(sx, sy); ctx.stroke()
                      ctx.setLineDash([])

                      var beam = ctx.createLinearGradient(cx, cy, hx, hy)
                      beam.addColorStop(0, Qt.rgba(accent.r, accent.g, accent.b, 0))
                      beam.addColorStop(1, Qt.rgba(accent.r, accent.g, accent.b, 0.9))
                      ctx.strokeStyle = beam
                      ctx.lineWidth = 3
                      ctx.lineCap = "round"
                      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(hx, hy); ctx.stroke()

                      ctx.fillStyle = Qt.rgba(accent.r, accent.g, accent.b, 0.22)
                      ctx.beginPath(); ctx.arc(hx, hy, compass.knob + 5, 0, Math.PI * 2); ctx.fill()
                      ctx.fillStyle = accent
                      ctx.beginPath(); ctx.arc(hx, hy, compass.knob, 0, Math.PI * 2); ctx.fill()
                    }
                  }

                  Column {
                    anchors.centerIn: parent
                    Text {
                      textFormat: Text.PlainText
                      anchors.horizontalCenter: parent.horizontalCenter
                      text: Commons.I18n.formatNumber(Math.round(compass.angle) % 360, 0) + "°"
                      color: root.ink
                      font.family: Style.font.family
                      font.pixelSize: Style.font.heading
                      font.bold: true
                    }
                    Text {
                      textFormat: Text.PlainText
                      anchors.horizontalCenter: parent.horizontalCenter
                      text: strings.t("light")
                      color: root.quiet
                      font.family: Style.font.family
                      font.pixelSize: Style.font.caption
                    }
                  }

                  MouseArea {
                    anchors.fill: parent
                    preventStealing: true
                    cursorShape: Qt.PointingHandCursor
                    onPressed: function(mouse) { root.preview("light_angle", compass.angleAt(mouse.x, mouse.y)) }
                    onPositionChanged: function(mouse) { root.preview("light_angle", compass.angleAt(mouse.x, mouse.y)) }
                    onReleased: root.release("light_angle", compass.angle, compass.current)
                    onCanceled: root.release("light_angle", compass.current, compass.current)
                  }
                }

                Row {
                  id: presets
                  width: parent.width
                  spacing: Style.spacing.sm

                  Repeater {
                    model: root.lights
                    delegate: Button {
                      required property var modelData
                      width: (presets.width - presets.spacing * (root.lights.length - 1)) / root.lights.length
                      bordered: true
                      selected: Math.round(compass.angle) === modelData.angle
                      foreground: root.ink
                      fontSize: Style.font.caption
                      horizontalPadding: Style.spacing.lg
                      verticalPadding: Style.spacing.xs
                      text: strings.t("light." + modelData.key)
                      tooltipText: Commons.I18n.formatNumber(modelData.angle, 0) + "°"
                      onClicked: root.release("light_angle", modelData.angle, compass.current)
                    }
                  }
                }

                Button {
                  width: parent.width
                  bordered: true
                  foreground: root.ink
                  text: strings.t("web")
                  tooltipText: strings.t("webTip")
                  onClicked: if (root.studio) root.run(["open-web", "--theme", root.studio.slug])
                }
              }
            }
          }

          // ---- Footer: a problem when there is one, Revert and Done.
          Column {
            id: footer
            width: parent.width
            spacing: Style.spacing.md

            Text {
              textFormat: Text.PlainText
              visible: text !== ""
              width: parent.width
              wrapMode: Text.WordWrap
              text: root.problem
              color: Commons.Color.urgent
              font.family: Style.font.family
              font.pixelSize: Style.font.bodySmall
            }

            Item {
              width: parent.width
              height: doneButton.implicitHeight

              Button {
                anchors.left: parent.left
                bordered: true
                enabled: !!root.studio && root.studio.undo !== null
                opacity: enabled ? 1 : 0.4
                foreground: root.ink
                text: strings.t("undo")
                tooltipText: strings.t("undoTip")
                onClicked: root.undo()
              }
              Button {
                id: doneButton
                anchors.right: parent.right
                bordered: true
                selected: true
                foreground: root.ink
                text: strings.t("done")
                onClicked: root.requestClose()
              }
            }
          }
        }
      }
    }
  }
}
