import React, { useState, useEffect, useRef, useMemo } from 'react';
import { MediaItem, ViewMode, MediaType, ExtractorConfig, RepostGroup } from '../types';
import {
  Settings, X, Download, ExternalLink, SquareCheck,
  FileSpreadsheet, FileJson, Sparkles, SlidersHorizontal, RefreshCw, RotateCcw, LoaderCircle,
  Volume2, VolumeX, Check, Copy, TriangleAlert, Command, Palette,
  Table, Rows3, LayoutGrid, Activity, ShieldCheck,
  ChevronDown, ChevronsDown,
  Play, Search, ScanSearch, ArrowUpDown, Info, LocateFixed, Pencil,
  CopyMinus, Ellipsis, MousePointerClick, PictureInPicture2, ImageOff,
  Link as LinkIcon
} from 'lucide-react';
import type Hls from 'hls.js';
import { fingerprintImage } from '../utils/imageFingerprint';
import { matchesMediaQuery, matchesTypeFilter, mediaKind, fileExtension } from '../utils/mediaSearch';
import { groupMediaByAuthor, type AuthorGroup } from '../utils/authorIdentity';
import { buildRepostGroups } from '../utils/repostClusters';
import {
  groupMediaByDestination,
  countDestinationGroups,
  destinationOf,
  DESTINATION_GROUP_LABELS,
  type DestinationGroup,
} from '../utils/linkDestination';
import { convertBlobToFormat, extensionForMime, isConvertibleModernFormat } from '../utils/imageConvert';
import { toCsv } from '../utils/csvExport';
import { buildLoraCaption, pairedCaptionName } from '../utils/loraCaption';
import { hostTargetOrigin } from '../extension/hostMessaging';

// Code-splitting: bibliotecas pesadas e modais so sao baixados quando usados.
// hls.js (~1,4 MB nao minificado) so carrega ao reproduzir um stream .m3u8;
// jszip so carrega no download em lote com ZIP;
// semanticSearch.ts (Transformers.js + onnxruntime-web, varios MB) so carrega quando a
// busca semantica por IA e ativada.
const loadHls = (): Promise<typeof Hls> => import('hls.js').then((m) => m.default);
const loadJSZip = () => import('jszip').then((m) => m.default);
let semanticSearchModuleLoaded = false;
const loadSemanticSearch = () =>
  import('../services/ai/semanticSearch').then((m) => {
    semanticSearchModuleLoaded = true;
    return m.searchMediaSemantically;
  });
// So invalida o cache de embeddings se o modulo ja foi carregado (evita baixar o modulo so
// para limpar um cache que, se nunca foi usado, ja esta vazio).
const invalidateSemanticCacheIfLoaded = (id?: string | number) => {
  if (!semanticSearchModuleLoaded) return;
  import('../services/ai/semanticSearch').then((m) => m.invalidateEmbeddingCache(id));
};
// Desligar a IA semantica devolve na hora a memoria do modelo (worker encerrado)
const releaseSemanticModelIfLoaded = () => {
  if (!semanticSearchModuleLoaded) return;
  import('../services/ai/semanticSearch').then((m) => m.releaseSemanticModel());
};

import { useOverlays } from './overlays/OverlayProvider';
import { ThemeSetting } from './ThemeSetting';
const KnowledgeQuotesModal = React.lazy(() =>
  import('./KnowledgeQuotesModal').then((m) => ({ default: m.KnowledgeQuotesModal }))
);
const CommandPaletteModal = React.lazy(() =>
  import('./CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal }))
);

const DockLazyLoading: React.FC = () => (
  <div
    className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[9999] px-3 py-1.5 rounded-md bg-neutral-900/90 border border-neutral-800 text-xs text-neutral-400 pointer-events-none"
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
  isSniperMode: boolean;
  onToggleSniperMode: () => void;
  /** Perfil usado so para abrir os Detalhes da midia na aba certa; nao muda os botoes do painel. */
  workspace: 'user' | 'artist' | 'dev' | 'researcher';
  onWorkspaceChange: (ws: 'user' | 'artist' | 'dev' | 'researcher') => void;
  onOpenArtStudio: (item: MediaItem) => void;
  isEmbedded?: boolean;
  /** Abas Mídias/Investigar, renderizadas a esquerda do cabecalho unico. */
  viewSwitcher?: React.ReactNode;
}

const getYouTubeId = (url?: string) => {
  if (!url) return null;
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|shorts\/|watch\?v=|&v=)([^#&?]*).*/;
  const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : null;
};

// Rotulo legivel do tipo interno da midia (nunca mostrar 'img'/'video' crus na tela)
const TYPE_LABEL: Record<string, string> = { img: 'Imagem', video: 'Vídeo', gif: 'GIF', svg: 'SVG', hls: 'Streaming' };
const typeLabel = (type: string) => TYPE_LABEL[type] || type;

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
          <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-zinc-950/90 text-zinc-200 border border-zinc-700/60 mb-2">
            Vídeo protegido • {item.sourceDomain || 'rede social'}
          </span>
          <h4 className="text-sm font-bold text-white mb-2 leading-snug line-clamp-2">
            {item.title || 'Vídeo de rede social'}
          </h4>
          <p className="text-xs text-neutral-400 leading-relaxed mb-5">
            O site {item.sourceDomain || 'de origem'} não deixa reproduzir este vídeo aqui. Assista em uma janela flutuante ou na própria página:
          </p>

          <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full">
            {onTriggerPiP && (
              <button
                onClick={() => onTriggerPiP(item.elementId)}
                className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-zinc-200 to-zinc-300 hover:from-zinc-300 hover:to-zinc-200 text-neutral-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-zinc-950/50 transition-all transform active:scale-95 cursor-pointer"
                title="Janela flutuante"
              >
                <PictureInPicture2 className="w-4 h-4" />
                <span>Janela flutuante</span>
              </button>
            )}

            {onSyncPlay && (
              <button
                onClick={() => onSyncPlay(item.elementId)}
                className="w-full py-2.5 px-3 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 border border-neutral-700 transition-colors active:scale-95 cursor-pointer"
                title="Tocar na página"
              >
                <Play className="w-4 h-4 text-zinc-300" />
                <span>Tocar na página</span>
              </button>
            )}
          </div>

          {(item.postUrl || item.videoUrl) && (
            <a
              href={item.postUrl || item.videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 text-xs text-neutral-500 hover:text-zinc-300 flex items-center gap-1 transition-colors"
            >
              <span>Abrir em nova aba</span>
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
          <span>Ativar som</span>
        </button>
      )}

      {/* Floating Quick Action overlay (Audio, PiP, Sync) */}
      <div className="absolute bottom-4 left-4 flex items-center gap-1.5 z-20 bg-neutral-900/90 backdrop-blur-md p-1.5 rounded-lg border border-neutral-800 shadow-xl opacity-90 hover:opacity-100 transition-opacity">
        <button
          onClick={handleToggleMute}
          className={`px-2 py-1 rounded text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer ${
            isMuted ? 'bg-zinc-950/80 text-zinc-200 border border-zinc-800/60' : 'bg-neutral-800 hover:bg-neutral-700 text-zinc-200'
          }`}
          title={isMuted ? "Ativar som" : "Silenciar"}
        >
          {isMuted ? <VolumeX className="w-3 h-3 text-zinc-300" /> : <Volume2 className="w-3 h-3 text-zinc-300" />}
          <span>{isMuted ? 'Sem som' : 'Com som'}</span>
        </button>

        {onTriggerPiP && (
          <button
            onClick={() => onTriggerPiP(item.elementId)}
            className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
            title="Janela flutuante"
          >
            <PictureInPicture2 className="w-3 h-3 text-zinc-300" />
            <span>Janela flutuante</span>
          </button>
        )}
        {onSyncPlay && (
          <button
            onClick={() => onSyncPlay(item.elementId)}
            className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
            title="Tocar na página"
          >
            <Play className="w-3 h-3 text-zinc-300" />
            <span>Tocar na página</span>
          </button>
        )}
      </div>
    </div>
  );
};

type GroupMode = 'none' | 'author' | 'destination' | 'reposts';

/** Um bloco da grade/tabela: sem cabecalho (lista plana) ou com o cabecalho do seu agrupamento. */
type MediaBlock = {
  key: string;
  items: MediaItem[];
  header:
    | null
    | { kind: 'author'; group: AuthorGroup }
    | { kind: 'no-author' }
    | { kind: 'destination'; group: DestinationGroup }
    | { kind: 'repost'; group: RepostGroup }
    | { kind: 'no-repost' };
};

/** data-testid do cabecalho de cada tipo de bloco (usado pelos testes de ponta a ponta). */
function blockTestId(header: NonNullable<MediaBlock['header']>): string {
  if (header.kind === 'author') return 'author-group';
  if (header.kind === 'no-author') return 'author-group-none';
  if (header.kind === 'repost') return 'repost-group';
  if (header.kind === 'no-repost') return 'repost-group-none';
  return 'destination-group';
}

function blockLabel(header: NonNullable<MediaBlock['header']>): string {
  if (header.kind === 'author') return header.group.label;
  if (header.kind === 'no-author') return 'Sem autor identificado';
  if (header.kind === 'repost') return `Mesma imagem, ${header.group.size} vezes`;
  if (header.kind === 'no-repost') return 'Sem cópia nesta lista';
  return header.group.kind === 'external' ? header.group.site : DESTINATION_GROUP_LABELS[header.group.kind];
}

/** Conteudo do cabecalho de um grupo; a grade e a tabela so mudam o invólucro. */
const BlockHeaderContent: React.FC<{ block: MediaBlock }> = ({ block }) => {
  const header = block.header;
  if (!header) return null;
  const label = blockLabel(header);
  const count = <span className="text-xs text-neutral-500 shrink-0 ml-auto">{block.items.length} mídia(s)</span>;

  if (header.kind === 'no-author' || header.kind === 'no-repost') {
    return (
      <>
        <span className="text-xs font-semibold text-neutral-400 truncate">{label}</span>
        {count}
      </>
    );
  }

  if (header.kind === 'repost') {
    const group = header.group;
    const earliest = group.copies.find((c) => c.isEarliest);
    return (
      <>
        <CopyMinus className="w-3.5 h-3.5 text-zinc-300 shrink-0" aria-hidden="true" />
        <span className="text-xs font-semibold text-neutral-100 truncate">{label}</span>
        <span className="text-xs text-neutral-500 truncate">
          {group.distinctAuthors > 0 ? `${group.distinctAuthors} autor(es)` : 'autor não identificado'}
        </span>
        <span
          className="text-xs text-neutral-400 truncate"
          title="Entre as mídias capturadas nesta lista. Não prova quem publicou primeiro na internet."
        >
          {earliest
            ? `Mais antiga: ${earliest.authorName || 'autor não identificado'}`
            : 'Não dá para saber quem postou primeiro'}
        </span>
        {count}
      </>
    );
  }

  if (header.kind === 'author') {
    const group = header.group;
    return (
      <>
        {group.avatar ? (
          <img src={group.avatar} alt="" className="w-5 h-5 rounded-full object-cover border border-white/10 shrink-0" />
        ) : (
          <div className="w-5 h-5 rounded-full bg-neutral-800 border border-neutral-700 flex items-center justify-center text-neutral-300 text-xs font-bold shrink-0">
            {(label || 'U').trim()[0] || 'U'}
          </div>
        )}
        <span className="text-xs font-semibold text-neutral-100 truncate" title={label}>{label}</span>
        {group.handle && <span className="text-xs text-neutral-500 font-mono truncate">{group.handle}</span>}
        {count}
        {group.profileUrl && (
          <a
            href={group.profileUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Abrir perfil de ${label}`}
            title={`Abrir perfil de ${label}`}
            className="text-neutral-400 hover:text-white shrink-0"
          >
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </>
    );
  }

  const group = header.group;
  // Encurtador esconde o destino final; seguir o redirecionamento exigiria acessar a rede.
  const hint = group.kind === 'shortener'
    ? 'O destino final fica escondido pelo encurtador'
    : group.kind === 'internal'
      ? 'Links para outras páginas deste mesmo site'
      : group.kind === 'none'
        ? 'Mídias que não levam a lugar nenhum'
        : `Mídias que levam a ${group.site}`;
  return (
    <>
      <LinkIcon className={`w-3.5 h-3.5 shrink-0 ${group.kind === 'external' ? 'text-zinc-300' : 'text-neutral-500'}`} aria-hidden="true" />
      <span
        className={`text-xs font-semibold truncate ${group.kind === 'external' ? 'text-neutral-100 font-mono' : 'text-neutral-400'}`}
        title={hint}
      >
        {label}
      </span>
      {group.trackedCount > 0 && (
        <span
          className="text-xs text-amber-300 shrink-0"
          title="O link tem parâmetro de rastreamento (utm, fbclid...). Isso não prova que é anúncio."
        >
          {group.trackedCount} com rastreamento
        </span>
      )}
      {count}
    </>
  );
};

/** Cabecalho de grupo na grade. */
const GroupHeader: React.FC<{ block: MediaBlock }> = ({ block }) => {
  if (!block.header) return null;
  return (
    <div
      data-testid={blockTestId(block.header)}
      role="group"
      aria-label={`Mídias: ${blockLabel(block.header)}`}
      className="flex items-center gap-2 mb-2 pb-1.5 border-b border-white/5"
    >
      <BlockHeaderContent block={block} />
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
  isSniperMode,
  onToggleSniperMode,
  workspace,
  onWorkspaceChange,
  onOpenArtStudio,
  isEmbedded = false,
  viewSwitcher,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('gallery');
  // Um agrupamento por vez: autor e destino juntos aninhariam grupos e nao cabem num painel de 640px.
  const [groupMode, setGroupMode] = useState<GroupMode>('none');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [isSemanticSearchOn, setIsSemanticSearchOn] = useState<boolean>(false);
  const [semanticScores, setSemanticScores] = useState<Map<string | number, number>>(new Map());
  const [semanticError, setSemanticError] = useState<string | null>(null);
  const [isSearchingSemantics, setIsSearchingSemantics] = useState<boolean>(false);
  const [showPowerMenu, setShowPowerMenu] = useState<boolean>(false);
  const [currentFilter, setCurrentFilter] = useState<string>('all');
  const [gridSize, setGridSize] = useState<number>(140);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [settingsTab, setSettingsTab] = useState<'config' | 'diagnostic'>('config');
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

  const [minerPausedAlert, setMinerPausedAlert] = useState<boolean>(false);
  // Area rolavel unica (grade, tabela e lista), entre o cabecalho e o rodape
  const gridScrollRef = useRef<HTMLDivElement>(null);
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
  // Copias da mesma imagem, calculadas por "Encontrar repetidas" (derivado, nao capturado).
  const [repostById, setRepostById] = useState<Map<number, RepostGroup>>(() => new Map());
  const mediaList = useMemo<MediaItem[]>(
    () =>
      rawMediaList.map((m) => {
        const analysis = aiAnalysisById[m.id];
        const repost = repostById.get(m.id);
        if (!analysis && !repost) return m;
        return { ...m, ...(analysis ? { aiAnalysis: analysis } : {}), ...(repost ? { repostGroup: repost } : {}) };
      }),
    [rawMediaList, aiAnalysisById, repostById]
  );
  const activeAiAnalysis = activeAiMedia
    ? aiAnalysisById[activeAiMedia.id] ?? activeAiMedia.aiAnalysis
    : undefined;
  const activeAiSource = activeAiMedia ? aiSourceById[activeAiMedia.id] : undefined;
  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [zipSuccess, setZipSuccess] = useState<boolean>(false);
  // Progresso real do ZIP e aviso na propria interface (antes: caixas nativas do navegador e falhas silenciosas)
  const [zipProgress, setZipProgress] = useState<{ done: number; total: number } | null>(null);
  const [dockNotice, setDockNotice] = useState<{ text: string; tone: 'ok' | 'error' | 'info'; details?: string[] } | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showDockNotice = (text: string, tone: 'ok' | 'error' | 'info' = 'info', details?: string[]) => {
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    setDockNotice({ text, tone, details });
    // Erros e resumos com falhas ficam ate o usuario fechar; sucesso some sozinho
    if (tone !== 'error' && !(details && details.length)) {
      noticeTimerRef.current = setTimeout(() => setDockNotice(null), 4000);
    }
  };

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
      onDownload: handleDownloadOne,
      onAnalyzeAI: handleAnalyzeAI,
      onTriggerPiP,
      onOpenKnowledgeModal: () => {
        setQuotesMedia(target);
        setIsQuotesOpen(true);
      },
    });
  // Detalhes da midia: imagens abrem na aba Criacao (como antes, onde fica a transparencia); demais no perfil atual
  const openDetailsFor = (target: MediaItem) => {
    const ws: typeof workspace = target.type === 'img' ? 'artist' : workspace;
    if (ws !== workspace) onWorkspaceChange(ws);
    openInspectorFor(target, ws);
  };
  // Botoes de acao do card: alvo minimo de 24x24 px e anel de foco visivel
  const cardActionClass =
    'w-6 h-6 shrink-0 rounded-md bg-black/70 hover:bg-white hover:text-black text-zinc-100 border border-white/20 backdrop-blur-md flex items-center justify-center cursor-pointer shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';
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
      // So a janela que embute o dock (content.js) ou o proprio app podem pedir a captura
      if (event.source !== window.parent && event.source !== window) return;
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
      setDedupNotification('Encontrar repetidas: são necessárias ao menos 2 imagens.');
      setTimeout(() => setDedupNotification(null), 3500);
      return;
    }
    setIsDeduplicating(true);
    setDedupNotification(`Comparando ${candidates.length} imagens...`);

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

    // Antes o resultado virava so um aviso com a contagem; agora cada copia fica marcada no card,
    // com quem mais a publicou e qual copia e a mais antiga entre as capturadas.
    const groups = buildRepostGroups(candidates, hashed);
    setRepostById(groups);
    const clusterCount = new Set(groups.values()).size;
    const duplicates = groups.size - clusterCount;
    const unreadableNote = unreadable > 0 ? ` ${unreadable} não puderam ser lidas (o site bloqueou o acesso).` : '';
    setDedupNotification(
      hashed.length === 0
        ? `Nenhuma imagem pôde ser lida: o site bloqueou o acesso.${candidates.length > 0 ? ' Inicie o servidor Nexus e tente de novo.' : ''}`
        : clusterCount === 0
          ? `Nenhuma imagem repetida entre ${hashed.length} analisadas.${unreadableNote}`
          : `${duplicates} cópia(s) de ${clusterCount} imagem(ns) entre ${hashed.length} analisadas, marcadas com "Repetida". Nada foi removido.${unreadableNote}`
    );
    setIsDeduplicating(false);
    setTimeout(() => setDedupNotification(null), 7000);
  };

  /**
   * Busca o arquivo real de uma midia: data:/blob: direto; senao proxy do servidor Nexus,
   * depois a URL direta e, se a versao de alta resolucao nao existir, a miniatura exibida na pagina.
   * Usado pelo ZIP e pelo "Baixar" de cada card.
   */
  const fetchMediaBlob = async (item: MediaItem): Promise<Blob> => {
    let blob: Blob;
    if (item.src.startsWith('data:') || item.src.startsWith('blob:')) {
      const localRes = await fetch(item.src);
      blob = await localRes.blob();
    } else {
      // Fetch proxy to avoid CORS in browser sandbox
      const res = await fetch(apiUrl(`/api/proxy-media?url=${encodeURIComponent(item.src)}`)).catch(() => null);
      if (res?.ok) {
        blob = await res.blob();
      } else {
        const directRes = await fetch(item.src);
        if (!directRes.ok && item.thumbSrc && item.thumbSrc !== item.src) {
          // Versao de alta resolucao inferida nao existe (ex.: i.redd.it): usa a imagem exibida na pagina
          const thumbRes = await fetch(item.thumbSrc);
          if (!thumbRes.ok) throw new Error(`o site respondeu ${thumbRes.status}`);
          blob = await thumbRes.blob();
        } else {
          if (!directRes.ok) throw new Error(`o site respondeu ${directRes.status}`);
          blob = await directRes.blob();
        }
      }
    }
    if (!blob.size) throw new Error('arquivo vazio');
    return blob;
  };

  // "Baixar" de uma midia: baixa na hora, sem selecao e sem abrir outra tela (HLS vira MP4 real)
  const [downloadingIds, setDownloadingIds] = useState<Set<number>>(new Set());
  const handleDownloadOne = async (item: MediaItem) => {
    if (downloadingIds.has(item.id)) return;
    setDownloadingIds((prev) => new Set(prev).add(item.id));
    let conversionNote = '';
    try {
      let blob: Blob;
      let ext = '';
      const hlsSource = [item.videoUrl, item.src].find((u) => u && /\.m3u8(\?|#|$)/i.test(u));
      if (hlsSource) {
        showDockNotice('Convertendo o vídeo em MP4...', 'info');
        const { convertHlsToMp4 } = await import('../utils/hlsToMp4');
        blob = (await convertHlsToMp4(hlsSource)).blob;
        ext = 'mp4';
      } else {
        blob = await fetchMediaBlob(item);
        const conversionTarget = config.convertModernFormats === 'png' ? 'image/png' : config.convertModernFormats === 'jpeg' ? 'image/jpeg' : null;
        if (conversionTarget && item.type !== 'video' && isConvertibleModernFormat(blob.type)) {
          try {
            blob = await convertBlobToFormat(blob, conversionTarget);
          } catch (convErr: any) {
            conversionNote = ` Ficou no formato original (a conversão falhou: ${convErr?.message || convErr}).`;
          }
        }
        ext = extensionForMime(blob.type) || (item.type === 'video' ? 'mp4' : item.type === 'gif' ? 'gif' : '');
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nexus_${item.id}${ext ? `.${ext}` : ''}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      showDockNotice(`Download iniciado.${conversionNote}`, conversionNote ? 'error' : 'ok');
    } catch (err: any) {
      showDockNotice(
        `Não foi possível baixar esta mídia: ${err?.message || 'o site bloqueou o acesso'}. Tente abrir a mídia em uma nova aba.`,
        'error'
      );
    } finally {
      setDownloadingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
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
  // Memoizado: referencia estavel entre renders, necessaria porque o efeito de busca semantica
  // (abaixo) depende desta lista — sem useMemo, uma nova referencia a cada render reacionaria
  // o efeito indefinidamente (setSemanticScores -> re-render -> nova referencia -> efeito de novo).
  const baseFilteredList = useMemo(() => mediaList.filter((m) => {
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
  }), [mediaList, currentFilter, config.minSize, resolutionFilter, aspectFilter, onlyTransparentFilter, dominantHueFilter]);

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
  };

  // Invalida vetores de embeddings de itens que saíram da lista (removidos ou nova varredura),
  // para o cache de semanticSearch.ts não acumular lixo indefinidamente numa sessão longa do dock.
  const prevMediaIdsRef = useRef<Set<string | number>>(new Set());
  useEffect(() => {
    const currentIds = new Set(mediaList.map((m) => m.id));
    const prevIds = prevMediaIdsRef.current;
    if (currentIds.size === 0 && prevIds.size > 0) {
      invalidateSemanticCacheIfLoaded();
    } else {
      for (const prevId of prevIds) {
        if (!currentIds.has(prevId)) invalidateSemanticCacheIfLoaded(prevId);
      }
    }
    prevMediaIdsRef.current = currentIds;
  }, [mediaList]);

  // Efeito de busca semântica (vetorização via Transformers.js local)
  useEffect(() => {
    if (!isSemanticSearchOn || !searchQuery.trim()) {
      setSemanticScores(new Map());
      setIsSearchingSemantics(false);
      if (!isSemanticSearchOn) {
        setSemanticError(null);
        releaseSemanticModelIfLoaded();
      }
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearchingSemantics(true);
      try {
        const search = await loadSemanticSearch();
        const results = await search(searchQuery, baseFilteredList);
        if (!cancelled) {
          setSemanticError(null);
          setSemanticScores(new Map(results.map((r) => [r.id, r.relevance])));
        }
      } catch (err) {
        console.warn('[Semantic Search] Erro na busca vetorial:', err);
        if (!cancelled) {
          setSemanticScores(new Map());
          setSemanticError('Busca por conceito indisponível (o modelo não carregou). Mostrando a busca por texto.');
        }
      } finally {
        if (!cancelled) setIsSearchingSemantics(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, isSemanticSearchOn, baseFilteredList]);

  const searchFilteredList = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return baseFilteredList;

    if (isSemanticSearchOn) {
      if (semanticScores.size > 0) {
        // Busca hibrida: quem casa pela palavra digitada nunca some por causa do modelo.
        const lexical = new Set(
          baseFilteredList
            .filter((m) => matchesMediaQuery(m, q, { tier: m.width && m.height ? detectResolutionTier(m.width, m.height) : '' }))
            .map((m) => m.id)
        );
        const rank = (id: string | number) => (semanticScores.get(id) || 0) + (lexical.has(id) ? 1 : 0);
        return baseFilteredList
          .filter((m) => semanticScores.has(m.id) || lexical.has(m.id))
          .sort((a, b) => rank(b.id) - rank(a.id));
      }
      return baseFilteredList.filter((m) =>
        matchesMediaQuery(m, q, { tier: m.width && m.height ? detectResolutionTier(m.width, m.height) : '' })
      );
    }

    return baseFilteredList.filter((m) =>
      matchesMediaQuery(m, q, { tier: m.width && m.height ? detectResolutionTier(m.width, m.height) : '' })
    );
  }, [baseFilteredList, searchQuery, isSemanticSearchOn, semanticScores]);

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

  // Rastreabilidade por autor: a mesma pessoa costuma publicar varias vezes na mesma pagina.
  const authorGrouping = useMemo(() => groupMediaByAuthor(filteredList), [filteredList]);
  const authorCount = authorGrouping.groups.length;
  // Para onde a pagina leva: o link que envolve cada midia, agrupado por site.
  const destinationGroups = useMemo(() => groupMediaByDestination(filteredList), [filteredList]);
  const destinationCount = countDestinationGroups(destinationGroups);

  // Um agrupamento que ficou sem dados (filtro, nova varredura) volta a lista plana em vez de
  // mostrar um unico grupo "sem autor"/"sem destino" com tudo dentro.
  // Copias da mesma imagem na lista visivel, na ordem do primeiro item de cada conjunto.
  const repostBlocks = useMemo(() => {
    const byGroup = new Map<RepostGroup, MediaItem[]>();
    const alone: MediaItem[] = [];
    for (const item of filteredList) {
      if (!item.repostGroup) {
        alone.push(item);
        continue;
      }
      const list = byGroup.get(item.repostGroup) || [];
      list.push(item);
      byGroup.set(item.repostGroup, list);
    }
    return { groups: [...byGroup.entries()], alone };
  }, [filteredList]);
  const repostCount = repostBlocks.groups.length;

  const effectiveGroupMode: GroupMode =
    groupMode === 'author' && authorCount > 0 ? 'author'
      : groupMode === 'destination' && destinationCount > 0 ? 'destination'
        : groupMode === 'reposts' && repostCount > 0 ? 'reposts'
          : 'none';

  /**
   * Blocos da grade e da tabela. Desagrupado e um unico bloco com a lista inteira, entao a
   * renderizacao do card nao muda. Invariante: a soma dos itens dos blocos = filteredList.length.
   */
  const galleryBlocks = useMemo((): MediaBlock[] => {
    if (effectiveGroupMode === 'author') {
      const blocks: MediaBlock[] = authorGrouping.groups.map((group) => ({
        key: group.key,
        items: group.items,
        header: { kind: 'author', group },
      }));
      if (authorGrouping.ungrouped.length > 0) {
        blocks.push({ key: 'sem-autor', items: authorGrouping.ungrouped, header: { kind: 'no-author' } });
      }
      return blocks;
    }
    if (effectiveGroupMode === 'destination') {
      return destinationGroups.map((group) => ({ key: group.key, items: group.items, header: { kind: 'destination', group } }));
    }
    if (effectiveGroupMode === 'reposts') {
      const blocks: MediaBlock[] = repostBlocks.groups.map(([group, items]) => ({
        key: `repost-${items[0].id}`,
        items,
        header: { kind: 'repost', group },
      }));
      if (repostBlocks.alone.length > 0) {
        blocks.push({ key: 'sem-copia', items: repostBlocks.alone, header: { kind: 'no-repost' } });
      }
      return blocks;
    }
    return [{ key: 'all', items: filteredList, header: null }];
  }, [effectiveGroupMode, authorGrouping, destinationGroups, repostBlocks, filteredList]);

  // Busca nova: volta ao topo da area rolavel
  useEffect(() => {
    if (gridScrollRef.current) gridScrollRef.current.scrollTop = 0;
  }, [searchQuery]);

  // Troca de tipo: volta ao topo da area rolavel
  const handleFilterChange = (filterType: string) => {
    setCurrentFilter(filterType);
    if (gridScrollRef.current) gridScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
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
        label.style.cssText = 'font-size:10px;font-weight:bold;color:#fff;';
        label.textContent = 'Não carregou';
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
          showFallback(res?.error ? `bloqueada: ${res.error}` : !res?.success ? 'bloqueada pelo site' : 'o conteúdo não é imagem');
          return;
        }
        img.src = dataUrl;
        img.style.display = '';
      });
      return;
    }
    showFallback(stage === '2' ? 'arquivo inválido' : 'bloqueada ou indisponível');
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
      showDockNotice('Nenhuma mídia para baixar com os filtros atuais.', 'info');
      return;
    }

    const items = mediaList.filter((m) => idsToDownload.includes(m.id));

    if (config.zipExport) {
      setIsZipping(true);
      setZipProgress({ done: 0, total: items.length });
      // Falhas por arquivo: entram no resumo final, nunca como .txt dentro do ZIP
      const failures: string[] = [];
      let packed = 0;
      let captionPairs = 0;
      try {
        let JSZip: Awaited<ReturnType<typeof loadJSZip>>;
        try {
          JSZip = await loadJSZip();
        } catch (loadErr) {
          console.error('Falha ao carregar o modulo jszip:', loadErr);
          showDockNotice('Não foi possível preparar o arquivo ZIP. Recarregue a extensão e tente de novo.', 'error');
          return;
        }
        const zip = new JSZip();
        const imgFolder = zip.folder('imagens') || zip;
        const videoFolder = zip.folder('videos') || zip;
        // MIME real de cada arquivo gravado (vai para o manifesto do ZIP)
        const mimeById = new Map<number, string>();
        const conversionTarget = config.convertModernFormats === 'png' ? 'image/png' : config.convertModernFormats === 'jpeg' ? 'image/jpeg' : null;

        const labelOf = (item: MediaItem) => (item.alt || item.title || item.src.split('/').pop() || item.src).slice(0, 60);
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          setZipProgress({ done: i, total: items.length });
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
              packed++;
            } catch (hlsErr: any) {
              failures.push(`${labelOf(item)}: vídeo em streaming não convertido (${hlsErr?.message || hlsErr})`);
            }
            continue;
          }
          try {
            const blob = await fetchMediaBlob(item);
            // RF-USR-03: WebP/AVIF convertidos para PNG/JPEG quando a opcao esta ativa
            let finalBlob = blob;
            if (conversionTarget && item.type !== 'video' && isConvertibleModernFormat(blob.type)) {
              try {
                finalBlob = await convertBlobToFormat(blob, conversionTarget);
              } catch (convErr: any) {
                failures.push(`${labelOf(item)}: mantida no formato original (conversão falhou: ${convErr?.message || convErr})`);
              }
            }
            // Extensao pelo MIME real (antes todo item nao-video/gif virava .jpg, inclusive WebP e PNG)
            const realExt = extensionForMime(finalBlob.type);
            const finalName = realExt ? name.replace(/\.[a-z0-9]+$/i, `.${realExt}`) : name;
            targetFolder.file(finalName, finalBlob);
            mimeById.set(item.id, finalBlob.type || '');
            packed++;
            // RF-DEV-03: par imagem + .txt para dataset de treino, so com legenda real da IA
            if (item.type !== 'video') {
              const loraText = buildLoraCaption(item.aiAnalysis);
              if (loraText) {
                targetFolder.file(pairedCaptionName(finalName), loraText);
                captionPairs++;
              }
            }
          } catch (err: any) {
            failures.push(`${labelOf(item)}: não foi possível baixar (${err?.message || 'bloqueado pelo site'})`);
          }
        }
        setZipProgress({ done: items.length, total: items.length });
        if (packed === 0) {
          showDockNotice('Nenhuma mídia pôde ser baixada. Os sites bloquearam o acesso aos arquivos.', 'error', failures);
          return;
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
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        setZipSuccess(true);
        setTimeout(() => setZipSuccess(false), 3000);
        const failedDownloads = failures.filter((f) => !f.includes('mantida no formato original')).length;
        const pairsNote = captionPairs > 0 ? ` ${captionPairs} com legenda .txt pareada (análise de IA).` : '';
        if (failures.length === 0) {
          showDockNotice(`${packed} mídia(s) baixada(s) no arquivo ZIP.${pairsNote}`, 'ok');
        } else {
          showDockNotice(
            failedDownloads > 0 ? `${packed} baixada(s), ${failedDownloads} falharam.` : `${packed} baixada(s); algumas ficaram no formato original.`,
            'error',
            failures
          );
        }
      } catch (err: any) {
        console.error('Falha ao gerar o ZIP:', err);
        showDockNotice(`Não foi possível gerar o arquivo ZIP: ${err?.message || 'erro desconhecido'}.`, 'error', failures);
      } finally {
        setIsZipping(false);
        setZipProgress(null);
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
      ['ID', 'Tipo', 'Largura', 'Altura', 'Alt', 'Titulo', 'URL', 'Pagina', 'Autor', 'Perfil do autor', 'Publicacao', 'Links', 'Destino'],
      filteredList.map((m) => [
        m.id,
        m.type,
        m.width,
        m.height,
        m.alt,
        m.titleFromPage ? '' : m.title,
        m.src,
        m.sourceUrl,
        m.contextualData?.author?.name || m.contextualData?.author?.handle || '',
        m.contextualData?.author?.profileUrl || '',
        m.postUrl || '',
        (m.contextualData?.links || []).map((l) => `${l.label}: ${l.url}`).join(' | '),
        (() => {
          const d = destinationOf(m);
          if (d.kind === 'none') return '';
          const base = d.kind === 'external' ? d.site : `${DESTINATION_GROUP_LABELS[d.kind]} (${d.site})`;
          return d.trackingParams.length ? `${base} [rastreamento: ${d.trackingParams.join(', ')}]` : base;
        })(),
      ])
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
      {/* 1. Cabecalho unico: abas do painel, rotinas ativas, tipo, busca, filtros, visualizacao,
          configuracoes e um so Fechar. Em larguras estreitas os grupos quebram de linha (sem rolagem lateral). */}
      <div
        data-testid="dock-header"
        onMouseDown={handleMouseDown}
        className="px-2.5 py-1.5 bg-neutral-950/90 backdrop-blur-xl border-b border-white/5 flex flex-wrap items-center gap-x-2 gap-y-1.5 select-none cursor-move shrink-0"
      >
        {/* Esquerda: abas Mídias/Investigar e total de mídias */}
        <div className="flex items-center gap-1.5 min-w-0">
          {viewSwitcher}
          <span
            className="hidden min-[420px]:inline text-xs text-zinc-400 bg-zinc-900 border border-white/10 px-1.5 rounded-full font-mono"
            title="Mídias encontradas na página"
          >
            {/* "63" sozinho ao lado de "Investigar" parecia contagem da aba Investigar */}
            {mediaList.length} {mediaList.length === 1 ? 'mídia' : 'mídias'}
            <span className="sr-only"> na página</span>
          </span>
        </div>

        {/* Rotinas ligadas: sempre visiveis, com Parar */}
        {isMining && (
          <div
            data-testid="routine-chip"
            role="status"
            className="flex items-center gap-1.5 pl-2 pr-0.5 py-0.5 rounded-full bg-zinc-900 border border-white/15 text-xs text-zinc-200 shrink-0"
          >
            <ChevronsDown className="w-3 h-3 text-zinc-300" aria-hidden="true" />
            <span>Rolando a página</span>
            <button
              type="button"
              onClick={onToggleMining}
              className="min-h-6 px-2 rounded-full bg-white hover:bg-zinc-200 text-black font-semibold cursor-pointer"
            >
              Parar
            </button>
          </div>
        )}
        {isSniperMode && (
          <div
            data-testid="routine-chip"
            role="status"
            className="flex items-center gap-1.5 pl-2 pr-0.5 py-0.5 rounded-full bg-zinc-900 border border-white/15 text-xs text-zinc-200 shrink-0"
          >
            <MousePointerClick className="w-3 h-3 text-zinc-300" aria-hidden="true" />
            <span>Escolhendo na página</span>
            <button
              type="button"
              onClick={onToggleSniperMode}
              className="min-h-6 px-2 rounded-full bg-white hover:bg-zinc-200 text-black font-semibold cursor-pointer"
            >
              Parar
            </button>
          </div>
        )}

        <div className="ml-auto flex flex-wrap items-center justify-end gap-1">

        {/* Center: Segmented Pill Tabs (Desktop >= 700px) */}
        <div className="hidden min-[700px]:flex items-center bg-zinc-900/90 p-0.5 rounded-xl border border-white/10 text-xs font-medium">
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
              aria-pressed={currentFilter === tab.id}
              className={`px-3 py-1 rounded-lg transition-all duration-150 cursor-pointer flex items-center gap-1.5 ${
                currentFilter === tab.id
                  ? 'bg-white text-black font-semibold shadow-xs'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`text-xs font-mono ${currentFilter === tab.id ? 'text-zinc-900 font-bold' : 'text-zinc-500'}`}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Center: Compact Responsive Dropdown (Narrow Screens < 700px) */}
        <div className="flex min-[700px]:hidden items-center bg-zinc-900/90 px-2 py-1 rounded-xl border border-white/10 text-xs font-medium text-white relative shrink-0">
          <select
            aria-label="Tipo de mídia"
            value={currentFilter}
            onChange={(e) => handleFilterChange(e.target.value)}
            className="bg-transparent text-white text-xs font-semibold outline-none cursor-pointer pr-4 appearance-none"
          >
            <option value="all" className="bg-zinc-900">Todas ({counts.all})</option>
            <option value="video" className="bg-zinc-900">Vídeos ({counts.video})</option>
            <option value="img" className="bg-zinc-900">Imagens ({counts.img})</option>
            <option value="gif" className="bg-zinc-900">GIFs ({counts.gif})</option>
            <option value="svg" className="bg-zinc-900">SVGs ({counts.svg})</option>
          </select>
          <ChevronDown className="w-3 h-3 text-zinc-400 absolute right-1.5 pointer-events-none" />
        </div>

        {/* Direita: filtros, busca, comandos, visualizacao, configuracoes e Fechar */}
        <div className="flex flex-wrap items-center justify-end gap-1">
          <button
            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
            className={`p-1.5 rounded-lg border transition-all cursor-pointer relative shrink-0 ${
              showAdvancedFilters || activeFiltersCount > 0
                ? 'bg-white text-black border-white shadow-xs'
                : 'text-zinc-400 hover:text-white border-transparent hover:bg-zinc-800/80'
            }`}
            title="Filtros"
            aria-label="Filtros"
            aria-expanded={showAdvancedFilters}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {activeFiltersCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-4 h-4 px-0.5 rounded-full bg-black text-xs leading-none font-bold text-white flex items-center justify-center border border-white">
                {activeFiltersCount}
              </span>
            )}
          </button>

          <button aria-label="Buscar mídias"
            onClick={() => setIsSearchOpen(!isSearchOpen)}
            className={`p-1.5 rounded-lg border transition-all cursor-pointer shrink-0 ${
              isSearchOpen || searchQuery
                ? 'bg-white text-black border-white shadow-xs'
                : 'text-zinc-400 hover:text-white border-transparent hover:bg-zinc-800/80'
            }`}
            title="Buscar mídias"
          >
            <Search className="w-3.5 h-3.5" />
          </button>


          {/* Paleta e modos de visualizacao ficam visiveis em qualquer largura: antes sumiam abaixo de
              840/780 px e o dock abre com 640 px, deixando a paleta e a tabela inalcancaveis (B7) */}
          <button
            onClick={() => setIsCommandPaletteOpen(true)}
            className="flex px-1.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-zinc-300 hover:text-white text-xs font-mono items-center gap-1 transition-all cursor-pointer shrink-0"
            title="Comandos (Ctrl+K)"
            aria-label="Comandos (Ctrl+K)"
          >
            <Command className="w-3 h-3 text-zinc-300" />
            <span className="hidden min-[560px]:inline">Ctrl K</span>
          </button>

          {/* View mode switcher */}
          <div className="flex items-center bg-zinc-900/90 p-0.5 rounded-lg border border-white/5 shrink-0" role="group" aria-label="Modo de visualização">
            <button
              onClick={() => setViewMode('gallery')}
              className={`p-1.5 rounded-md transition-all cursor-pointer ${
                viewMode === 'gallery' ? 'bg-white text-black font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Grade"
              aria-label="Grade"
              aria-pressed={viewMode === 'gallery'}
            >
              <LayoutGrid className="w-3 h-3" />
            </button>
            <button
              onClick={() => setViewMode('feed')}
              className={`p-1.5 rounded-md transition-all cursor-pointer ${
                viewMode === 'feed' ? 'bg-white text-black font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Lista"
              aria-label="Lista"
              aria-pressed={viewMode === 'feed'}
            >
              <Rows3 className="w-3 h-3" />
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-md transition-all cursor-pointer ${
                viewMode === 'table' ? 'bg-white text-black font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Tabela"
              aria-label="Tabela"
              aria-pressed={viewMode === 'table'}
            >
              <Table className="w-3 h-3" />
            </button>
          </div>

          <button aria-label="Configurações" aria-expanded={showSettings}
            onClick={() => setShowSettings(!showSettings)}
            className={`p-1.5 rounded-lg border transition-all cursor-pointer shrink-0 ${
              showSettings ? 'bg-zinc-800 border-white/20 text-white' : 'text-zinc-400 hover:text-white border-transparent hover:bg-zinc-800/80'
            }`}
            title="Configurações"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>

          {/* "Minimizar" chamava o mesmo onClose de "Fechar": botao duplicado removido */}
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800/80 border border-transparent transition-all cursor-pointer shrink-0"
            title="Fechar painel"
            aria-label="Fechar painel"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        </div>
      </div>

      {/* Advanced Filters Drawer (Progressive Disclosure) */}
      {showAdvancedFilters && (
        <div className="px-4 py-3 bg-neutral-950/95 border-b border-white/10 shrink-0 animate-in fade-in slide-in-from-top-2 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            
            {/* Resolution Tier Pills */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-zinc-500">Resolução:</span>
              <div className="flex items-center bg-zinc-900 p-0.5 rounded-lg border border-white/5">
                {[
                  { id: 'all', label: 'Todas' },
                  { id: '4k', label: '4K' },
                  { id: 'fhd', label: '1080p' },
                  { id: 'hd', label: '720p' },
                  { id: 'icon', label: 'Ícones' },
                ].map((tier) => (
                  <button
                    key={tier.id}
                    onClick={() => setResolutionFilter(tier.id as any)}
                    aria-pressed={resolutionFilter === tier.id}
                    className={`px-2 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer ${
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
              <span className="text-xs font-bold text-zinc-500">Proporção:</span>
              <div className="flex items-center bg-zinc-900 p-0.5 rounded-lg border border-white/5">
                {[
                  { id: 'all', label: 'Todas' },
                  { id: 'landscape', label: 'Paisagem' },
                  { id: 'portrait', label: 'Retrato' },
                  { id: 'square', label: 'Quadrado' },
                ].map((asp) => (
                  <button
                    key={asp.id}
                    onClick={() => setAspectFilter(asp.id as any)}
                    aria-pressed={aspectFilter === asp.id}
                    className={`px-2 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer ${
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
              aria-pressed={onlyTransparentFilter}
              className={`px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                onlyTransparentFilter
                  ? 'bg-white text-black border-white shadow-xs'
                  : 'bg-zinc-900 border-white/5 text-zinc-400 hover:text-white'
              }`}
            >
              {/* Filtra pelo formato; a verificacao real de pixels transparentes fica nos Detalhes da midia */}
              <span title="PNG, WebP, GIF e SVG podem ter transparência; os detalhes da mídia verificam os pixels">Com transparência</span>
            </button>

            {/* Agrupar nao e filtro, nao esconde nada: nao entra em activeFiltersCount nem em
                "Limpar filtros". Fica aqui porque o cabecalho e uma barra unica de 44px. */}
            <div role="group" aria-label="Agrupar mídias" className="flex items-center gap-1">
              <span className="text-xs font-bold text-zinc-500">Agrupar:</span>
              {([
                { mode: 'none', label: 'Nada', count: 0, testId: 'group-by-none', unavailable: '', hint: 'Lista na ordem escolhida, sem grupos' },
                {
                  mode: 'author', label: 'Autor', count: authorCount, testId: 'group-by-author',
                  unavailable: 'Indisponível: nenhuma mídia desta lista tem autor identificado',
                  hint: 'Reúne as mídias publicadas pela mesma pessoa',
                },
                {
                  mode: 'destination', label: 'Destino', count: destinationCount, testId: 'group-by-destination',
                  unavailable: 'Indisponível: nenhuma mídia desta lista é um link para outra página',
                  hint: 'Reúne as mídias pelo site para onde levam quando clicadas',
                },
                {
                  mode: 'reposts', label: 'Repetidas', count: repostCount, testId: 'group-by-reposts',
                  unavailable: repostById.size === 0
                    ? 'Indisponível: use "Encontrar repetidas" primeiro'
                    : 'Indisponível: nenhuma imagem desta lista tem cópia',
                  hint: 'Reúne as cópias da mesma imagem e mostra a mais antiga entre as capturadas',
                },
              ] as const).map((opt) => {
                const disabled = opt.mode !== 'none' && opt.count === 0;
                const active = effectiveGroupMode === opt.mode;
                return (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() => setGroupMode(opt.mode)}
                    aria-pressed={active}
                    data-testid={opt.testId}
                    disabled={disabled}
                    title={disabled ? opt.unavailable : opt.hint}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                      disabled
                        ? 'bg-zinc-900 border-white/5 text-zinc-600 cursor-not-allowed'
                        : active
                          ? 'bg-white text-black border-white shadow-xs cursor-pointer'
                          : 'bg-zinc-900 border-white/5 text-zinc-400 hover:text-white cursor-pointer'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {opt.count > 0 && <span className="font-mono">{opt.count}</span>}
                  </button>
                );
              })}
            </div>
            {(() => {
              const reasons = [
                authorCount === 0 ? 'Autor: nenhuma mídia tem autor identificado' : '',
                destinationCount === 0 ? 'Destino: nenhuma mídia é link para outra página' : '',
                repostCount === 0
                  ? repostById.size === 0
                    ? 'Repetidas: use "Encontrar repetidas" primeiro'
                    : 'Repetidas: nenhuma cópia nesta lista'
                  : '',
              ].filter(Boolean);
              return reasons.length > 0 ? (
                <span className="text-xs text-zinc-500 basis-full" data-testid="group-unavailable-reason">
                  {reasons.join(' · ')}
                </span>
              ) : null;
            })()}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/5">
            {/* Chromatic Palette Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-zinc-500">Cor principal:</span>
              {/* A cor vem da paleta da analise de IA; sem nenhuma analise o filtro esvaziaria a grade (B8) */}
              {!hasPaletteData && (
                <span className="text-xs text-zinc-500">Disponível depois de analisar uma mídia com IA</span>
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
                    aria-label={item.label}
                    aria-pressed={dominantHueFilter === item.hue}
                  />
                ))}
                {dominantHueFilter && (
                  <button
                    onClick={() => setDominantHueFilter(null)}
                    className="text-xs text-zinc-500 hover:text-white ml-1 underline cursor-pointer"
                  >
                    Limpar cor
                  </button>
                )}
              </div>
            </div>

            {/* Sort & Reset */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 bg-zinc-900 px-2 py-1 rounded-lg border border-white/5">
                <ArrowUpDown className="w-3 h-3 text-zinc-400" />
                <select
                  aria-label="Ordenar"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="bg-transparent text-xs text-zinc-300 outline-none cursor-pointer"
                >
                  <option value="default" className="bg-zinc-900">Ordem da página</option>
                  <option value="pixels-desc" className="bg-zinc-900">Maior resolução</option>
                  <option value="pixels-asc" className="bg-zinc-900">Menor resolução</option>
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
                  className="px-2 py-1 rounded-lg bg-red-950/40 border border-red-800/40 text-red-300 text-xs font-semibold hover:bg-red-900/60 transition-colors cursor-pointer"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Inline Search Bar (Smooth Progressive Disclosure) */}
      {isSearchOpen && (
        <div className="px-4 py-2 bg-neutral-950/95 border-b border-white/5 flex items-center gap-2 shrink-0 animate-in fade-in slide-in-from-top-1">
          {isSearchingSemantics ? (
            <LoaderCircle className="w-3.5 h-3.5 text-zinc-300 animate-spin shrink-0" />
          ) : (
            <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          )}
          <input
            type="text"
            placeholder={
              isSemanticSearchOn
                ? "Busca por IA (ex: animal felino, código, interface moderna)..."
                : "Buscar por título, formato ou tamanho"
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
            className="w-full bg-transparent text-xs text-white placeholder-zinc-500 outline-none"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="p-1 text-zinc-500 hover:text-white cursor-pointer"
              aria-label="Limpar busca"
              title="Limpar busca"
            >
              <X className="w-3 h-3" />
            </button>
          )}
          <button
            onClick={() => setIsSemanticSearchOn(!isSemanticSearchOn)}
            aria-pressed={isSemanticSearchOn}
            className={`px-2 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border shrink-0 ${
              isSemanticSearchOn
                ? 'bg-zinc-200 text-zinc-950 border-white shadow-xs font-bold'
                : 'bg-zinc-900 text-zinc-400 border-white/10 hover:text-white'
            }`}
            title="Buscar por conceito usando IA local, além do texto exato (ex.: 'gato' encontra 'felino')"
          >
            <Sparkles className="w-3 h-3" />
            <span className="hidden sm:inline">IA semântica</span>
          </button>
        </div>
      )}
      {isSearchOpen && isSemanticSearchOn && searchQuery.trim() && !isSearchingSemantics && semanticScores.size === 0 && (
        <div
          role="status"
          className={`px-4 py-1 bg-neutral-950/95 border-b border-white/5 text-xs shrink-0 ${semanticError ? 'text-amber-400' : 'text-zinc-500'}`}
        >
          {semanticError || 'Nenhum resultado por conceito; mostrando busca por texto exato.'}
        </div>
      )}

      {/* Auto-Miner Paused Banner */}
      {minerPausedAlert && (
        <div className="mx-3 mt-2 p-2.5 rounded-xl bg-zinc-900 border border-white/20 flex items-center justify-between text-xs text-zinc-200 shadow-lg shrink-0 animate-in fade-in slide-in-from-top-1">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-white animate-ping" />
            <span className="font-medium text-white">
              A rolagem automática foi pausada para mostrar a mídia na página.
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
              <ChevronsDown className="w-3 h-3" />
              Voltar a rolar
            </button>
            <button
              onClick={() => setMinerPausedAlert(false)}
              className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
              aria-label="Fechar aviso"
              title="Fechar aviso"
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
            <CopyMinus className="w-3.5 h-3.5 text-white" />
            <span>{dedupNotification}</span>
          </div>
          <button onClick={() => setDedupNotification(null)} className="text-zinc-400 hover:text-white cursor-pointer" aria-label="Fechar aviso" title="Fechar aviso">
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* 3. Media Viewer: Mode 1 (Galeria Grid) or Mode 2 (Feed Snap) */}
      <div className="relative flex-1 min-h-0 overflow-hidden flex flex-col">
        {hiddenByFilters > 0 && (
          <div
            className="shrink-0 mx-3.5 mt-2 px-3 py-1.5 rounded-lg border border-neutral-800 bg-neutral-900 flex items-center justify-between gap-2 text-xs text-neutral-300"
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
        {/* Area rolavel unica entre o cabecalho e o rodape: o rodape nunca cobre cards */}
        <div
          ref={gridScrollRef}
          data-testid="dock-grid"
          className={`flex-1 min-h-0 ${viewMode === 'feed' ? 'overflow-hidden' : 'overflow-auto'}`}
        >
        {viewMode === 'gallery' ? (
          /* MODO GALERIA */
            <div className="p-3.5">
              {filteredList.length === 0 ? (
                <div className="h-64 flex flex-col items-center justify-center text-center text-neutral-500 p-6">
                  <ImageOff className="w-8 h-8 mb-3 opacity-50" />
                  <p className="font-medium text-sm text-neutral-400">
                    {hiddenByFilters > 0
                      ? 'Todas as mídias estão ocultas pelos filtros.'
                      : searchQuery.trim()
                        ? 'Nenhuma mídia corresponde à busca.'
                        : 'Nenhuma mídia encontrada nesta página.'}
                  </p>
                  {hiddenByFilters > 0 ? (
                    <p className="text-xs mt-1">Use "Mostrar todas" acima para limpar os filtros.</p>
                  ) : !searchQuery.trim() ? (
                    <button
                      type="button"
                      onClick={onScanNow}
                      className="mt-3 px-3 py-1.5 rounded-lg border border-neutral-700 text-neutral-100 text-xs hover:bg-neutral-800 flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Procurar de novo</span>
                    </button>
                  ) : null}
                </div>
              ) : (
                galleryBlocks.map((block) => (
                <div key={block.key} className={block.header ? 'mb-4' : ''}>
                  <GroupHeader block={block} />
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(auto-fill, minmax(${gridSize}px, 1fr))`,
                    gap: '10px',
                  }}
                >
                  {block.items.map((item) => {
                    const isSelected = selectedIds.has(item.id);
                    const cardLabel = item.title || 'mídia';
                    return (
                      <div
                        key={item.id}
                        data-testid="media-card"
                        style={{ height: `${gridSize}px` }}
                        className={`group relative rounded-2xl overflow-hidden border bg-zinc-900/80 transition-all duration-200 hover:border-white/40 hover:shadow-xl focus-within:border-white/40 ${
                          isSelected
                            ? 'border-white ring-2 ring-white/60 shadow-lg'
                            : 'border-white/5'
                        }`}
                        onMouseEnter={(e) => {
                          const v = (e.currentTarget as HTMLElement).querySelector('video[data-hover-preview]') as HTMLVideoElement | null;
                          v?.play().catch(() => {});
                        }}
                        onMouseLeave={(e) => {
                          const v = (e.currentTarget as HTMLElement).querySelector('video[data-hover-preview]') as HTMLVideoElement | null;
                          v?.pause();
                        }}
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
                                  alt={item.title || 'Vídeo'}
                                  onError={(e) => {
                                    const target = e.currentTarget;
                                    target.style.display = 'none';
                                    const parent = target.parentElement;
                                    if (parent && !parent.querySelector('.vid-fallback-tile')) {
                                      const fallback = document.createElement('div');
                                      fallback.className = 'vid-fallback-tile absolute inset-0 flex flex-col items-center justify-center p-3 text-center bg-gradient-to-b from-neutral-900 to-neutral-950 text-neutral-300';
                                      fallback.innerHTML = `<span style="font-size:10px; font-weight:bold; color:#ffffff;">Vídeo</span><span style="font-size:10px; opacity:0.8; margin-top:4px; max-width:90%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${item.title || 'Mídia da página'}</span>`;
                                      parent.appendChild(fallback);
                                    }
                                  }}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                              ) : (
                                <div className="absolute inset-0 flex flex-col items-center justify-center p-3 text-center bg-gradient-to-b from-neutral-900 to-neutral-950 text-neutral-300">
                                  <span className="text-xs font-bold text-white">
                                    {/\.m3u8(\?|#|$)/i.test(item.src) ? 'Vídeo em streaming' : 'Vídeo'}
                                  </span>
                                  <span className="text-xs text-neutral-400 mt-1 max-w-[90%] truncate">{item.title || 'Mídia da página'}</span>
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
                                data-hover-preview=""
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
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

                        {/* Clique no card (fora da caixa e das acoes) ou Enter com o foco nele: tela cheia */}
                        <button
                          type="button"
                          onClick={() => onOpenLightbox(item)}
                          className="absolute inset-0 z-[5] w-full h-full cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
                          title="Ver em tela cheia"
                          aria-label="Ver em tela cheia"
                        />

                        {/* Caixa de selecao sempre visivel: clicar nela so seleciona */}
                        <label
                          className="absolute top-1.5 left-1.5 z-20 w-6 h-6 rounded-md bg-black/60 border border-white/25 backdrop-blur-md flex items-center justify-center cursor-pointer hover:border-white/70"
                          title={`Selecionar ${cardLabel}`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(item.id)}
                            aria-label={`Selecionar ${cardLabel}`}
                            className="w-3.5 h-3.5 accent-white cursor-pointer"
                          />
                        </label>

                        {/* Copias da mesma imagem na lista (depois de "Encontrar repetidas") */}
                        {item.repostGroup && (
                          // Empilhados (nao lado a lado): em cards estreitos os dois selos na mesma
                          // linha quebravam o texto ao meio. Ancorado embaixo, a pilha cresce para cima.
                          <div
                            data-testid="repost-badge"
                            className="absolute bottom-8 left-1.5 z-10 flex flex-col items-start gap-1 pointer-events-none"
                          >
                            {item.repostGroup.earliestId === item.id && (
                              <span
                                data-testid="repost-earliest"
                                className="px-1.5 py-0.5 rounded-full bg-white text-black text-xs font-semibold whitespace-nowrap"
                              >
                                Mais antiga
                              </span>
                            )}
                            <span className="px-1.5 py-0.5 rounded-full bg-black/70 backdrop-blur-md border border-white/20 text-xs text-zinc-200 whitespace-nowrap">
                              Repetida ({item.repostGroup.size})
                            </span>
                          </div>
                        )}

                        {/* Badge de Relevância Semântica */}
                        {isSemanticSearchOn && semanticScores.has(item.id) && (
                          <div className="absolute top-2 left-9 z-10 px-1.5 py-0.5 rounded-full bg-black/70 backdrop-blur-md border border-white/20 text-xs font-mono text-zinc-200 shadow-sm flex items-center gap-1 pointer-events-none">
                            <Sparkles className="w-2.5 h-2.5 text-zinc-300" />
                            <span>{Math.round((semanticScores.get(item.id) || 0) * 100)}%</span>
                          </div>
                        )}

                        {/* Tipo da midia so quando informa algo (SVG, GIF, video): "Imagem" em todo cartao era ruido.
                            Da lugar as acoes no hover/foco. */}
                        {(() => {
                          const kind = item.type === 'video' ? (/\.m3u8(\?|#|$)/i.test(item.src) ? 'hls' : 'video') : item.type === 'gif' ? 'gif' : (item.src.includes('.svg') || item.type === 'svg') ? 'svg' : 'img';
                          return kind === 'img' ? null : (
                            <div className="absolute top-2 right-2 z-10 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-xs font-medium text-zinc-300 whitespace-nowrap shadow-sm flex items-center gap-1 pointer-events-none transition-opacity group-hover:opacity-0 group-focus-within:opacity-0">
                              {typeLabel(kind)}
                            </div>
                          );
                        })()}

                        {/* Acoes fixas do card, visiveis no hover e no foco (teclado) */}
                        <div className="absolute top-1.5 right-1.5 z-20 flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                          <button
                            type="button"
                            data-testid="card-download"
                            onClick={() => handleDownloadOne(item)}
                            aria-busy={downloadingIds.has(item.id)}
                            className={cardActionClass}
                            title="Baixar"
                            aria-label="Baixar"
                          >
                            {downloadingIds.has(item.id) ? (
                              <LoaderCircle className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            data-testid="card-origin"
                            onClick={() => overlays.openDossier({ item, initialTab: 'reverse-search' })}
                            className={cardActionClass}
                            title="Descobrir origem"
                            aria-label="Descobrir origem"
                          >
                            <ScanSearch className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            data-testid="card-details"
                            onClick={() => openDetailsFor(item)}
                            className={cardActionClass}
                            title="Detalhes da mídia"
                            aria-label="Detalhes da mídia"
                          >
                            <Info className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Bottom Scrim: Resolution / Specs */}
                        <div className="absolute inset-x-0 bottom-0 px-2.5 py-1.5 bg-gradient-to-t from-black/90 via-black/50 to-transparent flex items-center justify-between text-xs font-mono text-zinc-300 pointer-events-none z-10">
                          <span className="truncate max-w-[75%] text-zinc-300 font-medium flex items-center gap-1">
                            {item.contextualData?.isCommentAttachment && (
                              <span className="w-1.5 h-1.5 rounded-full bg-white/80 shrink-0 inline-block animate-pulse" title="Foto em comentário de resposta" />
                            )}
                            {/* Autor e dimensoes conviviam de forma excludente: capturar mais autores
                                apagava as dimensoes de metade da grade. Agora aparecem os dois. */}
                            {(() => {
                              const author = item.contextualData?.author;
                              // O "@" so entra com handle de verdade: "@Fulano da Silva" mentiria
                              // sobre o que aquele texto e.
                              const who = author?.handle
                                ? (author.handle.startsWith('@') ? author.handle : `@${author.handle}`)
                                : (author?.name || '');
                              const dims = item.width && item.height ? `${item.width}×${item.height}` : '';
                              if (who && dims) return `${who.slice(0, 14)} · ${dims}`;
                              if (who) return who.slice(0, 18);
                              return dims || item.sourceDomain || item.type.toUpperCase();
                            })()}
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            {item.contextualData?.links?.length ? (
                              <LinkIcon
                                className="w-3 h-3 text-zinc-300"
                                aria-label={`${item.contextualData.links.length} link(s) associados`}
                              />
                            ) : null}
                            {item.type === 'video' && (
                              <span className="text-white font-mono font-bold text-xs">
                                {item.originTag === 'youtube_video' ? 'YouTube' : 'HD'}
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                  );
                })}
              </div>
                </div>
                ))
            )}
            </div>
        ) : viewMode === 'table' ? (
          /* MODO TABELA */
            <div className="p-3">
              <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 overflow-x-auto">
                <table className="w-full text-left text-xs text-neutral-300">
                  <thead className="bg-neutral-950/80 border-b border-neutral-800 text-xs font-semibold text-neutral-400">
                    <tr>
                      <th className="p-3 w-10 text-center">
                        <button aria-label="Selecionar todas" onClick={selectAll} title="Selecionar todas">
                          <SquareCheck className="w-4 h-4" />
                        </button>
                      </th>
                      <th className="p-3 w-16">Miniatura</th>
                      <th className="p-3">Título</th>
                      <th className="p-3 w-32">Autor</th>
                      <th className="p-3 w-14 text-center">Links</th>
                      <th className="p-3 w-20">Tipo</th>
                      <th className="p-3 w-24">Dimensões</th>
                      <th className="p-3 w-28 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/60 font-mono text-xs">
                    {galleryBlocks.map((block) => (
                    <React.Fragment key={block.key}>
                    {block.header && (
                      <tr data-testid={blockTestId(block.header)} className="bg-neutral-950/60">
                        <td colSpan={8} className="px-3 py-1.5">
                          <div className="flex items-center gap-2 font-sans">
                            <BlockHeaderContent block={block} />
                          </div>
                        </td>
                      </tr>
                    )}
                    {block.items.map((item) => {
                    const isSelected = selectedIds.has(item.id);
                    return (
                      <tr
                        key={item.id}
                        className={`hover:bg-neutral-800/40 transition-colors cursor-pointer ${isSelected ? 'bg-zinc-950/30' : ''}`}
                        onClick={() => onOpenLightbox(item)}
                      >
                        <td className="p-3 text-center" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(item.id)}
                            aria-label={`Selecionar ${item.title || 'mídia'}`}
                            className="w-4 h-4 accent-white cursor-pointer align-middle"
                          />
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
                          {item.title || item.alt || 'Mídia sem título'}
                          {item.repostGroup && (
                            <span className="block text-xs text-neutral-400">
                              Repetida ({item.repostGroup.size}){item.repostGroup.earliestId === item.id ? ' · mais antiga' : ''}
                            </span>
                          )}
                        </td>
                        <td className="p-3 font-sans truncate text-neutral-300">
                          {(() => {
                            const author = item.contextualData?.author;
                            const name = author?.name || author?.handle || '';
                            if (!name) return <span className="text-neutral-600">—</span>;
                            return author?.profileUrl ? (
                              <a
                                href={author.profileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                title={`Abrir perfil de ${name}`}
                                className="hover:text-white hover:underline inline-flex items-center gap-1 truncate"
                              >
                                <span className="truncate">{name}</span>
                                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                              </a>
                            ) : (
                              <span className="truncate" title={name}>{name}</span>
                            );
                          })()}
                        </td>
                        <td className="p-3 text-center text-neutral-400">
                          {item.contextualData?.links?.length || <span className="text-neutral-600">—</span>}
                        </td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded whitespace-nowrap bg-neutral-800 text-neutral-300 text-xs font-bold">
                            {typeLabel(item.type)}
                          </span>
                        </td>
                        <td className="p-3 text-neutral-400">
                          {item.width && item.height ? `${item.width}x${item.height}` : '—'}
                        </td>
                        <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            <button aria-label="Baixar"
                              type="button"
                              onClick={() => handleDownloadOne(item)}
                              aria-busy={downloadingIds.has(item.id)}
                              className="p-1.5 min-w-6 min-h-6 rounded hover:bg-neutral-800 text-neutral-300 hover:text-white"
                              title="Baixar"
                            >
                              {downloadingIds.has(item.id) ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                            </button>
                            <button aria-label="Descobrir origem"
                              type="button"
                              onClick={() => overlays.openDossier({ item, initialTab: 'reverse-search' })}
                              className="p-1.5 min-w-6 min-h-6 rounded hover:bg-neutral-800 text-neutral-300 hover:text-white"
                              title="Descobrir origem"
                            >
                              <ScanSearch className="w-3.5 h-3.5" />
                            </button>
                            <button aria-label="Detalhes da mídia"
                              type="button"
                              onClick={() => openDetailsFor(item)}
                              className="p-1.5 min-w-6 min-h-6 rounded hover:bg-neutral-800 text-neutral-300 hover:text-white"
                              title="Detalhes da mídia"
                            >
                              <Info className="w-3.5 h-3.5" />
                            </button>

                            {item.elementId && (
                              <button aria-label="Mostrar na página" 
                                onClick={() => handleSafePeek(item)}
                                className="p-1.5 rounded hover:bg-neutral-800 text-neutral-400 hover:text-zinc-200"
                                title="Mostrar na página"
                              >
                                <LocateFixed className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                    </React.Fragment>
                    ))}
                </tbody>
              </table>
            </div>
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
                    {/* Acoes fixas (mesmas do card da grade), sem variar por perfil */}
                    <label
                      className={`w-9 h-9 rounded-full flex items-center justify-center backdrop-blur-md border cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-zinc-800 border-zinc-200 shadow-sm'
                          : 'bg-neutral-900/80 border-neutral-700 hover:bg-neutral-800'
                      }`}
                      title={`Selecionar ${item.title || 'mídia'}`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(item.id)}
                        aria-label={`Selecionar ${item.title || 'mídia'}`}
                        className="w-4 h-4 accent-white cursor-pointer"
                      />
                    </label>

                    <button aria-label="Baixar"
                      type="button"
                      onClick={() => handleDownloadOne(item)}
                      aria-busy={downloadingIds.has(item.id)}
                      className="w-9 h-9 rounded-full bg-white hover:bg-neutral-200 text-neutral-900 font-medium flex items-center justify-center shadow-sm transition-transform hover:scale-105"
                      title="Baixar"
                    >
                      {downloadingIds.has(item.id) ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                    </button>

                    <button aria-label="Descobrir origem"
                      type="button"
                      onClick={() => overlays.openDossier({ item, initialTab: 'reverse-search' })}
                      className="w-9 h-9 rounded-full bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-700 text-zinc-200 flex items-center justify-center shadow-sm transition-transform hover:scale-105"
                      title="Descobrir origem"
                    >
                      <ScanSearch className="w-4 h-4" />
                    </button>

                    <button aria-label="Detalhes da mídia"
                      type="button"
                      onClick={() => openDetailsFor(item)}
                      className="w-9 h-9 rounded-full bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-700 text-zinc-200 flex items-center justify-center shadow-sm transition-transform hover:scale-105"
                      title="Detalhes da mídia"
                    >
                      <Info className="w-4 h-4" />
                    </button>

                    {item.elementId && (
                      <button aria-label="Mostrar na página"
                        type="button"
                        onClick={() => handleSafePeek(item)}
                        className="w-9 h-9 rounded-full bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-700 text-zinc-200 flex items-center justify-center shadow-sm transition-transform hover:scale-105"
                        title="Mostrar na página"
                      >
                        <LocateFixed className="w-4 h-4" />
                      </button>
                    )}

                    <a
                      // O link "self" e a ancora que envolve a midia na pagina: e para onde o
                      // usuario iria se clicasse nela, entao vem antes do permalink deduzido.
                      href={item.contextualData?.links?.find((l) => l.kind === 'self')?.url || item.postUrl || item.videoUrl || item.src}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-9 h-9 rounded-full bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 flex items-center justify-center shadow-sm transition-transform hover:scale-105"
                      title="Abrir em nova aba"
                      aria-label="Abrir em nova aba"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>

                  {/* Bottom caption in feed */}
                  <div className="absolute bottom-4 inset-x-4 p-3 rounded-xl bg-neutral-900/90 backdrop-blur-md border border-neutral-800 flex items-center justify-between text-xs shadow-xl">
                    <div className="truncate max-w-[70%]">
                      {/* A lista e uma coluna de tela cheia item a item: cabecalho de grupo nao
                          tem onde viver aqui, entao o autor aparece na propria legenda. */}
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-neutral-100">Mídia {item.id + 1}</span>
                        <span className="text-neutral-500 text-xs">{typeLabel(item.type)}</span>
                        {item.width && <span className="text-neutral-500 text-xs">{item.width}x{item.height}</span>}
                        {(item.contextualData?.author?.handle || item.contextualData?.author?.name) && (
                          <span className="text-neutral-400 text-xs truncate">
                            {item.contextualData.author.handle
                              ? (item.contextualData.author.handle.startsWith('@')
                                  ? item.contextualData.author.handle
                                  : `@${item.contextualData.author.handle}`)
                              : item.contextualData.author.name}
                          </span>
                        )}
                      </div>
                      <p className="text-neutral-400 text-xs truncate mt-0.5">{item.title || item.alt || 'Mídia sem título'}</p>
                    </div>

                    <button
                      onClick={() => onOpenLightbox(item)}
                      className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white font-medium text-xs border border-neutral-700 transition-colors"
                    >
                      Ver em tela cheia
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        </div>

        {/* Aviso do dock: resultado de downloads, copias e varreduras (substitui as caixas nativas do navegador).
            Fica acima do rodape, dentro do layout: nunca sobre os cards. */}
        {dockNotice && (
          <div
            role={dockNotice.tone === 'error' ? 'alert' : 'status'}
            data-testid="dock-notice"
            data-tone={dockNotice.tone}
            className={`shrink-0 mx-3 my-2 rounded-xl border px-3 py-2 text-xs shadow-lg ${
              dockNotice.tone === 'error'
                ? 'bg-red-950/95 border-red-800 text-red-100'
                : dockNotice.tone === 'ok'
                  ? 'bg-emerald-950/95 border-emerald-800 text-emerald-100'
                  : 'bg-zinc-900/95 border-white/15 text-zinc-100'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <span className="font-semibold">{dockNotice.text}</span>
              <button
                type="button"
                aria-label="Fechar aviso"
                onClick={() => setDockNotice(null)}
                className="shrink-0 rounded p-0.5 hover:bg-white/10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {dockNotice.details && dockNotice.details.length > 0 && (
              <details className="mt-1">
                <summary className="cursor-pointer text-xs opacity-90">Ver detalhes ({dockNotice.details.length})</summary>
                <ul className="mt-1 max-h-32 overflow-y-auto list-disc pl-4 space-y-0.5 text-xs opacity-90" data-testid="dock-notice-details">
                  {dockNotice.details.map((d, i) => (
                    <li key={i} className="break-all">{d}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}

        {/* Rodape fixo, fora da area rolavel: contador, selecao, Mais ações e Baixar */}
        <div
          data-testid="dock-footer"
          className="shrink-0 border-t border-white/10 bg-zinc-950/95 px-3 py-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-xs">
            {/* Esquerda: contador "X de Y" e selecao rapida */}
            <div className="flex items-center gap-2 min-w-0">
              <span
                data-testid="dock-count"
                className="text-zinc-300 text-xs font-mono whitespace-nowrap"
                title="Mídias exibidas de total encontradas na página"
              >
                {filteredList.length} de {mediaList.length}
              </span>

              <span className="text-zinc-600" aria-hidden="true">•</span>

              {selectedIds.size > 0 ? (
                <button
                  onClick={clearSelection}
                  className="text-zinc-400 hover:text-white transition-colors cursor-pointer text-xs underline underline-offset-2"
                >
                  Limpar seleção
                </button>
              ) : (
                <button
                  onClick={selectAll}
                  className="text-zinc-400 hover:text-white transition-colors cursor-pointer text-xs"
                >
                  Selecionar todas
                </button>
              )}
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-2">
              {/* Power Tools Popover */}
              <div className="relative" ref={powerMenuRef}>
                <button aria-label="Mais ações"
                  onClick={() => setShowPowerMenu(!showPowerMenu)}
                  className={`p-2 rounded-xl border transition-all cursor-pointer ${
                    showPowerMenu
                      ? 'bg-zinc-800 border-white/30 text-white'
                      : 'bg-zinc-900/90 hover:bg-zinc-800 border-white/10 text-zinc-400 hover:text-zinc-200'
                  }`}
                  title="Mais ações"
                  aria-expanded={showPowerMenu}
                >
                  <Ellipsis className="w-3.5 h-3.5" />
                </button>

                {showPowerMenu && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowPowerMenu(false)} />
                    <div className={`absolute bottom-full mb-2 w-56 max-w-[calc(100vw-32px)] max-h-[min(460px,70vh)] overflow-y-auto bg-zinc-900/98 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl p-2 z-50 flex flex-col gap-1 text-xs animate-in fade-in slide-in-from-bottom-2 ${
                      powerMenuAlign === 'left' ? 'left-0' : 'right-0'
                    }`}>
                      <div className="px-2 py-1 text-xs font-bold text-zinc-400">
                        Mais ações
                      </div>
                      <button
                        onClick={() => { handleDeduplicatePHash(); setShowPowerMenu(false); }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-zinc-800 text-left text-zinc-200 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <CopyMinus className="w-3.5 h-3.5 text-zinc-300" />
                        <span>Encontrar repetidas</span>
                      </button>
                      <button
                        onClick={() => { onToggleMining(); setShowPowerMenu(false); }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-zinc-800 text-left text-zinc-200 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <ChevronsDown className="w-3.5 h-3.5 text-zinc-300" />
                        <span>{isMining ? 'Parar de rolar' : 'Rolar e coletar'}</span>
                      </button>
                      <button
                        onClick={() => { onToggleSniperMode(); setShowPowerMenu(false); }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-zinc-800 text-left text-zinc-200 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <MousePointerClick className="w-3.5 h-3.5 text-zinc-300" />
                        <span>{isSniperMode ? 'Parar de escolher' : 'Escolher na página'}</span>
                      </button>
                      <button
                        onClick={() => { onScanNow(); setShowPowerMenu(false); }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-zinc-800 text-left text-zinc-200 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-zinc-300" />
                        <span>Procurar de novo</span>
                      </button>
                      <div className="my-1 border-t border-white/10" />
                      <button
                        onClick={() => { handleExportCSV(); setShowPowerMenu(false); }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-zinc-800 text-left text-zinc-200 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-zinc-300" />
                        <span>Exportar planilha (CSV)</span>
                      </button>
                      <button
                        onClick={() => { handleExportJSON(); setShowPowerMenu(false); }}
                        className="w-full px-2.5 py-1.5 rounded-xl hover:bg-zinc-800 text-left text-zinc-200 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <FileJson className="w-3.5 h-3.5 text-zinc-300" />
                        <span>Exportar dados (JSON)</span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Botao principal: Baixar todas (N) / Baixar selecionadas (N) */}
              <button
                onClick={handleBatchDownload}
                disabled={isZipping || filteredList.length === 0}
                className="px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-black font-semibold shadow-md flex items-center gap-2 transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:pointer-events-none active:scale-95"
              >
                {isZipping ? (
                  <>
                    <LoaderCircle className="w-3.5 h-3.5 animate-spin" />
                    <span data-testid="zip-progress">
                      {zipProgress ? `Baixando ${Math.min(zipProgress.done + 1, zipProgress.total)} de ${zipProgress.total}` : 'Preparando...'}
                    </span>
                  </>
                ) : zipSuccess ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-black stroke-[3]" />
                    <span>Pronto</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>{selectedIds.size > 0 ? `Baixar selecionadas (${selectedIds.size})` : `Baixar todas (${filteredList.length})`}</span>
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
                  <Settings className="w-4 h-4 text-neutral-400" />
                  <h3 className="font-semibold text-base text-white">Configurações</h3>
                </div>
                <button
                  onClick={() => setShowSettings(false)}
                  className="p-1 rounded-md hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors"
                  aria-label="Fechar"
                  title="Fechar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Settings Tab Switcher */}
              <div className="flex items-center gap-1 bg-neutral-950 p-1 rounded-lg border border-neutral-800 mb-4">
                <button
                  onClick={() => setSettingsTab('config')}
                  aria-pressed={settingsTab === 'config'}
                  className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    settingsTab === 'config' ? 'bg-white text-black font-semibold shadow-sm' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Geral</span>
                </button>
                <button
                  onClick={() => setSettingsTab('diagnostic')}
                  aria-pressed={settingsTab === 'diagnostic'}
                  className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    settingsTab === 'diagnostic' ? 'bg-white text-black font-semibold shadow-sm' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>Detalhes técnicos</span>
                </button>
              </div>

              {settingsTab === 'config' ? (
                <div className="space-y-3 text-xs">
                  <ThemeSetting />
                  {/* Deep Mining, velocidade de scroll, limite de midias e webhook removidos: nao tinham efeito
                      (openspec/changes/ux-phase1-honest-main-path) */}
                  {/* Min Size Resolution Filter */}
                  <div className="p-3 rounded-lg bg-neutral-800/50 border border-neutral-700/50 space-y-2">
                    <div className="flex justify-between items-center">
                      <label htmlFor="nx-min-size" className="font-medium text-neutral-200">
                        Tamanho mínimo
                      </label>
                      <span className="font-mono text-neutral-400">{config.minSize}px</span>
                    </div>
                    <p className="text-neutral-500 text-xs">
                      Esconde ícones e imagens muito pequenas.
                    </p>
                    <input
                      id="nx-min-size"
                      type="range"
                      min="30"
                      max="500"
                      step="10"
                      value={config.minSize}
                      onChange={(e) => setConfig({ ...config, minSize: Number(e.target.value) })}
                      className="w-full accent-neutral-500 cursor-pointer h-1 bg-neutral-700 rounded-full appearance-none"
                    />
                    <div className="flex justify-between text-xs text-neutral-500">
                      <span>30px</span>
                      <span>150px</span>
                      <span>500px</span>
                    </div>
                  </div>

                  {/* ZIP Compression option */}
                  <div className="flex items-center justify-between p-3 rounded-lg bg-neutral-800/50 border border-neutral-700/50">
                    <div>
                      <label htmlFor="nx-zip-export" className="font-medium text-neutral-200">Baixar em ZIP</label>
                      <p className="text-neutral-500 text-xs">Junta as mídias em um único arquivo.</p>
                    </div>
                    <input
                      id="nx-zip-export"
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
                      <p className="text-neutral-500 text-xs">Converte ao empacotar; os demais formatos ficam como estão.</p>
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
                      <div className="flex items-center gap-1.5 text-emerald-400 font-bold text-xs">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Conexão com a página</span>
                      </div>
                      <span className="text-xs text-neutral-400">
                        {isEmbedded ? 'Conectada: o painel roda dentro da página pela extensão do Chrome (MV3)' : 'Simulador web: fora da extensão, sem acesso à página'}
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800 flex flex-col gap-1">
                      <div className="flex items-center gap-1.5 text-zinc-300 font-bold text-xs">
                        <Activity className="w-3.5 h-3.5" />
                        <span>Mídias coletadas</span>
                      </div>
                      <span className="text-xs text-neutral-400 font-mono">
                        {mediaList.length} mídias ({counts.img} imagens, {counts.video} vídeos, {counts.gif} GIFs)
                      </span>
                    </div>
                  </div>

                  {/* Stream Sniffer Report */}
                  <div className="p-3 rounded-xl bg-neutral-950/80 border border-neutral-800 space-y-2">
                    <h5 className="font-bold text-neutral-200 text-xs flex items-center justify-between">
                      <span>Vídeos em streaming e canvas</span>
                      <span className="text-xs text-zinc-300 font-mono">
                        {mediaList.filter(m => m.src.includes('.m3u8')).length} HLS
                      </span>
                    </h5>
                    <div className="text-xs text-neutral-400 space-y-1">
                      <p>• Vídeos em streaming HLS (.m3u8): <span className="text-white font-mono">{mediaList.filter(m => m.src.includes('.m3u8')).length}</span></p>
                      <p>• Imagens desenhadas em canvas: <span className="text-white font-mono">{mediaList.filter(m => m.originTag === 'canvas').length}</span></p>
                      <p>• Arquivos de vídeo (.mp4/.webm): <span className="text-white font-mono">{mediaList.filter(m => m.type === 'video' && !m.src.includes('.m3u8')).length}</span></p>
                      <p>• Acesso a imagens bloqueadas entre sites (CORS): <span className="text-emerald-400 font-bold">ativo, sem enviar a página de origem (no-referrer) e com regras de rede da extensão (DNR)</span></p>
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
                          <span className="text-emerald-400">Relatório copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-zinc-300" />
                          <span>Copiar relatório (JSON)</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={() => {
                        onScanNow();
                        showDockNotice('Procurando mídias na página de novo...', 'info');
                      }}
                      className="w-full py-2 rounded-lg bg-zinc-200 hover:bg-zinc-300 text-black font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-md"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Procurar de novo</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => setShowSettings(false)}
              className="w-full py-2.5 rounded-lg bg-white hover:bg-neutral-200 text-neutral-900 font-semibold text-sm transition-transform active:scale-95 mt-4"
            >
              Fechar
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
                      Análise com IA
                      {!aiLoading && !aiError && activeAiSource && (
                        <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-zinc-900/40 text-zinc-200 border border-zinc-700/50">
                          {activeAiSource}
                        </span>
                      )}
                    </h3>
                  </div>
                </div>
                <button
                  onClick={() => setShowAiModal(false)}
                  className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
                  aria-label="Fechar"
                  title="Fechar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {aiLoading ? (
                <div className="py-20 flex flex-col items-center justify-center text-center">
                  <div className="relative mb-4">
                    <LoaderCircle className="w-8 h-8 text-zinc-300 animate-spin" />
                    <Sparkles className="w-3.5 h-3.5 text-zinc-200 absolute -top-1 -right-1 animate-pulse" />
                  </div>
                  <p className="text-sm font-semibold text-neutral-100">Analisando a mídia com IA...</p>
                  <p className="text-xs text-neutral-400 mt-1.5 max-w-xs leading-relaxed">
                    Identificando cores e objetos e sugerindo prompts para Midjourney e Flux.
                  </p>
                </div>
              ) : aiError ? (
                <div role="alert" className="py-12 flex flex-col items-center justify-center text-center">
                  <TriangleAlert className="w-8 h-8 text-amber-400 mb-3" />
                  <p className="text-sm font-semibold text-neutral-100">Análise de IA indisponível</p>
                  <p className="text-xs text-neutral-300 mt-1.5 max-w-xs leading-relaxed">{aiError.message}</p>
                  {aiError.code && (
                    <p className="text-xs font-mono text-neutral-500 mt-2">Código: {aiError.code}</p>
                  )}
                  <button
                    onClick={() => handleAnalyzeAI(activeAiMedia)}
                    className="mt-4 px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-xs font-medium flex items-center gap-1.5 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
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
                        <span className="text-xs font-bold px-2 py-0.5 rounded bg-zinc-200/10 text-zinc-300 border border-zinc-200/20">
                          {activeAiAnalysis?.category || 'Sem categoria'}
                        </span>
                        {activeAiAnalysis?.detectedObjects && activeAiAnalysis.detectedObjects.length > 0 && (
                          <span className="text-xs text-neutral-400 truncate">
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
                        <h5 className="text-xs font-semibold text-neutral-300 flex items-center gap-1.5">
                          <Palette className="w-3.5 h-3.5 text-zinc-300" />
                          <span>Paleta de cores (clique para copiar)</span>
                        </h5>
                        {copiedHex && (
                          <span className="text-xs text-emerald-400 font-mono flex items-center gap-1">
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
                            <span className="font-mono text-xs text-neutral-400 group-hover:text-white transition-colors">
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
                          <Sparkles className="w-3.5 h-3.5 text-zinc-300" />
                          <h5 className="text-xs font-semibold text-neutral-300">
                            Prompt sugerido
                          </h5>
                        </div>
                        <div className="flex rounded-lg bg-neutral-950 p-0.5 border border-neutral-800">
                          <button
                            onClick={() => setSelectedPromptTab('midjourney')}
                            aria-pressed={selectedPromptTab === 'midjourney'}
                            className={`px-2 py-0.5 rounded text-xs font-medium transition-colors ${
                              selectedPromptTab === 'midjourney'
                                ? 'bg-neutral-800 text-white'
                                : 'text-neutral-400 hover:text-neutral-200'
                            }`}
                          >
                            Midjourney v6
                          </button>
                          <button
                            onClick={() => setSelectedPromptTab('flux')}
                            aria-pressed={selectedPromptTab === 'flux'}
                            className={`px-2 py-0.5 rounded text-xs font-medium transition-colors ${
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
                        <div className="p-2.5 rounded-lg bg-neutral-950 border border-neutral-800 text-xs font-mono text-neutral-300 leading-relaxed max-h-24 overflow-y-auto custom-scrollbar select-all">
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
                          className="absolute top-2 right-2 px-2 py-1 rounded bg-neutral-800/90 hover:bg-neutral-700 text-white border border-neutral-700 text-xs font-medium flex items-center gap-1 transition-all shadow-md active:scale-95"
                        >
                          {copiedPrompt === selectedPromptTab ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span className="text-emerald-400">Copiado</span>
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
                    <h5 className="text-xs font-semibold text-neutral-400 mb-2">
                      Tags (clique para filtrar)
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
                  <Pencil className="w-3.5 h-3.5 text-neutral-400" />
                  <span>Editar imagem</span>
                </button>
              )}
              <button
                onClick={() => setShowAiModal(false)}
                className="flex-1 py-2 rounded-lg bg-white hover:bg-neutral-200 text-neutral-950 font-semibold text-xs transition-colors shadow-sm"
              >
                Fechar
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
              title="Arraste para redimensionar"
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
