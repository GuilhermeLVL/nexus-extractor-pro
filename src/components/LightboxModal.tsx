import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import type Hls from 'hls.js';
import { MediaItem } from '../types';
import { 
  X, ChevronLeft, ChevronRight, ChevronDown, Download, ExternalLink, Sparkles, 
  Target, Code, Palette, Check, Copy, Shield, Terminal, FileText, 
  Layers, AlertTriangle, Play, Scan, Camera, MonitorPlay, Gauge, Maximize2,
  Crop, Search, Volume2, VolumeX, Wand2, Music, FileArchive, Compass
} from 'lucide-react';
import { UniversalVideoController } from './UniversalVideoController';

// Code-splitting: sub-modais do Lightbox e hls.js viram chunks sob demanda.
const loadHls = (): Promise<typeof Hls> => import('hls.js').then((m) => m.default);
const UnifiedInspectorSheet = lazy(() =>
  import('./UnifiedInspectorSheet').then((m) => ({ default: m.UnifiedInspectorSheet }))
);
const NexusUnifiedDossierModal = lazy(() =>
  import('./NexusUnifiedDossierModal').then((m) => ({ default: m.NexusUnifiedDossierModal }))
);
const ArtStudioModal = lazy(() => import('./ArtStudioModal').then((m) => ({ default: m.ArtStudioModal })));
const ArtConverterModal = lazy(() =>
  import('./ArtConverterModal').then((m) => ({ default: m.ArtConverterModal }))
);
const DevToolsPanel = lazy(() => import('./DevToolsPanel').then((m) => ({ default: m.DevToolsPanel })));
const AssetTreatmentsModal = lazy(() =>
  import('./AssetTreatmentsModal').then((m) => ({ default: m.AssetTreatmentsModal }))
);

const LightboxLazyLoading: React.FC = () => (
  <div
    className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[10000] px-3 py-1.5 rounded-md bg-neutral-900/90 border border-neutral-800 text-[11px] text-neutral-400 pointer-events-none"
    role="status"
    aria-live="polite"
  >
    Carregando...
  </div>
);
import { extractDominantColorsFromSrc } from '../utils/forensicsAndProcessing';

interface LightboxModalProps {
  item: MediaItem | null;
  items: MediaItem[];
  currentIndex: number;
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (direction: number) => void;
  onDownload: (item: MediaItem) => void;
  onAnalyzeAI?: (item: MediaItem) => void;
  workspace?: 'user' | 'artist' | 'dev' | 'researcher';
  onWorkspaceChange?: (ws: 'user' | 'artist' | 'dev' | 'researcher') => void;
  onOpenArtStudio?: (item: MediaItem) => void;
  onPeek?: (elementId?: string, src?: string, scrollOffset?: number) => void;
  onTriggerPiP?: (elementId?: string) => void;
  onSyncPlay?: (elementId?: string) => void;
}

export const LightboxModal: React.FC<LightboxModalProps> = ({
  item,
  items,
  currentIndex,
  isOpen,
  onClose,
  onNavigate,
  onDownload,
  onAnalyzeAI,
  workspace = 'user',
  onWorkspaceChange,
  onOpenArtStudio,
  onPeek,
  onTriggerPiP,
  onSyncPlay,
}) => {
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [panPosition, setPanPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [startPan, setStartPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showMetadata, setShowMetadata] = useState<boolean>(true);
  const [copiedState, setCopiedState] = useState<string | null>(null);
  const [sha256Hash, setSha256Hash] = useState<string>('Calculando hash...');
  const [videoError, setVideoError] = useState<boolean>(false);
  const [imgError, setImgError] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [capturedFrameSuccess, setCapturedFrameSuccess] = useState<boolean>(false);
  const [inspectorWorkspace, setInspectorWorkspace] = useState<'user' | 'artist' | 'dev' | 'researcher' | null>(null);
  const [showArtStudio, setShowArtStudio] = useState<boolean>(false);
  const [showConverter, setShowConverter] = useState<boolean>(false);
  const [showDevTools, setShowDevTools] = useState<boolean>(false);
  const [showAssetTreatmentsModal, setShowAssetTreatmentsModal] = useState<boolean>(false);
  const [showReverseSearch, setShowReverseSearch] = useState<boolean>(false);
  const [reverseSearchInitialTab, setReverseSearchInitialTab] = useState<'reverse-search' | 'dossier' | 'community'>('reverse-search');
  const [reverseSearchCategory, setReverseSearchCategory] = useState<'all' | 'web' | 'video' | 'facial' | 'art' | 'community' | 'archive' | 'forensic'>('all');
  const [showToolsMenu, setShowToolsMenu] = useState<boolean>(false);
  const [toolsMenuAlign, setToolsMenuAlign] = useState<'left' | 'right'>('right');
  const toolsButtonRef = useRef<HTMLDivElement | null>(null);
  const [livePalette, setLivePalette] = useState<string[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Lente Magnifier & Ferramentas Forenses de Imagem (Padrão InVID/WeVerify OSINT)
  const [isLoupeActive, setIsLoupeActive] = useState<boolean>(false);
  const [loupeZoom, setLoupeZoom] = useState<number>(5);
  const [loupeVisible, setLoupeVisible] = useState<boolean>(false);
  const [loupePos, setLoupePos] = useState<{ x: number; y: number; xPct: number; yPct: number }>({ x: 0, y: 0, xPct: 50, yPct: 50 });
  const [isNegative, setIsNegative] = useState<boolean>(false);
  const [isEdgeSharpen, setIsEdgeSharpen] = useState<boolean>(false);
  const [isMirrored, setIsMirrored] = useState<boolean>(false);
  const [isGrayscale, setIsGrayscale] = useState<boolean>(false);
  const imgContainerRef = useRef<HTMLDivElement | null>(null);

  const resetForensics = () => {
    setIsLoupeActive(false);
    setLoupeVisible(false);
    setIsNegative(false);
    setIsEdgeSharpen(false);
    setIsMirrored(false);
    setIsGrayscale(false);
    setZoomLevel(1);
  };

  // Auto-posicionamento para evitar corte de balão em janelas estreitas
  useEffect(() => {
    if (showToolsMenu && toolsButtonRef.current) {
      const rect = toolsButtonRef.current.getBoundingClientRect();
      if (rect.left < 310) {
        setToolsMenuAlign('left');
      } else {
        setToolsMenuAlign('right');
      }
    }
  }, [showToolsMenu]);

  // HLS: baixar o link da playlist entregaria um texto .m3u8, nao um video. Converte para MP4 real.
  const [hlsDownloadStatus, setHlsDownloadStatus] = useState<string | null>(null);
  const handleDownloadItem = async (target: MediaItem) => {
    const hlsSource = [target.videoUrl, target.src].find((u) => u && /\.m3u8(\?|#|$)/i.test(u));
    if (!hlsSource) {
      onDownload(target);
      return;
    }
    try {
      setHlsDownloadStatus('Convertendo HLS em MP4...');
      const { convertHlsToMp4 } = await import('../utils/hlsToMp4');
      const result = await convertHlsToMp4(hlsSource, {
        onProgress: (done, total) => setHlsDownloadStatus(`Baixando segmentos ${done}/${total}...`),
      });
      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nexus_${target.id}_hls.mp4`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setHlsDownloadStatus(`MP4 gerado: ${(result.bytes / 1048576).toFixed(1)} MB, ${Math.round(result.durationSeconds)} s (${result.method}).`);
    } catch (err: any) {
      setHlsDownloadStatus(`Nao foi possivel converter: ${err?.message || err}`);
    }
    setTimeout(() => setHlsDownloadStatus(null), 8000);
  };

  const handleDownloadAudio = async () => {
    if (!item?.src) return;
    setToastMessage('Extraindo áudio do vídeo...');
    try {
      const response = await fetch(item.src);
      if (response.ok) {
        const blob = await response.blob();
        const audioBlob = new Blob([blob], { type: 'audio/mp4' });
        const url = URL.createObjectURL(audioBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `audio_${item.id || 'extraido'}.m4a`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setToastMessage('Trilha de áudio baixada com sucesso!');
        setTimeout(() => setToastMessage(null), 3000);
        return;
      }
    } catch {
      const a = document.createElement('a');
      a.href = item.src;
      a.download = `audio_${item.id || 'stream'}`;
      a.target = '_blank';
      a.click();
      setToastMessage('Download de áudio iniciado!');
      setTimeout(() => setToastMessage(null), 3000);
    }
  };

  // Audio & Sound Playback Engine
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(1.0);
  const [showUnmutePrompt, setShowUnmutePrompt] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  // Callback ref com estado: garante que o UniversalVideoController receba o elemento
  // assim que o <video> for montado (videoRef.current durante o render ainda e null).
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);
  const attachVideoRef = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
    setVideoElement(el);
  }, []);

  const handleCopyImageOrUrl = async () => {
    if (!item?.src) return;
    try {
      if (item.type === 'img' && !item.src.endsWith('.svg') && !item.src.startsWith('data:image/svg')) {
        const res = await fetch(item.src);
        if (res.ok) {
          const blob = await res.blob();
          await navigator.clipboard.write([
            new ClipboardItem({ [blob.type]: blob })
          ]);
          setCopiedState('image');
          setTimeout(() => setCopiedState(null), 2500);
          return;
        }
      }
      await navigator.clipboard.writeText(item.src);
      setCopiedState('url');
    } catch {
      await navigator.clipboard.writeText(item.src);
      setCopiedState('url');
    }
    setTimeout(() => setCopiedState(null), 2500);
  };

  // Compute SHA-256 for forensical integrity (OSINT)
  const computeHash = useCallback(async (src: string) => {
    try {
      const response = await fetch(src, { mode: 'cors' });
      const buffer = await response.arrayBuffer();
      const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const hex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
      setSha256Hash(hex);
    } catch {
      // Sem acesso aos bytes (CORS/rede): nao ha hash real a exibir.
      setSha256Hash('Hash indisponível (mídia bloqueada por CORS ou rede)');
    }
  }, []);

  useEffect(() => {
    if (!item?.src) return;
    resetForensics();
    setVideoError(false);
    setImgError(false);
    setShowUnmutePrompt(false);
    computeHash(item.src);

    // HLS.js streaming support for .m3u8 playlists
    let hlsInstance: Hls | null = null;
    let cancelled = false;
    if (item.type === 'video' && videoRef.current) {
      const v = videoRef.current;
      v.volume = volume;
      v.muted = isMuted;

      const playNative = () => {
        const playPromise = v.play();
        if (playPromise !== undefined) {
          playPromise.catch(() => {
            v.muted = true;
            v.play().catch(() => {});
            setIsMuted(true);
            setShowUnmutePrompt(true);
          });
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
            const instance = new HlsCtor({
              enableWorker: true,
              lowLatencyMode: true,
            });
            hlsInstance = instance;
            instance.loadSource(item.src);
            instance.attachMedia(v);
            instance.on(HlsCtor.Events.MANIFEST_PARSED, () => {
              v.volume = volume;
              v.muted = isMuted;
              const playPromise = v.play();
              if (playPromise !== undefined) {
                playPromise.catch(() => {
                  // Navegador bloqueou reprodução com áudio automático -> toca mudo e exibe banner
                  v.muted = true;
                  v.play().catch(() => {});
                  setIsMuted(true);
                  setShowUnmutePrompt(true);
                });
              }
            });
            instance.on(HlsCtor.Events.AUDIO_TRACK_LOADED, () => {
              v.volume = volume;
            });
            instance.on(HlsCtor.Events.ERROR, () => {
              setVideoError(true);
            });
          })
          .catch((err) => {
            // Falha ao baixar o chunk do hls.js: exibe o estado de erro do player.
            console.error('Falha ao carregar o modulo hls.js:', err);
            if (!cancelled) setVideoError(true);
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
  }, [item?.src, item?.type, computeHash]);

  const handleToggleMute = () => {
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

  const handleUnmuteExplicitly = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = false;
    videoRef.current.volume = 1.0;
    setVolume(1.0);
    setIsMuted(false);
    setShowUnmutePrompt(false);
    videoRef.current.play().catch(() => {});
  };

  const handleVolumeChange = (newVol: number) => {
    setVolume(newVol);
    if (videoRef.current) {
      videoRef.current.volume = newVol;
      if (newVol > 0 && isMuted) {
        videoRef.current.muted = false;
        setIsMuted(false);
      }
    }
  };

  const handleToggleSpeed = () => {
    const speeds = [0.5, 1, 1.5, 2];
    const nextIdx = (speeds.indexOf(playbackSpeed) + 1) % speeds.length;
    const newSpeed = speeds[nextIdx];
    setPlaybackSpeed(newSpeed);
    if (videoRef.current) {
      videoRef.current.playbackRate = newSpeed;
    }
  };

  const handleTogglePiP = async () => {
    if (!videoRef.current) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await videoRef.current.requestPictureInPicture();
      }
    } catch {}
  };

  const handleCaptureVideoFrame = () => {
    if (!videoRef.current) return;
    const v = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth || 1280;
    canvas.height = v.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `video_frame_${Date.now()}.png`;
      a.click();
      setCapturedFrameSuccess(true);
      setTimeout(() => setCapturedFrameSuccess(false), 2500);
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') onNavigate(1);
      if (e.key === 'ArrowLeft') onNavigate(-1);
      if (e.key === 'Escape') {
        if (showArtStudio) {
          setShowArtStudio(false);
          return;
        }
        if (showConverter) {
          setShowConverter(false);
          return;
        }
        if (showDevTools) {
          setShowDevTools(false);
          return;
        }
        if (showAssetTreatmentsModal) {
          setShowAssetTreatmentsModal(false);
          return;
        }
        if (inspectorWorkspace) {
          setInspectorWorkspace(null);
          return;
        }
        if (showReverseSearch) {
          setShowReverseSearch(false);
          return;
        }
        if (showToolsMenu) {
          setShowToolsMenu(false);
          return;
        }
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onNavigate, onClose, showArtStudio, showConverter, showDevTools, showAssetTreatmentsModal, inspectorWorkspace, showReverseSearch, showToolsMenu]);

  // Extração Cromática Real e Resiliente de Paleta Dominante
  useEffect(() => {
    if (!isOpen || !item?.src || item.type !== 'img') {
      setLivePalette([]);
      return;
    }

    // Se a mídia já tem paleta salva (ex: via análise prévia), usa diretamente
    if (item.aiAnalysis?.palette && item.aiAnalysis.palette.length > 0) {
      setLivePalette(item.aiAnalysis.palette);
      return;
    }

    let isMounted = true;
    extractDominantColorsFromSrc(item.src).then((colors) => {
      if (!isMounted) return;
      if (colors && colors.length > 0) {
        setLivePalette(colors);
        // Persiste na mídia em memória para evitar reprocessamento
        if (!item.aiAnalysis) {
          item.aiAnalysis = { tags: [], palette: colors };
        } else {
          item.aiAnalysis.palette = colors;
        }
      } else {
        setLivePalette([]);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [isOpen, item?.src, item?.type]);

  if (!isOpen || !item) return null;

  const copyToClipboard = async (text: string, label: string, feedbackName?: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Fallback');
      }
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedState(label);
    const friendlyName = feedbackName || (
      label === 'midjourney' ? 'Prompt Midjourney v6' :
      label === 'flux' ? 'Prompt Flux.1' :
      label === 'html_tag' ? 'Tag HTML' :
      label === 'tailwind' ? 'Classes Tailwind' :
      label === 'url' ? 'URL' :
      label === 'sha256' ? 'Hash SHA-256' :
      label === 'markdown_note' ? 'Dossiê Forense Markdown' :
      label === 'image' ? 'Imagem' : 'Item'
    );
    setToastMessage(`${friendlyName} copiado para a área de transferência!`);
    setTimeout(() => {
      setCopiedState(null);
      setToastMessage(null);
    }, 2800);
  };

  const activePalette = (item.aiAnalysis?.palette && item.aiAnalysis.palette.length > 0)
    ? item.aiAnalysis.palette
    : livePalette;

  const computedAspectRatio = item?.width && item?.height
    ? (item.width / item.height >= 1.7) ? '16:9'
      : (item.width / item.height <= 0.6) ? '9:16'
      : (item.width / item.height >= 1.25) ? '4:3'
      : (item.width / item.height <= 0.85) ? '3:4'
      : '1:1'
    : '16:9';

  const subjectDescription = item?.aiAnalysis?.caption 
    || item?.title 
    || item?.alt 
    || 'subject, visual aesthetic composition';

  const tagsDescription = item?.aiAnalysis?.tags?.length 
    ? item.aiAnalysis.tags.join(', ') 
    : 'high aesthetic, 8k resolution, cinematic lighting, photorealistic textures';

  return (
    <div 
      className="fixed inset-0 z-[70] bg-black/95 backdrop-blur-2xl flex flex-col items-center justify-between select-none animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Toast Notification Flutuante */}
      {toastMessage && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 rounded-full bg-neutral-900/95 border border-emerald-500/50 text-emerald-300 text-xs font-semibold shadow-2xl shadow-emerald-950/60 backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-150 pointer-events-none">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 1. TOP BAR: Counter, Clean Title & Essential Actions */}
      <div className="w-full px-6 py-3.5 flex items-center justify-between gap-4 border-b border-white/10 bg-black/60 backdrop-blur-xl z-20">
        
        {/* Left: Counter & Format Tag */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="px-3 py-1 rounded-full bg-white/10 border border-white/10 text-xs text-zinc-200 font-mono">
            {currentIndex + 1} de {items.length}
          </div>
          <div className="px-2.5 py-0.5 rounded-full bg-zinc-200/15 border border-zinc-200/30 text-[10px] uppercase font-mono font-bold tracking-wider text-zinc-200">
            {item.type === 'video' ? 'VÍDEO' : item.type === 'gif' ? 'GIF' : (item.src.includes('.svg') || item.type === 'svg') ? 'SVG' : 'IMG'}
          </div>
          {item.width && item.height && (
            <div className="text-xs text-zinc-400 font-mono hidden md:block">
              {item.width} × {item.height}px
            </div>
          )}
        </div>

        {/* Center: Clean Title / Context */}
        <div className="hidden sm:flex items-center gap-2 max-w-md truncate text-xs text-zinc-400 font-medium">
          <span className="truncate text-zinc-200 font-medium">{item.title || item.alt || 'Mídia Web'}</span>
          {item.sourceDomain && (
            <span className="text-zinc-500 font-mono text-[11px] shrink-0">• {item.sourceDomain}</span>
          )}
        </div>

        {/* Right: Essential Clean Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {item.elementId && onPeek && (
            <button
              onClick={() => {
                onPeek(item.elementId, item.src, item.scrollOffset);
                onClose();
              }}
              className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-white/10 text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
              title="Espiar e destacar elemento original na página"
            >
              <Target className="w-3.5 h-3.5 text-zinc-300" />
              <span className="hidden sm:inline">Espiar no Site</span>
            </button>
          )}

          <a
            href={item.postUrl || item.videoUrl || item.src}
            target="_blank"
            rel="noopener noreferrer"
            className="w-8 h-8 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center transition-all border border-white/10"
            title="Abrir Fonte Original em Nova Aba"
          >
            <ExternalLink className="w-3.5 h-3.5 text-zinc-300" />
          </a>

          <button aria-label="Fechar (ESC)"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-zinc-900 hover:bg-red-950/50 text-zinc-400 hover:text-red-400 flex items-center justify-center transition-all border border-white/10 cursor-pointer"
            title="Fechar (ESC)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. CENTER: Media Display with Left/Right Navigation */}
      <div className="relative flex-1 w-full flex items-center justify-center px-4 py-2 overflow-hidden">
        {/* Navigation Left */}
        {items.length > 1 && (
          <button aria-label="Mídia Anterior (Seta Esquerda)"
            onClick={() => onNavigate(-1)}
            className="absolute left-4 sm:left-8 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-black/60 hover:bg-black/90 border border-white/20 text-white flex items-center justify-center transition-all hover:scale-110 z-20 shadow-2xl"
            title="Mídia Anterior (Seta Esquerda)"
          >
            <ChevronLeft className="w-7 h-7" />
          </button>
        )}

        {/* Navigation Right */}
        {items.length > 1 && (
          <button aria-label="Próxima Mídia (Seta Direita)"
            onClick={() => onNavigate(1)}
            className="absolute right-4 sm:right-8 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-black/60 hover:bg-black/90 border border-white/20 text-white flex items-center justify-center transition-all hover:scale-110 z-20 shadow-2xl"
            title="Próxima Mídia (Seta Direita)"
          >
            <ChevronRight className="w-7 h-7" />
          </button>
        )}

        {/* Media Container */}
        <div className="max-w-[88vw] max-h-[70vh] flex items-center justify-center">
          {item.type === 'video' ? (
            (() => {
              const ytMatch = (item.videoUrl || item.src).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/))([a-zA-Z0-9_-]{11})/);
              const ytId = ytMatch ? ytMatch[1] : null;
              if (ytId) {
                return (
                  <div className="flex flex-col items-center gap-3">
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&rel=0`}
                      title={item.title || "YouTube Video"}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="w-[88vw] max-w-4xl h-[62vh] rounded-xl shadow-2xl border border-white/10 bg-black"
                    />
                    <div className="flex items-center gap-2">
                      <a
                        href={`https://www.youtube.com/watch?v=${ytId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-md"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Abrir no YouTube</span>
                      </a>
                      <button
                        onClick={() => handleDownloadItem(item)}
                        className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold border border-neutral-700 flex items-center gap-1.5 transition-all"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Baixar Thumbnail HD</span>
                      </button>
                    </div>
                  </div>
                );
              }

              if (videoError || (item.isProtectedStream && !item.src.startsWith('http')) || item.src.startsWith('data:image')) {
                return (
                  <div className="relative w-[88vw] max-w-4xl h-[64vh] flex items-center justify-center rounded-2xl overflow-hidden border border-white/10 shadow-2xl bg-black">
                    {/* Full poster background image */}
                    {(item.thumbSrc || item.src) && (
                      <img
                        src={item.thumbSrc || item.src}
                        alt={item.title || "Poster do Vídeo"}
                        className="absolute inset-0 w-full h-full object-contain filter brightness-[0.7] blur-xs"
                      />
                    )}

                    {/* Dark gradient vignette */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/70" />

                    {/* Interactive Play Controls on Poster */}
                    <div className="relative z-10 flex flex-col items-center text-center p-6 max-w-md">
                      {/* Big Play Button */}
                      <button aria-label="Reproduzir agora em Janela Flutuante (Picture-in-Picture)"
                        onClick={() => {
                          if (item.elementId && onTriggerPiP) {
                            onTriggerPiP(item.elementId);
                          } else if (item.elementId && onSyncPlay) {
                            onSyncPlay(item.elementId);
                          } else if (item.postUrl || item.videoUrl) {
                            window.open(item.postUrl || item.videoUrl, '_blank');
                          }
                        }}
                        className="w-16 h-16 rounded-full bg-zinc-200 hover:bg-zinc-300 text-neutral-950 flex items-center justify-center shadow-[0_0_35px_rgba(0,210,255,0.6)] transform hover:scale-110 active:scale-95 transition-all cursor-pointer mb-4"
                        title="Reproduzir agora em Janela Flutuante (Picture-in-Picture)"
                      >
                        <Play className="w-8 h-8 fill-current ml-1" />
                      </button>

                      <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-zinc-950/90 text-zinc-200 border border-zinc-700/60 mb-2">
                        {item.sourceDomain || 'Rede Social'} • Transmissão Nativa
                      </span>

                      <h3 className="text-base font-bold text-white mb-1.5 leading-snug line-clamp-2">
                        {item.title || 'Vídeo Extraído'}
                      </h3>
                      
                      <p className="text-xs text-neutral-300 mb-5 leading-relaxed">
                        Vídeo em streaming dinâmico (MSE). Clique para reproduzir com áudio nativo em janela flutuante:
                      </p>

                      <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full">
                        {onTriggerPiP && item.elementId && (
                          <button
                            onClick={() => onTriggerPiP(item.elementId)}
                            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-zinc-200 to-zinc-300 hover:from-zinc-300 hover:to-zinc-200 text-neutral-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-zinc-950/40 cursor-pointer active:scale-95 transition-all"
                            title="Destacar em janela nativa Picture-in-Picture com áudio e controles"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                            <span>Janela PiP Flutuante</span>
                          </button>
                        )}
                        {onSyncPlay && item.elementId && (
                          <button
                            onClick={() => onSyncPlay(item.elementId)}
                            className="w-full py-2.5 px-4 rounded-xl bg-neutral-800/90 hover:bg-neutral-700 text-white font-semibold text-xs border border-neutral-700 flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-all"
                            title="Rolar até o player original da página e tocar"
                          >
                            <Target className="w-3.5 h-3.5 text-zinc-300" />
                            <span>Sincronizar no Site</span>
                          </button>
                        )}
                      </div>

                      {(item.postUrl || item.videoUrl) && (
                        <a
                          href={item.postUrl || item.videoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-3 text-[11px] text-neutral-400 hover:text-zinc-200 flex items-center gap-1 transition-colors"
                        >
                          <span>Abrir post original no site</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              }

              return (
                <div className="flex flex-col items-center gap-2">
                  <div className="relative group">
                    <video
                      ref={attachVideoRef}
                      src={item.src.includes('.m3u8') ? undefined : item.src}
                      controls
                      autoPlay
                      loop
                      playsInline
                      preload="metadata"
                      onError={() => setVideoError(true)}
                      className="max-w-[88vw] max-h-[64vh] rounded-xl shadow-2xl border border-white/10 outline-none"
                    />

                    {/* Unmute floating banner if autoplay blocked audio */}
                    {showUnmutePrompt && (
                      <button
                        onClick={handleUnmuteExplicitly}
                        className="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-4 py-2 rounded-full bg-zinc-200 hover:bg-zinc-300 text-neutral-950 font-bold text-xs shadow-xl shadow-zinc-950/60 motion-safe:animate-pulse cursor-pointer transition-transform active:scale-95"
                      >
                        <Volume2 className="w-4 h-4" />
                        <span>Clique para Ativar o Som</span>
                      </button>
                    )}
                  </div>

                  {/* Language Reactor Style Video HUD Controller */}
                  <UniversalVideoController
                    videoElement={videoElement}
                    className="max-w-[88vw] mt-1"
                  />
                </div>
              );
            })()
          ) : imgError ? (
            <div className="p-8 rounded-2xl bg-neutral-900/90 border border-neutral-800 text-center max-w-md shadow-2xl">
              <AlertTriangle className="w-12 h-12 text-zinc-300 mx-auto mb-3" />
              <h4 className="text-sm font-bold text-white mb-1">Imagem Protegida por CDN</h4>
              <p className="text-xs text-neutral-400 leading-relaxed mb-4">
                O CDN exige token de sessão direto. Você pode abrir o link canônico ou salvar a mídia.
              </p>
              <div className="flex items-center gap-2">
                <a
                  href={item.src}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-2 rounded-lg bg-zinc-200 hover:bg-zinc-300 text-black font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir Imagem</span>
                </a>
                <button
                  onClick={() => handleDownloadItem(item)}
                  className="px-4 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white font-medium text-xs border border-neutral-700"
                >
                  Baixar
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              {/* Barra Forense Superior (InVID / WeVerify OSINT Standard) */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 p-1.5 rounded-2xl bg-neutral-900/90 border border-white/10 backdrop-blur-md shadow-xl z-20">
                {/* Lupa Magnifier Toggle */}
                <div className="flex items-center gap-1 bg-black/40 p-0.5 rounded-xl border border-white/5">
                  <button
                    onClick={() => {
                      setIsLoupeActive(!isLoupeActive);
                      if (isLoupeActive) setLoupeVisible(false);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      isLoupeActive
                        ? 'bg-zinc-200 text-black shadow-[0_0_15px_rgba(0,210,255,0.5)]'
                        : 'text-neutral-300 hover:text-white hover:bg-neutral-800'
                    }`}
                    title="Ativar/Desativar Lente de Inspeção Pixel-a-Pixel (Magnifier)"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Lupa Forense</span>
                  </button>

                  {isLoupeActive && (
                    <div className="flex items-center gap-0.5 px-1 border-l border-white/10">
                      {[2, 5, 10, 20].map((z) => (
                        <button
                          key={z}
                          onClick={() => setLoupeZoom(z)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                            loupeZoom === z ? 'bg-zinc-200/30 text-zinc-200 border border-zinc-200/50' : 'text-neutral-400 hover:text-white'
                          }`}
                        >
                          {z}x
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Filtro: Espelhamento (Flip Horizontal) */}
                <button
                  onClick={() => setIsMirrored(!isMirrored)}
                  className={`px-2 py-1 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    isMirrored ? 'bg-amber-500/30 text-amber-300 border border-amber-500/50' : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                  }`}
                  title="Espelhar Horizontalmente (identificar montagens espelhadas)"
                >
                  <Crop className="w-3.5 h-3.5" />
                  <span>Espelhar</span>
                </button>

                {/* Filtro: Inversão / Negativo */}
                <button
                  onClick={() => setIsNegative(!isNegative)}
                  className={`px-2 py-1 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    isNegative ? 'bg-zinc-200/30 text-zinc-200 border border-zinc-200/50' : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                  }`}
                  title="Inversão Negativa (revelar marcas d'água sutis e artefatos)"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Negativo</span>
                </button>

                {/* Filtro: Realce de Bordas */}
                <button
                  onClick={() => setIsEdgeSharpen(!isEdgeSharpen)}
                  className={`px-2 py-1 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    isEdgeSharpen ? 'bg-emerald-500/30 text-emerald-300 border border-emerald-500/50' : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                  }`}
                  title="Realçar Contornos e Contraste (detectar cortes e recortes)"
                >
                  <Scan className="w-3.5 h-3.5" />
                  <span>Realce</span>
                </button>

                {/* Filtro: Monocromático */}
                <button
                  onClick={() => setIsGrayscale(!isGrayscale)}
                  className={`px-2 py-1 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    isGrayscale ? 'bg-slate-500/30 text-slate-200 border border-slate-500/50' : 'text-neutral-400 hover:text-white hover:bg-neutral-800'
                  }`}
                  title="Tons de Cinza (análise de luminância)"
                >
                  <Palette className="w-3.5 h-3.5" />
                  <span>B&W</span>
                </button>

                {/* Resetar Filtros */}
                {(isNegative || isEdgeSharpen || isMirrored || isGrayscale || isLoupeActive) && (
                  <button
                    onClick={resetForensics}
                    className="px-2 py-1 rounded-xl text-xs font-medium text-neutral-400 hover:text-zinc-200 hover:bg-zinc-950/40 transition-colors cursor-pointer"
                    title="Restaurar visualização original"
                  >
                    Resetar
                  </button>
                )}
              </div>

              {/* Container da Imagem com Lupa Magnifier Flutuante */}
              <div
                ref={imgContainerRef}
                onMouseMove={(e) => {
                  if (!isLoupeActive || !imgContainerRef.current) return;
                  const rect = imgContainerRef.current.getBoundingClientRect();
                  const x = e.clientX - rect.left;
                  const y = e.clientY - rect.top;
                  const xPct = Math.max(0, Math.min(100, (x / rect.width) * 100));
                  const yPct = Math.max(0, Math.min(100, (y / rect.height) * 100));
                  setLoupePos({ x, y, xPct, yPct });
                  setLoupeVisible(true);
                }}
                onMouseEnter={() => {
                  if (isLoupeActive) setLoupeVisible(true);
                }}
                onMouseLeave={() => setLoupeVisible(false)}
                className="relative inline-block overflow-hidden rounded-xl cursor-crosshair group"
              >
                <img
                  src={item.src}
                  alt={item.alt || item.title || 'Mídia em exibição'}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  style={{
                    filter: `${isNegative ? 'invert(1)' : ''} ${isEdgeSharpen ? 'contrast(180%) saturate(140%) brightness(110%)' : ''} ${isGrayscale ? 'grayscale(1)' : ''}`,
                    transform: `${isMirrored ? 'scaleX(-1)' : ''}`
                  }}
                  className="max-w-[88vw] max-h-[66vh] object-contain rounded-xl shadow-2xl border border-white/10 transition-all duration-200 select-none pointer-events-auto"
                />

                {/* Lente Magnifier Digital Circular Flutuante (InVID Loupe) */}
                {isLoupeActive && loupeVisible && (
                  <div
                    style={{
                      left: `${loupePos.x}px`,
                      top: `${loupePos.y}px`,
                      width: '180px',
                      height: '180px',
                      transform: 'translate(-50%, -50%)',
                      backgroundImage: `url(${item.src})`,
                      backgroundPosition: `${loupePos.xPct}% ${loupePos.yPct}%`,
                      backgroundSize: `${loupeZoom * 100}%`,
                      backgroundRepeat: 'no-repeat',
                      filter: `${isNegative ? 'invert(1)' : ''} ${isEdgeSharpen ? 'contrast(180%) saturate(140%) brightness(110%)' : ''} ${isGrayscale ? 'grayscale(1)' : ''}`
                    }}
                    className="absolute pointer-events-none rounded-full border-2 border-white/80 shadow-[0_0_25px_rgba(255,255,255,0.25)] z-50 bg-black/90 overflow-hidden"
                  >
                    {/* Retículo Central da Lupa */}
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-40">
                      <div className="w-full h-px bg-white" />
                      <div className="h-full w-px bg-white absolute" />
                    </div>
                    {/* Badge de Zoom */}
                    <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-black/80 text-white border border-white/20">
                      {loupeZoom}x
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. BOTTOM FLOATING DOCK: Unified, Intuitive & Clean */}
      <div className="w-full px-6 py-3 bg-neutral-950/90 border-t border-white/10 backdrop-blur-md z-20">
        <div className="flex flex-wrap items-center justify-between gap-3 max-w-5xl mx-auto relative">
          
          {/* Left: Dominant Colors & Technical Specs (subtle, non-intrusive) */}
          <div className="flex items-center gap-3">
            {activePalette.length > 0 && item.type === 'img' && (
              <div className="flex items-center gap-1.5 bg-neutral-900/90 px-2.5 py-1 rounded-xl border border-white/10 shadow-sm">
                <span className="text-[10px] uppercase font-bold text-neutral-400 mr-1 hidden sm:inline">Cores:</span>
                {activePalette.map((color, i) => (
                  <button
                    key={i}
                    onClick={() => copyToClipboard(color, `hex-${i}`)}
                    className="w-4 h-4 rounded-full border border-white/20 shadow-sm transition-transform hover:scale-125 relative group cursor-pointer"
                    style={{ backgroundColor: color }}
                    title={`Copiar ${color}`}
                  >
                    {copiedState === `hex-${i}` && (
                      <span className="absolute -top-7 left-1/2 -translate-x-1/2 bg-black text-white text-[9px] px-1.5 py-0.5 rounded border border-white/20 font-mono z-30">
                        OK
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}

            {/* Resolution / Dimensions */}
            {item.width && item.height ? (
              <span className="text-[11px] font-mono text-neutral-400 bg-neutral-900/60 px-2 py-0.5 rounded-lg border border-white/5 hidden md:inline">
                {item.width} × {item.height} ({ (item.width / item.height).toFixed(2) }:1)
              </span>
            ) : null}
          </div>

          {/* Right: Primary Unified Actions & Smart Tools Dropdown */}
          <div className="flex items-center gap-2">
            
            {/* Direct Quick Action: Tratativas Pro (Image) / Extrair Áudio (Video) */}
            {item.type === 'img' && (
              <button
                onClick={() => setShowAssetTreatmentsModal(true)}
                className="px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-zinc-200 hover:text-white font-semibold text-xs flex items-center gap-1.5 transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-sm"
                title="Remover fundo transparente (Magic Cutout), gerar kit de favicons e dark mode"
              >
                <Wand2 className="w-3.5 h-3.5 text-zinc-300" />
                <span className="hidden sm:inline">Tratativas Pro</span>
              </button>
            )}

            {item.type === 'video' && (
              <button
                onClick={handleDownloadAudio}
                className="px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-zinc-200 hover:text-white font-semibold text-xs flex items-center gap-1.5 transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-sm"
                title="Extrair e baixar a faixa de áudio nativa do vídeo"
              >
                <Music className="w-3.5 h-3.5 text-zinc-300" />
                <span className="hidden sm:inline">Extrair Áudio</span>
              </button>
            )}

            {/* Ferramentas Inteligentes Popover Toggle */}
            <div className="relative" ref={toolsButtonRef}>
              <button
                onClick={() => setShowToolsMenu(!showToolsMenu)}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                  showToolsMenu
                    ? 'bg-white text-black border-white shadow-sm'
                    : 'bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border-white/10'
                }`}
                title="Abrir recursos avançados (Edição, IA, DevTools, Pesquisa Reversa)"
              >
                <Sparkles className={`w-3.5 h-3.5 ${showToolsMenu ? 'text-black' : 'text-zinc-300'}`} />
                <span>Mais Ações</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${showToolsMenu ? 'rotate-180' : ''}`} />
              </button>

              {/* Smart Tools Popover (Anti-Overflow e Auto-Alinhamento) */}
              {showToolsMenu && (
                <>
                  <div 
                    className="fixed inset-0 z-30" 
                    onClick={() => setShowToolsMenu(false)}
                  />
                  <div 
                    className={`absolute bottom-full mb-2 w-72 max-w-[calc(100vw-32px)] max-h-[min(540px,75vh)] overflow-y-auto bg-neutral-900/98 border border-white/15 rounded-2xl shadow-2xl backdrop-blur-xl p-2 z-40 animate-in fade-in slide-in-from-bottom-2 duration-150 ${
                      toolsMenuAlign === 'left' ? 'left-0' : 'right-0'
                    }`}
                  >
                    
                    {/* Category: Edição & Criativo */}
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                      Edição & Criatividade
                    </div>
                    {item.type === 'img' && (
                      <button
                        onClick={() => {
                          setShowConverter(true);
                          setShowToolsMenu(false);
                        }}
                        className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium text-neutral-200 hover:bg-neutral-800 hover:text-white flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <Crop className="w-4 h-4 text-zinc-300" />
                        <div>
                          <div className="font-semibold">Otimizar & Recortar (Crop)</div>
                          <div className="text-[10px] text-neutral-400">Converter para WebP/PNG/JPEG</div>
                        </div>
                      </button>
                    )}

                    {item.type === 'img' && (
                      <button
                        onClick={() => {
                          setShowArtStudio(true);
                          setShowToolsMenu(false);
                        }}
                        className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium text-neutral-200 hover:bg-neutral-800 hover:text-white flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <Palette className="w-4 h-4 text-zinc-300" />
                        <div>
                          <div className="font-semibold">Estúdio Canvas & Filtros</div>
                          <div className="text-[10px] text-neutral-400">Desenhar, adicionar texto e exportar</div>
                        </div>
                      </button>
                    )}


                    <div className="h-px bg-white/10 my-1" />

                    {/* Category: Inteligência & Pesquisa */}
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                      Inteligência & Busca
                    </div>
                    <button
                      onClick={() => {
                        setReverseSearchCategory('all');
                        setReverseSearchInitialTab('reverse-search');
                        setShowReverseSearch(true);
                        setShowToolsMenu(false);
                      }}
                      className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium text-neutral-200 hover:bg-neutral-800 hover:text-white flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <Compass className="w-4 h-4 text-zinc-300 shrink-0" />
                      <div>
                        <div className="font-semibold">
                          {item.type === 'video' ? 'Busca Reversa por Frames (OSINT)' : 'Dossiê Pericial & Metabusca Reversa'}
                        </div>
                        <div className="text-[10px] text-neutral-400">
                          {item.type === 'video' ? 'Extrair keyframes, pausar frame e buscar no Lens/Yandex/TinEye' : 'Laudo de proveniência, SHA-256, biometria facial e OSINT multirrede'}
                        </div>
                      </div>
                    </button>

                    {item.type === 'img' && (
                      <button
                        onClick={() => {
                          setShowAssetTreatmentsModal(true);
                          setShowToolsMenu(false);
                        }}
                        className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium text-neutral-200 hover:bg-neutral-800 hover:text-white flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <Wand2 className="w-4 h-4 text-zinc-300" />
                        <div>
                          <div className="font-semibold">Tratativas de Ativos Pro</div>
                          <div className="text-[10px] text-neutral-400">Remover fundo (cutout), Favicons, Dark mode</div>
                        </div>
                      </button>
                    )}

                    {item.type === 'video' && (
                      <button
                        onClick={() => {
                          handleDownloadAudio();
                          setShowToolsMenu(false);
                        }}
                        className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium text-neutral-200 hover:bg-neutral-800 hover:text-white flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <Music className="w-4 h-4 text-zinc-300" />
                        <div>
                          <div className="font-semibold">Extrair Audio do Video</div>
                          <div className="text-[10px] text-neutral-400">Salvar trilha sonora em arquivo</div>
                        </div>
                      </button>
                    )}

                    <div className="h-px bg-white/10 my-1" />

                    {/* Category: Desenvolvedor */}
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                      Desenvolvedor
                    </div>
                    <button
                      onClick={() => {
                        setShowDevTools(true);
                        setShowToolsMenu(false);
                      }}
                      className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium text-neutral-200 hover:bg-neutral-800 hover:text-white flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <Code className="w-4 h-4 text-zinc-300" />
                      <div>
                        <div className="font-semibold">Painel DevTools Completo</div>
                        <div className="text-[10px] text-neutral-400">Picture tag, CSS, Base64, fetch code</div>
                      </div>
                    </button>

                    <button
                      onClick={() => {
                        setInspectorWorkspace(item.type === 'img' ? 'artist' : 'dev');
                        setShowToolsMenu(false);
                      }}
                      className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium text-neutral-200 hover:bg-neutral-800 hover:text-white flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <Layers className="w-4 h-4 text-zinc-300" />
                      <div>
                        <div className="font-semibold">Inspetor Unificado</div>
                        <div className="text-[10px] text-neutral-400">Workspaces Usuário, Artista, Dev e Pesquisa</div>
                      </div>
                    </button>

                    <div className="grid grid-cols-2 gap-1 my-1 px-1">
                      <button
                        onClick={() => {
                          const tag = item.type === 'video' 
                            ? `<video src="${item.src}" controls playsinline></video>`
                            : `<img src="${item.src}" alt="${item.alt || ''}" width="${item.width || 800}" height="${item.height || 600}" loading="lazy" />`;
                          copyToClipboard(tag, 'html_tag');
                          setShowToolsMenu(false);
                        }}
                        className="px-2 py-1.5 rounded-lg bg-neutral-800/80 hover:bg-neutral-700 text-neutral-300 text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
                      >
                        <Code className="w-3 h-3 text-zinc-300" />
                        <span>Tag HTML</span>
                      </button>
                      <button
                        onClick={() => {
                          copyToClipboard(sha256Hash, 'sha256');
                          setShowToolsMenu(false);
                        }}
                        className="px-2 py-1.5 rounded-lg bg-neutral-800/80 hover:bg-neutral-700 text-neutral-300 text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
                        title="Copiar Hash SHA-256"
                      >
                        <Shield className="w-3 h-3 text-zinc-300" />
                        <span>Hash SHA-256</span>
                      </button>
                    </div>

                    {onAnalyzeAI && (
                      <>
                        <div className="h-px bg-white/10 my-1" />
                        <button
                          onClick={() => {
                            onAnalyzeAI(item);
                            setShowToolsMenu(false);
                          }}
                          className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-bold text-black bg-white hover:bg-zinc-200 flex items-center gap-2.5 shadow-sm transition-all cursor-pointer"
                        >
                          <Sparkles className="w-4 h-4 text-black" />
                          <div>
                            <div>Analisar com IA Multimodal</div>
                            <div className="text-[10px] text-zinc-700 font-normal">Extrair texto, OCR e contexto</div>
                          </div>
                        </button>
                      </>
                    )}

                  </div>
                </>
              )}
            </div>

            {/* Quick Copy Action */}
            <button
              onClick={handleCopyImageOrUrl}
              className="px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95"
              title="Copiar imagem para a área de transferência (ou URL)"
            >
              {copiedState === 'image' || copiedState === 'url' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400 font-bold">Copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-neutral-400" />
                  <span>Copiar</span>
                </>
              )}
            </button>

            {hlsDownloadStatus && (
              <span className="text-[11px] text-neutral-300 max-w-[260px] truncate" role="status" aria-live="polite" title={hlsDownloadStatus}>
                {hlsDownloadStatus}
              </span>
            )}

            {/* Download Alta Resolução (Primary CTA) */}
            <button
              onClick={() => handleDownloadItem(item)}
              className="px-4 py-2 rounded-xl bg-white hover:bg-neutral-100 text-neutral-950 text-xs font-bold flex items-center gap-2 shadow-lg shadow-white/10 transition-all cursor-pointer active:scale-95 shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>Baixar<span className="hidden sm:inline"> Alta Resolução</span></span>
            </button>
          </div>

        </div>
      </div>
      {/* Unified Inspector Sheet */}
      <Suspense fallback={inspectorWorkspace ? <LightboxLazyLoading /> : null}>
        <UnifiedInspectorSheet
          item={item}
          isOpen={Boolean(inspectorWorkspace)}
          onClose={() => setInspectorWorkspace(null)}
          workspace={inspectorWorkspace || 'user'}
          onWorkspaceChange={(ws) => {
            setInspectorWorkspace(ws);
            if (onWorkspaceChange) onWorkspaceChange(ws);
          }}
          onDownload={onDownload}
        />
      </Suspense>

      {showReverseSearch && (
        <Suspense fallback={<LightboxLazyLoading />}>
          <NexusUnifiedDossierModal
            item={item}
            isOpen={true}
            onClose={() => setShowReverseSearch(false)}
            initialTab={reverseSearchInitialTab}
          />
        </Suspense>
      )}

      {showConverter && (
        <Suspense fallback={<LightboxLazyLoading />}>
          <ArtConverterModal
            item={item}
            isOpen={true}
            onClose={() => setShowConverter(false)}
          />
        </Suspense>
      )}

      {showDevTools && (
        <Suspense fallback={<LightboxLazyLoading />}>
          <DevToolsPanel
            item={item}
            isOpen={true}
            onClose={() => setShowDevTools(false)}
          />
        </Suspense>
      )}

      {showAssetTreatmentsModal && (
        <Suspense fallback={<LightboxLazyLoading />}>
          <AssetTreatmentsModal
            item={item}
            isOpen={true}
            onClose={() => setShowAssetTreatmentsModal(false)}
          />
        </Suspense>
      )}

      {/* Art Studio Canvas Modal */}
      {showArtStudio && item && item.type === 'img' && (
        <Suspense fallback={<LightboxLazyLoading />}>
          <ArtStudioModal
            item={item}
            isOpen={true}
            onClose={() => setShowArtStudio(false)}
          />
        </Suspense>
      )}

    </div>
  );
};
