import Foundation

struct Snapshot {
    let catalog: Catalog
    let origin: String
    let checkedAt: Date?

    // Deliberately ignore the working directory, environment, and tool arguments.
    // Standalone installs default to the snapshot next to the executable.
    static func load() throws -> Snapshot {
        guard let executable = Bundle.main.executableURL else { throw CocoaError(.fileReadUnknown) }
        let directory = executable.resolvingSymlinksInPath().deletingLastPathComponent()
        let contents = directory.deletingLastPathComponent()
        let inApp = directory.lastPathComponent == "Helpers" && contents.lastPathComponent == "Contents"
            && contents.deletingLastPathComponent().pathExtension == "app"
        let snapshotURL = (inApp ? contents.appendingPathComponent("Resources") : directory)
            .appendingPathComponent("sunset.json")
        let bundled = try? Catalog.read(Data(contentsOf: snapshotURL))
        if inApp || CommandLine.arguments.dropFirst().first == "--use-app-cache" {
            if let copy = CatalogCache.verifiedCopy(),
               let cached = try? Catalog.read(copy.data),
               cached.updatedAt >= (bundled?.updatedAt ?? "") {
                return Snapshot(catalog: cached, origin: "app_cache", checkedAt: copy.checkedAt)
            }
        }
        guard let bundled else { throw CocoaError(.fileReadCorruptFile) }
        return Snapshot(catalog: bundled, origin: "bundled", checkedAt: nil)
    }

    func answer(_ arguments: [String: Any], now: Date) throws -> [String: Any] {
        let rows = try ModelLookup.check(arguments: arguments, catalog: catalog, now: now)
        let iso = ISO8601DateFormatter()
        var response: [String: Any] = [
            "asOf": iso.string(from: now), "timeZone": TimeZone.current.identifier,
            "source": origin, "updatedAt": catalog.updatedAt,
            "checkedAt": NSNull(), "results": rows
        ]
        if let checkedAt, checkedAt <= now {
            response["checkedAt"] = iso.string(from: checkedAt)
            if now.timeIntervalSince(checkedAt) > 86400 {
                response["warning"] = "Last sync was over 24 hours ago. Verify dates with provider notices."
            }
        } else {
            response["warning"] = "Last sync unknown. This is a local snapshot. Verify dates with provider notices."
        }
        return response
    }
}
