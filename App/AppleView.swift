import AuthenticationServices
import SwiftUI

struct AppleView: View {
    @Environment(\.colorScheme) private var scheme
    @Environment(\.scenePhase) private var phase
    // An app-scoped identifier, never a password or reusable token.
    @AppStorage("lab.apple.subject") private var subject = ""
    @State private var status = ""
    @State private var verified = false

    private func logout() {
        subject = ""
        verified = false
        status = ""
    }

    private func check() {
        let saved = subject
        guard !saved.isEmpty else { return }
        ASAuthorizationAppleIDProvider().getCredentialState(forUserID: saved) { state, error in
            DispatchQueue.main.async {
                guard subject == saved else { return }
                if let error {
                    verified = false
                    status = error.localizedDescription
                } else if state == .authorized {
                    verified = true
                    status = ""
                } else {
                    logout()
                }
            }
        }
    }

    private func finish(_ result: Result<ASAuthorization, Error>) {
        switch result {
        case .success(let authorization):
            guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential else {
                status = "Apple не вернула идентификатор."
                return
            }
            subject = credential.user
            verified = true
            status = ""
        case .failure(let error):
            if (error as? ASAuthorizationError)?.code != .canceled {
                status = "Вход не выполнен. Проверьте Sign in with Apple в профиле подписи. " + error.localizedDescription
            }
        }
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    if verified {
                        Label("Вход в Appleseum Lab выполнен", systemImage: "checkmark.seal.fill")
                        Button("Выйти из профиля", role: .destructive, action: logout)
                    } else {
                        SignInWithAppleButton(.signIn, onRequest: { _ in status = "" }, onCompletion: finish)
                            .signInWithAppleButtonStyle(scheme == .dark ? .white : .black)
                            .frame(height: 50)
                    }
                    if !status.isEmpty { Text(status).foregroundStyle(.secondary) }
                } header: { Text("Профиль приложения") }
                footer: { Text("Вход через Apple подтверждает личность для этого приложения. Публичный поиск работает и без входа.") }
                Section("Аккаунт App Store") {
                    Link("Открыть историю покупок у Apple", destination: URL(string: "https://reportaproblem.apple.com/")!)
                    Text("Историю показывает Apple после авторизации на своём сайте. Приложение не получает список покупок или пароль.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                StoreSearchSection()
            }
            .navigationTitle("Apple")
            .onAppear(perform: check)
            .onChange(of: phase) { value in if value == .active { check() } }
            .onReceive(NotificationCenter.default.publisher(for: ASAuthorizationAppleIDProvider.credentialRevokedNotification)) { _ in logout() }
        }
    }
}
