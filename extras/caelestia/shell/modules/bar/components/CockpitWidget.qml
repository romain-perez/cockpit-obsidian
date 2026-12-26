pragma ComponentBehavior: Bound

// Cockpit bar entry ("cockpit" in shell.json bar.entries): next appointment (day and time, or its end while it goes on),
// number of tasks, red "Test" pill the day before and the day of an exam, red icon when a server is down.
// Colours: those of the bar.
import QtQuick
import QtQuick.Layouts
import Caelestia.Config
import qs.components
import qs.services

StyledRect {
    id: root

    readonly property var event: CockpitData.event
    readonly property color colour: CockpitData.online ? Colours.palette.m3primary : Colours.palette.m3outline
    readonly property var smallFont: Tokens.font.body.builders.small.scale(0.85).build()
    readonly property int examPillDays: 1 // red pill: the day before and the day of an exam

    // "demain" → "dem.", "ven. 20" → "ven."; nothing for today
    function shortDay(day: string): string {
        if (!day || day === "aujourd'hui")
            return "";
        return day === "demain" ? "dem." : day.split(" ")[0];
    }

    // Going on: its end; else its start; a whole day has none
    function time(event: var): string {
        if (event.now && event.end)
            return event.end;
        return event.start || (event.day === "aujourd'hui" ? "auj." : "");
    }

    // "ven. 20" is a day of the coming weeks: the number tells which one
    function dayNumber(day: string): string {
        return day.split(" ")[1] ?? "";
    }

    implicitWidth: Tokens.sizes.bar.innerWidth
    implicitHeight: layout.implicitHeight + Tokens.padding.small * 2
    radius: Tokens.rounding.full
    color: Qt.alpha(root.colour, 0.12)

    ColumnLayout {
        id: layout

        anchors.centerIn: parent
        spacing: Tokens.spacing.extraSmall

        MaterialIcon {
            Layout.alignment: Qt.AlignHCenter
            text: CockpitData.servers === "failure" ? "dns" : "event"
            color: CockpitData.servers === "failure" ? Colours.palette.m3error : root.colour
            fill: CockpitData.servers === "failure" || root.event?.now ? 1 : 0
        }

        StyledText {
            Layout.alignment: Qt.AlignHCenter
            visible: text !== ""
            text: root.event ? root.shortDay(root.event.day) : ""
            font: root.smallFont
            color: Colours.palette.m3onSurfaceVariant
        }

        StyledText {
            Layout.alignment: Qt.AlignHCenter
            visible: text !== ""
            text: !CockpitData.online ? "–" : !root.event ? "libre" : root.dayNumber(root.event.day) || root.time(root.event)
            font: Tokens.font.body.builders.small.build()
            color: Colours.palette.m3onSurface
        }

        StyledRect {
            Layout.alignment: Qt.AlignHCenter
            visible: CockpitData.tasks > 0
            implicitWidth: Math.max(implicitHeight, taskText.implicitWidth + Tokens.padding.small * 2)
            implicitHeight: taskText.implicitHeight + 2
            radius: Tokens.rounding.full
            color: Colours.palette.m3primary

            StyledText {
                id: taskText

                anchors.centerIn: parent
                text: CockpitData.tasks
                font: root.smallFont
                color: Colours.palette.m3onPrimary
            }
        }

        StyledRect {
            Layout.alignment: Qt.AlignHCenter
            visible: CockpitData.online && (CockpitData.info?.exam?.inDays ?? 99) <= root.examPillDays
            implicitWidth: examText.implicitWidth + Tokens.padding.small * 2
            implicitHeight: examText.implicitHeight + 2
            radius: Tokens.rounding.small
            color: Colours.palette.m3error

            StyledText {
                id: examText

                anchors.centerIn: parent
                text: "Test"
                font: root.smallFont
                color: Colours.palette.m3onError
            }
        }
    }

    // A MouseArea like the bar logo: the drawers' mouse area takes the press before a TapHandler would get it.
    // No hoverEnabled, so hovering still reaches the bar and opens the popout.
    MouseArea {
        anchors.fill: parent
        cursorShape: Qt.PointingHandCursor
        onClicked: CockpitData.open()
    }
}
