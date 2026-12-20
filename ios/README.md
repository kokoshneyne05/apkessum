# Appleseum iOS — настоящий движок hyperion-cs/appleseum v1.2.1

Это нативное SwiftUI-приложение **линкует настоящий, неизменённый Go-движок `applekit` и `applekit/ipa`** из `hyperion-cs/appleseum` (тег `appleseum-v1.2.1`) через `go build -buildmode=c-archive` (`libappleseum.a`) прямо внутри GitHub Actions на `macos-latest`.

## Что именно работает 1-в-1

- **Вход Apple Account**: настоящий GrandSlam SRP-6a 2048-bit + IDMS/ADI provisioning + uTLS Configurator + 2FA (`applekit.Authenticator.SignIn`), сохранение устройства в `apple-device.json` и сессии в Keychain.
- **История покупок и удалённых приложений**: `client.Catalog` (`ph2.itunes.apple.com/settings` + `/purchaseHistory`) с живым прогрессом синхронизации, обложками, фильтрами **Все / Удалённые / Активные** и выбором прошлых версий.
- **Каталог Appleseum Store**: загрузка `index.v2.zip` (`index.v2.yaml`) и иконок `icons.zip`, все версии каждого приложения, поиск, категории и проверка SHA-256 после скачивания.
- **Живой загрузчик с прогрессом**: полоса прогресса, скачано/всего МБ, реальная скорость (`МБ/с`), оценка оставшегося времени (ETA), таймер подключения, кнопки **Отменить** и **Повторить** как для Apple Account, так и для Appleseum Store.
- **Выбор режима SINF и метаданных (до скачивания и до экспорта)**: для «Покупок», импорта и листа «Экспорт .ipa» можно выбрать: сохранить личную копию (SINF + метаданные), очистить `iTunesMetadata.plist` (сохранив SINF), создать переносимый архив с `AppleseumManifest.json`, или удалить `SC_Info/*.sinf`.
- **Синтез FairPlay SINF для аккаунта (v1.2.1)**: экспорт в режиме **«Для аккаунта (вшить SINF)»** (`Appleseum_ExportAccountIPA`) синтезирует `SC_Info/*.sinf` из `AppleseumManifest.json` под активный Apple Account или вставленный FairPlay DRM-ключ (`Appleseum_ExportDrmKey`) с помощью `applekit/ipa.SynthesizeSinfsFromManifest` и `OpenSinfOverlay`, чтобы приложения из `appleseum-store` и переносимые `.ipa` запускались на iOS без вылета.
- **Полный инспектор и перепаковка IPA**: `applekit/ipa.InspectDetails` (подпись, Team ID, сертификат, профиль, CryptID, SINF, `AccountHint`, `MetadataPrivacy`, `PortableManifest`, SHA-256) и `applekit/ipa.RepackIpa`, переименование записей (v1.2.1), экспорт через `ShareLink`.

Локальный сервер и `itms-services://` полностью убраны.
