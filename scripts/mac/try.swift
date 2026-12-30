// Starts the built Mac app and uses it as a person would, on GitHub's Mac
// (PRD 1.7.0 §18, phase I2):
//   swift scripts/mac/try.swift "OUT/Stack'd Minimalist.app" PICTURES_DIR
//
// It reads the screen and presses buttons through macOS's accessibility, so
// what is tried is the real app, in its sandbox, with nothing added to it.
// It cannot try Touch ID, a real microphone or the store: the owner does (I3).
import AppKit
import ApplicationServices

setvbuf(stdout, nil, _IONBF, 0)
let bundle = Bundle(path: CommandLine.arguments[1])!, pictures = CommandLine.arguments[2]
let program = bundle.executableURL!.lastPathComponent
var failed = 0

@discardableResult func check(_ good: Bool, _ what: String) -> Bool {
    print((good ? "ok    " : "FAIL  ") + what)
    if !good { failed += 1 }
    return good
}
@discardableResult func run(_ tool: String, _ args: String...) -> String {
    let p = Process(), pipe = Pipe()
    p.executableURL = URL(fileURLWithPath: tool); p.arguments = args; p.standardOutput = pipe; p.standardError = pipe
    do { try p.run() } catch { return "\(error)" }
    let said = pipe.fileHandleForReading.readDataToEndOfFile(); p.waitUntilExit()
    return String(decoding: said, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
}
func until(_ seconds: Double, _ good: () -> Bool) -> Bool {
    let end = Date().addingTimeInterval(seconds)
    repeat { if good() { return true }; usleep(250_000) } while Date() < end
    return false
}
func picture(_ name: String) { usleep(700_000); let said = run("/usr/sbin/screencapture", "-x", "\(pictures)/\(name).png"); if !said.isEmpty { print("picture \(name): \(said)") } }
func press(key: String, using: String = "") { let said = run("/usr/bin/osascript", "-e", "tell application \"System Events\" to \(key)\(using.isEmpty ? "" : " using \(using) down")"); if !said.isEmpty { print("key \(key): \(said)") } }

// ── the app's window, read through accessibility ──
func pid() -> pid_t? { pid_t(run("/usr/bin/pgrep", "-x", program).split(separator: "\n").first ?? "") }
func root() -> AXUIElement? { guard let id = pid() else { return nil }; let e = AXUIElementCreateApplication(id); AXUIElementSetMessagingTimeout(e, 5); return e }
func attr(_ e: AXUIElement, _ name: String) -> CFTypeRef? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, name as CFString, &v) == .success ? v : nil }
func kids(_ e: AXUIElement, _ name: String = "AXChildren") -> [AXUIElement] { (attr(e, name) as? [AXUIElement]) ?? [] }
func role(_ e: AXUIElement) -> String { (attr(e, "AXRole") as? String) ?? "" }
func words(_ e: AXUIElement) -> [String] { ["AXTitle", "AXDescription", "AXValue"].compactMap { attr(e, $0) as? String }.filter { !$0.isEmpty } }
func windows() -> [AXUIElement] { root().map { kids($0, "AXWindows") } ?? [] }
func first(_ e: AXUIElement, _ depth: Int = 0, _ good: (AXUIElement) -> Bool) -> AXUIElement? {
    if good(e) { return e }
    if depth > 60 { return nil }
    for k in kids(e) { if let found = first(k, depth + 1, good) { return found } }
    return nil
}
func reads(_ text: String) -> Bool { windows().contains { first($0) { words($0).contains { $0.localizedCaseInsensitiveContains(text) } } != nil } }
let pressable = ["AXButton", "AXLink", "AXCheckBox", "AXRadioButton", "AXMenuButton", "AXPopUpButton"]   // a button that stays pressed counts as a check box
func button(_ name: String) -> AXUIElement? {
    for w in windows() { if let b = first(w, 0, { pressable.contains(role($0)) && words($0).contains { $0.hasPrefix(name) } }) { return b } }
    return nil
}
@discardableResult func click(_ name: String, _ seconds: Double = 8) -> Bool {
    var b: AXUIElement?
    guard until(seconds, { b = button(name); return b != nil }) else { check(false, "a button “\(name)” is there"); return false }
    AXUIElementPerformAction(b!, "AXPress" as CFString); usleep(500_000)
    return true
}
/// Everything the window says, for finding out why a step failed.
func everything() -> String { var all: [String] = []; for w in windows() { _ = first(w) { let t = words($0); if !t.isEmpty { all.append("\(role($0)): \(t.joined(separator: " / ").prefix(90))") }; return false } }; return all.joined(separator: "\n") }
func open() { run("/usr/bin/open", bundle.bundlePath) }

print("accessibility allowed: \(AXIsProcessTrusted()), macOS \(ProcessInfo.processInfo.operatingSystemVersionString)")

// ── 1. it starts ──
open()
guard check(until(20) { pid() != nil }, "the app starts"), check(until(20) { !windows().isEmpty }, "its window opens") else { picture("0-no-window"); exit(1) }
if !check(until(20) { reads("Get started") }, "the page is drawn: “Get started”") { print(everything()) }
if let w = windows().first, let screen = NSScreen.main {
    var at = CGPoint.zero, size = CGSize.zero
    if let v = attr(w, "AXPosition") { AXValueGetValue(v as! AXValue, .cgPoint, &at) }
    if let v = attr(w, "AXSize") { AXValueGetValue(v as! AXValue, .cgSize, &size) }
    check(at.x >= 0 && at.x + size.width <= screen.frame.width && at.y + size.height <= screen.frame.height, "the whole window is on the screen: \(size) at \(at) of \(screen.frame.size)")
}
picture("1-first-start")
click("Get started")
check(until(8) { reads("All open tasks") }, "the wide layout opens on All open tasks")
picture("2-all-open-tasks")
click("Work"); check(until(6) { button("Kanban") != nil }, "a board opens when a screen reader presses it")
click("Kanban", 3); picture("3-board")

// ── 2. Cmd+K ──
press(key: "keystroke \"k\"", using: "command")
check(until(6) { reads("This Mac can’t listen") }, "Cmd+K opens Say or type, and it says Mac")
picture("4-say-or-type")
press(key: "key code 53"); usleep(600_000)

// ── 3. the lock knows what this Mac has ──
click("Settings")
let named = until(8) { reads("your Mac’s password") || reads("Touch ID") }
check(named, "App lock offers the Mac's password, or Touch ID")
picture("5-settings")

// ── 4. a backup through the Mac's Save window, and onto the disk ──
click("Backup"); click("Back up now")
func sheet() -> AXUIElement? { windows().compactMap { first($0) { role($0) == "AXSheet" } }.first }
if check(until(10) { sheet() != nil }, "the Mac's Save window opens, on the app's own window") {
    var name = ""
    _ = until(6) { if let s = sheet(), let f = first(s, 0, { role($0) == "AXTextField" }) { name = (attr(f, "AXValue") as? String) ?? "" }; return !name.isEmpty }
    print("      proposed name: \(name)")
    picture("6-save-window")
    if let s = sheet(), let b = first(s, 0, { role($0) == "AXButton" && words($0).contains("Save") }) { AXUIElementPerformAction(b, "AXPress" as CFString) } else { press(key: "key code 36") }
    check(until(10) { sheet() == nil }, "Save closes it")
    let stem = name.replacingOccurrences(of: ".json", with: "")
    let found = run("/usr/bin/find", NSHomeDirectory(), "-name", "\(stem.isEmpty ? "nothing" : stem)*", "-not", "-path", "*/Caches/*").split(separator: "\n").map(String.init).filter { $0.hasPrefix("/") && !$0.contains("Operation not permitted") }
    let whole = found.contains { (try? JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: $0)))) != nil }
    print("      on the disk: \(found)")
    check(whole, "the file is on the disk and is a whole backup")
    check(!reads("could not be written") && !reads("cannot save files"), "the app says nothing went wrong")
    picture("7-saved")
} else { print(everything()); picture("6-no-save-window") }

// ── 5. the window and the Dock ──
func closes(_ what: String) { press(key: "keystroke \"w\"", using: "command"); check(until(6) { windows().isEmpty } && pid() != nil, what) }
closes("Cmd+W closes the window and the app stays")
open(); check(until(8) { !windows().isEmpty }, "opening it again, as a click in the Dock does, brings the window back")
check(reads("Settings"), "with its page as it was")
closes("closed once more")
if let bar = root().flatMap({ attr($0, "AXMenuBar") }), let item = first(bar as! AXUIElement, 0, { role($0) == "AXMenuItem" && words($0).contains("Main Window") }) {
    AXUIElementPerformAction(item, "AXPress" as CFString)
    check(until(8) { !windows().isEmpty }, "Window > Main Window brings it back")
} else { check(false, "Window > Main Window is in the menu"); open() }
_ = until(5) { !windows().isEmpty }
if let w = windows().first {
    AXUIElementSetAttributeValue(w, "AXFullScreen" as CFString, kCFBooleanTrue); sleep(3); picture("8-full-screen")
    check((attr(w, "AXFullScreen") as? Bool) == true, "full screen")
    press(key: "keystroke \"w\"", using: "command")
    check(until(8) { windows().isEmpty }, "closed from full screen"); sleep(1); picture("9-after-full-screen")
    open(); check(until(8) { !windows().isEmpty }, "and back"); check((windows().first.flatMap { attr($0, "AXFullScreen") } as? Bool) != true, "not in full screen any more")
}

// ── 6. what it keeps ──
press(key: "keystroke \"q\"", using: "command")
check(until(10) { pid() == nil }, "Cmd+Q quits")
open()
check(until(20) { reads("All open tasks") }, "started again, it still has its boards")
check(!reads("Get started"), "and does not begin from nothing")

// ── 7. the microphone: last, because macOS's question stays on the screen ──
click("Meetings"); click("New meeting")
check(until(8) { button("Record") != nil }, "a meeting can be recorded: the page may use the microphone")
if button("Record") == nil { print(everything()) }
picture("10-meeting")
click("Record")
check(until(6) { reads("everyone present knows") }, "the app first asks about the people in the room")
press(key: "key code 36"); sleep(3); picture("11-microphone")   // Return: its own Record button has the focus
// macOS's question belongs to another program; this Mac may have no microphone at all, so what follows is only told
let asks = run("/usr/bin/osascript", "-e", "tell application \"System Events\" to tell (first process whose name is \"UserNotificationCenter\") to get value of static texts of window 1")
print("      macOS says: \(asks)")
run("/usr/bin/osascript", "-e", "tell application \"System Events\" to tell (first process whose name is \"UserNotificationCenter\") to click button \"Allow\" of window 1")
sleep(4); picture("12-after-allow")
print("      then: \(reads("Keep this window open and the Mac awake") || button("Stop") != nil ? "recording" : reads("Microphone access") ? "refused" : "no recording")")
if button("Stop") == nil { print(everything()) }

run("/usr/bin/pkill", "-x", program)
print(failed == 0 ? "everything tried works" : "\(failed) failed")
exit(failed == 0 ? 0 : 1)
