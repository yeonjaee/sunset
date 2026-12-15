import Combine
import CryptoKit
import Foundation
import ServiceManagement

protocol BackgroundAgent: AnyObject {
    var status: SMAppService.Status { get }
    func register() throws
    func unregister() async throws
}

extension SMAppService: BackgroundAgent {}

@MainActor
final class BackgroundSync: ObservableObject {
    private static let label = "org.sunset-models.Sunset.sync"
    private static let plist = label + ".plist"
    private static let service = SMAppService.agent(plistName: plist)
    private static let preference = "backgroundSyncRequested"
    private static let verified = "backgroundSyncVerifiedBuild"
    private static let challenge = "backgroundSyncLaunchChallenge"
    private static let receipt = "backgroundSyncLaunchReceipt"

    static let shared = BackgroundSync(agent: service, defaults: .standard, build: installedBuild(),
                                       waitForLaunch: confirmLaunch)

    // RunAtLoad should start the agent even when the GUI holds the sync lock.
    // After an ad hoc update macOS can keep the previous signature until a
    // second launch request. Give it that chance before replacing the job.
    private static func confirmLaunch(_ confirmed: () -> Bool) async -> Bool {
        // launchd normally spaces launches of the same job by at least 10s.
        // Unregistering any earlier can cancel the queued second launch.
        for tick in 0..<60 {
            if confirmed() { return true }
            if tick == 8 {
                guard service.status == .enabled else { return false }
                let start = Process()
                start.executableURL = URL(fileURLWithPath: "/bin/launchctl")
                start.arguments = ["kickstart", "gui/\(getuid())/\(label)"]
                start.standardError = FileHandle.nullDevice
                try? start.run()
            }
            do { try await Task.sleep(for: .milliseconds(250)) }
            catch { return false }
        }
        return confirmed()
    }

    private let agent: BackgroundAgent
    private let defaults: UserDefaults
    private let build: String?
    private let waitForLaunch: (() -> Bool) async -> Bool
    @Published private(set) var requested: Bool
    @Published private(set) var status: SMAppService.Status
    @Published private(set) var failed = false
    @Published private(set) var busy = false

    init(agent: BackgroundAgent, defaults: UserDefaults, build: String?,
         waitForLaunch: @escaping (() -> Bool) async -> Bool) {
        self.agent = agent
        self.defaults = defaults
        self.build = build
        self.waitForLaunch = waitForLaunch
        let current = agent.status
        status = current
        // Earlier releases stored the choice only in Service Management.
        requested = defaults.object(forKey: Self.preference) as? Bool
            ?? (current == .enabled || current == .requiresApproval)
    }

    private static func installedBuild() -> String? {
        // Never take over the installed agent from a disk image or build directory.
        let bundle = Bundle.main
        let installed = FileManager.default.urls(for: .applicationDirectory, in: [.localDomainMask, .userDomainMask])
        guard installed.contains(where: { bundle.bundleURL.path.hasPrefix($0.path + "/") }),
              let executable = bundle.executableURL,
              let binary = try? Data(contentsOf: executable, options: .mappedIfSafe),
              let config = try? Data(contentsOf: bundle.bundleURL.appendingPathComponent("Contents/Library/LaunchAgents/" + plist))
        else { return nil }
        // Ad hoc builds can have different signatures even at the same version.
        var hash = SHA256()
        hash.update(data: binary)
        hash.update(data: config)
        return Data(hash.finalize()).base64EncodedString()
    }

    func agentDidLaunch() -> Bool {
        guard requested, agent.status == .enabled else { return false }
        if let build, let nonce = defaults.string(forKey: Self.challenge) {
            defaults.set(build + ":" + nonce, forKey: Self.receipt)
        }
        return true
    }

    func refreshStatus() {
        status = agent.status
    }

    func restore(afterUpdate: Bool = false) async {
        guard !busy, requested, let build else { return }
        refreshStatus()
        guard status == .enabled || status == .notRegistered else {
            failed = status != .requiresApproval
            return
        }
        if !afterUpdate && status == .enabled && defaults.string(forKey: Self.verified) == build { return }
        await setEnabled(true)
    }

    func setEnabled(_ enabled: Bool) async {
        guard !busy else { return }
        guard let build else { failed = true; return }
        busy = true
        failed = false
        defer {
            refreshStatus()
            busy = false
        }
        // Preserve the choice even if the update is interrupted between calls.
        requested = enabled
        defaults.set(enabled, forKey: Self.preference)
        defaults.removeObject(forKey: Self.verified)
        if !enabled {
            if agent.status == .enabled || agent.status == .requiresApproval {
                do { try await agent.unregister() }
                catch { failed = agent.status != .notRegistered }
            }
            return
        }

        // A stale signature may still report .enabled after register(). Only
        // confirm a replacement when its own process has actually started.
        for _ in 0..<2 {
            guard !Task.isCancelled else { break }
            do {
                if agent.status == .enabled { try await agent.unregister() }
                guard agent.status == .notRegistered else { break }
                // A late reply from a previous registration or build must not
                // certify the new launchd job. Publish before RunAtLoad fires.
                let nonce = UUID().uuidString
                let expected = build + ":" + nonce
                defaults.set(nonce, forKey: Self.challenge)
                defaults.removeObject(forKey: Self.receipt)
                defer {
                    defaults.removeObject(forKey: Self.challenge)
                    defaults.removeObject(forKey: Self.receipt)
                }
                try agent.register()
                guard agent.status == .enabled else { break }
                let launched = await waitForLaunch { self.defaults.string(forKey: Self.receipt) == expected }
                if launched && agent.status == .enabled {
                    defaults.set(build, forKey: Self.verified)
                    return
                }
            } catch { break }
        }
        failed = agent.status != .requiresApproval
    }
}

// The GUI holds this advisory lock for its lifetime. A launchd invocation
// skips a running GUI, and a crash releases the lock automatically.
final class SyncLock {
    private let fd: Int32

    init?(directory: URL) throws {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let path = directory.appendingPathComponent("sync.lock").path
        let file = open(path, O_CREAT | O_RDWR | O_CLOEXEC | O_NOFOLLOW, 0o600)
        guard file >= 0 else { throw CocoaError(.fileWriteUnknown) }
        guard flock(file, LOCK_EX | LOCK_NB) == 0 else {
            let busy = errno == EWOULDBLOCK
            close(file)
            if busy { return nil }
            throw CocoaError(.fileWriteUnknown)
        }
        fd = file
    }

    deinit { close(fd) }
}
