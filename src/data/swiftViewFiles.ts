import type { SwiftProjectFile } from './swiftCoreFiles';

export const SWIFT_VIEW_FILES: SwiftProjectFile[] = [
  {
    path: 'Appleseum/Views/RootTabView.swift',
    folder: 'Appleseum/Views',
    name: 'RootTabView.swift',
    language: 'swift',
    summary: '4 вкладки SwiftUI с программным переключением, счётчиком активных загрузок и баннером уведомлений.',
    content: `import SwiftUI

struct RootTabView: View {
    @Bindable var controller: AppController

    var body: some View {
        ZStack(alignment: .top) {
            TabView(selection: $controller.selectedTab) {
                Tab("Покупки", systemImage: "bag", value: 0) {
                    PurchasesView(controller: controller)
                }

                Tab("Магазин", systemImage: "square.grid.2x2", value: 1) {
                    StoreView(controller: controller)
                }

                Tab("Аккаунт", systemImage: "person.crop.circle", value: 2) {
                    AccountView(controller: controller)
                }

                Tab("Файлы IPA", systemImage: "archivebox", value: 3) {
                    DownloadsView(controller: controller)
                }
                .badge(controller.archives.filter { $0.isActive }.count)
            }

            if let toast = controller.toastMessage {
                Button {
                    if controller.selectedTab != 3 {
                        controller.selectedTab = 3
                    }
                    controller.toastMessage = nil
                } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "arrow.down.circle.fill")
                            .foregroundStyle(.blue)
                        Text(toast)
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(.primary)
                            .lineLimit(1)
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .background(.ultraThinMaterial, in: Capsule())
                    .shadow(radius: 6, y: 2)
                }
                .buttonStyle(.plain)
                .padding(.top, 8)
                .transition(.move(edge: .top).combined(with: .opacity))
            }
        }
        .animation(.spring(duration: 0.28), value: controller.toastMessage)
    }
}
`,
  },
  {
    path: 'Appleseum/Views/PurchasesView.swift',
    folder: 'Appleseum/Views',
    name: 'PurchasesView.swift',
    language: 'swift',
    summary: 'История покупок (ph2.itunes.apple.com) с обложками, прогрессом синхронизации, фильтрами Все/Удалённые/Активные и версиями.',
    content: `import SwiftUI

struct PurchasesView: View {
    enum Filter: String, CaseIterable, Identifiable {
        case all = "Все"
        case delisted = "Удалённые"
        case active = "Активные"
        var id: String { rawValue }
    }

    @Bindable var controller: AppController
    @State private var filter: Filter = .all
    @State private var query = ""
    @State private var versionPickerApp: AccountPurchase?
    @State private var loadedVersions: [String] = []
    @State private var isLoadingVersions = false
    @State private var versionError: String?

    private var visibleApps: [AccountPurchase] {
        controller.purchases.filter { app in
            if filter == .delisted && !app.delisted { return false }
            if filter == .active && app.delisted { return false }
            if !query.isEmpty && !app.name.localizedCaseInsensitiveContains(query) && !String(app.id).contains(query) {
                return false
            }
            return true
        }
    }

    var body: some View {
        NavigationStack {
            List {
                if controller.account == nil {
                    ContentUnavailableView(
                        "Войдите в Apple Account",
                        systemImage: "person.crop.circle.badge.questionmark",
                        description: Text("После входа во вкладке «Аккаунт» здесь появится вся история покупок, включая удалённые из App Store приложения.")
                    )
                } else {
                    Section {
                        Picker("Фильтр", selection: $filter) {
                            ForEach(Filter.allCases) { item in
                                Text(item.rawValue).tag(item)
                            }
                        }
                        .pickerStyle(.segmented)
                    }

                    Section {
                        Picker("Режим сохранения IPA", selection: $controller.defaultPackageMode) {
                            ForEach(IPAPackageMode.allCases) { mode in
                                Text(mode.shortTitle).tag(mode)
                            }
                        }
                    } footer: {
                        Text(controller.defaultPackageMode.explanation)
                    }

                    if controller.isPurchasesLoading && controller.purchases.isEmpty {
                        Section {
                            VStack(alignment: .leading, spacing: 8) {
                                Text("Загрузка истории покупок (ph2.itunes.apple.com)…")
                                    .font(.subheadline)
                                ProgressView(value: min(1.0, max(0.02, controller.purchasesProgress)))
                                Text("\\(Int((controller.purchasesProgress * 100).rounded()))%")
                                    .font(.caption.monospacedDigit())
                                    .foregroundStyle(.secondary)
                            }
                            .padding(.vertical, 6)
                        }
                    } else if let err = controller.purchasesError {
                        Text(err)
                            .font(.footnote)
                            .foregroundStyle(.red)
                    } else if visibleApps.isEmpty {
                        ContentUnavailableView(
                            filter == .delisted ? "Удалённых приложений нет" : "Список пуст",
                            systemImage: "bag",
                            description: Text("Потяните вниз, чтобы обновить историю покупок.")
                        )
                    } else {
                        Section("Найдено: \\(visibleApps.count)") {
                            ForEach(visibleApps) { app in
                                purchaseRow(app)
                            }
                        }
                    }
                }
            }
            .navigationTitle("Покупки")
            .searchable(text: $query, prompt: "Поиск по названию или ID")
            .refreshable {
                await controller.refreshPurchases()
            }
            .sheet(item: $versionPickerApp) { app in
                NavigationStack {
                    List {
                        if isLoadingVersions {
                            ProgressView("Загрузка версий…")
                        } else if let err = versionError {
                            Text(err).font(.footnote).foregroundStyle(.red)
                        } else if loadedVersions.isEmpty {
                            Text("Список версий пуст.").foregroundStyle(.secondary)
                        } else {
                            ForEach(loadedVersions, id: \\.self) { vid in
                                HStack {
                                    Text(vid).font(.body.monospaced())
                                    Spacer()
                                    Button("Скачать") {
                                        versionPickerApp = nil
                                        Task { await controller.downloadPurchase(app, versionId: vid) }
                                    }
                                    .buttonStyle(.borderedProminent)
                                    .controlSize(.small)
                                }
                            }
                        }
                    }
                    .navigationTitle(app.name)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            Button("Закрыть") { versionPickerApp = nil }
                        }
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func purchaseRow(_ app: AccountPurchase) -> some View {
        let active = controller.activeArchive(forAppId: app.id)

        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top, spacing: 12) {
                if let iconURL = URL(string: app.artworkUrl), !app.artworkUrl.isEmpty {
                    AsyncImage(url: iconURL) { img in
                        img.resizable().scaledToFill()
                    } placeholder: {
                        RoundedRectangle(cornerRadius: 11)
                            .fill(Color.secondary.opacity(0.18))
                    }
                    .frame(width: 48, height: 48)
                    .clipShape(RoundedRectangle(cornerRadius: 11))
                } else {
                    RoundedRectangle(cornerRadius: 11)
                        .fill(Color.secondary.opacity(0.18))
                        .frame(width: 48, height: 48)
                        .overlay(Image(systemName: "app").foregroundStyle(.secondary))
                }

                VStack(alignment: .leading, spacing: 2) {
                    Text(app.name)
                        .font(.headline)
                    Text(
                        "ID \\(app.id) · \\(app.formattedSize)\\(app.shortDate.isEmpty ? "" : " · \\(app.shortDate)")"
                    )
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    if app.delisted {
                        Text("Удалено из App Store")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(.orange)
                    }
                }
                Spacer()
            }

            if let active {
                VStack(alignment: .leading, spacing: 4) {
                    if let frac = active.progressFraction {
                        ProgressView(value: frac)
                    } else {
                        ProgressView()
                    }
                    HStack {
                        Text(
                            active.receivedBytes > 0
                                ? "\\(active.formattedReceived) / \\(active.formattedTotal) · \\(active.formattedSpeed)"
                                : "\\(active.stageLabel) (\\(Int(active.elapsedSec)) с)"
                        )
                        .font(.caption2.monospacedDigit())
                        .foregroundStyle(.secondary)
                        Spacer()
                        Button("Отмена", role: .destructive) {
                            controller.cancelDownload(id: active.id)
                        }
                        .font(.caption.weight(.medium))
                        .buttonStyle(.borderless)
                    }
                }
            } else {
                HStack(spacing: 8) {
                    Button("Скачать IPA") {
                        Task { await controller.downloadPurchase(app, mode: controller.defaultPackageMode) }
                    }
                    .buttonStyle(.borderedProminent)
                    .controlSize(.small)

                    Menu {
                        ForEach(IPAPackageMode.allCases) { mode in
                            Button(mode.title) {
                                Task { await controller.downloadPurchase(app, mode: mode) }
                            }
                        }
                    } label: {
                        Image(systemName: "ellipsis.circle")
                    }
                    .buttonStyle(.bordered)
                    .controlSize(.small)
                    .accessibilityLabel("Выбрать режим сохранения")

                    Button("Версии") {
                        versionPickerApp = app
                        loadedVersions = []
                        versionError = nil
                        isLoadingVersions = true
                        Task {
                            do {
                                let res = try await controller.listVersions(appId: app.id)
                                loadedVersions = res.ids.reversed()
                            } catch {
                                versionError = error.localizedDescription
                            }
                            isLoadingVersions = false
                        }
                    }
                    .buttonStyle(.bordered)
                    .controlSize(.small)
                }
            }
        }
        .padding(.vertical, 4)
    }
}
`,
  },
  {
    path: 'Appleseum/Views/StoreView.swift',
    folder: 'Appleseum/Views',
    name: 'StoreView.swift',
    language: 'swift',
    summary: 'Каталог appleseum-store (index.v2.zip + icons.zip): реальные иконки, выбор всех версий, живой прогресс и скорость прямо в списке.',
    content: `import SwiftUI
import UIKit

struct StoreView: View {
    @Bindable var controller: AppController
    @State private var query = ""
    @State private var selectedCategory = "Все"
    @State private var versionPickerApp: StoreCatalogApp?

    private var categories: [String] {
        let unique = Set(controller.storeApps.map(\\.category).filter { !$0.isEmpty })
        return ["Все"] + unique.sorted()
    }

    private var filteredApps: [StoreCatalogApp] {
        controller.storeApps.filter { app in
            if selectedCategory != "Все" && app.category != selectedCategory { return false }
            if !query.isEmpty {
                let q = query.lowercased()
                return app.name.lowercased().contains(q)
                    || app.productName.lowercased().contains(q)
                    || app.bundleId.lowercased().contains(q)
                    || app.developerName.lowercased().contains(q)
            }
            return true
        }
    }

    var body: some View {
        NavigationStack {
            List {
                if categories.count > 1 {
                    Section {
                        Picker("Категория", selection: $selectedCategory) {
                            ForEach(categories, id: \\.self) { cat in
                                Text(cat).tag(cat)
                            }
                        }
                    }
                }

                if controller.isStoreLoading && controller.storeApps.isEmpty {
                    ProgressView("Загрузка каталога appleseum-store (index.v2.zip)…")
                } else if let err = controller.storeError {
                    Text(err)
                        .font(.footnote)
                        .foregroundStyle(.red)
                } else if filteredApps.isEmpty {
                    ContentUnavailableView(
                        "Ничего не найдено",
                        systemImage: "square.grid.2x2",
                        description: Text("Потяните вниз, чтобы обновить index.v2.zip из appleseum-store.")
                    )
                } else {
                    Section {
                        ForEach(filteredApps) { app in
                            storeRow(app)
                        }
                    } header: {
                        Text("Appleseum Store · \\(filteredApps.count)")
                    } footer: {
                        Text("Архивы из appleseum-store содержат AppleseumManifest.json без SINF. Перед установкой (например, через S0n1c) откройте «Файлы IPA» → «Экспорт .ipa» → «Для аккаунта», чтобы вшить SC_Info/*.sinf под ваш Apple Account.")
                    }
                }
            }
            .navigationTitle("Магазин")
            .searchable(text: $query, prompt: "Поиск в appleseum-store")
            .refreshable {
                await controller.refreshStoreIndex()
            }
            .sheet(item: $versionPickerApp) { app in
                NavigationStack {
                    List {
                        ForEach(app.versions) { ver in
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("v\\(ver.version) (\\(ver.build))")
                                        .font(.subheadline.weight(.semibold))
                                    Text("iOS \\(ver.minOs)+ · \\(ver.formattedSize)\\(ver.shortReleasedAt.isEmpty ? "" : " · \\(ver.shortReleasedAt)")")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                                Spacer()
                                Button("Скачать") {
                                    versionPickerApp = nil
                                    controller.downloadFromStore(app, version: ver)
                                }
                                .buttonStyle(.borderedProminent)
                                .controlSize(.small)
                            }
                        }
                    }
                    .navigationTitle(app.name)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            Button("Закрыть") { versionPickerApp = nil }
                        }
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func storeRow(_ app: StoreCatalogApp) -> some View {
        let active = controller.activeArchive(forBundleId: app.bundleId)

        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 12) {
                storeIcon(app)

                VStack(alignment: .leading, spacing: 2) {
                    Text(app.name).font(.headline)
                    Text("\\(app.developerName) · v\\(app.version) · iOS \\(app.minOs)+ · \\(app.formattedSize)")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    Text(app.bundleId)
                        .font(.caption2.monospaced())
                        .foregroundStyle(.secondary)
                }
                Spacer()
            }

            if let active {
                VStack(alignment: .leading, spacing: 4) {
                    if let frac = active.progressFraction {
                        ProgressView(value: frac)
                    } else {
                        ProgressView()
                    }
                    HStack {
                        Text(
                            active.receivedBytes > 0
                                ? "\\(active.formattedReceived) / \\(active.formattedTotal) · \\(active.formattedSpeed)"
                                : "\\(active.stageLabel) (\\(Int(active.elapsedSec)) с)"
                        )
                        .font(.caption2.monospacedDigit())
                        .foregroundStyle(.secondary)
                        Spacer()
                        Button("Отмена", role: .destructive) {
                            controller.cancelDownload(id: active.id)
                        }
                        .font(.caption.weight(.medium))
                        .buttonStyle(.borderless)
                    }
                }
            } else {
                HStack(spacing: 8) {
                    Button("Скачать") {
                        controller.downloadFromStore(app)
                    }
                    .buttonStyle(.borderedProminent)
                    .controlSize(.small)

                    if app.versions.count > 1 {
                        Button("Версии (\\(app.versions.count))") {
                            versionPickerApp = app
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
    private func storeIcon(_ app: StoreCatalogApp) -> some View {
        let _ = controller.storeIconsReady
        if let url = controller.iconFileURL(for: app.icon),
           let uiImage = UIImage(contentsOfFile: url.path) {
            Image(uiImage: uiImage)
                .resizable()
                .scaledToFill()
                .frame(width: 48, height: 48)
                .clipShape(RoundedRectangle(cornerRadius: 11))
        } else {
            RoundedRectangle(cornerRadius: 11)
                .fill(Color.secondary.opacity(0.18))
                .frame(width: 48, height: 48)
                .overlay(
                    Text(String(app.name.prefix(1)).uppercased())
                        .font(.headline)
                        .foregroundStyle(.secondary)
                )
        }
    }
}
`,
  },
  {
    path: 'Appleseum/Views/AccountView.swift',
    folder: 'Appleseum/Views',
    name: 'AccountView.swift',
    language: 'swift',
    summary: 'Вход через реальный applekit (GrandSlam SRP-6a + IDMS/ADI + uTLS + 2FA) с контрастными подписями в Dark Mode.',
    content: `import SwiftUI
import UIKit

struct AccountView: View {
    @Bindable var controller: AppController
    @State private var email = ""
    @State private var password = ""
    @State private var showPassword = false
    @State private var twoFactorCode = ""

    var body: some View {
        NavigationStack {
            Form {
                if let account = controller.account {
                    Section("Активный Apple Account") {
                        LabeledContent("Имя", value: account.Name)
                        LabeledContent("Apple ID", value: account.Email)
                        LabeledContent("Страна", value: account.Country)
                        LabeledContent("Storefront", value: account.StoreFront)
                    }

                    Section {
                        if let keyInfo = controller.drmKeyInfo {
                            LabeledContent("DSID", value: keyInfo.dsid)
                            LabeledContent("User Key ID", value: keyInfo.userHex)
                            LabeledContent("FairPlay ключей", value: "\\(keyInfo.keyCount)")

                            Button {
                                UIPasteboard.general.string = keyInfo.token
                                controller.showToast("DRM-токен скопирован")
                            } label: {
                                Label("Скопировать DRM-токен (Base64)", systemImage: "doc.on.doc")
                            }

                            Button("Обновить DRM-ключ") {
                                Task { await controller.loadDrmKey() }
                            }
                            .disabled(controller.isFetchingDrmKey)
                        } else {
                            Button {
                                Task { await controller.loadDrmKey() }
                            } label: {
                                if controller.isFetchingDrmKey {
                                    HStack(spacing: 8) {
                                        ProgressView()
                                        Text("Загрузка FairPlay DRM-ключа…")
                                    }
                                } else {
                                    Label("Получить FairPlay DRM-ключ", systemImage: "key.fill")
                                }
                            }
                            .disabled(controller.isFetchingDrmKey)
                        }

                        if let drmErr = controller.drmKeyError {
                            Text(drmErr)
                                .font(.footnote)
                                .foregroundStyle(.red)
                        }
                    } header: {
                        Text("FairPlay DRM-ключ (перенос)")
                    } footer: {
                        Text("Токен содержит публично переносимый FairPlay-ключ вашего аккаунта без пароля. Другой пользователь может вставить этот токен при экспорте IPA в режиме «Для аккаунта».")
                    }

                    Section {
                        Button("Выйти из аккаунта", role: .destructive) {
                            Task { await controller.signOut() }
                        }
                    }
                } else {
                    Section {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("Apple ID (email)")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                            TextField("name@icloud.com", text: $email)
                                .keyboardType(.emailAddress)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                        }
                        .padding(.vertical, 2)

                        VStack(alignment: .leading, spacing: 6) {
                            Text("Пароль")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                            HStack {
                                if showPassword {
                                    TextField("Введите пароль Apple ID", text: $password)
                                        .textInputAutocapitalization(.never)
                                        .autocorrectionDisabled()
                                } else {
                                    SecureField("Введите пароль Apple ID", text: $password)
                                }
                                Button {
                                    showPassword.toggle()
                                } label: {
                                    Image(systemName: showPassword ? "eye.slash" : "eye")
                                        .foregroundStyle(.secondary)
                                }
                                .buttonStyle(.borderless)
                            }
                        }
                        .padding(.vertical, 2)

                        if controller.requiresTwoFactor {
                            VStack(alignment: .leading, spacing: 6) {
                                Text("Код подтверждения 2FA (6 цифр)")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                TextField("123456", text: $twoFactorCode)
                                    .keyboardType(.numberPad)
                                    .font(.title3.monospacedDigit())
                            }
                            .padding(.vertical, 2)
                        }
                    } header: {
                        Text("Вход через движок applekit")
                    } footer: {
                        Text("Используется официальный GrandSlam SRP-6a + IDMS/ADI + uTLS из hyperion-cs/appleseum v1.2.1. Пароль не сохраняется; сессия хранится только в Keychain.")
                    }

                    if let error = controller.authError {
                        Section("Ответ Apple") {
                            Text(error)
                                .font(.footnote.monospaced())
                                .foregroundStyle(controller.requiresTwoFactor ? .blue : .red)
                                .textSelection(.enabled)
                        }
                    }

                    Section {
                        Button {
                            Task {
                                await controller.signIn(
                                    email: email,
                                    password: password,
                                    code: controller.requiresTwoFactor ? twoFactorCode : ""
                                )
                            }
                        } label: {
                            if controller.isAuthenticating {
                                ProgressView().frame(maxWidth: .infinity)
                            } else {
                                Text(controller.requiresTwoFactor ? "Подтвердить 2FA" : "Войти")
                                    .fontWeight(.semibold)
                                    .frame(maxWidth: .infinity)
                            }
                        }
                        .disabled(email.isEmpty || password.isEmpty || controller.isAuthenticating || (controller.requiresTwoFactor && twoFactorCode.count < 6))
                    }
                }
            }
            .navigationTitle("Аккаунт")
        }
    }
}
`,
  },
  {
    path: 'Appleseum/Views/DownloadsView.swift',
    folder: 'Appleseum/Views',
    name: 'DownloadsView.swift',
    language: 'swift',
    summary: 'Библиотека IPA: живой прогресс/скорость/ETA, Отмена/Повтор, выбор режима SINF и метаданных до импорта и до экспорта, инспектор applekit/ipa, переименование (v1.2.1) и ShareLink.',
    content: `import SwiftUI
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
                    Text("\\(importMode.explanation) Обработка выполняется через оригинальный applekit/ipa (v1.2.1).")
                }

                if controller.archives.isEmpty {
                    ContentUnavailableView(
                        "Файлов IPA пока нет",
                        systemImage: "archivebox",
                        description: Text("Скачайте приложение из «Покупок» или «Магазина», либо импортируйте свой .ipa.")
                    )
                } else {
                    Section("Библиотека IPA · \\(controller.archives.count)") {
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
                    Text("\\(record.bundleId) · v\\(record.version)")
                        .font(.caption.monospaced())
                        .foregroundStyle(.secondary)
                    Text("\\(record.sourceLabel) · iOS \\(record.minimumOs)+ · \\(record.formattedSize)")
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
                                let pct = record.progressFraction.map { "\\(Int(($0 * 100).rounded()))% · " } ?? ""
                                let eta = record.formattedETA.map { " · \\($0)" } ?? ""
                                Text("\\(pct)\\(record.formattedReceived) / \\(record.formattedTotal) · \\(record.formattedSpeed)\\(eta)")
                                    .font(.caption2.monospacedDigit())
                                    .foregroundStyle(.secondary)
                            } else {
                                Text("Прошло \\(max(1, Int(record.elapsedSec))) с…")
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
                    "Metadata: \\(record.metadataPrivacy) · Portable: \\(record.portableManifest) · SINF: \\(record.sinfCount) · cryptId: \\(record.cryptId)"
                )
                .font(.caption2.monospaced())
                .foregroundStyle(.secondary)

                if let sha = record.sha256 {
                    Text("SHA-256: \\(sha.prefix(16))…")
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
                    LabeledContent("Версия", value: rec.build.isEmpty ? rec.version : "\\(rec.version) (\\(rec.build))")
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
                        LabeledContent("Профиль", value: rec.profileExpired ? "\\(rec.profileType) (истёк)" : rec.profileType)
                    }
                    if !rec.certExpiresAt.isEmpty {
                        LabeledContent("Сертификат до", value: rec.certExpired ? "\\(String(rec.certExpiresAt.prefix(10))) (истёк)" : String(rec.certExpiresAt.prefix(10)))
                    }
                    LabeledContent("CryptID", value: "\\(rec.cryptId)")
                    LabeledContent("SINF записей", value: "\\(rec.sinfCount)")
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
                    LabeledContent("Приложение", value: "\\(rec.displayName) v\\(rec.version)")
                    LabeledContent("Приватность", value: rec.filePrivacySummary)
                    LabeledContent("Метаданные", value: rec.metadataPrivacy)
                    LabeledContent("SINF записей", value: "\\(rec.sinfCount)")
                    LabeledContent("CryptID", value: "\\(rec.cryptId)")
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
                            Text("SINF будет синтезирован для \\(account.Email). На устройстве, куда ставится IPA (например, через S0n1c), этот аккаунт должен быть авторизован в App Store / Медиа и покупки.")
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
`,
  },
  {
    path: 'Appleseum/Resources/Info.plist',
    folder: 'Appleseum/Resources',
    name: 'Info.plist',
    language: 'xml',
    summary: 'Поддержка открытия и сохранения файлов .ipa через приложение «Файлы» и AirDrop.',
    content: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>ru</string>
  <key>CFBundleDisplayName</key>
  <string>Appleseum</string>
  <key>CFBundleExecutable</key>
  <string>$(EXECUTABLE_NAME)</string>
  <key>CFBundleIdentifier</key>
  <string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>$(PRODUCT_NAME)</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>1.2.1</string>
  <key>CFBundleVersion</key>
  <string>2706</string>
  <key>LSSupportsOpeningDocumentsInPlace</key>
  <true/>
  <key>UIFileSharingEnabled</key>
  <true/>
  <key>CFBundleDocumentTypes</key>
  <array>
    <dict>
      <key>CFBundleTypeName</key>
      <string>iOS App Archive</string>
      <key>LSHandlerRank</key>
      <string>Alternate</string>
      <key>LSItemContentTypes</key>
      <array>
        <string>com.apple.itunes.ipa</string>
      </array>
    </dict>
  </array>
  <key>UILaunchScreen</key>
  <dict/>
</dict>
</plist>
`,
  },
  {
    path: 'Appleseum/Resources/Appleseum.entitlements',
    folder: 'Appleseum/Resources',
    name: 'Appleseum.entitlements',
    language: 'xml',
    summary: 'Минимальные права приложения (Keychain access group).',
    content: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>keychain-access-groups</key>
  <array>
    <string>$(AppIdentifierPrefix)io.github.hyperioncs.appleseum</string>
  </array>
</dict>
</plist>
`,
  },
];
