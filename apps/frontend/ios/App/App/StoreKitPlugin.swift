import Capacitor
import StoreKit
import UIKit

// ============================================================================
// In-App Purchase over StoreKit 2. Our own bridge, with no third-party library.
//
// The JavaScript side is `src/native/storeKit.ts`. No screen uses it yet, and
// nothing here touches StoreKit until JavaScript asks.
//
// WHO DECIDES. The backend. Every transaction goes to JavaScript as the text
// Apple signed (`jwsRepresentation`), the backend checks that signature, and
// only then does JavaScript call `finish`. A transaction nobody finished is
// handed over again at the next `startTransactionUpdates`, so a purchase
// survives a crash, a lost connection or a backend that is down.
//
// THE WORKSPACE. `purchase` refuses to open Apple's sheet without a workspace
// id: the backend cannot give a purchase that names no workspace to anybody.
//
// The signed text is never logged.
// ============================================================================

@objc(StoreKitPlugin)
public class StoreKitPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StoreKitPlugin"
    public let jsName = "StoreKitPurchases"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getProducts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startTransactionUpdates", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finish", returnType: CAPPluginReturnPromise)
    ]

    // The same two ids as the backend's products.ts (storeKit.test.ts compares).
    private static let productIds = [
        "com.scanaction.app.pro.monthly",
        "com.scanaction.app.pro.yearly"
    ]
    private static let transactionEvent = "transaction"

    @MainActor private var isPurchasing = false
    @MainActor private var updates: Task<Void, Never>?

    @objc func getProducts(_ call: CAPPluginCall) {
        Task {
            do {
                let products = try await Product.products(for: Self.productIds)
                let ordered = Self.productIds.compactMap { id in products.first { $0.id == id } }
                call.resolve(["products": ordered.map(Self.describe)])
            } catch {
                Self.reject(call, error)
            }
        }
    }

    @objc func purchase(_ call: CAPPluginCall) {
        guard let productId = call.getString("productId"), Self.productIds.contains(productId) else {
            call.reject("Unknown product.", "UNKNOWN_PRODUCT")
            return
        }
        guard let workspace = call.getString("appAccountToken"), let token = UUID(uuidString: workspace) else {
            call.reject("A purchase needs the workspace id.", "INVALID_ACCOUNT_TOKEN")
            return
        }
        Task { @MainActor in
            guard !self.isPurchasing else {
                call.reject("A purchase is already in progress.", "BUSY")
                return
            }
            self.isPurchasing = true
            defer { self.isPurchasing = false }
            do {
                guard let product = try await Product.products(for: [productId]).first else {
                    call.reject("The App Store does not offer this product.", "PRODUCT_UNAVAILABLE")
                    return
                }
                switch try await self.buy(product, options: [.appAccountToken(token)]) {
                case .success(let signed):
                    call.resolve(["status": "purchased", "transaction": Self.describe(signed)])
                case .pending:
                    // Waiting for somebody else (Ask to Buy). It arrives as an update.
                    call.resolve(["status": "pending"])
                case .userCancelled:
                    call.resolve(["status": "cancelled"])
                @unknown default:
                    call.reject("Unknown purchase result.", "UNKNOWN_RESULT")
                }
            } catch {
                Self.reject(call, error)
            }
        }
    }

    /// Asks the App Store again, then returns what this Apple Account is entitled to now.
    @objc func restore(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
                var transactions: [JSObject] = []
                for await signed in Transaction.currentEntitlements {
                    transactions.append(Self.describe(signed))
                }
                call.resolve(["status": "restored", "transactions": transactions])
            } catch StoreKitError.userCancelled {
                call.resolve(["status": "cancelled"])
            } catch {
                Self.reject(call, error)
            }
        }
    }

    /// Hands over every unfinished transaction, and every later one as it arrives.
    /// Calling it again starts over, which is what a reloaded page needs.
    @objc func startTransactionUpdates(_ call: CAPPluginCall) {
        Task { @MainActor in
            self.updates?.cancel()
            self.updates = Task { [weak self] in
                for await signed in Transaction.updates {
                    await self?.handOver(signed)
                }
            }
            // `updates` replays unfinished transactions only to a listener that is
            // there at launch. This one starts later, so they are read here. One
            // that comes both ways is submitted once (storeKit.ts).
            for await signed in Transaction.unfinished {
                self.handOver(signed)
            }
            call.resolve()
        }
    }

    /// Only after the backend accepted the transaction. An id that is not waiting is no error.
    @objc func finish(_ call: CAPPluginCall) {
        guard let id = call.getString("transactionId").flatMap({ UInt64($0) }) else {
            call.reject("A transaction id is needed.", "INVALID_TRANSACTION_ID")
            return
        }
        Task {
            for await signed in Transaction.unfinished where signed.unsafePayloadValue.id == id {
                await signed.unsafePayloadValue.finish()
                call.resolve(["finished": true])
                return
            }
            call.resolve(["finished": false])
        }
    }

    // MARK: - Helpers

    @MainActor
    private func buy(_ product: Product, options: Set<Product.PurchaseOption>) async throws -> Product.PurchaseResult {
        if #available(iOS 17.0, *), let scene = bridge?.viewController?.view.window?.windowScene {
            return try await product.purchase(confirmIn: scene, options: options)
        }
        return try await product.purchase(options: options)
    }

    @MainActor
    private func handOver(_ signed: VerificationResult<Transaction>) {
        notifyListeners(Self.transactionEvent, data: Self.describe(signed))
    }

    // The payload is read without StoreKit's own verdict on purpose: these fields
    // only label the signed text, and the backend judges the text itself.
    private static func describe(_ signed: VerificationResult<Transaction>) -> JSObject {
        let transaction = signed.unsafePayloadValue
        return [
            "transactionId": String(transaction.id),
            "productId": transaction.productID,
            "signedTransaction": signed.jwsRepresentation
        ]
    }

    private static func describe(_ product: Product) -> JSObject {
        var described: JSObject = [
            "id": product.id,
            "displayName": product.displayName,
            "displayPrice": product.displayPrice
        ]
        if let period = product.subscription?.subscriptionPeriod {
            described["periodUnit"] = name(of: period.unit)
            described["periodCount"] = period.value
        }
        return described
    }

    private static func name(of unit: Product.SubscriptionPeriod.Unit) -> String {
        switch unit {
        case .day: return "day"
        case .week: return "week"
        case .month: return "month"
        case .year: return "year"
        @unknown default: return "unknown"
        }
    }

    private static func reject(_ call: CAPPluginCall, _ error: Error) {
        let code: String
        switch error {
        case StoreKitError.networkError: code = "NETWORK"
        case StoreKitError.notAvailableInStorefront: code = "NOT_AVAILABLE_IN_STOREFRONT"
        case Product.PurchaseError.purchaseNotAllowed: code = "PURCHASE_NOT_ALLOWED"
        case Product.PurchaseError.productUnavailable: code = "PRODUCT_UNAVAILABLE"
        default: code = "STOREKIT_ERROR"
        }
        call.reject(error.localizedDescription, code)
    }
}
