import Foundation
import ServiceManagement

func testSyncExclusion() throws {
    let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: directory) }
    var first = try SyncLock(directory: directory)
    precondition(first != nil)
    try withExtendedLifetime(first) {
        let duplicate = try SyncLock(directory: directory)
        precondition(duplicate == nil)
    }
    first = nil
    let afterQuit = try SyncLock(directory: directory)
    precondition(afterQuit != nil)
}
try await testUpdateManifest()
try await testUpdateSwap()
try testSyncExclusion()
print("PASS · foreground and background checks are mutually exclusive")

private final class TestAgent: BackgroundAgent {
    var status = SMAppService.Status.notRegistered
    var calls: [String] = []
    var rejectRegistration = false

    func register() throws {
        calls.append("register")
        if rejectRegistration { throw CocoaError(.fileWriteUnknown) }
        status = .enabled
    }

    func unregister() async throws {
        calls.append("unregister")
        status = .notRegistered
    }
}

@MainActor
func testBackgroundUpdates() async {
    let suite = "SunsetTests.\(UUID().uuidString)"
    let defaults = UserDefaults(suiteName: suite)!
    defer { defaults.removePersistentDomain(forName: suite) }
    let agent = TestAgent()
    var acknowledges = true
    func agentLaunch(_ build: String) -> Bool {
        // A separate instance reads the shared preferences like the RunAtLoad process.
        let process = BackgroundSync(agent: agent, defaults: UserDefaults(suiteName: suite)!, build: build) { _ in
            preconditionFailure("A background launch must not start another registration")
        }
        return process.agentDidLaunch()
    }
    func launch(_ build: String?, afterUpdate: Bool = false) async -> BackgroundSync {
        agent.calls = []
        let sync = BackgroundSync(agent: agent, defaults: defaults, build: build) { confirmed in
            agent.calls.append("launch")
            precondition(!confirmed())
            if acknowledges, let build { precondition(agentLaunch(build)) }
            return confirmed()
        }
        await sync.restore(afterUpdate: afterUpdate)
        return sync
    }

    let fresh = await launch("1")
    precondition(!fresh.requested && agent.calls.isEmpty)
    await fresh.setEnabled(true)
    precondition(fresh.requested && agent.status == .enabled)
    agent.status = .notRegistered
    let repaired = await launch("1")
    precondition(repaired.requested && agent.calls == ["register", "launch"])
    await repaired.setEnabled(false)
    precondition(!repaired.requested && agent.status == .notRegistered)
    let disabled = await launch("2", afterUpdate: true)
    precondition(!disabled.requested && agent.calls.isEmpty)

    // Upgrades from versions that only stored the system registration.
    defaults.removePersistentDomain(forName: suite)
    agent.status = .enabled
    let migrated = await launch("2")
    let refreshed = ["unregister", "register", "launch"]
    precondition(migrated.requested && !migrated.failed && agent.calls == refreshed)
    _ = await launch("2")
    precondition(agent.calls.isEmpty)
    // A handoff must check again even when the cached fingerprint matches.
    let handoff = await launch("2", afterUpdate: true)
    precondition(!handoff.failed && agent.calls == refreshed)
    _ = await launch("3")
    precondition(agent.calls == refreshed)
    _ = await launch(nil)
    precondition(agent.calls.isEmpty)
    for status in [SMAppService.Status.requiresApproval, .notFound] {
        agent.status = status
        let blocked = await launch("4", afterUpdate: true)
        precondition(blocked.status == status && agent.calls.isEmpty)
    }

    agent.status = .enabled
    agent.rejectRegistration = true
    let failed = await launch("4")
    precondition(failed.requested && failed.failed && agent.calls.contains("register"))
    agent.rejectRegistration = false
    let recovered = await launch("4")
    precondition(recovered.requested && !recovered.failed && agent.calls == ["register", "launch"])

    // A stale signature can leave the status enabled even though the process never runs.
    acknowledges = false
    let stale = await launch("5")
    precondition(stale.requested && stale.failed)
    precondition(agent.calls == refreshed + refreshed)
    acknowledges = true
    let confirmed = await launch("5")
    precondition(!confirmed.failed && agent.calls == refreshed)

    // The first launch can fail with a stale signature. Do not replace the
    // next registration once its launch has been confirmed.
    var attempts = 0
    var previousReply: String?
    let update = BackgroundSync(agent: agent, defaults: defaults, build: "6") { confirmed in
        attempts += 1
        if attempts == 1 {
            precondition(agentLaunch("5") && !confirmed())
            // Simulate a valid reply arriving only after the first attempt timed out.
            precondition(agentLaunch("6") && confirmed())
            previousReply = defaults.string(forKey: "backgroundSyncLaunchReceipt")
            return false
        }
        precondition(previousReply != nil)
        defaults.set(previousReply, forKey: "backgroundSyncLaunchReceipt")
        precondition(!confirmed())
        precondition(agentLaunch("6"))
        return confirmed()
    }
    await update.restore(afterUpdate: true)
    precondition(!update.failed && attempts == 2)
    precondition(defaults.object(forKey: "backgroundSyncLaunchChallenge") == nil)
    precondition(defaults.object(forKey: "backgroundSyncLaunchReceipt") == nil)
    _ = await launch("6")
    precondition(agent.calls.isEmpty)

    let revoked = BackgroundSync(agent: agent, defaults: defaults, build: "7") { _ in
        agent.status = .requiresApproval
        return false
    }
    await revoked.restore()
    precondition(revoked.status == .requiresApproval && !revoked.failed)
    precondition(agent.calls == ["unregister", "register"])
}
await testBackgroundUpdates()
print("PASS · background preferences, upgrades, approval, launch verification and bounded recovery")

let privateRequest = try PrivateSync.request(repository: "test-owner/sunset")
precondition(privateRequest.arguments == ["api", "--hostname", "github.com", "--method", "GET",
                                          "-H", "Accept: application/vnd.github.raw+json",
                                          "repos/test-owner/sunset/contents/data/sunset.json?ref=main"])
precondition(privateRequest.environment?["GH_PROMPT_DISABLED"] == "1")
precondition(privateRequest.environment?["GH_TOKEN"] == nil)
for invalid in ["", "owner", "https://host/path", "test/..", "owner/repo?ref=branch", "owner/repo/extra"] {
    precondition((try? PrivateSync.request(repository: invalid)) == nil)
}
if let repository = ProcessInfo.processInfo.environment["SUNSET_TEST_GH_REPOSITORY"] {
    let result = try PrivateSync.fetch(repository: repository)
    let snapshot = try Catalog.read(result)
    print("PASS · authenticated download of \(snapshot.models.count) models, \(snapshot.updatedAt)")
}

let example = """
{"version":1,"updatedAt":"2026-12-13T03:00:00.000Z","models":[
{"key":"openai:test","id":"test","provider":"openai","platform":"OpenAI","region":"global","status":"scheduled","date":"2027-01-14","source":"https://example.org"},
{"key":"google:test","id":"test","provider":"google","platform":"Gemini","region":"global","status":"earliest","date":"2027-01-14","source":"https://example.org"}
],"events":[]}
"""
func load(_ string: String) throws -> Catalog { try Catalog.read(Data(string.utf8)) }
let catalog = try load(example)
let now = Dates.day("2026-12-15")!
let keys = Set(catalog.models.map(\.key))
let inOneWeek = Dates.day("2027-01-07")!
let earlier = try load(example.replacingOccurrences(of: #""earliest","date":"2027-01-14""#, with: #""reroute","date":"2027-01-08""#))
let order = ModelFilter()
precondition(order.matches(earlier.models, favorites: [], now: inOneWeek).first?.status == "scheduled")
precondition(order.matches(earlier.models, favorites: [], now: now).first?.status == "reroute")
precondition(order.matches(earlier.models, favorites: [], now: inOneWeek, prioritize: false).first?.status == "reroute")
precondition(order.matches(catalog.models, favorites: [], now: now).first?.status == "scheduled")
let reminders = catalog.schedule(following: keys, leadDays: [1, 7, 30, 90], hour: 9, now: now)
precondition(reminders.map(\.lead) == [30, 7, 1])
precondition(reminders.allSatisfy { $0.names.count == 1 && Dates.calendar.component(.hour, from: $0.date) == 9 })
precondition(catalog.models.first!.daysRemaining(from: now) == 30)
precondition(catalog.models.last!.daysRemaining(from: now) == nil)
let minimum = try load(example.replacingOccurrences(of: #""status":"scheduled","date":"#, with: #""status":"active","notBefore":"#))
precondition(minimum.models[0].notBefore == "2027-01-14" && minimum.models[0].day == nil)
precondition(minimum.schedule(following: keys, leadDays: [30], hour: 9, now: now).isEmpty)
precondition(catalog.schedule(following: [], leadDays: [30], hour: 9, now: now).isEmpty)
precondition(Dates.day("2026-02-29") == nil)
// The same moment falls on the previous calendar day in Los Angeles.
let precise = try load(example.replacingOccurrences(of: #""date":"2027-01-14""#,
                       with: #""date":"2027-01-14","dateTime":"2027-01-14T10:00:00+08:00""#))
let instant = Dates.timestamp("2027-01-14T02:00:00Z")!
let expected = Dates.calendar.startOfDay(for: instant)
let exactHour = Dates.calendar.component(.hour, from: instant)
let timed = precise.models[0]
precondition(timed.day == expected)
precondition(timed.date.flatMap(Dates.day) == expected)
precondition(timed.daysRemaining(from: instant) == nil)
precondition(timed.daysRemaining(from: instant.addingTimeInterval(-60)) != nil)
let exactReminders = precise.schedule(following: keys, leadDays: [0, 1], hour: exactHour, now: now)
precondition(exactReminders.map(\.lead) == [1])
precondition(Dates.calendar.startOfDay(for: exactReminders[0].date) == Dates.calendar.date(byAdding: .day, value: -1, to: expected))
precondition(precise.schedule(following: keys, leadDays: [0], hour: 23, now: now).isEmpty)
precondition(catalog.schedule(following: keys, leadDays: [0], hour: 23, now: now).count == 1)
print("Calendar: \(Dates.calendar.timeZone.identifier), source 2027-01-14T10:00:00+08:00, local \(timed.date!) \(exactHour):00")
let cancelled = try load(example.replacingOccurrences(of: "scheduled", with: "cancelled"))
precondition(cancelled.schedule(following: keys, leadDays: [1], hour: 9, now: now).isEmpty)
let change = #"{"guid":"a","key":"openai:test","type":"change","publishedAt":"2026-12-13T00:00:00Z"}"#
let updated = try load(example.replacingOccurrences(of: "[]", with: "[\(change)]")
    .replacingOccurrences(of: "2027-01-14", with: "2027-02-14"))
precondition(updated.changes(since: catalog, following: keys).count == 1)
precondition(updated.changes(since: updated, following: keys).isEmpty)
precondition(updated.changes(since: catalog, following: ["google:test"]).isEmpty)
let newDate = updated.schedule(following: keys, leadDays: [1], hour: 9, now: now).first!.date
precondition(Dates.calendar.isDate(newDate, inSameDayAs: Dates.day("2027-02-13")!))
for corrupt in [example.replacingOccurrences(of: "2027-01-14", with: "2027-02-30"),
                example.replacingOccurrences(of: "https:", with: "file:"),
                example.replacingOccurrences(of: "google:test", with: "openai:test")] {
    precondition((try? load(corrupt)) == nil)
}
if let path = CommandLine.arguments.dropFirst().first {
    let live = try Catalog.read(Data(contentsOf: URL(fileURLWithPath: path)))
    let counts = Dictionary(grouping: live.models, by: \.kind).mapValues(\.count)
    for type in ModelType.allCases {
        let result = ModelFilter(type: type.rawValue).matches(live.models, favorites: [])
        precondition(result.count == counts[type, default: 0] && result.allSatisfy { $0.kind == type })
    }
    print("Types", counts.map { $0.key.rawValue + "=" + String($0.value) }.sorted())
    print("Loaded \(live.models.count) models and \(live.events.count) events from \(path)")
}
print("PASS · date-only semantics, countdown, cancellation, replacement, dedupe, integrity")

precondition(Language(saved: nil) == .english && Language(saved: "system") == .english)
precondition(Language.allCases.map(\.rawValue) == ["en", "ko", "ja", "zh-Hans", "fr"])
for language in Language.allCases {
    precondition(Language(saved: language.rawValue) == language)
    precondition(Set(language.weekdays).count == 7)
    precondition(language.countdown(0) == language.text(.today))
    precondition(language.countdown(7).contains("7"))
    precondition(language.reminderOffset(0) == language.text(.dayOf))
    for days in [1, 3, 7, 14, 30, 90] {
        let label = language.reminderOffset(days)
        precondition(label.contains(String(days)) && label != String(days))
    }
    precondition(language.date(nil) == language.text(.noDate))
    precondition(Set(ModelType.allCases.map(language.name)).count == ModelType.allCases.count)
    let statuses = ["scheduled","earliest","reroute","restricted","deprecated","active","retired","cancelled","unknown"]
    precondition(Set(statuses.map(language.statusExplanation)).count == statuses.count)
    precondition(language.statusExplanation("legacy") == language.statusExplanation("unknown"))
    precondition(language.milestoneTitle("earliest") != language.milestoneTitle("scheduled"))
    precondition(language.milestoneTitle("reroute") == language.text(.routingDate))
    precondition(language.milestoneTitle("restricted") == language.text(.restrictionDate))
    for key in Copy.allCases {
        precondition(!language.text(key).trimmingCharacters(in: .whitespaces).isEmpty)
    }
    print("PASS · \(language.label), \(language.weekdays[0]), \(language.date(now)), \(Copy.allCases.count) messages")
}

var filter = ModelFilter(scope: "stars", query: "test   openai", status: "scheduled")
precondition(filter.isActive && filter.matches(catalog.models, favorites: ["openai:test"]).count == 1)
precondition(filter.matches(catalog.models, favorites: ["google:test"]).isEmpty)
filter.scope = "google"
precondition(filter.matches(catalog.models, favorites: keys).isEmpty)
filter = ModelFilter()
precondition(!filter.isActive && filter.matches(catalog.models, favorites: []).count == 2)
let past = try load(example.replacingOccurrences(of: "2027-01-14", with: "2010-09-30")
                        .replacingOccurrences(of: #""earliest","date":"2010-09-30""#, with: #""earliest","date":"2020-09-30""#))
precondition(filter.matches(past.models, favorites: []).first?.key == "google:test")
let mixed = try load(example.replacingOccurrences(of: "2027-01-14", with: "2099-01-14")
                        .replacingOccurrences(of: "earliest", with: "cancelled"))
let sections = (mixed.models + past.models).map(TimelineMonth.init).sorted()
precondition(sections.map(\.archived) == [false, true, true, true])
precondition(sections[0].first == sections[1].first && sections[2].first! > sections[3].first!)
print("PASS · combined query, provider, status, following, reset and past-date ordering")

let typed = try load(example.replacingOccurrences(of: #""status":"scheduled""#, with: #""modelType":"tts","status":"scheduled""#)
    .replacingOccurrences(of: #""status":"earliest""#, with: #""modelType":"image","status":"earliest""#))
let legacy = try Catalog.read(Data(example.utf8), fallbackTypes: typed.typesByID)
precondition(legacy.models.map(\.kind) == [.tts, .image])
precondition(catalog.models.allSatisfy { $0.kind == .other })
let newer = try Catalog.read(Data(example.replacingOccurrences(of: #""status":"scheduled""#,
                              with: #""modelType":"video","status":"scheduled""#).utf8), fallbackTypes: typed.typesByID)
precondition(newer.models.map(\.kind) == [.video, .image])
let unknown = try load(example.replacingOccurrences(of: #""status":"earliest""#, with: #""modelType":"future","status":"earliest""#))
precondition(unknown.models.last?.kind == .other)
filter = ModelFilter(scope: "openai", query: "test 음성", status: "scheduled", type: "tts")
precondition(filter.matches(legacy.models, favorites: keys, language: .korean).map(\.key) == ["openai:test"])
filter.scope = "stars"
precondition(filter.matches(legacy.models, favorites: ["google:test"], language: .korean).isEmpty)
filter.type = "image"
precondition(filter.matches(legacy.models, favorites: keys, language: .korean).isEmpty)
precondition(ModelFilter(type: "tts").isActive && !ModelFilter().isActive)
print("PASS · type filters, localized search, legacy snapshots, explicit overrides and unknown types")
