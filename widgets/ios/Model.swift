import Foundation

/* What the widgets show (PRD 1.7.0 §19, decisions 191 to 195). The app
   writes it (src/widgets.js, snapshot()) into the App Group; the widgets
   only read it, and leave the circles that were tapped there for the app.
   No WidgetKit here, so scripts and pictures can use it too. */

enum Shared {
    static let group = "group.com.eugeniocalva.stackd"
    static let file = "widgets.json"
    static let tickPrefix = "tick."
    static let scheme = "stackd-widget"
    static func url(_ path: String) -> URL { URL(string: "\(scheme)://app\(path)")! }
}

struct Snapshot: Codable {
    struct Board: Codable, Hashable { let id: String; let name: String; let open: Int; let counted: Bool }
    struct Item: Codable, Hashable, Identifiable {
        let id: String; let board: String; let n: Int; let title: String
        let due: String?; let time: String?
    }
    let v: Int
    let ready: Bool          // false until the app has been set up
    let names: Bool          // false: the app lock hides the tasks' names
    let dayFirst: Bool       // 2 Jan or Jan 2
    let boards: [Board]
    let tasks: [Item]        // overdue, then day by day, then those without a date
    let done: [String: Int]  // finished per day, the last week

    static let none = Snapshot(v: 1, ready: false, names: true, dayFirst: true, boards: [], tasks: [], done: [:])
}

struct Tick { let at: Date; let due: String? }

enum Storage {
    static func snapshot() -> Snapshot {
        guard let folder = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Shared.group),
              let data = try? Data(contentsOf: folder.appendingPathComponent(Shared.file)),
              let read = try? JSONDecoder().decode(Snapshot.self, from: data) else { return .none }
        return read
    }
    static func ticks() -> [String: Tick] {
        var out: [String: Tick] = [:]
        for (key, value) in UserDefaults(suiteName: Shared.group)?.dictionaryRepresentation() ?? [:] where key.hasPrefix(Shared.tickPrefix) {
            guard let t = value as? [String: Any], let at = t["at"] as? Double else { continue }
            out[String(key.dropFirst(Shared.tickPrefix.count))] = Tick(at: Date(timeIntervalSince1970: at / 1000), due: t["due"] as? String)
        }
        return out
    }
    /// Ticks a task, or takes the tick back when it has one.
    static func toggle(id: String, due: String?, now: Date = Date()) {
        guard let store = UserDefaults(suiteName: Shared.group) else { return }
        let key = Shared.tickPrefix + id
        if store.dictionary(forKey: key) != nil { store.removeObject(forKey: key); return }
        var tick: [String: Any] = ["at": (now.timeIntervalSince1970 * 1000).rounded()]
        if let due { tick["due"] = due }
        store.set(tick, forKey: key)
    }
}

/* Days are "2026-12-31", as in the app, so they compare as text. */
enum Day {
    static var calendar: Calendar = { var c = Calendar(identifier: .gregorian); c.timeZone = .current; return c }()
    static func iso(_ d: Date) -> String {
        let p = calendar.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", p.year!, p.month!, p.day!)
    }
    static func clock(_ d: Date) -> String {
        let p = calendar.dateComponents([.hour, .minute], from: d)
        return String(format: "%02d:%02d", p.hour!, p.minute!)
    }
    static func date(_ iso: String, _ time: String = "12:00") -> Date? {
        let d = iso.split(separator: "-").compactMap { Int($0) }, t = time.split(separator: ":").compactMap { Int($0) }
        guard d.count == 3, t.count == 2 else { return nil }
        return calendar.date(from: DateComponents(year: d[0], month: d[1], day: d[2], hour: t[0], minute: t[1]))
    }
    static func add(_ n: Int, to iso: String) -> String { date(iso).flatMap { calendar.date(byAdding: .day, value: n, to: $0) }.map(self.iso) ?? iso }
    static func between(_ a: String, _ b: String) -> Int {
        guard let x = date(a), let y = date(b) else { return 0 }
        return Int((y.timeIntervalSince(x) / 86400).rounded())
    }
    static let weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    static let months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    /// Monday is 0.
    static func weekday(_ iso: String) -> Int { date(iso).map { (calendar.component(.weekday, from: $0) + 5) % 7 } ?? 0 }
    static func dayMonth(_ iso: String, dayFirst: Bool) -> String {
        let p = iso.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3, (1...12).contains(p[1]) else { return iso }
        return dayFirst ? "\(p[2]) \(months[p[1] - 1])" : "\(months[p[1] - 1]) \(p[2])"
    }
}

/// The snapshot at one moment, with the ticks taken into account.
struct Moment {
    typealias Item = Snapshot.Item
    /// A ticked task stays on show this long, so a wrong tap can be taken back.
    static let linger: TimeInterval = 6

    let date: Date
    let snap: Snapshot
    let ticks: [String: Tick]
    var today: String { Day.iso(date) }

    init(date: Date, snap: Snapshot, ticks: [String: Tick] = [:]) { self.date = date; self.snap = snap; self.ticks = ticks }

    /// A tick belongs to one round of a repeating task.
    func tick(_ t: Item) -> Tick? { ticks[t.id].flatMap { $0.due == t.due ? $0 : nil } }
    func ticked(_ t: Item) -> Bool { tick(t) != nil }
    private func shown(_ t: Item) -> Bool { tick(t).map { date.timeIntervalSince($0.at) < Self.linger } ?? true }

    var open: [Item] { snap.tasks.filter { !ticked($0) } }
    var dueToday: Int { open.filter { $0.due == today }.count }
    var overdue: Int { open.filter { ($0.due ?? "9") < today }.count }
    var openCount: Int { snap.boards.reduce(0) { $0 + $1.open } - snap.tasks.filter(ticked).count }
    var todays: [Item] { snap.tasks.filter { $0.due == today && shown($0) } }

    func openOn(_ board: Snapshot.Board) -> Int { board.open - snap.tasks.filter { $0.board == board.id && ticked($0) }.count }
    func tasksOn(_ board: Snapshot.Board) -> [Item] { snap.tasks.filter { $0.board == board.id && shown($0) }.sorted { $0.n < $1.n } }
    func boardName(_ t: Item) -> String { snap.boards.first { $0.id == t.board }?.name ?? "" }

    struct Group: Identifiable { let id: String; let title: String; let late: Bool; let items: [Item] }
    /// Overdue, Today (also when empty), each later day, No date.
    var groups: [Group] {
        var out: [Group] = []
        let all = snap.tasks.filter(shown)
        let late = all.filter { ($0.due ?? "9") < today }
        if !late.isEmpty { out.append(Group(id: "overdue", title: "Overdue", late: true, items: late)) }
        out.append(Group(id: "today", title: "Today", late: false, items: all.filter { $0.due == today }))
        for t in all {
            guard let due = t.due, due > today, out.last?.id != due else { continue }
            out.append(Group(id: due, title: dayTitle(due), late: false, items: all.filter { $0.due == due }))
        }
        let none = all.filter { $0.due == nil }
        if !none.isEmpty { out.append(Group(id: "nodate", title: "No date", late: false, items: none)) }
        return out
    }
    func dayTitle(_ iso: String) -> String {
        if iso == Day.add(1, to: today) { return "Tomorrow" }
        return "\(Day.weekdays[Day.weekday(iso)]) \(Day.dayMonth(iso, dayFirst: snap.dayFirst))"
    }

    func isLate(_ t: Item) -> Bool {
        guard let due = t.due else { return false }
        return due < today || (due == today && (t.time ?? "99:99") < Day.clock(date))
    }
    /// "Today 15:00", "Tomorrow", "Sat", "12 Jan"
    func dueLabel(_ t: Item, inText: Bool = false) -> String {
        guard let due = t.due else { return "" }
        let away = Day.between(today, due)
        let day = away == 0 ? "Today" : away == 1 ? (inText ? "tomorrow" : "Tomorrow")
            : (-6...6).contains(away) ? Day.weekdays[Day.weekday(due)] : Day.dayMonth(due, dayFirst: snap.dayFirst)
        return away == 0 ? (t.time ?? day) : day
    }

    /// For the Lock Screen: the next one today, or a later one.
    var next: Item? {
        let now = Day.clock(date), mine = open.filter { $0.due == today }
        return mine.first { ($0.time ?? "") >= now } ?? mine.first { $0.time == nil } ?? mine.first ?? open.first { ($0.due ?? "") > today }
    }

    /// Finished on each day of this week, Monday first; days to come are nil.
    var week: [Int?] {
        let monday = Day.add(-Day.weekday(today), to: today)
        let counted = Set(snap.boards.filter(\.counted).map(\.id))
        let fresh = snap.tasks.compactMap { t in counted.contains(t.board) ? tick(t).map { Day.iso($0.at) } : nil }
        return (0..<7).map { i in
            let day = Day.add(i, to: monday)
            return day > today ? nil : (snap.done[day] ?? 0) + fresh.filter { $0 == day }.count
        }
    }

    /// When the widget has to be drawn again without the app: when a tick has
    /// been seen, when a task's time passes, and at each midnight.
    var turns: [Date] {
        var out = ticks.values.map { $0.at.addingTimeInterval(Self.linger) }
        let last = Day.add(2, to: today)
        out += snap.tasks.compactMap { t in
            guard let due = t.due, let time = t.time, due >= today, due <= last else { return nil }
            return Day.date(due, time)?.addingTimeInterval(60)
        }
        out += (1...3).compactMap { Day.date(Day.add($0, to: today), "00:00") }
        return Array(Set(out.filter { $0 > date })).sorted().prefix(40).map { $0 }
    }
}
