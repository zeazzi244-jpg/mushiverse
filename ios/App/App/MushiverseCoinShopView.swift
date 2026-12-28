import SwiftUI
import StoreKit
import UIKit

struct MushiverseCoinShopView: View {
    @ObservedObject var store: MushiverseCoinStore
    let purchasesEnabled: Bool
    @State private var pendingLargePack: Product?
    @State private var confirmLargePack = false
    private let forest = Color(red: 0.07, green: 0.17, blue: 0.13)
    private let gold = Color(red: 0.98, green: 0.84, blue: 0.49)

    // English keys share the same translations for buttons and purchase statuses.
    private static let shopTranslations: [String: [String]] = [
        "Confirm purchase": ["구매 확인","确认购买","確認購買","Confirmar compra","Confirmer l’achat","Kauf bestätigen"],
        "Cancel": ["취소","取消","取消","Cancelar","Annuler","Abbrechen"],
        "Continue to Apple confirmation": ["Apple 구매 확인으로 이동","继续前往 Apple 确认","繼續前往 Apple 確認","Continuar a la confirmación de Apple","Continuer vers la confirmation Apple","Weiter zur Apple-Bestätigung"],
        "Check the total again on Apple's confirmation screen.": ["Apple 확인 화면에서 총액을 다시 확인하세요.","请在 Apple 确认界面再次确认总额。","請在 Apple 確認畫面再次確認總額。","Vuelve a comprobar el importe total en la confirmación de Apple.","Vérifiez à nouveau le total sur l’écran de confirmation Apple.","Prüfe den Gesamtbetrag erneut auf dem Apple-Bestätigungsbildschirm."],
        "Base gacha odds before purchase (per card): SSR 0.1%, SR 1.9%, R 18%, N 79.99–80%, LR 0–0.01%. LR is only available when enabled and in stock (3 worldwide). Each of the 100 regular cards within a rarity is equally likely. Verified guarantees may change base odds. Buying coins does not guarantee a specific card.": ["구매 전 기본 뽑기 확률 (카드당): SSR 0.1%, SR 1.9%, R 18%, N 79.99~80%, LR 0~0.01%. LR은 발행 중이며 재고가 있을 때만 가능 (전 세계 3장). 같은 희귀도의 일반 카드 100종은 등확률. 확인된 보장 발동 시 기본 확률이 달라집니다. 코인 구매는 특정 카드를 보장하지 않습니다.", "购买前基础抽取概率（每张）：SSR 0.1%、SR 1.9%、R 18%、N 79.99–80%、LR 0–0.01%。LR仅开放且有库存时可抽取（全球3张）。同稀有度100种普通卡等概率。已确认的保底生效时基础概率会改变。购买金币不保证获得特定卡片。", "購買前基礎抽取機率（每張）：SSR 0.1%、SR 1.9%、R 18%、N 79.99–80%、LR 0–0.01%。LR僅開放且有庫存時可抽取（全球3張）。同稀有度100種一般卡等機率。已確認的保底生效時基礎機率會改變。購買金幣不保證獲得特定卡片。", "Probabilidades base antes de comprar (por carta): SSR 0,1%, SR 1,9%, R 18%, N 79,99–80%, LR 0–0,01%. LR solo si está habilitada y hay stock (3 en el mundo). Las 100 cartas normales de igual rareza son equiprobables. Las garantías verificadas pueden cambiar la probabilidad base. Comprar monedas no garantiza una carta concreta.", "Chances de base avant achat (par carte) : SSR 0,1 %, SR 1,9 %, R 18 %, N 79,99–80 %, LR 0–0,01 %. LR uniquement si activée et en stock (3 au monde). Les 100 cartes ordinaires de même rareté sont équiprobables. Les garanties vérifiées peuvent modifier les chances de base. Acheter des pièces ne garantit aucune carte précise.", "Grundchancen vor Kauf (pro Karte): SSR 0,1 %, SR 1,9 %, R 18 %, N 79,99–80 %, LR 0–0,01 %. LR nur bei aktiver Ausgabe und Bestand (weltweit 3). Die 100 gewöhnlichen Karten gleicher Seltenheit sind gleich wahrscheinlich. Bestätigte Garantien können Grundchancen ändern. Münzkauf garantiert keine bestimmte Karte."],
        "Open Sandbox refund test": ["샌드박스 환불 테스트 열기", "打开沙盒退款测试", "開啟沙盒退款測試", "Abrir prueba de reembolso en Sandbox", "Ouvrir le test de remboursement Sandbox", "Sandbox-Erstattungstest öffnen"],
        "Sandbox refund request sent.": ["샌드박스 환불 요청을 보냈습니다.", "沙盒退款申请已提交。", "沙盒退款申請已送出。", "Solicitud de reembolso de Sandbox enviada.", "Demande de remboursement Sandbox envoyée.", "Sandbox-Erstattungsanfrage gesendet."],
        "Could not start the Sandbox refund request.": ["샌드박스 환불 요청을 시작할 수 없습니다.", "无法发起沙盒退款申请。", "無法提出沙盒退款申請。", "No se pudo iniciar la solicitud de reembolso de Sandbox.", "Impossible de lancer la demande de remboursement Sandbox.", "Sandbox-Erstattungsanfrage konnte nicht gestartet werden."],
        "Coins credited after partial refund: %@": ["부분 환불 후 지급된 코인: %@", "部分退款后到账的金币：%@", "部分退款後入帳的金幣：%@", "Monedas abonadas tras el reembolso parcial: %@", "Pièces créditées après remboursement partiel : %@", "Gutgeschriebene Münzen nach Teilerstattung: %@"],
        "Price and currency depend on your App Store region. Check the total on Apple’s confirmation screen.": ["가격과 통화는 App Store 지역에 따라 달라집니다. Apple 확인 화면에서 총액을 확인하세요.", "价格和货币取决于 App Store 地区。请在 Apple 确认页面核对总额。", "價格與幣別依 App Store 地區而定。請在 Apple 確認畫面核對總額。", "El precio y la moneda dependen de tu región del App Store. Comprueba el total en la pantalla de confirmación de Apple.", "Le prix et la devise dépendent de votre région App Store. Vérifiez le total sur l’écran de confirmation d’Apple.", "Preis und Währung hängen von deiner App Store-Region ab. Prüfe den Gesamtbetrag in der Kaufbestätigung von Apple."],
        "MUSHIVERSE Shop": ["무시버스 상점", "MUSHIVERSE 商店", "MUSHIVERSE 商店", "Tienda MUSHIVERSE", "Boutique MUSHIVERSE", "MUSHIVERSE-Shop"],
        "Sandbox test purchases do not affect your regular coin balance.": ["샌드박스 테스트 구매는 일반 코인 잔액에 반영되지 않습니다.", "沙盒测试购买不会影响正常金币余额。", "沙盒測試購買不會影響一般金幣餘額。", "Las compras de prueba no afectan a tu saldo normal.", "Les achats de test ne modifient pas votre solde habituel.", "Testkäufe verändern dein reguläres Münzguthaben nicht."],
        "Purchases are not available yet.": ["아직 구매할 수 없습니다.", "暂未开放购买。", "尚未開放購買。", "Compras aún no disponibles.", "Achats bientôt disponibles.", "Käufe sind noch nicht verfügbar."],
        "Gacha Coins": ["뽑기 코인", "抽卡金币", "抽卡金幣", "Monedas de gacha", "Pièces de tirage", "Gacha-Münzen"],
        "Reload Apple products": ["Apple 상품 새로고침", "重新加载 Apple 商品", "重新載入 Apple 商品", "Recargar productos de Apple", "Recharger les produits Apple", "Apple-Produkte neu laden"],
        "Check unfinished purchases": ["미완료 구매 확인", "检查未完成的购买", "檢查未完成的購買", "Revisar compras pendientes", "Vérifier les achats en attente", "Offene Käufe prüfen"],
        "Apple price unavailable": ["Apple 가격을 확인할 수 없음", "无法获取 Apple 价格", "無法取得 Apple 價格", "Precio de Apple no disponible", "Prix Apple indisponible", "Apple-Preis nicht verfügbar"],
        "Test purchase": ["테스트 구매", "测试购买", "測試購買", "Compra de prueba", "Achat de test", "Testkauf"],
        "Buy": ["구매", "购买", "購買", "Comprar", "Acheter", "Kaufen"],
        "Coming soon": ["판매 준비 중", "即将开放", "即將開放", "Próximamente", "Bientôt disponible", "Demnächst"],
        "Back": ["뒤로", "返回", "返回", "Volver", "Retour", "Zurück"],
        "Close": ["닫기", "关闭", "關閉", "Cerrar", "Fermer", "Schließen"],
        "coins": ["코인", "金币", "金幣", "monedas", "pièces", "Münzen"],
        "Checking unfinished purchases…": ["미완료 구매 확인 중…", "正在检查未完成的购买…", "正在檢查未完成的購買…", "Revisando compras pendientes…", "Vérification des achats en attente…", "Offene Käufe werden geprüft…"],
        "Check complete. No unfinished purchases.": ["확인 완료. 미완료 구매가 없습니다.", "检查完成，没有未完成的购买。", "檢查完成，沒有未完成的購買。", "Revisión completa. No hay compras pendientes.", "Vérification terminée. Aucun achat en attente.", "Prüfung abgeschlossen. Keine offenen Käufe."],
        "Apple did not return the 100-coin product.": ["Apple에서 100코인 상품을 반환하지 않았습니다.", "Apple 未返回100金币商品。", "Apple 未傳回100金幣商品。", "Apple no devolvió el producto de 100 monedas.", "Apple n’a pas fourni le produit de 100 pièces.", "Apple hat das Produkt mit 100 Münzen nicht geliefert."],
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
            "Sandboxの返金申請を送信しました。": "Sandbox refund request sent.",
            "Sandboxの返金申請を開始できませんでした。": "Could not start the Sandbox refund request.",
            "未完了の購入を再確認しています…": "Checking unfinished purchases…",
            "再確認が完了しました。未完了の購入はありません。": "Check complete. No unfinished purchases.",
            "Appleから100コインの商品情報が返りませんでした。": "Apple did not return the 100-coin product.",
            "Appleの商品価格は取得済みです。本番課金の安全確認が完了するまで、このバージョンでは購入できません。": "Apple prices are available. Purchases remain disabled until production safety checks are complete.",
            "この端末の設定ではアプリ内購入が許可されていません。": "In-app purchases are disabled on this device.",
            "商品情報を読み込めませんでした": "Could not load product information.",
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
            } else if !purchasesEnabled && !store.ownerPilotAvailable && store.generalProductionProducts.isEmpty {
                Text(Self.localized("現在は販売準備中です。", "Purchases are not available yet."))
                    .foregroundStyle(gold)
            }
            Text(Self.localized("価格と通貨はApp Storeの地域によって異なります。Appleの購入確認画面で合計額をご確認ください。", "Price and currency depend on your App Store region. Check the total on Apple’s confirmation screen."))
                .font(.footnote)

            // Disclosure is shown before any StoreKit purchase control.
            Text(Self.localized("購入前のガチャ基本排出率（1枚）：SSR 0.1%、SR 1.9%、R 18%、N 79.99〜80%、LR 0〜0.01%。LRは排出ONかつ在庫ありの場合のみ（世界限定3枚）。同一レア内の100種類は等確率です。確認済みの天井発動時は基本率と異なります。コイン購入は特定のカードを保証しません。", "Base gacha odds before purchase (per card): SSR 0.1%, SR 1.9%, R 18%, N 79.99–80%, LR 0–0.01%. LR is only available when enabled and in stock (3 worldwide). Each of the 100 regular cards within a rarity is equally likely. Verified guarantees may change base odds. Buying coins does not guarantee a specific card."))
                .font(.footnote)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityIdentifier("mushiversePrePurchaseOdds")

            HStack(spacing: 8) {
                coinIcon
                Text(Self.localized("ガチャコイン", "Gacha Coins")).font(.headline)
            }
            productRow(id: MushiverseCoinStore.sandboxProductID, coins: 100)
            ForEach(MushiverseCoinStore.productIDs
                .filter { $0 != MushiverseCoinStore.sandboxProductID }
                .sorted { MushiverseCoinStore.productionCoinAmounts[$0, default: 0] <
                    MushiverseCoinStore.productionCoinAmounts[$1, default: 0] }, id: \.self) { id in
                if let coins = MushiverseCoinStore.productionCoinAmounts[id] {
                    productRow(id: id, coins: coins)
                }
            }

            #if MUSHIVERSE_SANDBOX_REFUND_TEST
            if let message = store.sandboxRefundMessage {
                Text(localizedStatus(message)).font(.footnote).foregroundStyle(gold)
            }
            if store.sandboxPurchasesEnabled && store.canRequestSandboxRefund {
                Button(Self.localized("Sandbox返金テストを開く", "Open Sandbox refund test")) {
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
            if let message = store.lastError {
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
        .alert(Self.localized("購入金額の確認", "Confirm purchase"), isPresented: $confirmLargePack, presenting: pendingLargePack) { product in
            Button(Self.localized("キャンセル", "Cancel"), role: .cancel) { pendingLargePack = nil }
            Button(Self.localized("Appleの購入確認へ", "Continue to Apple confirmation")) {
                pendingLargePack = nil
                guard store.canOffer(product.id), store.canPurchase else { return }
                Task { await store.purchase(product) }
            }
        } message: { product in
            Text("\(MushiverseCoinStore.plannedLargeCoinAmounts[product.id, default: 0].formatted()) \(Self.localized("コイン", "coins")) · \(product.displayPrice)\n\(Self.localized("Appleの確認画面でも合計額をご確認ください。", "Check the total again on Apple's confirmation screen."))")
        }
        .onDisappear { pendingLargePack = nil; store.stop() }
    }

    private var coinIcon: some View {
        Image("RainbowInsectCoin")
            .resizable()
            .scaledToFit()
            .frame(width: 28, height: 28)
            .accessibilityHidden(true)
    }

    private func productRow(id: String, coins: Int) -> some View {
        let product = store.products.first { $0.id == id }
        let available = store.canOffer(id) && product != nil
        return VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                coinIcon
                Text("\(coins.formatted()) \(Self.localized("コイン", "coins"))").font(.headline)
            }
            if let product {
                Text(product.displayPrice).font(.subheadline.weight(.semibold))
            } else {
                Text(Self.localized("Apple価格未取得", "Apple price unavailable")).font(.footnote)
            }
            Button(available ? (store.sandboxPurchasesEnabled ? Self.localized("テスト購入", "Test purchase") : Self.localized("購入", "Buy")) : Self.localized("販売準備中", "Coming soon")) {
                guard let product else { return }
                if MushiverseCoinStore.plannedLargeCoinAmounts[product.id] != nil {
                    pendingLargePack = product
                    confirmLargePack = true
                } else {
                    Task { await store.purchase(product) }
                }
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
