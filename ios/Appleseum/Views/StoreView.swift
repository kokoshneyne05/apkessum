import SwiftUI
import UIKit

struct StoreView: View {
    @Bindable var controller: AppController
    @State private var query = ""
    @State private var selectedCategory = "Все"
    @State private var versionPickerApp: StoreCatalogApp?

    private var categories: [String] {
        let unique = Set(controller.storeApps.map(\.category).filter { !$0.isEmpty })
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
                            ForEach(categories, id: \.self) { cat in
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
                        Text("Appleseum Store · \(filteredApps.count)")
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
                                    Text("v\(ver.version) (\(ver.build))")
                                        .font(.subheadline.weight(.semibold))
                                    Text("iOS \(ver.minOs)+ · \(ver.formattedSize)\(ver.shortReleasedAt.isEmpty ? "" : " · \(ver.shortReleasedAt)")")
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
                    Text("\(app.developerName) · v\(app.version) · iOS \(app.minOs)+ · \(app.formattedSize)")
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
                    Button("Скачать") {
                        controller.downloadFromStore(app)
                    }
                    .buttonStyle(.borderedProminent)
                    .controlSize(.small)

                    if app.versions.count > 1 {
                        Button("Версии (\(app.versions.count))") {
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
