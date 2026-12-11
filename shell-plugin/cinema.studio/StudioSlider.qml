import QtQuick
import qs.Commons
import qs.Commons as Commons

// One row of the studio: a name, a track, and the value it reads. The thumb
// follows the pointer on every frame while dragged and is never animated
// there; the slider snaps to `step` on a move, a release and a wheel notch.
// A span that crosses zero is bipolar: a tick marks zero and the fill grows
// from it. `gradientMode` paints the track: "accent" a plain fill, "hue" the
// colours the slider turns toward (`trackColors`, else the spectrum),
// "transparency" solid fading to clear, "brightness" dark to light, and
// "contrast" flat to sharp.
Item {
  id: root

  property string label: ""
  property real value: 0
  property real minimum: 0
  property real maximum: 1
  property real step: 1
  property real defaultValue: 0
  property bool overridden: false
  property string unit: ""
  property bool signed: false
  property string gradientMode: "accent"
  property var trackColors: []
  property color accentColor: Commons.Color.accent
  property color inkColor: Commons.Color.popups.text
  property color quietColor: Qt.darker(inkColor, 1.4)
  property color surfaceColor: Commons.Color.popups.background
  property real labelWidth: Style.space(92)
  property real valueWidth: Style.space(46)

  signal moved(real snappedValue)
  signal released(real snappedValue)
  signal resetClicked()

  // The value shown: the pointer's while dragged or wheeled, else `value`.
  property real liveValue: value
  readonly property bool active: mouse.pressed || settle.running
  onValueChanged: if (!active) liveValue = value

  readonly property real range: Math.max(1e-9, maximum - minimum)
  readonly property bool bipolar: minimum < 0 && maximum > 0
  readonly property bool mirrored: LayoutMirroring.enabled
  function fractionOf(v) { return Math.max(0, Math.min(1, (v - minimum) / range)) }
  function trackX(fraction) { return track.width * (mirrored ? 1 - fraction : fraction) }
  function snapped(v) {
    var s = step > 0 ? Math.round((v - minimum) / step) * step + minimum : v
    return Math.max(minimum, Math.min(maximum, Math.round(s * 1e6) / 1e6))
  }
  function decimals() { return step >= 1 ? 0 : step >= 0.1 ? 1 : 2 }
  function text(v) {
    return (signed && v > 0 ? "+" : "") + Commons.I18n.formatNumber(v, decimals()) + unit
  }

  implicitWidth: Style.space(300)
  implicitHeight: Math.max(Style.space(26), name.implicitHeight)
  opacity: enabled ? 1 : 0.45

  Text {
    id: name
    textFormat: Text.PlainText
    anchors.left: parent.left
    anchors.verticalCenter: parent.verticalCenter
    width: root.labelWidth
    elide: Text.ElideRight
    text: root.label
    color: root.inkColor
    font.family: Style.font.family
    font.pixelSize: Style.font.body
  }

  Item {
    id: lane
    anchors.left: name.right
    anchors.right: readout.left
    anchors.rightMargin: Style.spacing.md
    anchors.top: parent.top
    anchors.bottom: parent.bottom
    readonly property real thumb: Style.space(14)

    Item {
      id: track
      anchors.verticalCenter: parent.verticalCenter
      anchors.left: parent.left
      anchors.right: parent.right
      anchors.leftMargin: lane.thumb / 2
      anchors.rightMargin: lane.thumb / 2
      height: root.gradientMode === "accent" ? Style.space(4) : Style.space(8)

      // The track's own paint: the gradient its mode draws, or a quiet rail.
      Canvas {
        id: paint
        anchors.fill: parent
        antialiasing: true
        readonly property string mode: root.gradientMode
        readonly property var stops: root.trackColors
        readonly property color ink: root.inkColor
        readonly property color accent: root.accentColor
        readonly property color surface: root.surfaceColor
        onModeChanged: requestPaint()
        onStopsChanged: requestPaint()
        onInkChanged: requestPaint()
        onAccentChanged: requestPaint()
        onSurfaceChanged: requestPaint()
        onWidthChanged: requestPaint()
        onHeightChanged: requestPaint()

        onPaint: {
          var ctx = getContext("2d")
          ctx.reset()
          var r = height / 2
          ctx.beginPath()
          ctx.roundedRect(0, 0, width, height, r, r)
          ctx.clip()
          var g = ctx.createLinearGradient(root.mirrored ? width : 0, 0, root.mirrored ? 0 : width, 0)
          if (mode === "hue") {
            var n = stops.length
            if (n > 1) for (var i = 0; i < n; i++) g.addColorStop(i / (n - 1), stops[i])
            else for (var k = 0; k <= 6; k++) g.addColorStop(k / 6, Qt.hsva((k % 6) / 6, 0.75, 0.95, 1))
          } else if (mode === "transparency") {
            // A checker under the surface colour as it fades.
            var cell = height / 2
            for (var x = 0; x * cell < width; x++)
              for (var y = 0; y < 2; y++) {
                ctx.fillStyle = (x + y) % 2 ? Qt.rgba(ink.r, ink.g, ink.b, 0.28) : Qt.rgba(ink.r, ink.g, ink.b, 0.08)
                ctx.fillRect(x * cell, y * cell, cell, cell)
              }
            g.addColorStop(0, Qt.rgba(accent.r, accent.g, accent.b, 0.95))
            g.addColorStop(1, Qt.rgba(accent.r, accent.g, accent.b, 0.08))
          } else if (mode === "brightness") {
            g.addColorStop(0, Qt.rgba(0, 0, 0, 0.85))
            g.addColorStop(0.5, Qt.rgba(ink.r, ink.g, ink.b, 0.25))
            g.addColorStop(1, Qt.rgba(1, 1, 1, 0.85))
          } else if (mode === "contrast") {
            g.addColorStop(0, Qt.rgba(ink.r, ink.g, ink.b, 0.14))
            g.addColorStop(1, Qt.rgba(ink.r, ink.g, ink.b, 0.5))
          } else {
            g.addColorStop(0, Qt.rgba(ink.r, ink.g, ink.b, 0.16))
            g.addColorStop(1, Qt.rgba(ink.r, ink.g, ink.b, 0.16))
          }
          ctx.fillStyle = g
          ctx.fillRect(0, 0, width, height)
        }
      }

      // The fill from the start, or from zero on a bipolar span, in the
      // accent; the gradient tracks show their own colour instead.
      Rectangle {
        readonly property real from: root.trackX(root.bipolar ? root.fractionOf(0) : 0)
        readonly property real to: root.trackX(root.fractionOf(root.liveValue))
        visible: root.gradientMode === "accent" || root.bipolar && root.gradientMode !== "hue"
        x: Math.min(from, to)
        width: Math.abs(to - from)
        height: parent.height
        radius: height / 2
        color: root.accentColor
        opacity: root.gradientMode === "accent" ? 1 : 0.55
      }

      // Zero, on a span that crosses it.
      Rectangle {
        visible: root.bipolar
        x: root.trackX(root.fractionOf(0)) - width / 2
        anchors.verticalCenter: parent.verticalCenter
        width: Math.max(1, Style.space(2))
        height: parent.height + Style.space(6)
        radius: width / 2
        color: root.quietColor
      }

      // Where the reset dot takes it, while the theme overrides it.
      Rectangle {
        visible: root.overridden
        x: root.trackX(root.fractionOf(root.defaultValue)) - width / 2
        anchors.verticalCenter: parent.verticalCenter
        width: Style.space(4)
        height: width
        radius: width / 2
        color: root.inkColor
        opacity: 0.6
      }
    }

    // The thumb: a raised pill, on the pointer every frame.
    Rectangle {
      id: thumb
      x: track.x + root.trackX(root.fractionOf(root.liveValue)) - width / 2
      anchors.verticalCenter: parent.verticalCenter
      width: lane.thumb
      height: lane.thumb
      radius: width / 2
      color: root.inkColor
      border.color: root.surfaceColor
      border.width: Math.max(1, Style.space(2))
      scale: root.active ? 1.2 : mouse.containsMouse ? 1.1 : 1
      Behavior on scale {
        NumberAnimation { duration: Style.duration(100); easing.type: Easing.Bezier; easing.bezierCurve: Style.easeOut }
      }

      Rectangle {
        anchors.fill: parent
        anchors.margins: -Style.space(4)
        z: -1
        radius: width / 2
        color: Qt.rgba(root.accentColor.r, root.accentColor.g, root.accentColor.b, root.active ? 0.28 : 0)
      }
    }

    MouseArea {
      id: mouse
      anchors.fill: parent
      hoverEnabled: true
      preventStealing: true
      cursorShape: Qt.PointingHandCursor

      function valueAt(x) {
        if (track.width <= 0) return root.minimum
        var f = Math.max(0, Math.min(1, (x - track.x) / track.width))
        return root.snapped(root.minimum + (root.mirrored ? 1 - f : f) * root.range)
      }
      function follow(x) {
        var next = valueAt(x)
        if (next === root.liveValue) return
        root.liveValue = next
        root.moved(next)
      }

      onPressed: function(m) { settle.stop(); follow(m.x) }
      onPositionChanged: function(m) { if (pressed) follow(m.x) }
      onReleased: {
        root.released(root.liveValue)
        root.liveValue = root.value
      }
      onCanceled: root.liveValue = root.value

      // A notch a step, let go once the wheel rests.
      onWheel: function(w) {
        var notch = w.angleDelta.y !== 0 ? w.angleDelta.y : w.angleDelta.x
        if (notch === 0) return
        var next = root.snapped(root.liveValue + (notch > 0 ? root.step : -root.step))
        settle.restart()
        if (next === root.liveValue) return
        root.liveValue = next
        root.moved(next)
      }
    }

    Timer {
      id: settle
      interval: 320
      onTriggered: {
        root.released(root.liveValue)
        root.liveValue = root.value
      }
    }
  }

  Row {
    id: readout
    anchors.right: parent.right
    anchors.verticalCenter: parent.verticalCenter
    width: root.valueWidth
    layoutDirection: Qt.RightToLeft
    spacing: Style.spacing.sm

    Text {
      textFormat: Text.PlainText
      anchors.verticalCenter: parent.verticalCenter
      text: root.text(root.liveValue)
      color: root.active ? root.inkColor : root.quietColor
      font.family: Style.font.family
      font.pixelSize: Style.font.bodySmall
    }

    // Set by the theme over its material: a click gives it back.
    Rectangle {
      visible: root.overridden
      anchors.verticalCenter: parent.verticalCenter
      width: Style.space(6)
      height: width
      radius: width / 2
      color: root.accentColor
      MouseArea {
        anchors.fill: parent
        anchors.margins: -Style.space(5)
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onClicked: root.resetClicked()
      }
    }
  }
}
