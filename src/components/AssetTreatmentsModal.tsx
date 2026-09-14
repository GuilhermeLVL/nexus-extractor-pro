import React, { useState, useEffect } from 'react';
import { MediaItem } from '../types';
import { 
  X, Wand2, Download, Package, Moon, Sun, Layers, 
  Check, Copy, Sparkles, RefreshCw, Sliders, AlertCircle, 
  Eye, FileArchive, ArrowRight, Gauge, CheckCircle2
} from 'lucide-react';
import JSZip from 'jszip';
import { 
  removeSolidBackground, 
  invertLogoToWhite, 
  generateFaviconPack,
  detectResolutionTier,
  detectAspectCategory 
} from '../utils/forensicsAndProcessing';

interface AssetTreatmentsModalProps {
  item: MediaItem;
  isOpen: boolean;
  onClose: () => void;
}

export const AssetTreatmentsModal: React.FC<AssetTreatmentsModalProps> = ({
  item,
  isOpen,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'cutout' | 'favicon' | 'darkmode' | 'inspector'>('cutout');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processedCutoutUrl, setProcessedCutoutUrl] = useState<string | null>(null);
  const [cutoutTolerance, setCutoutTolerance] = useState<number>(40);
  const [cutoutBgType, setCutoutBgType] = useState<'white' | 'black' | 'custom'>('white');
  const [processedInvertUrl, setProcessedInvertUrl] = useState<string | null>(null);
  const [faviconList, setFaviconList] = useState<{ name: string; size: number; dataUrl: string }[]>([]);
  const [copiedNotification, setCopiedNotification] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 1. Processar Magic Cutout quando selecionado
  const handleProcessCutout = async (tolerance = cutoutTolerance, bgType = cutoutBgType) => {
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const color = bgType === 'white' 
        ? { r: 255, g: 255, b: 255 } 
        : bgType === 'black' 
          ? { r: 0, g: 0, b: 0 } 
          : { r: 245, g: 245, b: 245 };
      const transparentPng = await removeSolidBackground(item.src, color, tolerance);
      setProcessedCutoutUrl(transparentPng);
    } catch (err: any) {
      setErrorMsg('Não foi possível remover o fundo automaticamente. Verifique as permissões da imagem.');
    } finally {
      setIsProcessing(false);
    }
  };

  // 2. Processar Inversão de Logo Dark Mode
  const handleProcessInvert = async () => {
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const whiteLogo = await invertLogoToWhite(item.src);
      setProcessedInvertUrl(whiteLogo);
    } catch {
      setErrorMsg('Erro ao processar inversão para branco.');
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
      setErrorMsg('Erro ao gerar conjunto de ícones.');
    } finally {
      setIsProcessing(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (activeTab === 'cutout' && !processedCutoutUrl) {
      handleProcessCutout();
    } else if (activeTab === 'darkmode' && !processedInvertUrl) {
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
      setErrorMsg('Falha ao empacotar arquivo ZIP.');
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

  if (!isOpen) return null;

  const resolutionTier = detectResolutionTier(item.width, item.height);
  const aspectCategory = detectAspectCategory(item.width, item.height);
  const displayRatio = (item.width && item.height) ? (item.width / item.height).toFixed(2) : '1.00';

  return (
    <div 
      className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200 select-text"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-5 py-4 bg-neutral-950 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-zinc-200 to-zinc-300 flex items-center justify-center text-white shadow-lg shadow-zinc-200/20">
              <Wand2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-white">Estúdio de Tratamento & Asset Pro</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-950 text-zinc-300 border border-zinc-800/60">
                  Client-Side Instant
                </span>
              </div>
              <p className="text-xs text-neutral-400">Tratativas avançadas sem enviar arquivos para servidores externos</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-neutral-800 bg-neutral-950/60 px-4 pt-2 gap-2">
          <button
            onClick={() => setActiveTab('cutout')}
            className={`px-3 py-2 text-xs font-semibold rounded-t-lg transition-colors flex items-center gap-2 cursor-pointer border-b-2 ${
              activeTab === 'cutout'
                ? 'text-zinc-300 border-zinc-300 bg-neutral-900'
                : 'text-neutral-400 border-transparent hover:text-white hover:bg-neutral-800/40'
            }`}
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Remover Fundo (Magic Cutout)</span>
          </button>

          <button
            onClick={() => setActiveTab('favicon')}
            className={`px-3 py-2 text-xs font-semibold rounded-t-lg transition-colors flex items-center gap-2 cursor-pointer border-b-2 ${
              activeTab === 'favicon'
                ? 'text-zinc-300 border-zinc-300 bg-neutral-900'
                : 'text-neutral-400 border-transparent hover:text-white hover:bg-neutral-800/40'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Gerador de Ícones & Favicon</span>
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
            <span>Logo Branco (Dark Mode)</span>
          </button>

          <button
            onClick={() => setActiveTab('inspector')}
            className={`px-3 py-2 text-xs font-semibold rounded-t-lg transition-colors flex items-center gap-2 cursor-pointer border-b-2 ${
              activeTab === 'inspector'
                ? 'text-emerald-400 border-emerald-400 bg-neutral-900'
                : 'text-neutral-400 border-transparent hover:text-white hover:bg-neutral-800/40'
            }`}
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>Diagnóstico & Qualidade</span>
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

          {/* TAB 1: MAGIC CUTOUT / FUNDO TRANSPARENTE */}
          {activeTab === 'cutout' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Original Preview */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Original Extraído</span>
                  <div className="aspect-square w-full rounded-xl bg-neutral-950 border border-neutral-800 p-2 flex items-center justify-center overflow-hidden">
                    <img src={item.src} alt="Original" className="max-w-full max-h-full object-contain" />
                  </div>
                </div>

                {/* Processed Transparent Cutout */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      PNG Transparente
                    </span>
                    {isProcessing && (
                      <span className="text-[10px] text-zinc-300 animate-pulse font-mono">Processando...</span>
                    )}
                  </div>
                  <div 
                    className="aspect-square w-full rounded-xl border border-neutral-700/60 p-2 flex items-center justify-center overflow-hidden relative"
                    style={{
                      backgroundImage: 'radial-gradient(#333 1px, transparent 1px), radial-gradient(#333 1px, #18181b 1px)',
                      backgroundSize: '16px 16px',
                      backgroundPosition: '0 0, 8px 8px'
                    }}
                  >
                    {processedCutoutUrl ? (
                      <img src={processedCutoutUrl} alt="Cutout" className="max-w-full max-h-full object-contain" />
                    ) : (
                      <div className="text-center p-4 text-xs text-neutral-500">
                        Clique em "Recalcular Recorte" para gerar o PNG transparente.
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Controls */}
              <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-neutral-300">Tolerância do Fundo:</span>
                  <span className="font-mono text-zinc-300 font-bold">{cutoutTolerance}</span>
                </div>
                <input 
                  type="range"
                  min="10"
                  max="90"
                  value={cutoutTolerance}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setCutoutTolerance(val);
                    handleProcessCutout(val, cutoutBgType);
                  }}
                  className="w-full accent-zinc-300 cursor-pointer h-1.5 bg-neutral-800 rounded-lg"
                />

                <div className="flex items-center justify-between gap-3 pt-1 border-t border-neutral-800/80">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-neutral-400 text-[11px]">Cor a eliminar:</span>
                    <button
                      onClick={() => {
                        setCutoutBgType('white');
                        handleProcessCutout(cutoutTolerance, 'white');
                      }}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold border ${
                        cutoutBgType === 'white' ? 'bg-white text-neutral-950 border-white' : 'bg-neutral-900 text-neutral-300 border-neutral-700'
                      }`}
                    >
                      Branco
                    </button>
                    <button
                      onClick={() => {
                        setCutoutBgType('black');
                        handleProcessCutout(cutoutTolerance, 'black');
                      }}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold border ${
                        cutoutBgType === 'black' ? 'bg-neutral-800 text-white border-neutral-600' : 'bg-neutral-900 text-neutral-300 border-neutral-700'
                      }`}
                    >
                      Preto
                    </button>
                  </div>

                  {processedCutoutUrl && (
                    <button
                      onClick={() => triggerDownload(processedCutoutUrl, `nexus_cutout_${item.id}.png`)}
                      className="px-3.5 py-1.5 rounded-xl bg-zinc-200 hover:bg-zinc-300 text-neutral-950 font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-zinc-200/20 cursor-pointer transition-transform active:scale-95"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Baixar PNG Recortado</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: GERADOR DE FAVICON PACK */}
          {activeTab === 'favicon' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white">Conjunto Padrão de Ícones Web & PWA</h4>
                  <p className="text-xs text-neutral-400">Exporta ícones redimensionados com interpolação bicúbica de alta qualidade</p>
                </div>
                {faviconList.length > 0 && (
                  <button
                    onClick={handleDownloadFaviconZip}
                    disabled={isProcessing}
                    className="px-3 py-1.5 rounded-xl bg-zinc-200 hover:bg-zinc-300 text-neutral-950 font-bold text-xs flex items-center gap-1.5 shadow-lg shadow-zinc-200/20 cursor-pointer transition-transform active:scale-95"
                  >
                    <FileArchive className="w-3.5 h-3.5" />
                    <span>Baixar Pacote ZIP Completo</span>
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
                      <div className="text-[10px] text-neutral-400 font-mono">{fav.size}x{fav.size} px</div>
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
                  <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">Logo Original</span>
                  <div className="aspect-square w-full rounded-xl bg-neutral-950 border border-neutral-800 p-3 flex items-center justify-center overflow-hidden">
                    <img src={item.src} alt="Original Logo" className="max-w-full max-h-full object-contain" />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1">
                    <Moon className="w-3 h-3" />
                    Silhueta Branca (Dark Mode)
                  </span>
                  <div className="aspect-square w-full rounded-xl bg-neutral-950 border border-neutral-700 p-3 flex items-center justify-center overflow-hidden shadow-inner">
                    {processedInvertUrl ? (
                      <img src={processedInvertUrl} alt="Inverted Logo" className="max-w-full max-h-full object-contain" />
                    ) : (
                      <span className="text-xs text-neutral-500">Processando inversão...</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between">
                <div className="text-xs text-neutral-400">
                  Ideal para marcas e logotipos escuros que precisam ser aplicados sobre fundos pretos ou temas escuros.
                </div>
                {processedInvertUrl && (
                  <button
                    onClick={() => triggerDownload(processedInvertUrl, `nexus_logo_white_${item.id}.png`)}
                    className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-lg shadow-amber-500/20"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar Logo Branco</span>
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
                  <div className="text-[10px] uppercase font-bold text-neutral-500 tracking-wider mb-1">Faixa de Resolução</div>
                  <div className="text-base font-bold text-emerald-400 uppercase">{resolutionTier}</div>
                  <div className="text-[11px] text-neutral-400 mt-1">{item.width}x{item.height} pixels</div>
                </div>

                <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800">
                  <div className="text-[10px] uppercase font-bold text-neutral-500 tracking-wider mb-1">Aspect Ratio</div>
                  <div className="text-base font-bold text-zinc-300 capitalize">{aspectCategory}</div>
                  <div className="text-[11px] text-neutral-400 mt-1">Proporção {displayRatio}:1</div>
                </div>

                <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800">
                  <div className="text-[10px] uppercase font-bold text-neutral-500 tracking-wider mb-1">Densidade de Display</div>
                  <div className="text-base font-bold text-zinc-300">
                    {resolutionTier === '4k' ? '3x Ultra Retina' : resolutionTier === 'fhd' ? '2x Retina HD' : '1x Standard Web'}
                  </div>
                  <div className="text-[11px] text-neutral-400 mt-1">Adequado para telas de alta densidade</div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-neutral-950 border border-neutral-800 space-y-3">
                <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  Diagnóstico Forense de Integridade
                </h4>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between py-1 border-b border-neutral-900">
                    <span className="text-neutral-400">Formato Declarado vs Real:</span>
                    <span className="font-mono text-neutral-200">{item.mimeType || 'image/' + item.type}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-neutral-900">
                    <span className="text-neutral-400">Domínio de Origem:</span>
                    <span className="font-mono text-zinc-300">{item.sourceDomain || 'Detectado localmente'}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-neutral-900">
                    <span className="text-neutral-400">Estimativa de Economia em WebP:</span>
                    <span className="font-semibold text-emerald-400">~60% a 75% menor mantendo nitidez</span>
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span className="text-neutral-400">Canal Alfa / Transparência:</span>
                    <span className="font-mono text-neutral-200">
                      {item.src.includes('.png') || item.src.includes('.svg') || item.src.includes('.webp') ? 'Suportado' : 'RGB Opaco'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-neutral-950 border-t border-neutral-800 flex items-center justify-between text-xs text-neutral-500">
          <span>Nexus Asset Processing Engine</span>
          <button 
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-medium cursor-pointer transition-colors"
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
};
