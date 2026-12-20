import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  Eye,
  EyeOff,
  FolderPlus,
  LayoutGrid,
  Pencil,
  Search,
  Share2,
  ShoppingBag,
  SquareTerminal,
  Trash2,
  UserCircle2,
  X,
} from 'lucide-react';
import { AppIconMark } from './AppIconMark';

type SimTab = 'purchases' | 'store' | 'account' | 'files';
type PurchaseFilter = 'all' | 'delisted' | 'active';
type PackageMode = 'keepAll' | 'cleanMetadata' | 'portable' | 'removeSinfs';
type ExportMode = 'forAccount' | 'portable' | 'cleanMetadata' | 'keepAll' | 'removeSinfs';

const PACKAGE_MODE_META: Record<PackageMode, { short: string; title: string; note: string; suffix: string }> = {
  keepAll: {
    short: 'Личная',
    title: 'Сохранить SINF и метаданные аккаунта',
    note: 'Оригинальный iTunesMetadata.plist и SC_Info/*.sinf сохраняются без изменений.',
    suffix: 'original',
  },
  cleanMetadata: {
    short: 'Без мет.',
    title: 'Очистить iTunesMetadata.plist (оставить SINF)',
    note: 'Удаляет email/DSID владельца и нормализует ZIP, сохраняя FairPlay SINF.',
    suffix: 'clean-meta',
  },
  portable: {
    short: 'Переносимый',
    title: 'Переносимый IPA (AppleseumManifest.json)',
    note: 'Сохраняет рецепты в AppleseumManifest.json и убирает SINF для синтеза под другой Apple ID.',
    suffix: 'portable',
  },
  removeSinfs: {
    short: 'Без SINF',
    title: 'Удалить SINF и метаданные',
    note: 'Зашифрованный файл (cryptId = 1) не запустится без синтеза SINF или переподписи.',
    suffix: 'no-sinf',
  },
};

const EXPORT_MODE_META: Record<ExportMode, { short: string; note: string; suffix: string }> = {
  forAccount: {
    short: 'Для аккаунта (SINF)',
    note: 'Синтезирует SC_Info/*.sinf из AppleseumManifest.json под выбранный Apple ID или DRM-ключ — готово к установке через S0n1c.',
    suffix: 'account',
  },
  portable: {
    short: 'Переносимый',
    note: 'Создаёт чистый архив с AppleseumManifest.json без SINF и метаданных владельца.',
    suffix: 'portable',
  },
  cleanMetadata: {
    short: 'Без метаданных',
    note: 'Удаляет email/DSID из iTunesMetadata.plist, сохраняя текущий SINF.',
    suffix: 'clean-meta',
  },
  keepAll: {
    short: 'Оригинал',
    note: 'Отдаёт текущий .ipa из библиотеки без перепаковки.',
    suffix: 'original',
  },
  removeSinfs: {
    short: 'Без SINF',
    note: 'Зашифрованный бинарник (cryptId = 1) без синтеза SINF или переподписи не запустится на iOS.',
    suffix: 'no-sinf',
  },
};

interface DemoPurchase {
  id: number;
  name: string;
  size: string;
  purchasedAt: string;
  delisted: boolean;
  versions: string[];
}

interface DemoStoreApp {
  bundleId: string;
  name: string;
  developer: string;
  category: string;
  version: string;
  minOs: string;
  size: string;
}

interface SimArchive {
  id: string;
  displayName: string;
  bundleId: string;
  version: string;
  minOS: string;
  size: string;
  totalMB: number;
  receivedMB: number;
  speedMBs: number;
  downloading: boolean;
  source: string;
  metadataPrivacy: 'account' | 'catalog' | 'absent';
  portableManifest: 'valid' | 'absent';
  sinfCount: number;
  cryptId: number;
  shaShort: string;
}

const DEMO_PURCHASES: DemoPurchase[] = [
  {
    id: 571800810,
    name: 'Apollo for Reddit',
    size: '46,8 МБ',
    purchasedAt: '2022-04-12',
    delisted: true,
    versions: ['855912340', '854001290', '851220144'],
  },
  {
    id: 928978253,
    name: 'Tweetbot 6 (Legacy)',
    size: '19,4 МБ',
    purchasedAt: '2021-01-27',
    delisted: true,
    versions: ['848330112', '845104218'],
  },
  {
    id: 686449807,
    name: 'Telegram Messenger',
    size: '162,4 МБ',
    purchasedAt: '2024-09-03',
    delisted: false,
    versions: ['870112340', '868440912', '865102003'],
  },
  {
    id: 1489660571,
    name: 'Obsidian',
    size: '48,1 МБ',
    purchasedAt: '2025-02-14',
    delisted: false,
    versions: ['871005612', '867229018'],
  },
];

const DEMO_STORE_APPS: DemoStoreApp[] = [
  {
    bundleId: 'ru.mtsbank.mobbank.beta',
    name: 'МТС Банк',
    developer: 'MTS-BANK PAO',
    category: 'Банки',
    version: '1.3',
    minOs: '9.0',
    size: '62,3 МБ',
  },
  {
    bundleId: 'org.videolan.vlc-ios',
    name: 'VLC media player',
    developer: 'VideoLAN',
    category: 'Медиа',
    version: '3.6.0',
    minOs: '12.0',
    size: '61,5 МБ',
  },
  {
    bundleId: 'com.example.retro-reader',
    name: 'Pocket Reader',
    developer: 'Archive Studio',
    category: 'Утилиты',
    version: '1.9.3',
    minOs: '15.0',
    size: '18,2 МБ',
  },
];

interface IOSSimulatorProps {
  onNotify: (message: string) => void;
}

export function IOSSimulator({ onNotify }: IOSSimulatorProps) {
  const [tab, setTab] = useState<SimTab>('files');
  const [purchaseFilter, setPurchaseFilter] = useState<PurchaseFilter>('all');
  const [purchaseQuery, setPurchaseQuery] = useState('');
  const [versionApp, setVersionApp] = useState<DemoPurchase | null>(null);

  const [storeQuery, setStoreQuery] = useState('');
  const [storeCategory, setStoreCategory] = useState('Все');

  const [showPass, setShowPass] = useState(false);
  const [email, setEmail] = useState('name@icloud.com');
  const [password, setPassword] = useState('');
  const [requires2FA, setRequires2FA] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState('');

  const [packageMode, setPackageMode] = useState<PackageMode>('cleanMetadata');
  const [exporting, setExporting] = useState<SimArchive | null>(null);
  const [exportMode, setExportMode] = useState<ExportMode>('forAccount');
  const [exportUseCustomDrm, setExportUseCustomDrm] = useState(false);
  const [exportDrmToken, setExportDrmToken] = useState('');
  const [drmCopied, setDrmCopied] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const [archives, setArchives] = useState<SimArchive[]>([
    {
      id: 'mts-live',
      displayName: 'МТС Банк',
      bundleId: 'ru.mtsbank.mobbank.beta',
      version: '1.3',
      minOS: '9.0',
      size: '62,3 МБ',
      totalMB: 62.3,
      receivedMB: 21.8,
      speedMBs: 4.2,
      downloading: true,
      source: 'Appleseum Store',
      metadataPrivacy: 'absent',
      portableManifest: 'valid',
      sinfCount: 1,
      cryptId: 1,
      shaShort: '9d1e7e3599c362b8',
    },
    {
      id: 'e5f6a7b8',
      displayName: 'Legacy Notes',
      bundleId: 'com.example.legacynotes',
      version: '4.2.1',
      minOS: '14.0',
      size: '27,6 МБ',
      totalMB: 27.6,
      receivedMB: 27.6,
      speedMBs: 0,
      downloading: false,
      source: 'Импорт .ipa',
      metadataPrivacy: 'account',
      portableManifest: 'absent',
      sinfCount: 1,
      cryptId: 1,
      shaShort: '3c19d0a7f5e8420b',
    },
  ]);

  const [logs, setLogs] = useState<string[]>([
    'StoreDownloadManager: HTTP 200 (62 319 672 байт) · 4,2 МБ/с',
    'Appleseum_Init(dataDir) → ok (applekit v1.2.1)',
    'Appleseum_FetchStoreIndex() → index.v2.zip + icons.zip',
  ]);

  useEffect(() => {
    const hasActive = archives.some((a) => a.downloading);
    if (!hasActive) return;
    const timer = window.setInterval(() => {
      setArchives((prev) =>
        prev.map((a) => {
          if (!a.downloading) return a;
          const speed = 3.6 + (Math.random() * 1.4 - 0.5);
          const next = Math.min(a.totalMB, a.receivedMB + speed * 0.4);
          const done = next >= a.totalMB;
          return {
            ...a,
            receivedMB: next,
            speedMBs: done ? 0 : speed,
            downloading: !done,
          };
        })
      );
    }, 400);
    return () => window.clearInterval(timer);
  }, [archives]);

  const visiblePurchases = useMemo(() => {
    const q = purchaseQuery.trim().toLowerCase();
    return DEMO_PURCHASES.filter((app) => {
      if (purchaseFilter === 'delisted' && !app.delisted) return false;
      if (purchaseFilter === 'active' && app.delisted) return false;
      if (q && !app.name.toLowerCase().includes(q) && !String(app.id).includes(q)) return false;
      return true;
    });
  }, [purchaseFilter, purchaseQuery]);

  const storeCategories = useMemo(
    () => ['Все', ...Array.from(new Set(DEMO_STORE_APPS.map((a) => a.category)))],
    []
  );

  const visibleStoreApps = useMemo(() => {
    const q = storeQuery.trim().toLowerCase();
    return DEMO_STORE_APPS.filter((app) => {
      if (storeCategory !== 'Все' && app.category !== storeCategory) return false;
      if (q && !app.name.toLowerCase().includes(q) && !app.bundleId.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [storeCategory, storeQuery]);

  const pushLog = (msg: string) => {
    setLogs((prev) => [msg, ...prev].slice(0, 14));
  };

  const simulatePurchaseDownload = (app: DemoPurchase, versionId?: string) => {
    const id = Math.random().toString(16).slice(2, 10);
    const totalMB = parseFloat(app.size.replace(',', '.')) || 40;
    setArchives((prev) => [
      {
        id,
        displayName: app.name,
        bundleId: `id${app.id}`,
        version: versionId || 'latest',
        minOS: '14.0',
        size: app.size,
        totalMB,
        receivedMB: 0.8,
        speedMBs: 3.9,
        downloading: true,
        source: app.delisted ? 'Покупки (удалено)' : 'Покупки Apple',
        metadataPrivacy: packageMode === 'keepAll' ? 'account' : 'absent',
        portableManifest: packageMode === 'portable' ? 'valid' : 'absent',
        sinfCount: packageMode === 'removeSinfs' || packageMode === 'portable' ? 0 : 1,
        cryptId: 1,
        shaShort: Math.random().toString(16).slice(2, 18),
      },
      ...prev,
    ]);
    pushLog(
      `Appleseum_StartDownloadIPA("${id}", ${app.id}, "${versionId ?? ''}") → mode=${packageMode}`
    );
    setVersionApp(null);
    setTab('files');
    onNotify(`Загрузка «${app.name}» (${PACKAGE_MODE_META[packageMode].short})`);
  };

  const simulateStoreDownload = (app: DemoStoreApp) => {
    const id = Math.random().toString(16).slice(2, 10);
    const totalMB = parseFloat(app.size.replace(',', '.')) || 50;
    setArchives((prev) => [
      {
        id,
        displayName: app.name,
        bundleId: app.bundleId,
        version: app.version,
        minOS: app.minOs,
        size: app.size,
        totalMB,
        receivedMB: 0.9,
        speedMBs: 4.3,
        downloading: true,
        source: 'Appleseum Store',
        metadataPrivacy: 'absent',
        portableManifest: 'valid',
        sinfCount: 1,
        cryptId: 1,
        shaShort: Math.random().toString(16).slice(2, 18),
      },
      ...prev,
    ]);
    pushLog(`StoreDownloadManager start ${app.bundleId} v${app.version} → URLSessionDownloadDelegate`);
    setTab('files');
    onNotify(`Загрузка «${app.name}» начата`);
  };

  const simulateImport = () => {
    const id = Math.random().toString(16).slice(2, 10);
    setArchives((prev) => [
      {
        id,
        displayName: 'Imported Utility',
        bundleId: 'com.example.imported',
        version: '2.3.0',
        minOS: '15.0',
        size: '34,8 МБ',
        totalMB: 34.8,
        receivedMB: 34.8,
        speedMBs: 0,
        downloading: false,
        source: 'Импорт .ipa',
        metadataPrivacy: packageMode === 'keepAll' ? 'account' : 'absent',
        portableManifest: packageMode === 'portable' ? 'valid' : 'absent',
        sinfCount: packageMode === 'removeSinfs' || packageMode === 'portable' ? 0 : 1,
        cryptId: 1,
        shaShort: Math.random().toString(16).slice(2, 18),
      },
      ...prev,
    ]);
    pushLog(
      packageMode === 'keepAll'
        ? 'Appleseum_InspectIPA(path) → metadataPrivacy=account, sinf=1, cryptId=1'
        : `Appleseum_RepackIPA(cleanMetadata=true, removeSinfs=${packageMode === 'removeSinfs'}, normalizeZip=true)`
    );
    onNotify(`Импорт выполнен (${PACKAGE_MODE_META[packageMode].short})`);
  };

  const cleanMetadata = (id: string) => {
    setArchives((prev) =>
      prev.map((a) => (a.id === id ? { ...a, metadataPrivacy: 'absent' } : a))
    );
    pushLog('Appleseum_UnbindIPA(src, src) → metadataPrivacy=absent');
    onNotify('Метаданные аккаунта удалены (RepackIpa)');
  };

  const saveRename = (id: string) => {
    const trimmed = editDraft.trim();
    if (!trimmed) return;
    setArchives((prev) =>
      prev.map((a) => (a.id === id ? { ...a, displayName: trimmed } : a))
    );
    setEditingId(null);
    onNotify(`Переименовано: «${trimmed}»`);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
      {/* Dark Mode iPhone Preview */}
      <div className="xl:col-span-5 flex flex-col items-center">
        <div className="w-full max-w-[380px] bg-[#1C1C1E] rounded-[44px] p-3 border border-[#3A3A3C]">
          <div className="bg-[#000000] text-white rounded-[34px] overflow-hidden flex flex-col h-[700px] relative">
            {/* Status bar */}
            <div className="px-6 pt-3 pb-2 flex items-center justify-between text-[12px] font-semibold">
              <span className="tabular-nums">20:22</span>
              <div className="w-24 h-6 rounded-full bg-[#1C1C1E]" aria-hidden="true" />
              <span className="tabular-nums text-[11px]">Wi-Fi · 84%</span>
            </div>

            {/* Header */}
            <div className="px-5 pt-2 pb-3 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AppIconMark size={26} />
                <h3 className="text-xl font-bold tracking-tight">
                  {tab === 'purchases' && 'Покупки'}
                  {tab === 'store' && 'Магазин'}
                  {tab === 'account' && 'Аккаунт'}
                  {tab === 'files' && 'Файлы IPA'}
                </h3>
              </div>
              <span className="text-[11px] font-mono text-[#94A3B8]">v1.2.1</span>
            </div>

            {/* Screen Body */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {tab === 'purchases' && (
                <>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#1C1C1E] rounded-xl border border-white/10">
                    <button
                      type="button"
                      onClick={() => setPurchaseFilter('all')}
                      className={`py-1.5 text-[11px] font-medium rounded-lg cursor-pointer ${
                        purchaseFilter === 'all' ? 'bg-[#3A3A3C] text-white' : 'text-[#94A3B8]'
                      }`}
                    >
                      Все ({DEMO_PURCHASES.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPurchaseFilter('delisted')}
                      className={`py-1.5 text-[11px] font-medium rounded-lg cursor-pointer ${
                        purchaseFilter === 'delisted' ? 'bg-[#3A3A3C] text-white' : 'text-[#94A3B8]'
                      }`}
                    >
                      Удалённые ({DEMO_PURCHASES.filter((a) => a.delisted).length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPurchaseFilter('active')}
                      className={`py-1.5 text-[11px] font-medium rounded-lg cursor-pointer ${
                        purchaseFilter === 'active' ? 'bg-[#3A3A3C] text-white' : 'text-[#94A3B8]'
                      }`}
                    >
                      Активные ({DEMO_PURCHASES.filter((a) => !a.delisted).length})
                    </button>
                  </div>

                  <div className="bg-[#1C1C1E] rounded-2xl p-2.5 border border-white/10 space-y-2">
                    <div className="text-[10px] font-medium text-[#94A3B8] uppercase tracking-wide px-0.5">
                      Режим сохранения IPA
                    </div>
                    <div className="grid grid-cols-4 gap-1 bg-black/40 p-1 rounded-xl">
                      {(['keepAll', 'cleanMetadata', 'portable', 'removeSinfs'] as PackageMode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPackageMode(m)}
                          className={`py-1.5 px-1 text-[9.5px] font-medium rounded-lg cursor-pointer transition-colors truncate ${
                            packageMode === m ? 'bg-[#0A84FF] text-white' : 'text-[#94A3B8]'
                          }`}
                        >
                          {PACKAGE_MODE_META[m].short}
                        </button>
                      ))}
                    </div>
                    <p className="text-[10px] text-[#94A3B8] leading-snug px-0.5">
                      {PACKAGE_MODE_META[packageMode].note}
                    </p>
                  </div>

                  <div className="relative">
                    <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={purchaseQuery}
                      onChange={(e) => setPurchaseQuery(e.target.value)}
                      placeholder="Поиск по названию или ID"
                      className="w-full pl-9 pr-3 py-2 text-xs bg-[#1C1C1E] text-white placeholder-[#94A3B8] rounded-lg border border-white/10 focus:outline-none focus:border-[#0A84FF]"
                    />
                  </div>

                  <div className="bg-[#1C1C1E] rounded-2xl divide-y divide-white/10 border border-white/10">
                    {visiblePurchases.map((app) => (
                      <div key={app.id} className="p-3.5 space-y-2">
                        <div>
                          <div className="text-[13px] font-semibold truncate">{app.name}</div>
                          <div
                            className={`text-[11px] font-mono ${
                              app.delisted ? 'text-[#FDBA74]' : 'text-[#94A3B8]'
                            }`}
                          >
                            ID {app.id} · {app.size}
                            {app.delisted ? ' · удалено из App Store' : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => simulatePurchaseDownload(app)}
                            className="px-3 py-1.5 text-[11px] font-semibold bg-[#0A84FF] text-white rounded-lg cursor-pointer"
                          >
                            Скачать IPA
                          </button>
                          <button
                            type="button"
                            onClick={() => setVersionApp(app)}
                            className="px-3 py-1.5 text-[11px] font-medium bg-[#3A3A3C] text-white rounded-lg cursor-pointer"
                          >
                            Версии ({app.versions.length})
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {tab === 'store' && (
                <>
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={storeQuery}
                        onChange={(e) => setStoreQuery(e.target.value)}
                        placeholder="Поиск в appleseum-store"
                        className="w-full pl-9 pr-3 py-2 text-xs bg-[#1C1C1E] text-white placeholder-[#94A3B8] rounded-lg border border-white/10 focus:outline-none focus:border-[#0A84FF]"
                      />
                    </div>
                    <select
                      value={storeCategory}
                      onChange={(e) => setStoreCategory(e.target.value)}
                      className="px-2 py-2 text-xs bg-[#1C1C1E] text-white rounded-lg border border-white/10"
                      aria-label="Категория"
                    >
                      {storeCategories.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>

                  <p className="text-[11px] font-mono text-[#94A3B8] px-1">
                    Источник: index.v2.zip → index.v2.yaml (демо-список)
                  </p>

                  <div className="bg-[#1C1C1E] rounded-2xl divide-y divide-white/10 border border-white/10">
                    {visibleStoreApps.map((app) => (
                      <div key={app.bundleId} className="p-3.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold truncate">{app.name}</div>
                          <div className="text-[11px] text-[#94A3B8] truncate">
                            {app.developer} · v{app.version} · iOS {app.minOs}+ · {app.size}
                          </div>
                          <div className="text-[10px] font-mono text-[#64748B] truncate">
                            {app.bundleId}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => simulateStoreDownload(app)}
                          className="px-3 py-1.5 text-[11px] font-semibold bg-[#0A84FF] text-white rounded-lg shrink-0 cursor-pointer"
                        >
                          Скачать
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {tab === 'account' && (
                <div className="space-y-4">
                  <div>
                    <div className="text-[11px] text-[#94A3B8] px-1 mb-1.5">
                      Вход через движок applekit (демо — пароль никуда не отправляется)
                    </div>
                    <div className="bg-[#1C1C1E] rounded-2xl divide-y divide-white/10 border border-white/10">
                      <div className="p-3.5 space-y-1">
                        <label className="block text-[11px] text-[#94A3B8]">Apple ID (email)</label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@icloud.com"
                          className="w-full bg-transparent text-sm text-white placeholder-[#64748B] focus:outline-none"
                        />
                      </div>
                      <div className="p-3.5 space-y-1">
                        <label className="block text-[11px] text-[#94A3B8]">Пароль</label>
                        <div className="flex items-center gap-2">
                          <input
                            type={showPass ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Введите пароль Apple ID"
                            className="w-full bg-transparent text-sm text-white placeholder-[#64748B] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPass((v) => !v)}
                            className="text-[#94A3B8] hover:text-white cursor-pointer"
                            aria-label="Показать пароль"
                          >
                            {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                      {requires2FA && (
                        <div className="p-3.5 space-y-1">
                          <label className="block text-[11px] text-[#94A3B8]">
                            Код подтверждения 2FA (6 цифр)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={twoFactorCode}
                            onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, ''))}
                            placeholder="123456"
                            className="w-full bg-transparent text-base font-mono tracking-widest text-white placeholder-[#64748B] focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                    <p className="text-[11px] text-[#94A3B8] px-1 mt-2 leading-snug">
                      В собранном iOS-приложении вызывается GrandSlam SRP-6a + IDMS/ADI + uTLS из libappleseum.a; сессия сохраняется в Keychain.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (!requires2FA) {
                        setRequires2FA(true);
                        pushLog('Appleseum_SignIn → code=two_factor_required (демо)');
                        onNotify('В реальном приложении здесь откроется ввод кода 2FA');
                      } else {
                        pushLog('Демо-режим: реальный вход работает в собранном .ipa');
                        onNotify('В веб-симуляторе пароль никуда не отправляется');
                      }
                    }}
                    className="w-full py-3 rounded-2xl bg-[#0A84FF] hover:bg-[#0070E0] text-sm font-semibold text-white transition-colors cursor-pointer"
                  >
                    {requires2FA ? 'Подтвердить 2FA' : 'Войти'}
                  </button>

                  <div className="bg-[#1C1C1E] rounded-2xl p-3.5 border border-white/10 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-white">FairPlay DRM-ключ (перенос)</span>
                      <span className="text-[10px] font-mono text-[#94A3B8]">Appleseum_ExportDrmKey</span>
                    </div>
                    <p className="text-[11px] text-[#94A3B8] leading-snug">
                      После входа можно скопировать Base64-токен FairPlay DRM-ключа без пароля, чтобы вшивать SINF под этот аккаунт на другом устройстве.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setDrmCopied(true);
                        pushLog('Appleseum_ExportDrmKey() → ok (Base64 PortableDrmKey)');
                        onNotify('Демо DRM-токен скопирован (в реальном .ipa вызывается FetchFairPlayKeys)');
                      }}
                      className="w-full py-2 rounded-xl bg-[#3A3A3C] text-xs font-medium text-white cursor-pointer"
                    >
                      {drmCopied ? 'DRM-токен скопирован (Base64)' : 'Получить и скопировать DRM-ключ'}
                    </button>
                  </div>
                </div>
              )}

              {tab === 'files' && (
                <div className="space-y-3">
                  <div className="bg-[#1C1C1E] rounded-2xl p-3 border border-white/10 space-y-2.5">
                    <div className="text-[10px] font-medium text-[#94A3B8] uppercase tracking-wide">
                      Режим импорта (applekit/ipa)
                    </div>
                    <div className="grid grid-cols-4 gap-1 bg-black/40 p-1 rounded-xl">
                      {(['keepAll', 'cleanMetadata', 'portable', 'removeSinfs'] as PackageMode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPackageMode(m)}
                          className={`py-1.5 px-1 text-[9.5px] font-medium rounded-lg cursor-pointer transition-colors truncate ${
                            packageMode === m ? 'bg-[#0A84FF] text-white' : 'text-[#94A3B8]'
                          }`}
                        >
                          {PACKAGE_MODE_META[m].short}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={simulateImport}
                      className="w-full inline-flex items-center justify-center gap-2 py-2 text-xs font-semibold text-[#0A84FF] bg-[#0A84FF]/15 rounded-xl cursor-pointer"
                    >
                      <FolderPlus className="w-4 h-4" />
                      <span>Импортировать .ipa из «Файлов»</span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {archives.map((a) => (
                      <div key={a.id} className="bg-[#1C1C1E] rounded-2xl p-3.5 border border-white/10 space-y-2">
                        {editingId === a.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              className="flex-1 min-w-0 px-2 py-1 text-xs bg-black text-white border border-[#0A84FF] rounded-md"
                            />
                            <button
                              type="button"
                              onClick={() => saveRename(a.id)}
                              className="p-1.5 bg-[#0A84FF] rounded-md cursor-pointer"
                              aria-label="Сохранить"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="p-1.5 bg-[#3A3A3C] rounded-md cursor-pointer"
                              aria-label="Отмена"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[13px] font-semibold truncate">{a.displayName}</div>
                              <div className="text-[11px] font-mono text-[#94A3B8] truncate">
                                {a.bundleId} · v{a.version}
                              </div>
                              <div className="text-[11px] text-[#94A3B8]">
                                {a.source} · iOS {a.minOS}+ · {a.size}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(a.id);
                                  setEditDraft(a.displayName);
                                }}
                                className="p-1.5 text-[#94A3B8] hover:text-white cursor-pointer"
                                aria-label="Переименовать"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setArchives((p) => p.filter((x) => x.id !== a.id))}
                                className="p-1.5 text-[#94A3B8] hover:text-[#FF453A] cursor-pointer"
                                aria-label="Удалить"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}

                        {a.downloading ? (
                          <div className="space-y-2">
                            <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#0A84FF] transition-all duration-300"
                                style={{ width: `${Math.min(100, Math.round((a.receivedMB / Math.max(0.1, a.totalMB)) * 100))}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <div className="text-[10px] text-[#94A3B8] font-mono tabular-nums leading-snug">
                                {Math.round((a.receivedMB / Math.max(0.1, a.totalMB)) * 100)}% · {a.receivedMB.toFixed(1)} / {a.totalMB.toFixed(1)} МБ · {a.speedMBs.toFixed(1)} МБ/с
                                {a.speedMBs > 0 && ` · ~${Math.max(1, Math.round((a.totalMB - a.receivedMB) / a.speedMBs))} с`}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setArchives((prev) =>
                                    prev.map((x) => (x.id === a.id ? { ...x, downloading: false, speedMBs: 0 } : x))
                                  );
                                  pushLog(`CancelTransfer(${a.id}) → остановлено`);
                                }}
                                className="px-2 py-1 text-[10px] font-medium text-[#FF453A] bg-white/10 rounded-md cursor-pointer shrink-0"
                              >
                                Отменить
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="text-[10px] text-[#94A3B8] font-mono leading-relaxed">
                              Metadata: {a.metadataPrivacy} · Portable: {a.portableManifest} · SINF: {a.sinfCount} · cryptId: {a.cryptId}
                              <br />
                              SHA-256: {a.shaShort}…
                            </div>

                            <div className="flex items-center gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setExportMode(
                                    a.portableManifest === 'valid'
                                      ? 'forAccount'
                                      : a.metadataPrivacy === 'account'
                                        ? 'cleanMetadata'
                                        : 'keepAll'
                                  );
                                  setExportUseCustomDrm(false);
                                  setExportDrmToken('');
                                  setExporting(a);
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-semibold bg-[#0A84FF] text-white rounded-lg cursor-pointer"
                              >
                                <Share2 className="w-3.5 h-3.5" />
                                <span>Экспорт .ipa</span>
                              </button>
                              {a.metadataPrivacy === 'account' && (
                                <button
                                  type="button"
                                  onClick={() => cleanMetadata(a.id)}
                                  className="px-2.5 py-1.5 text-[11px] font-medium bg-[#3A3A3C] text-white rounded-lg cursor-pointer whitespace-nowrap"
                                >
                                  Очистить
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Export options sheet */}
            {exporting && (
              <div className="absolute inset-0 bg-black/75 flex items-end p-3 z-20">
                <div className="w-full bg-[#1C1C1E] rounded-2xl border border-white/15 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-white">Экспорт .ipa</span>
                    <button
                      type="button"
                      onClick={() => setExporting(null)}
                      className="text-xs text-[#94A3B8] hover:text-white cursor-pointer"
                    >
                      Закрыть
                    </button>
                  </div>
                  <div className="text-[11px] font-mono text-[#94A3B8]">
                    {exporting.displayName} v{exporting.version} · Portable: {exporting.portableManifest} · SINF: {exporting.sinfCount}
                  </div>
                  <select
                    value={exportMode}
                    onChange={(e) => setExportMode(e.target.value as ExportMode)}
                    className="w-full px-3 py-2 text-xs bg-black/50 text-white rounded-xl border border-white/15"
                    aria-label="Режим экспорта"
                  >
                    {(['forAccount', 'portable', 'cleanMetadata', 'keepAll', 'removeSinfs'] as ExportMode[]).map((m) => (
                      <option key={m} value={m}>
                        {EXPORT_MODE_META[m].short}
                      </option>
                    ))}
                  </select>
                  {exportMode === 'forAccount' && (
                    <div className="space-y-2 bg-black/30 p-2.5 rounded-xl border border-white/10">
                      <div className="grid grid-cols-2 gap-1 bg-black/40 p-1 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setExportUseCustomDrm(false)}
                          className={`py-1 text-[10px] font-medium rounded-md cursor-pointer ${
                            !exportUseCustomDrm ? 'bg-[#0A84FF] text-white' : 'text-[#94A3B8]'
                          }`}
                        >
                          Текущий Apple ID
                        </button>
                        <button
                          type="button"
                          onClick={() => setExportUseCustomDrm(true)}
                          className={`py-1 text-[10px] font-medium rounded-md cursor-pointer ${
                            exportUseCustomDrm ? 'bg-[#0A84FF] text-white' : 'text-[#94A3B8]'
                          }`}
                        >
                          Чужой DRM-ключ
                        </button>
                      </div>
                      {exportUseCustomDrm && (
                        <input
                          type="text"
                          value={exportDrmToken}
                          onChange={(e) => setExportDrmToken(e.target.value)}
                          placeholder="Вставьте Base64-токен DRM-ключа…"
                          className="w-full px-2.5 py-1.5 text-[10px] font-mono bg-black text-white rounded-lg border border-white/15"
                        />
                      )}
                    </div>
                  )}
                  <p
                    className={`text-[11px] leading-snug ${
                      exportMode === 'removeSinfs' && exporting.cryptId === 1 ? 'text-[#FDBA74]' : 'text-[#94A3B8]'
                    }`}
                  >
                    {EXPORT_MODE_META[exportMode].note}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const fname = `${exporting.displayName}-v${exporting.version}-${EXPORT_MODE_META[exportMode].suffix}.ipa`;
                      if (exportMode === 'forAccount') {
                        pushLog(
                          `Appleseum_ExportAccountIPA("${fname}", customDrm=${exportUseCustomDrm}) → SynthesizeSinfsFromManifest + OpenSinfOverlay (sinf=1)`
                        );
                      } else if (exportMode === 'portable') {
                        pushLog(`Appleseum_MakePortableIPA("${fname}") → AppleseumManifest.json`);
                      } else if (exportMode === 'keepAll') {
                        pushLog(`ShareLink(original): ${fname}`);
                      } else {
                        pushLog(
                          `RepackIpa(cleanMetadata=true, removeSinfs=${exportMode === 'removeSinfs'}, normalizeZip=true) → ShareLink: ${fname}`
                        );
                      }
                      onNotify(`Подготовлено: ${fname}`);
                      setExporting(null);
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#0A84FF] text-xs font-semibold text-white cursor-pointer"
                  >
                    {exportMode === 'forAccount'
                      ? 'Синтезировать SINF и поделиться'
                      : exportMode === 'keepAll'
                        ? 'Поделиться оригиналом'
                        : 'Подготовить копию и поделиться'}
                  </button>
                </div>
              </div>
            )}

            {/* Version picker sheet */}
            {versionApp && (
              <div className="absolute inset-0 bg-black/70 flex items-end p-3">
                <div className="w-full bg-[#1C1C1E] rounded-2xl border border-white/15 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold truncate">{versionApp.name}</h4>
                    <button
                      type="button"
                      onClick={() => setVersionApp(null)}
                      className="text-xs text-[#94A3B8] hover:text-white cursor-pointer"
                    >
                      Закрыть
                    </button>
                  </div>
                  <div className="divide-y divide-white/10">
                    {versionApp.versions.map((vid) => (
                      <div key={vid} className="py-2 flex items-center justify-between">
                        <span className="text-xs font-mono">{vid}</span>
                        <button
                          type="button"
                          onClick={() => simulatePurchaseDownload(versionApp, vid)}
                          className="px-3 py-1 text-[11px] font-semibold bg-[#0A84FF] text-white rounded-lg cursor-pointer"
                        >
                          Скачать
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 4-tab bottom bar matching RootTabView.swift */}
            <nav className="grid grid-cols-4 border-t border-white/10 bg-[#1C1C1E]/95 px-1 pt-2 pb-4 text-[10px] font-medium">
              {([
                { id: 'purchases', label: 'Покупки', icon: ShoppingBag },
                { id: 'store', label: 'Магазин', icon: LayoutGrid },
                { id: 'account', label: 'Аккаунт', icon: UserCircle2 },
                { id: 'files', label: 'Файлы IPA', icon: Archive },
              ] as const).map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex flex-col items-center gap-1 py-1 cursor-pointer ${
                      active ? 'text-[#0A84FF]' : 'text-[#94A3B8]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="whitespace-nowrap">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </div>

      {/* Right column: bridge call log */}
      <div className="xl:col-span-7 space-y-6">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-3">
          <h2 className="text-lg font-bold text-[#0F172A]">Превью 4-вкладочного iOS-приложения</h2>
          <p className="text-sm leading-relaxed text-[#475569]">
            Экран точно отражает новые SwiftUI-вкладки: <strong>«Покупки»</strong> (с фильтром «Удалённые» и выбором старых версий), <strong>«Магазин»</strong> (<span className="font-mono text-[13px] text-[#0F172A]">index.v2.zip</span>), <strong>«Аккаунт»</strong> (видимые подписи Dark Mode, переключатель пароля и 2FA) и <strong>«Файлы IPA»</strong> (инспекция и очистка через <span className="font-mono text-[13px] text-[#0F172A]">applekit/ipa</span>).
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center gap-2">
            <SquareTerminal className="w-4 h-4 text-[#0066CC]" />
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Лог вызовов libappleseum.a (демо)
            </h3>
          </div>
          <div className="bg-[#0B1220] text-[#E2E8F0] font-mono text-xs divide-y divide-white/5 max-h-[340px] overflow-y-auto">
            {logs.map((line, i) => (
              <div key={i} className="px-5 py-2.5 leading-relaxed">
                {line}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
