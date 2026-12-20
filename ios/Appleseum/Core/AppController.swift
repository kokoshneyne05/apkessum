import Foundation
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
        let outURL = ipaDir.appendingPathComponent("\(safeName)-\(app.id)-\(id.uuidString.prefix(6)).ipa")

        var mutable = makeEmptyRecord(
            id: id,
            displayName: app.name,
            bundleId: "ID \(app.id)",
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
        showToast("Загрузка «\(app.name)» (\(selectedMode.shortTitle))")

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
                            self.showToast("Готово: \(details.displayName)")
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
        let destURL = ipaDir.appendingPathComponent("\(sanitizeFilename(app.name))-\(ver)-\(id.uuidString.prefix(6)).ipa")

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
        showToast("Загрузка «\(app.name)» начата")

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
                    showToast("Готово: \(details.displayName)")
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
            let outURL = ipaDir.appendingPathComponent("\(safeName)-\(appId)-\(id.uuidString.prefix(6)).ipa")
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
            let destURL = ipaDir.appendingPathComponent("\(sanitizeFilename(rec.displayName))-\(rec.version)-\(id.uuidString.prefix(6)).ipa")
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
        let destURL = ipaDir.appendingPathComponent("\(sanitizeFilename(fallback))-\(id.uuidString.prefix(6)).ipa")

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
            showToast("Импортировано: \(details.displayName)")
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
        let suffix = (removePortable && mode != .portable) ? "\(baseSuffix)-no-manifest" : baseSuffix
        let dstName = "\(sanitizeFilename(record.displayName))-v\(sanitizeFilename(record.version))-\(suffix).ipa"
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
