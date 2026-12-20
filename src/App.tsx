import { useMemo, useState } from 'react';
import { CheckCircle2, Download } from 'lucide-react';
import { IOSSimulator } from './components/IOSSimulator';
import { OverviewSection } from './components/OverviewSection';
import { SwiftCodeViewer } from './components/SwiftCodeViewer';
import { ALL_SWIFT_PROJECT_FILES } from './data/swiftProjectFiles';
import { buildZipBlob, triggerDownloadBlob } from './utils/zipBuilder';

type WorkspaceTab = 'overview' | 'code' | 'simulator';

const NAV_ITEMS: { id: WorkspaceTab; label: string }[] = [
  { id: 'overview', label: 'Обзор порта' },
  { id: 'code', label: 'Исходники Swift' },
  { id: 'simulator', label: 'Симулятор iOS' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [selectedFilePath, setSelectedFilePath] = useState<string>(
    'Appleseum/Bridge/AppleseumCoreBridge.swift'
  );
  const [toast, setToast] = useState<string | null>(null);

  const totalLines = useMemo(
    () =>
      ALL_SWIFT_PROJECT_FILES.reduce(
        (sum, file) => sum + file.content.split('\n').length,
        0
      ),
    []
  );

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 2800);
  };

  const handleDownloadZip = () => {
    const blob = buildZipBlob(
      ALL_SWIFT_PROJECT_FILES.map((file) => ({
        path:
          file.path.startsWith('.github/') || file.path.startsWith('ios-engine/')
            ? file.path
            : `ios/${file.path}`,
        content: file.content,
      })),
      'Appleseum-iOS-v1.2.1'
    );
    triggerDownloadBlob(blob, 'Appleseum-iOS-v1.2.1.zip');
    notify(`Архив Appleseum-iOS-v1.2.1.zip (${ALL_SWIFT_PROJECT_FILES.length} файлов) готов`);
  };

  const handleOpenFile = (path: string) => {
    setSelectedFilePath(path);
    setActiveTab('code');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Appleseum iOS
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#0066CC] border-[#0066CC]'
                      : 'text-[#475569] border-transparent hover:text-[#0F172A]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleDownloadZip}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0066CC] hover:bg-[#0052A3] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Скачать проект .zip</span>
          </button>
        </div>

        <nav className="md:hidden border-t border-[#E2E8F0] px-4 flex items-center gap-5 overflow-x-auto text-xs font-medium">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-2.5 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#0066CC] border-[#0066CC]'
                    : 'text-[#475569] border-transparent'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {activeTab === 'overview' && (
          <OverviewSection
            fileCount={ALL_SWIFT_PROJECT_FILES.length}
            totalLines={totalLines}
            onDownloadZip={handleDownloadZip}
            onOpenFile={handleOpenFile}
            onOpenSimulator={() => setActiveTab('simulator')}
          />
        )}

        {activeTab === 'code' && (
          <SwiftCodeViewer
            files={ALL_SWIFT_PROJECT_FILES}
            selectedPath={selectedFilePath}
            onSelectPath={setSelectedFilePath}
            onNotify={notify}
          />
        )}

        {activeTab === 'simulator' && <IOSSimulator onNotify={notify} />}
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#64748B]">
          <span>
            Appleseum iOS — нативный SwiftUI-интерфейс над Go-движком hyperion-cs/appleseum v1.2.1 (libappleseum.a)
          </span>
          <a
            href="https://github.com/hyperion-cs/appleseum/releases/tag/appleseum-v1.2.1"
            target="_blank"
            rel="noreferrer"
            className="text-[#0066CC] hover:underline whitespace-nowrap"
          >
            Оригинальный проект hyperion-cs/appleseum
          </a>
        </div>
      </footer>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 bg-[#0F172A] text-white text-xs sm:text-sm font-medium rounded-xl shadow-lg border border-white/10"
        >
          <CheckCircle2 className="w-4 h-4 text-[#86EFAC] shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
