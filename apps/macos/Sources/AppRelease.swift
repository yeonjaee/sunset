import Foundation

/// Only builds configured for one of these two channels may install updates.
struct ReleaseChannel: Equatable {
    let repository: String
    let isPrivate: Bool
    static let current = ReleaseChannel(info: Bundle.main.infoDictionary ?? [:])

    init?(info: [String: Any]) {
        guard let repo = info["SunsetRepository"] as? String,
              repo.wholeMatch(of: #/[A-Za-z0-9_-]+\/[A-Za-z0-9_-][A-Za-z0-9_.-]*/#) != nil else { return nil }
        repository = repo
        isPrivate = info["SunsetPrivateSync"] as? Bool == true
        if isPrivate {
            guard info["SunsetPublicRelease"] == nil, info["SunsetDataURL"] == nil else { return nil }
        } else {
            guard info["SunsetPublicRelease"] as? Bool == true,
                  info["SunsetPrivateSync"] == nil,
                  info["SunsetDataURL"] as? String == "https://raw.githubusercontent.com/\(repo)/main/data/sunset.json"
            else { return nil }
        }
    }

    // Public builds never consult gh, the browser's cookies or a credential store.
    static let anonymous: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.urlCache = nil
        config.timeoutIntervalForResource = 120
        return URLSession(configuration: config)
    }()

    func read(assetID: Int? = nil, limit: Int, session: URLSession) async throws -> Data {
        let endpoint = assetID.map { "releases/assets/\($0)" } ?? "releases/latest"
        let accept = assetID == nil ? "application/vnd.github+json" : "application/octet-stream"
        if isPrivate {
            let request = try PrivateSync.request(repository: repository, endpoint: endpoint, accept: accept)
            return try PrivateSync.read(request, limit: limit, timeout: 120)
        }
        guard let url = URL(string: "https://api.github.com/repos/\(repository)/\(endpoint)") else {
            throw URLError(.badURL)
        }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30)
        request.setValue(accept, forHTTPHeaderField: "Accept")
        request.setValue("Sunset-macOS", forHTTPHeaderField: "User-Agent")
        let (bytes, response) = try await session.bytes(for: request)
        guard let http = response as? HTTPURLResponse, http.statusCode == 200,
              http.url?.scheme == "https", http.expectedContentLength <= limit else {
            throw URLError(.badServerResponse)
        }
        var data = Data()
        for try await byte in bytes {
            guard data.count < limit else { throw CocoaError(.fileReadCorruptFile) }
            data.append(byte)
        }
        return data
    }
}

struct AppRelease {
    let channel: ReleaseChannel
    let manifest: UpdateManifest
    let archiveID: Int
    var notes: URL? { URL(string: "https://github.com/\(channel.repository)/releases/tag/v\(manifest.version)") }

    private struct Release: Decodable {
        struct Asset: Decodable {
            let id: Int
            let name: String
            let size: Int
        }
        let tag_name: String
        let draft: Bool
        let prerelease: Bool
        let assets: [Asset]

        func asset(_ name: String, limit: Int) throws -> Asset {
            let matches = assets.filter { $0.name == name }
            guard matches.count == 1, let asset = matches.first, asset.id > 0,
                  (1...limit).contains(asset.size) else { throw CocoaError(.fileReadCorruptFile) }
            return asset
        }
    }

    static func latest(channel: ReleaseChannel, key: String,
                       session: URLSession = ReleaseChannel.anonymous) async throws -> AppRelease {
        let metadata = try await channel.read(limit: 1024 * 1024, session: session)
        return try await resolve(metadata, channel: channel, key: key) { id, size in
            try await channel.read(assetID: id, limit: size, session: session)
        }
    }

    // Only use numeric asset IDs from the release. Ignore supplied download URLs.
    static func resolve(_ metadata: Data, channel: ReleaseChannel, key: String,
                        download: (Int, Int) async throws -> Data) async throws -> AppRelease {
        let release = try JSONDecoder().decode(Release.self, from: metadata)
        guard !release.draft, !release.prerelease else { throw CocoaError(.fileReadCorruptFile) }
        let info = try release.asset("Sunset-update.json", limit: UpdateManifest.maxManifestSize)
        let archive = try release.asset("Sunset.zip", limit: UpdateManifest.maxArchiveSize)
        guard archive.id != info.id else { throw CocoaError(.fileReadCorruptFile) }
        let data = try await download(info.id, info.size)
        let manifest = try UpdateManifest.verify(data, publicKey: key, tag: release.tag_name)
        guard data.count == info.size, manifest.size == archive.size else { throw CocoaError(.fileReadCorruptFile) }
        return AppRelease(channel: channel, manifest: manifest, archiveID: archive.id)
    }

    func download(session: URLSession = ReleaseChannel.anonymous) async throws -> Data {
        try await channel.read(assetID: archiveID, limit: manifest.size, session: session)
    }
}
