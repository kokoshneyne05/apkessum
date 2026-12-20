export interface PortMappingRow {
  component: string;
  originalLogic: string;
  swiftNative: string;
  statusLabel: string;
  targetFile: string;
}

export interface EngineeringNote {
  title: string;
  summary: string;
  detail: string;
}

export interface CorePrinciple {
  index: string;
  title: string;
  description: string;
}

export const CORE_PRINCIPLES: CorePrinciple[] = [
  {
    index: '01',
    title: 'Живой загрузчик: МБ/с, ETA, прогресс, Отмена и Повтор',
    description:
      'Для Appleseum Store подключён URLSessionDownloadDelegate с реальными событиями байтов, EWMA-скоростью, оценкой времени, проверкой SHA-256 и таймаутами. Для Apple Account добавлен потоковый реестр задач в Go (StartDownloadIPA / GetTransfer / CancelTransfer).',
  },
  {
    index: '02',
    title: 'Настоящий вход applekit и история покупок с прогрессом',
    description:
      'Неизменённый Go-движок hyperion-cs/appleseum v1.2.1 (GrandSlam SRP-6a + ADI + uTLS + 2FA) и ph2.itunes.apple.com с обложками, фильтрами «Все / Удалённые / Активные», живым прогрессом синхронизации и выбором прошлых версий.',
  },
  {
    index: '03',
    title: 'Appleseum Store v2: иконки icons.zip и все версии',
    description:
      'Загружаются index.v2.zip (index.v2.yaml) и архив иконок icons.zip (2,4 МБ). У каждого приложения доступны все опубликованные версии, категории, поиск и встроенная полоса прогресса загрузки прямо в списке.',
  },
  {
    index: '04',
    title: 'Синтез FairPlay SINF, Переносимые IPA и DRM-ключ (v1.2.1)',
    description:
      'Экспорт в режиме «Для аккаунта» синтезирует SC_Info/*.sinf из AppleseumManifest.json (appleseum-store или переносимый IPA) под ваш Apple Account или вставленный DRM-ключ через applekit/ipa.SynthesizeSinfsFromManifest + OpenSinfOverlay — после этого файлы запускаются на iOS при установке через S0n1c OTA.',
  },
];

export const PORT_MAPPING: PortMappingRow[] = [
  {
    component: 'Авторизация Apple Account и DRM-ключ',
    originalLogic: 'applekit.Authenticator.SignIn + FetchFairPlayKeys',
    swiftNative: 'libappleseum.a → SignIn + ExportDrmKey + KeychainVault',
    statusLabel: '1-в-1 (Go core)',
    targetFile: 'ios-engine/main.go',
  },
  {
    component: 'Загрузка с Apple CDN',
    originalLogic: 'client.Download(ctx, id, ver, out, progress)',
    swiftNative: 'StartDownloadIPA + GetTransfer + CancelTransfer + MakePortableIPA',
    statusLabel: 'МБ/с · Режим SINF',
    targetFile: 'Appleseum/Core/AppController.swift',
  },
  {
    component: 'Загрузка из Appleseum Store',
    originalLogic: 'index.v2.zip + icons.zip + SHA-256 check',
    swiftNative: 'StoreDownloadManager (URLSessionDownloadDelegate, Swift 5)',
    statusLabel: 'МБ/с · ETA · SHA-256',
    targetFile: 'Appleseum/Core/StoreDownloadManager.swift',
  },
  {
    component: 'История покупок и удалённые',
    originalLogic: 'ph2.itunes.apple.com (client.Catalog progress)',
    swiftNative: 'PurchasesView + выбор режима (SINF / Переносимый)',
    statusLabel: '1-в-1 (Go core)',
    targetFile: 'Appleseum/Views/PurchasesView.swift',
  },
  {
    component: 'Каталог Appleseum Store',
    originalLogic: 'index.v2.yaml (все версии) + icons.zip',
    swiftNative: 'StoreView + лист выбора всех версий + прогресс',
    statusLabel: 'v2 + иконки',
    targetFile: 'Appleseum/Views/StoreView.swift',
  },
  {
    component: 'Экспорт, синтез SINF и инспектор IPA',
    originalLogic: 'InspectDetails + RepackIpa + SynthesizeSinfs + OpenSinfOverlay',
    swiftNative: 'DownloadsView + ExportAccountIPA + MakePortableIPA',
    statusLabel: '1-в-1 (Go core)',
    targetFile: 'Appleseum/Views/DownloadsView.swift',
  },
];

export const ENGINEERING_NOTES: EngineeringNote[] = [
  {
    title: 'Сборка 2706: синтез FairPlay SINF («Для аккаунта») для appleseum-store и S0n1c OTA',
    summary: 'Устраняет вылет на запуске приложений с cryptId = 1 без SC_Info/*.sinf.',
    detail:
      'Внешние установщики вроде s0n1c.ca/ipa-installer не умеют читать AppleseumManifest.json и не синтезируют SC_Info/*.sinf. Теперь при экспорте в режиме «Для аккаунта (вшить SINF)» вызывается Appleseum_ExportAccountIPA (FetchFairPlayKeys + SynthesizeSinfsFromManifest + OpenSinfOverlay), записывая валидный SINF для вашего Apple ID или чужого DRM-ключа. Устройству с iOS достаточно иметь вход в этот Apple ID в разделе «Медиаматериалы и покупки».',
  },
  {
    title: 'Экспорт FairPlay DRM-ключа без пароля (Appleseum_ExportDrmKey)',
    summary: 'Совместимый с hyperion-cs/appleseum Base64-токен и JSON-пакет.',
    detail:
      'Во вкладке «Аккаунт» можно получить и скопировать FairPlay DRM-ключ (DSID, User Key ID и ModelKey) без передачи пароля Apple ID. На другом устройстве этот токен вставляется в листе «Экспорт .ipa» → «Для аккаунта» → «Чужой DRM-ключ».',
  },
  {
    title: 'Создание переносимых IPA (AppleseumManifest.json)',
    summary: 'ExtractSinfRecipeFromKeys + EncodePortableManifest + RepackIpa.',
    detail:
      'Для ваших покупок из App Store доступен режим «Переносимый» (в «Покупках», импорте, «Инспекторе IPA» и экспорте). Он извлекает рецепты FairPlay, удаляет привязанный SINF и данные владельца, сохраняя AppleseumManifest.json для последующего синтеза под любой аккаунт.',
  },
  {
    title: 'Исправление ошибки сборки GitHub Actions (SWIFT_VERSION: "5.0")',
    summary: 'Стабильная сборка libappleseum.a + XcodeGen без concurrency-ошибок Swift 6.',
    detail:
      'Проект использует SWIFT_VERSION: "5.0" + minimal, ленивый StoreDownloadManager (без захвата self в init()), immutable let колбэки и lock.withLock.',
  },
  {
    title: 'Что намеренно НЕ переносилось по вашему запросу',
    summary: 'Локальный HTTP/OTA-сервер и itms-services://.',
    detail:
      'По вашему запросу локальный сервер, установка по itms-services://, QR/mDNS и iSH-режим остаются полностью выключенными. Для выгрузки файла используется нативный ShareLink.',
  },
];
