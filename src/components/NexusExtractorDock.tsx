import React, { useState, useEffect, useRef, useMemo } from 'react';
import { MediaItem, ViewMode, MediaType, ExtractorConfig } from '../types';
import { 
  Bot, Eye, Target, Scan, Settings, X, Download, ExternalLink, 
  Layers, Smartphone, CheckSquare, Square, Archive, FileText, 
  Sparkles, ZoomIn, Sliders, RefreshCw, Volume2, VolumeX, Check, Copy, AlertTriangle,
  Code, Terminal, Database, Palette, Maximize2, Minimize2, Minus,
  Table, PanelRight, LayoutGrid, Activity, ShieldCheck,
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ChevronDown,
  Globe, Play, Pause, Crop, Wrench, Search, Shield, Wand2, Music, ArrowUpDown, Filter, ScanFace
} from 'lucide-react';
import type Hls from 'hls.js';
import { fingerprintImage, hammingDistanceHex } from '../utils/imageFingerprint';
import { matchesMediaQuery, matchesTypeFilter, mediaKind, fileExtension } from '../utils/mediaSearch';
import { convertBlobToFormat, extensionForMime, isConvertibleModernFormat } from '../utils/imageConvert';
import { toCsv } from '../utils/csvExport';
import { hostTargetOrigin } from '../extension/hostMessaging';

// Code-splitting: bibliotecas pesadas e modais so sao baixados quando usados.
// hls.js (~1,4 MB nao minificado) so carrega ao reproduzir um stream .m3u8;
// jszip so carrega no download em lote com ZIP.
const loadHls = (): Promise<typeof Hls> => import('hls.js').then((m) => m.default);
const loadJSZip = () => import('jszip').then((m) => m.default);

import { useOverlays } from './overlays/OverlayProvider';
const KnowledgeQuotesModal = React.lazy(() =>
  import('./KnowledgeQuotesModal').then((m) => ({ default: m.KnowledgeQuotesModal }))
);
const CommandPaletteModal = React.lazy(() =>
  import('./CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal }))
);

const DockLazyLoading: React.FC = () => (
  <div
    className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[9999] px-3 py-1.5 rounded-md bg-neutral-900/90 border border-neutral-800 text-[11px] text-neutral-400 pointer-events-none"
    role="status"
    aria-live="polite"
  >
    Carregando...
  </div>
);
import { apiUrl, readApiError } from '../services/apiBase';
import { 
  detectResolutionTier, 
  detectAspectCategory, 
  detectColorHue 
} from '../utils/forensicsAndProcessing';

interface NexusExtractorDockProps {
  mediaList: MediaItem[];
  isOpen: boolean;
  onClose: () => void;
  onPeek: (elementId?: string, src?: string, scrollOffset?: number) => void;
  onTriggerPiP?: (elementId?: string) => void;
  onSyncPlay?: (elementId?: string) => void;
  onScanNow: () => void;
  isMining: boolean;
  onToggleMining: () => void;
  onOpenLightbox: (item: MediaItem) => void;
  onFocusModeToggle: () => void;
  isFocusMode: boolean;
  isSniperMode: boolean;
  onToggleSniperMode: () => void;
  workspace: 'user' | 'artist' | 'dev' | 'researcher';
  onWorkspaceChange: (ws: 'user' | 'artist' | 'dev' | 'researcher') => void;
  onOpenArtStudio: (item: MediaItem) => void;
  isEmbedded?: boolean;
  onToggleMaximize?: () => void;
  isMaximized?: boolean;
  onPresetSize?: (preset: 'mini' | 'standard' | 'sidebar' | 'fullscreen') => void;
  isGlobalHub?: boolean;
  onToggleGlobalHub?: () => void;
  globalCount?: number;
  onClearGlobalFeed?: () => void;
  isExtensionPaused?: boolean;
  onTogglePause?: () => void;
}

const getYouTubeId = (url?: string) => {
  if (!url) return null;
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|shorts\/|watch\?v=|&v=)([^#&?]*).*/;
  const match = url.match(regExp);
  return (match && match[2].length === 11) ? match[2] : null;
};

interface FeedVideoPlayerProps {
  item: MediaItem;
  isFirst: boolean;
  onTriggerPiP?: (elementId?: string) => void;
  onSyncPlay?: (elementId?: string) => void;
}

const FeedVideoPlayer: React.FC<FeedVideoPlayerProps> = ({
  item,
  isFirst,
  onTriggerPiP,
  onSyncPlay,
}) => {
  const [hasError, setHasError] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1.0);
  const [showUnmutePrompt, setShowUnmutePrompt] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const isProtected = item.isProtectedStream || item.originTag === 'social_protected_video' || (item.src && item.src.startsWith('blob:'));

  useEffect(() => {
    if (!item?.src || isProtected) return;
    setHasError(false);
    setShowUnmutePrompt(false);

    let hlsInstance: Hls | null = null;
    let cancelled = false;
    const v = videoRef.current;
    if (v) {
      v.volume = volume;
      v.muted = isMuted;

      const playNative = () => {
        if (isFirst) {
          const playPromise = v.play();
          if (playPromise !== undefined) {
            playPromise.catch(() => {
              v.muted = true;
              v.play().catch(() => {});
              setIsMuted(true);
              setShowUnmutePrompt(true);
            });
          }
        }
      };

      const isHls = item.src.includes('.m3u8');
      if (isHls) {
        loadHls()
          .then((HlsCtor) => {
            if (cancelled) return;
            if (!HlsCtor.isSupported()) {
              playNative();
              return;
            }
            const instance = new HlsCtor({ enableWorker: true, lowLatencyMode: true });
            hlsInstance = instance;
            instance.loadSource(item.src);
            instance.attachMedia(v);
            instance.on(HlsCtor.Events.MANIFEST_PARSED, () => {
              v.volume = volume;
              v.muted = isMuted;
              if (isFirst) {
                const playPromise = v.play();
                if (playPromise !== undefined) {
                  playPromise.catch(() => {
                    v.muted = true;
                    v.play().catch(() => {});
                    setIsMuted(true);
                    setShowUnmutePrompt(true);
                  });
                }
              }
            });
            instance.on(HlsCtor.Events.AUDIO_TRACK_LOADED, () => {
              v.volume = volume;
            });
            instance.on(HlsCtor.Events.ERROR, () => {
              setHasError(true);
            });
          })
          .catch((err) => {
            // Falha ao baixar o chunk do hls.js: mostra o estado de erro do player.
            console.error('Falha ao carregar o modulo hls.js:', err);
            if (!cancelled) setHasError(true);
          });
      } else {
        playNative();
      }
    }

    return () => {
      cancelled = true;
      if (hlsInstance) {
        hlsInstance.destroy();
      }
    };
  }, [item?.src, isFirst, isProtected]);

  const handleToggleMute = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!videoRef.current) return;
    const nextMuted = !isMuted;
    videoRef.current.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted) {
      videoRef.current.volume = volume || 1.0;
      setShowUnmutePrompt(false);
      videoRef.current.play().catch(() => {});
    }
  };

  const handleUnmuteExplicitly = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!videoRef.current) return;
    videoRef.current.muted = false;
    videoRef.current.volume = 1.0;
    setVolume(1.0);
    setIsMuted(false);
    setShowUnmutePrompt(false);
    videoRef.current.play().catch(() => {});
  };

  if (hasError || (isProtected && (!item.src || !item.src.startsWith('http')))) {
    return (
      <div className="relative w-full h-full max-w-[640px] max-h-[80vh] flex flex-col items-center justify-center p-6 text-center bg-neutral-900/95 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden backdrop-blur-xl">
        {item.src && item.src.startsWith('http') && (
          <img
            src={item.src}
            alt={item.title}
            className="absolute inset-0 w-full h-full object-cover opacity-20 filter blur-md"
          />
        )}
        <div className="relative z-10 flex flex-col items-center max-w-md">
          <div className="w-14 h-14 rounded-2xl bg-zinc-950/80 border border-zinc-200/50 flex items-center justify-center text-zinc-300 mb-4 shadow-[0_0_25px_rgba(0,210,255,0.35)] animate-pulse">
            <Play className="w-7 h-7 fill-current ml-1" />
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-950/90 text-zinc-200 border border-zinc-700/60 mb-2">
            Transmissão Protegida • {item.sourceDomain || 'Rede Social'}
          </span>
          <h4 className="text-sm font-bold text-white mb-2 leading-snug line-clamp-2">
            {item.title || 'Vídeo de Rede Social'}
          </h4>
          <p className="text-xs text-neutral-400 leading-relaxed mb-5">
            O player de {item.sourceDomain || 'origem'} utiliza streaming dinâmico fechado (MSE). Use as opções inteligentes abaixo para assistir com áudio nativo:
          </p>

          <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full">
            {onTriggerPiP && (
              <button
                onClick={() => onTriggerPiP(item.elementId)}
                className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-zinc-200 to-zinc-300 hover:from-zinc-300 hover:to-zinc-200 text-neutral-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-zinc-950/50 transition-all transform active:scale-95 cursor-pointer"
                title="Abrir em janela flutuante nativa do Chrome (Picture-in-Picture)"
              >
                <Maximize2 className="w-4 h-4" />
                <span>Assistir em PiP Flutuante</span>
              </button>
            )}

            {onSyncPlay && (
              <button
                onClick={() => onSyncPlay(item.elementId)}
                className="w-full py-2.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 border border-neutral-700 transition-colors active:scale-95 cursor-pointer"
                title="Rolar até o player original da página e iniciar reprodução"
              >
                <Target className="w-4 h-4 text-zinc-300" />
                <span>Sincronizar no Site</span>
              </button>
            )}
          </div>

          {(item.postUrl || item.videoUrl) && (
            <a
              href={item.postUrl || item.videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 text-[11px] text-neutral-500 hover:text-zinc-300 flex items-center gap-1 transition-colors"
            >
              <span>Abrir post original em nova aba</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full flex items-center justify-center group/feedplayer">
      <video
        ref={videoRef}
        src={item.src.includes('.m3u8') ? undefined : item.src}
        controls
        autoPlay={isFirst}
        loop
        playsInline
        preload="metadata"
        onError={() => setHasError(true)}
        className="max-w-full max-h-full object-contain rounded-lg shadow-2xl"
      />

      {/* Unmute floating banner if autoplay was muted by browser policy */}
      {showUnmutePrompt && (
        <button
          onClick={handleUnmuteExplicitly}
          className="absolute top-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-4 py-2 rounded-full bg-zinc-200 hover:bg-zinc-300 text-neutral-950 font-bold text-xs shadow-2xl shadow-zinc-950/70 motion-safe:animate-pulse cursor-pointer transition-transform active:scale-95"
        >
          <Volume2 className="w-4 h-4" />
          <span>Clique para Ativar o Som</span>
        </button>
      )}

      {/* Floating Quick Action overlay (Audio, PiP, Sync) */}
      <div className="absolute bottom-4 left-4 flex items-center gap-1.5 z-20 bg-neutral-900/90 backdrop-blur-md p-1.5 rounded-lg border border-neutral-800 shadow-xl opacity-90 hover:opacity-100 transition-opacity">
        <button
          onClick={handleToggleMute}
          className={`px-2 py-1 rounded text-[10px] font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
            isMuted ? 'bg-zinc-950/80 text-zinc-200 border border-zinc-800/60' : 'bg-neutral-800 hover:bg-neutral-700 text-zinc-200'
          }`}
          title={isMuted ? "Ativar Áudio (Desmutar)" : "Silenciar Áudio"}
        >
          {isMuted ? <VolumeX className="w-3 h-3 text-zinc-300" /> : <Volume2 className="w-3 h-3 text-zinc-300" />}
          <span>{isMuted ? 'Mudo' : 'Som Ativo'}</span>
        </button>

        {onTriggerPiP && (
          <button
            onClick={() => onTriggerPiP(item.elementId)}
            className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
            title="Destacar em janela Picture-in-Picture nativa"
          >
            <Maximize2 className="w-3 h-3 text-zinc-300" />
            <span>PiP Flutuante</span>
          </button>
        )}
        {onSyncPlay && (
          <button
            onClick={() => onSyncPlay(item.elementId)}
            className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
            title="Sincronizar com página original"
          >
            <Target className="w-3 h-3 text-zinc-300" />
            <span>Sincronizar</span>
          </button>
        )}
      </div>
    </div>
  );
};

export const NexusExtractorDock: React.FC<NexusExtractorDockProps> = ({
  mediaList: rawMediaList,
  isOpen,
  onClose,
  onPeek,
  onTriggerPiP,
  onSyncPlay,
  onScanNow,
  isMining,
  onToggleMining,
  onOpenLightbox,
  onFocusModeToggle,
  isFocusMode,
  isSniperMode,
  onToggleSniperMode,
  workspace,
  onWorkspaceChange,
  onOpenArtStudio,
  isEmbedded = false,
  onToggleMaximize,
  isMaximized = false,
  onPresetSize,
  isGlobalHub = false,
  onToggleGlobalHub,
  globalCount = 0,
  onClearGlobalFeed,
  isExtensionPaused = false,
  onTogglePause,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('gallery');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [showPowerMenu, setShowPowerMenu] = useState<boolean>(false);
  const [currentFilter, setCurrentFilter] = useState<string>('all');
  const [gridSize, setGridSize] = useState<number>(140);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [settingsTab, setSettingsTab] = useState<'config' | 'diagnostic'>('config');
  const [reverseSearchInitialCategory, setReverseSearchInitialCategory] = useState<'all' | 'web' | 'video' | 'facial' | 'art' | 'community' | 'archive' | 'forensic'>('all');
  const [showDevExportMenu, setShowDevExportMenu] = useState<boolean>(false);

  // Advanced Filters & Sorting States
  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(false);
  const [resolutionFilter, setResolutionFilter] = useState<'all' | '4k' | 'fhd' | 'hd' | 'icon'>('all');
  const [aspectFilter, setAspectFilter] = useState<'all' | 'landscape' | 'portrait' | 'square'>('all');
  const [onlyTransparentFilter, setOnlyTransparentFilter] = useState<boolean>(false);
  const [dominantHueFilter, setDominantHueFilter] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'default' | 'pixels-desc' | 'pixels-asc' | 'title-asc'>('default');
  const [copiedDiag, setCopiedDiag] = useState<boolean>(false);
  const [powerMenuAlign, setPowerMenuAlign] = useState<'left' | 'right'>('right');
  const powerMenuRef = useRef<HTMLDivElement | null>(null);

  // Auto-posicionamento para evitar corte do menu Power em janelas estreitas
  useEffect(() => {
    if (showPowerMenu && powerMenuRef.current) {
      const rect = powerMenuRef.current.getBoundingClientRect();
      if (rect.left < 260) {
        setPowerMenuAlign('left');
      } else {
        setPowerMenuAlign('right');
      }
    }
  }, [showPowerMenu]);

  // Pagination & Layout states (-1 por padrão para visualização contínua de todo o conteúdo)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(-1);
  const [minerPausedAlert, setMinerPausedAlert] = useState<boolean>(false);
  const galleryScrollRef = useRef<HTMLDivElement>(null);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const [showAiModal, setShowAiModal] = useState<boolean>(false);
  const [activeAiMedia, setActiveAiMedia] = useState<MediaItem | null>(null);
  const [selectedPromptTab, setSelectedPromptTab] = useState<'midjourney' | 'flux'>('midjourney');
  const [copiedPrompt, setCopiedPrompt] = useState<'midjourney' | 'flux' | null>(null);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  // Resultado real da análise de IA por item (sem mutar props).
  const [aiAnalysisById, setAiAnalysisById] = useState<Record<string, MediaItem['aiAnalysis']>>({});
  const [aiSourceById, setAiSourceById] = useState<Record<string, string>>({});
  const [aiError, setAiError] = useState<{ message: string; code?: string } | null>(null);
  const mediaList = useMemo<MediaItem[]>(
    () =>
      rawMediaList.map((m) =>
        aiAnalysisById[m.id] ? { ...m, aiAnalysis: aiAnalysisById[m.id] } : m
      ),
    [rawMediaList, aiAnalysisById]
  );
  const activeAiAnalysis = activeAiMedia
    ? aiAnalysisById[activeAiMedia.id] ?? activeAiMedia.aiAnalysis
    : undefined;
  const activeAiSource = activeAiMedia ? aiSourceById[activeAiMedia.id] : undefined;
  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [zipSuccess, setZipSuccess] = useState<boolean>(false);

  // Config State
  const [config, setConfig] = useState<ExtractorConfig>({
    maxMedia: 1000,
    deepMining: true,
    scrollSpeed: 800,
    minSize: 80,
    fileNamePattern: 'nexus_{type}_{index}',
    zipExport: true,
    autoPlayInFeed: true,
  });

  // Window placement & resizing states (Fluid 60FPS Drag & Resize)
  const [position, setPosition] = useState<{ x: number; y: number }>({ x: 24, y: 76 });
  const [dockSize, setDockSize] = useState<{ width: number; height: number }>({ width: 580, height: 720 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [resizingDirection, setResizingDirection] = useState<string | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; posX: number; posY: number; startW: number; startH: number }>({
    x: 24,
    y: 76,
    posX: 24,
    posY: 76,
    startW: 580,
    startH: 720,
  });

  // Unified Inspector & Command Palette State (Linear / Raycast Pattern)
  // Dossie e inspector vivem no host unico (src/components/overlays/OverlayProvider.tsx)
  const overlays = useOverlays();
  // ws explicito: onWorkspaceChange ainda nao atualizou 'workspace' neste render (antes abria na aba Usuario)
  const openInspectorFor = (target: MediaItem, ws: typeof workspace = workspace) =>
    overlays.openInspector({
      item: target,
      workspace: ws,
      onWorkspaceChange,
      onDownload: handleDirectDownload,
      onAnalyzeAI: handleAnalyzeAI,
      onTriggerPiP,
      onOpenKnowledgeModal: () => {
        setQuotesMedia(target);
        setIsQuotesOpen(true);
      },
    });
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  // Sheets/modais lazy: montados a partir da primeira abertura e mantidos montados depois.
  const commandPaletteEverOpenedRef = useRef<boolean>(false);
  if (isCommandPaletteOpen) commandPaletteEverOpenedRef.current = true;
  // Busca de citacoes: antes o modal nunca era renderizado e os atalhos abriam o inspector (B1)
  const [isQuotesOpen, setIsQuotesOpen] = useState<boolean>(false);
  const [quotesMedia, setQuotesMedia] = useState<MediaItem | null>(null);
  const quotesEverOpenedRef = useRef<boolean>(false);
  if (isQuotesOpen) quotesEverOpenedRef.current = true;
  const [dedupNotification, setDedupNotification] = useState<string | null>(null);

  // Alt+D precisa da versao atual do handler: o listener e registrado uma vez e antes capturava
  // a lista vazia do primeiro render (o atalho nunca baixava nada)
  const batchDownloadRef = useRef<() => void>(() => {});

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(prev => !prev);
      }
      if (e.altKey && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        batchDownloadRef.current();
      }
      if (e.key === 'Escape') {
        setShowPowerMenu(false);
        setIsSearchOpen(false);
      }
    };
    // Ctrl/Cmd+K pressionado com o foco na pagina: o content.js repassa ao dock (B7)
    const handleHostMessage = (event: MessageEvent) => {
      // So a janela que embute o dock (content.js) pode abrir a paleta
      if (event.source !== window.parent || window.parent === window) return;
      if (event.data?.type === 'NEXUS_OPEN_COMMAND_PALETTE') {
        setIsCommandPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    window.addEventListener('message', handleHostMessage);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
      window.removeEventListener('message', handleHostMessage);
    };
  }, []);

  // Escuta captura de citações via extensão (postMessage) e eventos customizados
  useEffect(() => {
    const handleQuoteMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'NEXUS_CAPTURE_QUOTE') {
        onWorkspaceChange('researcher');
        if (mediaList && mediaList.length > 0) {
          openInspectorFor(mediaList[0], 'researcher');
        }
      }
    };
    window.addEventListener('message', handleQuoteMessage);
    return () => window.removeEventListener('message', handleQuoteMessage);
  }, [mediaList, onWorkspaceChange]);

  // Deduplicação Inteligente por pHash (Padrão Visual)
  // Antes: comparava apenas URLs e anunciava "visualmente distintos". Agora: pHash DCT dos pixels reais.
  const [isDeduplicating, setIsDeduplicating] = useState<boolean>(false);
  const handleDeduplicatePHash = async () => {
    if (isDeduplicating) return;
    const candidates = mediaList.filter((m) => m.type !== 'video' && m.src).slice(0, 150);
    if (candidates.length < 2) {
      setDedupNotification('Deduplicação: são necessárias ao menos 2 imagens.');
      setTimeout(() => setDedupNotification(null), 3500);
      return;
    }
    setIsDeduplicating(true);
    setDedupNotification(`Calculando pHash (DCT) de ${candidates.length} imagens...`);

    const hashed: { id: MediaItem['id']; pHash: string }[] = [];
    let unreadable = 0;
    let cursor = 0;
    const worker = async () => {
      while (cursor < candidates.length) {
        const m = candidates[cursor++];
        try {
          const fp = await fingerprintImage(m.src, 256);
          hashed.push({ id: m.id, pHash: fp.pHash });
        } catch {
          unreadable++;
        }
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));

    const representatives: string[] = [];
    for (const h of hashed) {
      if (!representatives.some((rep) => hammingDistanceHex(rep, h.pHash) <= 5)) {
        representatives.push(h.pHash);
      }
    }
    const duplicates = hashed.length - representatives.length;
    const unreadableNote = unreadable > 0 ? ` ${unreadable} não puderam ser lidas (CORS/rede).` : '';
    setDedupNotification(
      hashed.length === 0
        ? `pHash: nenhuma imagem pôde ser lida (CORS/rede).${candidates.length > 0 ? ' Rode o servidor Nexus para usar o proxy.' : ''}`
        : `pHash (DCT, Hamming ≤ 5): ${duplicates} duplicata(s) visual(is) entre ${hashed.length} imagens analisadas.${unreadableNote}`
    );
    setIsDeduplicating(false);
    setTimeout(() => setDedupNotification(null), 7000);
  };

  const handleDirectDownload = (mediaItem: MediaItem) => {
    const a = document.createElement('a');
    a.href = mediaItem.src;
    a.download = `nexus_${mediaItem.id}`;
    a.target = '_blank';
    a.click();
  };

  // Handle Dragging
  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('input') || (e.target as HTMLElement).closest('select')) return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      posX: position.x,
      posY: position.y,
      startW: dockSize.width,
      startH: dockSize.height,
    };
    if (isEmbedded) {
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: 'NEXUS_DRAG_START' }, hostTargetOrigin());
        }
      } catch {}
    }
  };

  // Handle Free Resizing Start
  const handleResizeStart = (direction: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setResizingDirection(direction);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      posX: position.x,
      posY: position.y,
      startW: dockSize.width,
      startH: dockSize.height,
    };
    if (isEmbedded) {
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: 'NEXUS_RESIZE_START', direction }, hostTargetOrigin());
        }
      } catch {}
    }
  };

  // Fluid 60FPS Drag & Resize loop
  useEffect(() => {
    if (!isDragging && !resizingDirection) return;

    let animFrameId: number | null = null;

    const handleMouseMove = (e: MouseEvent) => {
      if (animFrameId) cancelAnimationFrame(animFrameId);
      animFrameId = requestAnimationFrame(() => {
        const dx = e.clientX - dragStartRef.current.x;
        const dy = e.clientY - dragStartRef.current.y;

        if (isDragging) {
          if (isEmbedded) {
            try {
              if (window.parent && window.parent !== window) {
                window.parent.postMessage({ type: 'NEXUS_DRAG_MOVE', dx, dy }, hostTargetOrigin());
              }
            } catch {}
            dragStartRef.current.x = e.clientX;
            dragStartRef.current.y = e.clientY;
          } else {
            // Fluid direct translation
            setPosition({
              x: Math.max(10, Math.min(window.innerWidth - 300, dragStartRef.current.posX + dx)),
              y: Math.max(10, Math.min(window.innerHeight - 100, dragStartRef.current.posY + dy)),
            });
          }
        } else if (resizingDirection) {
          if (isEmbedded) {
            try {
              if (window.parent && window.parent !== window) {
                window.parent.postMessage({ type: 'NEXUS_RESIZE_MOVE', dx, dy, direction: resizingDirection }, hostTargetOrigin());
              }
            } catch {}
            dragStartRef.current.x = e.clientX;
            dragStartRef.current.y = e.clientY;
          } else {
            if (resizingDirection === 'se') {
              setDockSize({
                width: Math.max(320, Math.min(window.innerWidth - 40, dragStartRef.current.startW + dx)),
                height: Math.max(400, Math.min(window.innerHeight - 40, dragStartRef.current.startH + dy)),
              });
            } else if (resizingDirection === 'sw') {
              const newW = Math.max(320, Math.min(window.innerWidth - 40, dragStartRef.current.startW - dx));
              setDockSize({
                width: newW,
                height: Math.max(400, Math.min(window.innerHeight - 40, dragStartRef.current.startH + dy)),
              });
              setPosition(prev => ({
                ...prev,
                x: Math.max(10, dragStartRef.current.posX + dx),
              }));
            } else if (resizingDirection === 's') {
              setDockSize(prev => ({
                ...prev,
                height: Math.max(400, Math.min(window.innerHeight - 40, dragStartRef.current.startH + dy)),
              }));
            } else if (resizingDirection === 'e') {
              setDockSize(prev => ({
                ...prev,
                width: Math.max(320, Math.min(window.innerWidth - 40, dragStartRef.current.startW + dx)),
              }));
            }
          }
        }
      });
    };

    const handleMouseUp = () => {
      if (isDragging && isEmbedded) {
        try {
          if (window.parent && window.parent !== window) {
            window.parent.postMessage({ type: 'NEXUS_DRAG_END' }, hostTargetOrigin());
          }
        } catch {}
      }
      if (resizingDirection && isEmbedded) {
        try {
          if (window.parent && window.parent !== window) {
            window.parent.postMessage({ type: 'NEXUS_RESIZE_END' }, hostTargetOrigin());
          }
        } catch {}
      }
      setIsDragging(false);
      setResizingDirection(null);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      if (animFrameId) cancelAnimationFrame(animFrameId);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, resizingDirection, isEmbedded]);

  // Multi-dimensional Filtering
  const baseFilteredList = mediaList.filter((m) => {
    if (!matchesTypeFilter(m, currentFilter)) return false;
    if (m.width && m.height && (m.width < config.minSize || m.height < config.minSize)) return false;

    // Resolução / Qualidade (4K, Full HD, HD, Ícone)
    if (resolutionFilter !== 'all') {
      const tier = detectResolutionTier(m.width, m.height);
      if (tier !== resolutionFilter) return false;
    }

    // Orientação / Proporção (Paisagem, Retrato, Quadrado)
    if (aspectFilter !== 'all') {
      const aspect = detectAspectCategory(m.width, m.height);
      if (aspect !== aspectFilter) return false;
    }

    // Transparência (Alpha Channel / Sem fundo)
    if (onlyTransparentFilter) {
      const kind = mediaKind(m);
      const ext = fileExtension(m);
      const alphaCapableFormat = kind === 'svg' || kind === 'gif' || ext === 'png' || ext === 'webp' || ext === 'avif';
      if (!alphaCapableFormat) return false;
    }

    // Matiz Cromático / Cor Dominante
    if (dominantHueFilter) {
      const palette = m.aiAnalysis?.palette || [];
      if (palette.length === 0) return false;
      const matchesHue = palette.some(hex => detectColorHue(hex) === dominantHueFilter);
      if (!matchesHue) return false;
    }

    return true;
  });

  const hasPaletteData = mediaList.some((m) => (m.aiAnalysis?.palette || []).length > 0);

  // Itens escondidos por filtros: sempre visivel ao usuario (antes o minSize 80 ocultava sem aviso,
  // ex.: 89 de 166 midias no r/brasil, audit/reports/16).
  const hiddenByFilters = mediaList.length - baseFilteredList.length;
  const hiddenBySize = mediaList.filter(
    (m) => m.width && m.height && (m.width < config.minSize || m.height < config.minSize)
  ).length;
  const clearAllFilters = () => {
    setCurrentFilter('all');
    setResolutionFilter('all');
    setAspectFilter('all');
    setOnlyTransparentFilter(false);
    setDominantHueFilter(null);
    setConfig((prev) => ({ ...prev, minSize: 0 }));
    setCurrentPage(1);
  };

  const searchFilteredList = searchQuery.trim()
    ? baseFilteredList.filter((m) =>
        // Texto, formato (extensao/MIME/sinonimos), tipo e resolucao: src/utils/mediaSearch.ts
        matchesMediaQuery(m, searchQuery, { tier: m.width && m.height ? detectResolutionTier(m.width, m.height) : '' })
      )
    : baseFilteredList;

  // Ordenação inteligente
  const filteredList = [...searchFilteredList].sort((a, b) => {
    if (sortBy === 'pixels-desc') {
      const pxA = (a.width || 0) * (a.height || 0);
      const pxB = (b.width || 0) * (b.height || 0);
      return pxB - pxA;
    }
    if (sortBy === 'pixels-asc') {
      const pxA = (a.width || 0) * (a.height || 0);
      const pxB = (b.width || 0) * (b.height || 0);
      return pxA - pxB;
    }
    if (sortBy === 'title-asc') {
      const nameA = (a.title || a.alt || '').toLowerCase();
      const nameB = (b.title || b.alt || '').toLowerCase();
      return nameA.localeCompare(nameB);
    }
    return 0;
  });

  const activeFiltersCount = (resolutionFilter !== 'all' ? 1 : 0) +
    (aspectFilter !== 'all' ? 1 : 0) +
    (onlyTransparentFilter ? 1 : 0) +
    (dominantHueFilter !== null ? 1 : 0) +
    (sortBy !== 'default' ? 1 : 0);

  // Pagination calculations
  const totalFiltered = filteredList.length;
  const totalPages = itemsPerPage === -1 ? 1 : Math.max(1, Math.ceil(totalFiltered / itemsPerPage));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = itemsPerPage === -1 ? 0 : (safeCurrentPage - 1) * itemsPerPage;
  const endIndex = itemsPerPage === -1 ? totalFiltered : Math.min(startIndex + itemsPerPage, totalFiltered);
  const paginatedList = itemsPerPage === -1 ? filteredList : filteredList.slice(startIndex, endIndex);

  // Auto-clamp page if filter or search narrows list
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(Math.max(1, totalPages));
    }
  }, [totalPages, currentPage]);

  // Reset page when search changes
  useEffect(() => {
    setCurrentPage(1);
    if (galleryScrollRef.current) galleryScrollRef.current.scrollTop = 0;
    if (tableScrollRef.current) tableScrollRef.current.scrollTop = 0;
  }, [searchQuery]);

  // Safe category filter change: ALWAYS resets to page 1 & scrolls to top
  const handleFilterChange = (filterType: string) => {
    setCurrentFilter(filterType);
    setCurrentPage(1);
    if (galleryScrollRef.current) galleryScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    if (tableScrollRef.current) tableScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Safe page change
  const handlePageChange = (newPage: number) => {
    const clamped = Math.min(Math.max(1, newPage), totalPages);
    setCurrentPage(clamped);
    if (galleryScrollRef.current) galleryScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    if (tableScrollRef.current) tableScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Safe Peek with Auto-Miner Pause: pauses continuous scrolling and recovers deep virtual scroll
  const handleSafePeek = (targetItem: MediaItem | string | undefined) => {
    if (isMining) {
      onToggleMining();
      setMinerPausedAlert(true);
      setTimeout(() => setMinerPausedAlert(false), 8000);
    }
    if (typeof targetItem === 'object' && targetItem !== null) {
      onPeek(targetItem.elementId, targetItem.src, targetItem.scrollOffset);
    } else if (typeof targetItem === 'string') {
      const found = mediaList.find((m) => m.elementId === targetItem);
      onPeek(targetItem, found?.src, found?.scrollOffset);
    } else {
      onPeek();
    }
  };

  // Miniatura que falhou no iframe da extensao: 1) tenta a outra URL (carregada x alta resolucao),
  // 2) busca pelo service worker da extensao (sem CORS/CORP da pagina), 3) so entao mostra o motivo.
  // Antes: desistia no primeiro erro e exibia "IMG LxA" sem explicacao.
  const handleThumbError = (e: React.SyntheticEvent<HTMLImageElement>, item: MediaItem) => {
    const img = e.currentTarget;
    const stage = img.dataset.nexusRetry || '0';
    const current = img.getAttribute('src') || '';
    const showFallback = (reason: string) => {
      img.style.display = 'none';
      const parent = img.parentElement;
      if (parent && !parent.querySelector('.img-fallback-tile')) {
        const fallback = document.createElement('div');
        fallback.className = 'img-fallback-tile w-full h-full flex flex-col items-center justify-center p-2 text-center bg-neutral-950/90 text-neutral-400';
        const label = document.createElement('span');
        label.style.cssText = 'font-size:10px;font-weight:bold;color:#fff;text-transform:uppercase;';
        label.textContent = 'Nao carregou';
        const detail = document.createElement('span');
        detail.style.cssText = 'font-size:9px;opacity:.75;margin-top:2px;max-width:92%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        detail.textContent = reason;
        detail.title = `${reason}\n${item.thumbSrc || item.src}`;
        fallback.append(label, detail);
        parent.appendChild(fallback);
      }
    };

    const alternative = [item.thumbSrc, item.src].find((u) => u && u !== current && !/\.m3u8(\?|#|$)/i.test(u));
    if (stage === '0' && alternative) {
      img.dataset.nexusRetry = '1';
      img.src = alternative;
      return;
    }

    const runtime = (globalThis as any).chrome?.runtime;
    const target = [item.thumbSrc, item.src].find((u) => u && /^https?:/i.test(u));
    if (stage !== '2' && target && runtime?.id && runtime.sendMessage) {
      img.dataset.nexusRetry = '2';
      runtime.sendMessage({ action: 'proxyFetchMedia', url: target }, (res: any) => {
        const dataUrl = String(res?.dataUrl || '');
        if (runtime.lastError || !res?.success || !dataUrl.startsWith('data:image/')) {
          showFallback(res?.error ? `bloqueada: ${res.error}` : !res?.success ? 'bloqueada pelo site' : 'conteudo nao e imagem');
          return;
        }
        img.src = dataUrl;
        img.style.display = '';
      });
      return;
    }
    showFallback(stage === '2' ? 'arquivo invalido' : 'bloqueada ou indisponivel');
  };

  // Counts
  const counts = {
    all: mediaList.length,
    img: mediaList.filter((m) => mediaKind(m) === 'img').length,
    gif: mediaList.filter((m) => mediaKind(m) === 'gif').length,
    svg: mediaList.filter((m) => mediaKind(m) === 'svg').length,
    video: mediaList.filter((m) => mediaKind(m) === 'video').length,
  };

  // Toggle selection
  const toggleSelect = (id: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedIds(new Set(filteredList.map((m) => m.id)));
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  // Batch Download with JSZip or sequentially
  const handleBatchDownload = async () => {
    const idsToDownload = selectedIds.size > 0 ? Array.from(selectedIds) : filteredList.map((m) => m.id);
    if (idsToDownload.length === 0) {
      alert('Nenhuma mídia selecionada para download.');
      return;
    }

    const items = mediaList.filter((m) => idsToDownload.includes(m.id));

    if (config.zipExport) {
      setIsZipping(true);
      try {
        let JSZip: Awaited<ReturnType<typeof loadJSZip>>;
        try {
          JSZip = await loadJSZip();
        } catch (loadErr) {
          console.error('Falha ao carregar o modulo jszip:', loadErr);
          alert('Não foi possível carregar o módulo de compactação ZIP. Recarregue a extensão e tente novamente.');
          return;
        }
        const zip = new JSZip();
        const imgFolder = zip.folder('imagens') || zip;
        const videoFolder = zip.folder('videos') || zip;
        // MIME real de cada arquivo gravado (vai para o manifesto do ZIP)
        const mimeById = new Map<number, string>();
        const conversionTarget = config.convertModernFormats === 'png' ? 'image/png' : config.convertModernFormats === 'jpeg' ? 'image/jpeg' : null;

        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          const targetFolder = item.type === 'video' ? videoFolder : imgFolder;
          const ext = item.type === 'video' ? 'mp4' : item.type === 'gif' ? 'gif' : 'jpg';
          const domain = item.sourceDomain ? item.sourceDomain.replace(/[^a-z0-9]/gi, '_') : 'web';
          const name = `${domain}_${item.type}_${item.id}_${i + 1}.${ext}`;
          // HLS: antes o texto da playlist .m3u8 era salvo com extensao .mp4 (arquivo de video falso)
          const hlsSource = [item.videoUrl, item.src].find((u) => u && /\.m3u8(\?|#|$)/i.test(u));
          if (hlsSource) {
            try {
              const { convertHlsToMp4 } = await import('../utils/hlsToMp4');
              const converted = await convertHlsToMp4(hlsSource);
              targetFolder.file(name, converted.blob);
            } catch (hlsErr: any) {
              targetFolder.file(
                `${name.replace(/\.mp4$/, '')}_NAO_CONVERTIDO.txt`,
                `Stream HLS nao convertido em MP4.\nMotivo: ${hlsErr?.message || hlsErr}\nPlaylist: ${hlsSource}\n`
              );
            }
            continue;
          }
          try {
            let blob: Blob;
            if (item.src.startsWith('data:') || item.src.startsWith('blob:')) {
              const localRes = await fetch(item.src);
              blob = await localRes.blob();
            } else {
              // Fetch proxy to avoid CORS in browser sandbox
              const res = await fetch(apiUrl(`/api/proxy-media?url=${encodeURIComponent(item.src)}`));
              if (res.ok) {
                blob = await res.blob();
              } else {
                const directRes = await fetch(item.src);
                if (!directRes.ok && item.thumbSrc && item.thumbSrc !== item.src) {
                  // Versao de alta resolucao inferida nao existe (ex.: i.redd.it): usa a imagem exibida na pagina
                  blob = await (await fetch(item.thumbSrc)).blob();
                } else {
                  blob = await directRes.blob();
                }
              }
            }
            // RF-USR-03: WebP/AVIF convertidos para PNG/JPEG quando a opcao esta ativa
            let finalBlob = blob;
            if (conversionTarget && item.type !== 'video' && isConvertibleModernFormat(blob.type)) {
              try {
                finalBlob = await convertBlobToFormat(blob, conversionTarget);
              } catch (convErr: any) {
                targetFolder.file(`${name}_NAO_CONVERTIDO.txt`, `Conversao para ${conversionTarget} falhou: ${convErr?.message || convErr}\nArquivo mantido no formato original.\n`);
              }
            }
            // Extensao pelo MIME real (antes todo item nao-video/gif virava .jpg, inclusive WebP e PNG)
            const realExt = extensionForMime(finalBlob.type);
            const finalName = realExt ? name.replace(/\.[a-z0-9]+$/i, `.${realExt}`) : name;
            targetFolder.file(finalName, finalBlob);
            mimeById.set(item.id, finalBlob.type || '');
          } catch {
            targetFolder.file(`link_${item.id}.txt`, `URL Original: ${item.src}\nTipo: ${item.type}\nAlt: ${item.alt || ''}`);
          }
        }

        // Add structured manifest report
        const manifestReport = items.map((m, idx) => ({
          index: idx + 1,
          id: m.id,
          type: m.type,
          src: m.src,
          postUrl: m.postUrl || m.videoUrl || m.src,
          domain: m.sourceDomain || 'web',
          alt: m.alt || '',
          width: m.width,
          height: m.height,
          mimeType: mimeById.get(m.id) || m.mimeType || '',
          crossOriginFrame: m.crossOriginFrame || undefined,
        }));
        zip.file('nexus_manifesto.json', JSON.stringify(manifestReport, null, 2));

        const content = await zip.generateAsync({ type: 'blob' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(content);
        a.download = `nexus_media_pack_${Date.now()}.zip`;
        a.click();
        setZipSuccess(true);
        setTimeout(() => setZipSuccess(false), 3000);
      } catch (err) {
        console.error('ZIP packaging failed, falling back:', err);
      } finally {
        setIsZipping(false);
      }
    } else {
      // Direct sequential trigger
      items.forEach((item, index) => {
        setTimeout(() => {
          const a = document.createElement('a');
          a.href = item.src;
          a.download = `nexus_${item.id}_export`;
          a.target = '_blank';
          a.click();
        }, index * 300);
      });
    }
  };

  batchDownloadRef.current = handleBatchDownload;

  // Export CSV Report
  const handleExportCSV = () => {
    // Escapa aspas (RFC 4180) e neutraliza formulas (=, +, -, @) ao abrir no Excel/Sheets
    const csv = toCsv(
      ['ID', 'Tipo', 'Largura', 'Altura', 'Alt', 'Titulo', 'URL', 'Pagina'],
      filteredList.map((m) => [m.id, m.type, m.width, m.height, m.alt, m.titleFromPage ? '' : m.title, m.src, m.sourceUrl])
    );
    const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexus_media_report_${Date.now()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Export JSON (API Ready)
  const handleExportJSON = () => {
    const data = JSON.stringify(filteredList, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `nexus_api_data_${Date.now()}.json`;
    a.click();
  };

  // Export cURL/Bash Script
  const handleExportBashScript = () => {
    let script = '#!/bin/bash\n# Nexus Extractor - Batch Download Script\n# This script uses curl to download media items.\n\n';
    script += 'mkdir -p nexus_downloads\ncd nexus_downloads\n\n';
    filteredList.forEach((m, i) => {
      const ext = m.src.split('.').pop()?.split('?')[0] || 'tmp';
      script += `echo "Downloading item ${i + 1}/${filteredList.length}..."\n`;
      script += `curl -L -s -o "media_${m.id}_${Date.now()}.${ext}" "${m.src}"\n`;
    });
    script += '\necho "Download completo!"\n';
    const blob = new Blob([script], { type: 'text/x-sh' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `nexus_download_script.sh`;
    a.click();
  };

  // AI Analysis Trigger
  const handleAnalyzeAI = async (item: MediaItem) => {
    setActiveAiMedia(item);
    setShowAiModal(true);
    setAiLoading(true);
    setCopiedPrompt(null);
    setCopiedHex(null);
    setAiError(null);

    let res: Response;
    try {
      res = await fetch(apiUrl('/api/ai-analyze'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageUrl: item.src,
          title: item.title || item.alt || 'Imagem extraída',
        }),
      });
    } catch {
      setAiError({ message: 'Servidor Nexus inacessível. Verifique se o servidor local está em execução.' });
      setAiLoading(false);
      return;
    }

    try {
      if (!res.ok) {
        const apiErr = await readApiError(res);
        setAiError({ message: apiErr.message, code: apiErr.code });
        return;
      }
      const data = await res.json();
      if (!data || data.success === false) {
        setAiError({ message: data?.reason || 'A análise de IA não retornou resultado.', code: data?.code });
        return;
      }
      const analysis: NonNullable<MediaItem['aiAnalysis']> = {
        tags: Array.isArray(data.tags) ? data.tags : [],
        caption: typeof data.caption === 'string' ? data.caption : undefined,
        category: typeof data.category === 'string' ? data.category : undefined,
        palette: Array.isArray(data.palette) ? data.palette : undefined,
        detectedObjects: Array.isArray(data.detectedObjects) ? data.detectedObjects : undefined,
        imageToPrompt: data.imageToPrompt && typeof data.imageToPrompt === 'object' ? data.imageToPrompt : undefined,
      };
      setAiAnalysisById((prev) => ({ ...prev, [item.id]: analysis }));
      if (typeof data.source === 'string' && data.source) {
        setAiSourceById((prev) => ({ ...prev, [item.id]: data.source }));
      }
    } catch {
      setAiError({ message: 'Resposta inválida do servidor Nexus.' });
    } finally {
      setAiLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      style={
        isEmbedded
          ? { width: '100%', height: '100%' }
          : {
              position: 'fixed',
              top: `${position.y}px`,
              left: `${position.x}px`,
              width: `${dockSize.width}px`,
              height: `${dockSize.height}px`,
            }
      }
      className={`z-40 bg-neutral-900/95 backdrop-blur-2xl border border-neutral-800 flex flex-col text-neutral-100 overflow-hidden font-sans ${
        isDragging || resizingDirection ? 'transition-none select-none shadow-[0_25px_60px_rgba(0,0,0,0.85)]' : 'transition-all duration-200'
      } ${
        isEmbedded
          ? 'w-full h-full rounded-none border-0'
          : 'max-w-[98vw] max-h-[96vh] rounded-xl shadow-2xl'
      }`}
    >
      {/* 1. Raycast Floating Island Header (Clean Single Line, ~44px, Fully Responsive) */}
      <div
        onMouseDown={handleMouseDown}
        className="px-2.5 sm:px-4 py-2 bg-neutral-950/90 backdrop-blur-xl border-b border-white/5 flex items-center justify-between select-none cursor-move shrink-0 gap-1.5 sm:gap-3"
      >
        {/* Left: Minimalist Brand & Count */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <div className="w-6 h-6 rounded-lg bg-white text-black flex items-center justify-center font-bold shadow-xs">
            <Layers className="w-3.5 h-3.5 text-black stroke-[2.5]" />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-xs tracking-tight text-white hidden min-[580px]:inline">
              Nexus
            </span>
            <span className="text-[10px] text-zinc-400 bg-zinc-900 border border-white/10 px-1.5 py-0.2 rounded-full font-mono">
              {mediaList.length}
            </span>
          </div>
        </div>

        {/* Center: Segmented Pill Tabs (Desktop >= 700px) */}
        <div className="hidden min-[700px]:flex items-center bg-zinc-900/90 p-0.5 rounded-xl border border-white/10 text-[11px] font-medium">
          {[
            { id: 'all', label: 'Todas', count: counts.all },
            { id: 'video', label: 'Vídeos', count: counts.video },
            { id: 'img', label: 'Imagens', count: counts.img },
            { id: 'gif', label: 'GIFs', count: counts.gif },
            { id: 'svg', label: 'SVGs', count: counts.svg },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => handleFilterChange(tab.id)}
              className={`px-3 py-1 rounded-lg transition-all duration-150 cursor-pointer flex items-center gap-1.5 ${
                currentFilter === tab.id
                  ? 'bg-white text-black font-semibold shadow-xs'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`text-[9px] font-mono ${currentFilter === tab.id ? 'text-zinc-900 font-bold' : 'text-zinc-500'}`}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Center: Compact Responsive Dropdown (Narrow Screens < 700px) */}
        <div className="flex min-[700px]:hidden items-center bg-zinc-900/90 px-2 py-1 rounded-xl border border-white/10 text-[11px] font-medium text-white relative shrink-0">
          <select
            value={currentFilter}
            onChange={(e) => handleFilterChange(e.target.value)}
            className="bg-transparent text-white text-[11px] font-semibold outline-none cursor-pointer pr-4 appearance-none"
          >
            <option value="all" className="bg-zinc-900">Todas ({counts.all})</option>
            <option value="video" className="bg-zinc-900">Vídeos ({counts.video})</option>
            <option value="img" className="bg-zinc-900">Imagens ({counts.img})</option>
            <option value="gif" className="bg-zinc-900">GIFs ({counts.gif})</option>
            <option value="svg" className="bg-zinc-900">SVGs ({counts.svg})</option>
          </select>
          <ChevronDown className="w-3 h-3 text-zinc-400 absolute right-1.5 pointer-events-none" />
        </div>

        {/* Right: Actions, Filters, Window Controls (Always visible and anchored) */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
            className={`p-1.5 rounded-lg border transition-all cursor-pointer relative shrink-0 ${
              showAdvancedFilters || activeFiltersCount > 0
                ? 'bg-white text-black border-white shadow-xs'
                : 'text-zinc-400 hover:text-white border-transparent hover:bg-zinc-800/80'
            }`}
            title="Filtros Inteligentes (Resolução, Proporção, Transparência, Cores)"
          >
            <Sliders className="w-3.5 h-3.5" />
            {activeFiltersCount > 0 && (
              <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-black text-[9px] font-bold text-white flex items-center justify-center border border-white">
                {activeFiltersCount}
              </span>
            )}
          </button>

          <button aria-label="Pesquisar Mídias"
            onClick={() => setIsSearchOpen(!isSearchOpen)}
            className={`p-1.5 rounded-lg border transition-all cursor-pointer shrink-0 ${
              isSearchOpen || searchQuery
                ? 'bg-white text-black border-white shadow-xs'
                : 'text-zinc-400 hover:text-white border-transparent hover:bg-zinc-800/80'
            }`}
            title="Pesquisar Mídias"
          >
            <Search className="w-3.5 h-3.5" />
          </button>


          {/* Paleta e modos de visualizacao ficam visiveis em qualquer largura: antes sumiam abaixo de
              840/780 px e o dock abre com 640 px, deixando a paleta e a tabela inalcancaveis (B7) */}
          <button
            onClick={() => setIsCommandPaletteOpen(true)}
            className="flex px-1.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-zinc-300 hover:text-white text-[10px] font-mono items-center gap-1 transition-all cursor-pointer shrink-0"
            title="Paleta de Comandos (Ctrl+K)"
            aria-label="Abrir paleta de comandos (Ctrl+K)"
          >
            <Terminal className="w-3 h-3 text-zinc-300" />
            <span className="hidden min-[560px]:inline">Ctrl K</span>
          </button>

          {/* View mode switcher */}
          <div className="flex items-center bg-zinc-900/90 p-0.5 rounded-lg border border-white/5 shrink-0" role="group" aria-label="Modo de visualização">
            <button
              onClick={() => setViewMode('gallery')}
              className={`p-1 rounded-md transition-all cursor-pointer ${
                viewMode === 'gallery' ? 'bg-white text-black font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Visualização em Grade"
              aria-label="Visualização em grade"
              aria-pressed={viewMode === 'gallery'}
            >
              <LayoutGrid className="w-3 h-3" />
            </button>
            <button
              onClick={() => setViewMode('feed')}
              className={`p-1 rounded-md transition-all cursor-pointer ${
                viewMode === 'feed' ? 'bg-white text-black font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Visualização em Feed"
              aria-label="Visualização em feed"
              aria-pressed={viewMode === 'feed'}
            >
              <Smartphone className="w-3 h-3" />
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`p-1 rounded-md transition-all cursor-pointer ${
                viewMode === 'table' ? 'bg-white text-black font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Visualização em Tabela (busca reversa por linha)"
              aria-label="Visualização em tabela"
              aria-pressed={viewMode === 'table'}
            >
              <Table className="w-3 h-3" />
            </button>
          </div>

          <button aria-label="Configurações do Extrator"
            onClick={() => setShowSettings(!showSettings)}
            className={`p-1.5 rounded-lg border transition-all cursor-pointer shrink-0 ${
              showSettings ? 'bg-zinc-800 border-white/20 text-white' : 'text-zinc-400 hover:text-white border-transparent hover:bg-zinc-800/80'
            }`}
            title="Configurações do Extrator"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>

          {/* "Minimizar" chamava o mesmo onClose de "Fechar": botao duplicado removido */}
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800/80 border border-transparent transition-all cursor-pointer shrink-0"
            title="Fechar (Alt+X reabre)"
            aria-label="Fechar dock"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Advanced Filters Drawer (Progressive Disclosure) */}
      {showAdvancedFilters && (
        <div className="px-4 py-3 bg-neutral-950/95 border-b border-white/10 shrink-0 animate-in fade-in slide-in-from-top-2 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            
            {/* Resolution Tier Pills */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Resolução:</span>
              <div className="flex items-center bg-zinc-900 p-0.5 rounded-lg border border-white/5">
                {[
                  { id: 'all', label: 'Todas' },
                  { id: '4k', label: '4K UHD' },
                  { id: 'fhd', label: '1080p' },
                  { id: 'hd', label: '720p' },
                  { id: 'icon', label: 'Ícones' },
                ].map((tier) => (
                  <button
                    key={tier.id}
                    onClick={() => setResolutionFilter(tier.id as any)}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                      resolutionFilter === tier.id ? 'bg-white text-black font-bold' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {tier.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Aspect Ratio Pills */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Proporção:</span>
              <div className="flex items-center bg-zinc-900 p-0.5 rounded-lg border border-white/5">
                {[
                  { id: 'all', label: 'Todas' },
                  { id: 'landscape', label: '16:9 Paisagem' },
                  { id: 'portrait', label: '9:16 Retrato' },
                  { id: 'square', label: '1:1 Quadrado' },
                ].map((asp) => (
                  <button
                    key={asp.id}
                    onClick={() => setAspectFilter(asp.id as any)}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                      aspectFilter === asp.id ? 'bg-white text-black font-bold' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {asp.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Transparency Toggle Chip */}
            <button
              onClick={() => setOnlyTransparentFilter(!onlyTransparentFilter)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                onlyTransparentFilter
                  ? 'bg-white text-black border-white shadow-xs'
                  : 'bg-zinc-900 border-white/5 text-zinc-400 hover:text-white'
              }`}
            >
              <Sparkles className="w-3 h-3 text-current" />
              {/* Filtra pelo formato; a verificacao real de pixels transparentes fica no Inspector */}
              <span title="PNG, WebP, GIF e SVG podem ter transparência; o Inspector verifica os pixels">Formato com transparência</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/5">
            {/* Chromatic Palette Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Cor Dominante:</span>
              {/* A cor vem da paleta da analise de IA; sem nenhuma analise o filtro esvaziaria a grade (B8) */}
              {!hasPaletteData && (
                <span className="text-[10px] text-zinc-500">requer análise de IA em pelo menos uma mídia</span>
              )}
              <div className={`flex items-center gap-1 ${hasPaletteData ? '' : 'hidden'}`}>
                {[
                  { hue: 'red', color: '#ef4444', label: 'Vermelhos' },
                  { hue: 'orange', color: '#f97316', label: 'Laranjas' },
                  { hue: 'yellow', color: '#eab308', label: 'Amarelos' },
                  { hue: 'green', color: '#22c55e', label: 'Verdes' },
                  { hue: 'blue', color: '#06b6d4', label: 'Azuis' },
                  { hue: 'purple', color: '#6366f1', label: 'Violetas' },
                  { hue: 'light', color: '#ffffff', label: 'Claros' },
                  { hue: 'dark', color: '#27272a', label: 'Escuros' },
                ].map((item) => (
                  <button
                    key={item.hue}
                    onClick={() => setDominantHueFilter(dominantHueFilter === item.hue ? null : item.hue)}
                    style={{ backgroundColor: item.color }}
                    className={`w-3.5 h-3.5 rounded-full border transition-all cursor-pointer ${
                      dominantHueFilter === item.hue
                        ? 'ring-2 ring-zinc-300 scale-125 border-white'
                        : 'border-white/20 hover:scale-110 opacity-80 hover:opacity-100'
                    }`}
                    title={item.label}
                  />
                ))}
                {dominantHueFilter && (
                  <button
                    onClick={() => setDominantHueFilter(null)}
                    className="text-[10px] text-zinc-500 hover:text-white ml-1 underline cursor-pointer"
                  >
                    limpar cor
                  </button>
                )}
              </div>
            </div>

            {/* Sort & Reset */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 bg-zinc-900 px-2 py-1 rounded-lg border border-white/5">
                <ArrowUpDown className="w-3 h-3 text-zinc-400" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="bg-transparent text-[11px] text-zinc-300 outline-none cursor-pointer"
                >
                  <option value="default" className="bg-zinc-900">Ordem Padrão</option>
                  <option value="pixels-desc" className="bg-zinc-900">Maior Resolução</option>
                  <option value="pixels-asc" className="bg-zinc-900">Menor Resolução</option>
                  <option value="title-asc" className="bg-zinc-900">Nome (A-Z)</option>
                </select>
              </div>

              {activeFiltersCount > 0 && (
                <button
                  onClick={() => {
                    setResolutionFilter('all');
                    setAspectFilter('all');
                    setOnlyTransparentFilter(false);
                    setDominantHueFilter(null);
                    setSortBy('default');
                  }}
                  className="px-2 py-1 rounded-lg bg-red-950/40 border border-red-800/40 text-red-300 text-[10px] font-semibold hover:bg-red-900/60 transition-colors cursor-pointer"
                >
                  Resetar Filtros
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Inline Search Bar (Smooth Progressive Disclosure) */}
      {isSearchOpen && (
        <div className="px-4 py-2 bg-neutral-950/95 border-b border-white/5 flex items-center gap-2 shrink-0 animate-in fade-in slide-in-from-top-1">
          <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <input
            type="text"
            placeholder="Pesquisar por título, formato, resolução ou tags..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
            className="w-full bg-transparent text-xs text-white placeholder-zinc-500 outline-none"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="p-1 text-zinc-500 hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {/* Auto-Miner Paused Banner */}
      {minerPausedAlert && (
        <div className="mx-3 mt-2 p-2.5 rounded-xl bg-zinc-900 border border-white/20 flex items-center justify-between text-xs text-zinc-200 shadow-lg shrink-0 animate-in fade-in slide-in-from-top-1">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-white animate-ping" />
            <span className="font-medium text-white">
              Auto-Miner pausado para você espiar a mídia na página sem interrupções.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                onToggleMining();
                setMinerPausedAlert(false);
              }}
              className="px-2.5 py-1 rounded-lg bg-white hover:bg-zinc-200 text-black font-bold text-xs flex items-center gap-1 transition-all active:scale-95 shadow-sm cursor-pointer"
            >
              <Bot className="w-3 h-3" />
              Retomar Minerador
            </button>
            <button
              onClick={() => setMinerPausedAlert(false)}
              className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* pHash Deduplication Feedback Banner */}
      {dedupNotification && (
        <div className="mx-3 my-1 px-3 py-1.5 rounded-lg bg-zinc-900 border border-white/20 text-zinc-200 text-xs font-semibold flex items-center justify-between shadow-lg shrink-0 animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-white" />
            <span>{dedupNotification}</span>
          </div>
          <button onClick={() => setDedupNotification(null)} className="text-zinc-400 hover:text-white cursor-pointer">
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* 3. Media Viewer: Mode 1 (Galeria Grid) or Mode 2 (Feed Snap) */}
      <div className="relative flex-1 min-h-0 overflow-hidden flex flex-col">
        {hiddenByFilters > 0 && (
          <div
            className="shrink-0 mx-3.5 mt-2 px-3 py-1.5 rounded-lg border border-neutral-800 bg-neutral-900 flex items-center justify-between gap-2 text-[11px] text-neutral-300"
            role="status"
            data-testid="hidden-by-filters"
          >
            <span>
              {hiddenByFilters} {hiddenByFilters === 1 ? 'mídia oculta' : 'mídias ocultas'} pelos filtros
              {hiddenBySize > 0 ? ` (${hiddenBySize} menores que ${config.minSize}px)` : ''}
            </span>
            <button
              type="button"
              onClick={clearAllFilters}
              className="shrink-0 px-2 py-0.5 rounded-md border border-neutral-700 text-neutral-100 hover:bg-neutral-800"
            >
              Mostrar todas
            </button>
          </div>
        )}
        {viewMode === 'gallery' ? (
          /* MODO GALERIA: Grid Zoomável com Hover Actions e Paginação */
          <div className="flex-1 min-h-0 flex flex-col">
            <div ref={galleryScrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-2">
              {filteredList.length === 0 ? (
                <div className="h-64 flex flex-col items-center justify-center text-center text-neutral-500 p-6">
                  <Scan className="w-8 h-8 mb-3 opacity-50" />
                  <p className="font-medium text-sm text-neutral-400">
                    {hiddenByFilters > 0 ? 'Todas as mídias capturadas estão ocultas pelos filtros' : 'Nenhuma mídia encontrada com o filtro atual'}
                  </p>
                  <p className="text-xs mt-1">
                    {hiddenByFilters > 0 ? 'Use "Mostrar todas" acima para limpar os filtros.' : 'Clique em "Scan" ou role a página para extrair mais itens.'}
                  </p>
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(auto-fill, minmax(${gridSize}px, 1fr))`,
                    gap: '10px',
                  }}
                >
                  {paginatedList.map((item) => {
                    const isSelected = selectedIds.has(item.id);
                    return (
                      <div
                        key={item.id}
                        style={{ height: `${gridSize}px` }}
                        className={`group relative rounded-2xl overflow-hidden border bg-zinc-900/80 transition-all duration-200 cursor-pointer hover:border-white/40 hover:shadow-xl hover:scale-[1.02] ${
                          isSelected
                            ? 'border-white ring-2 ring-white/60 shadow-lg'
                            : 'border-white/5'
                        }`}
                        onClick={() => toggleSelect(item.id)}
                        onDoubleClick={() => onOpenLightbox(item)}
                      >
                        {/* Media (Img / Video) */}
                        {item.type === 'video' ? (
                          (item.isProtectedStream || item.src.includes('ytimg.com') || item.thumbSrc || !item.src.match(/\.(mp4|webm|mov|m4v)(\?.*)?$/i)) ? (
                            <div className="w-full h-full relative group/yt bg-neutral-950 flex items-center justify-center overflow-hidden">
                              {/* Playlist .m3u8 nao e imagem: sem miniatura, mostra o tile de stream direto */}
                              {/* Arquivo de video sem miniatura: primeiro quadro via <video>, nunca <img> */}
                              {!item.thumbSrc && /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(item.src) ? (
                                <video
                                  src={item.src}
                                  muted
                                  playsInline
                                  preload="metadata"
                                  className="w-full h-full object-cover"
                                />
                              ) : (item.thumbSrc || (item.src && !/\.m3u8(\?|#|$)/i.test(item.src))) ? (
                                <img
                                  src={item.thumbSrc || item.src}
                                  alt={item.title || 'Vídeo Extraído'}
                                  onError={(e) => {
                                    const target = e.currentTarget;
                                    target.style.display = 'none';
                                    const parent = target.parentElement;
                                    if (parent && !parent.querySelector('.vid-fallback-tile')) {
                                      const fallback = document.createElement('div');
                                      fallback.className = 'vid-fallback-tile absolute inset-0 flex flex-col items-center justify-center p-3 text-center bg-gradient-to-b from-neutral-900 to-neutral-950 text-neutral-300';
                                      fallback.innerHTML = `<span style="font-size:10px; font-weight:bold; color:#ffffff; text-transform:uppercase;">VÍDEO</span><span style="font-size:10px; opacity:0.8; margin-top:4px; max-width:90%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${item.title || 'Mídia da Página'}</span>`;
                                      parent.appendChild(fallback);
                                    }
                                  }}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                              ) : (
                                <div className="absolute inset-0 flex flex-col items-center justify-center p-3 text-center bg-gradient-to-b from-neutral-900 to-neutral-950 text-neutral-300">
                                  <span className="text-[10px] font-bold text-white uppercase font-mono">
                                    {/\.m3u8(\?|#|$)/i.test(item.src) ? 'STREAM HLS' : 'VÍDEO'}
                                  </span>
                                  <span className="text-[10px] text-neutral-400 mt-1 max-w-[90%] truncate">{item.title || 'Mídia da Página'}</span>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="relative w-full h-full group/cardvideo">
                              <video
                                src={item.src}
                                poster={item.thumbSrc}
                                muted
                                loop
                                playsInline
                                preload="metadata"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                onMouseOver={(e) => {
                                  const v = e.target as HTMLVideoElement;
                                  const playPromise = v.play();
                                  if (playPromise !== undefined) {
                                    playPromise.catch(() => {});
                                  }
                                }}
                                onMouseOut={(e) => {
                                  const v = e.target as HTMLVideoElement;
                                  v.pause();
                                }}
                              />
                            </div>
                          )
                        ) : (
                          <img
                            src={item.thumbSrc || item.src}
                            alt={item.alt || ''}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={(e) => handleThumbError(e, item)}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        )}

                        {/* Top-Left: Type or Domain Chip */}
                        <div className="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-[9px] font-mono font-medium text-zinc-300 uppercase tracking-wider shadow-sm flex items-center gap-1">
                          {item.type === 'video' ? (/\.m3u8(\?|#|$)/i.test(item.src) ? 'HLS' : 'MP4') : item.type === 'gif' ? 'GIF' : (item.src.includes('.svg') || item.type === 'svg') ? 'SVG' : 'IMG'}
                        </div>

                        {/* Top-Right: Circular Checkbox Pill & Quick Wand Action */}
                        {item.type === 'img' && (
                          <button aria-label="Tratativas & Conversões Pro (Inspector Artista)"
                            onClick={(e) => {
                              e.stopPropagation();
                              onWorkspaceChange('artist');
                              openInspectorFor(item, 'artist');
                            }}
                            className="absolute top-2.5 right-10 w-6 h-6 rounded-full bg-black/60 hover:bg-white hover:text-black text-zinc-300 border border-white/20 backdrop-blur-md flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all z-20 cursor-pointer shadow-md"
                            title="Tratativas & Conversões Pro (Inspector Artista)"
                          >
                            <Wand2 className="w-3 h-3" />
                          </button>
                        )}

                        <button aria-label={isSelected ? "Desmarcar mídia" : "Selecionar mídia"}
                          onClick={(e) => toggleSelect(item.id, e)}
                          className={`absolute top-2.5 right-2.5 w-6 h-6 rounded-full flex items-center justify-center backdrop-blur-md transition-all duration-150 z-20 cursor-pointer ${
                            isSelected
                              ? 'bg-white border-2 border-white text-black shadow-md'
                              : 'bg-black/50 border border-white/25 text-transparent opacity-0 group-hover:opacity-100 hover:border-white/70'
                          }`}
                          title={isSelected ? "Desmarcar mídia" : "Selecionar mídia"}
                        >
                          <Check className={`w-3.5 h-3.5 stroke-[3] ${isSelected ? 'text-black' : 'opacity-0'}`} />
                        </button>

                        {/* Center Hover Action (Preview / Lightbox) */}
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-10 pointer-events-none">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenLightbox(item);
                            }}
                            className="pointer-events-auto p-2.5 rounded-full bg-zinc-950/85 hover:bg-white text-white hover:text-black backdrop-blur-md border border-white/20 hover:border-white shadow-2xl transition-all duration-150 hover:scale-110 cursor-pointer flex items-center justify-center"
                            title="Visualizar e Inspecionar (Lightbox & Video Reactor)"
                          >
                            {item.type === 'video' ? <Play className="w-4 h-4 fill-current ml-0.5" /> : <ZoomIn className="w-4 h-4" />}
                          </button>
                        </div>

                        {/* Bottom Scrim: Resolution / Specs */}
                        <div className="absolute inset-x-0 bottom-0 px-2.5 py-1.5 bg-gradient-to-t from-black/90 via-black/50 to-transparent flex items-center justify-between text-[10px] font-mono text-zinc-300 pointer-events-none z-10">
                          <span className="truncate max-w-[75%] text-zinc-300 font-medium flex items-center gap-1">
                            {item.contextualData?.isCommentAttachment && (
                              <span className="w-1.5 h-1.5 rounded-full bg-white/80 shrink-0 inline-block animate-pulse" title="Foto em comentário de resposta" />
                            )}
                            {item.contextualData?.author?.name ? `@${item.contextualData.author.name.slice(0, 12)}` : (item.width && item.height ? `${item.width}×${item.height}` : (item.sourceDomain || item.type.toUpperCase()))}
                          </span>
                          {item.type === 'video' && (
                            <span className="text-white font-mono font-bold text-[9px] uppercase tracking-wider">
                              {item.originTag === 'youtube_video' ? 'YouTube' : 'HD'}
                            </span>
                          )}
                        </div>
                      </div>
                  );
                })}
              </div>
            )}
            </div>

            {/* Pagination Controls for Gallery */}
            {totalPages > 1 && (
              <div className="px-4 py-2 bg-neutral-950 border-t border-neutral-800 flex items-center justify-between shrink-0 text-xs text-neutral-400 select-none flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-neutral-200 font-medium">
                    {totalFiltered === 0 ? '0' : `${startIndex + 1}–${endIndex}`}
                  </span>
                  <span className="text-neutral-500 text-[11px]">de {totalFiltered} mídias</span>
                </div>

                <div className="flex items-center gap-1">
                  <button aria-label="Primeira página"
                    onClick={() => handlePageChange(1)}
                    disabled={safeCurrentPage === 1}
                    className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    title="Primeira página"
                  >
                    <ChevronsLeft className="w-4 h-4" />
                  </button>
                  <button aria-label="Página anterior"
                    onClick={() => handlePageChange(safeCurrentPage - 1)}
                    disabled={safeCurrentPage === 1}
                    className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    title="Página anterior"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <div className="flex items-center gap-1 mx-1 font-mono text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-zinc-800 text-white border border-white/20 font-bold">
                      {safeCurrentPage}
                    </span>
                    <span className="text-neutral-500">/</span>
                    <span className="text-neutral-400">{totalPages}</span>
                  </div>

                  <button aria-label="Próxima página"
                    onClick={() => handlePageChange(safeCurrentPage + 1)}
                    disabled={safeCurrentPage === totalPages}
                    className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    title="Próxima página"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button aria-label="Última página"
                    onClick={() => handlePageChange(totalPages)}
                    disabled={safeCurrentPage === totalPages}
                    className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    title="Última página"
                  >
                    <ChevronsRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="text-neutral-500 hidden sm:inline">Por pág:</span>
                  <div className="flex items-center bg-neutral-900 border border-neutral-800 rounded-md p-0.5">
                    {[24, 36, 60, -1].map((n) => (
                      <button
                        key={n}
                        onClick={() => {
                          setItemsPerPage(n);
                          setCurrentPage(1);
                          if (galleryScrollRef.current) galleryScrollRef.current.scrollTop = 0;
                        }}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${
                          itemsPerPage === n
                            ? 'bg-neutral-700 text-white font-bold'
                            : 'text-neutral-400 hover:text-neutral-200'
                        }`}
                      >
                        {n === -1 ? 'Todos' : n}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : viewMode === 'table' ? (
          /* MODO TABELA: Planilha de Alta Densidade com Metadados & Ações e Paginação */
          <div className="flex-1 min-h-0 flex flex-col">
            <div ref={tableScrollRef} className="flex-1 overflow-y-auto p-3">
              <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 overflow-hidden">
                <table className="w-full text-left text-xs text-neutral-300">
                  <thead className="bg-neutral-950/80 border-b border-neutral-800 text-[11px] font-semibold uppercase text-neutral-400">
                    <tr>
                      <th className="p-3 w-10 text-center">
                        <button aria-label="Selecionar Todos" onClick={selectAll} title="Selecionar Todos">
                          <Square className="w-4 h-4" />
                        </button>
                      </th>
                      <th className="p-3 w-16">Preview</th>
                      <th className="p-3">Título / Descrição</th>
                      <th className="p-3 w-20">Tipo</th>
                      <th className="p-3 w-24">Dimensões</th>
                      <th className="p-3 w-28 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/60 font-mono text-[11px]">
                    {paginatedList.map((item) => {
                    const isSelected = selectedIds.has(item.id);
                    return (
                      <tr 
                        key={item.id} 
                        className={`hover:bg-neutral-800/40 transition-colors cursor-pointer ${isSelected ? 'bg-zinc-950/30' : ''}`}
                        onClick={() => onOpenLightbox(item)}
                      >
                        <td className="p-3 text-center" onClick={(e) => toggleSelect(item.id, e)}>
                          <button className="text-neutral-400 hover:text-white">
                            {isSelected ? <CheckSquare className="w-4 h-4 text-zinc-300" /> : <Square className="w-4 h-4" />}
                          </button>
                        </td>
                        <td className="p-3">
                          <div className="w-10 h-10 rounded-md overflow-hidden bg-neutral-950 border border-neutral-800 shrink-0">
                            {item.type === 'video' ? (
                              item.thumbSrc ? (
                                <img src={item.thumbSrc} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <video src={item.src} className="w-full h-full object-cover" muted preload="metadata" />
                              )
                            ) : (
                              <img src={item.src} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                            )}
                          </div>
                        </td>
                        <td className="p-3 font-sans truncate max-w-xs text-neutral-200">
                          {item.title || item.alt || 'Asset sem título'}
                        </td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded bg-neutral-800 text-neutral-300 text-[10px] uppercase font-bold">
                            {item.type}
                          </span>
                        </td>
                        <td className="p-3 text-neutral-400">
                          {item.width && item.height ? `${item.width}x${item.height}` : 'Auto'}
                        </td>
                        <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            {item.type === 'img' && (
                              <button aria-label="Tratativas & Conversões Pro (Inspector Artista)"
                                onClick={() => {
                                  onWorkspaceChange('artist');
                                  openInspectorFor(item, 'artist');
                                }}
                                className="p-1.5 rounded hover:bg-neutral-800 text-zinc-300 hover:text-zinc-200"
                                title="Tratativas & Conversões Pro (Inspector Artista)"
                              >
                                <Wand2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {workspace === 'artist' && item.type === 'img' && (
                              <button aria-label="Otimizar / Converter WebP & Crop"
                                onClick={() => {
                                  onWorkspaceChange('artist');
                                  openInspectorFor(item, 'artist');
                                }}
                                className="p-1.5 rounded hover:bg-neutral-800 text-zinc-300 hover:text-zinc-200"
                                title="Otimizar / Converter WebP & Crop"
                              >
                                <Crop className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {workspace === 'dev' && (
                              <button aria-label="Dev Tools (HTML, CSS, Base64, Fetchers)"
                                onClick={() => {
                                  onWorkspaceChange('dev');
                                  openInspectorFor(item, 'dev');
                                }}
                                className="p-1.5 rounded hover:bg-neutral-800 text-zinc-300 hover:text-zinc-200"
                                title="Dev Tools (HTML, CSS, Base64, Fetchers)"
                              >
                                <Code className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {(workspace === 'researcher' || item.type === 'video' || item.type === 'hls' || item.type === 'img') && (
                              <button aria-label={item.type === 'video' || item.type === 'hls' ? "Busca Reversa por Frames de Vídeo (Keyframe OSINT)" : "Metabusca Reversa & Dossiê Forense"}
                                onClick={() => {
                                  setReverseSearchInitialCategory('all');
                                  overlays.openDossier({ item, initialTab: 'reverse-search' });
                                }}
                                className="p-1.5 rounded hover:bg-neutral-800 text-zinc-300 hover:text-zinc-200"
                                title={item.type === 'video' || item.type === 'hls' ? "Busca Reversa por Frames de Vídeo (Keyframe OSINT)" : "Metabusca Reversa & Dossiê Forense"}
                              >
                                <Search className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {workspace === 'researcher' && (
                              <button aria-label="Pesquisa Forense & Metadados Estruturados"
                                onClick={() => {
                                  onWorkspaceChange('researcher');
                                  openInspectorFor(item, 'researcher');
                                }}
                                className="p-1.5 rounded hover:bg-neutral-800 text-amber-400 hover:text-amber-300"
                                title="Pesquisa Forense & Metadados Estruturados"
                              >
                                <FileText className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {item.type === 'img' && (
                              <button aria-label="Biometria Facial & Identidade OSINT (I-XRAY Engine)"
                                onClick={() => {
                                  setReverseSearchInitialCategory('facial');
                                  overlays.openDossier({ item, initialTab: 'reverse-search' });
                                }}
                                className="p-1.5 rounded hover:bg-neutral-800 text-neutral-400 hover:text-zinc-200"
                                title="Biometria Facial & Identidade OSINT (I-XRAY Engine)"
                              >
                                <ScanFace className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {item.elementId && (
                              <button aria-label="Espiar no Site" 
                                onClick={() => handleSafePeek(item)}
                                className="p-1.5 rounded hover:bg-neutral-800 text-neutral-400 hover:text-zinc-200"
                                title="Espiar no Site"
                              >
                                <Target className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button aria-label="Baixar"
                              onClick={() => {
                                const a = document.createElement('a');
                                a.href = item.src;
                                a.download = `nexus_${item.id}`;
                                a.target = '_blank';
                                a.click();
                              }}
                              className="p-1.5 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white"
                              title="Baixar"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination Controls for Table */}
          {totalPages > 1 && (
            <div className="px-4 py-2 bg-neutral-950 border-t border-neutral-800 flex items-center justify-between shrink-0 text-xs text-neutral-400 select-none flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="text-neutral-200 font-medium">
                  {totalFiltered === 0 ? '0' : `${startIndex + 1}–${endIndex}`}
                </span>
                <span className="text-neutral-500 text-[11px]">de {totalFiltered} mídias</span>
              </div>

              <div className="flex items-center gap-1">
                <button aria-label="Primeira página"
                  onClick={() => handlePageChange(1)}
                  disabled={safeCurrentPage === 1}
                  className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  title="Primeira página"
                >
                  <ChevronsLeft className="w-4 h-4" />
                </button>
                <button aria-label="Página anterior"
                  onClick={() => handlePageChange(safeCurrentPage - 1)}
                  disabled={safeCurrentPage === 1}
                  className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  title="Página anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-1 mx-1 font-mono text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-zinc-950 text-zinc-300 border border-zinc-800/60 font-bold">
                    {safeCurrentPage}
                  </span>
                  <span className="text-neutral-500">/</span>
                  <span className="text-neutral-400">{totalPages}</span>
                </div>

                <button aria-label="Próxima página"
                  onClick={() => handlePageChange(safeCurrentPage + 1)}
                  disabled={safeCurrentPage === totalPages}
                  className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  title="Próxima página"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button aria-label="Última página"
                  onClick={() => handlePageChange(totalPages)}
                  disabled={safeCurrentPage === totalPages}
                  className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  title="Última página"
                >
                  <ChevronsRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 text-[11px]">
                <span className="text-neutral-500 hidden sm:inline">Por pág:</span>
                <div className="flex items-center bg-neutral-900 border border-neutral-800 rounded-md p-0.5">
                  {[24, 36, 60, -1].map((n) => (
                    <button
                      key={n}
                      onClick={() => {
                        setItemsPerPage(n);
                        setCurrentPage(1);
                        if (tableScrollRef.current) tableScrollRef.current.scrollTop = 0;
                      }}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${
                        itemsPerPage === n
                          ? 'bg-neutral-700 text-white font-bold'
                          : 'text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      {n === -1 ? 'Todos' : n}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
          /* MODO FEED: TikTok / Reels Vertical Snap-Scroll */
          <div className="h-full overflow-y-auto scroll-smooth snap-y snap-mandatory bg-black">
            {filteredList.map((item, idx) => {
              const isSelected = selectedIds.has(item.id);
              return (
                <div
                  key={item.id}
                  className="relative w-full h-full snap-start flex items-center justify-center border-b-2 border-white/10 bg-neutral-950 p-2"
                >
                  {/* Media */}
                  {item.type === 'video' ? (
                    (() => {
                      const ytId = item.originTag === 'youtube_video' || item.videoUrl?.includes('youtube.com') || item.src?.includes('ytimg.com')
                        ? getYouTubeId(item.videoUrl || item.src)
                        : null;

                      if (ytId) {
                        return (
                          <div className="relative w-full h-full max-w-[850px] max-h-[85vh] aspect-video flex items-center justify-center p-2">
                            <iframe
                              src={`https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&enablejsapi=1&rel=0`}
                              title={item.title}
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                              allowFullScreen
                              className="w-full h-full rounded-2xl shadow-2xl border border-neutral-800"
                            />
                          </div>
                        );
                      }

                      return (
                        <FeedVideoPlayer
                          item={item}
                          isFirst={idx === 0}
                          onTriggerPiP={onTriggerPiP}
                          onSyncPlay={onSyncPlay}
                        />
                      );
                    })()
                  ) : (
                    <img
                      src={item.src}
                      alt={item.alt || ''}
                      referrerPolicy="no-referrer"
                      className="max-w-full max-h-full object-contain rounded-lg shadow-2xl"
                    />
                  )}

                  {/* Feed Floating Controls overlay */}
                  <div className="absolute top-4 right-4 flex flex-col gap-2.5 z-20">
                    <button
                      onClick={() => toggleSelect(item.id)}
                      className={`w-9 h-9 rounded-full flex items-center justify-center backdrop-blur-md border transition-colors ${
                        isSelected
                          ? 'bg-zinc-300 text-white border-zinc-200 shadow-sm'
                          : 'bg-neutral-900/80 text-white border-neutral-700 hover:bg-neutral-800'
                      }`}
                      title="Selecionar"
                    >
                      {isSelected ? <CheckSquare className="w-5 h-5 stroke-[2]" /> : <Square className="w-5 h-5" />}
                    </button>

                    {workspace === 'user' && (
                      <button aria-label="Espiar Origem no site"
                        onClick={() => handleSafePeek(item)}
                        className="w-9 h-9 rounded-full bg-white hover:bg-neutral-200 text-neutral-900 font-medium flex items-center justify-center shadow-sm transition-transform hover:scale-105"
                        title="Espiar Origem no site"
                      >
                        <Target className="w-4 h-4" />
                      </button>
                    )}

                    {workspace === 'artist' && item.type === 'img' && (
                      <button aria-label="Abrir no Estúdio de Arte"
                        onClick={(e) => { e.stopPropagation(); onOpenArtStudio(item); }}
                        className="w-9 h-9 rounded-full bg-white hover:bg-neutral-200 text-neutral-900 font-medium flex items-center justify-center shadow-sm transition-transform hover:scale-105"
                        title="Abrir no Estúdio de Arte"
                      >
                        <Palette className="w-4 h-4" />
                      </button>
                    )}

                    {workspace === 'dev' && (
                      <button aria-label="Copiar JSON Payload"
                        onClick={(e) => { 
                          e.stopPropagation(); 
                          navigator.clipboard.writeText(JSON.stringify(item, null, 2));
                          alert('JSON copiado!');
                        }}
                        className="w-9 h-9 rounded-full bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-700 text-yellow-400 flex items-center justify-center shadow-sm transition-transform hover:scale-105"
                        title="Copiar JSON Payload"
                      >
                        <Code className="w-4 h-4" />
                      </button>
                    )}

                    {workspace === 'researcher' && (
                      <button aria-label="Busca Reversa com Google Lens"
                        onClick={(e) => { 
                          e.stopPropagation(); 
                          window.open(`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(item.src)}`, '_blank');
                        }}
                        className="w-9 h-9 rounded-full bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-700 text-zinc-300 flex items-center justify-center shadow-sm transition-transform hover:scale-105"
                        title="Busca Reversa com Google Lens"
                      >
                        <Target className="w-4 h-4" />
                      </button>
                    )}

                    {workspace === 'researcher' && (
                      <button aria-label="Pesquisa Forense & Metadados Estruturados"
                        onClick={(e) => {
                          e.stopPropagation();
                          onWorkspaceChange('researcher');
                          openInspectorFor(item, 'researcher');
                        }}
                        className="w-9 h-9 rounded-full bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-700 text-amber-400 flex items-center justify-center shadow-sm transition-transform hover:scale-105"
                        title="Pesquisa Forense & Metadados Estruturados"
                      >
                        <FileText className="w-4 h-4" />
                      </button>
                    )}

                    {(workspace === 'researcher' || workspace === 'user') && (
                      <button aria-label="Análise com IA"
                        onClick={() => handleAnalyzeAI(item)}
                        className="w-9 h-9 rounded-full bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 flex items-center justify-center shadow-sm transition-transform hover:scale-105"
                        title="Análise com IA"
                      >
                        <Sparkles className="w-4 h-4" />
                      </button>
                    )}

                    <a
                      href={item.postUrl || item.videoUrl || item.src}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-9 h-9 rounded-full bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 flex items-center justify-center shadow-sm transition-transform hover:scale-105"
                      title="Abrir Post / Link em Nova Aba"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>

                  {/* Bottom caption in feed */}
                  <div className="absolute bottom-4 inset-x-4 p-3 rounded-xl bg-neutral-900/90 backdrop-blur-md border border-neutral-800 flex items-center justify-between text-xs shadow-xl">
                    <div className="truncate max-w-[70%]">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-neutral-100">Item #{item.id + 1}</span>
                        <span className="text-neutral-500 text-[11px] uppercase font-mono">{item.type}</span>
                        {item.width && <span className="text-neutral-500 text-[11px]">{item.width}x{item.height}</span>}
                      </div>
                      <p className="text-neutral-400 text-xs truncate mt-0.5">{item.title || item.alt || 'Mídia extraída sem legenda'}</p>
                    </div>

                    <button
                      onClick={() => onOpenLightbox(item)}
                      className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white font-medium text-xs border border-neutral-700 transition-colors"
                    >
                      Cinema
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Raycast Floating Action Island (Docked at Bottom) */}
        <div className="absolute bottom-3 inset-x-0 mx-3 z-30 pointer-events-none">
          <div className="pointer-events-auto rounded-2xl bg-zinc-950/90 backdrop-blur-xl border border-white/10 shadow-2xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs transition-all duration-200">
            {/* Left: Counter & Quick Selection */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 font-medium text-zinc-200">
                {selectedIds.size > 0 ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)]" />
                    <span className="font-semibold text-white">{selectedIds.size}</span>
                    <span className="text-zinc-400 text-[11px]">de {filteredList.length} selecionados</span>
                  </>
                ) : (
                  <>
                    <span className="w-2 h-2 rounded-full bg-zinc-400" />
                    <span className="text-zinc-300 text-[11px]">
                      {filteredList.length} mídias encontradas{hiddenByFilters > 0 ? ` · ${hiddenByFilters} ocultas` : ''}
                    </span>
                  </>
                )}
              </div>

              <span className="text-zinc-600">•</span>

              {selectedIds.size > 0 ? (
                <button
                  onClick={clearSelection}
                  className="text-zinc-400 hover:text-white transition-colors cursor-pointer text-[11px] underline underline-offset-2"
                >
                  Limpar
                </button>
              ) : (
                <button
                  onClick={selectAll}
                  className="text-zinc-400 hover:text-white transition-colors cursor-pointer text-[11px]"
                >
                  Selecionar Todas
                </button>
              )}
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-2">
              {/* Power Tools Popover */}
              <div className="relative" ref={powerMenuRef}>
                <button aria-label="Ferramentas Avançadas (pHash, Auto-Miner, Sniper, Exportações)"
                  onClick={() => setShowPowerMenu(!showPowerMenu)}
                  className={`p-2 rounded-xl border transition-all cursor-pointer ${
                    showPowerMenu
                      ? 'bg-zinc-800 border-white/30 text-white'
                      : 'bg-zinc-900/90 hover:bg-zinc-800 border-white/10 text-zinc-400 hover:text-zinc-200'
                  }`}
                  title="Ferramentas Avançadas (pHash, Auto-Miner, Sniper, Exportações)"
                >
                  <Sliders className="w-3.5 h-3.5" />
                </button>

                {showPowerMenu && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowPowerMenu(false)} />
                    <div className={`absolute bottom-full mb-2 w-56 max-w-[calc(100vw-32px)] max-h-[min(460px,70vh)] overflow-y-auto bg-zinc-900/98 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl p-2 z-50 flex flex-col gap-1 text-[11px] animate-in fade-in slide-in-from-bottom-2 ${
                      powerMenuAlign === 'left' ? 'left-0' : 'right-0'
                    }`}>
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        Ferramentas Avançadas
                      </div>
                      <button
                        onClick={() => { handleDeduplicatePHash(); setShowPowerMenu(false); }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-zinc-800 text-left text-zinc-200 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-zinc-300" />
                        <span>pHash Deduplicação</span>
                      </button>
                      <button
                        onClick={() => { onToggleMining(); setShowPowerMenu(false); }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-zinc-800 text-left text-zinc-200 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Bot className="w-3.5 h-3.5 text-zinc-300" />
                        <span>{isMining ? 'Parar Auto-Miner' : 'Iniciar Auto-Miner'}</span>
                      </button>
                      <button
                        onClick={() => { onToggleSniperMode(); setShowPowerMenu(false); }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-zinc-800 text-left text-zinc-200 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Target className="w-3.5 h-3.5 text-zinc-300" />
                        <span>{isSniperMode ? 'Sair do Sniper' : 'Modo Sniper (Hover)'}</span>
                      </button>
                      <button
                        onClick={() => { onScanNow(); setShowPowerMenu(false); }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-zinc-800 text-left text-zinc-200 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Scan className="w-3.5 h-3.5 text-zinc-300" />
                        <span>Escanear Página Agora</span>
                      </button>
                      <div className="my-1 border-t border-white/10" />
                      <button
                        onClick={() => { handleExportCSV(); setShowPowerMenu(false); }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-zinc-800 text-left text-zinc-200 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-zinc-300" />
                        <span>Exportar Planilha (CSV)</span>
                      </button>
                      <button
                        onClick={() => { handleExportJSON(); setShowPowerMenu(false); }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-zinc-800 text-left text-zinc-200 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Code className="w-3.5 h-3.5 text-zinc-300" />
                        <span>Exportar JSON</span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Primary Action Button: Baixar ZIP */}
              <button
                onClick={handleBatchDownload}
                disabled={isZipping || filteredList.length === 0}
                className="px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-black font-semibold shadow-md flex items-center gap-2 transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:pointer-events-none active:scale-95"
              >
                {isZipping ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Compactando...</span>
                  </>
                ) : zipSuccess ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-black stroke-[3]" />
                    <span>Pronto!</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar {selectedIds.size > 0 ? `(${selectedIds.size})` : 'ZIP'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* 4. Settings Slide-over Drawer */}
        {showSettings && (
          <div className="absolute inset-0 bg-neutral-900/98 backdrop-blur-md z-40 p-5 flex flex-col justify-between overflow-y-auto">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-4">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-neutral-400" />
                  <h3 className="font-semibold text-base text-white">Configurações do Robô</h3>
                </div>
                <button
                  onClick={() => setShowSettings(false)}
                  className="p-1 rounded-md hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Settings Tab Switcher */}
              <div className="flex items-center gap-1 bg-neutral-950 p-1 rounded-lg border border-neutral-800 mb-4">
                <button
                  onClick={() => setSettingsTab('config')}
                  className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    settingsTab === 'config' ? 'bg-white text-black font-semibold shadow-sm' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Filtros & Mineração</span>
                </button>
                <button
                  onClick={() => setSettingsTab('diagnostic')}
                  className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    settingsTab === 'diagnostic' ? 'bg-white text-black font-semibold shadow-sm' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>Diagnóstico & Logs</span>
                </button>
              </div>

              {settingsTab === 'config' ? (
                <div className="space-y-3 text-xs">
                  {/* Deep Mining Toggle */}
                  <div className="flex items-center justify-between p-3 rounded-lg bg-neutral-800/50 border border-neutral-700/50">
                    <div>
                      <label className="font-medium text-sm text-neutral-200 flex items-center gap-2">
                        Deep Miner Inteligente
                      </label>
                      <p className="text-neutral-500 text-[11px] mt-0.5">
                        Clica automaticamente em "Ver mais" e setas de carrosséis.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.deepMining}
                      onChange={(e) => setConfig({ ...config, deepMining: e.target.checked })}
                      className="w-4 h-4 accent-neutral-500 cursor-pointer"
                    />
                  </div>

                  {/* Min Size Resolution Filter */}
                  <div className="p-3 rounded-lg bg-neutral-800/50 border border-neutral-700/50 space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="font-medium text-neutral-200">
                        Filtro de Resolução Mínima
                      </label>
                      <span className="font-mono text-neutral-400">{config.minSize}px</span>
                    </div>
                    <p className="text-neutral-500 text-[11px]">
                      Ignora ícones minúsculos e pixels de rastreamento.
                    </p>
                    <input
                      type="range"
                      min="30"
                      max="500"
                      step="10"
                      value={config.minSize}
                      onChange={(e) => setConfig({ ...config, minSize: Number(e.target.value) })}
                      className="w-full accent-neutral-500 cursor-pointer h-1 bg-neutral-700 rounded-full appearance-none"
                    />
                    <div className="flex justify-between text-[10px] text-neutral-500">
                      <span>30px</span>
                      <span>150px</span>
                      <span>500px</span>
                    </div>
                  </div>

                  {/* Auto-Miner Scroll Distance */}
                  <div className="p-3 rounded-lg bg-neutral-800/50 border border-neutral-700/50 space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="font-medium text-neutral-200">Velocidade de Scroll</label>
                      <span className="font-mono text-neutral-400">{config.scrollSpeed}px/s</span>
                    </div>
                    <input
                      type="range"
                      min="300"
                      max="1600"
                      step="50"
                      value={config.scrollSpeed}
                      onChange={(e) => setConfig({ ...config, scrollSpeed: Number(e.target.value) })}
                      className="w-full accent-neutral-500 cursor-pointer h-1 bg-neutral-700 rounded-full appearance-none"
                    />
                  </div>

                  {/* Memory limit */}
                  <div className="flex items-center justify-between p-3 rounded-lg bg-neutral-800/50 border border-neutral-700/50">
                    <div>
                      <label className="font-medium text-neutral-200">Limite de Mídias (RAM)</label>
                      <p className="text-neutral-500 text-[11px]">Previne travamentos no navegador.</p>
                    </div>
                    <input
                      type="number"
                      value={config.maxMedia}
                      onChange={(e) => setConfig({ ...config, maxMedia: Number(e.target.value) })}
                      className="w-20 px-2 py-1 rounded bg-neutral-900 border border-neutral-700 text-right font-mono outline-none focus:border-neutral-500"
                    />
                  </div>

                  {/* Developer API Webhook */}
                  <div className="p-3 rounded-lg bg-neutral-800/50 border border-neutral-700/50 space-y-3">
                    <div className="flex items-center gap-2 mb-1">
                      <Database className="w-4 h-4 text-neutral-400" />
                      <label className="font-medium text-neutral-200">Sincronização com API (Webhook)</label>
                    </div>
                    <p className="text-neutral-500 text-[11px]">
                      Envie os metadados JSON das mídias extraídas diretamente para o seu backend.
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        type="url"
                        placeholder="https://api.seu-app.com/webhook"
                        className="flex-1 px-3 py-2 rounded bg-neutral-900 border border-neutral-700 text-neutral-200 text-xs outline-none focus:border-zinc-200 font-mono"
                      />
                      <button 
                        className="px-3 py-2 rounded bg-neutral-700 hover:bg-neutral-600 text-white font-medium text-xs transition-colors"
                        onClick={() => alert('Payload JSON será enviado para o Webhook a cada nova extração no modo Auto-Miner.')}
                      >
                        Testar
                      </button>
                    </div>
                  </div>

                  {/* ZIP Compression option */}
                  <div className="flex items-center justify-between p-3 rounded-lg bg-neutral-800/50 border border-neutral-700/50">
                    <div>
                      <label className="font-medium text-neutral-200">Empacotamento ZIP</label>
                      <p className="text-neutral-500 text-[11px]">Evita múltiplos downloads separados.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.zipExport}
                      onChange={(e) => setConfig({ ...config, zipExport: e.target.checked })}
                      className="w-4 h-4 accent-neutral-500 cursor-pointer"
                    />
                  </div>

                  {/* RF-USR-03: conversao de formatos modernos no ZIP */}
                  <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-neutral-800/50 border border-neutral-700/50">
                    <div>
                      <label htmlFor="nexus-convert-format" className="font-medium text-neutral-200">Converter WebP/AVIF no ZIP</label>
                      <p className="text-neutral-500 text-[11px]">Converte ao empacotar; os demais formatos ficam como estão.</p>
                    </div>
                    <select
                      id="nexus-convert-format"
                      data-testid="zip-convert-format"
                      value={config.convertModernFormats || 'original'}
                      onChange={(e) => setConfig({ ...config, convertModernFormats: e.target.value as 'original' | 'png' | 'jpeg' })}
                      className="px-2 py-1 rounded bg-neutral-900 border border-neutral-700 text-neutral-100 text-xs"
                    >
                      <option value="original">Manter original</option>
                      <option value="png">Converter para PNG</option>
                      <option value="jpeg">Converter para JPEG</option>
                    </select>
                  </div>
                </div>
              ) : (
                /* TAB 2: DIAGNÓSTICO & LOGS EM TEMPO REAL */
                <div className="space-y-4 text-xs">
                  {/* Health Cards */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800 flex flex-col gap-1">
                      <div className="flex items-center gap-1.5 text-emerald-400 font-bold text-[11px]">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Content Script Bridge</span>
                      </div>
                      <span className="text-[10px] text-neutral-400">
                        {isEmbedded ? 'Conectado (Iframe Chrome MV3)' : 'Modo Simulador Web'}
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800 flex flex-col gap-1">
                      <div className="flex items-center gap-1.5 text-zinc-300 font-bold text-[11px]">
                        <Activity className="w-3.5 h-3.5" />
                        <span>Mídias Coletadas</span>
                      </div>
                      <span className="text-[10px] text-neutral-400 font-mono">
                        {mediaList.length} itens ({counts.img} img / {counts.video} vid / {counts.gif} gif)
                      </span>
                    </div>
                  </div>

                  {/* Stream Sniffer Report */}
                  <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800 space-y-2">
                    <h5 className="font-bold text-neutral-200 text-xs flex items-center justify-between">
                      <span>Streams & Protocolos Especiais</span>
                      <span className="text-[10px] text-zinc-300 font-mono">
                        {mediaList.filter(m => m.src.includes('.m3u8')).length} HLS
                      </span>
                    </h5>
                    <div className="text-[11px] text-neutral-400 space-y-1">
                      <p>• Streams HLS (.m3u8): <span className="text-white font-mono">{mediaList.filter(m => m.src.includes('.m3u8')).length}</span></p>
                      <p>• Elementos Canvas Extraídos: <span className="text-white font-mono">{mediaList.filter(m => m.originTag === 'canvas').length}</span></p>
                      <p>• Vídeos Diretos (.mp4/.webm): <span className="text-white font-mono">{mediaList.filter(m => m.type === 'video' && !m.src.includes('.m3u8')).length}</span></p>
                      <p>• Anti-Hotlink & CORS: <span className="text-emerald-400 font-bold">Ativo (no-referrer + DNR)</span></p>
                    </div>
                  </div>

                  {/* Diagnostic Actions */}
                  <div className="space-y-2">
                    <button
                      onClick={() => {
                        const report = {
                          timestamp: new Date().toISOString(),
                          userAgent: navigator.userAgent,
                          isEmbedded,
                          viewMode,
                          totalItems: mediaList.length,
                          counts,
                          hlsCount: mediaList.filter(m => m.src.includes('.m3u8')).length,
                          canvasCount: mediaList.filter(m => m.originTag === 'canvas').length,
                          config,
                        };
                        navigator.clipboard.writeText(JSON.stringify(report, null, 2));
                        setCopiedDiag(true);
                        setTimeout(() => setCopiedDiag(false), 2500);
                      }}
                      className="w-full py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                    >
                      {copiedDiag ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400">Relatório Copiado com Sucesso!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-zinc-300" />
                          <span>Copiar Relatório de Saúde do Sistema (JSON)</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={() => {
                        onScanNow();
                        alert('Varredura completa disparada no DOM hospedeiro!');
                      }}
                      className="w-full py-2 rounded-lg bg-zinc-200 hover:bg-zinc-300 text-black font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-md"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Forçar Re-Scan Completo Agora</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => setShowSettings(false)}
              className="w-full py-2.5 rounded-lg bg-white hover:bg-neutral-200 text-neutral-900 font-semibold text-sm transition-transform active:scale-95 mt-4"
            >
              Concluir
            </button>
          </div>
        )}

        {/* 5. AI Vision Multimodal Inspection & Prompt Studio Modal */}
        {showAiModal && activeAiMedia && (
          <div className="absolute inset-0 bg-neutral-950/98 backdrop-blur-xl z-50 p-5 flex flex-col justify-between overflow-y-auto custom-scrollbar">
            <div>
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-neutral-800 mb-4">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-zinc-200/10 border border-zinc-200/20 flex items-center justify-center">
                    <Sparkles className="w-4 h-4 text-zinc-300" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      Nexus Vision Multimodal
                      {!aiLoading && !aiError && activeAiSource && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-900/40 text-zinc-200 border border-zinc-700/50">
                          {activeAiSource}
                        </span>
                      )}
                    </h3>
                  </div>
                </div>
                <button
                  onClick={() => setShowAiModal(false)}
                  className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {aiLoading ? (
                <div className="py-20 flex flex-col items-center justify-center text-center">
                  <div className="relative mb-4">
                    <RefreshCw className="w-8 h-8 text-zinc-300 animate-spin" />
                    <Sparkles className="w-3.5 h-3.5 text-zinc-200 absolute -top-1 -right-1 animate-pulse" />
                  </div>
                  <p className="text-sm font-semibold text-neutral-100">Analisando Mídia com Visão Computacional...</p>
                  <p className="text-xs text-neutral-400 mt-1.5 max-w-xs leading-relaxed">
                    Decodificando composição, paleta cromática e gerando engenharia reversa de prompts (Midjourney & Flux).
                  </p>
                </div>
              ) : aiError ? (
                <div role="alert" className="py-12 flex flex-col items-center justify-center text-center">
                  <AlertTriangle className="w-8 h-8 text-amber-400 mb-3" />
                  <p className="text-sm font-semibold text-neutral-100">Análise de IA indisponível</p>
                  <p className="text-xs text-neutral-300 mt-1.5 max-w-xs leading-relaxed">{aiError.message}</p>
                  {aiError.code && (
                    <p className="text-[10px] font-mono text-neutral-500 mt-2">Código: {aiError.code}</p>
                  )}
                  <button
                    onClick={() => handleAnalyzeAI(activeAiMedia)}
                    className="mt-4 px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-xs font-medium flex items-center gap-1.5 transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Tentar novamente</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Media Header Card */}
                  <div className="flex items-center gap-3.5 bg-neutral-900/80 p-3 rounded-xl border border-neutral-800">
                    <img
                      src={activeAiMedia.src}
                      alt=""
                      className="w-16 h-16 object-cover rounded-lg border border-neutral-800 shrink-0 shadow-md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-zinc-200/10 text-zinc-300 border border-zinc-200/20">
                          {activeAiAnalysis?.category || 'Sem categoria'}
                        </span>
                        {activeAiAnalysis?.detectedObjects && activeAiAnalysis.detectedObjects.length > 0 && (
                          <span className="text-[10px] text-neutral-400 truncate">
                            {activeAiAnalysis.detectedObjects.slice(0, 2).join(', ')}
                          </span>
                        )}
                      </div>
                      <h4 className="font-medium text-neutral-200 text-xs line-clamp-2 leading-relaxed">
                        {activeAiAnalysis?.caption || 'Nenhuma legenda retornada pela análise.'}
                      </h4>
                    </div>
                  </div>

                  {/* Interactive Palette */}
                  {activeAiAnalysis?.palette && activeAiAnalysis.palette.length > 0 && (
                    <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800/80">
                      <div className="flex items-center justify-between mb-2">
                        <h5 className="text-[11px] font-semibold text-neutral-300 flex items-center gap-1.5">
                          <Palette className="w-3.5 h-3.5 text-zinc-300" />
                          <span>Paleta Cromática Dominante (Clique para Copiar HEX)</span>
                        </h5>
                        {copiedHex && (
                          <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                            <Check className="w-3 h-3" /> Copiado: {copiedHex}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-5 gap-2">
                        {activeAiAnalysis.palette.map((color, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(color);
                              setCopiedHex(color);
                              setTimeout(() => setCopiedHex(null), 2000);
                            }}
                            className="group flex flex-col items-center gap-1.5 p-1.5 rounded-lg hover:bg-neutral-800/60 transition-all border border-transparent hover:border-neutral-700 active:scale-95"
                            title={`Copiar ${color}`}
                          >
                            <span
                              className="w-full h-8 rounded-md border border-neutral-700/80 shadow-sm transition-transform group-hover:scale-105"
                              style={{ backgroundColor: color }}
                            />
                            <span className="font-mono text-[10px] text-neutral-400 group-hover:text-white transition-colors">
                              {color}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Image-to-Prompt Reverse Engineering */}
                  {activeAiAnalysis?.imageToPrompt && (
                    <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800/80 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <Terminal className="w-3.5 h-3.5 text-zinc-300" />
                          <h5 className="text-[11px] font-semibold text-neutral-300">
                            Engenharia Reversa (Image-to-Prompt)
                          </h5>
                        </div>
                        <div className="flex rounded-lg bg-neutral-950 p-0.5 border border-neutral-800">
                          <button
                            onClick={() => setSelectedPromptTab('midjourney')}
                            className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                              selectedPromptTab === 'midjourney'
                                ? 'bg-neutral-800 text-white'
                                : 'text-neutral-400 hover:text-neutral-200'
                            }`}
                          >
                            Midjourney v6
                          </button>
                          <button
                            onClick={() => setSelectedPromptTab('flux')}
                            className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                              selectedPromptTab === 'flux'
                                ? 'bg-neutral-800 text-white'
                                : 'text-neutral-400 hover:text-neutral-200'
                            }`}
                          >
                            Flux.1 / SDXL
                          </button>
                        </div>
                      </div>

                      <div className="relative">
                        <div className="p-2.5 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] font-mono text-neutral-300 leading-relaxed max-h-24 overflow-y-auto custom-scrollbar select-all">
                          {selectedPromptTab === 'midjourney'
                            ? activeAiAnalysis.imageToPrompt.midjourney
                            : activeAiAnalysis.imageToPrompt.flux}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const promptText =
                              selectedPromptTab === 'midjourney'
                                ? activeAiAnalysis?.imageToPrompt?.midjourney
                                : activeAiAnalysis?.imageToPrompt?.flux;
                            if (promptText) {
                              navigator.clipboard.writeText(promptText);
                              setCopiedPrompt(selectedPromptTab);
                              setTimeout(() => setCopiedPrompt(null), 2500);
                            }
                          }}
                          className="absolute top-2 right-2 px-2 py-1 rounded bg-neutral-800/90 hover:bg-neutral-700 text-white border border-neutral-700 text-[10px] font-medium flex items-center gap-1 transition-all shadow-md active:scale-95"
                        >
                          {copiedPrompt === selectedPromptTab ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span className="text-emerald-400">Copiado!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 text-neutral-400" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Semantic Tags */}
                  <div>
                    <h5 className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider mb-2">
                      Tags Semânticas (Clique para Filtrar)
                    </h5>
                    <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                      {activeAiAnalysis?.tags?.map((tag, i) => (
                        <button
                          key={i}
                          onClick={() => {
                            setSearchQuery(tag);
                            setShowAiModal(false);
                          }}
                          className="px-2 py-1 rounded-md bg-neutral-900 text-neutral-300 text-xs border border-neutral-800 hover:border-neutral-600 hover:text-white transition-colors font-medium flex items-center gap-1"
                        >
                          <span className="text-neutral-500">#</span>
                          <span>{tag}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Actions */}
            <div className="pt-4 border-t border-neutral-800/80 flex items-center gap-2">
              {activeAiMedia.type === 'img' && (
                <button
                  onClick={() => {
                    onOpenArtStudio(activeAiMedia);
                    setShowAiModal(false);
                  }}
                  className="flex-1 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
                >
                  <Palette className="w-3.5 h-3.5 text-neutral-400" />
                  <span>Abrir no Estúdio de Arte</span>
                </button>
              )}
              <button
                onClick={() => setShowAiModal(false)}
                className="flex-1 py-2 rounded-lg bg-white hover:bg-neutral-200 text-neutral-950 font-semibold text-xs transition-colors shadow-sm"
              >
                Concluir
              </button>
            </div>
          </div>
        )}

        {/* 6-7. Dossie e Inspector: renderizados uma unica vez pelo OverlayProvider */}

        {/* 8. Command Palette Modal (⌘K / Ctrl+K) */}
        {commandPaletteEverOpenedRef.current && (
          <React.Suspense fallback={isCommandPaletteOpen ? <DockLazyLoading /> : null}>
            <CommandPaletteModal
              isOpen={isCommandPaletteOpen}
              onClose={() => setIsCommandPaletteOpen(false)}
              onSelectWorkspace={onWorkspaceChange}
              onBatchZipDownload={handleBatchDownload}
              onToggleMining={onToggleMining}
              isMining={isMining}
              onFilterType={(type) => handleFilterChange(type)}
              onDeduplicatePHash={handleDeduplicatePHash}
              onOpenKnowledgeModal={() => {
                setQuotesMedia(null);
                setIsQuotesOpen(true);
              }}
            />
          </React.Suspense>
        )}

        {/* 9. Busca de citacoes (Wikiquote / Wikidata) */}
        {quotesEverOpenedRef.current && (
          <React.Suspense fallback={isQuotesOpen ? <DockLazyLoading /> : null}>
            <KnowledgeQuotesModal
              isOpen={isQuotesOpen}
              onClose={() => setIsQuotesOpen(false)}
              associatedMedia={quotesMedia}
            />
          </React.Suspense>
        )}

        {/* Visual Resize Grips for Non-Embedded (Desktop / Web Simulator) */}
        {!isEmbedded && (
          <>
            {/* Bottom-right grip */}
            <div
              onMouseDown={(e) => handleResizeStart('se', e)}
              className="absolute bottom-0 right-0 w-4 h-4 cursor-se-resize z-50 group/grip flex items-end justify-end p-0.5 select-none"
              title="Arraste para redimensionar livremente"
            >
              <div className="w-2.5 h-2.5 border-r-2 border-b-2 border-zinc-300/70 group-hover/grip:border-zinc-200 rounded-br-sm" />
            </div>
            {/* Bottom border grip */}
            <div
              onMouseDown={(e) => handleResizeStart('s', e)}
              className="absolute bottom-0 left-4 right-4 h-1.5 cursor-s-resize z-40 hover:bg-zinc-200/40 transition-colors select-none"
            />
            {/* Right border grip */}
            <div
              onMouseDown={(e) => handleResizeStart('e', e)}
              className="absolute top-10 bottom-4 right-0 w-1.5 cursor-e-resize z-40 hover:bg-zinc-200/40 transition-colors select-none"
            />
          </>
        )}
      </div>
    </div>
  );
};
