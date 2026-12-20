import Foundation

struct EngineEnvelope<T: Decodable>: Decodable {
    let ok: Bool
    let code: String?
    let error: String?
    let data: T?
}

struct AppleAccountInfo: Codable, Sendable {
    let Email: String
    let Name: String
    let StoreFront: String
    let Country: String
}

struct AccountPurchase: Identifiable, Codable, Hashable, Sendable {
    let id: Int64
    let name: String
    let purchasedAt: String
    let artworkUrl: String
    let size: Int64?
    let delisted: Bool

    var formattedSize: String {
        guard let size, size > 0 else { return "—" }
        return ByteCountFormatter.string(fromByteCount: size, countStyle: .file)
    }

    var shortDate: String {
        guard purchasedAt.count >= 10 else { return purchasedAt }
        return String(purchasedAt.prefix(10))
    }
}

struct CatalogProgressDTO: Codable, Sendable {
    let loading: Bool
    let progress: Double
}

struct VersionListResult: Codable, Sendable {
    let ids: [String]
    let latest: String
}

struct TransferSnapshot: Codable, Sendable {
    let taskId: String
    let stage: String
    let received: Int64
    let total: Int64
    let speedBps: Double
    let elapsedSec: Double
    let done: Bool
    let ok: Bool
    let cancelled: Bool
    let code: String?
    let error: String?
    let finalPath: String?
}

struct RepackOptionsDTO: Codable, Sendable {
    let cleanMetadata: Bool
    let removeSinfs: Bool
    let removePortable: Bool
    let normalizeZip: Bool
}

struct StoreVersionInfo: Identifiable, Codable, Hashable, Sendable {
    var id: String { "\(version)#\(build)" }
    let version: String
    let build: String
    let minOs: String
    let releasedAt: String
    let publishedAt: String
    let cdHash: String
    let sizeBytes: UInt64
    let sha256: String
    let downloadUrl: String

    var formattedSize: String {
        guard sizeBytes > 0 else { return "—" }
        return ByteCountFormatter.string(fromByteCount: Int64(sizeBytes), countStyle: .file)
    }

    var shortReleasedAt: String {
        guard releasedAt.count >= 10 else { return releasedAt }
        return String(releasedAt.prefix(10))
    }
}

struct StoreCatalogApp: Identifiable, Codable, Hashable, Sendable {
    var id: String { "\(bundleId)@\(version)#\(build)" }
    let bundleId: String
    let name: String
    let productName: String
    let developerName: String
    let appStoreId: UInt64
    let country: String
    let category: String
    let tags: [String]
    let icon: String
    let version: String
    let build: String
    let minOs: String
    let sizeBytes: UInt64
    let sha256: String
    let downloadUrl: String
    let releaseId: String
    let versions: [StoreVersionInfo]

    var formattedSize: String {
        guard sizeBytes > 0 else { return "—" }
        return ByteCountFormatter.string(fromByteCount: Int64(sizeBytes), countStyle: .file)
    }
}

struct IPADetails: Codable, Sendable {
    let bundleId: String
    let displayName: String
    let version: String
    let build: String
    let minimumOs: String
    let versionId: String
    let releasedAt: String
    let artistName: String
    let artistId: Int64
    let itemId: Int64
    let sizeBytes: Int64
    let sha256: String
    let metadataPrivacy: String
    let accountHint: String
    let portableManifest: String
    let portableRecipeCount: Int
    let manifestReplicationCount: Int
    let needsZipNormalization: Bool
    let sinfCount: Int
    let cryptId: Int
    let codeSignStatus: String
    let codeSignIntegrity: String
    let codeSignSigner: String
    let codeSignTeamId: String
    let hasCodeResources: Bool
    let hasProvisioningProfile: Bool
    let profileType: String
    let profileExpiresAt: String
    let profileExpired: Bool
    let certExpiresAt: String
    let certExpired: Bool
}

struct DrmKeyExportDTO: Codable, Sendable, Equatable {
    let token: String
    let json: String
    let dsid: String
    let userHex: String
    let keyCount: Int
    let label: String
}

enum IPAPackageMode: String, CaseIterable, Identifiable, Codable, Sendable {
    case keepAll
    case cleanMetadata
    case portable
    case removeSinfs

    var id: String { rawValue }

    var shortTitle: String {
        switch self {
        case .keepAll: return "Личная (с SINF)"
        case .cleanMetadata: return "Без метаданных"
        case .portable: return "Переносимый"
        case .removeSinfs: return "Без SINF"
        }
    }

    var title: String {
        switch self {
        case .keepAll: return "Личная копия (сохранить SINF и метаданные)"
        case .cleanMetadata: return "Очистить метаданные (оставить SINF)"
        case .portable: return "Переносимый IPA (AppleseumManifest.json)"
        case .removeSinfs: return "Удалить SINF и метаданные (без привязки)"
        }
    }

    var explanation: String {
        switch self {
        case .keepAll:
            return "Сохраняет оригинальный iTunesMetadata.plist и SC_Info/*.sinf для установки под тем же Apple Account."
        case .cleanMetadata:
            return "Удаляет email, DSID и данные владельца из iTunesMetadata.plist, оставляя FairPlay SINF и нормализуя ZIP."
        case .portable:
            return "Извлекает рецепты FairPlay в AppleseumManifest.json, удаляет привязанный SINF и данные владельца — потом можно вшить SINF под любой Apple Account."
        case .removeSinfs:
            return "Удаляет данные аккаунта и SC_Info/*.sinf. Внимание: зашифрованные приложения (cryptId = 1) не запустятся без синтеза SINF или переподписи."
        }
    }

    var fileSuffix: String {
        switch self {
        case .keepAll: return "original"
        case .cleanMetadata: return "clean-meta"
        case .portable: return "portable"
        case .removeSinfs: return "no-sinf"
        }
    }

    var cleanMetadataFlag: Bool { self != .keepAll }
    var removeSinfsFlag: Bool { self == .removeSinfs || self == .portable }
}

enum IPAExportMode: String, CaseIterable, Identifiable, Sendable {
    case forAccount
    case portable
    case cleanMetadata
    case original
    case removeSinfs

    var id: String { rawValue }

    var shortTitle: String {
        switch self {
        case .forAccount: return "Для аккаунта"
        case .portable: return "Переносимый"
        case .cleanMetadata: return "Без мет."
        case .original: return "Оригинал"
        case .removeSinfs: return "Без SINF"
        }
    }

    var title: String {
        switch self {
        case .forAccount: return "Для аккаунта (вшить SC_Info/*.sinf)"
        case .portable: return "Переносимый (AppleseumManifest.json)"
        case .cleanMetadata: return "Очистить метаданные (оставить SINF)"
        case .original: return "Исходный файл из библиотеки"
        case .removeSinfs: return "Удалить SINF и метаданные"
        }
    }

    var explanation: String {
        switch self {
        case .forAccount:
            return "Синтезирует SC_Info/*.sinf из AppleseumManifest.json под ваш Apple Account (или вставленный DRM-ключ) и очищает лишние метаданные. Такой .ipa запускается на iOS после установки через S0n1c OTA."
        case .portable:
            return "Создаёт чистый архив с AppleseumManifest.json без SINF и данных аккаунта (как в appleseum-store)."
        case .cleanMetadata:
            return "Удаляет email и DSID владельца из iTunesMetadata.plist, оставляя текущий SINF и нормализуя ZIP."
        case .original:
            return "Отдаёт текущий .ipa из библиотеки без дополнительной перепаковки."
        case .removeSinfs:
            return "Удаляет данные аккаунта и SC_Info/*.sinf. Зашифрованные файлы (cryptId = 1) без синтеза SINF или переподписи на iOS не запустятся."
        }
    }
}

enum PackageState: String, Codable, Sendable {
    case downloading
    case processing
    case ready
    case failed
    case cancelled
}

struct IPAArchiveRecord: Identifiable, Codable, Equatable, Sendable {
    let id: UUID
    /// Функция appleseum v1.2.1: редактируемое название записи
    var displayName: String
    var bundleId: String
    var version: String
    var build: String
    var minimumOs: String
    var versionId: String
    var releasedAt: String
    var artistName: String
    let sourceLabel: String
    var sourceAppId: Int64?
    var sourceVersionId: String?
    var sourceDownloadUrl: String?
    var expectedSha256: String?
    var sourcePackageMode: IPAPackageMode?
    var state: PackageState
    var stageLabel: String
    var receivedBytes: Int64
    var totalBytes: Int64
    var speedBps: Double
    var elapsedSec: Double
    var fileSizeBytes: Int64
    var sha256: String?
    var metadataPrivacy: String
    var accountHint: String
    var portableManifest: String
    var portableRecipeCount: Int
    var manifestReplicationCount: Int
    var needsZipNormalization: Bool
    var sinfCount: Int
    var cryptId: Int
    var codeSignStatus: String
    var codeSignIntegrity: String
    var codeSignSigner: String
    var codeSignTeamId: String
    var profileType: String
    var profileExpiresAt: String
    var profileExpired: Bool
    var certExpiresAt: String
    var certExpired: Bool
    var localIPAURL: URL?
    var errorMessage: String?
    let createdAt: Date

    var isActive: Bool {
        state == .downloading || state == .processing
    }

    var progressFraction: Double? {
        guard totalBytes > 0 else { return nil }
        return min(1.0, max(0.0, Double(receivedBytes) / Double(totalBytes)))
    }

    var formattedSize: String {
        let bytes = fileSizeBytes > 0 ? fileSizeBytes : totalBytes
        guard bytes > 0 else { return "—" }
        return ByteCountFormatter.string(fromByteCount: bytes, countStyle: .file)
    }

    var formattedReceived: String {
        ByteCountFormatter.string(fromByteCount: max(0, receivedBytes), countStyle: .file)
    }

    var formattedTotal: String {
        guard totalBytes > 0 else { return "…" }
        return ByteCountFormatter.string(fromByteCount: totalBytes, countStyle: .file)
    }

    var formattedSpeed: String {
        guard speedBps > 0 else { return "—" }
        let bytes = Int64(speedBps)
        return "\(ByteCountFormatter.string(fromByteCount: bytes, countStyle: .file))/с"
    }

    var formattedETA: String? {
        guard speedBps > 1024, totalBytes > receivedBytes else { return nil }
        let sec = Int((Double(totalBytes - receivedBytes) / speedBps).rounded())
        if sec < 60 { return "~\(max(1, sec)) с" }
        let min = sec / 60
        let rem = sec % 60
        return rem == 0 ? "~\(min) мин" : "~\(min) мин \(rem) с"
    }

    var filePrivacySummary: String {
        if metadataPrivacy == "account" {
            return "account_data (есть данные аккаунта)"
        }
        if sinfCount > 0 && portableManifest != "valid" {
            return "sinf_traces (привязка SINF)"
        }
        return "clean (без данных аккаунта)"
    }
}
