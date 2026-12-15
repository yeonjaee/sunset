import CryptoKit
import Foundation

// Only the Mac synchronizer writes receipts. A timestamp alone cannot tie a
// successful network check to the current bytes after a manual import.
enum CatalogCache {
    static let file = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("Sunset/sunset.json")
    private static var receiptURL: URL { file.deletingLastPathComponent().appendingPathComponent("sync.json") }
    private struct Receipt: Codable {
        let digest: Data
        let checkedAt: Date
    }

    static func recordSync(_ data: Data) {
        let receipt = Receipt(digest: Data(SHA256.hash(data: data)), checkedAt: Date())
        try? JSONEncoder().encode(receipt).write(to: receiptURL, options: .atomic)
    }

    static func verifiedCopy() -> (data: Data, checkedAt: Date)? {
        guard let bytes = try? Data(contentsOf: receiptURL),
              let receipt = try? JSONDecoder().decode(Receipt.self, from: bytes),
              let data = try? Data(contentsOf: file),
              Data(SHA256.hash(data: data)) == receipt.digest else { return nil }
        return (data, receipt.checkedAt)
    }
}
