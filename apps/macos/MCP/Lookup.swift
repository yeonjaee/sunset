import Foundation

enum LookupError: Error {
    case invalidArguments
}

enum ModelLookup {
    static func check(arguments: [String: Any], catalog: Catalog, now: Date) throws -> [[String: Any]] {
        guard arguments.keys.allSatisfy({ ["models", "withinDays", "leadDays"].contains($0) }),
              let requests = arguments["models"] as? [[String: String]],
              (1...100).contains(requests.count) else { throw LookupError.invalidArguments }
        let window = try days(arguments["withinDays"])
        let lead = try days(arguments["leadDays"])
        let byID = Dictionary(grouping: catalog.models, by: \.id)
        return try requests.enumerated().map { index, request in
            guard let id = request["id"],
                  request.keys.allSatisfy({ ["id", "provider", "platform", "region"].contains($0) }),
                  request.values.allSatisfy(validText) else { throw LookupError.invalidArguments }

            var result: [String: Any] = ["index": index, "id": id]
            guard let records = byID[id] else {
                result["match"] = "unmatched"
                return result
            }
            let candidates = applicable(records, to: request)
            guard candidates.count == 1, let model = candidates.first,
                  model.region == "global" || request["region"] != nil else {
                result["match"] = candidates.isEmpty ? "scope_mismatch" :
                    (candidates.count > 1 ? "ambiguous" : "needs_context")
                result["candidates"] = (candidates.isEmpty ? records : candidates).map(scope)
                return result
            }

            result.merge(scope(model)) { _, value in value }
            result["match"] = "matched"
            result["status"] = model.status
            result["date"] = model.date
            result["dateTime"] = model.dateTime
            result["notBefore"] = model.notBefore
            result["replacement"] = model.replacement
            result["source"] = model.source.absoluteString

            guard model.status == "scheduled" else {
                result["assessment"] = model.status == "retired" ? "retired" : "other"
                return result
            }
            guard let remaining = model.daysRemaining(from: now), let end = model.day else {
                result["assessment"] = "elapsed_unconfirmed"
                return result
            }
            if let window, remaining > window {
                result["assessment"] = "outside_window"
                return result
            }
            result["assessment"] = "due"
            result["daysRemaining"] = remaining
            if let lead, let start = Dates.calendar.date(byAdding: .day, value: -lead, to: end) {
                let parts = Dates.calendar.dateComponents([.year, .month, .day], from: start)
                result["startBy"] = String(format: "%04d-%02d-%02d", parts.year!, parts.month!, parts.day!)
                result["insufficientLeadTime"] = remaining < lead
            }
            return result
        }
    }

    private static func validText(_ text: String) -> Bool {
        (1...160).contains(text.unicodeScalars.count) &&
            text == text.trimmingCharacters(in: .whitespacesAndNewlines) &&
            text.rangeOfCharacter(from: .controlCharacters.union(.newlines)) == nil
    }

    private static func days(_ value: Any?) throws -> Int? {
        guard let value else { return nil }
        // JSONSerialization bridges booleans to NSNumber too.
        guard let number = value as? NSNumber, CFGetTypeID(number) != CFBooleanGetTypeID(),
              let count = number as? Int, (0...3650).contains(count) else {
            throw LookupError.invalidArguments
        }
        return count
    }

    private static func applicable(_ records: [Model], to request: [String: String]) -> [Model] {
        let scoped = records.filter { model in
            (request["provider"] == nil || request["provider"] == model.provider) &&
            (request["platform"] == nil || request["platform"] == model.platform)
        }
        guard let region = request["region"], region != "global" else {
            return request["region"] == nil ? scoped : scoped.filter { $0.region == "global" }
        }
        let regional = scoped.filter { $0.region == region }
        // A regional exception overrides only its own provider and platform.
        return regional + scoped.filter { model in
            model.region == "global" && !regional.contains {
                $0.provider == model.provider && $0.platform == model.platform
            }
        }
    }

    private static func scope(_ model: Model) -> [String: String] {
        ["key": model.key, "provider": model.provider, "platform": model.platform, "region": model.region]
    }
}
