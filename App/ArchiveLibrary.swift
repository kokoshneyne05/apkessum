import Foundation
import CryptoKit
import ZIPFoundation

struct PackageRecord: Identifiable, Codable, Hashable, Sendable {
    let id: String
    let name: String
    let bundle: String
    let version: String
    let build: String
    let minimum: String
    let bytes: Int64
    let imported: Date
    let url: URL
}

enum LibraryError: String, LocalizedError {
    case invalid = "Ожидается IPA с одним Payload/*.app/Info.plist и идентификатором приложения."
    case limit = "Превышен лимит архива (8 ГиБ), числа записей (100 000) или Info.plist (2 МиБ)."
    case duplicate = "Этот файл уже есть в библиотеке."
    case damaged = "Не удалось проверить Info.plist."
    var errorDescription: String? { rawValue }
}

actor ArchiveLibrary {
    let root: URL
    private let fm = FileManager.default

    init(root: URL) { self.root = root }

    func list() throws -> [PackageRecord] {
        try fm.createDirectory(at: root, withIntermediateDirectories: true)
        let folders = try fm.contentsOfDirectory(at: root, includingPropertiesForKeys: nil, options: .skipsHiddenFiles)
        return try folders.map { folder in
            let data = try Data(contentsOf: folder.appendingPathComponent("record.json"))
            let record = try JSONDecoder().decode(PackageRecord.self, from: data)
            guard record.id == folder.lastPathComponent, record.id.count == 64,
                  record.id.allSatisfy({ $0.isHexDigit }) else { throw LibraryError.damaged }
            // App container IDs can change across launches. Rebase the file URL.
            return PackageRecord(id: record.id, name: record.name, bundle: record.bundle,
                version: record.version, build: record.build, minimum: record.minimum,
                bytes: record.bytes, imported: record.imported, url: folder.appendingPathComponent("Original.ipa"))
        }.sorted { $0.imported > $1.imported }
    }

    func remove(_ record: PackageRecord) throws {
        try fm.removeItem(at: root.appendingPathComponent(record.id))
    }

    func add(_ source: URL) throws -> PackageRecord {
        guard source.pathExtension.lowercased() == "ipa" else { throw LibraryError.invalid }
        let access = source.startAccessingSecurityScopedResource()
        defer { if access { source.stopAccessingSecurityScopedResource() } }
        let stage = root.appendingPathComponent("." + UUID().uuidString)
        try fm.createDirectory(at: stage, withIntermediateDirectories: true)
        defer { try? fm.removeItem(at: stage) }
        let copy = stage.appendingPathComponent("Original.ipa")
        let input = try FileHandle(forReadingFrom: source)
        defer { try? input.close() }
        try Data().write(to: copy, options: .completeFileProtection)
        let output = try FileHandle(forWritingTo: copy)
        var hash = SHA256()
        var bytes: Int64 = 0
        do {
            while let data = try input.read(upToCount: 1024 * 1024), !data.isEmpty {
                try Task.checkCancellation()
                bytes += Int64(data.count)
                guard bytes <= 8_589_934_592 else { throw LibraryError.limit }
                hash.update(data: data)
                try output.write(contentsOf: data)
            }
            try output.close()
        } catch {
            try? output.close()
            throw error
        }
        let id = hash.finalize().map { String(format: "%02x", $0) }.joined()
        let folder = root.appendingPathComponent(id)
        guard !fm.fileExists(atPath: folder.path) else { throw LibraryError.duplicate }
        let archive = try Archive(url: copy, accessMode: .read)
        var found: Entry?
        for (index, entry) in archive.enumerated() {
            guard index < 100_000 else { throw LibraryError.limit }
            let parts = entry.path.split(separator: "/", omittingEmptySubsequences: false)
            guard parts.count == 3, parts[0] == "Payload", parts[1].hasSuffix(".app"),
                  parts[2] == "Info.plist" else { continue }
            guard found == nil, entry.type == .file else { throw LibraryError.invalid }
            found = entry
        }
        guard let entry = found else { throw LibraryError.invalid }
        let maxPlist = 2 * 1024 * 1024
        guard entry.uncompressedSize <= UInt64(maxPlist) else { throw LibraryError.limit }
        var plist = Data()
        let crc = try archive.extract(entry) { chunk in
            guard plist.count + chunk.count <= maxPlist else { throw LibraryError.limit }
            plist.append(chunk)
        }
        guard crc == entry.checksum, UInt64(plist.count) == entry.uncompressedSize else { throw LibraryError.damaged }
        let info = try PropertyListSerialization.propertyList(from: plist, format: nil) as? [String: Any]
        func field(_ key: String) -> String? {
            guard let raw = info?[key] as? String else { return nil }
            let value = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            return value.isEmpty ? nil : String(value.prefix(255))
        }
        guard let bundle = field("CFBundleIdentifier") else { throw LibraryError.invalid }
        let item = PackageRecord(id: id, name: field("CFBundleDisplayName") ?? field("CFBundleName") ?? bundle,
            bundle: bundle, version: field("CFBundleShortVersionString") ?? "—",
            build: field("CFBundleVersion") ?? "—", minimum: field("MinimumOSVersion") ?? "—",
            bytes: bytes, imported: Date(), url: folder.appendingPathComponent("Original.ipa"))
        try JSONEncoder().encode(item).write(to: stage.appendingPathComponent("record.json"), options: .completeFileProtection)
        try fm.moveItem(at: stage, to: folder)
        return item
    }
}
