import SwiftUI
import UIKit
import UniformTypeIdentifiers

struct DownloadsView: View {
    @Bindable var controller: AppController
    @State private var showFileImporter = false
    @State private var importMode: IPAPackageMode = .cleanMetadata
    @State private var renamingRecord: IPAArchiveRecord?
    @State private var renameDraft = ""
    @State private var inspectingRecord: IPAArchiveRecord?
    @State private var exportingRecord: IPAArchiveRecord?
    @State private var exportMode: IPAExportMode = .forAccount
    @State private var exportUseCustomDrm = false
    @State private var exportDrmToken = ""
    @State private var exportRemovePortable = false
    @State private var preparedExportURL: URL?
    @State private var isPreparingExport = false
    @State private var exportError: String?

    private var missingForAccountTarget: Bool {
        exportMode == .forAccount && (
            exportUseCustomDrm
                ? exportDrmToken.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                : controller.account == nil
        )
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Picker("Режим импорта", selection: $importMode) {
                        ForEach(IPAPackageMode.allCases) { mode in
                            Text(mode.shortTitle).tag(mode)
                        }
                    }
                    Button {
                        showFileImporter = true
                    } label: {
                        Label("Импортировать .ipa из «Файлов»", systemImage: "folder.badge.plus")
                            .fontWeight(.medium)
                    }
                } footer: {
                    Text("\(importMode.explanation) Обработка выполняется через оригинальный applekit/ipa (v1.2.1).")
                }

                if controller.archives.isEmpty {
                    ContentUnavailableView(
                        "Файлов IPA пока нет",
                        systemImage: "archivebox",
                        description: Text("Скачайте приложение из «Покупок» или «Магазина», либо импортируйте свой .ipa.")
                    )
                } else {
                    Section("Библиотека IPA · \(controller.archives.count)") {
                        ForEach(controller.archives) { record in
                            archiveRow(record)
                        }
                        .onDelete { offsets in
                            for idx in offsets {
                                controller.deleteArchive(id: controller.archives[idx].id)
                            }
                        }
                    }
                }
            }
            .navigationTitle("Файлы IPA")
            .fileImporter(
                isPresented: $showFileImporter,
                allowedContentTypes: [UTType(filenameExtension: "ipa") ?? .archive, .zip],
                allowsMultipleSelection: false
            ) { result in
                if case .success(let urls) = result, let first = urls.first {
                    Task { await controller.importLocalIPA(from: first, mode: importMode) }
                }
            }
            .alert("Переименовать пакет", isPresented: Binding(
                get: { renamingRecord != nil },
                set: { if !$0 { renamingRecord = nil } }
            )) {
                TextField("Новое название", text: $renameDraft)
                Button("Отмена", role: .cancel) { renamingRecord = nil }
                Button("Сохранить") {
                    if let target = renamingRecord {
                        controller.renameArchive(id: target.id, newName: renameDraft)
                    }
                    renamingRecord = nil
                }
            }
            .sheet(item: $inspectingRecord) { rec in
                inspectorSheet(rec)
            }
            .sheet(item: $exportingRecord) { rec in
                exportSheet(rec)
            }
        }
    }

    @ViewBuilder
    private func archiveRow(_ record: IPAArchiveRecord) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(record.displayName).font(.headline)
                    Text("\(record.bundleId) · v\(record.version)")
                        .font(.caption.monospaced())
                        .foregroundStyle(.secondary)
                    Text("\(record.sourceLabel) · iOS \(record.minimumOs)+ · \(record.formattedSize)")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                Button {
                    renameDraft = record.displayName
                    renamingRecord = record
                } label: {
                    Image(systemName: "pencil")
                }
                .buttonStyle(.borderless)
                .accessibilityLabel("Переименовать")
            }

            if record.state == .downloading {
                VStack(alignment: .leading, spacing: 6) {
                    if let frac = record.progressFraction {
                        ProgressView(value: frac)
                    } else {
                        ProgressView()
                    }

                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(record.stageLabel)
                                .font(.caption.weight(.medium))
                            if record.receivedBytes > 0 {
                                let pct = record.progressFraction.map { "\(Int(($0 * 100).rounded()))% · " } ?? ""
                                let eta = record.formattedETA.map { " · \($0)" } ?? ""
                                Text("\(pct)\(record.formattedReceived) / \(record.formattedTotal) · \(record.formattedSpeed)\(eta)")
                                    .font(.caption2.monospacedDigit())
                                    .foregroundStyle(.secondary)
                            } else {
                                Text("Прошло \(max(1, Int(record.elapsedSec))) с…")
                                    .font(.caption2.monospacedDigit())
                                    .foregroundStyle(.secondary)
                            }
                        }
                        Spacer()
                        Button("Отменить", role: .destructive) {
                            controller.cancelDownload(id: record.id)
                        }
                        .buttonStyle(.bordered)
                        .controlSize(.small)
                    }
                }
            } else if record.state == .processing {
                HStack(spacing: 8) {
                    ProgressView()
                    Text(record.stageLabel)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            } else if record.state == .ready {
                Text(
                    "Metadata: \(record.metadataPrivacy) · Portable: \(record.portableManifest) · SINF: \(record.sinfCount) · cryptId: \(record.cryptId)"
                )
                .font(.caption2.monospaced())
                .foregroundStyle(.secondary)

                if let sha = record.sha256 {
                    Text("SHA-256: \(sha.prefix(16))…")
                        .font(.caption2.monospaced())
                        .foregroundStyle(.secondary)
                }

                HStack(spacing: 8) {
                    if record.localIPAURL != nil {
                        Button {
                            if record.portableManifest == "valid" {
                                exportMode = .forAccount
                            } else if record.metadataPrivacy == "account" {
                                exportMode = .cleanMetadata
                            } else {
                                exportMode = .original
                            }
                            exportUseCustomDrm = false
                            exportDrmToken = ""
                            exportRemovePortable = false
                            preparedExportURL = nil
                            exportError = nil
                            exportingRecord = record
                        } label: {
                            Label("Экспорт .ipa", systemImage: "square.and.arrow.up")
                        }
                        .buttonStyle(.borderedProminent)
                        .controlSize(.small)
                    }

                    Button("Детали") {
                        inspectingRecord = record
                    }
                    .buttonStyle(.bordered)
                    .controlSize(.small)

                    if record.metadataPrivacy == "account" {
                        Button("Очистить") {
                            Task { await controller.cleanMetadata(for: record.id) }
                        }
                        .buttonStyle(.bordered)
                        .controlSize(.small)
                    }
                }
            } else if record.state == .failed || record.state == .cancelled {
                VStack(alignment: .leading, spacing: 6) {
                    Text(record.errorMessage ?? (record.state == .cancelled ? "Загрузка отменена." : "Ошибка загрузки."))
                        .font(.caption)
                        .foregroundStyle(record.state == .cancelled ? Color.secondary : Color.red)
                    if record.sourceAppId != nil || record.sourceDownloadUrl != nil {
                        Button {
                            controller.retryDownload(id: record.id)
                        } label: {
                            Label("Повторить загрузку", systemImage: "arrow.clockwise")
                        }
                        .buttonStyle(.bordered)
                        .controlSize(.small)
                    }
                }
            }
        }
        .padding(.vertical, 4)
    }

    @ViewBuilder
    private func inspectorSheet(_ rec: IPAArchiveRecord) -> some View {
        NavigationStack {
            List {
                Section("Приложение") {
                    LabeledContent("Название", value: rec.displayName)
                    LabeledContent("Bundle ID", value: rec.bundleId)
                    LabeledContent("Версия", value: rec.build.isEmpty ? rec.version : "\(rec.version) (\(rec.build))")
                    LabeledContent("Мин. iOS", value: rec.minimumOs)
                    if !rec.artistName.isEmpty { LabeledContent("Разработчик", value: rec.artistName) }
                    if !rec.versionId.isEmpty { LabeledContent("Version ID", value: rec.versionId) }
                    if !rec.releasedAt.isEmpty { LabeledContent("Дата релиза", value: String(rec.releasedAt.prefix(10))) }
                    LabeledContent("Размер", value: rec.formattedSize)
                }

                Section("Подпись и FairPlay (applekit/ipa)") {
                    LabeledContent("Статус подписи", value: rec.codeSignStatus.isEmpty ? "—" : rec.codeSignStatus)
                    LabeledContent("Целостность", value: rec.codeSignIntegrity.isEmpty ? "—" : rec.codeSignIntegrity)
                    if !rec.codeSignSigner.isEmpty { LabeledContent("Подписант", value: rec.codeSignSigner) }
                    if !rec.codeSignTeamId.isEmpty { LabeledContent("Team ID", value: rec.codeSignTeamId) }
                    if !rec.profileType.isEmpty {
                        LabeledContent("Профиль", value: rec.profileExpired ? "\(rec.profileType) (истёк)" : rec.profileType)
                    }
                    if !rec.certExpiresAt.isEmpty {
                        LabeledContent("Сертификат до", value: rec.certExpired ? "\(String(rec.certExpiresAt.prefix(10))) (истёк)" : String(rec.certExpiresAt.prefix(10)))
                    }
                    LabeledContent("CryptID", value: "\(rec.cryptId)")
                    LabeledContent("SINF записей", value: "\(rec.sinfCount)")
                    LabeledContent("Приватность файла", value: rec.filePrivacySummary)
                    LabeledContent("Метаданные", value: rec.metadataPrivacy)
                    if !rec.accountHint.isEmpty { LabeledContent("Account Hint", value: rec.accountHint) }
                    LabeledContent("Portable Manifest", value: rec.portableManifest)
                    LabeledContent("Нужна норм. ZIP", value: rec.needsZipNormalization ? "Да" : "Нет")
                    if let sha = rec.sha256 {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("SHA-256").font(.caption).foregroundStyle(.secondary)
                            Text(sha).font(.caption2.monospaced()).textSelection(.enabled)
                        }
                    }
                }

                Section("Действия RepackIpa и FairPlay") {
                    if rec.sinfCount > 0 && rec.portableManifest != "valid" {
                        Button("Сделать переносимым (AppleseumManifest.json)") {
                            inspectingRecord = nil
                            Task { await controller.makePortable(id: rec.id) }
                        }
                    }
                    if rec.metadataPrivacy == "account" {
                        Button("Очистить iTunesMetadata.plist") {
                            inspectingRecord = nil
                            Task { await controller.repackArchive(id: rec.id, cleanMetadata: true, normalizeZip: true) }
                        }
                    }
                    if rec.needsZipNormalization {
                        Button("Нормализовать ZIP") {
                            inspectingRecord = nil
                            Task { await controller.repackArchive(id: rec.id, normalizeZip: true) }
                        }
                    }
                    if rec.sinfCount > 0 {
                        Button("Удалить SINF", role: .destructive) {
                            inspectingRecord = nil
                            Task { await controller.repackArchive(id: rec.id, removeSinfs: true, normalizeZip: true) }
                        }
                    }
                    if rec.portableManifest != "absent" {
                        Button("Удалить Portable Manifest", role: .destructive) {
                            inspectingRecord = nil
                            Task { await controller.repackArchive(id: rec.id, removePortable: true, normalizeZip: true) }
                        }
                    }
                }
            }
            .navigationTitle("Инспектор IPA")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Закрыть") { inspectingRecord = nil }
                }
            }
        }
    }

    @ViewBuilder
    private func exportSheet(_ rec: IPAArchiveRecord) -> some View {
        NavigationStack {
            Form {
                Section("Текущий файл") {
                    LabeledContent("Приложение", value: "\(rec.displayName) v\(rec.version)")
                    LabeledContent("Приватность", value: rec.filePrivacySummary)
                    LabeledContent("Метаданные", value: rec.metadataPrivacy)
                    LabeledContent("SINF записей", value: "\(rec.sinfCount)")
                    LabeledContent("CryptID", value: "\(rec.cryptId)")
                    LabeledContent("Portable Manifest", value: rec.portableManifest)
                }

                Section {
                    Picker("Режим экспорта", selection: $exportMode) {
                        ForEach(IPAExportMode.allCases) { mode in
                            Text(mode.shortTitle).tag(mode)
                        }
                    }
                    .onChange(of: exportMode) { _, _ in
                        preparedExportURL = nil
                        exportError = nil
                    }

                    Text(exportMode.title)
                        .font(.subheadline.weight(.medium))

                    if rec.portableManifest != "absent" && exportMode != .forAccount && exportMode != .portable {
                        Toggle("Удалить AppleseumManifest.json", isOn: $exportRemovePortable)
                            .onChange(of: exportRemovePortable) { _, _ in
                                preparedExportURL = nil
                                exportError = nil
                            }
                    }
                } footer: {
                    Text(exportMode.explanation)
                }

                if exportMode == .forAccount {
                    Section("Целевой аккаунт для синтеза SINF") {
                        Picker("Ключ FairPlay", selection: $exportUseCustomDrm) {
                            Text("Текущий Apple ID").tag(false)
                            Text("Чужой DRM-ключ").tag(true)
                        }
                        .pickerStyle(.segmented)
                        .onChange(of: exportUseCustomDrm) { _, _ in
                            preparedExportURL = nil
                            exportError = nil
                        }

                        if exportUseCustomDrm {
                            TextField("Вставьте Base64-токен или JSON DRM-ключа", text: $exportDrmToken, axis: .vertical)
                                .font(.caption.monospaced())
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .lineLimit(3...6)
                                .onChange(of: exportDrmToken) { _, _ in
                                    preparedExportURL = nil
                                    exportError = nil
                                }

                            Button("Вставить из буфера обмена") {
                                if let pasted = UIPasteboard.general.string {
                                    exportDrmToken = pasted.trimmingCharacters(in: .whitespacesAndNewlines)
                                }
                            }
                            .font(.subheadline)
                        } else if let account = controller.account {
                            Text("SINF будет синтезирован для \(account.Email). На устройстве, куда ставится IPA (например, через S0n1c), этот аккаунт должен быть авторизован в App Store / Медиа и покупки.")
                                .font(.footnote)
                                .foregroundStyle(.secondary)
                        } else {
                            Text("Войдите в Apple Account во вкладке «Аккаунт» или переключитесь на «Чужой DRM-ключ».")
                                .font(.footnote)
                                .foregroundStyle(.orange)
                        }
                    }
                }

                if exportMode == .removeSinfs && rec.cryptId == 1 {
                    Section {
                        Text("Этот бинарник зашифрован FairPlay (cryptId = 1). Удаление SC_Info/*.sinf убирает привязку к аккаунту, но не расшифровывает приложение — без синтеза SINF или переподписи оно не запустится на iOS.")
                            .font(.footnote)
                            .foregroundStyle(.orange)
                    }
                }

                if let exportError {
                    Section("Ошибка") {
                        Text(exportError)
                            .font(.footnote)
                            .foregroundStyle(.red)
                    }
                }

                Section {
                    if let readyURL = preparedExportURL {
                        ShareLink(item: readyURL) {
                            Label("Поделиться / Сохранить .ipa", systemImage: "square.and.arrow.up")
                                .fontWeight(.semibold)
                                .frame(maxWidth: .infinity)
                        }
                    } else if exportMode == .original && !exportRemovePortable, let origURL = rec.localIPAURL {
                        ShareLink(item: origURL) {
                            Label("Поделиться оригиналом .ipa", systemImage: "square.and.arrow.up")
                                .fontWeight(.semibold)
                                .frame(maxWidth: .infinity)
                        }
                    } else {
                        Button {
                            isPreparingExport = true
                            exportError = nil
                            let tokenToUse = (exportMode == .forAccount && exportUseCustomDrm) ? exportDrmToken : ""
                            Task {
                                do {
                                    preparedExportURL = try await controller.prepareExportFile(
                                        for: rec,
                                        mode: exportMode,
                                        drmKeyToken: tokenToUse,
                                        removePortable: exportRemovePortable
                                    )
                                } catch {
                                    exportError = error.localizedDescription
                                }
                                isPreparingExport = false
                            }
                        } label: {
                            if isPreparingExport {
                                HStack(spacing: 8) {
                                    ProgressView()
                                    Text(exportMode == .forAccount ? "Синтез FairPlay SINF…" : "Подготовка копии applekit/ipa…")
                                }
                                .frame(maxWidth: .infinity)
                            } else {
                                Text(exportMode == .forAccount ? "Синтезировать SINF и подготовить .ipa" : "Подготовить копию для экспорта")
                                    .fontWeight(.semibold)
                                    .frame(maxWidth: .infinity)
                            }
                        }
                        .disabled(isPreparingExport || missingForAccountTarget)
                    }
                } footer: {
                    Text("Оригинальный файл в библиотеке не изменяется: при синтезе SINF или очистке создаётся отдельная копия.")
                }
            }
            .navigationTitle("Экспорт .ipa")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Закрыть") { exportingRecord = nil }
                }
            }
        }
    }
}
