import Foundation
import Capacitor
import Security

/// Stack'd's protected storage on the iPhone (PRD 1.7.0 decision 144),
/// reached from src/secure.js as Capacitor.Plugins.SecureStorage:
///   get({ key }) -> { value: String | null }
///   set({ key, value }) -> {}
///   remove({ key }) -> {}
/// It holds one thing: the account's session token ("stackd-session"). The
/// app lock's PIN check went with the PIN (decision 154).
///
/// Each value is a generic-password item under one service name, readable
/// only by this app (the Keychain is per app), only after the phone has been
/// unlocked once since it started, and only on this device: "ThisDeviceOnly"
/// keeps it out of backups restored to another phone, and
/// kSecAttrSynchronizable = false keeps it out of iCloud Keychain.
/// Nothing here logs a value or sends it anywhere.
@objc(SecureStoragePlugin)
public class SecureStoragePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SecureStoragePlugin"
    public let jsName = "SecureStorage"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise)
    ]

    private let service = "com.eugeniocalva.stackd.secure"
    /// Values are a token or a small JSON object; anything bigger is a mistake.
    private let maxValueBytes = 16 * 1024

    /// Keys are the app's own fixed names: short, plain characters only.
    private func key(_ call: CAPPluginCall) -> String? {
        guard let k = call.getString("key"), !k.isEmpty, k.count <= 64,
              k.range(of: "^[A-Za-z0-9._-]+$", options: .regularExpression) != nil else {
            call.reject("A key is needed: up to 64 letters, digits, dots, dashes or underscores.")
            return nil
        }
        return k
    }

    private func query(_ key: String) -> [String: Any] {
        return [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: key,
            kSecAttrSynchronizable as String: kCFBooleanFalse as Any
        ]
    }

    @objc func get(_ call: CAPPluginCall) {
        guard let k = key(call) else { return }
        var q = query(k)
        q[kSecReturnData as String] = kCFBooleanTrue
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: AnyObject?
        let status = SecItemCopyMatching(q as CFDictionary, &out)
        if status == errSecItemNotFound {
            call.resolve(["value": NSNull()])
            return
        }
        guard status == errSecSuccess, let data = out as? Data, let value = String(data: data, encoding: .utf8) else {
            call.reject("The Keychain could not be read (\(status)).")
            return
        }
        call.resolve(["value": value])
    }

    @objc func set(_ call: CAPPluginCall) {
        guard let k = key(call) else { return }
        guard let value = call.getString("value"), let data = value.data(using: .utf8), data.count <= maxValueBytes else {
            call.reject("A text value of at most 16 KB is needed.")
            return
        }
        let q = query(k)
        let change: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        ]
        var status = SecItemUpdate(q as CFDictionary, change as CFDictionary)
        if status == errSecItemNotFound {
            var add = q
            add.merge(change) { _, new in new }
            status = SecItemAdd(add as CFDictionary, nil)
        }
        guard status == errSecSuccess else {
            call.reject("The Keychain could not be written (\(status)).")
            return
        }
        call.resolve()
    }

    @objc func remove(_ call: CAPPluginCall) {
        guard let k = key(call) else { return }
        let status = SecItemDelete(query(k) as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else {
            call.reject("The Keychain could not be cleared (\(status)).")
            return
        }
        call.resolve()
    }
}
