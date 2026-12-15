import Capacitor
import SwiftUI
import UIKit
import Security

final class MushiverseBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(MushiverseCoinPlugin())
        bridge?.registerPluginInstance(MushiverseHapticsPlugin())
        bridge?.registerPluginInstance(MushiverseAuthStoragePlugin())
    }
}

@objc(MushiverseCoinPlugin)
final class MushiverseCoinPlugin: CAPPlugin, CAPBridgedPlugin, UIAdaptivePresentationControllerDelegate {
    let identifier = "MushiverseCoinPlugin"
    let jsName = "MushiverseCoins"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "openShop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "closeShop", returnType: CAPPluginReturnPromise)
    ]
    private weak var shop: UIViewController?
    private var store: MushiverseCoinStore?

    @objc func openShop(_ call: CAPPluginCall) {
        guard call.getBool("kidMode") == false else {
            call.reject("キッズモードではショップを利用できません")
            return
        }
        guard let token = call.getString("accessToken"), !token.isEmpty,
              let account = call.getString("userID"), let uuid = UUID(uuidString: account) else {
            call.reject("ログインが必要です")
            return
        }
        DispatchQueue.main.async { [weak self] in
            guard let self, let presenter = self.bridge?.viewController,
                  presenter.presentedViewController == nil else {
                call.reject("ショップを開けませんでした")
                return
            }
            let store = MushiverseCoinStore(
                creditEndpoint: URL(string: "https://jhowxtdemlsmetcwhekr.supabase.co/functions/v1/credit-apple-gacha-coins")!,
                accessToken: { token }, appAccountToken: { uuid }
            )
            self.store = store
            let content = NavigationView {
                ScrollView { MushiverseCoinShopView(store: store, purchasesEnabled: MushiverseCoinStore.purchasesEnabled) }
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            Button(MushiverseCoinShopView.localized("戻る", "Back")) { self.dismissShop() }
                        }
                    }
            }
            let controller = UIHostingController(rootView: content.navigationViewStyle(.stack))
            self.shop = controller
            controller.presentationController?.delegate = self
            presenter.present(controller, animated: true) {
                controller.presentationController?.delegate = self
                call.resolve()
            }
        }
    }

    @MainActor private func dismissShop() {
        guard store != nil else { return }
        store?.stop()
        store = nil
        let presented = shop
        shop = nil
        if let presented, presented.presentingViewController != nil {
            presented.dismiss(animated: true) { [weak self] in
                self?.notifyListeners("shopClosed", data: [:])
            }
        } else {
            notifyListeners("shopClosed", data: [:])
        }
    }

    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
        DispatchQueue.main.async { [weak self] in self?.dismissShop() }
    }

    @objc func closeShop(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            self?.dismissShop()
            call.resolve()
        }
    }
}


@objc(MushiverseHapticsPlugin)
final class MushiverseHapticsPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "MushiverseHapticsPlugin"
    let jsName = "MushiverseHaptics"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "impact", returnType: CAPPluginReturnPromise)
    ]
    private var lastImpact: TimeInterval = 0

    @objc func impact(_ call: CAPPluginCall) {
        let style: UIImpactFeedbackGenerator.FeedbackStyle
        switch call.getString("kind") {
        case "light": style = .light
        case "medium": style = .medium
        case "heavy": style = .heavy
        default: call.reject("Unknown feedback kind"); return
        }
        DispatchQueue.main.async {
            let now = ProcessInfo.processInfo.systemUptime
            if !UIAccessibility.isReduceMotionEnabled,
               !ProcessInfo.processInfo.isLowPowerModeEnabled,
               UIApplication.shared.applicationState == .active,
               now - self.lastImpact >= 0.18 {
                self.lastImpact = now
                UIImpactFeedbackGenerator(style: style).impactOccurred()
            }
            call.resolve()
        }
    }
}


// Dedicated app-local Keychain service. Never saves passwords or logs auth payloads.
@objc(MushiverseAuthStoragePlugin)
final class MushiverseAuthStoragePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "MushiverseAuthStoragePlugin"
    let jsName = "MushiverseAuthStorage"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "readSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "storeSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "forgetSession", returnType: CAPPluginReturnPromise)
    ]
    private let queue = DispatchQueue(label: "com.rikuto.mushiverse.auth-storage")
    private let service = "com.rikuto.mushiverse.supabase-session-v1"
    private let allowed = Set(["sb-jhowxtdemlsmetcwhekr-auth-token",
                               "sb-jhowxtdemlsmetcwhekr-auth-token-code-verifier",
                               "sb-jhowxtdemlsmetcwhekr-auth-token-user"])
    private enum StorageError: Error { case keychain, invalid }
    private var prepared = false

    private func query(_ key: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: service, kSecAttrAccount as String: key,
         kSecAttrSynchronizable as String: false]
    }
    private func prepareInstall() throws {
        guard !prepared else { return }
        // Keychain can survive uninstall. An app-container marker distinguishes a
        // fresh installation from an update and prevents old accounts resurfacing.
        let directory = try FileManager.default.url(for: .applicationSupportDirectory,
            in: .userDomainMask, appropriateFor: nil, create: true)
        let marker = directory.appendingPathComponent("mushiverse-auth-install-v1")
        if !FileManager.default.fileExists(atPath: marker.path) {
            let status = SecItemDelete([kSecClass as String: kSecClassGenericPassword,
                kSecAttrService as String: service, kSecAttrSynchronizable as String: false] as CFDictionary)
            guard status == errSecSuccess || status == errSecItemNotFound else { throw StorageError.keychain }
            try Data([1]).write(to: marker, options: .atomic)
        }
        prepared = true
    }
    private func write(_ data: Data, key: String) throws {
        let base = query(key)
        let status = SecItemUpdate(base as CFDictionary,
            [kSecValueData as String: data] as CFDictionary)
        if status == errSecSuccess { return }
        guard status == errSecItemNotFound else { throw StorageError.keychain }
        var item = base
        item[kSecValueData as String] = data
        item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        guard SecItemAdd(item as CFDictionary, nil) == errSecSuccess else { throw StorageError.keychain }
    }
    private func perform(_ call: CAPPluginCall, operation: @escaping (String) throws -> [String: Any]) {
        guard let key = call.getString("key"), allowed.contains(key) else {
            call.reject("Invalid auth storage key"); return
        }
        queue.async { [weak self] in
            guard let self else { call.reject("Auth storage unavailable"); return }
            do {
                try self.prepareInstall()
                call.resolve(try operation(key))
            } catch {
                call.reject("Auth storage unavailable")
            }
        }
    }
    @objc func readSession(_ call: CAPPluginCall) {
        perform(call) { key in
            var request = self.query(key)
            request[kSecReturnData as String] = true
            request[kSecMatchLimit as String] = kSecMatchLimitOne
            var output: CFTypeRef?
            let status = SecItemCopyMatching(request as CFDictionary, &output)
            if status == errSecItemNotFound { return ["state": "missing"] }
            guard status == errSecSuccess, let data = output as? Data,
                  let flag = data.first else { throw StorageError.keychain }
            if flag == 0 && data.count == 1 { return ["state": "forgotten"] }
            guard flag == 1, let value = String(data: Data(data.dropFirst()), encoding: .utf8) else { throw StorageError.invalid }
            return ["state": "value", "value": value]
        }
    }
    @objc func storeSession(_ call: CAPPluginCall) {
        guard let value = call.getString("value"), value.utf8.count <= 524288 else {
            call.reject("Invalid auth storage value"); return
        }
        perform(call) { key in
            var record = Data([1])
            record.append(Data(value.utf8))
            try self.write(record, key: key)
            return [:]
        }
    }
    @objc func forgetSession(_ call: CAPPluginCall) {
        perform(call) { key in
            // Replace the credential atomically with a tombstone, not a recoverable backup.
            try self.write(Data([0]), key: key)
            return [:]
        }
    }
}
