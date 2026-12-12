import Capacitor
import SwiftUI
import UIKit

final class MushiverseBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(MushiverseCoinPlugin())
        bridge?.registerPluginInstance(MushiverseHapticsPlugin())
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
