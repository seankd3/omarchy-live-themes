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

  // Calls wait in `queue` and run one at a time, in the order asked; the
  // settings of controls being dragged wait in `pendingPreview`, the latest
  // of each, and run when no call waits, so a preview never lands after the
  // call it would undo. `held` is each moved control's value until the
  // answer to its call (seq) comes; 0 while it is dragged.
  property var queue: []
  property var pendingPreview: null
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
  readonly property var palette: ["background", "foreground", "accent"]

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
  }

  function requestClose() {
    if (root.shell && typeof root.shell.hide === "function")
      root.shell.hide((root.manifest && root.manifest.id) || "cinema.studio")
    else root.close()
  }

  function run(args) {
    root.seq += 1
    root.queue = root.queue.concat([{ args: args, seq: root.seq }])
    root.pump()
    return root.seq
  }

  function pump() {
    if (ctlProcess.running) return
    if (root.queue.length > 0) {
      root.running = root.queue[0]
      root.queue = root.queue.slice(1)
      ctlProcess.command = ["python3", root.ctl].concat(root.running.args)
    } else if (root.pendingPreview) {
      root.running = null
      ctlProcess.command = ["python3", root.ctl, "preview", "--json", JSON.stringify(root.pendingPreview)]
      root.pendingPreview = null
    } else return
    ctlProcess.running = true
  }

  function apply(patch) {
    return root.run(["apply", "--theme", root.studio.slug, "--json", JSON.stringify(patch)])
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

  // A control moved: shown at once on the desktop.
  function preview(key, value) {
    root.hold(key, value, 0)
    var next = Object.assign({}, root.pendingPreview || {})
    next[key] = value
    root.pendingPreview = next
    root.pump()
  }

  // A control let go: applied, or, where the theme already has it, its
  // preview put back.
  function release(key, value, current) {
    if (value === current) {
      root.preview(key, value)
      root.hold(key)
      return
    }
    if (root.pendingPreview && key in root.pendingPreview) {
      var next = Object.assign({}, root.pendingPreview)
      delete next[key]
      root.pendingPreview = Object.keys(next).length > 0 ? next : null
    }
    var p = {}
    p[key] = value
    root.hold(key, value, root.apply(p))
  }

  // The answer to call `seq`: every control it applied shows the theme again.
  function received(seq, exitCode, out, err) {
    var next = {}
    for (var key in root.held)
      if (root.held[key].seq === 0 || root.held[key].seq > seq) next[key] = root.held[key]
    root.held = next
    if (exitCode !== 0) {
      root.problem = String(err || "").trim().replace(/^studio-ctl: /, "")
      return
    }
    var answer = null
    try { answer = JSON.parse(out) } catch (e) { }
    if (!answer || typeof answer.slug !== "string") return
    root.problem = ""
    root.studio = answer
    if (root.snapshotSlug !== answer.slug) {
      root.snapshotSlug = answer.slug
      root.snapshot = answer.snapshot
    }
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

  Process {
    id: ctlProcess
    running: false
    stdout: StdioCollector { id: ctlOut; waitForEnd: true }
    stderr: StdioCollector { id: ctlErr; waitForEnd: true }
    onExited: function(exitCode) {
      if (root.running) root.received(root.running.seq, exitCode, ctlOut.text, ctlErr.text)
      else if (exitCode !== 0) root.problem = String(ctlErr.text || "").trim().replace(/^studio-ctl: /, "")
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
                    onMoved: function(value) { root.preview(modelData.key, value) }
                    onReleased: function(value) { root.release(modelData.key, value, modelData.value) }
                  }
                }
              }
            }

            PanelSeparator { width: parent.width; foreground: root.ink }

            // ---- Palette
            Column {
              width: parent.width
              spacing: Style.spacing.rowGap

              PanelSectionHeader { text: strings.t("palette"); foreground: root.ink }

              Repeater {
                model: root.palette
                delegate: Row {
                  id: paletteRow
                  required property string modelData
                  readonly property string current: root.studio ? String(root.studio.resolved[modelData] || "") : ""
                  width: content.width
                  spacing: Style.spacing.controlGap

                  onCurrentChanged: hexField.text = current
                  Component.onCompleted: hexField.text = current

                  Rectangle {
                    id: swatch
                    anchors.verticalCenter: parent.verticalCenter
                    width: Style.space(22)
                    height: width
                    radius: Style.cornerRadius
                    color: /^#[0-9a-fA-F]{6}$/.test(hexField.text) ? hexField.text : (paletteRow.current || "transparent")
                    border.color: Qt.rgba(root.ink.r, root.ink.g, root.ink.b, 0.3)
                    border.width: 1
                  }
                  Text {
                    id: paletteName
                    textFormat: Text.PlainText
                    anchors.verticalCenter: parent.verticalCenter
                    width: Style.space(96)
                    text: strings.t("palette." + paletteRow.modelData)
                    color: root.ink
                    font.family: Style.font.family
                    font.pixelSize: Style.font.body
                  }
                  TextField {
                    id: hexField
                    width: parent.width - swatch.width - paletteName.width - parent.spacing * 2
                    foreground: root.ink
                    maximumLength: 7
                    onActiveFocusChanged: root.paletteFocus = activeFocus
                    onEditingFinished: {
                      var hex = text.trim().toLowerCase()
                      if (hex === paletteRow.current.toLowerCase()) return
                      var p = {}
                      p[paletteRow.modelData] = hex
                      root.apply(p)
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
                onClicked: root.run(["revert", "--theme", root.snapshotSlug, "--json", JSON.stringify({ snapshot: root.snapshot })])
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
