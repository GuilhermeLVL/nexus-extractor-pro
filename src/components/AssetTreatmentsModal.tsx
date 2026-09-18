import React, { useState, useEffect } from 'react';
import { MediaItem } from '../types';
import {
  X, Download, Package, Moon, AlertCircle, Info, CheckCircle2
} from 'lucide-react';
import JSZip from 'jszip';
import {
  invertLogoToWhite,
  generateFaviconPack,
  detectResolutionTier,
  detectAspectCategory
} from '../utils/forensicsAndProcessing';
import { useModalDialog } from '../hooks/useModalDialog';

interface AssetTreatmentsModalProps {
  item: MediaItem;
  isOpen: boolean;
  onClose: () => void;
}

// Remover fundo saiu daqui: agora vive no UnifiedEditorModal, junto com ajustar, cortar e pintar
// (openspec/changes/unified-media-editor-phase1). Este modal ficou só com ícones/favicon/logo/info.
export const AssetTreatmentsModal: React.FC<AssetTreatmentsModalProps> = ({
  item,
  isOpen,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'favicon' | 'darkmode' | 'inspector'>('favicon');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processedInvertUrl, setProcessedInvertUrl] = useState<string | null>(null);
  const [faviconList, setFaviconList] = useState<{ name: string; size: number; dataUrl: string }[]>([]);
  const [copiedNotification, setCopiedNotification] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 1. Processar Inversão de Logo Dark Mode
  const handleProcessInvert = async () => {
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const whiteLogo = await invertLogoToWhite(item.src);
      setProcessedInvertUrl(whiteLogo);
    } catch {
      setErrorMsg('Não foi possível gerar o logo branco desta imagem. Tente outra imagem.');
    } finally {
      setIsProcessing(false);
    }
  };

  // 3. Processar Favicon Pack
  const handleProcessFavicons = async () => {
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const pack = await generateFaviconPack(item.src);
      setFaviconList(pack);
    } catch {
      setErrorMsg('Não foi possível gerar os ícones desta imagem. Tente outra imagem.');
    } finally {
      setIsProcessing(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (activeTab === 'darkmode' && !processedInvertUrl) {
      handleProcessInvert();
    } else if (activeTab === 'favicon' && faviconList.length === 0) {
      handleProcessFavicons();
    }
  }, [isOpen, activeTab, item.src]);

  // Download individual helper
  const triggerDownload = (dataUrl: string, fileName: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Download Favicon Zip Pack
  const handleDownloadFaviconZip = async () => {
    if (faviconList.length === 0) return;
    setIsProcessing(true);
    try {
      const zip = new JSZip();
      const folder = zip.folder('nexus_favicon_pack');
      for (const f of faviconList) {
        const base64Data = f.dataUrl.replace(/^data:image\/png;base64,/, '');
        folder?.file(f.name, base64Data, { base64: true });
      }
      const zipContent = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipContent);
      triggerDownload(url, `nexus_favicon_pack_${item.id}.zip`);
      URL.revokeObjectURL(url);
    } catch {
      setErrorMsg('Não foi possível criar o arquivo ZIP. Baixe os ícones um por um.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Escape key listener
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  const { dialogRef, onBackdropClick } = useModalDialog(isOpen);

  if (!isOpen) return null;

  const resolutionTier = detectResolutionTier(item.width, item.height);
  const aspectCategory = detectAspectCategory(item.width, item.height);
  const displayRatio = (item.width && item.height) ? (item.width / item.height).toFixed(2) : '1.00';

  return (
    <dialog
      ref={dialogRef}
      className="m-auto w-full max-w-2xl max-h-[92vh] p-4 border-0 bg-transparent backdrop:bg-black/80 backdrop:backdrop-blur-md animate-in fade-in duration-200 select-text"
      onClick={onBackdropClick(onClose)}
    >
      <div className="w-full max-h-full bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-5 py-4 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-zinc-200 to-zinc-300 flex items-center justify-center text-white shadow-lg shadow-zinc-200/20">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-white">Ícones e logo</h3>
                <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-zinc-950 text-zinc-300 border border-zinc-800/60">
                  No seu navegador
                </span>
              </div>
              <p className="text-xs text-neutral-400">A imagem é processada aqui e não é enviada para nenhum servidor.</p>
            </div>
          </div>
          <button
            aria-label="Fechar"
            title="Fechar"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-neutral-800 bg-neutral-950/60 px-4 pt-2 gap-2">
          <button
            onClick={() => setActiveTab('favicon')}
            className={`px-3 py-2 text-xs font-semibold rounded-t-lg transition-colors flex items-center gap-2 cursor-pointer border-b-2 ${
              activeTab === 'favicon'
                ? 'text-zinc-300 border-zinc-300 bg-neutral-900'
                : 'text-neutral-400 border-transparent hover:text-white hover:bg-neutral-800/40'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Ícones e favicon</span>
          </button>

          <button
            onClick={() => setActiveTab('darkmode')}
            className={`px-3 py-2 text-xs font-semibold rounded-t-lg transition-colors flex items-center gap-2 cursor-pointer border-b-2 ${
              activeTab === 'darkmode'
                ? 'text-amber-400 border-amber-400 bg-neutral-900'
                : 'text-neutral-400 border-transparent hover:text-white hover:bg-neutral-800/40'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            <span>Logo branco</span>
          </button>

          <button
            onClick={() => setActiveTab('inspector')}
            className={`px-3 py-2 text-xs font-semibold rounded-t-lg transition-colors flex items-center gap-2 cursor-pointer border-b-2 ${
              activeTab === 'inspector'
                ? 'text-emerald-400 border-emerald-400 bg-neutral-900'
                : 'text-neutral-400 border-transparent hover:text-white hover:bg-neutral-800/40'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
            <span>Informações</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto flex-1 text-neutral-300">
          {errorMsg && (
            <div className="mb-4 p-3 rounded-xl bg-zinc-950/50 border border-zinc-800/50 text-zinc-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* GERADOR DE FAVICON PACK */}
          {activeTab === 'favicon' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white">Ícones para sites e apps</h4>
                  <p className="text-xs text-neutral-400">A imagem em vários tamanhos de ícone, prontos para baixar.</p>
                </div>
                {faviconList.length > 0 && (
                  <button
                    onClick={handleDownloadFaviconZip}
                    disabled={isProcessing}
                    className="px-3 py-1.5 rounded-xl bg-zinc-200 hover:bg-zinc-300 text-neutral-950 font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-zinc-200/20 cursor-pointer transition-transform active:scale-95"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar todos (ZIP)</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {faviconList.map((fav) => (
                  <div key={fav.name} className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center gap-3">
                    <div className="w-12 h-12 rounded-lg bg-neutral-900 border border-neutral-700/60 p-1 flex items-center justify-center shrink-0">
                      <img src={fav.dataUrl} alt={fav.name} className="max-w-full max-h-full object-contain" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-white truncate">{fav.name}</div>
                      <div className="text-xs text-neutral-400 font-mono">{fav.size}x{fav.size} px</div>
                    </div>
                    <button aria-label="Baixar este tamanho"
                      onClick={() => triggerDownload(fav.dataUrl, fav.name)}
                      className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white transition-colors cursor-pointer"
                      title="Baixar este tamanho"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: LOGO BRANCO / DARK MODE READY */}
          {activeTab === 'darkmode' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-neutral-400">Original</span>
                  <div className="aspect-square w-full rounded-xl bg-neutral-950 border border-neutral-800 p-3 flex items-center justify-center overflow-hidden">
                    <img src={item.src} alt="Logo original" className="max-w-full max-h-full object-contain" />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-amber-400 flex items-center gap-1">
                    <Moon className="w-3 h-3" />
                    Logo branco
                  </span>
                  <div className="aspect-square w-full rounded-xl bg-neutral-950 border border-neutral-700 p-3 flex items-center justify-center overflow-hidden shadow-inner">
                    {processedInvertUrl ? (
                      <img src={processedInvertUrl} alt="Logo branco" className="max-w-full max-h-full object-contain" />
                    ) : (
                      <span className="text-xs text-neutral-500">Gerando o logo branco...</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between">
                <div className="text-xs text-neutral-400">
                  Útil para logos escuros que serão usados sobre fundo preto ou tema escuro.
                </div>
                {processedInvertUrl && (
                  <button
                    onClick={() => triggerDownload(processedInvertUrl, `nexus_logo_white_${item.id}.png`)}
                    className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-lg shadow-amber-500/20"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar logo branco</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: DEEP MEDIA INSPECTOR & DIAGNÓSTICO */}
          {activeTab === 'inspector' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800">
                  <div className="text-xs font-bold text-neutral-500 mb-1">Resolução</div>
                  <div className="text-base font-bold text-emerald-400">
                    {{ '4k': '4K', fhd: 'Full HD', hd: 'HD', standard: 'Padrão', icon: 'Ícone' }[resolutionTier]}
                  </div>
                  <div className="text-xs text-neutral-400 mt-1">{item.width}x{item.height} pixels</div>
                </div>

                <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800">
                  <div className="text-xs font-bold text-neutral-500 mb-1">Proporção</div>
                  <div className="text-base font-bold text-zinc-300">
                    {{ landscape: 'Paisagem', portrait: 'Retrato', square: 'Quadrado' }[aspectCategory]}
                  </div>
                  <div className="text-xs text-neutral-400 mt-1">{displayRatio}:1 (largura por altura)</div>
                </div>

              </div>

              {/* Diagnostico com valores fixos ou deduzidos pela URL removido (openspec/changes/ux-phase1-honest-main-path) */}
              <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-3">
                <h4 className="text-xs font-bold text-white flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  Informações do arquivo
                </h4>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between py-1 border-b border-neutral-900">
                    <span className="text-neutral-400">Formato:</span>
                    <span className="font-mono text-neutral-200">{item.mimeType || 'não informado pelo site'}</span>
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span className="text-neutral-400">Site de origem:</span>
                    <span className="font-mono text-zinc-300">{item.sourceDomain || 'não identificado'}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-neutral-950 border-t border-neutral-800 flex items-center justify-between text-xs text-neutral-500">
          <span />
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-medium cursor-pointer transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </dialog>
  );
};
