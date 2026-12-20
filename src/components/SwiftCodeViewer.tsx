import { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, Folder, FolderOpen } from 'lucide-react';
import { PROJECT_FOLDER_ORDER, type SwiftProjectFile } from '../data/swiftProjectFiles';
import { downloadTextFile } from '../utils/zipBuilder';

interface SwiftCodeViewerProps {
  files: SwiftProjectFile[];
  selectedPath: string;
  onSelectPath: (path: string) => void;
  onNotify: (message: string) => void;
}

const SWIFT_KEYWORDS = new Set([
  'import', 'struct', 'class', 'actor', 'enum', 'func', 'var', 'let', 'return',
  'guard', 'else', 'if', 'switch', 'case', 'default', 'for', 'in', 'while',
  'do', 'try', 'catch', 'throw', 'throws', 'async', 'await', 'private', 'public',
  'internal', 'static', 'final', 'lazy', 'weak', 'self', 'Self', 'nil', 'true',
  'false', 'some', 'where', 'defer', 'break', 'continue', 'init',
]);

const GO_KEYWORDS = new Set([
  'package', 'import', 'type', 'struct', 'func', 'var', 'const', 'return',
  'if', 'else', 'switch', 'case', 'default', 'for', 'range', 'defer', 'go',
  'nil', 'true', 'false', 'error', 'any', 'string', 'int', 'int64', 'uint64',
  'bool', 'byte', 'make', 'len', 'append', 'break', 'continue',
]);

function renderHighlightedLine(line: string, language: SwiftProjectFile['language']) {
  const trimmed = line.trimStart();

  if (
    (language === 'swift' || language === 'go' || language === 'c') &&
    (trimmed.startsWith('//') || trimmed.startsWith('///') || trimmed.startsWith('/*') || trimmed.startsWith('*'))
  ) {
    return <span className="text-[#64748B] italic">{line}</span>;
  }

  if (language === 'c' && trimmed.startsWith('#')) {
    return <span className="text-[#FDE68A]">{line}</span>;
  }

  if (language === 'xml') {
    const parts = line.split(/(<[^>]+>)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('<') && part.endsWith('>')) {
        return <span key={idx} className="text-[#7DD3FC]">{part}</span>;
      }
      return <span key={idx} className="text-[#E2E8F0]">{part}</span>;
    });
  }

  if (language === 'yaml' && trimmed.startsWith('#')) {
    return <span className="text-[#64748B] italic">{line}</span>;
  }

  if (language === 'swift') {
    const tokens = line.split(/("[^"]*"|\b[A-Za-z_][A-Za-z0-9_]*\b|@[A-Za-z_]+)/g);
    return tokens.map((token, idx) => {
      if (!token) return null;
      if (token.startsWith('"') && token.endsWith('"')) {
        return <span key={idx} className="text-[#86EFAC]">{token}</span>;
      }
      if (token.startsWith('@')) {
        return <span key={idx} className="text-[#FDE68A]">{token}</span>;
      }
      if (SWIFT_KEYWORDS.has(token)) {
        return <span key={idx} className="text-[#93C5FD] font-medium">{token}</span>;
      }
      return <span key={idx} className="text-[#E2E8F0]">{token}</span>;
    });
  }

  if (language === 'go') {
    const tokens = line.split(/("[^"]*"|`[^`]*`|\b[A-Za-z_][A-Za-z0-9_]*\b)/g);
    return tokens.map((token, idx) => {
      if (!token) return null;
      if ((token.startsWith('"') && token.endsWith('"')) || (token.startsWith('`') && token.endsWith('`'))) {
        return <span key={idx} className="text-[#86EFAC]">{token}</span>;
      }
      if (GO_KEYWORDS.has(token)) {
        return <span key={idx} className="text-[#93C5FD] font-medium">{token}</span>;
      }
      return <span key={idx} className="text-[#E2E8F0]">{token}</span>;
    });
  }

  return <span className="text-[#E2E8F0]">{line}</span>;
}

export function SwiftCodeViewer({
  files,
  selectedPath,
  onSelectPath,
  onNotify,
}: SwiftCodeViewerProps) {
  const [copied, setCopied] = useState(false);
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});

  const activeFile = useMemo(
    () => files.find((f) => f.path === selectedPath) ?? files[0],
    [files, selectedPath]
  );

  const grouped = useMemo(() => {
    const map = new Map<string, SwiftProjectFile[]>();
    for (const folder of PROJECT_FOLDER_ORDER) {
      map.set(folder, []);
    }
    for (const file of files) {
      const list = map.get(file.folder) ?? [];
      list.push(file);
      map.set(file.folder, list);
    }
    return Array.from(map.entries()).filter(([, list]) => list.length > 0);
  }, [files]);

  const lines = useMemo(() => activeFile.content.split('\n'), [activeFile]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      onNotify(`Скопирован файл ${activeFile.name}`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Не удалось скопировать в буфер обмена');
    }
  };

  const handleDownloadFile = () => {
    downloadTextFile(activeFile.content, activeFile.name);
    onNotify(`Скачан файл ${activeFile.name}`);
  };

  const toggleFolder = (folder: string) => {
    setCollapsedFolders((prev) => ({ ...prev, [folder]: !prev[folder] }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">Исходники нативного проекта iOS</h2>
          <p className="text-sm text-[#475569] mt-0.5">
            {files.length} файлов · Go 1.27 (applekit c-archive) + Swift 5 / SwiftUI · сборка через XcodeGen
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 border border-[#E2E8F0] rounded-2xl overflow-hidden bg-white">
        {/* File tree sidebar */}
        <aside className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] bg-[#F8FAFC] max-h-[340px] lg:max-h-[700px] overflow-y-auto p-3">
          {grouped.map(([folder, folderFiles]) => {
            const isCollapsed = !!collapsedFolders[folder];
            return (
              <div key={folder} className="mb-2">
                <button
                  type="button"
                  onClick={() => toggleFolder(folder)}
                  className="w-full flex items-center gap-2 px-2 py-1.5 text-xs font-semibold text-[#475569] hover:text-[#0F172A] rounded-md transition-colors cursor-pointer"
                >
                  {isCollapsed ? (
                    <Folder className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <FolderOpen className="w-3.5 h-3.5 shrink-0 text-[#0066CC]" />
                  )}
                  <span className="truncate">{folder}</span>
                </button>
                {!isCollapsed && (
                  <div className="mt-0.5 space-y-0.5 pl-3">
                    {folderFiles.map((file) => {
                      const active = file.path === activeFile.path;
                      return (
                        <button
                          key={file.path}
                          type="button"
                          onClick={() => onSelectPath(file.path)}
                          className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-left text-xs rounded-md transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0066CC] text-white font-medium'
                              : 'text-[#334155] hover:bg-[#E2E8F0]/70'
                          }`}
                        >
                          <FileCode2 className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : 'text-[#64748B]'}`} />
                          <span className="truncate font-mono">{file.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </aside>

        {/* Code pane */}
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col min-w-0">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-mono text-[#0F172A] font-medium truncate">
                <span className="truncate">{activeFile.path}</span>
                <span className="text-[#94A3B8]">·</span>
                <span className="text-[#64748B] tabular-nums shrink-0">{lines.length} строк</span>
              </div>
              <p className="text-xs text-[#64748B] mt-0.5 truncate">{activeFile.summary}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Скопировано' : 'Копировать'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadFile}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0066CC] border border-[#CBD5E1] hover:border-[#0066CC] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Скачать файл</span>
              </button>
            </div>
          </div>

          <div className="bg-[#0B1220] text-[#E2E8F0] overflow-auto max-h-[620px] code-scroll">
            <table className="w-full border-collapse font-mono text-[12.5px] leading-[1.6]">
              <tbody>
                {lines.map((line, idx) => (
                  <tr key={idx} className="hover:bg-white/[0.03]">
                    <td className="select-none text-right pr-4 pl-4 py-0 text-[#475569] tabular-nums align-top w-12">
                      {idx + 1}
                    </td>
                    <td className="pr-5 py-0 whitespace-pre align-top">
                      {renderHighlightedLine(line || ' ', activeFile.language)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
