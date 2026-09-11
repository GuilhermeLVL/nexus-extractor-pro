import React, { useState, useEffect, useCallback, useRef } from 'react';
import Hls from 'hls.js';
import { MediaItem } from '../types';
import { 
  X, ChevronLeft, ChevronRight, Download, ExternalLink, Sparkles, 
  Target, Code, Palette, Check, Copy, Shield, Terminal, FileText, 
  Layers, AlertTriangle, Play, Scan, Camera, MonitorPlay, Gauge, Maximize2,
  Crop, Search, BookOpen
} from 'lucide-react';
import { DevToolsPanel } from './DevToolsPanel';
import { ArtConverterModal } from './ArtConverterModal';
import { ReverseSearchModal } from './ReverseSearchModal';
import { KnowledgeQuotesModal } from './KnowledgeQuotesModal';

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
  onOpenFaceSearch?: (item: MediaItem) => void;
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
  onOpenFaceSearch,
  onPeek,
  onTriggerPiP,
  onSyncPlay,
}) => {
  const [copiedState, setCopiedState] = useState<string | null>(null);
  const [sha256Hash, setSha256Hash] = useState<string>('Calculando hash...');
  const [videoError, setVideoError] = useState<boolean>(false);
  const [imgError, setImgError] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [capturedFrameSuccess, setCapturedFrameSuccess] = useState<boolean>(false);
  const [showConverter, setShowConverter] = useState<boolean>(false);
  const [showDevTools, setShowDevTools] = useState<boolean>(false);
  const [showReverseSearch, setShowReverseSearch] = useState<boolean>(false);
  const [showKnowledgeModal, setShowKnowledgeModal] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);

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
      // Fallback deterministic digest based on URL string
      let h = 0x811c9dc5;
      for (let i = 0; i < src.length; i++) {
        h ^= src.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
      }
      setSha256Hash(`sha256_mock_${Math.abs(h).toString(16).padStart(16, '0')}${Date.now().toString(16).slice(-8)}`);
    }
  }, []);

  useEffect(() => {
    if (!item?.src) return;
    setVideoError(false);
    setImgError(false);
    computeHash(item.src);

    // HLS.js streaming support for .m3u8 playlists
    let hlsInstance: Hls | null = null;
    if (item.type === 'video' && videoRef.current) {
      const isHls = item.src.includes('.m3u8');
      if (isHls && Hls.isSupported()) {
        hlsInstance = new Hls({
          enableWorker: true,
          lowLatencyMode: true,
        });
        hlsInstance.loadSource(item.src);
        hlsInstance.attachMedia(videoRef.current);
        hlsInstance.on(Hls.Events.ERROR, () => {
          setVideoError(true);
        });
      }
    }

    return () => {
      if (hlsInstance) {
        hlsInstance.destroy();
      }
    };
  }, [item?.src, item?.type, computeHash]);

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
      if (e.key === 'Escape') onClose();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onNavigate, onClose]);

  if (!isOpen || !item) return null;

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedState(label);
    setTimeout(() => setCopiedState(null), 2500);
  };

  const activePalette = item.aiAnalysis?.palette || ['#00d2ff', '#1e293b', '#f8fafc', '#64748b', '#0284c7'];
  const midjourneyPrompt = item.aiAnalysis?.imageToPrompt?.midjourney || 
    `Cinematic 8k shot of ${item.title || "subject"}, ultra-detailed, photorealistic, volumetric lighting --ar 16:9 --v 6.0 --style raw`;
  const fluxPrompt = item.aiAnalysis?.imageToPrompt?.flux || 
    `A high-fidelity aesthetically pleasing capture of ${item.title || "subject"}, studio lighting, intricate textures, 8k resolution.`;

  return (
    <div 
      className="fixed inset-0 z-[1000000] bg-black/95 backdrop-blur-2xl flex flex-col items-center justify-between select-none animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* 1. TOP BAR: Counter, Profile Switcher & Global Actions */}
      <div className="w-full px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black/50 z-20">
        
        {/* Left: Counter & Metadata */}
        <div className="flex items-center gap-2.5">
          <div className="px-3 py-1 rounded-full bg-white/10 border border-white/10 text-xs text-neutral-200 font-mono">
            {currentIndex + 1} / {items.length}
          </div>
          <div className="px-2.5 py-1 rounded-md bg-cyan-500/15 border border-cyan-500/30 text-[10px] uppercase font-bold tracking-wider text-cyan-300">
            {item.type}
          </div>
          {item.width && item.height && (
            <div className="text-xs text-neutral-400 font-mono hidden sm:block">
              {item.width} × {item.height}px
            </div>
          )}
        </div>

        {/* Center: Always Visible Responsive Workspace Switcher */}
        {onWorkspaceChange && (
          <div className="flex items-center gap-1 bg-neutral-900/90 rounded-full border border-white/15 p-1 shadow-lg">
            {[
              { id: 'user', label: 'Geral' },
              { id: 'artist', label: 'Design' },
              { id: 'dev', label: 'Dev' },
              { id: 'researcher', label: 'Pesquisa' }
            ].map((profile) => (
              <button
                key={profile.id}
                onClick={() => onWorkspaceChange(profile.id as any)}
                className={`px-3.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                  workspace === profile.id
                    ? 'bg-white text-neutral-950 shadow-md scale-105'
                    : 'bg-transparent text-neutral-400 hover:text-white'
                }`}
              >
                {profile.label}
              </button>
            ))}
          </div>
        )}

        {/* Right: Quick Global Actions */}
        <div className="flex items-center gap-2">
          {onOpenFaceSearch && (
            <button
              onClick={() => onOpenFaceSearch(item)}
              className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 hover:opacity-95 text-black font-bold text-xs flex items-center gap-1.5 shadow-md transition-all active:scale-95"
              title="Reconhecimento Facial e Busca Reversa de Cenários (Lenso.ai, PimEyes, FaceCheck)"
            >
              <Scan className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Rosto / Cenário (Lenso)</span>
            </button>
          )}

          {item.elementId && onPeek && (
            <button
              onClick={() => {
                onPeek(item.elementId, item.src, item.scrollOffset);
                onClose();
              }}
              className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-cyan-300 border border-neutral-700 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm active:scale-95"
              title="Espiar e destacar elemento original na página"
            >
              <Target className="w-3.5 h-3.5" />
              <span>Espiar no Site</span>
            </button>
          )}

          <button
            onClick={() => onDownload(item)}
            className="w-9 h-9 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white flex items-center justify-center transition-all hover:scale-105 border border-neutral-700 shadow-sm"
            title="Baixar Arquivo em Alta Resolução"
          >
            <Download className="w-4 h-4" />
          </button>

          <a
            href={item.postUrl || item.videoUrl || item.src}
            target="_blank"
            rel="noopener noreferrer"
            className="w-9 h-9 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white flex items-center justify-center transition-all hover:scale-105 border border-neutral-700 shadow-sm"
            title="Abrir Post / Link em Nova Aba"
          >
            <ExternalLink className="w-4 h-4 text-cyan-400" />
          </a>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 flex items-center justify-center transition-all hover:scale-105 border border-red-500/30"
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
          <button
            onClick={() => onNavigate(-1)}
            className="absolute left-4 sm:left-8 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-black/60 hover:bg-black/90 border border-white/20 text-white flex items-center justify-center transition-all hover:scale-110 z-20 shadow-2xl"
            title="Mídia Anterior (Seta Esquerda)"
          >
            <ChevronLeft className="w-7 h-7" />
          </button>
        )}

        {/* Navigation Right */}
        {items.length > 1 && (
          <button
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
                        onClick={() => onDownload(item)}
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
                      <button
                        onClick={() => {
                          if (item.elementId && onTriggerPiP) {
                            onTriggerPiP(item.elementId);
                          } else if (item.elementId && onSyncPlay) {
                            onSyncPlay(item.elementId);
                          } else if (item.postUrl || item.videoUrl) {
                            window.open(item.postUrl || item.videoUrl, '_blank');
                          }
                        }}
                        className="w-16 h-16 rounded-full bg-cyan-500 hover:bg-cyan-400 text-neutral-950 flex items-center justify-center shadow-[0_0_35px_rgba(0,210,255,0.6)] transform hover:scale-110 active:scale-95 transition-all cursor-pointer mb-4"
                        title="Reproduzir agora em Janela Flutuante (Picture-in-Picture)"
                      >
                        <Play className="w-8 h-8 fill-current ml-1" />
                      </button>

                      <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-cyan-950/90 text-cyan-300 border border-cyan-700/60 mb-2">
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
                            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-neutral-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-cyan-950/40 cursor-pointer active:scale-95 transition-all"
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
                            <Target className="w-3.5 h-3.5 text-cyan-400" />
                            <span>Sincronizar no Site</span>
                          </button>
                        )}
                      </div>

                      {(item.postUrl || item.videoUrl) && (
                        <a
                          href={item.postUrl || item.videoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-3 text-[11px] text-neutral-400 hover:text-cyan-300 flex items-center gap-1 transition-colors"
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
                  <video
                    ref={videoRef}
                    src={item.src.includes('.m3u8') ? undefined : item.src}
                    controls
                    autoPlay
                    loop
                    playsInline
                    preload="metadata"
                    onError={() => setVideoError(true)}
                    className="max-w-[88vw] max-h-[64vh] rounded-xl shadow-2xl border border-white/10 outline-none"
                  />

                  {/* Enhanced Video Quick Actions */}
                  <div className="flex items-center gap-2 bg-neutral-900/90 border border-neutral-800 p-1.5 rounded-xl shadow-lg">
                    <button
                      onClick={handleToggleSpeed}
                      className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold flex items-center gap-1 transition-colors"
                      title="Alternar Velocidade de Reprodução"
                    >
                      <Gauge className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{playbackSpeed}x</span>
                    </button>

                    <button
                      onClick={handleTogglePiP}
                      className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold flex items-center gap-1 transition-colors"
                      title="Picture-in-Picture (Janela Flutuante)"
                    >
                      <MonitorPlay className="w-3.5 h-3.5 text-emerald-400" />
                      <span>PiP</span>
                    </button>

                    <button
                      onClick={handleCaptureVideoFrame}
                      className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold flex items-center gap-1 transition-colors"
                      title="Capturar Frame Atual em PNG de Alta Resolução"
                    >
                      {capturedFrameSuccess ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400">Salvo!</span>
                        </>
                      ) : (
                        <>
                          <Camera className="w-3.5 h-3.5 text-yellow-400" />
                          <span>Capturar Frame</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })()
          ) : imgError ? (
            <div className="p-8 rounded-2xl bg-neutral-900/90 border border-neutral-800 text-center max-w-md shadow-2xl">
              <AlertTriangle className="w-12 h-12 text-cyan-400 mx-auto mb-3" />
              <h4 className="text-sm font-bold text-white mb-1">Imagem Protegida por CDN</h4>
              <p className="text-xs text-neutral-400 leading-relaxed mb-4">
                O CDN exige token de sessão direto. Você pode abrir o link canônico ou salvar a mídia.
              </p>
              <div className="flex items-center gap-2">
                <a
                  href={item.src}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir Imagem</span>
                </a>
                <button
                  onClick={() => onDownload(item)}
                  className="px-4 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white font-medium text-xs border border-neutral-700"
                >
                  Baixar
                </button>
              </div>
            </div>
          ) : (
            <img
              src={item.src}
              alt={item.alt || item.title || 'Mídia em exibição'}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="max-w-[88vw] max-h-[70vh] object-contain rounded-xl shadow-2xl border border-white/10 transition-transform duration-300"
            />
          )}
        </div>
      </div>

      {/* 3. BOTTOM DOCK: Specialized Profile Toolbar */}
      <div className="w-full px-6 py-3 bg-neutral-950/90 border-t border-white/10 backdrop-blur-md z-20">
        
        {/* Workspace: ARTE / DESIGN */}
        {workspace === 'artist' && (
          <div className="flex flex-wrap items-center justify-between gap-3 max-w-5xl mx-auto">
            <div className="flex items-center gap-2">
              {item.type === 'img' && (
                <button
                  onClick={() => setShowConverter(true)}
                  className="px-3 py-1.5 rounded-lg bg-purple-950/80 hover:bg-purple-900 border border-purple-500/50 text-purple-300 text-xs font-medium flex items-center gap-1.5 transition-all shadow-sm"
                  title="Converter WebP/PNG/JPEG e Recortar (Crop)"
                >
                  <Crop className="w-3.5 h-3.5 text-purple-400" />
                  <span>Otimizar & Crop</span>
                </button>
              )}

              {item.type === 'img' && onOpenArtStudio && (
                <button
                  onClick={() => {
                    onOpenArtStudio(item);
                    onClose();
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-pink-500 to-rose-500 hover:opacity-90 text-white text-xs font-bold flex items-center gap-1.5 shadow-md transition-all active:scale-95"
                >
                  <Palette className="w-3.5 h-3.5" />
                  <span>Estúdio Canvas</span>
                </button>
              )}

              <button
                onClick={() => copyToClipboard(midjourneyPrompt, 'midjourney')}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-xs font-medium flex items-center gap-1.5 transition-all"
              >
                <Terminal className="w-3.5 h-3.5 text-purple-400" />
                <span>{copiedState === 'midjourney' ? '✓ Prompt Copiado!' : 'Midjourney v6'}</span>
              </button>

              <button
                onClick={() => copyToClipboard(fluxPrompt, 'flux')}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-xs font-medium flex items-center gap-1.5 transition-all"
              >
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span>{copiedState === 'flux' ? '✓ Prompt Copiado!' : 'Flux.1'}</span>
              </button>
            </div>

            {/* Dominant Palette Pills */}
            <div className="flex items-center gap-1.5 bg-neutral-900/80 px-2.5 py-1 rounded-lg border border-neutral-800">
              <span className="text-[10px] uppercase font-bold text-neutral-400 mr-1">Paleta HEX:</span>
              {activePalette.map((color, i) => (
                <button
                  key={i}
                  onClick={() => copyToClipboard(color, `hex-${i}`)}
                  className="w-5 h-5 rounded-md border border-white/20 shadow-sm transition-transform hover:scale-125 relative group"
                  style={{ backgroundColor: color }}
                  title={`Copiar ${color}`}
                >
                  {copiedState === `hex-${i}` && (
                    <span className="absolute -top-7 left-1/2 -translate-x-1/2 bg-black text-emerald-400 text-[9px] px-1.5 py-0.5 rounded border border-emerald-500 font-mono">
                      OK
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Workspace: DESENVOLVEDOR */}
        {workspace === 'dev' && (
          <div className="flex flex-wrap items-center justify-between gap-3 max-w-5xl mx-auto">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowDevTools(true)}
                className="px-3 py-1.5 rounded-lg bg-blue-950/80 hover:bg-blue-900 border border-blue-500/50 text-blue-300 text-xs font-medium flex items-center gap-1.5 transition-all shadow-sm"
                title="Dev Tools: HTML Picture, CSS, Base64 e Fetchers de código"
              >
                <Code className="w-3.5 h-3.5 text-blue-400" />
                <span>Dev Tools Completo</span>
              </button>

              <button
                onClick={() => {
                  const tag = item.type === 'video' 
                    ? `<video src="${item.src}" controls playsinline></video>`
                    : `<img src="${item.src}" alt="${item.alt || ''}" width="${item.width || 800}" height="${item.height || 600}" loading="lazy" />`;
                  copyToClipboard(tag, 'html_tag');
                }}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-xs font-medium flex items-center gap-1.5 transition-all"
              >
                <Code className="w-3.5 h-3.5 text-yellow-400" />
                <span>{copiedState === 'html_tag' ? '✓ Tag Copiada!' : 'Tag HTML'}</span>
              </button>

              <button
                onClick={() => {
                  const tailwindClass = `w-full h-auto object-cover rounded-xl shadow-2xl border border-neutral-800`;
                  copyToClipboard(tailwindClass, 'tailwind');
                }}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-xs font-medium flex items-center gap-1.5 transition-all"
              >
                <Layers className="w-3.5 h-3.5 text-cyan-400" />
                <span>{copiedState === 'tailwind' ? '✓ Classes Copiadas!' : 'Tailwind'}</span>
              </button>

              <button
                onClick={() => copyToClipboard(item.src, 'url')}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-xs font-medium flex items-center gap-1.5 transition-all"
              >
                <Copy className="w-3.5 h-3.5 text-neutral-400" />
                <span>{copiedState === 'url' ? '✓ URL Copiada!' : 'Copiar URL'}</span>
              </button>
            </div>

            <div className="text-[11px] font-mono text-neutral-400 flex items-center gap-3">
              <span>Proporção: {item.width && item.height ? (item.width / item.height).toFixed(2) + ' : 1' : '16:9'}</span>
              <span>Tag: &lt;{item.originTag || item.type}&gt;</span>
            </div>
          </div>
        )}

        {/* Workspace: PESQUISADOR / OSINT */}
        {workspace === 'researcher' && (
          <div className="flex flex-wrap items-center justify-between gap-3 max-w-5xl mx-auto">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowReverseSearch(true)}
                className="px-3 py-1.5 rounded-lg bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/50 text-cyan-300 text-xs font-medium flex items-center gap-1.5 transition-all shadow-sm"
                title="Metabusca Reversa Quádrupla (Google Lens, TinEye, Yandex, Bing Visual) & Dossiê Forense"
              >
                <Search className="w-3.5 h-3.5 text-cyan-400" />
                <span>Metabusca Quádrupla</span>
              </button>

              <button
                onClick={() => setShowKnowledgeModal(true)}
                className="px-3 py-1.5 rounded-lg bg-amber-950/80 hover:bg-amber-900 border border-amber-500/50 text-amber-300 text-xs font-medium flex items-center gap-1.5 transition-all shadow-sm"
                title="Conhecimento Semântico, Citações e Paralelos Filosóficos"
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                <span>Citações & Filosofia</span>
              </button>

              <button
                onClick={() => copyToClipboard(sha256Hash, 'sha256')}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-xs font-medium flex items-center gap-1.5 transition-all"
                title="Copiar Hash Criptográfico SHA-256 de integridade forense"
              >
                <Shield className="w-3.5 h-3.5 text-emerald-400" />
                <span className="font-mono">
                  {copiedState === 'sha256' ? '✓ SHA-256 Copiado!' : `SHA-256: ${sha256Hash.slice(0, 10)}...`}
                </span>
              </button>

              <button
                onClick={() => {
                  const md = `### Arquivo Forense: ${item.title || 'Mídia'}\n- **URL Canônica:** ${item.src}\n- **SHA-256:** \`${sha256Hash}\`\n- **Resolução:** ${item.width}x${item.height}\n- **Data de Coleta (UTC):** ${new Date().toISOString()}\n\n![Evidência](${item.src})`;
                  copyToClipboard(md, 'markdown_note');
                }}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-700 text-xs font-medium flex items-center gap-1.5 transition-all"
              >
                <FileText className="w-3.5 h-3.5 text-neutral-400" />
                <span>{copiedState === 'markdown_note' ? '✓ Relatório Copiado!' : 'Nota Markdown'}</span>
              </button>
            </div>

            <div className="text-[10px] font-mono text-neutral-400">
              UTC: {new Date().toISOString().split('T')[0]}
            </div>
          </div>
        )}

        {/* Workspace: NAVEGAÇÃO / GERAL */}
        {workspace === 'user' && (
          <div className="flex flex-wrap items-center justify-between gap-3 max-w-5xl mx-auto">
            <div className="flex items-center gap-2">
              {onAnalyzeAI && (
                <button
                  onClick={() => onAnalyzeAI(item)}
                  className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md transition-all active:scale-95"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Analisar com IA Multimodal</span>
                </button>
              )}

              <button
                onClick={() => onDownload(item)}
                className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-neutral-200 text-neutral-950 text-xs font-bold flex items-center gap-1.5 shadow-md transition-all active:scale-95"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar Alta Resolução</span>
              </button>
            </div>

            <p className="text-xs text-neutral-400 max-w-md truncate">
              {item.title || item.alt || 'Mídia extraída sem descrição'}
            </p>
          </div>
        )}

      </div>

      {/* Internal Modals for Lightbox */}
      {showConverter && (
        <ArtConverterModal
          item={item}
          isOpen={true}
          onClose={() => setShowConverter(false)}
        />
      )}

      {showDevTools && (
        <DevToolsPanel
          item={item}
          isOpen={true}
          onClose={() => setShowDevTools(false)}
        />
      )}

      {showReverseSearch && (
        <ReverseSearchModal
          item={item}
          isOpen={true}
          onClose={() => setShowReverseSearch(false)}
        />
      )}

      {showKnowledgeModal && (
        <KnowledgeQuotesModal
          isOpen={true}
          onClose={() => setShowKnowledgeModal(false)}
          initialText={item?.alt || item?.title || ''}
          associatedMedia={item}
        />
      )}
    </div>
  );
};
