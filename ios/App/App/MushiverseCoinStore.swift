import Foundation
import StoreKit
import Combine
#if MUSHIVERSE_SANDBOX_REFUND_TEST
import UIKit
#endif

/// StoreKit 2 coin store used by the Capacitor native shop.
/// The backend endpoint must verify Apple's signed transaction before crediting coins.
@MainActor
final class MushiverseCoinStore: ObservableObject {
    // Compile-time release gate. Never enable from JavaScript, remote config or localStorage.
    static let purchasesEnabled = false

    static let sandboxProductID = "mushiverse.coins.100"
    static let productionCoinAmounts = [
        sandboxProductID: 100,
        "mushiverse.coins.500": 500,
        "mushiverse.coins.1200": 1200,
        "mushiverse.coins.300": 300,
        "mushiverse.coins.2500": 2500,
        "mushiverse.coins.5500": 5500,
        "mushiverse.coins.12000": 12000
    ]
    static let productIDs: Set<String> = Set(productionCoinAmounts.keys)

    private static func expectedType(_ id: String) -> Product.ProductType? {
        productIDs.contains(id) ? .consumable : nil
    }

    func canOffer(_ productID: String) -> Bool {
        (Self.purchasesEnabled && Self.productIDs.contains(productID)) ||
            (sandboxPurchasesEnabled && productID == Self.sandboxProductID) ||
            (ownerPilotAvailable && productID == Self.sandboxProductID) ||
            generalProductionProducts.contains(productID)
    }

    @Published private(set) var sandboxPurchasesEnabled = false
    @Published private(set) var ownerPilotAvailable = false
    @Published private(set) var generalProductionProducts: Set<String> = []

    var canPurchase: Bool {
        #if MUSHIVERSE_SANDBOX_REFUND_TEST
        return sandboxPurchasesEnabled && AppStore.canMakePayments && !isPurchasing && !isRetrying
        #else
        return (Self.purchasesEnabled || sandboxPurchasesEnabled || ownerPilotAvailable || !generalProductionProducts.isEmpty) && AppStore.canMakePayments && !isPurchasing && !isRetrying
        #endif
    }

    enum ProductCatalogState {
        case loading, ready, empty, failed
    }

    @Published private(set) var catalogState: ProductCatalogState = .loading
    @Published private(set) var products: [Product] = []
    @Published private(set) var isPurchasing = false
    @Published private(set) var partialRefundCredit: Int?
    @Published private(set) var lastError: String? {
        didSet { if partialRefundCredit != nil { partialRefundCredit = nil } }
    }
    #if MUSHIVERSE_SANDBOX_REFUND_TEST
    @Published private(set) var canRequestSandboxRefund = false
    @Published private(set) var sandboxRefundMessage: String?
    private var sandboxRefundTransaction: Transaction?

    func requestSandboxRefund(in scene: UIWindowScene) async {
        guard #available(iOS 16.0, *) else { return }
        guard canRequestSandboxRefund, sandboxPurchasesEnabled, let transaction = sandboxRefundTransaction,
              transaction.environment == .sandbox, transaction.productID == Self.sandboxProductID,
              let account = try? await appAccountToken(), transaction.appAccountToken == account,
              isStarted, canRequestSandboxRefund else { return }
        canRequestSandboxRefund = false
        sandboxRefundMessage = nil
        do {
            let status = try await transaction.beginRefundRequest(in: scene)
            if status == .success {
                sandboxRefundTransaction = nil
                sandboxRefundMessage = "Sandboxの返金申請を送信しました。"
            } else {
                canRequestSandboxRefund = isStarted && sandboxRefundTransaction?.id == transaction.id
            }
        } catch {
            canRequestSandboxRefund = isStarted && sandboxRefundTransaction?.id == transaction.id
            sandboxRefundMessage = "Sandboxの返金申請を開始できませんでした。"
        }
    }
    #endif
    private var updatesTask: Task<Void, Never>?
    // A purchase can arrive through both purchase() and Transaction.updates.
    private var processingTransactionIDs = Set<UInt64>()
    private var isStarted = false
    private var lifecycleGeneration = 0
    private var productLoadGeneration = 0
    @Published private(set) var isRetrying = false
    private let creditEndpoint: URL
    private let accessToken: () async throws -> String
    private let appAccountToken: () async throws -> UUID

    init(creditEndpoint: URL, accessToken: @escaping () async throws -> String, appAccountToken: @escaping () async throws -> UUID) {
        self.creditEndpoint = creditEndpoint
        self.accessToken = accessToken
        self.appAccountToken = appAccountToken
    }

    func start() async {
        guard !isStarted, !Task.isCancelled else { return }
        isStarted = true
        lifecycleGeneration += 1
        let generation = lifecycleGeneration
        guard isStarted, lifecycleGeneration == generation, !Task.isCancelled else { return }
        // Restarting the shop must not leave a second StoreKit updates listener active.
        updatesTask?.cancel()
        updatesTask = nil
        updatesTask = Task { [weak self] in
            for await result in Transaction.updates {
                guard let self else { break }
                await self.process(result)
            }
        }
        await loadProducts()
        guard isStarted, lifecycleGeneration == generation else { return }
        await retryUnfinishedPurchases()
    }

    /// Safely retry StoreKit transactions that were not acknowledged by our server.
    /// The server must independently verify and deduplicate every transaction.
    func retryUnfinishedPurchases() async {
        guard isStarted, !isRetrying, !isPurchasing, !Task.isCancelled else { return }
        isRetrying = true
        let generation = lifecycleGeneration
        lastError = "未完了の購入を再確認しています…"
        defer { isRetrying = false }
        #if !MUSHIVERSE_SANDBOX_REFUND_TEST
        await reconcileUnlaunchedCheckouts(generation: generation)
        #endif
        var foundUnfinished = false
        for await result in Transaction.unfinished {
            if Task.isCancelled || !isStarted || lifecycleGeneration != generation { break }
            foundUnfinished = true
            await process(result)
        }
        guard !Task.isCancelled, isStarted, lifecycleGeneration == generation else { return }
        if !foundUnfinished {
            lastError = "この端末で再処理できる購入は見つかりませんでした。コインが反映されていない場合は、買い直さずAppleの購入履歴を確認してください。"
        }
    }

    func stop() {
        #if MUSHIVERSE_SANDBOX_REFUND_TEST
        sandboxRefundTransaction = nil
        sandboxRefundMessage = nil
        canRequestSandboxRefund = false
        #endif
        isStarted = false
        partialRefundCredit = nil
        catalogState = .loading
        products = []
        sandboxPurchasesEnabled = false
        ownerPilotAvailable = false
        generalProductionProducts = []
        lifecycleGeneration += 1
        productLoadGeneration += 1
        updatesTask?.cancel()
        updatesTask = nil
    }

    func loadProducts() async {
        guard isStarted, !isPurchasing, !isRetrying, !Task.isCancelled else { return }
        generalProductionProducts = []
        ownerPilotAvailable = false
        sandboxPurchasesEnabled = false
        catalogState = .loading
        products = []
        productLoadGeneration += 1
        let generation = productLoadGeneration
        do {
            let fetched = try await Product.products(for: Self.productIDs)
                .filter { Self.expectedType($0.id) == $0.type }
            guard isStarted, !Task.isCancelled, productLoadGeneration == generation else { return }
            // StoreKit returns products for the Apple Account's storefront, not the app language.
            guard !fetched.isEmpty else {
                catalogState = .empty
                return
            }
            let storefrontProductIDs = Set(fetched.map { $0.id })
            let hasPilotPack = storefrontProductIDs.contains(Self.sandboxProductID)
            products = fetched
            catalogState = .ready
            if #available(iOS 16.0, *), !Self.purchasesEnabled,
               let appResult = try? await AppTransaction.shared,
               case .verified(let app) = appResult,
               app.bundleID == "com.rikuto.mushiverse" {
                if app.environment == .sandbox {
                    guard isStarted, productLoadGeneration == generation, !Task.isCancelled else { return }
                    sandboxPurchasesEnabled = hasPilotPack
                } else if app.environment == .production {
                    var available = false
                    if hasPilotPack {
                        available = (try? await productionAvailable(Self.sandboxProductID, action: "owner_pilot_availability")) == true
                    }
                    let generalProducts = ((try? await productionCatalog()) ?? []).intersection(storefrontProductIDs)
                    guard isStarted, productLoadGeneration == generation, !Task.isCancelled else { return }
                    ownerPilotAvailable = available
                    generalProductionProducts = available ? [] : generalProducts
                }
            }
            guard isStarted, productLoadGeneration == generation, !Task.isCancelled else { return }
            if !Self.purchasesEnabled && !sandboxPurchasesEnabled && !ownerPilotAvailable && generalProductionProducts.isEmpty {
                // A production App Store install is expected to be non-Sandbox. The real
                // blocker is the still-disabled production fulfillment path, not a
                // missing Apple test account or a product metadata failure.
                lastError = "Appleの商品価格は取得済みです。本番課金の安全確認が完了するまで、このバージョンでは購入できません。"
            } else if !AppStore.canMakePayments {
                lastError = "この端末の設定ではアプリ内購入が許可されていません。"
            } else {
                lastError = nil
            }
        } catch {
            guard isStarted, !Task.isCancelled, productLoadGeneration == generation else { return }
            products = []
            catalogState = .failed
        }
    }

    func purchase(_ product: Product) async {
        guard canOffer(product.id) else {
            lastError = "現在は販売準備中です。購入はできません。"
            return
        }
        guard isStarted, !Task.isCancelled, canPurchase, Self.expectedType(product.id) == .consumable,
              product.type == .consumable, products.contains(where: { $0.id == product.id }) else { return }
        let generation = lifecycleGeneration
        let ownerCheckout = ownerPilotAvailable && !Self.purchasesEnabled
        let generalCheckout = generalProductionProducts.contains(product.id)
        isPurchasing = true
        lastError = nil
        defer { isPurchasing = false }
        do {
            let accountID = try await appAccountToken()
            var checkoutToken: UUID?
            guard isStarted, lifecycleGeneration == generation, !Task.isCancelled else { return }
            if Self.purchasesEnabled || ownerCheckout || generalCheckout {
                guard #available(iOS 16.0, *),
                      case .verified(let app) = try await AppTransaction.shared,
                      app.bundleID == "com.rikuto.mushiverse" else { throw PurchaseError.serverRejected }
                if app.environment == .production {
                    if ownerCheckout {
                        guard product.id == Self.sandboxProductID, product.price == Decimal(160),
                              let storefront = await Storefront.current, storefront.countryCode == "JPN",
                              isStarted, lifecycleGeneration == generation, !Task.isCancelled else {
                            throw PurchaseError.serverRejected
                        }
                        // Disable checkout before the reservation request. A lost response
                        // can mean the server already reserved this one-time checkout.
                        ownerPilotAvailable = false
                    }
                    let action = ownerCheckout ? "owner_pilot_checkout" : "production_availability"
                    if generalCheckout {
                        guard let permit = try await productionOffer(product.id, action: "production_checkout"),
                              let token = permit.checkoutToken, token != accountID else {
                            lastError = "現在は販売準備中です。購入はできません。"
                            return
                        }
                        checkoutToken = token
                    } else {
                        guard try await productionAvailable(product.id, action: action) else {
                            lastError = "現在は販売準備中です。購入はできません。"
                            return
                        }
                    }
                } else if ownerCheckout || generalCheckout || app.environment != .sandbox || product.id != Self.sandboxProductID {
                    throw PurchaseError.serverRejected
                }
                guard try await appAccountToken() == accountID else { throw PurchaseError.accountMismatch }
                guard isStarted, lifecycleGeneration == generation, !Task.isCancelled else { return }
            }
            if let checkoutToken {
                let journalURL = try persistUnlaunchedCheckout(checkoutToken, account: accountID)
                do {
                    let (_, started) = try await checkoutAPI(["action": "start_production_checkout",
                                                              "checkout_token": checkoutToken.uuidString])
                    guard started.statusCode == 200 else { throw PurchaseError.serverRejected }
                } catch {
                    // StoreKit has not been called, so it is safe to release this slot.
                    await clearUnlaunchedCheckout(checkoutToken, at: journalURL)
                    throw error
                }
                guard isStarted, lifecycleGeneration == generation, !Task.isCancelled else {
                    await clearUnlaunchedCheckout(checkoutToken, at: journalURL)
                    return
                }
                // Remove proof of non-launch before entering StoreKit. On an
                // ambiguous crash after this point the server keeps the slot.
                try FileManager.default.removeItem(at: journalURL)
            }
            switch try await product.purchase(options: [.appAccountToken(checkoutToken ?? accountID)]) {
            case .success(let verification):
                await process(verification)
            case .pending:
                lastError = "購入の承認を待っています"
            case .userCancelled:
                if let checkoutToken {
                    if let journalURL = try? persistUnlaunchedCheckout(checkoutToken, account: accountID) {
                        await clearUnlaunchedCheckout(checkoutToken, at: journalURL)
                    } else {
                        _ = await cancelProductionCheckout(checkoutToken)
                    }
                }
                if ownerCheckout {
                    // Keep the server reservation. Cancellation seen on this
                    // device does not prove there is no outstanding charge.
                    lastError = "購入をキャンセルしました。再購入には購入状況の確認が必要です。"
                }
            @unknown default:
                lastError = "購入結果を確認できませんでした"
            }
        } catch {
            lastError = "購入を完了できませんでした"
        }
    }

    private func process(_ result: VerificationResult<Transaction>) async {
        guard isStarted, !Task.isCancelled else { return }
        let generation = lifecycleGeneration
        guard case .verified(let transaction) = result else {
            lastError = "Appleによる購入確認に失敗しました"
            return
        }
        guard #available(iOS 16.0, *) else { return }
        let isSandbox = transaction.environment == .sandbox
        guard isSandbox || transaction.environment == .production else { return }
        #if MUSHIVERSE_SANDBOX_REFUND_TEST
        guard isSandbox else { return }
        #endif
        guard Self.expectedType(transaction.productID) == .consumable,
              transaction.productType == .consumable,
              (!isSandbox || transaction.revocationDate == nil) else { return }
        // Do not send concurrent credit requests for the same transaction.
        guard processingTransactionIDs.insert(transaction.id).inserted else { return }
        defer { processingTransactionIDs.remove(transaction.id) }
        do {
            let token = try await accessToken()
            let expectedAccount = try await appAccountToken()
            guard isStarted, lifecycleGeneration == generation, !Task.isCancelled else { return }
            guard let signedToken = transaction.appAccountToken,
                  !isSandbox || signedToken == expectedAccount else { throw PurchaseError.accountMismatch }
            // A general reservation UUID is mapped to the signed-in account on
            // the server. Recovery does not depend on this device retaining it.
            let checkoutToken = !isSandbox && signedToken != expectedAccount ? signedToken : nil
            guard transaction.revocationDate == nil || checkoutToken != nil else { return }
            guard !token.isEmpty else { throw PurchaseError.unauthorized }
            // Never send an Apple transaction or access token to an untrusted endpoint.
            guard creditEndpoint.scheme == "https", creditEndpoint.host?.lowercased() == "jhowxtdemlsmetcwhekr.supabase.co", creditEndpoint.path == "/functions/v1/credit-apple-gacha-coins" else {
                throw PurchaseError.serverRejected
            }
            let claimEndpoint = creditEndpoint.deletingLastPathComponent().appendingPathComponent("submit-apple-purchase-claim")
            let (_, claimResponse) = try await post(
                ClaimRequest(transactionID: String(transaction.id),
                             originalTransactionID: String(transaction.originalID),
                             productID: transaction.productID,
                             environment: isSandbox ? "Sandbox" : "Production",
                             checkoutToken: checkoutToken),
                to: claimEndpoint, token: token
            )
            guard claimResponse.statusCode == 200 else { throw PurchaseError.serverRejected }
            guard isStarted, lifecycleGeneration == generation, !Task.isCancelled else { return }
            let settlementEndpoint = !isSandbox
                ? creditEndpoint.deletingLastPathComponent().appendingPathComponent("settle-apple-production-coins")
                : creditEndpoint
            var (data, response) = try await post(
                CreditRequest(transactionID: String(transaction.id), signedTransaction: result.jwsRepresentation, checkoutToken: checkoutToken, acceptNetCredit: checkoutToken == nil ? nil : true),
                to: settlementEndpoint, token: token, timeout: 45
            )
            // Retry a transient settlement failure in either environment. Only
            // Sandbox retries a 422, where refreshed signed evidence can help.
            // Never initiate another purchase or finish before credit is confirmed.
            if response.statusCode == 503 || (isSandbox && response.statusCode == 422) {
                try await Task.sleep(nanoseconds: 1_000_000_000)
                guard isStarted, lifecycleGeneration == generation, !Task.isCancelled else { return }
                guard try await appAccountToken() == expectedAccount else { throw PurchaseError.accountMismatch }
                for await retryResult in Transaction.unfinished {
                    guard isStarted, lifecycleGeneration == generation, !Task.isCancelled else { return }
                    guard case .verified(let retryTransaction) = retryResult,
                          retryTransaction.id == transaction.id,
                          retryTransaction.originalID == transaction.originalID,
                          retryTransaction.productID == transaction.productID,
                          retryTransaction.environment == transaction.environment,
                          retryTransaction.appAccountToken == signedToken,
                          (checkoutToken != nil || retryTransaction.revocationDate == nil) else { continue }
                    (data, response) = try await post(
                        CreditRequest(transactionID: String(retryTransaction.id), signedTransaction: retryResult.jwsRepresentation, checkoutToken: checkoutToken, acceptNetCredit: checkoutToken == nil ? nil : true),
                        to: settlementEndpoint, token: token, timeout: 45
                    )
                    break
                }
            }
            if isSandbox && response.statusCode == 422 {
                // Apple accepted the Sandbox payment, but the server did not
                // verify the signed evidence. Keep the transaction unfinished.
                lastError = "Appleのテスト購入は完了しましたが、サーバーの署名確認に失敗しました。追加購入せず再確認してください。"
                return
            }
            guard response.statusCode == 200 else { throw PurchaseError.serverRejected }
            guard isStarted, lifecycleGeneration == generation, !Task.isCancelled else { return }
            // Finish only after the isolated Sandbox ledger acknowledges this purchase.
            if isSandbox {
                guard let proof = try? JSONDecoder().decode(SandboxProof.self, from: data),
                      proof.ok,
                      proof.verification == "sandbox_signature_verified",
                      proof.transactionID == String(transaction.id),
                      proof.originalTransactionID == String(transaction.originalID),
                      proof.productID == transaction.productID,
                      proof.environment == "Sandbox" else {
                    throw PurchaseError.serverRejected
                }
                if !proof.creditedOrPreviouslyCredited && proof.fulfillment == "disabled_pending_sandbox_proof" {
                    lastError = "Sandbox取引の署名を確認しました。テスト残高への付与は準備中です。"
                    return
                }
                guard proof.creditedOrPreviouslyCredited,
                      proof.fulfillment == "sandbox_test_wallet",
                      proof.productID == Self.sandboxProductID,
                      proof.coins == 100 else { throw PurchaseError.serverRejected }
                await transaction.finish()
                #if MUSHIVERSE_SANDBOX_REFUND_TEST
                if isStarted && lifecycleGeneration == generation {
                    sandboxRefundTransaction = transaction
                    canRequestSandboxRefund = true
                }
                #endif
                lastError = "Sandbox取引を確認しました。テスト残高に100コイン反映済みです。"
                return
            }
            let receipt = try JSONDecoder().decode(CreditResponse.self, from: data)
            guard receipt.creditedOrPreviouslyCredited, receipt.ok,
                  receipt.verification == "production_signature_verified",
                  receipt.environment == "Production",
                  receipt.transactionID == String(transaction.id),
                  receipt.originalTransactionID == String(transaction.originalID),
                  receipt.productID == transaction.productID,
                  let packCoins = Self.productionCoinAmounts[transaction.productID],
                  (receipt.coins == packCoins || (checkoutToken != nil && receipt.packCoins == packCoins &&
                    receipt.coins > 0 && receipt.coins < packCoins)) else {
                throw PurchaseError.serverRejected
            }
            await transaction.finish()
            guard isStarted, lifecycleGeneration == generation, !Task.isCancelled else { return }
            lastError = nil
            if receipt.coins < packCoins {
                partialRefundCredit = receipt.coins
            }
        } catch {
            // Deliberately leave the StoreKit transaction unfinished for retry.
            lastError = "購入の反映を確認できませんでした。未完了の購入を再確認してください。"
        }
    }

    private func productionAvailable(_ productID: String, action: String) async throws -> Bool {
        try await productionOffer(productID, action: action) != nil
    }

    private func productionOffer(_ productID: String, action: String) async throws -> ProductionAvailability? {
        let (data, response) = try await checkoutAPI(["action": action, "product_id": productID])
        guard response.statusCode == 200,
              let availability = try? JSONDecoder().decode(ProductionAvailability.self, from: data),
              availability.ok, availability.available,
              availability.productID == productID && availability.coins == Self.productionCoinAmounts[productID]
        else { return nil }
        return availability
    }

    private func productionCatalog() async throws -> Set<String> {
        let (data, response) = try await checkoutAPI(["action": "production_catalog"])
        guard response.statusCode == 200,
              let catalog = try? JSONDecoder().decode(ProductionCatalog.self, from: data),
              catalog.ok else { return [] }
        return Set(catalog.products).intersection(Self.productIDs)
    }

    private func cancelProductionCheckout(_ checkoutToken: UUID) async -> Bool {
        guard let (_, response) = try? await checkoutAPI(["action": "cancel_production_checkout",
                                                         "checkout_token": checkoutToken.uuidString])
        else { return false }
        return response.statusCode == 200
    }

    private func journalDirectory(account: UUID) throws -> URL {
        let root = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                               appropriateFor: nil, create: true)
        var directory = root.appendingPathComponent("AppleCheckoutJournal", isDirectory: true)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try directory.setResourceValues(values)
        let accountDirectory = directory.appendingPathComponent(account.uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: accountDirectory, withIntermediateDirectories: true)
        return accountDirectory
    }

    private func persistUnlaunchedCheckout(_ token: UUID, account: UUID) throws -> URL {
        let url = try journalDirectory(account: account).appendingPathComponent(token.uuidString)
        try Data([1]).write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        return url
    }

    private func clearUnlaunchedCheckout(_ token: UUID, at url: URL) async {
        if await cancelProductionCheckout(token) {
            try? FileManager.default.removeItem(at: url)
        }
    }

    private func reconcileUnlaunchedCheckouts(generation: Int) async {
        guard let account = try? await appAccountToken(),
              let directory = try? journalDirectory(account: account),
              let journal = try? FileManager.default.contentsOfDirectory(at: directory,
                                                                          includingPropertiesForKeys: nil,
                                                                          options: [.skipsHiddenFiles])
        else { return }
        for url in journal {
            guard isStarted, lifecycleGeneration == generation, !Task.isCancelled,
                  (try? await appAccountToken()) == account else { return }
            guard let token = UUID(uuidString: url.lastPathComponent) else { continue }
            await clearUnlaunchedCheckout(token, at: url)
        }
    }

    private func checkoutAPI(_ body: [String: String]) async throws -> (Data, HTTPURLResponse) {
        guard creditEndpoint.scheme == "https", creditEndpoint.host?.lowercased() == "jhowxtdemlsmetcwhekr.supabase.co",
              creditEndpoint.path == "/functions/v1/credit-apple-gacha-coins" else { throw PurchaseError.serverRejected }
        let token = try await accessToken()
        guard !token.isEmpty else { throw PurchaseError.unauthorized }
        let endpoint = creditEndpoint.deletingLastPathComponent().appendingPathComponent("submit-apple-purchase-claim")
        var request = body
        if let action = request["action"],
           ["production_catalog", "production_checkout", "start_production_checkout"].contains(action) {
            request["receipt_protocol"] = "net-v1"
        }
        return try await post(request, to: endpoint, token: token)
    }

    private struct ProductionCatalog: Decodable {
        let ok: Bool
        let products: [String]
    }

    private struct ProductionAvailability: Decodable {
        let ok: Bool
        let available: Bool
        let productID: String
        let coins: Int
        let checkoutToken: UUID?
        enum CodingKeys: String, CodingKey {
            case ok, available, coins
            case productID = "product_id"
            case checkoutToken = "checkout_token"
        }
    }

    private func post<Body: Encodable>(_ body: Body, to endpoint: URL, token: String, timeout: TimeInterval = 20) async throws -> (Data, HTTPURLResponse) {
        var request = URLRequest(url: endpoint)
        // Settlement may wait up to 33 seconds for the upstream Apple verifier.
        // Keep the request bounded, but do not cut off a valid in-progress credit.
        request.timeoutInterval = timeout
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.httpMethod = "POST"
        request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(body)
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let response = response as? HTTPURLResponse else { throw PurchaseError.serverRejected }
        return (data, response)
    }

    private struct ClaimRequest: Encodable {
        let transactionID: String
        let originalTransactionID: String
        let productID: String
        // Routing hint only. The backend must verify Apple's signed JWS.
        let environment: String
        let checkoutToken: UUID?
        enum CodingKeys: String, CodingKey {
            case transactionID = "transaction_id"
            case originalTransactionID = "original_transaction_id"
            case productID = "product_id"
            case environment
            case checkoutToken = "checkout_token"
        }
    }

    private struct CreditRequest: Encodable {
        let transactionID: String
        let signedTransaction: String
        let checkoutToken: UUID?
        let acceptNetCredit: Bool?
        enum CodingKeys: String, CodingKey {
            case transactionID = "transaction_id"
            case signedTransaction = "signed_transaction"
            case checkoutToken = "checkout_token"
            case acceptNetCredit = "accept_net_credit"
        }
    }

    private struct SandboxProof: Decodable {
        let ok: Bool
        let verification: String
        let transactionID: String
        let originalTransactionID: String
        let productID: String
        let environment: String
        let creditedOrPreviouslyCredited: Bool
        let fulfillment: String
        let coins: Int?
        enum CodingKeys: String, CodingKey {
            case ok, verification, fulfillment, coins
            case transactionID = "transaction_id"
            case originalTransactionID = "original_transaction_id"
            case productID = "product_id"
            case environment
            case creditedOrPreviouslyCredited = "credited_or_previously_credited"
        }
    }

    private struct CreditResponse: Decodable {
        let ok: Bool
        let creditedOrPreviouslyCredited: Bool
        let verification: String
        let environment: String
        let transactionID: String
        let originalTransactionID: String
        let productID: String
        let coins: Int
        let packCoins: Int?
        enum CodingKeys: String, CodingKey {
            case ok, verification, environment, coins
            case packCoins = "pack_coins"
            case creditedOrPreviouslyCredited = "credited_or_previously_credited"
            case transactionID = "transaction_id"
            case originalTransactionID = "original_transaction_id"
            case productID = "product_id"
        }
    }

    private enum PurchaseError: Error {
        case unauthorized
        case serverRejected
        case accountMismatch
    }
}
