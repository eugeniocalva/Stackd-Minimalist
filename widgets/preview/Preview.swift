import SwiftUI
import WidgetKit

/* Draws the widgets into pictures, in the iPhone simulator on GitHub's Mac
   ("widget pictures" in .github/workflows/ios-testflight.yml): the widgets'
   own views, with made-up tasks written by the app's own code
   (scripts/ios/widget-sample.mjs). Never part of the app. */

@main
struct Preview: App {
    var body: some Scene { WindowGroup { Color.white.task { await draw(); exit(0) } } }
}

let sizes: [String: CGSize] = [
    "small": CGSize(width: 170, height: 170), "medium": CGSize(width: 364, height: 170), "large": CGSize(width: 364, height: 382),
    "circle": CGSize(width: 76, height: 76), "bar": CGSize(width: 172, height: 76)
]

@MainActor func draw() async {
    let out = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    let data = try! Data(contentsOf: Bundle.main.url(forResource: "sample", withExtension: "json")!)
    struct Sample: Codable { let now: Double; let full, hidden, quiet: Snapshot }
    let s = try! JSONDecoder().decode(Sample.self, from: data)
    let at = Date(timeIntervalSince1970: s.now / 1000)
    let full = Moment(date: at, snap: s.full), hidden = Moment(date: at, snap: s.hidden), quiet = Moment(date: at, snap: s.quiet)
    let second = full.todays[1]
    let ticked = Moment(date: at, snap: s.full, ticks: [second.id: Tick(at: at, due: second.due)])
    let new = Moment(date: at, snap: .none)
    let shopping = s.full.boards.first { $0.name == "Shopping" }

    func save<V: View>(_ name: String, _ size: String, lock: Bool = false, _ view: V) {
        let box = sizes[size]!
        for scheme in lock ? [ColorScheme.dark] : [.light, .dark] {
            let page = view
                .padding(lock ? 0 : 16)
                .frame(width: box.width, height: box.height)
                .background(lock ? Color.clear : Palette.of(scheme).surface)
                .clipShape(RoundedRectangle(cornerRadius: lock ? 0 : 24, style: .continuous))
                .foregroundStyle(lock ? Color.white : Color.primary)
                .environment(\.colorScheme, scheme)
            let r = ImageRenderer(content: page)
            r.scale = 3
            guard let png = r.uiImage?.pngData() else { print("no picture: \(name)"); continue }
            try! png.write(to: out.appendingPathComponent("\(name)-\(scheme == .dark ? "dark" : "light").png"))
        }
        print("drawn: \(name)")
    }
    save("today-small", "small", TodaySmall(now: full))
    save("today-medium", "medium", TodayMedium(now: full))
    save("today-medium-ticked", "medium", TodayMedium(now: ticked))
    save("today-medium-hidden", "medium", TodayMedium(now: hidden))
    save("today-medium-quiet", "medium", TodayMedium(now: quiet))
    save("today-medium-new", "medium", TodayMedium(now: new))
    save("today-large", "large", TodayLarge(now: full))
    save("board-medium", "medium", BoardPage(now: full, board: shopping))
    save("board-large", "large", BoardPage(now: full, board: s.full.boards.first))
    save("board-gone", "medium", BoardPage(now: full, board: nil))
    save("add-task", "small", AddSmall(voice: false))
    save("add-voice", "small", AddSmall(voice: true))
    save("done-small", "small", DoneSmall(now: full))
    save("lock-count", "circle", lock: true, LockCount(now: full))
    save("lock-add", "circle", lock: true, LockAdd(voice: false))
    save("lock-next", "bar", lock: true, LockNext(now: full))
    save("lock-next-hidden", "bar", lock: true, LockNext(now: hidden))
    print("all drawn")
}
