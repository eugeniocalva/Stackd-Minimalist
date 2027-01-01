import SwiftUI
import WidgetKit
import AppIntents

/* The five widgets iOS offers (PRD 1.7.0 decisions 191 and 201): Today, One
   board, Add, Add by voice and Done this week. Today and the two that add are
   on the Lock Screen too. */

struct Entry: TimelineEntry { let now: Moment; var date: Date { now.date } }

func moments(_ date: Date = Date()) -> [Entry] {
    let snap = Storage.snapshot(), ticks = Storage.ticks()
    let first = Moment(date: date, snap: snap, ticks: ticks)
    return [Entry(now: first)] + first.turns.map { Entry(now: Moment(date: $0, snap: snap, ticks: ticks)) }
}
/// What the gallery shows before a widget is placed, and while one loads.
let sample = Moment(date: Date(), snap: {
    let today = Day.iso(Date())
    return Snapshot(v: 1, ready: true, names: true, dayFirst: true,
        boards: [.init(id: "a", name: "Work", open: 2, counted: true), .init(id: "b", name: "Shopping", open: 2, counted: true)],
        tasks: [
            .init(id: "1", board: "a", n: 0, title: "Call the dentist", due: today, time: "23:00"),
            .init(id: "2", board: "a", n: 1, title: "Send the invoice", due: today, time: nil),
            .init(id: "3", board: "b", n: 0, title: "Buy milk", due: today, time: nil),
            .init(id: "4", board: "b", n: 1, title: "Birthday card for Sam", due: Day.add(1, to: today), time: nil)
        ],
        done: Dictionary(uniqueKeysWithValues: zip((0..<7).map { Day.add(-$0, to: today) }, [2, 3, 5, 1, 4, 2, 0])))
}())

struct Plain: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(now: sample) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { completion(context.isPreview && !Storage.snapshot().ready ? Entry(now: sample) : moments()[0]) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) { completion(Timeline(entries: moments(), policy: .atEnd)) }
}

struct Page<Content: View>: View {
    @ViewBuilder var content: Content
    @Environment(\.colorScheme) private var scheme
    var body: some View { content.dynamicTypeSize(...DynamicTypeSize.xxLarge).containerBackground(for: .widget) { Palette.of(scheme).surface } }
}

// MARK: Today

struct TodayView: View {
    let now: Moment
    @Environment(\.widgetFamily) private var family
    var body: some View {
        switch family {
        case .systemMedium: TodayMedium(now: now).widgetURL(Shared.url("/"))
        case .systemLarge: TodayLarge(now: now).widgetURL(Shared.url("/"))
        case .accessoryCircular: LockCount(now: now).widgetURL(Shared.url("/"))
        case .accessoryRectangular: LockNext(now: now).widgetURL(Shared.url(now.snap.names ? now.next.map { "/task/\($0.id)" } ?? "/" : "/"))
        default: TodaySmall(now: now).widgetURL(Shared.url("/"))
        }
    }
}
struct TodayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "today", provider: Plain()) { e in Page { TodayView(now: e.now) } }
            .configurationDisplayName("Today")
            .description("What is due today. Tap a circle to complete a task.")
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular, .accessoryRectangular])
    }
}

// MARK: One board

struct BoardChoice: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Board"
    static var defaultQuery = BoardQuery()
    let id: String
    let name: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}
struct BoardQuery: EntityQuery {
    private func all() -> [BoardChoice] { Storage.snapshot().boards.map { BoardChoice(id: $0.id, name: $0.name) } }
    func entities(for ids: [String]) async throws -> [BoardChoice] { all().filter { ids.contains($0.id) } }
    func suggestedEntities() async throws -> [BoardChoice] { all() }
    func defaultResult() async -> BoardChoice? { all().first }
}
struct BoardSettings: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "One board"
    static var description = IntentDescription("Choose the board to show.")
    @Parameter(title: "Board") var board: BoardChoice?
}
struct BoardEntry: TimelineEntry { let now: Moment; let board: Snapshot.Board?; var date: Date { now.date } }
struct BoardProvider: AppIntentTimelineProvider {
    private func entry(_ now: Moment, _ settings: BoardSettings) -> BoardEntry {
        BoardEntry(now: now, board: settings.board.map { b in now.snap.boards.first { $0.id == b.id } } ?? now.snap.boards.first)
    }
    func placeholder(in context: Context) -> BoardEntry { BoardEntry(now: sample, board: sample.snap.boards.last) }
    func snapshot(for settings: BoardSettings, in context: Context) async -> BoardEntry {
        context.isPreview && !Storage.snapshot().ready ? placeholder(in: context) : entry(moments()[0].now, settings)
    }
    func timeline(for settings: BoardSettings, in context: Context) async -> Timeline<BoardEntry> {
        Timeline(entries: moments().map { entry($0.now, settings) }, policy: .atEnd)
    }
}
struct BoardWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "board", intent: BoardSettings.self, provider: BoardProvider()) { e in
            Page { BoardPage(now: e.now, board: e.board).widgetURL(Shared.url(e.board.map { "/board/\($0.id)" } ?? "/")) }
        }
        .configurationDisplayName("One board")
        .description("The open tasks of a board you choose.")
        .supportedFamilies([.systemMedium, .systemLarge])
    }
}

// MARK: Add

enum AddWith: String, AppEnum {
    case task, voice
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Opens"
    static var caseDisplayRepresentations: [AddWith: DisplayRepresentation] = [.task: "New task", .voice: "Add by voice"]
}
struct AddSettings: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Add"
    static var description = IntentDescription("Choose what the button opens.")
    @Parameter(title: "Opens", default: .task) var with: AddWith
}
struct AddEntry: TimelineEntry { let date: Date; let voice: Bool }
struct AddProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> AddEntry { AddEntry(date: Date(), voice: false) }
    func snapshot(for settings: AddSettings, in context: Context) async -> AddEntry { AddEntry(date: Date(), voice: settings.with == .voice) }
    func timeline(for settings: AddSettings, in context: Context) async -> Timeline<AddEntry> {
        Timeline(entries: [AddEntry(date: Date(), voice: settings.with == .voice)], policy: .never)
    }
}
struct AddView: View {
    let voice: Bool
    @Environment(\.widgetFamily) private var family
    var body: some View {
        Group { if family == .accessoryCircular { LockAdd(voice: voice) } else { AddSmall(voice: voice) } }.widgetURL(Shared.url(voice ? "/voice" : "/add"))
    }
}
struct AddWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "add", intent: AddSettings.self, provider: AddProvider()) { e in Page { AddView(voice: e.voice) } }
            .configurationDisplayName("Add")
            .description("One tap to a new task, typed or said.")
            .supportedFamilies([.systemSmall, .accessoryCircular])
    }
}

/// The same button, already set to voice: in the gallery under its own name,
/// because nobody looks for it inside Edit Widget (decision 201).
struct VoiceWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "voice", provider: Plain()) { _ in Page { AddView(voice: true) } }
            .configurationDisplayName("Add by voice")
            .description("One tap, then say the task.")
            .supportedFamilies([.systemSmall, .accessoryCircular])
    }
}

// MARK: Done this week

struct DoneWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "done", provider: Plain()) { e in Page { DoneSmall(now: e.now).widgetURL(Shared.url("/stats")) } }
            .configurationDisplayName("Done this week")
            .description("How many tasks you finished, day by day.")
            .supportedFamilies([.systemSmall])
    }
}

@main
struct StackdWidgets: WidgetBundle {
    var body: some Widget {
        TodayWidget()
        BoardWidget()
        AddWidget()
        VoiceWidget()
        DoneWidget()
    }
}
