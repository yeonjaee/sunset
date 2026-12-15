import Foundation

enum Dates {
    static var calendar: Calendar { Calendar(identifier: .gregorian) }

    static func timestamp(_ value: String) -> Date? {
        let parser = ISO8601DateFormatter()
        parser.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return parser.date(from: value) ?? ISO8601DateFormatter().date(from: value)
    }

    // Vendor date-only milestones keep their calendar day in every local time zone.
    static func day(_ value: String) -> Date? {
        let fields = value.split(separator: "-").compactMap { Int($0) }
        guard value.count == 10, fields.count == 3 else { return nil }
        let components = DateComponents(year: fields[0], month: fields[1], day: fields[2])
        guard let date = calendar.date(from: components),
              calendar.dateComponents([.year, .month, .day], from: date) == components else { return nil }
        return date
    }
}

enum ModelType: String, CaseIterable {
    case text, image, video, tts, stt, embedding, audio, multimodal, moderation, rerank, other
}

struct Model: Decodable {
    let key, id, provider, platform, region, status: String
    let dateTime, announced, replacement, notBefore: String?
    fileprivate var modelType: String?
    var kind: ModelType { modelType.flatMap(ModelType.init(rawValue:)) ?? .other }
    fileprivate var typeKey: String { provider + ":" + id }
    private let sourceDate: String?
    let source: URL

    enum CodingKeys: String, CodingKey {
        case key, id, provider, platform, region, status, modelType, dateTime, announced, replacement, notBefore, source
        case sourceDate = "date"
    }

    var instant: Date? { dateTime.flatMap(Dates.timestamp) }
    var date: String? {
        guard let instant else { return sourceDate }
        let parts = Dates.calendar.dateComponents([.year, .month, .day], from: instant)
        return String(format: "%04d-%02d-%02d", parts.year!, parts.month!, parts.day!)
    }
    var day: Date? {
        if let instant { return Dates.calendar.startOfDay(for: instant) }
        return sourceDate.flatMap(Dates.day)
    }
    var isUpcoming: Bool {
        guard let day, status != "retired", status != "cancelled" else { return false }
        if let instant { return instant > Date() }
        return day >= Dates.calendar.startOfDay(for: Date())
    }

    func daysRemaining(from today: Date) -> Int? {
        guard status == "scheduled", let day else { return nil }
        if let instant, instant <= today { return nil }
        let calendar = Dates.calendar
        let days = calendar.dateComponents([.day], from: calendar.startOfDay(for: today), to: day).day
        return days.flatMap { $0 >= 0 ? $0 : nil }
    }
}

struct News: Decodable {
    let guid, key, type, publishedAt: String
    let date: String?
}

struct Catalog: Decodable {
    let version: Int
    let updatedAt: String
    private(set) var models: [Model]
    let events: [News]

    var typesByID: [String: ModelType] {
        Dictionary(models.map { ($0.typeKey, $0.kind) }, uniquingKeysWith: { first, _ in first })
    }

    static func read(_ data: Data, fallbackTypes: [String: ModelType] = [:]) throws -> Catalog {
        var value = try JSONDecoder().decode(Catalog.self, from: data)
        guard value.version == 1, Dates.timestamp(value.updatedAt) != nil,
              !value.models.isEmpty,
              Set(value.models.map(\.key)).count == value.models.count,
              value.models.allSatisfy({ model in
                  !model.id.isEmpty && !model.key.isEmpty && model.source.scheme == "https"
                      && model.source.host != nil && (model.date == nil || model.day != nil)
                      && (model.dateTime == nil || model.instant != nil)
                      && (model.notBefore == nil || model.notBefore.flatMap(Dates.day) != nil)
                      && (model.status != "scheduled" || model.day != nil)
              }) else { throw CocoaError(.fileReadCorruptFile) }
        // Older v1 snapshots use the bundled type for the same provider and model ID.
        for index in value.models.indices where value.models[index].modelType == nil {
            let key = value.models[index].typeKey
            value.models[index].modelType = fallbackTypes[key]?.rawValue
        }
        return value
    }

    func changes(since previous: Catalog, following keys: Set<String>) -> [Model] {
        let oldIDs = Set(previous.events.map(\.guid))
        let changed = Set(events.compactMap { event in
            keys.contains(event.key) && !oldIDs.contains(event.guid)
                && !["d30", "d7", "d1"].contains(event.type) ? event.key : nil
        })
        return models.filter { changed.contains($0.key) }
    }

    // Batch same-day alerts to keep the number of notification requests small.
    func schedule(following keys: Set<String>, leadDays: Set<Int>, hour: Int,
                  now: Date) -> [(date: Date, lead: Int, names: [String])] {
        let calendar = Dates.calendar
        var groups = [Int: [Date: [String]]]()
        for model in models where keys.contains(model.key) && model.status == "scheduled" {
            guard let day = model.day else { continue }
            let shutdown = model.instant
            for lead in leadDays {
                guard let notificationDay = calendar.date(byAdding: .day, value: -lead, to: day),
                      let fire = calendar.date(bySettingHour: hour, minute: 0, second: 0, of: notificationDay),
                      fire > now, fire < (shutdown ?? .distantFuture) else { continue }
                groups[lead, default: [:]][fire, default: []].append(model.id)
            }
        }
        var result: [(date: Date, lead: Int, names: [String])] = []
        for (lead, dates) in groups {
            for (day, names) in dates { result.append((day, lead, names.sorted())) }
        }
        return result.sorted { a, b in a.date == b.date ? a.lead < b.lead : a.date < b.date }
    }
}

// A single calendar month may contain both future and past milestones.
struct TimelineMonth: Comparable, Hashable {
    let first: Date?
    let archived: Bool

    init(_ model: Model) {
        first = model.day.flatMap { Dates.calendar.dateInterval(of: .month, for: $0)?.start }
        archived = first != nil && !model.isUpcoming
    }

    static func < (left: Self, right: Self) -> Bool {
        guard let a = left.first else { return false }
        guard let b = right.first else { return true }
        if left.archived != right.archived { return !left.archived }
        return left.archived ? a > b : a < b
    }
}

// The list and timeline share their search, status and ordering rules.
struct ModelFilter: Hashable {
    var scope = "all"
    var query = ""
    var status = "any"
    var type = "any"

    var isActive: Bool { scope != "all" || !query.isEmpty || status != "any" || type != "any" }

    func matches(_ models: [Model], favorites: Set<String>, language: Language = .english,
                 now: Date = Date(), prioritize: Bool = true) -> [Model] {
        let words = query.split(whereSeparator: \.isWhitespace)
        let today = Dates.calendar.startOfDay(for: now)
        let week = Dates.calendar.date(byAdding: .day, value: 7, to: today)!
        func rank(_ model: Model, _ date: Date?) -> Int {
            if model.status == "retired" || model.status == "cancelled" { return 6 }
            guard let date else {
                switch model.status {
                case "deprecated", "restricted": return 2
                case "active": return 3
                default: return 4
                }
            }
            if date < today || (model.instant.map { $0 <= now } ?? false) { return 5 }
            return prioritize && model.status == "scheduled" && date <= week ? 0 : 1
        }
        return models.filter { model in
            guard scope == "all" || scope == model.provider || (scope == "stars" && favorites.contains(model.key)),
                  type == "any" || type == model.kind.rawValue,
                  status == "any" || status == model.status || (status == "due" && model.isUpcoming) else { return false }
            if words.isEmpty { return true }
            let text = [model.id, model.platform, model.provider, model.region, model.replacement ?? "",
                        model.kind.rawValue, language.name(model.kind)].joined(separator: " ")
            return words.allSatisfy { text.localizedCaseInsensitiveContains(String($0)) }
        }.map { model in
            let day = model.day
            return (model, rank(model, day), day)
        }.sorted { a, b in
            if a.1 != b.1 { return a.1 < b.1 }
            if let first = a.2, let second = b.2, first != second {
                return a.1 < 2 ? first < second : first > second
            }
            if (a.2 == nil) != (b.2 == nil) { return a.2 != nil }
            if a.1 < 2 && a.0.status != b.0.status && (a.0.status == "scheduled" || b.0.status == "scheduled") {
                return a.0.status == "scheduled"
            }
            return a.0.key < b.0.key
        }.map { $0.0 }
    }
}
