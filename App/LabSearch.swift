// Adapted for Swift from hyperion-cs/appleseum v1.2.1, frontend/src/api/searchNorm.ts (Apache-2.0).
import Foundation

enum LabSearch {
    static let latin: [Character: String] = [
        "а": "a",
        "б": "b",
        "в": "v",
        "г": "g",
        "д": "d",
        "е": "e",
        "ж": "zh",
        "з": "z",
        "и": "i",
        "к": "k",
        "л": "l",
        "м": "m",
        "н": "n",
        "о": "o",
        "п": "p",
        "р": "r",
        "с": "s",
        "т": "t",
        "у": "u",
        "ф": "f",
        "х": "h",
        "ц": "ts",
        "ч": "ch",
        "ш": "sh",
        "щ": "sh",
        "ъ": "",
        "ы": "i",
        "ь": "",
        "э": "e",
        "ю": "iu",
        "я": "ia",
    ]
    static func compact(_ value: String) -> String {
        let folded = value.folding(options: [.diacriticInsensitive, .widthInsensitive], locale: nil).lowercased()
        return folded.filter { $0.isLetter || $0.isNumber }.map { latin[$0] ?? String($0) }.joined()
            .replacingOccurrences(of: "shch", with: "sh")
            .replacingOccurrences(of: "sch", with: "sh")
            .replacingOccurrences(of: "ph", with: "f")
            .replacingOccurrences(of: "kh", with: "h")
            .replacingOccurrences(of: "ck", with: "k")
    }

    static func matches(_ query: String, fields: [String]) -> Bool {
        if query.isEmpty || fields.contains(where: { $0.localizedCaseInsensitiveContains(query) }) { return true }
        let needle = compact(query)
        return !needle.isEmpty && fields.contains { compact($0).contains(needle) }
    }
}
