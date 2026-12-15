import Foundation

enum PrivateSync {
    static let repository = Bundle.main.object(forInfoDictionaryKey: "SunsetPrivateSync") as? Bool == true
        ? Bundle.main.object(forInfoDictionaryKey: "SunsetRepository") as? String : nil

    // Only gh handles the signed-in user's credentials. Never invoke a shell or
    // search the launcher's PATH for a program that can read private data.
    static func request(repository: String, endpoint: String = "contents/data/sunset.json?ref=main",
                        accept: String = "application/vnd.github.raw+json") throws -> Process {
        guard repository.wholeMatch(of: #/[A-Za-z0-9_-]+/[A-Za-z0-9_.-]+/#) != nil,
              !repository.hasSuffix("/."), !repository.hasSuffix("/..") else {
            throw URLError(.badURL)
        }
        let process = Process()
        process.currentDirectoryURL = URL(fileURLWithPath: "/")
        process.arguments = ["api", "--hostname", "github.com", "--method", "GET",
                             "-H", "Accept: \(accept)",
                             "repos/\(repository)/\(endpoint)"]
        process.environment = [
            "HOME": NSHomeDirectory(), "PATH": "/usr/bin:/bin",
            "GH_PROMPT_DISABLED": "1", "GH_NO_UPDATE_NOTIFIER": "1",
        ]
        process.standardInput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        return process
    }

    static func fetch(repository: String) throws -> Data {
        try read(request(repository: repository), limit: 32 * 1024 * 1024)
    }

    static func read(_ process: Process, limit: Int, timeout: Double = 20) throws -> Data {
        guard let path = ["/opt/homebrew/bin/gh", "/usr/local/bin/gh"]
            .first(where: FileManager.default.isExecutableFile(atPath:)) else {
            throw CocoaError(.fileNoSuchFile)
        }
        process.executableURL = URL(fileURLWithPath: path)
        let output = Pipe()
        process.standardOutput = output
        try process.run()
        DispatchQueue.global().asyncAfter(deadline: .now() + timeout) { [weak process] in
            if let process, process.isRunning { process.terminate() }
        }
        // Drain stdout before waiting. A full pipe would stall larger snapshots.
        var data = Data()
        defer {
            try? output.fileHandleForReading.close()
            if process.isRunning { process.terminate() }
        }
        while let part = try output.fileHandleForReading.read(upToCount: 65536), !part.isEmpty {
            guard part.count <= limit - data.count else { throw URLError(.dataLengthExceedsMaximum) }
            data.append(part)
        }
        process.waitUntilExit()
        guard process.terminationStatus == 0, !data.isEmpty else {
            throw URLError(.cannotLoadFromNetwork)
        }
        return data
    }
}
