import Foundation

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
            return "Требуется подтверждение устройства со стороны Apple (\(message))."
        case "denied":
            return "Доступ отклонён сервером Apple (403): \(message)"
        case "unavailable":
            return "Сервер Apple временно недоступен: \(message)"
        case "purchase_auth_required":
            return "Для загрузки истории покупок требуется повторный вход в аккаунт."
        case "cancelled":
            return "Загрузка отменена."
        default:
            return message.isEmpty ? "Ошибка движка (\(code))." : message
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
