import { Download, FileCode2, ShieldCheck, Smartphone } from 'lucide-react';
import {
  CORE_PRINCIPLES,
  ENGINEERING_NOTES,
  PORT_MAPPING,
} from '../data/architectureMap';
import { AppIconMark } from './AppIconMark';

interface OverviewSectionProps {
  fileCount: number;
  totalLines: number;
  onDownloadZip: () => void;
  onOpenFile: (path: string) => void;
  onOpenSimulator: () => void;
}

export function OverviewSection({
  fileCount,
  totalLines,
  onDownloadZip,
  onOpenFile,
  onOpenSimulator,
}: OverviewSectionProps) {
  return (
    <div className="space-y-12">
      {/* Hero */}
      <section className="bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-8 lg:p-10">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
          <div className="max-w-2xl space-y-4">
            <div className="flex items-center gap-4">
              <AppIconMark size={52} />
              <div>
                <p className="text-xs font-medium text-[#475569] tabular-nums">
                  Go 1.27 (applekit c-archive) · Swift 5 · SwiftUI · Без локального сервера
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] mt-0.5">
                  Appleseum iOS: настоящий движок v1.2.1
                </h1>
              </div>
            </div>

            <p className="text-[15px] leading-relaxed text-[#475569]">
              Приложение встраивает неизменённый Go-движок{' '}
              <span className="font-mono text-[13px] text-[#0F172A]">applekit</span> и{' '}
              <span className="font-mono text-[13px] text-[#0F172A]">applekit/ipa</span> из{' '}
              <span className="font-mono text-[13px] text-[#0F172A]">hyperion-cs/appleseum</span>{' '}
              (тег <span className="font-mono text-[13px] text-[#0F172A]">appleseum-v1.2.1</span>) через{' '}
              <span className="font-mono text-[13px] text-[#0F172A]">libappleseum.a</span>: реальный вход SRP-6a + 2FA, вся история покупок с удалёнными приложениями (<span className="font-mono text-[13px] text-[#0F172A]">ph2.itunes.apple.com</span>), каталог <span className="font-mono text-[13px] text-[#0F172A]">index.v2.zip</span> и настоящая инспекция/очистка <span className="font-mono text-[13px] text-[#0F172A]">.ipa</span>.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onDownloadZip}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0066CC] hover:bg-[#0052A3] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Скачать проект (.zip)</span>
              </button>
              <button
                type="button"
                onClick={onOpenSimulator}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>Открыть симулятор iOS</span>
              </button>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-x-8 gap-y-5 lg:border-l lg:border-[#E2E8F0] lg:pl-8 shrink-0">
            <div>
              <dt className="text-xs text-[#64748B]">Файлов в проекте</dt>
              <dd className="text-2xl font-bold text-[#0F172A] tabular-nums mt-0.5">{fileCount}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Строк кода</dt>
              <dd className="text-2xl font-bold text-[#0F172A] tabular-nums mt-0.5">{totalLines}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Вкладки iOS</dt>
              <dd className="text-sm font-semibold text-[#0F172A] mt-1">Покупки · Магазин · Аккаунт · IPA</dd>
            </div>
            <div>
              <dt className="text-xs text-[#64748B]">Ядро авторизации и IPA</dt>
              <dd className="text-sm font-semibold text-[#0F172A] mt-1 font-mono">libappleseum.a</dd>
            </div>
          </dl>
        </div>

        <div className="mt-8 pt-6 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#0066CC] shrink-0 mt-0.5" />
          <p className="text-xs sm:text-[13px] leading-relaxed text-[#475569]">
            <strong className="font-semibold text-[#0F172A]">Сборка 2706 — синтез FairPlay SINF («Для аккаунта»), Переносимый формат и DRM-ключ:</strong> теперь в листе «Экспорт .ipa» можно вшить <span className="font-mono text-[12px]">SC_Info/*.sinf</span> из <span className="font-mono text-[12px]">AppleseumManifest.json</span> под свой Apple Account или чужой Base64 DRM-ключ (<span className="font-mono text-[12px]">SynthesizeSinfsFromManifest</span> + <span className="font-mono text-[12px]">OpenSinfOverlay</span>), а также конвертировать покупки в переносимые <span className="font-mono text-[12px]">.ipa</span>.
          </p>
        </div>
      </section>

      {/* Core principles */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Что теперь портировано 1-в-1
          </h2>
          <span className="text-xs text-[#64748B] whitespace-nowrap">Версия сборки 2706</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {CORE_PRINCIPLES.map((item) => (
            <div
              key={item.index}
              className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-2"
            >
              <div className="text-xs font-mono text-[#0066CC] tabular-nums">{item.index}.</div>
              <h3 className="text-base font-semibold text-[#0F172A]">{item.title}</h3>
              <p className="text-sm leading-relaxed text-[#475569]">{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Mapping table */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Архитектура моста Go → Swift 5
          </h2>
          <span className="text-xs text-[#64748B] whitespace-nowrap">Нажмите на файл для просмотра кода</span>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#475569]">
                  <th className="py-3 px-5 whitespace-nowrap">Подсистема</th>
                  <th className="py-3 px-5 whitespace-nowrap">Оригинальный модуль</th>
                  <th className="py-3 px-5 whitespace-nowrap">Интеграция iOS</th>
                  <th className="py-3 px-5 whitespace-nowrap">Статус</th>
                  <th className="py-3 px-5 whitespace-nowrap text-right">Файл</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {PORT_MAPPING.map((row) => (
                  <tr key={row.component} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3.5 px-5 font-medium text-[#0F172A] whitespace-nowrap">
                      {row.component}
                    </td>
                    <td className="py-3.5 px-5 text-[#475569] font-mono text-xs">
                      {row.originalLogic}
                    </td>
                    <td className="py-3.5 px-5 text-[#0F172A] text-[13px]">
                      {row.swiftNative}
                    </td>
                    <td className="py-3.5 px-5 text-[#475569] text-[13px] whitespace-nowrap">
                      {row.statusLabel}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenFile(row.targetFile)}
                        className="inline-flex items-center gap-1.5 text-xs font-mono text-[#0066CC] hover:text-[#004A99] hover:underline cursor-pointer"
                      >
                        <FileCode2 className="w-3.5 h-3.5" />
                        <span>{row.targetFile.split('/').pop()}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* GitHub Actions auto-build IPA */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Автосборка libappleseum.a и IPA в GitHub Actions
          </h2>
          <button
            type="button"
            onClick={() => onOpenFile('.github/workflows/build-ipa.yml')}
            className="text-xs font-mono text-[#0066CC] hover:text-[#004A99] hover:underline whitespace-nowrap cursor-pointer"
          >
            .github/workflows/build-ipa.yml
          </button>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-3">
          <p className="text-sm leading-relaxed text-[#475569]">
            На раннере <span className="font-mono text-[13px] text-[#0F172A]">macos-latest</span> пайплайн клонирует тег <span className="font-mono text-[13px] text-[#0F172A]">appleseum-v1.2.1</span>, копирует мост <span className="font-mono text-[13px] text-[#0F172A]">ios-engine/main.go</span>, собирает <span className="font-mono text-[13px] text-[#0F172A]">libappleseum.a</span> с помощью Go 1.27 (<span className="font-mono text-[13px] text-[#0F172A]">GOOS=ios GOARCH=arm64 CGO_ENABLED=1</span>), генерирует проект через XcodeGen и выпускает готовый <span className="font-mono text-[13px] text-[#0F172A]">.ipa</span>.
          </p>
        </div>
      </section>

      {/* Engineering notes */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Технические детали порта
        </h2>
        <div className="bg-white border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
          {ENGINEERING_NOTES.map((note) => (
            <div key={note.title} className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-6">
              <div className="md:col-span-5">
                <h3 className="text-sm font-semibold text-[#0F172A]">{note.title}</h3>
                <p className="text-xs text-[#64748B] mt-1">{note.summary}</p>
              </div>
              <p className="md:col-span-7 text-sm leading-relaxed text-[#475569]">
                {note.detail}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
