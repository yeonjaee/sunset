import Foundation
import Darwin

/// Staging and the installed app must share a volume for an atomic swap.
struct UpdateInstaller {
    let installed: URL
    let directory: URL
    var staged: URL { directory.appendingPathComponent("Sunset.app") }

    static func canReplace(_ app: URL) -> Bool {
        let manager = FileManager.default
        let applications = manager.urls(for: .applicationDirectory, in: [.localDomainMask, .userDomainMask])
        return applications.contains { app.path.hasPrefix($0.path + "/") }
            && app.resolvingSymlinksInPath().path == app.path
            && app.pathExtension == "app"
            && manager.isWritableFile(atPath: app.deletingLastPathComponent().path)
    }

    static func prepare(archive: Data, installed: URL, release: AppRelease, key: String) throws -> Self {
        try release.manifest.verifyArchive(archive)
        let manager = FileManager.default
        let folder = try manager.url(for: .itemReplacementDirectory, in: .userDomainMask,
                                     appropriateFor: installed, create: true).resolvingSymlinksInPath()
        let update = Self(installed: installed, directory: folder)
        do {
            try manager.setAttributes([.posixPermissions: 0o700], ofItemAtPath: folder.path)
            let zip = folder.appendingPathComponent("Sunset.zip")
            try archive.write(to: zip, options: .withoutOverwriting)
            try run("/usr/bin/ditto", ["-x", "-k", zip.path, folder.path])
            try update.validate(release, key: key)
            let current = try Data(contentsOf: installed.appendingPathComponent("Contents/Info.plist"))
            guard let info = try PropertyListSerialization.propertyList(from: current, format: nil) as? [String: Any],
                  info["CFBundleIdentifier"] as? String == "org.sunset-models.Sunset",
                  ReleaseChannel(info: info) == release.channel,
                  info["SunsetUpdatePublicKey"] as? String == key,
                  let version = info["CFBundleShortVersionString"] as? String,
                  let number = info["CFBundleVersion"] as? String, let build = Int(number),
                  release.manifest.isNewer(than: version, build: build) else { throw CocoaError(.fileReadCorruptFile) }
            return update
        } catch {
            update.discard()
            throw error
        }
    }

    private static func run(_ executable: String, _ arguments: [String]) throws {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: executable)
        process.arguments = arguments
        process.standardInput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        try process.run()
        process.waitUntilExit()
        guard process.terminationStatus == 0 else { throw CocoaError(.fileReadCorruptFile) }
    }

    private func validate(_ release: AppRelease, key: String) throws {
        let plist = staged.appendingPathComponent("Contents/Info.plist")
        let binary = staged.appendingPathComponent("Contents/MacOS/Sunset")
        guard staged.resolvingSymlinksInPath().path == staged.path,
              binary.resolvingSymlinksInPath().path == binary.path,
              plist.resolvingSymlinksInPath().path == plist.path,
              FileManager.default.isExecutableFile(atPath: binary.path),
              let info = try PropertyListSerialization.propertyList(from: Data(contentsOf: plist), format: nil) as? [String: Any],
              info["CFBundleIdentifier"] as? String == "org.sunset-models.Sunset",
              info["CFBundleExecutable"] as? String == "Sunset",
              info["CFBundleShortVersionString"] as? String == release.manifest.version,
              info["CFBundleVersion"] as? String == String(release.manifest.build),
              ReleaseChannel(info: info) == release.channel,
              info["SunsetUpdatePublicKey"] as? String == key else { throw CocoaError(.fileReadCorruptFile) }
        try Self.run("/usr/bin/codesign", ["--verify", "--strict", "--deep", "--all-architectures", staged.path])
    }

    func discard() { try? FileManager.default.removeItem(at: directory) }

    // Keep the previous bundle and its running process until the replacement
    // confirms it has launched. Never delete the backup if the reverse swap fails.
    @MainActor
    func replace(launch: () async -> Bool) async throws -> Bool {
        guard renamex_np(installed.path, staged.path, UInt32(RENAME_SWAP)) == 0 else {
            discard()
            throw CocoaError(.fileWriteNoPermission)
        }
        let ready = await launch()
        if !ready && renamex_np(installed.path, staged.path, UInt32(RENAME_SWAP)) != 0 {
            throw CocoaError(.fileWriteUnknown)
        }
        discard()
        return ready
    }
}
