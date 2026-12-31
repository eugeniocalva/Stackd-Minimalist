import AppIntents
import WidgetKit

/// A circle tapped in a widget (iOS 17). It is saved here at once; the app
/// finishes the task, and syncs it, when it next opens (PRD decision 195).
struct TickIntent: AppIntent {
    static var title: LocalizedStringResource = "Complete a task"
    static var isDiscoverable = false        // for the widgets only, not in Shortcuts

    @Parameter(title: "Task") var id: String
    @Parameter(title: "Due") var due: String?
    init() {}
    init(id: String, due: String?) { self.id = id; self.due = due }

    func perform() async throws -> some IntentResult {
        Storage.toggle(id: id, due: due)
        WidgetCenter.shared.reloadAllTimelines()   // the other widgets too
        return .result()
    }
}
