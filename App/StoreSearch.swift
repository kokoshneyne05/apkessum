import Foundation
import SwiftUI

struct StoreItem: Decodable, Identifiable {
    let trackId: Int
    let trackName: String
    let artistName: String
    let version: String?
    let bundleId: String?
    let minimumOsVersion: String?
    let artworkUrl100: URL?
    var id: Int { trackId }
    var icon: URL? {
        guard let url = artworkUrl100, url.scheme == "https",
              url.host?.hasSuffix(".mzstatic.com") == true else { return nil }
        return url
    }
}

enum StoreSearch {
    struct Response: Decodable { let results: [StoreItem] }

    static func find(_ term: String, country: String) async throws -> [StoreItem] {
        var request = URLComponents()
        request.scheme = "https"
        request.host = "itunes.apple.com"
        request.path = "/search"
        request.queryItems = [
            URLQueryItem(name: "term", value: term),
            URLQueryItem(name: "entity", value: "software"),
            URLQueryItem(name: "country", value: country),
            URLQueryItem(name: "limit", value: "30")
        ]
        guard let url = request.url else { throw URLError(.badURL) }
        let session = URLSession(configuration: .ephemeral)
        defer { session.finishTasksAndInvalidate() }
        let (data, response) = try await session.data(for: URLRequest(url: url, timeoutInterval: 20))
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
        return try JSONDecoder().decode(Response.self, from: data).results
    }
}

struct StoreSearchSection: View {
    @State private var term = ""
    @State private var country = "ru"
    @State private var results = [StoreItem]()
    @State private var busy = false
    @State private var message: String?
    @State private var task: Task<Void, Never>?

    private func search() {
        let query = term.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !query.isEmpty else { return }
        task?.cancel()
        results = []
        message = nil
        busy = true
        task = Task {
            defer { if !Task.isCancelled { busy = false } }
            do {
                let found = try await StoreSearch.find(query, country: country)
                guard !Task.isCancelled else { return }
                results = found
                if found.isEmpty { message = "В выбранном регионе ничего не найдено." }
            } catch {
                if !Task.isCancelled { message = "Ошибка поиска. " + error.localizedDescription }
            }
        }
    }

    var body: some View {
        Section {
            Picker("Регион", selection: $country) {
                ForEach(["ru", "us", "kz", "am", "by", "de", "gb", "tr", "ua", "uz", "fr", "ca"], id: \.self) { code in
                    Text(Locale(identifier: "ru").localizedString(forRegionCode: code.uppercased()) ?? code)
                }
            }.onChange(of: country) { _ in
                task?.cancel()
                busy = false
                results.removeAll()
                message = nil
            }
            HStack {
                TextField("Название приложения", text: $term)
                    .submitLabel(.search).onSubmit { search() }
                Button("Найти") { search() }.buttonStyle(.borderless)
                    .disabled(term.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
            if busy { ProgressView("Поиск в App Store…") }
            if let message { Text(message).foregroundStyle(.secondary) }
            ForEach(results) { item in
                if let url = URL(string: "https://apps.apple.com/\(country)/app/id\(item.id)") {
                    Link(destination: url) {
                        HStack(spacing: 12) {
                            AsyncImage(url: item.icon) { image in image.resizable() } placeholder: {
                                Image(systemName: "app.dashed")
                            }.frame(width: 48, height: 48).clipShape(RoundedRectangle(cornerRadius: 11))
                            VStack(alignment: .leading, spacing: 3) {
                                Text(item.trackName).font(.headline)
                                Text(item.artistName).font(.subheadline)
                                Text("v\(item.version ?? "—") · iOS \(item.minimumOsVersion ?? "—")").font(.caption)
                                if let id = item.bundleId { Text(id).font(.caption2) }
                            }.foregroundStyle(.primary)
                            Spacer()
                            Image(systemName: "arrow.up.right")
                        }
                    }
                }
            }
        } header: { Text("Поиск в App Store") }
        footer: { Text("Запрос и регион отправляются в Apple после нажатия «Найти». Для загрузки откройте результат в App Store.") }
    }
}
