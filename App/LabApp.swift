import SwiftUI
import UniformTypeIdentifiers
import WebKit

@main
struct LabApp: App {
    var body: some Scene {
        WindowGroup {
            TabView {
                LibraryView().tabItem { Label("Мои IPA", systemImage: "tray.full") }
                AppleView().tabItem { Label("Apple", systemImage: "apple.logo") }
                SimulationView().tabItem { Label("Симулятор", systemImage: "flask") }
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
        records.filter { query.isEmpty || [$0.name, $0.bundle, $0.version, $0.id].joined(separator: " ").localizedCaseInsensitiveContains(query) }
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
                    Text(records.isEmpty ? "Выберите архивы в «Файлах». Их копии хранятся отдельно от симулятора." : "Ничего не найдено.")
                        .foregroundStyle(.secondary)
                }
                ForEach(filtered) { item in
                    NavigationLink { PackageDetails(item: item) } label: {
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
    @State private var progress = 0
    @State private var attempt: UUID?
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
            Section("Симуляция") {
                if attempt != nil {
                    ProgressView(value: Double(progress), total: 100)
                    Text(progress == 100 ? "Сценарий завершён. Приложение не установлено." :
                         progress < 20 ? "Подготовка манифеста…" : "Передача пакета · \(progress)%")
                }
                Button(attempt == nil || progress == 100 ? "Имитировать установку" : "Остановить") {
                    attempt = attempt == nil || progress == 100 ? UUID() : nil
                    progress = 0
                }
            }.task(id: attempt) {
                guard attempt != nil else { return }
                for step in 1...20 {
                    do { try await Task.sleep(nanoseconds: 180_000_000) } catch { return }
                    progress = step * 5
                }
            }
        }.navigationTitle(item.name).navigationBarTitleDisplayMode(.inline)
    }
}

struct SimulationView: View {
    @State private var session = UUID()
    @State private var reset = false
    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Label("Демо · без связи с Apple", systemImage: "flask.fill").font(.subheadline.bold())
                Spacer()
                Button("Сбросить") { reset = true }
            }.padding(.horizontal).padding(.vertical, 10)
            OfflineWebView().id(session)
        }
        .alert("Начать демо заново?", isPresented: $reset) {
            Button("Сбросить", role: .destructive) { session = UUID() }
            Button("Отмена", role: .cancel) {}
        } message: { Text("Ваши файлы во вкладке «Мои IPA» сохранятся.") }
    }
}

struct OfflineWebView: UIViewRepresentable {
    final class Coordinator: NSObject, WKNavigationDelegate {
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            let url = action.request.url
            decisionHandler(url?.isFileURL == true && url?.lastPathComponent == "index.html" ? .allow : .cancel)
        }
    }
    func makeCoordinator() -> Coordinator { Coordinator() }
    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = context.coordinator
        web.scrollView.contentInsetAdjustmentBehavior = .never
        if let page = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "dist") {
            web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
        }
        return web
    }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

struct AboutView: View {
    var body: some View {
        NavigationStack {
            List {
                Section("Appleseum Lab · 1.2.1") {
                    Text("Независимая адаптация Appleseum от hyperion-cs. В основе симулятора — интерфейс и тестовые данные релиза v1.2.1.")
                    Text("Симулятор использует вымышленную учётную запись. Загрузки, авторизация и установка условные. Не вводите личные данные.")
                    Text("Реальные архивы импортируйте через «Мои IPA». Удаление приложения удалит его локальные копии.")
                }
                ForEach(["LICENSE", "ZIPFoundation-LICENSE", "ThirdParty"], id: \.self) { name in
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
