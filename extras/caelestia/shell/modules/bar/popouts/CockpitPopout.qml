pragma ComponentBehavior: Bound

// Popout of the Cockpit bar entry: next appointments, first tasks, state of the servers.
import QtQuick
import QtQuick.Layouts
import Caelestia.Config
import qs.components
import qs.services

ColumnLayout {
    id: root

    readonly property var info: CockpitData.info
    readonly property var events: CockpitData.online ? (info?.events ?? []) : []
    readonly property var tasks: CockpitData.online ? (info?.tasks?.first ?? []) : []
    readonly property var servers: CockpitData.online ? (info?.servers ?? null) : null
    readonly property var textFont: Tokens.font.body.builders.small.build()

    function capital(text: string): string {
        return text.charAt(0).toUpperCase() + text.slice(1);
    }

    function when(event: var): string {
        const time = event.start && event.end ? `${event.start} – ${event.end}` : event.start || "toute la journée";
        return `${root.capital(event.day)} · ${time}`;
    }

    spacing: Tokens.spacing.small
    width: 290

    component Heading: StyledText {
        font: Tokens.font.body.builders.small.scale(0.85).build()
        color: Colours.palette.m3primary
    }

    component Detail: StyledText {
        Layout.fillWidth: true
        elide: Text.ElideRight
        font: Tokens.font.body.builders.small.scale(0.9).build()
        color: Colours.palette.m3onSurfaceVariant
    }

    component Line: RowLayout {
        id: line

        required property string title
        property string detail: ""
        property color dot: Colours.palette.m3primary

        Layout.fillWidth: true
        spacing: Tokens.spacing.medium

        StyledRect {
            Layout.alignment: Qt.AlignTop
            Layout.topMargin: 6
            implicitWidth: 8
            implicitHeight: 8
            radius: 4
            color: line.dot
        }

        ColumnLayout {
            Layout.fillWidth: true
            spacing: 0

            StyledText {
                Layout.fillWidth: true
                elide: Text.ElideRight
                text: line.title
                font: root.textFont
                color: Colours.palette.m3onSurface
            }

            Detail {
                visible: text !== ""
                text: line.detail
            }
        }
    }

    StyledText {
        visible: !CockpitData.online
        text: "Cockpit injoignable (service arrêté ?)"
        color: Colours.palette.m3onSurfaceVariant
    }

    Heading {
        visible: CockpitData.online
        text: "Rendez-vous"
    }

    Detail {
        visible: CockpitData.online && root.events.length === 0
        text: "Rien de prévu"
    }

    Repeater {
        model: root.events

        Line {
            required property var modelData

            title: modelData.title
            detail: [root.when(modelData), modelData.place].filter(s => s).join(" · ")
            dot: modelData.exam ? Colours.palette.m3error : modelData.now ? Colours.palette.m3tertiary : Colours.palette.m3primary
        }
    }

    Heading {
        visible: CockpitData.online
        Layout.topMargin: Tokens.spacing.small
        text: CockpitData.tasks > 0 ? `À faire · ${CockpitData.tasks}` : "À faire"
    }

    Detail {
        visible: CockpitData.online && root.tasks.length === 0
        text: "Rien à faire"
    }

    Repeater {
        model: root.tasks

        Line {
            required property var modelData

            title: modelData.title
            detail: modelData.when
            dot: modelData.urgent ? Colours.palette.m3error : Colours.palette.m3primary
        }
    }

    Heading {
        visible: !!root.servers
        Layout.topMargin: Tokens.spacing.small
        text: "Serveurs"
    }

    Line {
        visible: !!root.servers
        title: root.servers?.title ?? ""
        detail: root.servers?.detail ?? ""
        dot: root.servers?.state === "failure" ? Colours.palette.m3error : root.servers?.state === "warning" ? Colours.palette.m3tertiary : root.servers?.state === "ok" ? Colours.palette.m3primary : Colours.palette.m3outline
    }
}
