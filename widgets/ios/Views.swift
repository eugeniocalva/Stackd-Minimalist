import SwiftUI
import WidgetKit
import AppIntents

/* The widgets' pages, drawn from a Moment and nothing else, so the same code
   makes the pictures (widgets/preview). The margins and the background are
   the widget's own (Widgets.swift). */

struct Palette {
    let surface, text, soft, line, primary, onPrimary, late, brand: Color
    /* styles/variables.css, light and dark */
    static func of(_ scheme: ColorScheme) -> Palette {
        scheme == .dark
            ? Palette(surface: hex(0x161e2e), text: hex(0xf8fafc), soft: hex(0x94a3b8), line: hex(0x334155), primary: hex(0xf8fafc), onPrimary: hex(0x0b0f19), late: hex(0xfca5a5), brand: hex(0xec3013))
            : Palette(surface: hex(0xffffff), text: hex(0x1a1e21), soft: hex(0x475569), line: hex(0xe2e8f0), primary: hex(0x111111), onPrimary: hex(0xffffff), late: hex(0xb91c1c), brand: hex(0xec3013))
    }
    static func hex(_ v: UInt32) -> Color {
        Color(.sRGB, red: Double(v >> 16 & 255) / 255, green: Double(v >> 8 & 255) / 255, blue: Double(v & 255) / 255, opacity: 1)
    }
}

/// The mark, from src/brandmark.js: the same points; the gaps are cut out, so
/// it sits on any background.
struct Mark: View {
    var height: CGFloat
    static let ink = CGRect(x: 7.3, y: 12, width: 115.35, height: 76)
    static let shift = CGPoint(x: -2.7, y: -1.4)
    static let layers: [[CGPoint]] = [
        [.init(x: 10, y: 70), .init(x: 45, y: 52), .init(x: 80, y: 70), .init(x: 45, y: 88)],
        [.init(x: 10, y: 50), .init(x: 45, y: 32), .init(x: 80, y: 50), .init(x: 45, y: 68)],
        [.init(x: 10, y: 30), .init(x: 45, y: 12), .init(x: 80, y: 30), .init(x: 45, y: 48)]
    ]
    static let check: [CGPoint] = [.init(x: 70, y: 55.7), .init(x: 88, y: 73.7), .init(x: 118, y: 30.7)]
    static let band: [CGPoint] = [.init(x: 66.464, y: 52.164), .init(x: 88, y: 73.7), .init(x: 118, y: 30.7)]

    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let color = Palette.of(scheme).brand
        Canvas { ctx, size in
            let k = size.height / Self.ink.height
            ctx.scaleBy(x: k, y: k)
            ctx.translateBy(x: Self.shift.x - Self.ink.minX, y: Self.shift.y - Self.ink.minY)
            func path(_ p: [CGPoint], closed: Bool) -> Path { Path { $0.addLines(p); if closed { $0.closeSubpath() } } }
            func cut(_ p: Path, _ width: CGFloat) {
                ctx.blendMode = .destinationOut
                ctx.stroke(p, with: .color(.black), style: StrokeStyle(lineWidth: width, lineJoin: .miter, miterLimit: 6))
                ctx.blendMode = .normal
            }
            for (i, points) in Self.layers.enumerated() {
                let p = path(points, closed: true)
                ctx.fill(p, with: .color(color))
                if i > 0 { cut(p, 5) }
            }
            cut(path(Self.band, closed: false), 28)
            ctx.stroke(path(Self.check, closed: false), with: .color(color), style: StrokeStyle(lineWidth: 18, lineJoin: .miter, miterLimit: 6))
        }
        .frame(width: height * Self.ink.width / Self.ink.height, height: height)
        .widgetAccentable()
        .accessibilityHidden(true)
    }
}

struct Header: View {
    let title: String
    var late = 0
    var count: Int?
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let c = Palette.of(scheme)
        HStack(spacing: 6) {
            Mark(height: 13)
            Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(c.text).lineLimit(1)
            Spacer(minLength: 4)
            if late > 0 { Text("\(late) overdue").font(.footnote.weight(.semibold)).foregroundStyle(c.late).lineLimit(1).layoutPriority(1) }
            if let count { Text("\(count)").font(.footnote.weight(.semibold)).monospacedDigit().foregroundStyle(c.soft).layoutPriority(1) }
        }
        .accessibilityElement(children: .combine)
    }
}

struct Row: View {
    let item: Snapshot.Item
    let now: Moment
    let label: String
    var ruled = true
    @Environment(\.colorScheme) private var scheme
    @ScaledMetric(relativeTo: .subheadline) private var ring: CGFloat = 18
    var body: some View {
        let c = Palette.of(scheme), done = now.ticked(item)
        HStack(spacing: 0) {
            Button(intent: TickIntent(id: item.id, due: item.due)) {
                ZStack {
                    Circle().strokeBorder(c.soft, lineWidth: 1.5).opacity(done ? 0 : 1)
                    if done {
                        Circle().fill(c.primary)
                        Image(systemName: "checkmark").font(.system(size: ring * 0.5, weight: .bold)).foregroundStyle(c.onPrimary)
                    }
                }
                .frame(width: ring, height: ring)
                .padding(.trailing, 10)
                .frame(maxHeight: .infinity)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .widgetAccentable()
            .accessibilityLabel(done ? "Reopen: \(item.title)" : "Complete: \(item.title)")
            Link(destination: Shared.url("/task/\(item.id)")) {
                HStack(spacing: 8) {
                    Text(item.title).font(.subheadline).foregroundStyle(done ? c.soft : c.text).strikethrough(done).lineLimit(1).privacySensitive()
                    Spacer(minLength: 0)
                    Text(label).font(.footnote).monospacedDigit().foregroundStyle(now.isLate(item) && !done ? c.late : c.soft).lineLimit(1).frame(maxWidth: 96, alignment: .trailing).fixedSize(horizontal: true, vertical: false)
                }
                .frame(maxHeight: .infinity)
                .overlay(alignment: .bottom) { if ruled { Rectangle().fill(c.line).frame(height: 0.5) } }
            }
        }
    }
}

struct Note: View {
    let title: String
    var more: String?
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let c = Palette.of(scheme)
        VStack(alignment: .leading, spacing: 3) {
            Text(title).font(.subheadline).foregroundStyle(c.text)
            if let more { Text(more).font(.footnote).foregroundStyle(c.soft) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
}

/// Before the app was opened once, and when the app lock hides the names.
struct Closed: View {
    let title: String
    let count: Int
    let words: String
    let late: Int
    let ready: Bool
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let c = Palette.of(scheme)
        VStack(alignment: .leading, spacing: 4) {
            Header(title: title)
            if ready {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text("\(count)").font(.system(size: 40, weight: .bold)).foregroundStyle(c.text)
                    Text(words).font(.subheadline).foregroundStyle(c.soft)
                    if late > 0 { Text("\(late) overdue").font(.subheadline.weight(.semibold)).foregroundStyle(c.late) }
                }
                Text("Open Minimalist to see your tasks").font(.footnote).foregroundStyle(c.soft)
                Spacer(minLength: 0)
            } else { Note(title: "Open Minimalist once to start") }
        }
    }
}

// MARK: Today

struct TodaySmall: View {
    let now: Moment
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let c = Palette.of(scheme)
        VStack(alignment: .leading, spacing: 0) {
            Header(title: "Today")
            if now.snap.ready {
                Spacer(minLength: 4)
                Text("\(now.dueToday)").font(.system(size: 52, weight: .bold)).foregroundStyle(c.text).minimumScaleFactor(0.6).lineLimit(1)
                Text("due today").font(.subheadline).foregroundStyle(c.soft)
                Text(now.overdue > 0 ? "\(now.overdue) overdue" : " ").font(.subheadline.weight(.semibold)).foregroundStyle(c.late)
            } else { Note(title: "Open Minimalist once to start") }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

struct TodayMedium: View {
    let now: Moment
    @ScaledMetric(relativeTo: .subheadline) private var rowHeight: CGFloat = 32
    var body: some View {
        if !now.snap.ready || !now.snap.names {
            Closed(title: "Today", count: now.dueToday, words: "due today", late: now.overdue, ready: now.snap.ready)
        } else {
            VStack(spacing: 4) {
                Header(title: "Today", late: now.overdue, count: now.dueToday > 0 ? now.dueToday : nil)
                if now.todays.isEmpty { Note(title: "Nothing due today", more: now.next.map { "Next: \($0.title), \(now.dueLabel($0, inText: true))" }) }
                else { List3(items: now.todays, now: now, rowHeight: rowHeight) { now.isLate($0) || $0.time != nil ? $0.time ?? "" : now.boardName($0) } }
            }
        }
    }
}

/// As many rows as fit, from the top.
struct List3: View {
    let items: [Snapshot.Item]
    let now: Moment
    let rowHeight: CGFloat
    let label: (Snapshot.Item) -> String
    var body: some View {
        GeometryReader { g in
            let n = max(1, min(items.count, Int(g.size.height / rowHeight + 0.15)))
            VStack(spacing: 0) {
                ForEach(Array(items.prefix(n).enumerated()), id: \.element.id) { i, t in
                    Row(item: t, now: now, label: label(t), ruled: i < n - 1).frame(height: min(rowHeight, g.size.height / CGFloat(n)))
                }
                Spacer(minLength: 0)
            }
        }
    }
}

struct TodayLarge: View {
    let now: Moment
    @ScaledMetric(relativeTo: .subheadline) private var rowHeight: CGFloat = 30
    @ScaledMetric(relativeTo: .caption) private var headHeight: CGFloat = 26
    @Environment(\.colorScheme) private var scheme

    enum Line: Identifiable {
        case head(Moment.Group), row(Snapshot.Item, Bool), empty
        var id: String { switch self { case .head(let g): "h" + g.id; case .row(let t, _): t.id; case .empty: "empty" } }
    }
    func lines(_ height: CGFloat) -> [Line] {
        var out: [Line] = [], left = height
        for g in now.groups {
            guard left >= headHeight + rowHeight else { break }
            out.append(.head(g)); left -= headHeight
            if g.items.isEmpty { out.append(.empty); left -= rowHeight; continue }
            let n = min(g.items.count, Int(left / rowHeight))
            for (i, t) in g.items.prefix(n).enumerated() { out.append(.row(t, i < n - 1)) }
            left -= CGFloat(n) * rowHeight
        }
        return out
    }
    var body: some View {
        let c = Palette.of(scheme)
        if !now.snap.ready || !now.snap.names {
            Closed(title: "Open tasks", count: now.dueToday, words: "due today", late: now.overdue, ready: now.snap.ready)
        } else {
            VStack(spacing: 0) {
                Header(title: "Open tasks", count: now.openCount)
                GeometryReader { g in
                    VStack(alignment: .leading, spacing: 0) {
                        ForEach(lines(g.size.height)) { line in
                            switch line {
                            case .head(let group):
                                Text(group.title.uppercased()).font(.caption2.weight(.bold)).kerning(0.4).foregroundStyle(group.late ? c.late : c.soft)
                                    .frame(maxWidth: .infinity, minHeight: headHeight, maxHeight: headHeight, alignment: .bottomLeading).accessibilityAddTraits(.isHeader)
                            case .row(let t, let ruled):
                                Row(item: t, now: now, label: (t.due ?? "9") < now.today ? now.dueLabel(t) : t.time ?? now.boardName(t), ruled: ruled).frame(height: rowHeight)
                            case .empty:
                                Text("Nothing due today").font(.subheadline).foregroundStyle(c.soft).frame(height: rowHeight)
                            }
                        }
                    }
                }
            }
        }
    }
}

// MARK: One board

struct BoardPage: View {
    let now: Moment
    let board: Snapshot.Board?
    @ScaledMetric(relativeTo: .subheadline) private var rowHeight: CGFloat = 32
    var body: some View {
        if let board, now.snap.ready {
            if !now.snap.names {
                Closed(title: board.name, count: now.openOn(board), words: "open", late: 0, ready: true)
            } else {
                VStack(spacing: 4) {
                    Header(title: board.name, count: now.openOn(board))
                    if now.tasksOn(board).isEmpty { Note(title: "Nothing open here") }
                    else { List3(items: now.tasksOn(board), now: now, rowHeight: rowHeight) { now.dueLabel($0) } }
                }
            }
        } else {
            VStack(alignment: .leading, spacing: 4) {
                Header(title: "One board")
                if now.snap.ready { Note(title: "This board is gone", more: "Hold the widget, then Edit Widget, to choose another") }
                else { Note(title: "Open Minimalist once to start") }
            }
        }
    }
}

// MARK: Add

struct AddSmall: View {
    let voice: Bool
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let c = Palette.of(scheme)
        VStack(spacing: 12) {
            ZStack {
                Circle().fill(c.primary)
                Image(systemName: voice ? "mic.fill" : "plus").font(.system(size: 26, weight: .semibold)).foregroundStyle(c.onPrimary)
            }
            .frame(width: 60, height: 60).widgetAccentable()
            Text(voice ? "Say a task" : "New task").font(.subheadline.weight(.semibold)).foregroundStyle(c.text)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .accessibilityElement(children: .combine)
    }
}

// MARK: Done this week

struct DoneSmall: View {
    let now: Moment
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        let c = Palette.of(scheme), week = now.week, top = max(1, week.compactMap { $0 }.max() ?? 1), today = Day.weekday(now.today)
        VStack(alignment: .leading, spacing: 0) {
            Header(title: "Done")
            if now.snap.ready {
                Spacer(minLength: 2)
                HStack(alignment: .firstTextBaseline, spacing: 5) {
                    Text("\(week.compactMap { $0 }.reduce(0, +))").font(.system(size: 36, weight: .bold)).foregroundStyle(c.text)
                    Text("this week").font(.footnote).foregroundStyle(c.soft)
                }
                Spacer(minLength: 4)
                HStack(alignment: .bottom, spacing: 5) {
                    ForEach(0..<7, id: \.self) { i in
                        VStack(spacing: 3) {
                            RoundedRectangle(cornerRadius: 2.5).fill((week[i] ?? 0) > 0 ? c.primary : c.line)
                                .frame(height: (week[i] ?? 0) > 0 ? max(5, 34 * CGFloat(week[i]!) / CGFloat(top)) : 2)
                            Text(String(Day.weekdays[i].prefix(1))).font(.system(size: 10, weight: i == today ? .bold : .regular)).foregroundStyle(i == today ? c.text : c.soft)
                        }
                        .frame(maxWidth: .infinity)
                    }
                }
                .frame(height: 50, alignment: .bottom).widgetAccentable().accessibilityHidden(true)
            } else { Note(title: "Open Minimalist once to start") }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

// MARK: Lock Screen: one colour, iOS tints it

struct LockCount: View {
    let now: Moment
    var body: some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: -2) {
                Text("\(now.dueToday)").font(.system(size: 26, weight: .bold)).minimumScaleFactor(0.6)
                Text("today").font(.system(size: 11, weight: .medium))
            }
        }
        .accessibilityElement(children: .ignore).accessibilityLabel("\(now.dueToday) due today")
    }
}
struct LockAdd: View {
    let voice: Bool
    var body: some View {
        ZStack { AccessoryWidgetBackground(); Image(systemName: voice ? "mic.fill" : "plus").font(.system(size: 26, weight: .semibold)) }
            .accessibilityElement(children: .ignore).accessibilityLabel(voice ? "Say a task" : "New task")
    }
}
struct LockNext: View {
    let now: Moment
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            if !now.snap.ready { Text("Minimalist").font(.headline); Text("Open it once to start").font(.subheadline) }
            else if !now.snap.names { Text("\(now.dueToday) due today").font(.headline); if now.overdue > 0 { Text("\(now.overdue) overdue").font(.subheadline) } }
            else if let t = now.next {
                Text(t.title).font(.headline).lineLimit(1).privacySensitive().widgetAccentable()
                Text(t.due == now.today && t.time != nil ? "Today \(t.time!)" : now.dueLabel(t)).font(.subheadline)
                let more = now.dueToday - (t.due == now.today ? 1 : 0)
                if more > 0 { Text("+\(more) more today").font(.subheadline).opacity(0.7) }
            } else { Text("Nothing due").font(.headline) }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
}
