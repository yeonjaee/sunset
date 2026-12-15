import CryptoKit
import Foundation

private final class MockReleaseAPI: URLProtocol {
    static var responses = [String: Data]()
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        let root = "https://api.github.com/repos/owner/repo/releases/"
        let url = request.url!
        precondition(url.absoluteString.hasPrefix(root))
        precondition(request.value(forHTTPHeaderField: "Authorization") == nil)
        let path = String(url.absoluteString.dropFirst(root.count))
        let expected = path == "latest" ? "application/vnd.github+json" : "application/octet-stream"
        precondition(request.value(forHTTPHeaderField: "Accept") == expected)
        let data = Self.responses[path]
        let response = HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200,
                                       httpVersion: nil, headerFields: nil)!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        if let data { client?.urlProtocol(self, didLoad: data) }
        client?.urlProtocolDidFinishLoading(self)
    }
    override func stopLoading() {}
}

func testUpdateManifest() async throws {
    let key = Curve25519.Signing.PrivateKey()
    let publicKey = key.publicKey.rawRepresentation.base64EncodedString()
    let archive = Data("test archive".utf8)
    let signed = try UpdateManifest.signed(version: "0.10.1", build: 11, archive: archive, key: key)
    let tag = "v0.10.1"
    let manifest = try UpdateManifest.verify(signed, publicKey: publicKey, tag: tag)
    try manifest.verifyArchive(archive)
    precondition(manifest.size == archive.count)
    precondition(manifest.isNewer(than: "0.9.99", build: 10))
    precondition(!manifest.isNewer(than: "0.10.1", build: 10))
    precondition(!manifest.isNewer(than: "0.11.0", build: 10))
    precondition(!manifest.isNewer(than: "0.1.0", build: 11))
    precondition(!manifest.isNewer(than: "0.1.0", build: 12))
    precondition(!manifest.isNewer(than: "invalid", build: 1))

    func reject<T>(_ operation: @autoclosure () throws -> T) {
        do { _ = try operation() } catch { return }
        preconditionFailure("Unexpectedly accepted an invalid update")
    }
    reject(try manifest.verifyArchive(archive.dropLast()))
    reject(try manifest.verifyArchive(Data("fake archive".utf8)))
    reject(try UpdateManifest.verify(signed, publicKey: publicKey, tag: "v0.10.2"))
    let otherKey = Curve25519.Signing.PrivateKey().publicKey.rawRepresentation.base64EncodedString()
    reject(try UpdateManifest.verify(signed, publicKey: otherKey, tag: tag))
    reject(try UpdateManifest.verify(signed, publicKey: "!", tag: tag))
    reject(try UpdateManifest.verify(Data(repeating: 0, count: 4097), publicKey: publicKey, tag: tag))

    let assets: [[String: Any]] = [
        ["id": 1, "name": "Sunset-update.json", "size": signed.count],
        ["id": 2, "name": "Sunset.zip", "size": archive.count]
    ]
    let repo = "owner/repo"
    let info: [String: Any] = ["SunsetRepository": repo, "SunsetPublicRelease": true,
                                "SunsetDataURL": "https://raw.githubusercontent.com/owner/repo/main/data/sunset.json"]
    let channel = ReleaseChannel(info: info)!
    let preview = ReleaseChannel(info: ["SunsetRepository": repo, "SunsetPrivateSync": true])!
    precondition(!channel.isPrivate && preview.isPrivate && channel != preview)
    precondition(ReleaseChannel(info: ["SunsetRepository": repo]) == nil)
    for (field, bad) in [("SunsetPrivateSync", true as Any), ("SunsetDataURL", "https://example.com"),
                         ("SunsetPublicRelease", false), ("SunsetRepository", "../repo")] {
        var invalid = info
        invalid[field] = bad
        precondition(ReleaseChannel(info: invalid) == nil)
    }
    func resolve(_ files: [[String: Any]], draft: Bool = false, beta: Bool = false) async throws -> AppRelease {
        let metadata = try JSONSerialization.data(withJSONObject: [
            "assets": files, "draft": draft, "prerelease": beta, "tag_name": tag
        ])
        return try await AppRelease.resolve(metadata, channel: channel, key: publicKey) { id, size in
            precondition(id == 1 && size == signed.count)
            return signed
        }
    }
    let release = try await resolve(assets)
    precondition(release.archiveID == 2 && release.notes?.absoluteString == "https://github.com/owner/repo/releases/tag/v0.10.1")
    for (files, draft, beta) in [(assets, true, false), (assets, false, true),
                                ([assets[0]], false, false), (assets + [assets[1]], false, false),
                                ([assets[0], ["id": 2, "name": "Sunset.zip", "size": archive.count + 1]], false, false)] {
        let invalid = try? await resolve(files, draft: draft, beta: beta)
        precondition(invalid == nil)
    }

    let config = URLSessionConfiguration.ephemeral
    config.protocolClasses = [MockReleaseAPI.self]
    let session = URLSession(configuration: config)
    defer { session.invalidateAndCancel() }
    let metadata = try JSONSerialization.data(withJSONObject: [
        "assets": assets, "draft": false, "prerelease": false, "tag_name": tag
    ])
    MockReleaseAPI.responses = ["latest": metadata, "assets/1": signed, "assets/2": archive]
    let remote = try await AppRelease.latest(channel: channel, key: publicKey, session: session)
    try remote.manifest.verifyArchive(try await remote.download(session: session))
    MockReleaseAPI.responses["assets/2"] = archive + Data([0])
    let oversized = try? await remote.download(session: session)
    precondition(oversized == nil)
    MockReleaseAPI.responses = [:]
    let absent = try? await AppRelease.latest(channel: channel, key: publicKey, session: session)
    precondition(absent == nil)
    print("PASS · anonymous release requests, channel isolation, missing and oversized assets")

    var envelope = try JSONDecoder().decode([String: Data].self, from: signed)
    envelope["signature"] = Data(repeating: 0, count: 64)
    let forged = try JSONEncoder().encode(envelope)
    reject(try UpdateManifest.verify(forged, publicKey: publicKey, tag: tag))

    // Even a signed release must satisfy the app's version and size limits.
    func invalid(version: String = "0.10.1", build: Int = 11, size: Int = 12) throws {
        let fields: [String: Any] = ["version": version, "build": build, "size": size,
                                     "sha256": Data(SHA256.hash(data: archive)).base64EncodedString()]
        let payload = try JSONSerialization.data(withJSONObject: fields)
        let signature = try key.signature(for: payload)
        let data = try JSONEncoder().encode(["payload": payload, "signature": signature])
        reject(try UpdateManifest.verify(data, publicKey: publicKey, tag: "v" + version))
    }
    for version in ["", "1.0", "1..2", "1.2.3.4", "1.2.3-beta", "01.2.3", "0.-1.0", "+1.0.1", "1.0.1\n"] {
        try invalid(version: version)
    }
    try invalid(build: 0)
    try invalid(size: 0)
    try invalid(size: UpdateManifest.maxArchiveSize + 1)
    print("PASS · signed release metadata, archive integrity, strict versions and downgrade prevention")
}

@MainActor
func testUpdateSwap() async throws {
    let manager = FileManager.default
    let root = manager.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? manager.removeItem(at: root) }
    let update = UpdateInstaller(installed: root.appendingPathComponent("Sunset.app"),
                                 directory: root.appendingPathComponent("stage"))
    for success in [false, true] {
        try manager.createDirectory(at: update.directory, withIntermediateDirectories: true)
        try Data("old".utf8).write(to: update.installed)
        try Data("new".utf8).write(to: update.staged)
        let result = try await update.replace {
            precondition((try? Data(contentsOf: update.installed)) == Data("new".utf8))
            precondition((try? Data(contentsOf: update.staged)) == Data("old".utf8))
            return success
        }
        let installed = try Data(contentsOf: update.installed)
        precondition(result == success && installed == Data((success ? "new" : "old").utf8))
        precondition(!manager.fileExists(atPath: update.directory.path))
    }
    print("PASS · atomic update, failed launch rollback and staging cleanup")
}
