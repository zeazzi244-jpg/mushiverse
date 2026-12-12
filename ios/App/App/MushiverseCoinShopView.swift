import SwiftUI
import StoreKit
import UIKit

struct MushiverseCoinShopView: View {
    @ObservedObject var store: MushiverseCoinStore
    let purchasesEnabled: Bool
    private let forest = Color(red: 0.07, green: 0.17, blue: 0.13)
    private let gold = Color(red: 0.98, green: 0.84, blue: 0.49)

    // English keys share the same translations for buttons and purchase statuses.
    private static let shopTranslations: [String: [String]] = [
        "MUSHIVERSE Shop": ["무시버스 상점", "MUSHIVERSE 商店", "MUSHIVERSE 商店", "Tienda MUSHIVERSE", "Boutique MUSHIVERSE", "MUSHIVERSE-Shop"],
        "Sandbox test purchases do not affect your regular coin balance.": ["샌드박스 테스트 구매는 일반 코인 잔액에 반영되지 않습니다.", "沙盒测试购买不会影响正常金币余额。", "沙盒測試購買不會影響一般金幣餘額。", "Las compras de prueba no afectan a tu saldo normal.", "Les achats de test ne modifient pas votre solde habituel.", "Testkäufe verändern dein reguläres Münzguthaben nicht."],
        "Purchases are not available yet.": ["아직 구매할 수 없습니다.", "暂未开放购买。", "尚未開放購買。", "Compras aún no disponibles.", "Achats bientôt disponibles.", "Käufe sind noch nicht verfügbar."],
        "Prices are provided by Apple.": ["가격은 Apple에서 제공합니다.", "价格由 Apple 提供。", "價格由 Apple 提供。", "Precios proporcionados por Apple.", "Prix fournis par Apple.", "Preise von Apple."],
        "Gacha Coins": ["뽑기 코인", "抽卡金币", "抽卡金幣", "Monedas de gacha", "Pièces de tirage", "Gacha-Münzen"],
        "Reload Apple products": ["Apple 상품 새로고침", "重新加载 Apple 商品", "重新載入 Apple 商品", "Recargar productos de Apple", "Recharger les produits Apple", "Apple-Produkte neu laden"],
        "Check unfinished purchases": ["미완료 구매 확인", "检查未完成的购买", "檢查未完成的購買", "Revisar compras pendientes", "Vérifier les achats en attente", "Offene Käufe prüfen"],
        "Test purchase": ["테스트 구매", "测试购买", "測試購買", "Compra de prueba", "Achat de test", "Testkauf"],
        "Buy": ["구매", "购买", "購買", "Comprar", "Acheter", "Kaufen"],
        "Coming soon": ["판매 준비 중", "即将开放", "即將開放", "Próximamente", "Bientôt disponible", "Demnächst"],
        "Back": ["뒤로", "返回", "返回", "Volver", "Retour", "Zurück"],
        "Close": ["닫기", "关闭", "關閉", "Cerrar", "Fermer", "Schließen"],
        "coins": ["코인", "金币", "金幣", "monedas", "pièces", "Münzen"],
        "Checking unfinished purchases…": ["미완료 구매 확인 중…", "正在检查未完成的购买…", "正在檢查未完成的購買…", "Revisando compras pendientes…", "Vérification des achats en attente…", "Offene Käufe werden geprüft…"],
        "No purchases to retry on this device. If coins are missing, check your Apple purchase history instead of buying again.": ["이 기기에서 다시 처리할 구매가 없습니다. 코인이 반영되지 않았다면 다시 구매하지 말고 Apple 구매 내역을 확인하세요.", "此设备没有可重试的购买。如果金币未到账，请检查 Apple 购买记录，不要重复购买。", "這部裝置沒有可重試的購買。如果金幣未入帳，請查看 Apple 購買記錄，不要重複購買。", "No hay compras que volver a procesar en este dispositivo. Si faltan monedas, consulta el historial de compras de Apple en vez de volver a comprar.", "Aucun achat à retraiter sur cet appareil. S’il manque des pièces, consulte ton historique d’achats Apple au lieu de racheter.", "Keine Käufe auf diesem Gerät zur erneuten Verarbeitung. Wenn Münzen fehlen, prüfe deinen Apple-Kaufverlauf, statt erneut zu kaufen."],
        "Loading Apple products…": ["Apple 상품을 불러오는 중…", "正在加载 Apple 商品…", "正在載入 Apple 商品…", "Cargando los productos de Apple…", "Chargement des produits Apple…", "Apple-Produkte werden geladen…"],
        "No coin packs are available in your Apple Account’s App Store region. You can still use the free gacha.": ["Apple 계정의 App Store 지역에서는 구매할 수 있는 코인 상품이 없습니다. 무료 뽑기는 계속 이용할 수 있습니다.", "你的 Apple 账户所在的 App Store 地区暂无可购买的金币包。你仍可使用免费抽卡。", "你的 Apple 帳號所在的 App Store 地區暫無可購買的金幣包。你仍可使用免費抽卡。", "No hay paquetes de monedas disponibles en la región de App Store de tu cuenta de Apple. Puedes seguir usando el gacha gratis.", "Aucun lot de pièces n’est disponible dans la région App Store de votre compte Apple. Le tirage gratuit reste accessible.", "In der App-Store-Region deines Apple Accounts sind keine Münzpakete verfügbar. Das kostenlose Gacha bleibt verfügbar."],
        "Apple prices are available. Purchases remain disabled until production safety checks are complete.": ["Apple 가격을 확인했습니다. 본 서비스 안전 확인이 끝날 때까지 구매할 수 없습니다.", "已获取 Apple 价格。正式环境安全检查完成前无法购买。", "已取得 Apple 價格。正式環境安全檢查完成前無法購買。", "Precios disponibles. Las compras siguen desactivadas hasta completar las comprobaciones de seguridad.", "Prix disponibles. Les achats restent désactivés jusqu’à la fin des vérifications de sécurité.", "Preise verfügbar. Käufe bleiben bis zum Abschluss der Sicherheitsprüfung deaktiviert."],
        "In-app purchases are disabled on this device.": ["이 기기에서 앱 내 구매가 제한되었습니다.", "此设备禁止应用内购买。", "此裝置已停用 App 內購買。", "Las compras integradas están desactivadas en este dispositivo.", "Les achats intégrés sont désactivés sur cet appareil.", "In-App-Käufe sind auf diesem Gerät deaktiviert."],
        "Could not load product information.": ["상품 정보를 불러오지 못했습니다.", "无法加载商品信息。", "無法載入商品資訊。", "No se pudo cargar la información del producto.", "Impossible de charger les informations produit.", "Produktinformationen konnten nicht geladen werden."],
        "Purchase canceled. Check the purchase status before trying again.": ["구매를 취소했습니다. 다시 시도하기 전에 구매 상태를 확인하세요.", "购买已取消。重试前请确认购买状态。", "購買已取消。重試前請確認購買狀態。", "Compra cancelada. Comprueba su estado antes de volver a intentarlo.", "Achat annulé. Vérifiez son état avant de réessayer.", "Kauf abgebrochen. Prüfe den Kaufstatus, bevor du es erneut versuchst."],
        "Waiting for purchase approval.": ["구매 승인을 기다리는 중입니다.", "正在等待购买批准。", "正在等待購買批准。", "Esperando la aprobación de la compra.", "En attente d’approbation de l’achat.", "Warte auf Kaufgenehmigung."],
        "Could not confirm the purchase result.": ["구매 결과를 확인하지 못했습니다.", "无法确认购买结果。", "無法確認購買結果。", "No se pudo confirmar el resultado de la compra.", "Impossible de confirmer le résultat de l’achat.", "Das Kaufergebnis konnte nicht bestätigt werden."],
        "Could not complete the purchase.": ["구매를 완료하지 못했습니다.", "无法完成购买。", "無法完成購買。", "No se pudo completar la compra.", "Impossible de terminer l’achat.", "Der Kauf konnte nicht abgeschlossen werden."],
        "Apple purchase verification failed.": ["Apple 구매 확인에 실패했습니다.", "Apple 购买验证失败。", "Apple 購買驗證失敗。", "Error al verificar la compra de Apple.", "La vérification de l’achat Apple a échoué.", "Apple-Kaufprüfung fehlgeschlagen."],
        "Apple completed the test purchase, but server verification failed. Check unfinished purchases instead of buying again.": ["테스트 구매는 완료됐지만 서버 확인에 실패했습니다. 다시 구매하지 말고 미완료 구매를 확인하세요.", "测试购买已完成，但服务器验证失败。请检查未完成的购买，勿重复购买。", "測試購買已完成，但伺服器驗證失敗。請檢查未完成的購買，勿重複購買。", "La compra de prueba se completó, pero falló la verificación. Revisa las compras pendientes sin volver a comprar.", "L’achat de test a réussi, mais la vérification a échoué. Vérifiez les achats en attente sans racheter.", "Testkauf abgeschlossen, aber Serverprüfung fehlgeschlagen. Prüfe offene Käufe und kaufe nicht erneut."],
        "Sandbox signature verified. Test balance credit is not available yet.": ["샌드박스 서명 확인 완료. 테스트 잔액 지급은 아직 준비 중입니다.", "沙盒签名已验证，测试余额入账尚未开放。", "沙盒簽名已驗證，測試餘額入帳尚未開放。", "Firma de prueba verificada. El abono de prueba aún no está disponible.", "Signature de test vérifiée. Le crédit de test n’est pas encore disponible.", "Testsignatur geprüft. Testguthaben ist noch nicht verfügbar."],
        "Sandbox transaction verified. 100 coins credited to the test balance.": ["샌드박스 거래 확인 완료. 테스트 잔액에 100코인이 반영되었습니다.", "沙盒交易已验证，测试余额已增加100金币。", "沙盒交易已驗證，測試餘額已增加100金幣。", "Transacción de prueba verificada. 100 monedas abonadas al saldo de prueba.", "Transaction de test vérifiée. 100 pièces créditées au solde de test.", "Testtransaktion geprüft. 100 Münzen wurden dem Testguthaben gutgeschrieben."],
        "After a partial refund, {coins} coins from this purchase were credited.": ["부분 환불 후 이 구매에서 코인 {coins}개가 반영되었습니다.", "部分退款后，本次购买有 {coins} 枚金币到账。", "部分退款後，本次購買有 {coins} 枚金幣入帳。", "Tras un reembolso parcial, se añadieron {coins} monedas de esta compra.", "Après un remboursement partiel, {coins} pièces de cet achat ont été créditées.", "Nach einer Teilerstattung wurden aus diesem Kauf {coins} Münzen gutgeschrieben."],
        "Could not confirm the credit. Check unfinished purchases.": ["코인 지급을 확인하지 못했습니다. 미완료 구매를 확인하세요.", "无法确认入账，请检查未完成的购买。", "無法確認入帳，請檢查未完成的購買。", "No se pudo confirmar el abono. Revisa las compras pendientes.", "Impossible de confirmer le crédit. Vérifiez les achats en attente.", "Gutschrift konnte nicht bestätigt werden. Prüfe offene Käufe."],
    ]

    static func localized(_ japanese: String, _ english: String) -> String {
        let language = (Locale.preferredLanguages.first ?? "ja").lowercased().replacingOccurrences(of: "_", with: "-")
        let parts = language.split(separator: "-")
        let preferred: String
        if parts.first == "zh" {
            preferred = parts.contains("hans") ? "zh-hans" : (parts.contains("hant") || parts.contains("tw") || parts.contains("hk") || parts.contains("mo") ? "zh-hant" : "zh-hans")
        } else {
            preferred = String(parts.first ?? "en")
        }
        if preferred == "ja" { return japanese }
        guard let index = ["ko", "zh-hans", "zh-hant", "es", "fr", "de"].firstIndex(of: preferred),
              let translations = shopTranslations[english] else { return english }
        return translations[index]
    }

    private func localizedStatus(_ message: String) -> String {
        let translations = [
            "未完了の購入を再確認しています…": "Checking unfinished purchases…",
            "この端末で再処理できる購入は見つかりませんでした。コインが反映されていない場合は、買い直さずAppleの購入履歴を確認してください。": "No purchases to retry on this device. If coins are missing, check your Apple purchase history instead of buying again.",
            "Appleの商品価格は取得済みです。本番課金の安全確認が完了するまで、このバージョンでは購入できません。": "Apple prices are available. Purchases remain disabled until production safety checks are complete.",
            "この端末の設定ではアプリ内購入が許可されていません。": "In-app purchases are disabled on this device.",
            "現在は販売準備中です。購入はできません。": "Purchases are not available yet.",
            "購入をキャンセルしました。再購入には購入状況の確認が必要です。": "Purchase canceled. Check the purchase status before trying again.",
            "購入の承認を待っています": "Waiting for purchase approval.",
            "購入結果を確認できませんでした": "Could not confirm the purchase result.",
            "購入を完了できませんでした": "Could not complete the purchase.",
            "Appleによる購入確認に失敗しました": "Apple purchase verification failed.",
            "Appleのテスト購入は完了しましたが、サーバーの署名確認に失敗しました。追加購入せず再確認してください。": "Apple completed the test purchase, but server verification failed. Check unfinished purchases instead of buying again.",
            "Sandbox取引の署名を確認しました。テスト残高への付与は準備中です。": "Sandbox signature verified. Test balance credit is not available yet.",
            "Sandbox取引を確認しました。テスト残高に100コイン反映済みです。": "Sandbox transaction verified. 100 coins credited to the test balance.",
            "購入の反映を確認できませんでした。未完了の購入を再確認してください。": "Could not confirm the credit. Check unfinished purchases."
        ]
        return Self.localized(message, translations[message] ?? message)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text(Self.localized("ムシバース ショップ", "MUSHIVERSE Shop")).font(.title2.bold())
            if store.sandboxPurchasesEnabled {
                Text(Self.localized("Sandbox購入テスト · 通常のコイン残高には反映されません。", "Sandbox test purchases do not affect your regular coin balance."))
                    .foregroundStyle(gold)
            } else if store.catalogState == .ready && !purchasesEnabled && !store.ownerPilotAvailable && store.generalProductionProducts.isEmpty {
                Text(Self.localized("現在は販売準備中です。", "Purchases are not available yet."))
                    .foregroundStyle(gold)
            }
            switch store.catalogState {
            case .loading:
                ProgressView(Self.localized("Appleの商品を読み込み中…", "Loading Apple products…"))
                    .tint(gold)
            case .empty:
                Text(Self.localized("AppleアカウントのApp Storeの地域に購入できるコイン商品がありません。無料ガチャは引き続き遊べます。", "No coin packs are available in your Apple Account’s App Store region. You can still use the free gacha."))
                    .foregroundStyle(gold)
            case .failed:
                Text(Self.localized("商品情報を読み込めませんでした。", "Could not load product information."))
                    .foregroundStyle(gold)
            case .ready:
                Text(Self.localized("価格はAppleの商品情報から表示します。", "Prices are provided by Apple."))
                    .font(.footnote)
                HStack(spacing: 8) {
                    coinIcon
                    Text(Self.localized("ガチャコイン", "Gacha Coins")).font(.headline)
                }
                ForEach(store.products.sorted {
                    MushiverseCoinStore.productionCoinAmounts[$0.id, default: 0] <
                        MushiverseCoinStore.productionCoinAmounts[$1.id, default: 0]
                }, id: \.id) { product in
                    if let coins = MushiverseCoinStore.productionCoinAmounts[product.id] {
                        productRow(product: product, coins: coins)
                    }
                }
            }

            #if MUSHIVERSE_SANDBOX_REFUND_TEST
            if let message = store.sandboxRefundMessage {
                Text(message).font(.footnote).foregroundStyle(gold)
            }
            if store.sandboxPurchasesEnabled && store.canRequestSandboxRefund {
                Button("Sandbox返金テストを開く") {
                    guard let scene = UIApplication.shared.connectedScenes
                        .compactMap({ $0 as? UIWindowScene })
                        .first(where: { $0.activationState == .foregroundActive }) else { return }
                    Task { await store.requestSandboxRefund(in: scene) }
                }
                .foregroundStyle(gold)
                .frame(minHeight: 44)
                .disabled(store.isPurchasing || store.isRetrying)
            }
            #endif
            Button(Self.localized("Appleの商品情報を再読み込み", "Reload Apple products")) {
                Task { await store.loadProducts() }
            }
            .foregroundStyle(gold)
            .frame(minHeight: 44)
            .disabled(store.isPurchasing || store.isRetrying)
            if let coins = store.partialRefundCredit {
                Text(Self.localized("一部返金後、この購入分の{coins}コインが反映されました。", "After a partial refund, {coins} coins from this purchase were credited.")
                    .replacingOccurrences(of: "{coins}", with: coins.formatted()))
                    .font(.footnote).foregroundStyle(gold)
            } else if let message = store.lastError {
                Text(localizedStatus(message)).font(.footnote).foregroundStyle(gold)
            }
            Button(Self.localized("未完了の購入を再確認", "Check unfinished purchases")) {
                Task { await store.retryUnfinishedPurchases() }
            }
            .foregroundStyle(gold)
            .frame(minHeight: 44)
            .disabled(store.isPurchasing || store.isRetrying)
        }
        .padding()
        .frame(maxWidth: .infinity, alignment: .leading)
        .foregroundStyle(.white)
        .background(forest)
        .task { await store.start() }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.didBecomeActiveNotification)) { _ in
            Task { await store.retryUnfinishedPurchases() }
        }
        .onDisappear { store.stop() }
    }

    private var coinIcon: some View {
        Image("RainbowInsectCoin")
            .resizable()
            .scaledToFit()
            .frame(width: 28, height: 28)
            .accessibilityHidden(true)
    }

    private func productRow(product: Product, coins: Int) -> some View {
        let available = store.canOffer(product.id)
        return VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                coinIcon
                Text("\(coins.formatted()) \(Self.localized("コイン", "coins"))").font(.headline)
            }
            Text(product.displayPrice).font(.subheadline.weight(.semibold))
            Button(available ? (store.sandboxPurchasesEnabled ? Self.localized("テスト購入", "Test purchase") : Self.localized("購入", "Buy")) : Self.localized("販売準備中", "Coming soon")) {
                Task { await store.purchase(product) }
            }
            .multilineTextAlignment(.center)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, minHeight: 44)
            .foregroundStyle(gold)
            .disabled(!available || !store.canPurchase)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.black.opacity(0.30), in: RoundedRectangle(cornerRadius: 14))
    }
}
