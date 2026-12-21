import AppKit
import SwiftUI
import UserNotifications

@MainActor
final class SunsetStore: ObservableObject {
    private static let defaults = UserDefaults.standard
    private static let cache = CatalogCache.file
    private static let source = (Bundle.main.object(forInfoDictionaryKey: "SunsetDataURL") as? String)
        .flatMap(URL.init(string:)).flatMap { $0.scheme == "https" && $0.host != nil ? $0 : nil }
    private static let bundled = Bundle.main.url(forResource: "sunset", withExtension: "json")
        .flatMap { try? Catalog.read(Data(contentsOf: $0)) }
    private static let bundledTypes = bundled?.typesByID ?? [:]
    private var syncLoop: Task<Void, Never>?
    private var syncLock: SyncLock?
    private var scheduleUpdate: Task<Void, Never>?
    private var changeDelivery: Task<Void, Never>?
    private let notifications = UNUserNotificationCenter.current()
    @Published private(set) var catalog: Catalog?
    @Published private(set) var refreshing = false
    @Published private(set) var offline = false
    @Published private(set) var lastCheck = defaults.object(forKey: "lastCheck") as? Date
    @Published private(set) var denied = false
    @Published private(set) var notificationFailure = false
    @Published var showSettings = false
    @Published var showSupport = false
    @Published var detail: Model?
    @Published var showingImport = false
    @Published var errorMessage: String?
    @Published var favorites = Set(defaults.stringArray(forKey: "favorites") ?? []) {
        didSet { Self.defaults.set(Array(favorites), forKey: "favorites"); reschedule() }
    }
    @Published var language = Language(saved: defaults.string(forKey: "language")) {
        didSet { Self.defaults.set(language.rawValue, forKey: "language"); reschedule() }
    }
    @Published var theme = defaults.string(forKey: "theme") ?? "system" {
        didSet { Self.defaults.set(theme, forKey: "theme") }
    }
    @Published var enabled = defaults.bool(forKey: "enabled") {
        didSet { Self.defaults.set(enabled, forKey: "enabled"); reschedule() }
    }
    @Published var leadDays = Set(defaults.array(forKey: "leadDays") as? [Int] ?? [30, 7, 1]) {
        didSet { Self.defaults.set(Array(leadDays), forKey: "leadDays"); reschedule() }
    }
    @Published var hour = defaults.object(forKey: "hour") as? Int ?? 9 {
        didSet { Self.defaults.set(hour, forKey: "hour"); reschedule() }
    }

    var privateSync: Bool { PrivateSync.repository != nil }
    static var syncConfigured: Bool { PrivateSync.repository != nil || source != nil }
    var remoteEnabled: Bool { Self.syncConfigured }
    var locale: Locale { language.locale }
    var colorScheme: ColorScheme? {
        theme == "dark" ? .dark : theme == "light" ? .light : nil
    }
    func t(_ key: Copy) -> String { language.text(key) }

    init() {
        readCache()
    }

    private func readCache() {
        let cached = try? Catalog.read(Data(contentsOf: Self.cache), fallbackTypes: Self.bundledTypes)
        catalog = [cached, Self.bundled].compactMap { $0 }.max { $0.updatedAt < $1.updatedAt }
    }

    static func runBackground() async {
        guard let lock = try? SyncLock(directory: cache.deletingLastPathComponent()) else { return }
        defer { withExtendedLifetime(lock) {} }
        let store = SunsetStore()
        guard store.remoteEnabled else { return }
        await store.refresh()
        // A 304 or a network failure still needs a fresh plan after a time-zone change.
        if store.scheduleUpdate == nil { store.reschedule() }
        await store.scheduleUpdate?.value
        await store.changeDelivery?.value
    }

    func start() {
        guard syncLoop == nil else { return }
        syncLoop = Task {
            if remoteEnabled {
                do {
                    while syncLock == nil {
                        syncLock = try SyncLock(directory: Self.cache.deletingLastPathComponent())
                        if syncLock == nil { try await Task.sleep(for: .milliseconds(300)) }
                    }
                    // A background check may have just completed as the window opened.
                    readCache()
                } catch {
                    offline = true
                    syncLoop = nil
                    return
                }
            }
            reschedule()
            while !Task.isCancelled {
                await refresh()
                try? await Task.sleep(for: .seconds(3600))
            }
        }
    }

    func refresh() async {
        guard remoteEnabled, !refreshing, syncLoop == nil || syncLock != nil else { return }
        refreshing = true
        defer { refreshing = false }
        do {
            if let repository = PrivateSync.repository {
                let data = try await Task.detached(priority: .utility) {
                    try PrivateSync.fetch(repository: repository)
                }.value
                try install(data)
                CatalogCache.recordSync(data)
            } else if let url = Self.source {
                try await refreshURL(url)
            }
            lastCheck = Date()
            Self.defaults.set(lastCheck, forKey: "lastCheck")
            offline = false
        } catch {
            offline = true
        }
    }

    private func refreshURL(_ url: URL) async throws {
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        let stored = Self.defaults
        if stored.string(forKey: "remoteURL") == url.absoluteString,
           stored.string(forKey: "cachedVersion") == catalog?.updatedAt {
            request.setValue(stored.string(forKey: "etag"), forHTTPHeaderField: "If-None-Match")
        }
        let (data, response) = try await ReleaseChannel.anonymous.data(for: request)
        guard let http = response as? HTTPURLResponse, http.url?.scheme == "https" else {
            throw URLError(.badServerResponse)
        }
        switch http.statusCode {
        case 304 where catalog != nil:
            if let copy = CatalogCache.verifiedCopy() { CatalogCache.recordSync(copy.data) }
        case 200:
            try install(data)
            CatalogCache.recordSync(data)
            stored.set(http.value(forHTTPHeaderField: "ETag"), forKey: "etag")
            stored.set(catalog?.updatedAt, forKey: "cachedVersion")
            stored.set(url.absoluteString, forKey: "remoteURL")
        default: throw URLError(.badServerResponse)
        }
    }

    func loadFile(_ url: URL) {
        guard !remoteEnabled || syncLock != nil else { errorMessage = t(.invalid); return }
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        do {
            try install(Data(contentsOf: url))
            Self.defaults.removeObject(forKey: "etag")
        } catch {
            errorMessage = t(.invalid)
        }
    }

    private func install(_ data: Data) throws {
        let fresh = try Catalog.read(data, fallbackTypes: Self.bundledTypes)
        let previous = catalog
        if let previous, previous.updatedAt > fresh.updatedAt { throw CocoaError(.fileReadCorruptFile) }
        try FileManager.default.createDirectory(at: Self.cache.deletingLastPathComponent(), withIntermediateDirectories: true)
        try data.write(to: Self.cache, options: .atomic)
        catalog = fresh
        if let key = detail?.key { detail = fresh.models.first { $0.key == key } }
        reschedule()
        guard enabled, let previous else { return }
        let updates = fresh.changes(since: previous, following: favorites)
        guard !updates.isEmpty else { return }
        let body = updates.prefix(4).map { $0.id + " · " + status($0.status) }.joined(separator: "\n")
        let content = UNMutableNotificationContent()
        content.title = t(.updates) + " · \(updates.count)"
        content.body = body
        content.sound = .default
        let request = UNNotificationRequest(identifier: "change-" + fresh.updatedAt, content: content, trigger: nil)
        changeDelivery = Task {
            do { try await notifications.add(request) }
            catch { notificationFailure = true }
        }
    }

    func toggle(_ model: Model) {
        if !favorites.insert(model.key).inserted { favorites.remove(model.key) }
    }

    func requestAlerts(_ value: Bool) {
        if !value { enabled = false; return }
        Task {
            do {
                enabled = try await notifications.requestAuthorization(options: [.alert, .sound])
                denied = !enabled
            } catch { notificationFailure = true }
        }
    }

    func reschedule() {
        guard syncLoop == nil || !remoteEnabled || syncLock != nil else { return }
        scheduleUpdate?.cancel()
        scheduleUpdate = Task {
            let settings = await notifications.notificationSettings()
            let pending = await notifications.pendingNotificationRequests()
            guard !Task.isCancelled else { return }
            denied = settings.authorizationStatus == .denied
            notificationFailure = false
            // Never clear an in-flight change alert or drop valid reminders if a check is interrupted.
            let plan = enabled && !denied
                ? catalog?.schedule(following: favorites, leadDays: leadDays, hour: hour, now: Date()) ?? []
                : []
            let planned = Set(plan.map { "notice-\($0.date.timeIntervalSince1970)-\($0.lead)" })
            let obsolete = pending.map(\.identifier).filter { $0.hasPrefix("notice-") && !planned.contains($0) }
            if !obsolete.isEmpty { notifications.removePendingNotificationRequests(withIdentifiers: obsolete) }
            for reminder in plan {
                guard !Task.isCancelled else { return }
                let when = language.countdown(reminder.lead)
                let content = UNMutableNotificationContent()
                content.title = t(.retirement) + " · " + when
                content.body = reminder.names.joined(separator: ", ")
                content.sound = .default
                let parts = Dates.calendar.dateComponents([.year, .month, .day, .hour, .minute], from: reminder.date)
                let trigger = UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)
                let id = "notice-\(reminder.date.timeIntervalSince1970)-\(reminder.lead)"
                do { try await notifications.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger)) }
                catch { notificationFailure = true }
            }
        }
    }

    func status(_ code: String) -> String {
        switch code {
        case "scheduled": return t(.scheduled)
        case "earliest": return t(.earliest)
        case "reroute": return t(.reroute)
        case "restricted": return t(.restricted)
        case "deprecated": return t(.deprecated)
        case "retired": return t(.retired)
        case "cancelled": return t(.cancelled)
        case "active": return t(.active)
        default: return t(.unknown)
        }
    }
}
