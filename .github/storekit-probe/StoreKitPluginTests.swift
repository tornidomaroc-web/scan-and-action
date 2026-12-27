import StoreKit
import StoreKitTest
import WebKit
import XCTest

// Runs inside the real app in a simulator, against Apple's local test store
// (Pro.storekit). Each test drives the app's own page: src/native/storeKit.ts,
// built from this commit as window.SAStoreKit, calls StoreKitPlugin.swift, which
// calls StoreKit. `accept` stands in for the backend. No Apple account, no
// network, no money.
final class StoreKitPluginTests: XCTestCase {
    private static let monthly = "com.scanaction.app.pro.monthly"
    private static let yearly = "com.scanaction.app.pro.yearly"
    private static let workspace = "0b0f6a52-6c1e-4d5a-9a57-1f0c3a1f7e11"

    private struct PageNeverLoaded: Error {}

    private var session: SKTestSession!
    private var page: WKWebView!

    @MainActor
    override func setUp() async throws {
        let store = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "Pro", withExtension: "storekit"))
        session = try SKTestSession(contentsOf: store)
        session.resetToDefaultState()
        session.disableDialogs = true
        session.clearTransactions()
        page = try await loadedPage()
        _ = try await js("window.seen = []; window.answer = true; window.accept = async (s) => { window.seen.push(s); return window.answer; }; return true;")
    }

    @MainActor
    override func tearDown() async throws {
        _ = try? await js("if (window.stop) { await window.stop(); window.stop = null; } return true;")
        session.clearTransactions()
    }

    @MainActor
    func testLoadsTheTwoProducts() async throws {
        let products = try await js("return JSON.stringify(await SAStoreKit.loadProducts());")
        let list = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(products.utf8)) as? [[String: Any]])
        print("PROBE products \(products)")
        XCTAssertEqual(list.map { $0["id"] as? String }, [Self.monthly, Self.yearly])
        XCTAssertEqual(list.map { $0["displayPrice"] as? String }, ["$9.00", "$59.00"])
        XCTAssertEqual(list.map { $0["periodUnit"] as? String }, ["month", "year"])
    }

    @MainActor
    func testPurchaseCarriesTheWorkspaceAndIsFinishedOnlyAfterTheAnswer() async throws {
        _ = try await js("window.answer = false; return true;")
        let refused = try await buy(workspace: Self.workspace)
        XCTAssertEqual(refused, #"{"kind":"not_accepted"}"#)
        let waiting = await unfinished()
        XCTAssertEqual(waiting.count, 1, "a refused transaction must stay unfinished")
        let signed = try await seen()
        XCTAssertEqual(signed.count, 1)
        XCTAssertEqual(signed.first?["productId"] as? String, Self.monthly)
        XCTAssertEqual((signed.first?["appAccountToken"] as? String)?.lowercased(), Self.workspace)

        // The backend is back: listening hands the same transaction over again.
        _ = try await js("window.seen = []; window.answer = true; window.stop = await SAStoreKit.listenForTransactions(window.accept); return true;")
        try await eventually("the refused transaction is handed over again") { try await self.seen().count == 1 }
        try await eventually("an accepted transaction is finished") { await self.unfinished().isEmpty }
        print("PROBE purchase token=\(signed.first?["appAccountToken"] ?? "none") environment=\(signed.first?["environment"] ?? "none")")
    }

    @MainActor
    func testPurchaseWithoutAWorkspaceIsRefusedBeforeApplesSheet() async throws {
        let outcome = try await buy(workspace: "not-a-workspace")
        XCTAssertEqual(outcome, #"{"kind":"failed","reason":"INVALID_ACCOUNT_TOKEN"}"#)
        XCTAssertTrue(session.allTransactions().isEmpty)
    }

    @MainActor
    func testRestoreReturnsWhatWasBought() async throws {
        let bought = try await buy(workspace: Self.workspace)
        XCTAssertEqual(bought, #"{"kind":"accepted"}"#)
        let waiting = await unfinished()
        XCTAssertTrue(waiting.isEmpty)
        _ = try await js("window.seen = []; return true;")
        let restored = try await js("return JSON.stringify(await SAStoreKit.restorePurchases(window.accept));")
        print("PROBE restore \(restored)")
        XCTAssertEqual(restored, #"{"kind":"restored","found":1,"accepted":1}"#)
        let signed = try await seen()
        XCTAssertEqual((signed.first?["appAccountToken"] as? String)?.lowercased(), Self.workspace)
    }

    @MainActor
    func testAPurchaseMadeOutsideTheAppArrivesAsAnUpdate() async throws {
        _ = try await js("window.stop = await SAStoreKit.listenForTransactions(window.accept); return true;")
        let before = try await seen()
        XCTAssertTrue(before.isEmpty)
        try await session.buyProduct(identifier: Self.yearly)
        try await eventually("the update reaches JavaScript") { try await self.seen().count == 1 }
        try await eventually("and is finished once accepted") { await self.unfinished().isEmpty }
        let signed = try await seen()
        XCTAssertEqual(signed.first?["productId"] as? String, Self.yearly)
        XCTAssertNil(signed.first?["appAccountToken"], "a purchase made outside the app names no workspace")
        print("PROBE update token=\(signed.first?["appAccountToken"] ?? "none")")
    }

    // MARK: - Helpers

    @MainActor
    private func buy(workspace: String) async throws -> String {
        try await js("return JSON.stringify(await SAStoreKit.purchasePro(SAStoreKit.PRO_MONTHLY_PRODUCT_ID, '\(workspace)', window.accept));")
    }

    /// What `accept` was given, decoded. The signed text itself is never printed.
    @MainActor
    private func seen() async throws -> [[String: Any]] {
        let raw = try await js("return JSON.stringify(window.seen);")
        let signed = try XCTUnwrap(try JSONSerialization.jsonObject(with: Data(raw.utf8)) as? [String])
        return try signed.map { text in
            var body = String(text.split(separator: ".")[1])
                .replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
            while body.count % 4 != 0 { body += "=" }
            let data = try XCTUnwrap(Data(base64Encoded: body))
            return try XCTUnwrap(try JSONSerialization.jsonObject(with: data) as? [String: Any])
        }
    }

    private func unfinished() async -> [UInt64] {
        var ids: [UInt64] = []
        for await signed in Transaction.unfinished { ids.append(signed.unsafePayloadValue.id) }
        return ids
    }

    @MainActor
    private func eventually(_ what: String, _ check: @MainActor () async throws -> Bool) async throws {
        for _ in 0 ..< 60 {
            if try await check() { return }
            try await Task.sleep(nanoseconds: 500_000_000)
        }
        XCTFail("not within 30 s: \(what)")
    }

    @MainActor
    private func js(_ body: String) async throws -> String {
        let value = try await page.callAsyncJavaScript(body, arguments: [:], in: nil, contentWorld: .page)
        return value as? String ?? String(describing: value ?? "nothing")
    }

    @MainActor
    private func loadedPage() async throws -> WKWebView {
        for _ in 0 ..< 120 {
            let windows = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap(\.windows)
            if let found = windows.lazy.compactMap({ Self.webView(in: $0) }).first,
               let ready = try? await found.callAsyncJavaScript(
                "return document.readyState === 'complete' && !!window.SAStoreKit && window.Capacitor.getPlatform() === 'ios';",
                arguments: [:], in: nil, contentWorld: .page) as? Bool, ready {
                return found
            }
            try await Task.sleep(nanoseconds: 500_000_000)
        }
        throw PageNeverLoaded()
    }

    @MainActor
    private static func webView(in view: UIView) -> WKWebView? {
        if let found = view as? WKWebView { return found }
        return view.subviews.lazy.compactMap { webView(in: $0) }.first
    }
}
