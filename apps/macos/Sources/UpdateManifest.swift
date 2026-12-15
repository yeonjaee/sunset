import CryptoKit
import Foundation

/// The signature covers the exact payload bytes, independent of JSON key ordering.
struct UpdateManifest: Codable {
    static let maxArchiveSize = 64 * 1024 * 1024
    static let maxManifestSize = 4096

    let version: String
    let build: Int
    let size: Int
    private let sha256: Data

    private struct Envelope: Codable {
        let payload: Data
        let signature: Data
    }

    private static func components(_ version: String) -> [Int]? {
        let parts = version.split(separator: ".", omittingEmptySubsequences: false)
        guard parts.count == 3 else { return nil }
        var values = [Int]()
        for part in parts {
            guard let value = Int(part), value >= 0, String(value) == part else { return nil }
            values.append(value)
        }
        return values
    }

    func isNewer(than version: String, build: Int) -> Bool {
        guard self.build > build, build > 0,
              let current = Self.components(version), let next = Self.components(self.version)
        else { return false }
        return current.lexicographicallyPrecedes(next)
    }

    static func verify(_ data: Data, publicKey: String, tag: String) throws -> UpdateManifest {
        guard data.count <= maxManifestSize, let raw = Data(base64Encoded: publicKey) else {
            throw CocoaError(.fileReadCorruptFile)
        }
        let key = try Curve25519.Signing.PublicKey(rawRepresentation: raw)
        let envelope = try JSONDecoder().decode(Envelope.self, from: data)
        guard key.isValidSignature(envelope.signature, for: envelope.payload) else {
            throw CocoaError(.fileReadCorruptFile)
        }
        let manifest = try JSONDecoder().decode(Self.self, from: envelope.payload)
        guard tag == "v" + manifest.version, components(manifest.version) != nil,
              manifest.build > 0, (1...maxArchiveSize).contains(manifest.size),
              manifest.sha256.count == SHA256.byteCount else {
            throw CocoaError(.fileReadCorruptFile)
        }
        return manifest
    }

    func verifyArchive(_ data: Data) throws {
        guard data.count == size, Data(SHA256.hash(data: data)) == sha256 else {
            throw CocoaError(.fileReadCorruptFile)
        }
    }

    static func signed(version: String, build: Int, archive: Data,
                       key: Curve25519.Signing.PrivateKey) throws -> Data {
        guard components(version) != nil, build > 0, (1...maxArchiveSize).contains(archive.count) else {
            throw CocoaError(.fileReadCorruptFile)
        }
        let manifest = Self(version: version, build: build, size: archive.count, sha256: Data(SHA256.hash(data: archive)))
        let payload = try JSONEncoder().encode(manifest)
        return try JSONEncoder().encode(Envelope(payload: payload, signature: key.signature(for: payload)))
    }
}
