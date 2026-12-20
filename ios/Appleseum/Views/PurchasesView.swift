import SwiftUI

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
                                Text("\(Int((controller.purchasesProgress * 100).rounded()))%")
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
                        Section("Найдено: \(visibleApps.count)") {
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
                            ForEach(loadedVersions, id: \.self) { vid in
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
                        "ID \(app.id) · \(app.formattedSize)\(app.shortDate.isEmpty ? "" : " · \(app.shortDate)")"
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
                                ? "\(active.formattedReceived) / \(active.formattedTotal) · \(active.formattedSpeed)"
                                : "\(active.stageLabel) (\(Int(active.elapsedSec)) с)"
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
