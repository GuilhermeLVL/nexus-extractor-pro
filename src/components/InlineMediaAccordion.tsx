import React, { useState, useRef, useEffect } from 'react';
import { 
  Download, Search, Sparkles, Wand2, Maximize2, Copy, Check, 
  Tv, ChevronRight, X, ExternalLink, Image as ImageIcon, Video as VideoIcon, CheckCircle2, Crop
} from 'lucide-react';
import { MediaItem } from '../types';
import { hostTargetOrigin } from '../extension/hostMessaging';

interface InlineMediaAccordionProps {
  media: {
    src: string;
    type: 'img' | 'video';
    alt?: string;
    width?: number;
    height?: number;
  };
  postContext?: {
    authorName?: string;
    authorHandle?: string;
    caption?: string;
    timeAgo?: string;
    elementId?: string;
  };
  onDownload?: (item: MediaItem) => void;
  onReverseSearch?: (item: MediaItem) => void;
  onAnalyzeAI?: (item: MediaItem) => void;
  onOpenArtStudio?: (item: MediaItem) => void;
  onOpenLightbox?: (item: MediaItem) => void;
  onTriggerPiP?: (elementId?: string) => void;
  onTriggerLens?: (src: string) => void;
  isDark?: boolean;
}

export const InlineMediaAccordion: React.FC<InlineMediaAccordionProps> = ({
  media,
  postContext,
  onDownload,
  onReverseSearch,
  onAnalyzeAI,
  onOpenArtStudio,
  onOpenLightbox,
  onTriggerPiP,
  onTriggerLens,
  isDark = true,
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [downloadSuccess, setDownloadSuccess] = useState<boolean>(false);
  const [position, setPosition] = useState<{ x?: number; y?: number }>({});
  const containerRef = useRef<HTMLDivElement>(null);

  // Close accordion when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsExpanded(false);
      }
    };
    if (isExpanded) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isExpanded]);

  // Handle Dragging / Repositioning of Badge
  const handleBadgeMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    let isDrag = false;
    const startX = e.clientX;
    const startY = e.clientY;
    const container = containerRef.current;
    const parent = container?.parentElement;
    if (!container || !parent) return;

    const cRect = container.getBoundingClientRect();
    const pRect = parent.getBoundingClientRect();
    const startLeft = cRect.left - pRect.left;
    const startTop = cRect.top - pRect.top;

    const onMouseMove = (moveEv: MouseEvent) => {
      const dx = moveEv.clientX - startX;
      const dy = moveEv.clientY - startY;
      if (Math.hypot(dx, dy) > 5) {
        isDrag = true;
        const maxW = Math.max(30, parent.clientWidth - 36);
        const maxH = Math.max(30, parent.clientHeight - 36);
        const nextX = Math.max(4, Math.min(maxW, startLeft + dx));
        const nextY = Math.max(4, Math.min(maxH, startTop + dy));
        setPosition({ x: nextX, y: nextY });
      }
    };

    const onMouseUp = (upEv: MouseEvent) => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      if (!isDrag) {
        if (upEv.altKey) {
          if (onTriggerLens) {
            onTriggerLens(media.src);
          } else if (typeof window !== 'undefined') {
            window.postMessage({ type: 'NEXUS_ACTIVATE_LENS_ON_MEDIA', mediaUrl: media.src }, window.location.origin);
            window.parent?.postMessage({ type: 'NEXUS_ACTIVATE_LENS_ON_MEDIA', mediaUrl: media.src }, hostTargetOrigin());
          }
          return;
        }
        setIsExpanded(true);
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  // Construct a standard MediaItem on the fly
  const createMediaItem = (): MediaItem => {
    return {
      id: Math.floor(Math.random() * 1000000),
      src: media.src,
      type: media.type,
      title: postContext?.caption || media.alt || 'Mídia da Página',
      alt: media.alt || 'Mídia detectada no DOM',
      width: media.width || 1280,
      height: media.height || 720,
      elementId: postContext?.elementId || '',
      originTag: media.type === 'video' ? 'video' : 'img',
      postUrl: window.location.href,
      sourceDomain: window.location.hostname || 'web',
      contextualData: postContext ? {
        author: {
          name: postContext.authorName || 'Autor',
          handle: postContext.authorHandle || '@user',
        },
        caption: postContext.caption,
        publishedAt: {
          raw: postContext.timeAgo || 'recente',
        },
      } : undefined,
    };
  };

  // Direct In-DOM Download (solves video errors by accessing actual element or canvas fallback)
  const handleDirectDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const item = createMediaItem();

    if (onDownload) {
      onDownload(item);
      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 2000);
      return;
    }

    try {
      if (media.type === 'video') {
        // Try direct download
        const a = document.createElement('a');
        a.href = media.src;
        a.download = `nexus-video-${Date.now()}.mp4`;
        a.target = '_blank';
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else {
        // High quality image download
        const res = await fetch(media.src, { mode: 'cors' }).catch(() => null);
        if (res && res.ok) {
          const blob = await res.blob();
          const blobUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = `nexus-image-${Date.now()}.png`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
        } else {
          // Fallback direct link
          const a = document.createElement('a');
          a.href = media.src;
          a.download = `nexus-media-${Date.now()}`;
          a.target = '_blank';
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
      }
      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 2000);
    } catch {
      window.open(media.src, '_blank');
    }
  };

  const handleCopyLink = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(media.src);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReverseSearch = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onReverseSearch) {
      onReverseSearch(createMediaItem());
    } else {
      const googleLensUrl = `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(media.src)}`;
      window.open(googleLensUrl, '_blank');
    }
  };

  const handleAI = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onAnalyzeAI) {
      onAnalyzeAI(createMediaItem());
    }
  };

  const handleEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onOpenArtStudio) {
      onOpenArtStudio(createMediaItem());
    }
  };

  const handleLightbox = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onOpenLightbox) {
      onOpenLightbox(createMediaItem());
    }
  };

  const handlePiP = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onTriggerPiP && postContext?.elementId) {
      onTriggerPiP(postContext.elementId);
    }
  };

  return (
    <div
      ref={containerRef}
      style={{
        left: position.x !== undefined ? `${position.x}px` : undefined,
        top: position.y !== undefined ? `${position.y}px` : undefined,
        right: position.x !== undefined ? 'auto' : '10px',
      }}
      className={`absolute z-30 select-none transition-opacity duration-200 pointer-events-auto ${position.x === undefined ? 'top-2.5 right-2.5' : ''}`}
      onClick={(e) => e.stopPropagation()}
    >
      {!isExpanded ? (
        // Minimalist Trigger Badge (compact, non-intrusive, draggable)
        <button
          onMouseDown={handleBadgeMouseDown}
          className="group relative flex items-center justify-center w-8 h-8 rounded-full shadow-lg backdrop-blur-md transition-all duration-200 transform hover:scale-110 active:scale-95 bg-neutral-900/65 hover:bg-neutral-900 text-zinc-300 border border-zinc-200/40 hover:border-zinc-300 hover:shadow-zinc-200/40 hover:shadow-lg opacity-70 hover:opacity-100 cursor-pointer"
          title="Opções Nexus Extractor (Arraste para reposicionar • Alt+Clique para Nexus Lens)"
          aria-label="Nexus Extractor Inline Menu"
        >
          {/* Glowing Nexus Icon */}
          <div className="w-3.5 h-3.5 relative flex items-center justify-center">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-full h-full text-zinc-300 group-hover:text-zinc-200 transition-colors animate-pulse"
            >
              <polygon points="12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9 12 2" fill="currentColor" fillOpacity="0.25" />
            </svg>
          </div>
          {/* Subtle media indicator tag */}
          <span className="sr-only">Nexus Extractor</span>
        </button>
      ) : (
        // Expanded Accordion Action Bar (sleek horizontal glassmorphic pill)
        <div className={`flex items-center gap-1.5 p-1 rounded-full shadow-2xl backdrop-blur-xl border transition-all duration-300 animate-in fade-in zoom-in-95 bg-neutral-950/94 border-zinc-200/50 shadow-zinc-950/50 text-white ${position.x !== undefined && position.x < 140 ? 'origin-left' : 'origin-right'}`}>
          {/* Nexus Brand Mini Dot */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold text-zinc-300 border-r border-neutral-800">
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-3 h-3 text-zinc-300">
              <polygon points="12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9 12 2" />
            </svg>
            <span className="hidden sm:inline font-mono text-[10px] tracking-wider text-neutral-300">NEXUS</span>
          </div>

          {/* Action 1: Salvar / Download Direto */}
          <button
            onClick={handleDirectDownload}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 ${
              downloadSuccess
                ? 'bg-emerald-500 text-white'
                : 'hover:bg-zinc-200/20 text-neutral-200 hover:text-zinc-200'
            }`}
            title={media.type === 'video' ? 'Baixar vídeo direto (ou capturar frame)' : 'Baixar imagem em resolução máxima'}
          >
            {downloadSuccess ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                <span className="text-[11px]">Salvo!</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 text-zinc-300" />
                <span className="text-[11px]">Salvar</span>
              </>
            )}
          </button>

          {/* Action 1b: Nexus Lens (Recorte & Dossiê Visual) */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (onTriggerLens) {
                onTriggerLens(media.src);
              } else if (typeof window !== 'undefined') {
                window.postMessage({ type: 'NEXUS_ACTIVATE_LENS_ON_MEDIA', mediaUrl: media.src }, window.location.origin);
                window.parent?.postMessage({ type: 'NEXUS_ACTIVATE_LENS_ON_MEDIA', mediaUrl: media.src }, hostTargetOrigin());
              }
            }}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold hover:bg-zinc-200/20 text-zinc-200 hover:text-zinc-200 transition-all duration-200 border border-zinc-200/30"
            title="Inspecionar com Nexus Lens (Recorte preciso e Dossiê de Origem)"
          >
            <Crop className="w-3.5 h-3.5 text-zinc-300" />
            <span className="text-[11px]">Nexus Lens</span>
          </button>

          {/* Action 2: Busca na Web / Reversa */}
          <button
            onClick={handleReverseSearch}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold hover:bg-neutral-800/80 text-neutral-200 hover:text-zinc-200 transition-all duration-200"
            title="Buscar na Web / Busca Reversa (Google Lens, TinEye, PimEyes)"
          >
            <Search className="w-3.5 h-3.5 text-zinc-300" />
            <span className="text-[11px] hidden md:inline">Busca Web</span>
          </button>

          {/* Action 3: Análise IA Gemini */}
          <button
            onClick={handleAI}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold hover:bg-zinc-200/20 text-neutral-200 hover:text-zinc-200 transition-all duration-200"
            title="Análise Multimodal Gemini & Prompt Generator (Midjourney / Flux)"
          >
            <Sparkles className="w-3.5 h-3.5 text-zinc-300" />
            <span className="text-[11px] hidden md:inline">Análise IA</span>
          </button>

          {/* Action 4: Editar / Art Studio */}
          <button
            onClick={handleEdit}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold hover:bg-amber-500/20 text-neutral-200 hover:text-amber-300 transition-all duration-200"
            title="Editar Mídia, Filtros, Recorte Automático e Art Studio"
          >
            <Wand2 className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-[11px] hidden lg:inline">Editar</span>
          </button>

          {/* Action 5: Lightbox Fullscreen */}
          <button aria-label="Abrir em Tela Cheia (Lightbox Cinema)"
            onClick={handleLightbox}
            className="flex items-center justify-center w-7 h-7 rounded-full hover:bg-neutral-800 text-neutral-300 hover:text-white transition-all duration-200"
            title="Abrir em Tela Cheia (Lightbox Cinema)"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          {/* Action 6: PiP (apenas se for vídeo) */}
          {media.type === 'video' && (
            <button aria-label="Mini Player Picture-in-Picture"
              onClick={handlePiP}
              className="flex items-center justify-center w-7 h-7 rounded-full hover:bg-neutral-800 text-neutral-300 hover:text-zinc-300 transition-all duration-200"
              title="Mini Player Picture-in-Picture"
            >
              <Tv className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Action 7: Copiar Link */}
          <button
            onClick={handleCopyLink}
            className="flex items-center justify-center w-7 h-7 rounded-full hover:bg-neutral-800 text-neutral-300 hover:text-white transition-all duration-200"
            title={copied ? 'Copiado!' : 'Copiar URL Direta da Mídia'}
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>

          {/* Close / Collapse Accordion */}
          <button aria-label="Recolher opções"
            onClick={() => setIsExpanded(false)}
            className="flex items-center justify-center w-6 h-6 ml-0.5 rounded-full hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors"
            title="Recolher opções"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
