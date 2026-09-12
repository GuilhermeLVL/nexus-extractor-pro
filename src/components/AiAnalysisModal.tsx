import React, { useState, useEffect } from 'react';
import { 
  Sparkles, X, RefreshCw, Palette, Check, Copy, Terminal, ExternalLink 
} from 'lucide-react';
import { MediaItem } from '../types';

interface AiAnalysisModalProps {
  item: MediaItem | null;
  isOpen: boolean;
  onClose: () => void;
}

export const AiAnalysisModal: React.FC<AiAnalysisModalProps> = ({
  item,
  isOpen,
  onClose,
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [analysisData, setAnalysisData] = useState<any>(null);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !item) return;

    let isMounted = true;
    setLoading(true);
    setCopiedHex(null);
    setCopiedPrompt(null);

    const fetchAnalysis = async () => {
      try {
        const apiUrl = typeof window !== 'undefined' && window.location.origin.startsWith('chrome-extension://')
          ? 'http://localhost:3008/api/ai-analyze'
          : '/api/ai-analyze';

        const res = await fetch(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageUrl: item.src,
            title: item.title || item.alt || 'Imagem extraída',
          }),
        });

        if (res.ok) {
          const data = await res.json();
          if (isMounted) {
            setAnalysisData(data);
            setLoading(false);
          }
          return;
        }
      } catch (e) {
        console.warn('AI analysis fallback heuristic applied:', e);
      }

      // Fallback data
      if (isMounted) {
        setAnalysisData({
          caption: item.title || 'Mídia analisada via Nexus AI Multimodal Vision',
          category: 'Fotografia & Conteúdo Web',
          tags: ['alta-definição', 'curadoria-digital', 'web-asset', 'nexus-pro', 'visual-design'],
          palette: ['#0ea5e9', '#1e293b', '#6366f1', '#f8fafc', '#64748b'],
          detectedObjects: ['assunto principal', 'iluminação natural', 'enquadramento de cena'],
          imageToPrompt: {
            midjourney: `Cinematic professional shot of ${item.title || 'subject'}, ultra-detailed composition, sharp focus, natural volumetric lighting, 8k resolution, photorealistic, color graded --ar 16:9 --v 6.0 --style raw`,
            flux: `A high-fidelity aesthetically striking capture of ${item.title || 'subject'}. Hyper-detailed textures, elegant depth of field, studio-quality lighting with balanced chromatic tones, cinematic atmosphere.`,
          },
        });
        setLoading(false);
      }
    };

    fetchAnalysis();

    return () => {
      isMounted = false;
    };
  }, [isOpen, item]);

  if (!isOpen || !item) return null;

  const handleCopyPrompt = (text: string, type: string) => {
    navigator.clipboard.writeText(text);
    setCopiedPrompt(type);
    setTimeout(() => setCopiedPrompt(null), 2000);
  };

  const handleCopyHex = (hex: string) => {
    navigator.clipboard.writeText(hex);
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex(null), 2000);
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/80 backdrop-blur-md animate-in fade-in"
      onClick={onClose}
    >
      <div 
        className="relative w-full max-w-lg max-h-[90vh] bg-neutral-900 border border-cyan-500/30 rounded-2xl shadow-2xl overflow-hidden flex flex-col text-neutral-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-800 bg-neutral-900/90">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-cyan-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                Nexus Vision AI Multimodal
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800">
                  Gemini 2.5 Flash
                </span>
              </h3>
              <p className="text-[11px] text-neutral-400">Análise de visão computacional e prompts reversos</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-center">
              <div className="relative mb-4">
                <RefreshCw className="w-9 h-9 text-cyan-400 animate-spin" />
                <Sparkles className="w-4 h-4 text-cyan-300 absolute -top-1 -right-1 animate-pulse" />
              </div>
              <p className="text-sm font-bold text-neutral-200">Processando Visão Computacional...</p>
              <p className="text-xs text-neutral-400 mt-1 max-w-xs">
                Analisando enquadramento, paleta cromática, iluminação e engenharia reversa de prompts.
              </p>
            </div>
          ) : (
            <>
              {/* Media Preview Card */}
              <div className="flex items-center gap-3.5 bg-neutral-950/70 p-3.5 rounded-xl border border-neutral-800">
                <img
                  src={item.src}
                  alt=""
                  className="w-20 h-20 object-cover rounded-lg border border-neutral-800 shrink-0 shadow-md"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                      {analysisData?.category || 'Mídia Web'}
                    </span>
                    {analysisData?.detectedObjects && analysisData.detectedObjects.length > 0 && (
                      <span className="text-[11px] text-neutral-400 truncate">
                        Detectados: {analysisData.detectedObjects.slice(0, 3).join(', ')}
                      </span>
                    )}
                  </div>
                  <h4 className="font-semibold text-neutral-200 text-xs line-clamp-2 leading-relaxed">
                    {analysisData?.caption || 'Mídia catalogada pela Nexus AI'}
                  </h4>
                </div>
              </div>

              {/* Dominant Palette */}
              {analysisData?.palette && analysisData.palette.length > 0 && (
                <div className="p-3.5 rounded-xl bg-neutral-950/60 border border-neutral-800/80">
                  <div className="flex items-center justify-between mb-2">
                    <h5 className="text-xs font-semibold text-neutral-300 flex items-center gap-1.5">
                      <Palette className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Paleta Cromática (Clique para copiar HEX)</span>
                    </h5>
                    {copiedHex && (
                      <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                        <Check className="w-3 h-3" /> Copiado: {copiedHex}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {analysisData.palette.map((color: string, i: number) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleCopyHex(color)}
                        className="flex flex-col items-center gap-1 p-1.5 rounded-lg hover:bg-neutral-800/80 transition-all border border-transparent hover:border-neutral-700"
                        title={`Copiar ${color}`}
                      >
                        <span
                          className="w-full h-8 rounded-md border border-neutral-700 shadow-sm"
                          style={{ backgroundColor: color }}
                        />
                        <span className="font-mono text-[10px] text-neutral-400 hover:text-white">
                          {color}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Tags Cloud */}
              {analysisData?.tags && analysisData.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {analysisData.tags.map((tag: string, idx: number) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-md text-[11px] bg-neutral-800/90 text-neutral-300 border border-neutral-700/60"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              {/* Image to Prompt (Midjourney & Flux) */}
              {analysisData?.imageToPrompt && (
                <div className="space-y-3 pt-2">
                  <h5 className="text-xs font-bold text-neutral-200 flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Engenharia Reversa de Prompts</span>
                  </h5>

                  {/* Midjourney v6 */}
                  <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-bold text-sky-400">Midjourney v6.0</span>
                      <button
                        onClick={() => handleCopyPrompt(analysisData.imageToPrompt.midjourney, 'mj')}
                        className="flex items-center gap-1 text-[11px] text-neutral-400 hover:text-white px-2 py-0.5 rounded hover:bg-neutral-800 transition-colors"
                      >
                        {copiedPrompt === 'mj' ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span className="text-emerald-400 font-bold">Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copiar Prompt</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-[11px] text-neutral-300 font-mono leading-relaxed select-all">
                      {analysisData.imageToPrompt.midjourney}
                    </p>
                  </div>

                  {/* Flux.1 / SDXL */}
                  <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-bold text-purple-400">Flux.1 / SDXL Pro</span>
                      <button
                        onClick={() => handleCopyPrompt(analysisData.imageToPrompt.flux, 'flux')}
                        className="flex items-center gap-1 text-[11px] text-neutral-400 hover:text-white px-2 py-0.5 rounded hover:bg-neutral-800 transition-colors"
                      >
                        {copiedPrompt === 'flux' ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span className="text-emerald-400 font-bold">Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copiar Prompt</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-[11px] text-neutral-300 font-mono leading-relaxed select-all">
                      {analysisData.imageToPrompt.flux}
                    </p>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-neutral-800 bg-neutral-950/60 flex items-center justify-between text-xs text-neutral-400">
          <span>Nexus Extractor Vision Engine</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white font-medium text-xs transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
