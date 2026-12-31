import Foundation
import Capacitor
import WidgetKit

/// Stack'd's side of the iPhone widgets (PRD 1.7.0 decisions 191 and 195),
/// reached from src/widgets.js as Capacitor.Plugins.Widgets:
///   write({ json })      what the widgets show, into the App Group; then iOS redraws them
///   ticks() -> { ticks: [{ id, at, due? }] }   circles tapped in a widget
///   clear({ ids })       the ticks the app has taken in
///   opened() -> { path? }  what a tap on a widget opened the app with, once
///   event "open" { path }  the same, while the app is running
/// The names of the file, the keys and the address are the widgets' own:
/// widgets/ios/Model.swift; scripts/check-widgets.mjs keeps the two equal.
/// Nothing leaves the phone, and nothing is logged.
@objc(WidgetsPlugin)
public class WidgetsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetsPlugin"
    public let jsName = "Widgets"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "write", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ticks", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "opened", returnType: CAPPluginReturnPromise)
    ]

    static let group = "group.com.eugeniocalva.stackd"
    static let file = "widgets.json"
    static let tickPrefix = "tick."
    static let scheme = "stackd-widget"

    private var path: String?          // waiting for opened()
    private var asked = false

    override public func load() {
        // a cold start posts this too, once the first screen is up (CAPSceneDelegateProxy)
        NotificationCenter.default.addObserver(self, selector: #selector(openedURL(_:)), name: .capacitorOpenURL, object: nil)
    }

    /// "stackd-widget://app/task/abc" -> "/task/abc"; nil for any other address.
    static func path(of url: URL?) -> String? {
        guard let url = url, url.scheme == scheme else { return nil }
        return url.path.isEmpty ? "/" : url.path
    }

    @objc private func openedURL(_ note: Notification) {
        guard let object = note.object as? [String: Any], let path = Self.path(of: object["url"] as? URL) else { return }
        if asked { notifyListeners("open", data: ["path": path]) } else { self.path = path }
    }

    @objc func opened(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.asked = true
            let path = self.path
            self.path = nil
            call.resolve(path.map { ["path": $0] } ?? [:])
        }
    }

    @objc func write(_ call: CAPPluginCall) {
        guard let json = call.getString("json"), let data = json.data(using: .utf8) else { call.reject("nothing to write"); return }
        guard let folder = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Self.group) else {
            call.reject("the App Group is missing"); return
        }
        do {
            try data.write(to: folder.appendingPathComponent(Self.file), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            WidgetCenter.shared.reloadAllTimelines()
            call.resolve()
        } catch { call.reject("could not write for the widgets") }
    }

    /// One key per task, so the widgets and the app never write over each other.
    @objc func ticks(_ call: CAPPluginCall) {
        let all = UserDefaults(suiteName: Self.group)?.dictionaryRepresentation() ?? [:]
        let ticks: [[String: Any]] = all.compactMap { key, value in
            guard key.hasPrefix(Self.tickPrefix), let tick = value as? [String: Any], let at = tick["at"] as? Double else { return nil }
            var out: [String: Any] = ["id": String(key.dropFirst(Self.tickPrefix.count)), "at": at]
            if let due = tick["due"] as? String { out["due"] = due }
            return out
        }
        call.resolve(["ticks": ticks])
    }

    @objc func clear(_ call: CAPPluginCall) {
        let store = UserDefaults(suiteName: Self.group)
        for id in call.getArray("ids", String.self) ?? [] { store?.removeObject(forKey: Self.tickPrefix + id) }
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }
}
