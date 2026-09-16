import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Copy, Check, FileCode, FolderArchive, Chrome, CheckCircle2, ShieldCheck, RefreshCw, AlertTriangle, Info, Monitor,
} from 'lucide-react';
import JSZip from 'jszip';
import { useTheme } from '../context/ThemeContext';

/**
 * Carregadores lazy dos arquivos reais da pasta `extension/` (fonte da verdade).
 * Nada e baixado ate o usuario selecionar um arquivo ou pedir o ZIP.
 */
const TEXT_LOADERS = import.meta.glob<string>('/extension/**/*.{js,json,html,css,md}', {
  query: '?raw',
  import: 'default',
});
const BINARY_URL_LOADERS = import.meta.glob<string>('/extension/**/*.{png,svg}', {
  query: '?url',
  import: 'default',
});

const EXT_PREFIX = '/extension/';
const MAX_PREVIEW_BYTES = 200 * 1024;

const FILE_DESCRIPTIONS: Record<string, string> = {
  'manifest.json': 'Manifesto MV3',
  'background.js': 'Service worker',
  'content.js': 'Content script',
  'popup.html': 'Popup da ação',
  'popup.js': 'Lógica do popup',
  'styles.css': 'Estilos injetados',
  'dock.html': 'Side panel (dock)',
  'mediaUrlRules.js': 'Regras de URL de mídia',
  'jszip.min.js': 'Biblioteca JSZip',
  'README.md': 'Instruções',
};

const toRelative = (key: string): string => key.slice(EXT_PREFIX.length);

/** Ordena com manifest.json primeiro, arquivos da raiz antes de subpastas. */
const sortPaths = (a: string, b: string): number => {
  if (a === 'manifest.json') return -1;
  if (b === 'manifest.json') return 1;
  const depthA = a.split('/').length;
  const depthB = b.split('/').length;
  return depthA !== depthB ? depthA - depthB : a.localeCompare(b);
};

const formatBytes = (n: number): string =>
  n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(2)} MB` : `${(n / 1024).toFixed(1)} KB`;

interface LoadedFile {
  size: number;
  content: string | null; // null quando acima do limite de preview
}

interface ExtensionDownloadCenterProps {
  id?: string;
}

export const ExtensionDownloadCenter: React.FC<ExtensionDownloadCenterProps> = ({ id = 'extension' }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const textFiles = useMemo<string[]>(() => Object.keys(TEXT_LOADERS).map(toRelative).sort(sortPaths), []);
  const hasFiles = textFiles.length > 0;

  const [activePath, setActivePath] = useState<string>(textFiles[0] ?? '');
  const [loaded, setLoaded] = useState<Record<string, LoadedFile>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [isGeneratingZip, setIsGeneratingZip] = useState<boolean>(false);
  const [zipSuccess, setZipSuccess] = useState<boolean>(false);
  const [zipError, setZipError] = useState<string | null>(null);

  const activeFile: LoadedFile | undefined = loaded[activePath];

  const loadText = useCallback(async (relPath: string): Promise<string> => {
    const loader = TEXT_LOADERS[EXT_PREFIX + relPath];
    if (!loader) throw new Error(`Arquivo não encontrado: ${relPath}`);
    return loader();
  }, []);

  // Carrega o conteudo do arquivo selecionado sob demanda.
  useEffect(() => {
    if (!activePath || loaded[activePath]) return;
    let cancelled = false;
    setLoadError(null);
    loadText(activePath)
      .then((text) => {
        if (cancelled) return;
        const size = new Blob([text]).size;
        setLoaded((prev) => ({
          ...prev,
          [activePath]: { size, content: size > MAX_PREVIEW_BYTES ? null : text },
        }));
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [activePath, loaded, loadText]);

  const handleCopyCode = () => {
    if (!activeFile?.content) return;
    navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Monta o ZIP a partir dos arquivos reais de extension/ (carregados apenas agora).
  const handleDownloadZip = async () => {
    setIsGeneratingZip(true);
    setZipError(null);
    try {
      const zip = new JSZip();
      let version = '';

      await Promise.all(
        Object.entries(TEXT_LOADERS).map(async ([key, loader]) => {
          const rel = toRelative(key);
          const text = await loader();
          if (rel === 'manifest.json') {
            try {
              version = String(JSON.parse(text).version ?? '');
            } catch {
              // manifest invalido: segue sem versao no nome do arquivo
            }
          }
          zip.file(rel, text);
        }),
      );

      await Promise.all(
        Object.entries(BINARY_URL_LOADERS).map(async ([key, loader]) => {
          const url = await loader();
          const res = await fetch(url);
          if (!res.ok) throw new Error(`Falha ao baixar ${toRelative(key)} (HTTP ${res.status})`);
          zip.file(toRelative(key), await res.arrayBuffer());
        }),
      );

      if (!zip.file('manifest.json')) {
        throw new Error('manifest.json ausente em extension/. Rode "npm run build:extension".');
      }

      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
      const href = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = href;
      a.download = `nexus_extractor_pro_extension${version ? `_v${version}` : ''}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(href), 10000);

      setZipSuccess(true);
      setTimeout(() => setZipSuccess(false), 3500);
    } catch (err) {
      console.error('Falha ao gerar ZIP da extensão:', err);
      setZipError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsGeneratingZip(false);
    }
  };

  return (
    <section id={id} className={`py-24 border-b transition-colors duration-300 ${
      isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-200'
    }`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono font-medium mb-6 ${
            isDark ? 'bg-neutral-900 border-neutral-800 text-neutral-300' : 'bg-neutral-50 border-neutral-200 text-neutral-600'
          }`}>
            <Chrome className="w-3.5 h-3.5" />
            <span>Extensão para Chrome, Edge e Brave</span>
          </div>
          <h2 className={`font-display text-4xl sm:text-5xl font-bold tracking-tight mb-6 ${
            isDark ? 'text-neutral-50' : 'text-neutral-900'
          }`}>
            Instalar a extensão
          </h2>
          <p className={`text-lg leading-relaxed ${
            isDark ? 'text-neutral-400' : 'text-neutral-600'
          }`}>
            Baixe o pacote, carregue no seu navegador em quatro passos e o painel Nexus já aparece sobre qualquer página.
          </p>

          <div className="mt-8 mx-auto max-w-xl space-y-3 text-left">
            <div className={`flex items-start gap-2 text-xs leading-relaxed px-4 py-3 rounded-lg border ${
              isDark ? 'bg-amber-950/30 border-amber-900/50 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}>
              <Monitor className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Funciona somente no computador (Chrome, Edge ou Brave). Não existe versão para celular.</span>
            </div>
            <div className={`flex items-start gap-2 text-xs leading-relaxed px-4 py-3 rounded-lg border ${
              isDark ? 'bg-amber-950/30 border-amber-900/50 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}>
              <RefreshCw className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Depois de instalar, recarregue as abas que já estavam abertas antes — elas não recebem a extensão automaticamente.</span>
            </div>
            <div className={`flex items-start gap-2 text-xs leading-relaxed px-4 py-3 rounded-lg border ${
              isDark ? 'bg-neutral-900 border-neutral-800 text-neutral-400' : 'bg-neutral-50 border-neutral-200 text-neutral-600'
            }`}>
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                O ZIP é montado a partir da pasta <code className="font-mono">extension/</code> incluída neste site e reflete
                o último <code className="font-mono">npm run build:extension</code> executado antes do build. Alterações
                posteriores no código da extensão só aparecem após um novo build.
              </span>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
            <button
              onClick={handleDownloadZip}
              disabled={isGeneratingZip || !hasFiles}
              className={`px-6 py-3.5 rounded-xl font-medium text-sm sm:text-base flex items-center gap-2.5 transition-all active:scale-95 disabled:opacity-60 ${
                isDark
                  ? 'bg-white text-neutral-950 hover:bg-neutral-200'
                  : 'bg-neutral-950 text-white hover:bg-neutral-800'
              }`}
            >
              {isGeneratingZip ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  Empacotando (.ZIP)...
                </>
              ) : zipSuccess ? (
                <>
                  <CheckCircle2 className="w-5 h-5 font-bold" />
                  Extensão Baixada!
                </>
              ) : (
                <>
                  <FolderArchive className="w-5 h-5" />
                  Baixar Extensão Completa
                </>
              )}
            </button>
          </div>

          {zipError && (
            <p className="mt-4 flex items-center justify-center gap-2 text-sm text-red-500">
              <AlertTriangle className="w-4 h-4" />
              <span>Não foi possível gerar o ZIP: {zipError}</span>
            </p>
          )}
          {!hasFiles && (
            <p className={`mt-4 text-sm ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
              Nenhum arquivo encontrado em extension/. Rode "npm run build:extension" e gere o site novamente.
            </p>
          )}
        </div>

        {/* Guia de instalação em 4 passos */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 mb-16">
          {[
            { n: 1, title: 'Baixar o arquivo', text: 'Clique no botão abaixo e descompacte o ZIP em qualquer pasta do seu computador.' },
            { n: 2, title: 'Abrir extensões', text: 'No navegador, acesse chrome://extensions (ou edge://extensions).' },
            { n: 3, title: 'Ativar o Modo do desenvolvedor', text: 'Ligue essa opção no canto da página de extensões.' },
            { n: 4, title: 'Carregar sem compactação', text: 'Escolha a pasta que você descompactou, a mesma que contém o manifest.json.' },
          ].map((step) => (
            <div key={step.n} className={`p-8 rounded-2xl border transition-colors ${
              isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
            }`}>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-lg mb-6 border ${
                isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-400' : 'bg-white border-neutral-200 text-neutral-600'
              }`}>
                {step.n}
              </div>
              <h3 className={`font-bold text-lg mb-3 ${isDark ? 'text-neutral-200' : 'text-neutral-800'}`}>
                {step.title}
              </h3>
              <p className={`text-sm leading-relaxed ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                {step.text}
              </p>
            </div>
          ))}
        </div>

        {/* Code Inspector (arquivos reais de extension/) */}
        {hasFiles && (
          <div className={`rounded-xl border overflow-hidden shadow-sm transition-colors ${
            isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-200'
          }`}>
            <div className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3 select-none ${
              isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
            }`}>
              <div className="flex items-center gap-2 overflow-x-auto py-1">
                {textFiles.map((file) => (
                  <button
                    key={file}
                    onClick={() => setActivePath(file)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium flex items-center gap-2 transition-all shrink-0 ${
                      activePath === file
                        ? isDark
                          ? 'bg-neutral-800 text-white'
                          : 'bg-neutral-200 text-neutral-900'
                        : isDark
                          ? 'text-neutral-500 hover:text-neutral-300 hover:bg-neutral-800/50'
                          : 'text-neutral-500 hover:text-neutral-700 hover:bg-neutral-100'
                    }`}
                  >
                    <FileCode className="w-3.5 h-3.5" />
                    <span>{file}</span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <span className={`text-[12px] hidden sm:inline ${isDark ? 'text-neutral-500' : 'text-neutral-400'}`}>
                  {FILE_DESCRIPTIONS[activePath] ?? ''}
                  {activeFile ? ` · ${formatBytes(activeFile.size)}` : ''}
                </span>
                <button
                  onClick={handleCopyCode}
                  disabled={!activeFile?.content}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 border transition-all disabled:opacity-50 ${
                    isDark
                      ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:bg-neutral-700'
                      : 'bg-white border-neutral-300 text-neutral-700 hover:bg-neutral-50'
                  }`}
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-label={`Código de ${activePath}`}
              className={`p-4 sm:p-6 overflow-x-auto max-h-[460px] font-mono text-xs leading-relaxed ${
                isDark ? 'bg-neutral-950 text-neutral-300' : 'bg-neutral-50 text-neutral-600'
              }`}
            >
              {loadError ? (
                <p className="text-red-500">Erro ao carregar arquivo: {loadError}</p>
              ) : !activeFile ? (
                <p className={isDark ? 'text-neutral-500' : 'text-neutral-400'}>Carregando {activePath}...</p>
              ) : activeFile.content === null ? (
                <p className={isDark ? 'text-neutral-400' : 'text-neutral-500'}>
                  {activePath} tem {formatBytes(activeFile.size)} (acima de {formatBytes(MAX_PREVIEW_BYTES)}); a
                  visualização foi omitida. O arquivo está incluído no ZIP.
                </p>
              ) : (
                <pre className="whitespace-pre">
                  <code>{activeFile.content}</code>
                </pre>
              )}
            </div>

            <div className={`px-6 py-3 border-t flex items-center justify-between text-xs ${
              isDark ? 'bg-neutral-900 border-neutral-800 text-neutral-400' : 'bg-white border-neutral-200 text-neutral-500'
            }`}>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" />
                <span>Arquivos lidos diretamente de extension/ ({textFiles.length} arquivos de texto).</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
