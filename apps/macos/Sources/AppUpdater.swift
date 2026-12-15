import AppKit

@MainActor
final class AppUpdater: ObservableObject {
    enum State: Equatable {
        case idle, checking, current, available, downloading, installing
        case checkFailed, invalidUpdate, installFailed, needsApplications, rolledBack
    }

    static let shared = AppUpdater()
    private static let receipt = "sunsetUpdateReceipt"
    private let key = Bundle.main.object(forInfoDictionaryKey: "SunsetUpdatePublicKey") as? String
    private let build = Int(Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "") ?? 0
    let currentVersion = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "—"
    private var release: AppRelease?
    private var lastCheck = Date.distantPast
    @Published private(set) var state = State.idle
    var latestVersion: String? { release?.manifest.version }
    var releaseURL: URL? { release?.notes }
    var hasUpdate: Bool { release?.manifest.isNewer(than: currentVersion, build: build) == true }

    func start() {
        // Acknowledge startup before waiting for the old process's sync lock.
        let token = ProcessInfo.processInfo.environment["SUNSET_UPDATE_TOKEN"]
        let afterUpdate = token.flatMap(UUID.init(uuidString:)) != nil
        if afterUpdate, let token {
            UserDefaults.standard.set(token, forKey: Self.receipt)
        }
        // The launch agent can acknowledge startup before taking the sync
        // lock. Do not depend on a window opening or the previous app exiting.
        if SunsetStore.syncConfigured {
            Task { await BackgroundSync.shared.restore(afterUpdate: afterUpdate) }
        }
        check()
    }

    func check(force: Bool = false) {
        guard let channel = ReleaseChannel.current, let key,
              ![.checking, .downloading, .installing].contains(state) else { return }
        if !force && (Date().timeIntervalSince(lastCheck) < 60 ||
            [.installFailed, .rolledBack, .invalidUpdate, .needsApplications].contains(state)) { return }
        state = .checking
        Task {
            defer { lastCheck = Date() }
            do {
                release = try await Task.detached(priority: .utility) {
                    try await AppRelease.latest(channel: channel, key: key)
                }.value
                state = hasUpdate ? .available : .current
            } catch {
                release = nil
                state = Self.isInvalid(error) ? .invalidUpdate : .checkFailed
            }
        }
    }

    private static func isInvalid(_ error: Error) -> Bool {
        error is DecodingError || (error as? CocoaError)?.code == .fileReadCorruptFile
    }

    func install() {
        guard state == .available || state == .installFailed, hasUpdate, let release, let key else { return }
        let installed = Bundle.main.bundleURL
        guard UpdateInstaller.canReplace(installed) else { state = .needsApplications; return }
        state = .downloading
        Task {
            do {
                let update = try await Task.detached(priority: .userInitiated) {
                    try await UpdateInstaller.prepare(archive: release.download(), installed: installed, release: release, key: key)
                }.value
                state = .installing
                let ready = try await update.replace { await self.relaunch(installed) }
                state = ready ? .idle : .rolledBack
                if ready { NSApp.terminate(nil) }
            } catch {
                state = Self.isInvalid(error) ? .invalidUpdate : .installFailed
            }
        }
    }

    private func relaunch(_ installed: URL) async -> Bool {
        let token = UUID().uuidString
        let config = NSWorkspace.OpenConfiguration()
        config.createsNewApplicationInstance = true
        config.activates = true
        config.environment = ["SUNSET_UPDATE_TOKEN": token]
        // Bound both Launch Services and the new process's acknowledgement.
        let launch = LaunchAttempt()
        NSWorkspace.shared.openApplication(at: installed, configuration: config) { app, _ in
            Task { @MainActor in
                guard let app, app.processIdentifier != ProcessInfo.processInfo.processIdentifier,
                      app.bundleIdentifier == Bundle.main.bundleIdentifier else {
                    launch.failed = true
                    return
                }
                if launch.expired { app.terminate() }
                else { launch.app = app }
            }
        }
        let defaults = UserDefaults.standard
        defer { defaults.removeObject(forKey: Self.receipt) }
        for _ in 0..<80 {
            if launch.failed || launch.app?.isTerminated == true { return false }
            if let app = launch.app, defaults.string(forKey: Self.receipt) == token {
                try? await Task.sleep(for: .seconds(1))
                return !app.isTerminated
            }
            try? await Task.sleep(for: .milliseconds(250))
        }
        launch.expired = true
        launch.app?.terminate()
        return false
    }

    @MainActor private final class LaunchAttempt {
        var app: NSRunningApplication?
        var failed = false
        var expired = false
    }
}
