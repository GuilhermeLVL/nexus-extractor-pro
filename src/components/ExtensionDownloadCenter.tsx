import React, { useState } from 'react';
import { EXTENSION_FILES, ExtensionFileItem } from '../data/extensionCode';
import { 
  Download, Copy, Check, FileCode, FolderArchive, Terminal, 
  Chrome, CheckCircle2, ArrowRight, ShieldCheck, Sparkles, RefreshCw
} from 'lucide-react';
import JSZip from 'jszip';
import { useTheme } from '../context/ThemeContext';

interface ExtensionDownloadCenterProps {
  id?: string;
}

export const ExtensionDownloadCenter: React.FC<ExtensionDownloadCenterProps> = ({ id = 'extension' }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [activeFileIndex, setActiveFileIndex] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const [isGeneratingZip, setIsGeneratingZip] = useState<boolean>(false);
  const [zipSuccess, setZipSuccess] = useState<boolean>(false);

  const activeFile: ExtensionFileItem = EXTENSION_FILES[activeFileIndex];

  const handleCopyCode = () => {
    navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Generate real unpacked extension ZIP
  const handleDownloadZip = async () => {
    setIsGeneratingZip(true);
    try {
      const zip = new JSZip();

      // Add all extension source files
      EXTENSION_FILES.forEach((f) => {
        zip.file(f.filename, f.content);
      });

      // Add icons placeholder svg and readme
      const readmeContent = `# Nexus Extractor Pro — Extensão Chrome / Edge (Manifest V3)
Versão: 6.5.0

## Como Instalar no Navegador em 3 Passos:
1. Descompacte este arquivo ZIP em uma pasta do seu computador.
2. Abra seu navegador (Chrome, Edge, Brave ou Opera) e digite na barra de endereços:
   chrome://extensions
3. Ative a chave no canto superior direito: "Modo do desenvolvedor" (Developer Mode).
4. Clique no botão "Carregar sem compactação" (Load unpacked) e selecione esta pasta.
5. Pronto! O ícone do Nexus Extractor Pro aparecerá na sua barra de extensões.

## Atalhos:
- Clique no ícone da extensão ou pressione Alt + X em qualquer página para abrir/fechar o dock flutuante.
- Suporta: Galeria, Feed (TikTok Snap), Deep Miner, Espiar (Track Origin), e download em lote.
`;
      zip.file('README.md', readmeContent);

      // Create an icons folder with a simple SVG icon
      const iconFolder = zip.folder('icons') || zip;
      const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#00d2ff"/>
      <stop offset="100%" stop-color="#0077ff"/>
    </linearGradient>
  </defs>
  <rect width="128" height="128" rx="28" fill="#0f121a"/>
  <circle cx="64" cy="64" r="46" fill="url(#g)" opacity="0.2"/>
  <path d="M40 48L64 34L88 48V80L64 94L40 80Z" fill="url(#g)"/>
  <circle cx="64" cy="64" r="12" fill="#ffffff"/>
</svg>`;
      iconFolder.file('icon16.svg', iconSvg);
      iconFolder.file('icon48.svg', iconSvg);
      iconFolder.file('icon128.svg', iconSvg);

      const blob = await zip.generateAsync({ type: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `nexus_extractor_pro_extension_v6.5.zip`;
      a.click();

      setZipSuccess(true);
      setTimeout(() => setZipSuccess(false), 3500);
    } catch (err) {
      console.error('Falha ao gerar ZIP da extensão:', err);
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
            <span>Extensão Manifest V3</span>
          </div>
          <h2 className={`font-display text-4xl sm:text-5xl font-bold tracking-tight mb-6 ${
            isDark ? 'text-neutral-50' : 'text-neutral-900'
          }`}>
            Instalação Direta
          </h2>
          <p className={`text-lg leading-relaxed ${
            isDark ? 'text-neutral-400' : 'text-neutral-600'
          }`}>
            Baixe o pacote empacotado da extensão, carregue no seu navegador e use com atalho global, sem bloqueio de CORS.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <button
              onClick={handleDownloadZip}
              disabled={isGeneratingZip}
              className={`px-6 py-3.5 rounded-xl font-medium text-sm sm:text-base flex items-center gap-2.5 transition-all active:scale-95 ${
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
        </div>

        {/* 3-Step Visual Installation Guide */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-16">
          <div className={`p-8 rounded-2xl border transition-colors ${
            isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
          }`}>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-lg mb-6 border ${
              isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-400' : 'bg-white border-neutral-200 text-neutral-600'
            }`}>
              1
            </div>
            <h3 className={`font-bold text-lg mb-3 ${isDark ? 'text-neutral-200' : 'text-neutral-800'}`}>
              Descompacte o ZIP
            </h3>
            <p className={`text-sm leading-relaxed ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
              Extraia a pasta em qualquer diretório do seu PC.
            </p>
          </div>

          <div className={`p-8 rounded-2xl border transition-colors ${
            isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
          }`}>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-lg mb-6 border ${
              isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-400' : 'bg-white border-neutral-200 text-neutral-600'
            }`}>
              2
            </div>
            <h3 className={`font-bold text-lg mb-3 ${isDark ? 'text-neutral-200' : 'text-neutral-800'}`}>
              Abra Extensões
            </h3>
            <p className={`text-sm leading-relaxed ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
              No Chrome/Edge, acesse extensões e ative o "Modo de desenvolvedor".
            </p>
          </div>

          <div className={`p-8 rounded-2xl border transition-colors ${
            isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
          }`}>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-lg mb-6 border ${
              isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-400' : 'bg-white border-neutral-200 text-neutral-600'
            }`}>
              3
            </div>
            <h3 className={`font-bold text-lg mb-3 ${isDark ? 'text-neutral-200' : 'text-neutral-800'}`}>
              Carregar Sem Compactação
            </h3>
            <p className={`text-sm leading-relaxed ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
              Aponte para a pasta descompactada e a ferramenta já está ativa.
            </p>
          </div>
        </div>

        {/* Interactive Code & Architecture Inspector */}
        <div className={`rounded-xl border overflow-hidden shadow-sm transition-colors ${
          isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-200'
        }`}>
          {/* File Selector Tabs Header */}
          <div className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3 select-none ${
            isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
          }`}>
            <div className="flex items-center gap-2 overflow-x-auto py-1">
              {EXTENSION_FILES.map((file, idx) => (
                <button
                  key={file.filename}
                  onClick={() => setActiveFileIndex(idx)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium flex items-center gap-2 transition-all shrink-0 ${
                    activeFileIndex === idx
                      ? isDark 
                        ? 'bg-neutral-800 text-white' 
                        : 'bg-neutral-200 text-neutral-900'
                      : isDark 
                        ? 'text-neutral-500 hover:text-neutral-300 hover:bg-neutral-800/50' 
                        : 'text-neutral-500 hover:text-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  <FileCode className="w-3.5 h-3.5" />
                  <span>{file.filename}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className={`text-[11px] hidden sm:inline ${
                isDark ? 'text-neutral-500' : 'text-neutral-400'
              }`}>
                {activeFile.description}
              </span>
              <button
                onClick={handleCopyCode}
                className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 border transition-all ${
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

          {/* Code Viewer */}
          <div className={`p-4 sm:p-6 overflow-x-auto max-h-[460px] font-mono text-xs leading-relaxed ${
            isDark ? 'bg-neutral-950 text-neutral-300' : 'bg-neutral-50 text-neutral-600'
          }`}>
            <pre className="whitespace-pre">
              <code>{activeFile.content}</code>
            </pre>
          </div>

          {/* Footer note */}
          <div className={`px-6 py-3 border-t flex items-center justify-between text-xs ${
            isDark ? 'bg-neutral-900 border-neutral-800 text-neutral-400' : 'bg-white border-neutral-200 text-neutral-500'
          }`}>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              <span>Manifest V3 verificado.</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
