import SwiftUI
import UniformTypeIdentifiers

@main
struct LabApp: App {
    var body: some Scene {
        WindowGroup {
            TabView {
                LibraryView().tabItem { Label("Мои IPA", systemImage: "tray.full") }
                AppleView().tabItem { Label("Apple", systemImage: "apple.logo") }
                AboutView().tabItem { Label("О проекте", systemImage: "info.circle") }
            }
            .tint(Color(red: 0.1, green: 0.61, blue: 0.49))
        }
    }
}

struct LibraryView: View {
    private static let library = ArchiveLibrary(root: FileManager.default
        .urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Packages"))
    @State private var records: [PackageRecord] = []
    @State private var query = ""
    @State private var picking = false
    @State private var importing = false
    @State private var message: String?
    @State private var deleting: PackageRecord?
    private var filtered: [PackageRecord] {
        records.filter { LabSearch.matches(query, fields: [$0.name, $0.bundle, $0.version, $0.id]) }
    }
    private var size: String {
        ByteCountFormatter.string(fromByteCount: records.reduce(Int64(0)) { $0 + $1.bytes }, countStyle: .file)
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    VStack(alignment: .leading, spacing: 14) {
                        Label("Локальная библиотека", systemImage: "internaldrive.fill")
                            .font(.subheadline.weight(.semibold))
                        Text(size).font(.largeTitle.bold()).monospacedDigit()
                        Text("Архивов: \(records.count)  ·  На этом устройстве").font(.subheadline)
                        Button { picking = true } label: {
                            Label("Импортировать IPA", systemImage: "plus.circle.fill")
                                .font(.headline).frame(maxWidth: .infinity).padding(.vertical, 7)
                        }
                        .buttonStyle(.borderedProminent).tint(.white).foregroundStyle(Color(red: 0.04, green: 0.28, blue: 0.23))
                        .disabled(importing)
                    }
                    .foregroundStyle(.white).padding(.vertical, 8)
                }.listRowBackground(LinearGradient(colors: [Color(red: 0.04, green: 0.25, blue: 0.25),
                    Color(red: 0.09, green: 0.47, blue: 0.36)], startPoint: .topLeading, endPoint: .bottomTrailing))
                if importing { ProgressView("Копирование и проверка…") }
                if filtered.isEmpty {
                    Text(records.isEmpty ? "Выберите архивы в «Файлах». Копии сохраняются на устройстве." : "Ничего не найдено.")
                        .foregroundStyle(.secondary)
                }
                ForEach(filtered) { item in
                    NavigationLink { PackageDetails(item: item, siblings: records.filter { $0.bundle == item.bundle && $0.id != item.id }) } label: {
                        HStack(spacing: 12) {
                            Image(systemName: "shippingbox.fill").font(.title2).foregroundStyle(.teal)
                                .frame(width: 46, height: 46).background(.teal.opacity(0.13), in: RoundedRectangle(cornerRadius: 12))
                            VStack(alignment: .leading, spacing: 3) {
                                Text(item.name).font(.headline)
                                Text(item.bundle).lineLimit(1).font(.caption).foregroundStyle(.secondary)
                                Text("\(item.version) · \(item.bytes.formatted(.byteCount(style: .file)))").font(.caption)
                            }
                        }
                    }
                    .swipeActions { Button("Удалить", role: .destructive) { deleting = item } }
                }
            }
            .navigationTitle("Мои IPA")
            .searchable(text: $query, prompt: "Название, Bundle ID или SHA-256")
            .task {
                do { records = try await Self.library.list() }
                catch { message = error.localizedDescription }
            }
            .fileImporter(isPresented: $picking, allowedContentTypes: [.data], allowsMultipleSelection: true) { result in
                switch result {
                case .failure(let error): message = error.localizedDescription
                case .success(let urls):
                    importing = true
                    Task {
                        defer { importing = false }
                        var errors = [String]()
                        for url in urls {
                            do {
                                let item = try await Self.library.add(url)
                                records.insert(item, at: 0)
                            } catch { errors.append("\(url.lastPathComponent) — \(error.localizedDescription)") }
                        }
                        if !errors.isEmpty { message = errors.joined(separator: "\n") }
                    }
                }
            }
            .confirmationDialog("Удалить локальную копию?", isPresented: Binding(get: { deleting != nil },
                set: { if !$0 { deleting = nil } }), titleVisibility: .visible, presenting: deleting) { record in
                Button("Удалить «\(record.name)»", role: .destructive) {
                    Task {
                        do {
                            try await Self.library.remove(record)
                            records.removeAll { $0.id == record.id }
                        } catch { message = error.localizedDescription }
                    }
                }
            }
            .alert("Библиотека", isPresented: Binding(get: { message != nil }, set: { if !$0 { message = nil } })) {
                Button("Закрыть") { message = nil }
            } message: { Text(message ?? "") }
        }
    }
}

struct PackageDetails: View {
    let item: PackageRecord
    let siblings: [PackageRecord]
    var body: some View {
        List {
            Section("Сведения из Info.plist") {
                Text(item.bundle).textSelection(.enabled)
                LabeledContent("Версия", value: item.version)
                LabeledContent("Сборка", value: item.build)
                LabeledContent("Минимальная iOS", value: item.minimum)
                LabeledContent("Размер", value: item.bytes.formatted(.byteCount(style: .file)))
                LabeledContent("Импорт", value: item.imported.formatted(date: .numeric, time: .shortened))
            }
            Section("SHA-256") { Text(item.id).font(.system(.footnote, design: .monospaced)).textSelection(.enabled) }
            Section {
                ShareLink(item: item.url) { Label("Экспорт оригинала", systemImage: "square.and.arrow.up") }
            } footer: { Text("Копия без изменений. Архив может содержать персональные данные. Подпись и безопасность содержимого не проверялись.") }
            if !siblings.isEmpty {
                Section("Другие локальные версии") {
                    ForEach(siblings) { version in
                        NavigationLink {
                            PackageDetails(item: version, siblings: [])
                        } label: {
                            LabeledContent(version.version, value: "Сборка " + version.build)
                        }
                    }
                }
            }
        }.navigationTitle(item.name).navigationBarTitleDisplayMode(.inline)
    }
}

struct AboutView: View {
    var body: some View {
        NavigationStack {
            List {
                Section("Appleseum Lab · 1.2.1") {
                    Text("Независимая адаптация Appleseum от hyperion-cs. Нативная библиотека и поиск на основе релиза v1.2.1.")
                    Text("Реальные архивы импортируйте через «Мои IPA». Удаление приложения удалит его локальные копии.")
                }
                ForEach(["LICENSE", "ZIPFoundation-LICENSE"], id: \.self) { name in
                    NavigationLink(name) {
                        ScrollView {
                            if let url = Bundle.main.url(forResource: name, withExtension: "txt"),
                               let text = try? String(contentsOf: url, encoding: .utf8) {
                                Text(text).font(.footnote).padding()
                            }
                        }
                    }
                }
            }.navigationTitle("О проекте")
        }
    }
}
