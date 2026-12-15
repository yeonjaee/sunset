import CryptoKit
import Darwin
import Foundation

@main
enum SignUpdate {
    typealias Key = Curve25519.Signing.PrivateKey

    static func main() {
        do {
            let args = Array(CommandLine.arguments.dropFirst())
            if args == ["init"] {
                print(try signingKey(create: true).publicKey.rawRepresentation.base64EncodedString())
            } else if args.count == 4, args[0] == "sign" {
                try sign(app: URL(fileURLWithPath: args[1]), archive: URL(fileURLWithPath: args[2]),
                         output: URL(fileURLWithPath: args[3]))
            } else {
                fputs("Usage: sign-update init | sign Sunset.app Sunset.zip Sunset-update.json\n", stderr)
                exit(2)
            }
        } catch {
            fputs("Signing failed. Check the release key, permissions and update inputs.\n", stderr)
            exit(1)
        }
    }

    private static func signingKey(create: Bool) throws -> Key {
        let manager = FileManager.default
        let folder = manager.homeDirectoryForCurrentUser.appendingPathComponent(".config/sunset-release")
        if create {
            try manager.createDirectory(at: folder, withIntermediateDirectories: true,
                                        attributes: [.posixPermissions: 0o700])
        }
        let directory = open(folder.path, O_RDONLY | O_DIRECTORY | O_NOFOLLOW)
        guard directory >= 0 else { throw CocoaError(.fileReadNoPermission) }
        defer { close(directory) }
        var info = stat()
        guard fstat(directory, &info) == 0, info.st_uid == getuid(), info.st_mode & 0o777 == 0o700 else {
            throw CocoaError(.fileReadNoPermission)
        }
        let name = "ed25519.key"
        if create {
            let fd = openat(directory, name, O_WRONLY | O_NOFOLLOW | O_CREAT | O_EXCL, 0o600)
            if fd >= 0 {
                let handle = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
                let key = Key()
                try handle.write(contentsOf: key.rawRepresentation)
                try handle.close()
                return key
            }
            guard errno == EEXIST else { throw CocoaError(.fileWriteNoPermission) }
        }
        let fd = openat(directory, name, O_RDONLY | O_NOFOLLOW | O_NONBLOCK)
        guard fd >= 0 else { throw CocoaError(.fileReadNoPermission) }
        let handle = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
        guard fstat(fd, &info) == 0, info.st_uid == getuid(), info.st_mode & S_IFMT == S_IFREG,
              info.st_mode & 0o777 == 0o600, info.st_nlink == 1, info.st_size == 32,
              let bytes = try handle.read(upToCount: 32) else { throw CocoaError(.fileReadNoPermission) }
        return try Key(rawRepresentation: bytes)
    }

    private static func sign(app: URL, archive: URL, output: URL) throws {
        let key = try signingKey(create: false)
        let data = try Data(contentsOf: app.appendingPathComponent("Contents/Info.plist"))
        guard let info = try PropertyListSerialization.propertyList(from: data, format: nil) as? [String: Any],
              info["CFBundleIdentifier"] as? String == "org.sunset-models.Sunset",
              info["SunsetUpdatePublicKey"] as? String == key.publicKey.rawRepresentation.base64EncodedString(),
              let version = info["CFBundleShortVersionString"] as? String,
              let number = info["CFBundleVersion"] as? String, let build = Int(number), String(build) == number,
              output.lastPathComponent == "Sunset-update.json" else { throw CocoaError(.fileReadCorruptFile) }
        let zip = try Data(contentsOf: archive, options: .mappedIfSafe)
        let manifest = try UpdateManifest.signed(version: version, build: build, archive: zip, key: key)
        try manifest.write(to: output, options: .atomic)
    }
}
