import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Wayland
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// Theme Studio: the applied theme's material, light, lens and palette,
// docked on the right over the desktop it changes. Every read and write goes
// through studio-ctl (tools/studio-ctl), which answers with the theme's whole
// state; the panel draws that state, and a control's value from when it is
// moved until the answer to it comes.
//   omarchy-shell shell summon cinema.studio
Item {
  id: root

  property var shell: null
  property var manifest: null
  property bool opened: false

  // The theme's state as studio-ctl last gave it, and its colors.toml as
  // the panel first saw it, which Revert puts back.
  property var studio: null
  property string snapshot: ""
  property string snapshotSlug: ""
  property string problem: ""
  property bool savingMaterial: false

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
  readonly property bool editing: materialName.activeFocus || paletteFocus
  property bool paletteFocus: false
  readonly property bool modified: !!studio && studio.snapshot !== snapshot

  readonly property var metrics: [
    { key: "fgOnGlass", ratio: true },
    { key: "mutedOnGlass", ratio: true },
    { key: "minGlassGap", ratio: false }
  ]
  // The palette's colour the picker edits, "" with the picker shut, and the
  // colours as studio-ctl gives them: the theme's inks, then its syntax.
  property string paletteKey: ""
  readonly property var paletteCore: root.studio ? root.studio.palette.core : []
  readonly property var paletteSemantic: root.studio ? root.studio.palette.semantic : []
  readonly property var swatches: paletteCore.concat(paletteSemantic)

  // The grade: the whole palette turned, spread and lit as one in OKLCH,
  // from `paletteBase`, the palette as it was when the grade was last at
  // zero, so turns add up across drags until a theme is switched, reverted
  // or a colour picked.
  readonly property var grades: [
    { key: "hue", min: -180, max: 180, unit: "°" },
    { key: "contrast", min: -50, max: 50, unit: "%" },
    { key: "brightness", min: -30, max: 30, unit: "%" }
  ]
  property var grade: ({ hue: 0, contrast: 0, brightness: 0 })
  property var paletteBase: ({})
  readonly property bool grading: grade.hue !== 0 || grade.contrast !== 0 || grade.brightness !== 0
  readonly property var graded: root.shifted(paletteBase, grade)

  Commons.Translations { id: strings; directory: Qt.resolvedUrl("i18n") }

  function open(payloadJson) {
    root.opened = true
    root.snapshotSlug = ""
    root.problem = ""
    root.run(["state"])
    Qt.callLater(function() { focusScope.forceActiveFocus() })
  }

  function close() {
    root.opened = false
    root.savingMaterial = false
    root.pendingPreview = null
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
    root.pendingPreview = Object.assign({}, root.pendingPreview || {}, patch)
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
    var next = Object.assign({}, root.pendingPreview)
    keys.forEach(function(key) { delete next[key] })
    root.pendingPreview = Object.keys(next).length > 0 ? next : null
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
    var anchors = call.anchors || !root.grading || root.snapshotSlug !== answer.slug
    root.studio = answer
    if (root.snapshotSlug !== answer.slug) {
      root.snapshotSlug = answer.slug
      root.snapshot = answer.snapshot
    }
    if (anchors) root.anchor()
  }

  function anchor() {
    var base = {}
    root.swatches.forEach(function(e) { base[e.key] = e.value })
    root.paletteBase = base
    root.grade = { hue: 0, contrast: 0, brightness: 0 }
  }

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
    root.grade = { hue: 0, contrast: 0, brightness: 0 }
    root.commitGrade(from)
  }

  function gradeText(g) {
    var v = root.grade[g.key]
    return (v > 0 ? "+" : "") + Commons.I18n.formatNumber(v, 0) + g.unit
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

  // Each colour of `base` with its hue turned, its lightness spread about
  // the midpoint of background and foreground and then lifted, and its
  // chroma following the spread.
  function shifted(base, g) {
    if (!(g.hue || g.contrast || g.brightness) || !base.background || !base.foreground) return base
    var mid = (root.oklch(base.background).l + root.oklch(base.foreground).l) / 2
    var out = {}
    for (var key in base) {
      var c = root.oklch(base[key])
      out[key] = root.oklchHex(mid + (c.l - mid) * (1 + g.contrast / 100) + g.brightness / 100,
                               c.c * (1 + g.contrast * 0.003), c.h + g.hue * Math.PI / 180)
    }
    return out
  }

  function label(key) { return strings.t(key) }

  function metricText(m) {
    var v = root.studio ? root.studio.metrics[m.key] : 0
    return m.ratio ? Commons.I18n.formatNumber(v, 1) + ":1" : Commons.I18n.formatNumber(v, 0)
  }

  function metricPasses(m) {
    return !!root.studio && root.studio.metrics[m.key] >= root.studio.floors[m.key]
  }

  function decimals(step) { return step >= 1 ? 0 : 2 }

  // A slider's value on its step, as studio-ctl stores it, so the value held
  // is the value the answer brings back.
  function snap(v, step) { return step > 0 ? Math.round(Math.round(v / step) * step * 1e6) / 1e6 : v }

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

  // The picker scrolled into view as it opens.
  function reveal(item) {
    var bottom = item.mapToItem(content, 0, item.height).y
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

    visible: root.opened || card.opacity > 0
    anchors { top: true; right: true; bottom: true }
    implicitWidth: Style.space(356)
    margins { top: Style.gapsOut + Style.space(34); right: Style.gapsOut; bottom: Style.gapsOut }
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
        if (event.key !== Qt.Key_Escape) return
        event.accepted = true
        if (root.editing) focusScope.forceActiveFocus()
        else if (root.paletteKey !== "") root.paletteKey = ""
        else root.requestClose()
      }

      Rectangle {
        id: card
        anchors.fill: parent
        radius: Style.cornerRadius
        color: Commons.Color.popups.background
        border.color: Commons.Color.popups.border
        border.width: Math.max(1, Style.normalBorderWidth)
        opacity: root.opened ? 1 : 0
        scale: root.opened ? 1 : 0.97
        transformOrigin: Item.Right
        Behavior on opacity {
          NumberAnimation { duration: root.opened ? Style.duration(180) : Style.duration(120); easing.type: Easing.Bezier; easing.bezierCurve: Style.easeOut }
        }
        Behavior on scale {
          NumberAnimation { duration: root.opened ? Style.duration(180) : Style.duration(120); easing.type: Easing.Bezier; easing.bezierCurve: Style.easeOut }
        }

        // A click on the card's empty space ends an edit.
        MouseArea { anchors.fill: parent; onClicked: focusScope.forceActiveFocus() }

        Flickable {
          id: scroller
          anchors { top: parent.top; left: parent.left; right: parent.right; bottom: footer.top }
          anchors.margins: Style.spacing.panelPadding
          contentHeight: content.implicitHeight
          clip: true
          boundsBehavior: Flickable.StopAtBounds
          interactive: false

          WheelScroll { flickable: scroller }

          Column {
            id: content
            width: scroller.width
            spacing: Style.spacing.panelGap

            // ---- Header
            Column {
              width: parent.width
              spacing: Style.spacing.rowGap

              Item {
                width: parent.width
                implicitHeight: closeButton.implicitHeight

                Text {
                  textFormat: Text.PlainText
                  anchors.left: parent.left
                  anchors.verticalCenter: parent.verticalCenter
                  text: strings.t("title")
                  color: root.ink
                  font.family: Style.font.family
                  font.pixelSize: Style.font.heading
                  font.bold: true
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

              Row {
                width: parent.width
                spacing: Style.spacing.controlGap

                Dropdown {
                  width: parent.width - modeButton.width - parent.spacing
                  showLabel: false
                  value: root.studio ? root.studio.slug : ""
                  options: root.studio ? root.studio.themes : []
                  onChanged: function(value) { if (root.studio && value !== root.studio.slug) root.run(["switch", value]) }
                }
                Button {
                  id: modeButton
                  bordered: true
                  foreground: root.ink
                  text: strings.t(root.studio && root.studio.mode === "light" ? "mode.light" : "mode.dark")
                  tooltipText: strings.t("mode.toggle")
                  onClicked: if (root.studio) root.apply({ mode: root.studio.mode === "light" ? "dark" : "light" })
                }
              }

              Text {
                textFormat: Text.PlainText
                visible: !!root.studio && root.studio.stockOnly
                width: parent.width
                wrapMode: Text.WordWrap
                text: strings.t("stockOnly")
                color: root.quiet
                font.family: Style.font.family
                font.pixelSize: Style.font.bodySmall
              }
            }

            // ---- Live contrast
            Row {
              width: parent.width
              spacing: Style.spacing.controlGap

              Repeater {
                model: root.metrics
                delegate: Rectangle {
                  required property var modelData
                  readonly property color tone: root.metricPasses(modelData) ? Commons.Color.accent : Commons.Color.urgent
                  width: (content.width - Style.spacing.controlGap * 2) / 3
                  height: metricColumn.implicitHeight + Style.spacing.md * 2
                  radius: Style.cornerRadius
                  color: Qt.rgba(tone.r, tone.g, tone.b, 0.12)
                  border.color: Qt.rgba(tone.r, tone.g, tone.b, 0.45)
                  border.width: 1

                  Column {
                    id: metricColumn
                    anchors.centerIn: parent
                    spacing: Style.spacing.xxs

                    Text {
                      textFormat: Text.PlainText
                      anchors.horizontalCenter: parent.horizontalCenter
                      text: root.metricText(modelData)
                      color: tone
                      font.family: Style.font.family
                      font.pixelSize: Style.font.subtitle
                      font.bold: true
                    }
                    Text {
                      textFormat: Text.PlainText
                      anchors.horizontalCenter: parent.horizontalCenter
                      text: strings.t("metric." + modelData.key)
                      color: root.quiet
                      font.family: Style.font.family
                      font.pixelSize: Style.font.caption
                    }
                  }
                }
              }
            }

            PanelSeparator { width: parent.width; foreground: root.ink }

            // ---- Materials
            Column {
              width: parent.width
              spacing: Style.spacing.rowGap

              PanelSectionHeader { text: strings.t("materials"); foreground: root.ink }

              Grid {
                width: parent.width
                columns: 2
                spacing: Style.spacing.controlGap

                Repeater {
                  model: root.studio ? root.studio.materials : []
                  delegate: Button {
                    required property var modelData
                    width: (content.width - Style.spacing.controlGap) / 2
                    bordered: true
                    leftAlign: true
                    foreground: root.ink
                    selected: !!root.studio && root.studio.material === modelData.name
                    text: modelData.label
                    tooltipText: modelData.source === "user" ? strings.t("material.yours") : ""
                    onClicked: {
                      var clear = Object.keys(modelData.values)
                      var controls = root.studio ? root.studio.controls : []
                      for (var i = 0; i < controls.length; i++)
                        if (controls[i].key !== "radius" && clear.indexOf(controls[i].key) === -1) clear.push(controls[i].key)
                      root.apply({ material: modelData.name, _clear: clear })
                    }
                  }
                }
              }

              Button {
                width: parent.width
                leftAlign: true
                foreground: root.quiet
                text: strings.t("material.save")
                selected: root.savingMaterial
                onClicked: {
                  root.savingMaterial = !root.savingMaterial
                  if (root.savingMaterial) Qt.callLater(function() { materialName.forceActiveFocus() })
                }
              }

              Row {
                visible: root.savingMaterial
                width: parent.width
                spacing: Style.spacing.controlGap

                TextField {
                  id: materialName
                  width: parent.width - saveButton.width - parent.spacing
                  foreground: root.ink
                  placeholderText: strings.t("material.name")
                  onAccepted: saveButton.clicked()
                }
                Button {
                  id: saveButton
                  bordered: true
                  foreground: root.ink
                  text: strings.t("material.saveButton")
                  onClicked: {
                    var name = materialName.text.trim().toLowerCase().replace(/\s+/g, "-")
                    if (!root.studio || name === "") return
                    root.run(["save-material", "--theme", root.studio.slug, "--json", JSON.stringify({ name: name })])
                    materialName.text = ""
                    root.savingMaterial = false
                    focusScope.forceActiveFocus()
                  }
                }
              }
            }

            PanelSeparator { width: parent.width; foreground: root.ink }

            // ---- World and light
            Column {
              width: parent.width
              spacing: Style.spacing.rowGap

              PanelSectionHeader { text: strings.t("world"); foreground: root.ink }

              Dropdown {
                width: parent.width
                label: strings.t("lens")
                value: root.studio ? root.studio.activeLens : ""
                options: root.studio ? root.studio.lenses : []
                onChanged: function(value) { if (root.studio && value !== root.studio.activeLens) root.apply({ lens: value }) }
              }

              Item {
                width: parent.width
                height: compass.height

                Text {
                  textFormat: Text.PlainText
                  anchors.left: parent.left
                  anchors.verticalCenter: parent.verticalCenter
                  width: parent.width - compass.width - Style.spacing.controlGap
                  wrapMode: Text.WordWrap
                  text: strings.t("light")
                  color: root.quiet
                  font.family: Style.font.family
                  font.pixelSize: Style.font.body
                }

                // The key light, degrees counterclockwise from the right as
                // film.lua and the glass read light_angle: drag the sun.
                Item {
                  id: compass
                  anchors.right: parent.right
                  width: Style.space(132)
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
                    readonly property color accent: Commons.Color.accent
                    onInkChanged: requestPaint()
                    onAccentChanged: requestPaint()

                    onPaint: {
                      var ctx = getContext("2d")
                      ctx.reset()
                      var cx = width / 2, cy = height / 2
                      var r = Math.min(cx, cy) - compass.knob - 1
                      var a = compass.angle * Math.PI / 180
                      var hx = cx + r * Math.cos(a), hy = cy - r * Math.sin(a)

                      ctx.lineWidth = 1.5
                      ctx.strokeStyle = Qt.rgba(ink.r, ink.g, ink.b, 0.28)
                      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke()

                      ctx.strokeStyle = Qt.rgba(ink.r, ink.g, ink.b, 0.45)
                      for (var t = 0; t < 8; t++) {
                        var ta = t * Math.PI / 4, inner = t % 2 === 0 ? r - 7 : r - 4
                        ctx.beginPath()
                        ctx.moveTo(cx + inner * Math.cos(ta), cy - inner * Math.sin(ta))
                        ctx.lineTo(cx + r * Math.cos(ta), cy - r * Math.sin(ta))
                        ctx.stroke()
                      }

                      var beam = ctx.createLinearGradient(cx, cy, hx, hy)
                      beam.addColorStop(0, Qt.rgba(accent.r, accent.g, accent.b, 0))
                      beam.addColorStop(1, Qt.rgba(accent.r, accent.g, accent.b, 0.9))
                      ctx.strokeStyle = beam
                      ctx.lineWidth = 3
                      ctx.lineCap = "round"
                      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(hx, hy); ctx.stroke()

                      ctx.fillStyle = Qt.rgba(accent.r, accent.g, accent.b, 0.22)
                      ctx.beginPath(); ctx.arc(hx, hy, compass.knob + 4, 0, Math.PI * 2); ctx.fill()
                      ctx.fillStyle = accent
                      ctx.beginPath(); ctx.arc(hx, hy, compass.knob, 0, Math.PI * 2); ctx.fill()
                    }
                  }

                  Text {
                    textFormat: Text.PlainText
                    anchors.centerIn: parent
                    text: Commons.I18n.formatNumber(Math.round(compass.angle) % 360, 0) + "°"
                    color: root.ink
                    font.family: Style.font.family
                    font.pixelSize: Style.font.subtitle
                    font.bold: true
                  }

                  MouseArea {
                    anchors.fill: parent
                    cursorShape: Qt.PointingHandCursor
                    onPressed: function(mouse) { root.preview("light_angle", compass.angleAt(mouse.x, mouse.y)) }
                    onPositionChanged: function(mouse) { root.preview("light_angle", compass.angleAt(mouse.x, mouse.y)) }
                    onReleased: root.release("light_angle", compass.angle, compass.current)
                    onCanceled: root.release("light_angle", compass.current, compass.current)
                  }
                }
              }
            }

            PanelSeparator { width: parent.width; foreground: root.ink }

            // ---- Surface
            Column {
              width: parent.width
              spacing: Style.spacing.rowGap

              PanelSectionHeader { text: strings.t("surface"); foreground: root.ink }

              // By index, so an answer that comes while a slider is
              // dragged keeps that slider, and the drag.
              Repeater {
                model: root.studio ? root.studio.controls.length : 0
                delegate: Column {
                  required property int index
                  readonly property var modelData: root.studio.controls[index]
                  width: content.width
                  spacing: Style.spacing.xxs

                  Item {
                    width: parent.width
                    implicitHeight: controlName.implicitHeight

                    Text {
                      id: controlName
                      textFormat: Text.PlainText
                      anchors.left: parent.left
                      text: strings.t("control." + modelData.key)
                      color: root.ink
                      font.family: Style.font.family
                      font.pixelSize: Style.font.body
                    }
                    Row {
                      anchors.right: parent.right
                      anchors.verticalCenter: parent.verticalCenter
                      spacing: Style.spacing.md

                      // Set by the theme over its material: a click gives
                      // the key back to the material.
                      Rectangle {
                        visible: modelData.set
                        anchors.verticalCenter: parent.verticalCenter
                        width: Style.space(7)
                        height: width
                        radius: width / 2
                        color: Commons.Color.accent
                        MouseArea {
                          anchors.fill: parent
                          anchors.margins: -Style.space(5)
                          cursorShape: Qt.PointingHandCursor
                          onClicked: { var p = {}; p[modelData.key] = null; root.apply(p) }
                        }
                      }
                      Text {
                        textFormat: Text.PlainText
                        text: Commons.I18n.formatNumber(slider.liveValue, root.decimals(modelData.step))
                        color: root.quiet
                        font.family: Style.font.family
                        font.pixelSize: Style.font.body
                      }
                    }
                  }

                  PanelSlider {
                    id: slider
                    width: parent.width
                    minimum: modelData.min
                    maximum: modelData.max
                    step: modelData.step
                    integer: modelData.step >= 1
                    value: root.heldValue(modelData.key, modelData.value)
                    fillColor: Commons.Color.accent
                    knobColor: root.ink
                    onMoved: function(value) { root.preview(modelData.key, root.snap(value, modelData.step)) }
                    onReleased: function(value) { root.release(modelData.key, root.snap(value, modelData.step), modelData.value) }
                  }
                }
              }
            }

            PanelSeparator { width: parent.width; foreground: root.ink }

            // ---- Palette
            Column {
              width: parent.width
              spacing: Style.spacing.rowGap

              Item {
                width: parent.width
                implicitHeight: Math.max(paletteHeader.implicitHeight, gradeReset.implicitHeight)

                PanelSectionHeader {
                  id: paletteHeader
                  anchors.left: parent.left
                  anchors.verticalCenter: parent.verticalCenter
                  text: strings.t("palette")
                  foreground: root.ink
                }
                Button {
                  id: gradeReset
                  anchors.right: parent.right
                  anchors.verticalCenter: parent.verticalCenter
                  visible: root.grading
                  bordered: true
                  foreground: root.ink
                  text: strings.t("grade.reset")
                  tooltipText: strings.t("grade.resetTip")
                  onClicked: root.resetGrade()
                }
              }

              // The grade: every colour at once, on the desktop while
              // dragged and applied when let go.
              Repeater {
                model: root.grades
                delegate: Column {
                  required property var modelData
                  width: content.width
                  spacing: Style.spacing.xxs

                  Item {
                    width: parent.width
                    implicitHeight: gradeName.implicitHeight

                    Text {
                      id: gradeName
                      textFormat: Text.PlainText
                      anchors.left: parent.left
                      text: strings.t("grade." + modelData.key)
                      color: root.ink
                      font.family: Style.font.family
                      font.pixelSize: Style.font.body
                    }
                    Text {
                      textFormat: Text.PlainText
                      anchors.right: parent.right
                      text: root.gradeText(modelData)
                      color: root.quiet
                      font.family: Style.font.family
                      font.pixelSize: Style.font.body
                    }
                  }

                  PanelSlider {
                    width: parent.width
                    minimum: modelData.min
                    maximum: modelData.max
                    step: 1
                    integer: true
                    value: root.grade[modelData.key]
                    fillColor: Commons.Color.accent
                    knobColor: root.ink
                    onMoved: function(value) {
                      if (Math.round(value) === root.grade[modelData.key]) return
                      root.setGrade(modelData.key, value)
                      root.previewGrade()
                    }
                    onReleased: function(value) {
                      root.setGrade(modelData.key, value)
                      root.commitGrade(root.paletteBase)
                    }
                  }
                }
              }

              // The theme's inks, two by two: a click opens the picker on
              // one, a second click shuts it.
              Grid {
                width: parent.width
                columns: 2
                spacing: Style.spacing.controlGap

                Repeater {
                  model: root.paletteCore
                  delegate: Rectangle {
                    id: coreSwatch
                    required property var modelData
                    readonly property string shown: root.colorOf(modelData.key, modelData.value)
                    readonly property bool chosen: root.paletteKey === modelData.key
                    width: (content.width - Style.spacing.controlGap) / 2
                    height: Style.space(40)
                    radius: Style.cornerRadius
                    color: chosen || coreMouse.containsMouse ? Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.08) : "transparent"
                    border.color: chosen ? Commons.Color.accent : Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.18)
                    border.width: 1

                    Rectangle {
                      id: coreChip
                      anchors.left: parent.left
                      anchors.leftMargin: Style.spacing.md
                      anchors.verticalCenter: parent.verticalCenter
                      width: Style.space(24)
                      height: width
                      radius: Math.min(Style.cornerRadius, width / 2)
                      color: coreSwatch.shown
                      border.color: Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.3)
                      border.width: 1
                    }
                    Column {
                      anchors.left: coreChip.right
                      anchors.leftMargin: Style.spacing.md
                      anchors.right: setDot.left
                      anchors.rightMargin: Style.spacing.xxs
                      anchors.verticalCenter: parent.verticalCenter

                      Text {
                        textFormat: Text.PlainText
                        width: parent.width
                        elide: Text.ElideRight
                        text: strings.t("palette." + coreSwatch.modelData.key)
                        color: root.ink
                        font.family: Style.font.family
                        font.pixelSize: Style.font.bodySmall
                      }
                      Text {
                        textFormat: Text.PlainText
                        width: parent.width
                        text: coreSwatch.shown
                        color: root.quiet
                        font.family: Style.font.family
                        font.pixelSize: Style.font.caption
                      }
                    }
                    // Set by the theme where it could be left to the rest.
                    Rectangle {
                      id: setDot
                      anchors.right: parent.right
                      anchors.rightMargin: Style.spacing.md
                      anchors.verticalCenter: parent.verticalCenter
                      width: Style.space(6)
                      height: width
                      radius: width / 2
                      color: Commons.Color.accent
                      opacity: coreSwatch.modelData.optional && coreSwatch.modelData.set ? 1 : 0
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

              // The theme's syntax and terminal colours, one chip each.
              Row {
                id: semanticRow
                width: parent.width
                readonly property real chip: Style.space(22)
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
                      border.color: semanticSwatch.chosen ? Commons.Color.accent : Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.4)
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
              // when let go. It keeps the last colour while it shuts.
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

                onLiveChanged: if (live) entry = live
                onEntryChanged: load()
                onShownChanged: load()
                onHeightChanged: if (live) root.reveal(picker)

                width: parent.width
                height: live ? pickerColumn.implicitHeight + Style.spacing.md * 2 : 0
                opacity: live ? 1 : 0
                visible: height > 0
                clip: true
                radius: Style.cornerRadius
                color: Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.05)
                border.color: Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.16)
                border.width: 1
                Behavior on height {
                  NumberAnimation { duration: Style.duration(140); easing.type: Easing.Bezier; easing.bezierCurve: Style.easeOut }
                }
                Behavior on opacity {
                  NumberAnimation { duration: Style.duration(140); easing.type: Easing.Bezier; easing.bezierCurve: Style.easeOut }
                }

                Column {
                  id: pickerColumn
                  anchors { top: parent.top; left: parent.left; right: parent.right; margins: Style.spacing.md }
                  spacing: Style.spacing.rowGap

                  Row {
                    width: parent.width
                    spacing: Style.spacing.controlGap

                    Rectangle {
                      anchors.verticalCenter: parent.verticalCenter
                      width: Style.space(22)
                      height: width
                      radius: Math.min(Style.cornerRadius, width / 2)
                      color: picker.shown
                      border.color: Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.3)
                      border.width: 1
                    }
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
                      width: parent.width - Style.space(22) - pickerName.width - (resetButton.visible ? resetButton.width + parent.spacing : 0)
                             - shutButton.width - parent.spacing * 3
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
                    height: Style.space(124)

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
                    height: Style.space(16)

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
                    readonly property real chip: Style.space(18)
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
          }
        }

        // ---- Footer
        Column {
          id: footer
          anchors { left: parent.left; right: parent.right; bottom: parent.bottom }
          anchors.margins: Style.spacing.panelPadding
          spacing: Style.spacing.rowGap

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
            implicitHeight: doneButton.implicitHeight

            Row {
              anchors.left: parent.left
              spacing: Style.spacing.controlGap

              Button {
                bordered: true
                enabled: root.modified
                opacity: enabled ? 1 : 0.4
                foreground: root.ink
                text: strings.t("revert")
                onClicked: root.run(["revert", "--theme", root.snapshotSlug, "--json", JSON.stringify({ snapshot: root.snapshot })], true)
              }
              Button {
                bordered: true
                foreground: root.ink
                text: strings.t("web")
                onClicked: root.run(["open-web"])
              }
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
