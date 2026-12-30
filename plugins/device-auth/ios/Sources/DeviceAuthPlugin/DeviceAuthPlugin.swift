import Foundation
import Capacitor
import LocalAuthentication

/// Stack'd's app lock on the iPhone (PRD 1.7.0 decision 155), reached from
/// src/deviceauth.js as Capacitor.Plugins.DeviceAuth:
///   status() -> { ready: Bool, kind: "face" | "touch" | "passcode" }
///   ask({ reason }) -> { result: "ok" | "cancelled" | "unavailable" }
/// "deviceOwnerAuthentication" is Face ID or Touch ID with the phone's own
/// passcode as the way round it, so a phone that cannot read a face still
/// opens. iOS answers only yes or no; nothing here stores or logs anything.
@objc(DeviceAuthPlugin)
public class DeviceAuthPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DeviceAuthPlugin"
    public let jsName = "DeviceAuth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ask", returnType: CAPPluginReturnPromise)
    ]

    @objc func status(_ call: CAPPluginCall) {
        let context = LAContext()
        let ready = context.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
        // biometryType is known only after asking about biometrics
        var kind = "passcode"
        if context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil) {
            switch context.biometryType {
            case .faceID: kind = "face"
            case .touchID: kind = "touch"
            default: kind = "passcode"
            }
        }
        call.resolve(["ready": ready, "kind": kind])
    }

    @objc func ask(_ call: CAPPluginCall) {
        let given = call.getString("reason") ?? ""
        let reason = given.isEmpty ? "Unlock Minimalist" : given   // iOS refuses an empty one
        let context = LAContext()
        var problem: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &problem) else {
            // only a phone without a passcode opens unasked (taking the passcode off asks for it)
            let none = problem?.code == LAError.passcodeNotSet.rawValue
            call.resolve(["result": none ? "unavailable" : "cancelled"])
            return
        }
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { ok, _ in
            DispatchQueue.main.async { call.resolve(["result": ok ? "ok" : "cancelled"]) }
        }
    }
}
