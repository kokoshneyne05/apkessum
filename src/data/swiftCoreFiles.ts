export interface SwiftProjectFile {
  path: string;
  folder: string;
  name: string;
  language: 'swift' | 'xml' | 'yaml' | 'markdown' | 'go' | 'c';
  summary: string;
  content: string;
}

export const SWIFT_CORE_FILES: SwiftProjectFile[] = [
  {
    path: 'project.yml',
    folder: 'Корень проекта',
    name: 'project.yml',
    language: 'yaml',
    summary: 'XcodeGen-конфигурация, линкует реальную статическую библиотеку libappleseum.a из hyperion-cs/appleseum v1.2.1 (applekit).',
    content: `name: Appleseum
options:
  bundleIdPrefix: io.github.hyperioncs
  deploymentTarget:
    iOS: "18.0"
  createIntermediateGroups: true
  defaultConfig: Release

settings:
  base:
    SWIFT_VERSION: "5.0"
    SWIFT_STRICT_CONCURRENCY: minimal
    ENABLE_USER_SCRIPT_SANDBOXING: YES
    DEVELOPMENT_TEAM: ""
    CODE_SIGN_STYLE: Automatic
    PRODUCT_NAME: Appleseum

targets:
  Appleseum:
    type: application
    platform: iOS
    deploymentTarget: "18.0"
    sources:
      - path: Appleseum
        excludes:
          - "Resources/**"
          - "Bridge/*.h"
    resources:
      - path: Appleseum/Resources/Assets.xcassets
        optional: true
    info:
      path: Appleseum/Resources/Info.plist
    entitlements:
      path: Appleseum/Resources/Appleseum.entitlements
    settings:
      base:
        PRODUCT_BUNDLE_IDENTIFIER: io.github.hyperioncs.appleseum
        MARKETING_VERSION: "1.2.1"
        CURRENT_PROJECT_VERSION: "2706"
        TARGETED_DEVICE_FAMILY: "1,2"
        SUPPORTS_XR_DESIGNED_FOR_IPHONE_IPAD: YES
        SWIFT_OBJC_BRIDGING_HEADER: Appleseum/Bridge/Appleseum-Bridging-Header.h
        HEADER_SEARCH_PATHS:
          - "$(inherited)"
          - "$(SRCROOT)/Appleseum/Bridge"
        LIBRARY_SEARCH_PATHS:
          - "$(inherited)"
          - "$(SRCROOT)/Vendor"
        OTHER_LDFLAGS:
          - "$(inherited)"
          - "-lappleseum"
          - "-lresolv"
          - "-framework"
          - "CoreFoundation"
          - "-framework"
          - "Security"
    scheme:
      testTargets: []
      gatherCoverageData: false
`,
  },
  {
    path: 'README.md',
    folder: 'Корень проекта',
    name: 'README.md',
    language: 'markdown',
    summary: 'Описание настоящего 1-в-1 порта через c-archive движок hyperion-cs/appleseum v1.2.1.',
    content: `# Appleseum iOS — настоящий движок hyperion-cs/appleseum v1.2.1

Это нативное SwiftUI-приложение **линкует настоящий, неизменённый Go-движок \`applekit\` и \`applekit/ipa\`** из \`hyperion-cs/appleseum\` (тег \`appleseum-v1.2.1\`) через \`go build -buildmode=c-archive\` (\`libappleseum.a\`) прямо внутри GitHub Actions на \`macos-latest\`.

## Что именно работает 1-в-1

- **Вход Apple Account**: настоящий GrandSlam SRP-6a 2048-bit + IDMS/ADI provisioning + uTLS Configurator + 2FA (\`applekit.Authenticator.SignIn\`), сохранение устройства в \`apple-device.json\` и сессии в Keychain.
- **История покупок и удалённых приложений**: \`client.Catalog\` (\`ph2.itunes.apple.com/settings\` + \`/purchaseHistory\`) с живым прогрессом синхронизации, обложками, фильтрами **Все / Удалённые / Активные** и выбором прошлых версий.
- **Каталог Appleseum Store**: загрузка \`index.v2.zip\` (\`index.v2.yaml\`) и иконок \`icons.zip\`, все версии каждого приложения, поиск, категории и проверка SHA-256 после скачивания.
- **Живой загрузчик с прогрессом**: полоса прогресса, скачано/всего МБ, реальная скорость (\`МБ/с\`), оценка оставшегося времени (ETA), таймер подключения, кнопки **Отменить** и **Повторить** как для Apple Account, так и для Appleseum Store.
- **Выбор режима SINF и метаданных (до скачивания и до экспорта)**: для «Покупок», импорта и листа «Экспорт .ipa» можно выбрать: сохранить личную копию (SINF + метаданные), очистить \`iTunesMetadata.plist\` (сохранив SINF), создать переносимый архив с \`AppleseumManifest.json\`, или удалить \`SC_Info/*.sinf\`.
- **Синтез FairPlay SINF для аккаунта (v1.2.1)**: экспорт в режиме **«Для аккаунта (вшить SINF)»** (\`Appleseum_ExportAccountIPA\`) синтезирует \`SC_Info/*.sinf\` из \`AppleseumManifest.json\` под активный Apple Account или вставленный FairPlay DRM-ключ (\`Appleseum_ExportDrmKey\`) с помощью \`applekit/ipa.SynthesizeSinfsFromManifest\` и \`OpenSinfOverlay\`, чтобы приложения из \`appleseum-store\` и переносимые \`.ipa\` запускались на iOS без вылета.
- **Полный инспектор и перепаковка IPA**: \`applekit/ipa.InspectDetails\` (подпись, Team ID, сертификат, профиль, CryptID, SINF, \`AccountHint\`, \`MetadataPrivacy\`, \`PortableManifest\`, SHA-256) и \`applekit/ipa.RepackIpa\`, переименование записей (v1.2.1), экспорт через \`ShareLink\`.

Локальный сервер и \`itms-services://\` полностью убраны.
`,
  },
  {
    path: 'Appleseum/AppleseumApp.swift',
    folder: 'Appleseum',
    name: 'AppleseumApp.swift',
    language: 'swift',
    summary: 'Точка входа SwiftUI с поддержкой прямого импорта .ipa из «Файлов» и AirDrop.',
    content: `import SwiftUI

@main
struct AppleseumApp: App {
    @State private var controller = AppController()

    var body: some Scene {
        WindowGroup {
            RootTabView(controller: controller)
                .task {
                    await controller.bootstrap()
                }
                .onOpenURL { url in
                    controller.handleIncomingURL(url)
                }
        }
    }
}
`,
  },
  {
    path: 'Appleseum/Models/AppModels.swift',
    folder: 'Appleseum/Models',
    name: 'AppModels.swift',
    language: 'swift',
    summary: 'Модели для applekit, живого прогресса/скорости, всех версий appleseum-store v2 и полного инспектора applekit/ipa.',
    content: `import Foundation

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
    var id: String { "\\(version)#\\(build)" }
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
    var id: String { "\\(bundleId)@\\(version)#\\(build)" }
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
        return "\\(ByteCountFormatter.string(fromByteCount: bytes, countStyle: .file))/с"
    }

    var formattedETA: String? {
        guard speedBps > 1024, totalBytes > receivedBytes else { return nil }
        let sec = Int((Double(totalBytes - receivedBytes) / speedBps).rounded())
        if sec < 60 { return "~\\(max(1, sec)) с" }
        let min = sec / 60
        let rem = sec % 60
        return rem == 0 ? "~\\(min) мин" : "~\\(min) мин \\(rem) с"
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
`,
  },
  {
    path: 'Appleseum/Core/KeychainVault.swift',
    folder: 'Appleseum/Core',
    name: 'KeychainVault.swift',
    language: 'swift',
    summary: 'Безопасное хранение JSON-сессии applekit (cookies + passwordToken + parameters) в iOS Keychain.',
    content: `import Foundation
import Security

actor KeychainVault {
    private let service = "io.github.hyperioncs.appleseum.core"
    private let sessionAccount = "applekit-session-json"

    func saveSessionJSON(_ json: String) {
        let data = Data(json.utf8)
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: sessionAccount,
        ]
        SecItemDelete(query as CFDictionary)

        var attrs = query
        attrs[kSecValueData as String] = data
        attrs[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(attrs as CFDictionary, nil)
    }

    func loadSessionJSON() -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: sessionAccount,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var result: AnyObject?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data else {
            return nil
        }
        return String(data: data, encoding: .utf8)
    }

    func clearSession() {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: sessionAccount,
        ]
        SecItemDelete(query as CFDictionary)
    }
}
`,
  },
  {
    path: 'Appleseum/Core/StoreDownloadManager.swift',
    folder: 'Appleseum/Core',
    name: 'StoreDownloadManager.swift',
    language: 'swift',
    summary: 'Нативный URLSessionDownloadDelegate для Appleseum Store с реальной скоростью (МБ/с), ETA, прогрессом, отменой и таймаутами.',
    content: `import Foundation

struct StoreDownloadProgress: Sendable {
    let received: Int64
    let total: Int64
    let speedBps: Double
    let elapsedSec: Double
}

final class StoreDownloadManager: NSObject, URLSessionDownloadDelegate, @unchecked Sendable {
    private let lock = NSLock()
    private var session: URLSession?
    private var activeTasks: [Int: UUID] = [:]
    private var taskById: [UUID: URLSessionDownloadTask] = [:]
    private var destinations: [UUID: URL] = [:]
    private var state: [UUID: (started: Date, lastAt: Date, lastBytes: Int64, speed: Double)] = [:]
    private let onProgress: @Sendable (UUID, StoreDownloadProgress) -> Void
    private let onFinish: @Sendable (UUID, Result<URL, Error>) -> Void

    init(
        onProgress: @escaping @Sendable (UUID, StoreDownloadProgress) -> Void,
        onFinish: @escaping @Sendable (UUID, Result<URL, Error>) -> Void
    ) {
        self.onProgress = onProgress
        self.onFinish = onFinish
        super.init()
    }

    private func ensureSession() -> URLSession {
        lock.lock()
        if let existing = session {
            lock.unlock()
            return existing
        }
        lock.unlock()

        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 30
        config.timeoutIntervalForResource = 600
        config.waitsForConnectivity = true
        config.httpAdditionalHeaders = ["User-Agent": "Appleseum-StoreClient"]
        let created = URLSession(configuration: config, delegate: self, delegateQueue: nil)

        lock.lock()
        let finalSession: URLSession
        if let existing = session {
            finalSession = existing
            lock.unlock()
            created.invalidateAndCancel()
        } else {
            session = created
            finalSession = created
            lock.unlock()
        }
        return finalSession
    }

    func start(id: UUID, url: URL, destination: URL) {
        let activeSession = ensureSession()
        let task = activeSession.downloadTask(with: url)
        let now = Date()
        lock.lock()
        activeTasks[task.taskIdentifier] = id
        taskById[id] = task
        destinations[id] = destination
        state[id] = (started: now, lastAt: now, lastBytes: 0, speed: 0)
        lock.unlock()
        task.resume()
    }

    func cancel(id: UUID) {
        let task: URLSessionDownloadTask? = lock.withLock {
            taskById[id]
        }
        task?.cancel()
    }

    nonisolated func urlSession(
        _ session: URLSession,
        downloadTask: URLSessionDownloadTask,
        didWriteData bytesWritten: Int64,
        totalBytesWritten: Int64,
        totalBytesExpectedToWrite: Int64
    ) {
        let snap: (UUID, StoreDownloadProgress)? = lock.withLock {
            guard let id = activeTasks[downloadTask.taskIdentifier],
                  var entry = state[id] else {
                return nil
            }
            let now = Date()
            let dt = now.timeIntervalSince(entry.lastAt)
            let elapsed = now.timeIntervalSince(entry.started)
            guard dt >= 0.2 else { return nil }
            let instant = Double(max(0, totalBytesWritten - entry.lastBytes)) / dt
            entry.speed = entry.speed <= 0 ? instant : (entry.speed * 0.65 + instant * 0.35)
            entry.lastAt = now
            entry.lastBytes = totalBytesWritten
            state[id] = entry
            let progress = StoreDownloadProgress(
                received: totalBytesWritten,
                total: totalBytesExpectedToWrite > 0 ? totalBytesExpectedToWrite : 0,
                speedBps: entry.speed,
                elapsedSec: elapsed
            )
            return (id, progress)
        }
        if let (id, progress) = snap {
            onProgress(id, progress)
        }
    }

    nonisolated func urlSession(
        _ session: URLSession,
        downloadTask: URLSessionDownloadTask,
        didFinishDownloadingTo location: URL
    ) {
        let context: (UUID, URL)? = lock.withLock {
            guard let id = activeTasks[downloadTask.taskIdentifier],
                  let dst = destinations[id] else {
                return nil
            }
            return (id, dst)
        }
        guard let (id, dst) = context else { return }

        if let http = downloadTask.response as? HTTPURLResponse,
           !(200...299).contains(http.statusCode) {
            cleanup(taskId: downloadTask.taskIdentifier, id: id)
            onFinish(id, .failure(EngineCallError(
                code: "http_error",
                message: "Сервер вернул HTTP \\(http.statusCode) при скачивании IPA."
            )))
            return
        }

        do {
            try FileManager.default.createDirectory(
                at: dst.deletingLastPathComponent(),
                withIntermediateDirectories: true
            )
            if FileManager.default.fileExists(atPath: dst.path) {
                try FileManager.default.removeItem(at: dst)
            }
            try FileManager.default.moveItem(at: location, to: dst)
            cleanup(taskId: downloadTask.taskIdentifier, id: id)
            onFinish(id, .success(dst))
        } catch {
            cleanup(taskId: downloadTask.taskIdentifier, id: id)
            onFinish(id, .failure(error))
        }
    }

    nonisolated func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard let error else { return }
        let id: UUID? = lock.withLock {
            activeTasks[task.taskIdentifier]
        }
        guard let id else { return }
        cleanup(taskId: task.taskIdentifier, id: id)
        onFinish(id, .failure(error))
    }

    private func cleanup(taskId: Int, id: UUID) {
        lock.withLock {
            activeTasks.removeValue(forKey: taskId)
            taskById.removeValue(forKey: id)
            destinations.removeValue(forKey: id)
            state.removeValue(forKey: id)
        }
    }
}
`,
  },
  {
    path: 'Appleseum/Bridge/AppleseumCoreBridge.swift',
    folder: 'Appleseum/Bridge',
    name: 'AppleseumCoreBridge.swift',
    language: 'swift',
    summary: 'Swift 5 обёртка над libappleseum.a: вход, каталог с прогрессом, потоковая загрузка с отменой, иконки и полный repack IPA.',
    content: `import Foundation

struct EngineCallError: LocalizedError {
    let code: String
    let message: String

    var errorDescription: String? {
        switch code {
        case "two_factor_required":
            return "Apple запросил 6-значный код подтверждения (2FA)."
        case "credentials_rejected":
            return "Неверный Apple ID или пароль."
        case "password_rejected":
            return "Пароль отклонён Apple."
        case "verification_code_rejected":
            return "Неверный код подтверждения 2FA. Попробуйте снова."
        case "verification_expired":
            return "Время ожидания кода 2FA истекло. Начните вход заново."
        case "device_verification_required":
            return "Требуется подтверждение устройства со стороны Apple (\\(message))."
        case "denied":
            return "Доступ отклонён сервером Apple (403): \\(message)"
        case "unavailable":
            return "Сервер Apple временно недоступен: \\(message)"
        case "purchase_auth_required":
            return "Для загрузки истории покупок требуется повторный вход в аккаунт."
        case "cancelled":
            return "Загрузка отменена."
        default:
            return message.isEmpty ? "Ошибка движка (\\(code))." : message
        }
    }
}

/// Вызывает настоящий, неизменённый движок hyperion-cs/appleseum (v1.2.1) из libappleseum.a.
enum AppleseumCoreBridge {
    private static func consumeCString(_ ptr: UnsafeMutablePointer<CChar>?) -> String {
        guard let ptr else { return #"{"ok":false,"code":"null_response","error":"empty C response"}"# }
        defer { Appleseum_Free(ptr) }
        return String(cString: ptr)
    }

    private static func decodeRawJSON(_ json: String) throws -> [String: Any] {
        guard let data = json.data(using: .utf8),
              let obj = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw EngineCallError(code: "decode_error", message: json)
        }
        return obj
    }

    private static func decodeResult<T: Decodable>(_ json: String, as type: T.Type) throws -> T {
        guard let data = json.data(using: .utf8) else {
            throw EngineCallError(code: "decode_error", message: "invalid UTF-8")
        }
        let env = try JSONDecoder().decode(EngineEnvelope<T>.self, from: data)
        guard env.ok else {
            throw EngineCallError(code: env.code ?? "error", message: env.error ?? "")
        }
        guard let payload = env.data else {
            throw EngineCallError(code: "missing_data", message: "Движок не вернул данные.")
        }
        return payload
    }

    private static func withMutableCString<R>(_ string: String, _ body: (UnsafeMutablePointer<CChar>?) -> R) -> R {
        let dup = strdup(string)
        defer { free(dup) }
        return body(dup)
    }

    static func initialize(dataDir: String) async throws {
        try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(dataDir) { consumeCString(Appleseum_Init($0)) }
            let dict = try decodeRawJSON(raw)
            if (dict["ok"] as? Bool) != true {
                throw EngineCallError(
                    code: (dict["code"] as? String) ?? "init_failed",
                    message: (dict["error"] as? String) ?? ""
                )
            }
        }.value
    }

    static func signIn(email: String, password: String, code: String) async throws -> (account: AppleAccountInfo, sessionJSON: String) {
        try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(email) { e in
                withMutableCString(password) { p in
                    withMutableCString(code) { c in
                        consumeCString(Appleseum_SignIn(e, p, c))
                    }
                }
            }
            let dict = try decodeRawJSON(raw)
            guard (dict["ok"] as? Bool) == true else {
                throw EngineCallError(
                    code: (dict["code"] as? String) ?? "error",
                    message: (dict["error"] as? String) ?? ""
                )
            }
            let accountData = try JSONSerialization.data(withJSONObject: dict["data"] ?? [:])
            let account = try JSONDecoder().decode(AppleAccountInfo.self, from: accountData)
            let sessionData = try JSONSerialization.data(withJSONObject: dict["session"] ?? [:])
            let sessionJSON = String(data: sessionData, encoding: .utf8) ?? "{}"
            return (account, sessionJSON)
        }.value
    }

    static func restoreSession(sessionJSON: String) async throws -> AppleAccountInfo {
        try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(sessionJSON) { consumeCString(Appleseum_RestoreSession($0)) }
            return try decodeResult(raw, as: AppleAccountInfo.self)
        }.value
    }

    static func signOut() async {
        await Task.detached(priority: .utility) {
            _ = consumeCString(Appleseum_SignOut())
        }.value
    }

    static func getCatalogProgress() async -> CatalogProgressDTO? {
        await Task.detached(priority: .utility) {
            let raw = consumeCString(Appleseum_GetCatalogProgress())
            return try? decodeResult(raw, as: CatalogProgressDTO.self)
        }.value
    }

    static func listCatalog() async throws -> [AccountPurchase] {
        try await Task.detached(priority: .userInitiated) {
            let raw = consumeCString(Appleseum_ListCatalog())
            return try decodeResult(raw, as: [AccountPurchase].self)
        }.value
    }

    static func listVersions(appId: Int64) async throws -> VersionListResult {
        try await Task.detached(priority: .userInitiated) {
            let raw = consumeCString(Appleseum_ListVersions(appId))
            return try decodeResult(raw, as: VersionListResult.self)
        }.value
    }

    static func startDownloadIPA(taskId: String, appId: Int64, versionId: String, outPath: String) async throws {
        try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(taskId) { t in
                withMutableCString(versionId) { v in
                    withMutableCString(outPath) { p in
                        consumeCString(Appleseum_StartDownloadIPA(t, appId, v, p))
                    }
                }
            }
            _ = try decodeResult(raw, as: String.self)
        }.value
    }

    static func getTransfer(taskId: String) async throws -> TransferSnapshot {
        try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(taskId) { consumeCString(Appleseum_GetTransfer($0)) }
            return try decodeResult(raw, as: TransferSnapshot.self)
        }.value
    }

    static func cancelTransfer(taskId: String) async {
        await Task.detached(priority: .userInitiated) {
            _ = withMutableCString(taskId) { consumeCString(Appleseum_CancelTransfer($0)) }
        }.value
    }

    static func inspectIPA(path: String) async throws -> IPADetails {
        try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(path) { consumeCString(Appleseum_InspectIPA($0)) }
            return try decodeResult(raw, as: IPADetails.self)
        }.value
    }

    static func repackIPA(srcPath: String, dstPath: String, options: RepackOptionsDTO) async throws -> IPADetails {
        let optsData = try JSONEncoder().encode(options)
        let optsJSON = String(data: optsData, encoding: .utf8) ?? "{}"
        return try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(srcPath) { s in
                withMutableCString(dstPath) { d in
                    withMutableCString(optsJSON) { o in
                        consumeCString(Appleseum_RepackIPA(s, d, o))
                    }
                }
            }
            return try decodeResult(raw, as: IPADetails.self)
        }.value
    }

    static func unbindIPA(srcPath: String, dstPath: String) async throws -> IPADetails {
        try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(srcPath) { s in
                withMutableCString(dstPath) { d in
                    consumeCString(Appleseum_UnbindIPA(s, d))
                }
            }
            return try decodeResult(raw, as: IPADetails.self)
        }.value
    }

    static func exportDrmKey() async throws -> DrmKeyExportDTO {
        try await Task.detached(priority: .userInitiated) {
            let raw = consumeCString(Appleseum_ExportDrmKey())
            return try decodeResult(raw, as: DrmKeyExportDTO.self)
        }.value
    }

    static func exportAccountIPA(srcPath: String, dstPath: String, drmKeyToken: String) async throws -> IPADetails {
        try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(srcPath) { s in
                withMutableCString(dstPath) { d in
                    withMutableCString(drmKeyToken) { k in
                        consumeCString(Appleseum_ExportAccountIPA(s, d, k))
                    }
                }
            }
            return try decodeResult(raw, as: IPADetails.self)
        }.value
    }

    static func makePortableIPA(srcPath: String, dstPath: String) async throws -> IPADetails {
        try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(srcPath) { s in
                withMutableCString(dstPath) { d in
                    consumeCString(Appleseum_MakePortableIPA(s, d))
                }
            }
            return try decodeResult(raw, as: IPADetails.self)
        }.value
    }

    static func fetchStoreIndex(cacheDir: String) async throws -> [StoreCatalogApp] {
        try await Task.detached(priority: .userInitiated) {
            let raw = withMutableCString(cacheDir) { consumeCString(Appleseum_FetchStoreIndex($0)) }
            return try decodeResult(raw, as: [StoreCatalogApp].self)
        }.value
    }

    static func fetchStoreIcons(cacheDir: String) async throws -> Int {
        try await Task.detached(priority: .utility) {
            let raw = withMutableCString(cacheDir) { consumeCString(Appleseum_FetchStoreIcons($0)) }
            return try decodeResult(raw, as: Int.self)
        }.value
    }
}
`,
  },
  {
    path: 'Appleseum/Core/AppController.swift',
    folder: 'Appleseum/Core',
    name: 'AppController.swift',
    language: 'swift',
    summary: 'Главный контроллер SwiftUI: живой прогресс/скорость/ETA, отмена и повтор загрузок, иконки и каталог, полный applekit/ipa.',
    content: `import Foundation
import SwiftUI

@MainActor
@Observable
final class AppController {
    var selectedTab = 0

    var account: AppleAccountInfo?
    var isAuthenticating = false
    var requiresTwoFactor = false
    var authError: String?
    var authErrorCode: String?

    var drmKeyInfo: DrmKeyExportDTO?
    var isFetchingDrmKey = false
    var drmKeyError: String?

    var purchases: [AccountPurchase] = []
    var isPurchasesLoading = false
    var purchasesProgress: Double = 0
    var purchasesError: String?

    var storeApps: [StoreCatalogApp] = []
    var isStoreLoading = false
    var storeError: String?
    var storeIconsReady = false

    var archives: [IPAArchiveRecord] = []
    var toastMessage: String?

    var defaultPackageMode: IPAPackageMode = .cleanMetadata {
        didSet {
            UserDefaults.standard.set(defaultPackageMode.rawValue, forKey: "appleseum.defaultPackageMode.v1")
        }
    }

    @ObservationIgnored private let vault = KeychainVault()
    @ObservationIgnored private let dataDir: URL
    @ObservationIgnored private let ipaDir: URL
    @ObservationIgnored private let storeCacheDir: URL
    @ObservationIgnored private var storeDownloader: StoreDownloadManager?
    @ObservationIgnored private var applePollTasks: [UUID: Task<Void, Never>] = [:]
    @ObservationIgnored private var storePollTimers: [UUID: Task<Void, Never>] = [:]

    init() {
        let appSupport = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        self.dataDir = appSupport.appendingPathComponent("AppleseumEngine", isDirectory: true)
        self.storeCacheDir = appSupport.appendingPathComponent("StoreCache", isDirectory: true)
        self.ipaDir = docs.appendingPathComponent("AppleseumIPA", isDirectory: true)
        try? FileManager.default.createDirectory(at: dataDir, withIntermediateDirectories: true)
        try? FileManager.default.createDirectory(at: storeCacheDir, withIntermediateDirectories: true)
        try? FileManager.default.createDirectory(at: ipaDir, withIntermediateDirectories: true)

        if let rawMode = UserDefaults.standard.string(forKey: "appleseum.defaultPackageMode.v1"),
           let savedMode = IPAPackageMode(rawValue: rawMode) {
            self.defaultPackageMode = savedMode
        }
    }

    private func ensureStoreDownloader() -> StoreDownloadManager {
        if let existing = storeDownloader {
            return existing
        }
        let manager = StoreDownloadManager(
            onProgress: { [weak self] id, snap in
                Task { @MainActor [weak self] in
                    self?.handleStoreProgress(id: id, snap: snap)
                }
            },
            onFinish: { [weak self] id, result in
                Task { @MainActor [weak self] in
                    self?.handleStoreFinish(id: id, result: result)
                }
            }
        )
        storeDownloader = manager
        return manager
    }

    func iconFileURL(for iconName: String) -> URL? {
        guard !iconName.isEmpty else { return nil }
        let url = storeCacheDir.appendingPathComponent("icons").appendingPathComponent(iconName)
        return FileManager.default.fileExists(atPath: url.path) ? url : nil
    }

    func bootstrap() async {
        loadPersistedArchives()
        do {
            try await AppleseumCoreBridge.initialize(dataDir: dataDir.path)
            if let saved = await vault.loadSessionJSON() {
                account = try? await AppleseumCoreBridge.restoreSession(sessionJSON: saved)
            }
        } catch {
            authError = error.localizedDescription
        }
        await refreshStoreIndex()
        if account != nil {
            await refreshPurchases()
        }
    }

    func handleIncomingURL(_ url: URL) {
        guard url.pathExtension.lowercased() == "ipa" else { return }
        selectedTab = 3
        Task { await importLocalIPA(from: url, mode: defaultPackageMode) }
    }

    func showToast(_ message: String) {
        toastMessage = message
        Task {
            try? await Task.sleep(for: .seconds(2.8))
            if toastMessage == message {
                toastMessage = nil
            }
        }
    }

    func signIn(email: String, password: String, code: String) async {
        isAuthenticating = true
        authError = nil
        authErrorCode = nil
        defer { isAuthenticating = false }

        do {
            let result = try await AppleseumCoreBridge.signIn(email: email, password: password, code: code)
            await vault.saveSessionJSON(result.sessionJSON)
            account = result.account
            requiresTwoFactor = false
            await refreshPurchases()
        } catch let err as EngineCallError {
            if err.code == "two_factor_required" {
                requiresTwoFactor = true
            }
            authErrorCode = err.code
            authError = err.localizedDescription
        } catch {
            authError = error.localizedDescription
        }
    }

    func signOut() async {
        for (_, task) in applePollTasks { task.cancel() }
        applePollTasks.removeAll()
        await AppleseumCoreBridge.signOut()
        await vault.clearSession()
        account = nil
        purchases = []
        drmKeyInfo = nil
        drmKeyError = nil
        requiresTwoFactor = false
        authError = nil
    }

    func loadDrmKey() async {
        guard account != nil else {
            drmKeyError = "Сначала войдите в Apple Account."
            return
        }
        isFetchingDrmKey = true
        drmKeyError = nil
        defer { isFetchingDrmKey = false }
        do {
            drmKeyInfo = try await AppleseumCoreBridge.exportDrmKey()
            showToast("FairPlay DRM-ключ получен")
        } catch {
            drmKeyError = error.localizedDescription
        }
    }

    /// Загружает ВСЕ покупки аккаунта (включая удалённые) через ph2.itunes.apple.com с прогрессом.
    func refreshPurchases() async {
        guard account != nil else { return }
        isPurchasesLoading = true
        purchasesProgress = 0
        purchasesError = nil

        let pollTask = Task {
            while !Task.isCancelled {
                if let dto = await AppleseumCoreBridge.getCatalogProgress(), dto.loading {
                    purchasesProgress = dto.progress
                }
                try? await Task.sleep(for: .milliseconds(250))
            }
        }

        defer {
            pollTask.cancel()
            isPurchasesLoading = false
        }

        do {
            purchases = try await AppleseumCoreBridge.listCatalog()
            purchasesProgress = 1
        } catch {
            purchasesError = error.localizedDescription
        }
    }

    /// Загружает реальный индекс hyperion-cs/appleseum-store (index.v2.zip) и иконки (icons.zip).
    func refreshStoreIndex() async {
        isStoreLoading = true
        storeError = nil
        defer { isStoreLoading = false }
        do {
            storeApps = try await AppleseumCoreBridge.fetchStoreIndex(cacheDir: storeCacheDir.path)
            Task {
                if (try? await AppleseumCoreBridge.fetchStoreIcons(cacheDir: storeCacheDir.path)) != nil {
                    storeIconsReady = true
                }
            }
        } catch {
            storeError = error.localizedDescription
        }
    }

    func listVersions(appId: Int64) async throws -> VersionListResult {
        try await AppleseumCoreBridge.listVersions(appId: appId)
    }

    func activeArchive(forBundleId bundleId: String) -> IPAArchiveRecord? {
        archives.first { $0.bundleId == bundleId && $0.isActive }
    }

    func activeArchive(forAppId appId: Int64) -> IPAArchiveRecord? {
        archives.first { $0.sourceAppId == appId && $0.isActive }
    }

    // MARK: - Apple Account Download (with real progress, speed, ETA & cancel)

    func downloadPurchase(_ app: AccountPurchase, versionId: String = "", mode: IPAPackageMode? = nil) async {
        let selectedMode = mode ?? defaultPackageMode
        let id = UUID()
        let taskId = id.uuidString
        let safeName = sanitizeFilename(app.name)
        let outURL = ipaDir.appendingPathComponent("\\(safeName)-\\(app.id)-\\(id.uuidString.prefix(6)).ipa")

        var mutable = makeEmptyRecord(
            id: id,
            displayName: app.name,
            bundleId: "ID \\(app.id)",
            version: versionId.isEmpty ? "latest" : versionId,
            build: "",
            minimumOs: "—",
            sourceLabel: app.delisted ? "Покупки (удалено)" : "Покупки Apple",
            totalBytes: app.size ?? 0
        )
        mutable.sourceAppId = app.id
        mutable.sourceVersionId = versionId
        mutable.sourcePackageMode = selectedMode
        mutable.stageLabel = "Подключение к Apple…"
        archives.insert(mutable, at: 0)
        persistArchives()
        showToast("Загрузка «\\(app.name)» (\\(selectedMode.shortTitle))")

        do {
            try await AppleseumCoreBridge.startDownloadIPA(
                taskId: taskId,
                appId: app.id,
                versionId: versionId,
                outPath: outURL.path
            )
            startPollingAppleTransfer(id: id, taskId: taskId, mode: selectedMode)
        } catch {
            updateArchive(id: id) {
                $0.state = .failed
                $0.stageLabel = "Ошибка"
                $0.errorMessage = error.localizedDescription
            }
        }
    }

    private func startPollingAppleTransfer(id: UUID, taskId: String, mode: IPAPackageMode) {
        applePollTasks[id]?.cancel()
        applePollTasks[id] = Task { [weak self] in
            while !Task.isCancelled {
                guard let self else { return }
                do {
                    let snap = try await AppleseumCoreBridge.getTransfer(taskId: taskId)
                    self.updateArchive(id: id, persist: false) { rec in
                        rec.receivedBytes = snap.received
                        if snap.total > 0 { rec.totalBytes = snap.total }
                        rec.speedBps = snap.speedBps
                        rec.elapsedSec = snap.elapsedSec
                        rec.stageLabel = self.stageText(snap.stage, received: snap.received)
                    }

                    if snap.done {
                        self.applePollTasks.removeValue(forKey: id)
                        if snap.cancelled {
                            self.updateArchive(id: id) {
                                $0.state = .cancelled
                                $0.stageLabel = "Отменено"
                                $0.speedBps = 0
                            }
                        } else if snap.ok, let finalPath = snap.finalPath {
                            let details: IPADetails
                            if mode == .keepAll {
                                self.updateArchive(id: id, persist: false) {
                                    $0.state = .processing
                                    $0.stageLabel = "Анализ applekit/ipa…"
                                    $0.speedBps = 0
                                }
                                details = try await AppleseumCoreBridge.inspectIPA(path: finalPath)
                            } else if mode == .portable {
                                self.updateArchive(id: id, persist: false) {
                                    $0.state = .processing
                                    $0.stageLabel = "Создание AppleseumManifest.json…"
                                    $0.speedBps = 0
                                }
                                details = try await AppleseumCoreBridge.makePortableIPA(
                                    srcPath: finalPath,
                                    dstPath: finalPath
                                )
                            } else {
                                self.updateArchive(id: id, persist: false) {
                                    $0.state = .processing
                                    $0.stageLabel = mode == .removeSinfs
                                        ? "Удаление SINF и метаданных…"
                                        : "Очистка iTunesMetadata.plist…"
                                    $0.speedBps = 0
                                }
                                details = try await AppleseumCoreBridge.repackIPA(
                                    srcPath: finalPath,
                                    dstPath: finalPath,
                                    options: RepackOptionsDTO(
                                        cleanMetadata: mode.cleanMetadataFlag,
                                        removeSinfs: mode.removeSinfsFlag,
                                        removePortable: false,
                                        normalizeZip: true
                                    )
                                )
                            }
                            self.applyDetails(details, to: id, url: URL(fileURLWithPath: finalPath))
                            self.showToast("Готово: \\(details.displayName)")
                        } else {
                            self.updateArchive(id: id) {
                                $0.state = .failed
                                $0.stageLabel = "Ошибка"
                                $0.speedBps = 0
                                $0.errorMessage = snap.error ?? "Не удалось скачать IPA."
                            }
                        }
                        return
                    }
                } catch {
                    self.applePollTasks.removeValue(forKey: id)
                    self.updateArchive(id: id) {
                        $0.state = .failed
                        $0.stageLabel = "Ошибка"
                        $0.errorMessage = error.localizedDescription
                    }
                    return
                }
                try? await Task.sleep(for: .milliseconds(250))
            }
        }
    }

    private func stageText(_ raw: String, received: Int64) -> String {
        switch raw {
        case "connecting": return "Подготовка лицензии…"
        case "preparing": return "Сборка IPA (SINF и метаданные)…"
        case "downloading": return received > 0 ? "Загрузка с CDN Apple…" : "Ожидание ответа CDN Apple…"
        case "done": return "Готово"
        default: return "Загрузка…"
        }
    }

    // MARK: - Appleseum Store Download (URLSessionDownloadDelegate with real speed & cancel)

    func downloadFromStore(_ app: StoreCatalogApp, version: StoreVersionInfo? = nil) {
        let target = version ?? app.versions.first
        let urlString = target?.downloadUrl ?? app.downloadUrl
        guard let url = URL(string: urlString), !urlString.isEmpty else {
            showToast("У этого приложения нет ссылки на файл")
            return
        }

        let ver = target?.version ?? app.version
        let bld = target?.build ?? app.build
        let minOs = target?.minOs ?? app.minOs
        let expectedSize = Int64(target?.sizeBytes ?? app.sizeBytes)
        let expectedSha = target?.sha256 ?? app.sha256

        let id = UUID()
        let destURL = ipaDir.appendingPathComponent("\\(sanitizeFilename(app.name))-\\(ver)-\\(id.uuidString.prefix(6)).ipa")

        var record = makeEmptyRecord(
            id: id,
            displayName: app.name,
            bundleId: app.bundleId,
            version: ver,
            build: bld,
            minimumOs: minOs,
            sourceLabel: "Appleseum Store",
            totalBytes: expectedSize
        )
        record.sourceDownloadUrl = urlString
        record.expectedSha256 = expectedSha
        record.stageLabel = "Подключение к GitHub Releases…"
        archives.insert(record, at: 0)
        persistArchives()
        showToast("Загрузка «\\(app.name)» начата")

        startStoreTransfer(id: id, url: url, destURL: destURL)
    }

    private func startStoreTransfer(id: UUID, url: URL, destURL: URL) {
        let started = Date()
        storePollTimers[id]?.cancel()
        storePollTimers[id] = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(1))
                guard let self else { return }
                self.updateArchive(id: id, persist: false) { rec in
                    guard rec.state == .downloading, rec.receivedBytes == 0 else { return }
                    rec.elapsedSec = Date().timeIntervalSince(started)
                    rec.stageLabel = "Ожидание ответа сервера…"
                }
            }
        }
        ensureStoreDownloader().start(id: id, url: url, destination: destURL)
    }

    private func handleStoreProgress(id: UUID, snap: StoreDownloadProgress) {
        updateArchive(id: id, persist: false) { rec in
            guard rec.state == .downloading else { return }
            rec.receivedBytes = snap.received
            if snap.total > 0 { rec.totalBytes = snap.total }
            rec.speedBps = snap.speedBps
            rec.elapsedSec = snap.elapsedSec
            rec.stageLabel = "Загрузка с Appleseum Store…"
        }
    }

    private func handleStoreFinish(id: UUID, result: Result<URL, Error>) {
        storePollTimers[id]?.cancel()
        storePollTimers.removeValue(forKey: id)

        switch result {
        case .failure(let error):
            let nsErr = error as NSError
            if nsErr.domain == NSURLErrorDomain && nsErr.code == NSURLErrorCancelled {
                updateArchive(id: id) {
                    $0.state = .cancelled
                    $0.stageLabel = "Отменено"
                    $0.speedBps = 0
                }
            } else {
                updateArchive(id: id) {
                    $0.state = .failed
                    $0.stageLabel = "Ошибка"
                    $0.speedBps = 0
                    $0.errorMessage = error.localizedDescription
                }
            }
        case .success(let destURL):
            updateArchive(id: id, persist: false) {
                $0.state = .processing
                $0.stageLabel = "Проверка SHA-256 и applekit/ipa…"
                $0.speedBps = 0
            }
            Task {
                do {
                    let details = try await AppleseumCoreBridge.inspectIPA(path: destURL.path)
                    if let expected = archives.first(where: { $0.id == id })?.expectedSha256,
                       !expected.isEmpty,
                       details.sha256.lowercased() != expected.lowercased() {
                        throw EngineCallError(
                            code: "sha256_mismatch",
                            message: "Контрольная сумма SHA-256 не совпала с index.v2.yaml."
                        )
                    }
                    applyDetails(details, to: id, url: destURL)
                    showToast("Готово: \\(details.displayName)")
                } catch {
                    updateArchive(id: id) {
                        $0.state = .failed
                        $0.stageLabel = "Ошибка проверки"
                        $0.errorMessage = error.localizedDescription
                    }
                }
            }
        }
    }

    // MARK: - Cancel & Retry

    func cancelDownload(id: UUID) {
        if applePollTasks[id] != nil {
            applePollTasks[id]?.cancel()
            applePollTasks.removeValue(forKey: id)
            Task { await AppleseumCoreBridge.cancelTransfer(taskId: id.uuidString) }
        }
        storePollTimers[id]?.cancel()
        storePollTimers.removeValue(forKey: id)
        storeDownloader?.cancel(id: id)

        updateArchive(id: id) {
            $0.state = .cancelled
            $0.stageLabel = "Отменено"
            $0.speedBps = 0
        }
    }

    func retryDownload(id: UUID) {
        guard let rec = archives.first(where: { $0.id == id }) else { return }
        if let appId = rec.sourceAppId {
            let vid = rec.sourceVersionId ?? ""
            let mode = rec.sourcePackageMode ?? defaultPackageMode
            let safeName = sanitizeFilename(rec.displayName)
            let outURL = ipaDir.appendingPathComponent("\\(safeName)-\\(appId)-\\(id.uuidString.prefix(6)).ipa")
            updateArchive(id: id) {
                $0.state = .downloading
                $0.stageLabel = "Подключение к Apple…"
                $0.receivedBytes = 0
                $0.speedBps = 0
                $0.elapsedSec = 0
                $0.errorMessage = nil
            }
            Task {
                do {
                    try await AppleseumCoreBridge.startDownloadIPA(
                        taskId: id.uuidString,
                        appId: appId,
                        versionId: vid,
                        outPath: outURL.path
                    )
                    startPollingAppleTransfer(id: id, taskId: id.uuidString, mode: mode)
                } catch {
                    updateArchive(id: id) {
                        $0.state = .failed
                        $0.stageLabel = "Ошибка"
                        $0.errorMessage = error.localizedDescription
                    }
                }
            }
        } else if let urlStr = rec.sourceDownloadUrl, let url = URL(string: urlStr) {
            let destURL = ipaDir.appendingPathComponent("\\(sanitizeFilename(rec.displayName))-\\(rec.version)-\\(id.uuidString.prefix(6)).ipa")
            updateArchive(id: id) {
                $0.state = .downloading
                $0.stageLabel = "Подключение к GitHub Releases…"
                $0.receivedBytes = 0
                $0.speedBps = 0
                $0.elapsedSec = 0
                $0.errorMessage = nil
            }
            startStoreTransfer(id: id, url: url, destURL: destURL)
        }
    }

    // MARK: - Import & Repack IPA (applekit/ipa)

    func importLocalIPA(from url: URL, mode: IPAPackageMode) async {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }

        let id = UUID()
        let fallback = url.deletingPathExtension().lastPathComponent
        let destURL = ipaDir.appendingPathComponent("\\(sanitizeFilename(fallback))-\\(id.uuidString.prefix(6)).ipa")

        var record = makeEmptyRecord(
            id: id,
            displayName: fallback,
            bundleId: "Проверка архива…",
            version: "—",
            build: "",
            minimumOs: "—",
            sourceLabel: "Импорт .ipa",
            totalBytes: 0
        )
        record.sourcePackageMode = mode
        record.state = .processing
        record.stageLabel = mode == .keepAll ? "Анализ applekit/ipa…" : "Обработка applekit/ipa…"
        archives.insert(record, at: 0)
        persistArchives()

        do {
            if FileManager.default.fileExists(atPath: destURL.path) {
                try FileManager.default.removeItem(at: destURL)
            }
            try FileManager.default.copyItem(at: url, to: destURL)
            let details: IPADetails
            if mode == .keepAll {
                details = try await AppleseumCoreBridge.inspectIPA(path: destURL.path)
            } else if mode == .portable {
                details = try await AppleseumCoreBridge.makePortableIPA(
                    srcPath: destURL.path,
                    dstPath: destURL.path
                )
            } else {
                details = try await AppleseumCoreBridge.repackIPA(
                    srcPath: destURL.path,
                    dstPath: destURL.path,
                    options: RepackOptionsDTO(
                        cleanMetadata: mode.cleanMetadataFlag,
                        removeSinfs: mode.removeSinfsFlag,
                        removePortable: false,
                        normalizeZip: true
                    )
                )
            }
            applyDetails(details, to: id, url: destURL)
            showToast("Импортировано: \\(details.displayName)")
        } catch {
            updateArchive(id: id) {
                $0.state = .failed
                $0.stageLabel = "Ошибка"
                $0.errorMessage = error.localizedDescription
            }
        }
    }

    /// Создаёт копию IPA в нужном режиме перед экспортом (оригинал в библиотеке не изменяется).
    func prepareExportFile(
        for record: IPAArchiveRecord,
        mode: IPAExportMode,
        drmKeyToken: String = "",
        removePortable: Bool = false
    ) async throws -> URL {
        guard let srcURL = record.localIPAURL else {
            throw EngineCallError(code: "missing_file", message: "Файл IPA не найден.")
        }
        if mode == .original && !removePortable {
            return srcURL
        }
        let exportDir = FileManager.default.temporaryDirectory.appendingPathComponent("AppleseumExports", isDirectory: true)
        try FileManager.default.createDirectory(at: exportDir, withIntermediateDirectories: true)

        let trimmedToken = drmKeyToken.trimmingCharacters(in: .whitespacesAndNewlines)
        let baseSuffix: String
        switch mode {
        case .forAccount:
            baseSuffix = trimmedToken.isEmpty ? "account" : "custom-drm"
        case .portable:
            baseSuffix = "portable"
        case .cleanMetadata:
            baseSuffix = "clean-meta"
        case .original:
            baseSuffix = "original"
        case .removeSinfs:
            baseSuffix = "no-sinf"
        }
        let suffix = (removePortable && mode != .portable) ? "\\(baseSuffix)-no-manifest" : baseSuffix
        let dstName = "\\(sanitizeFilename(record.displayName))-v\\(sanitizeFilename(record.version))-\\(suffix).ipa"
        let dstURL = exportDir.appendingPathComponent(dstName)
        if FileManager.default.fileExists(atPath: dstURL.path) {
            try FileManager.default.removeItem(at: dstURL)
        }

        switch mode {
        case .forAccount:
            _ = try await AppleseumCoreBridge.exportAccountIPA(
                srcPath: srcURL.path,
                dstPath: dstURL.path,
                drmKeyToken: trimmedToken
            )
        case .portable:
            _ = try await AppleseumCoreBridge.makePortableIPA(
                srcPath: srcURL.path,
                dstPath: dstURL.path
            )
        case .cleanMetadata, .original, .removeSinfs:
            _ = try await AppleseumCoreBridge.repackIPA(
                srcPath: srcURL.path,
                dstPath: dstURL.path,
                options: RepackOptionsDTO(
                    cleanMetadata: mode != .original,
                    removeSinfs: mode == .removeSinfs,
                    removePortable: removePortable,
                    normalizeZip: true
                )
            )
        }
        return dstURL
    }

    func makePortable(id: UUID) async {
        guard let target = archives.first(where: { $0.id == id }),
              let url = target.localIPAURL else { return }
        updateArchive(id: id, persist: false) {
            $0.state = .processing
            $0.stageLabel = "Создание AppleseumManifest.json…"
        }
        do {
            let details = try await AppleseumCoreBridge.makePortableIPA(
                srcPath: url.path,
                dstPath: url.path
            )
            applyDetails(details, to: id, url: url)
            showToast("Создана переносимая копия")
        } catch {
            updateArchive(id: id) {
                $0.state = .ready
                $0.errorMessage = error.localizedDescription
            }
        }
    }

    func repackArchive(
        id: UUID,
        cleanMetadata: Bool = false,
        removeSinfs: Bool = false,
        removePortable: Bool = false,
        normalizeZip: Bool = false
    ) async {
        guard let target = archives.first(where: { $0.id == id }),
              let url = target.localIPAURL else { return }
        updateArchive(id: id, persist: false) {
            $0.state = .processing
            $0.stageLabel = "Перепаковка applekit/ipa…"
        }
        do {
            let details = try await AppleseumCoreBridge.repackIPA(
                srcPath: url.path,
                dstPath: url.path,
                options: RepackOptionsDTO(
                    cleanMetadata: cleanMetadata,
                    removeSinfs: removeSinfs,
                    removePortable: removePortable,
                    normalizeZip: normalizeZip
                )
            )
            applyDetails(details, to: id, url: url)
            showToast("Архив обновлён")
        } catch {
            updateArchive(id: id) {
                $0.state = .ready
                $0.errorMessage = error.localizedDescription
            }
        }
    }

    func cleanMetadata(for id: UUID) async {
        await repackArchive(id: id, cleanMetadata: true, normalizeZip: true)
    }

    /// Функция релиза appleseum v1.2.1: прямое переименование записи
    func renameArchive(id: UUID, newName: String) {
        let trimmed = newName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        updateArchive(id: id) { $0.displayName = trimmed }
    }

    func deleteArchive(id: UUID) {
        cancelDownload(id: id)
        guard let idx = archives.firstIndex(where: { $0.id == id }) else { return }
        let removed = archives.remove(at: idx)
        persistArchives()
        if let url = removed.localIPAURL {
            try? FileManager.default.removeItem(at: url)
        }
    }

    private func makeEmptyRecord(
        id: UUID,
        displayName: String,
        bundleId: String,
        version: String,
        build: String,
        minimumOs: String,
        sourceLabel: String,
        totalBytes: Int64
    ) -> IPAArchiveRecord {
        IPAArchiveRecord(
            id: id,
            displayName: displayName,
            bundleId: bundleId,
            version: version,
            build: build,
            minimumOs: minimumOs,
            versionId: "",
            releasedAt: "",
            artistName: "",
            sourceLabel: sourceLabel,
            sourceAppId: nil,
            sourceVersionId: nil,
            sourceDownloadUrl: nil,
            expectedSha256: nil,
            sourcePackageMode: nil,
            state: .downloading,
            stageLabel: "Подключение…",
            receivedBytes: 0,
            totalBytes: totalBytes,
            speedBps: 0,
            elapsedSec: 0,
            fileSizeBytes: totalBytes,
            sha256: nil,
            metadataPrivacy: "—",
            accountHint: "",
            portableManifest: "absent",
            portableRecipeCount: 0,
            manifestReplicationCount: 0,
            needsZipNormalization: false,
            sinfCount: 0,
            cryptId: 0,
            codeSignStatus: "",
            codeSignIntegrity: "",
            codeSignSigner: "",
            codeSignTeamId: "",
            profileType: "",
            profileExpiresAt: "",
            profileExpired: false,
            certExpiresAt: "",
            certExpired: false,
            localIPAURL: nil,
            errorMessage: nil,
            createdAt: Date()
        )
    }

    private func applyDetails(_ details: IPADetails, to id: UUID, url: URL) {
        updateArchive(id: id) { rec in
            rec.displayName = details.displayName
            rec.bundleId = details.bundleId
            rec.version = details.version
            rec.build = details.build
            rec.minimumOs = details.minimumOs
            rec.versionId = details.versionId
            rec.releasedAt = details.releasedAt
            rec.artistName = details.artistName
            rec.fileSizeBytes = details.sizeBytes
            rec.totalBytes = details.sizeBytes
            rec.receivedBytes = details.sizeBytes
            rec.sha256 = details.sha256
            rec.metadataPrivacy = details.metadataPrivacy
            rec.accountHint = details.accountHint
            rec.portableManifest = details.portableManifest
            rec.portableRecipeCount = details.portableRecipeCount
            rec.manifestReplicationCount = details.manifestReplicationCount
            rec.needsZipNormalization = details.needsZipNormalization
            rec.sinfCount = details.sinfCount
            rec.cryptId = details.cryptId
            rec.codeSignStatus = details.codeSignStatus
            rec.codeSignIntegrity = details.codeSignIntegrity
            rec.codeSignSigner = details.codeSignSigner
            rec.codeSignTeamId = details.codeSignTeamId
            rec.profileType = details.profileType
            rec.profileExpiresAt = details.profileExpiresAt
            rec.profileExpired = details.profileExpired
            rec.certExpiresAt = details.certExpiresAt
            rec.certExpired = details.certExpired
            rec.localIPAURL = url
            rec.state = .ready
            rec.stageLabel = "Готово"
            rec.speedBps = 0
            rec.errorMessage = nil
        }
    }

    private func updateArchive(id: UUID, persist: Bool = true, mutate: (inout IPAArchiveRecord) -> Void) {
        guard let idx = archives.firstIndex(where: { $0.id == id }) else { return }
        mutate(&archives[idx])
        if persist { persistArchives() }
    }

    private func sanitizeFilename(_ raw: String) -> String {
        let cleaned = raw
            .replacingOccurrences(of: "/", with: "-")
            .replacingOccurrences(of: ":", with: "-")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        return cleaned.isEmpty ? "app" : cleaned
    }

    private func persistArchives() {
        guard let data = try? JSONEncoder().encode(archives) else { return }
        UserDefaults.standard.set(data, forKey: "appleseum.archives.v4")
    }

    private func loadPersistedArchives() {
        guard let data = UserDefaults.standard.data(forKey: "appleseum.archives.v4"),
              let saved = try? JSONDecoder().decode([IPAArchiveRecord].self, from: data) else { return }
        archives = saved.map { rec in
            var copy = rec
            if copy.isActive {
                copy.state = .failed
                copy.stageLabel = "Прервано"
                copy.speedBps = 0
                copy.errorMessage = "Загрузка была прервана при закрытии приложения. Нажмите «Повторить»."
            }
            return copy
        }
    }
}
`,
  },
];
