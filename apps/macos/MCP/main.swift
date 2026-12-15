import Foundation

// Bound the line buffer even for a client that never finishes a request.
var server = MCPServer()
let limit = 256 * 1024
var line = Data()
var oversized = false
let input = FileHandle.standardInput
let output = FileHandle.standardOutput

func respond() throws {
    let response = oversized ? MCPServer.error(NSNull(), -32600, "Request too large") : server.handle(line)
    if let response {
        var bytes = try JSONSerialization.data(withJSONObject: response, options: .withoutEscapingSlashes)
        bytes.append(10)
        try output.write(contentsOf: bytes)
    }
    oversized = false
    line.removeAll(keepingCapacity: true)
}

do {
    while true {
        let chunk = input.availableData
        if chunk.isEmpty { break }
        for byte in chunk {
            if byte == 10 {
                try respond()
            } else if line.count < limit {
                line.append(byte)
            } else {
                oversized = true
            }
        }
    }
    if !line.isEmpty { try respond() }
} catch {
    exit(1)
}
