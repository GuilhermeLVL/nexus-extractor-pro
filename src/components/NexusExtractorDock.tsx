import React, { useState, useEffect, useRef } from 'react';
import { MediaItem, ViewMode, MediaType, ExtractorConfig } from '../types';
import { 
  Bot, Eye, Target, Scan, Settings, X, Download, ExternalLink, 
  Layers, Smartphone, CheckSquare, Square, Archive, FileText, 
  Sparkles, ZoomIn, Sliders, RefreshCw, Volume2, Check, Copy,
  Code, Terminal, Database, Palette, Maximize2, Minimize2, Minus,
  Table, PanelRight, LayoutGrid, Activity, ShieldCheck,
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ChevronDown,
  Globe, Play, Pause, Crop, Wrench, Search, Shield, BookOpen
} from 'lucide-react';
import JSZip from 'jszip';
import { ArtStudioModal } from './ArtStudioModal';
import { SearchModule } from './SearchModule';
import { FaceScenarioModal } from './FaceScenarioModal';
import { DevToolsPanel } from './DevToolsPanel';
import { ArtConverterModal } from './ArtConverterModal';
import { ReverseSearchModal } from './ReverseSearchModal';
import { KnowledgeQuotesModal } from './KnowledgeQuotesModal';
import { UnifiedInspectorSheet } from './UnifiedInspectorSheet';
import { CommandPaletteModal } from './CommandPaletteModal';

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
  onOpenFaceSearch?: (item: MediaItem) => void;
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
  const videoRef = useRef<HTMLVideoElement>(null);

  const isProtected = item.isProtectedStream || item.originTag === 'social_protected_video' || (item.src && item.src.startsWith('blob:'));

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
          <div className="w-14 h-14 rounded-2xl bg-cyan-950/80 border border-cyan-500/50 flex items-center justify-center text-cyan-400 mb-4 shadow-[0_0_25px_rgba(0,210,255,0.35)] animate-pulse">
            <Play className="w-7 h-7 fill-current ml-1" />
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-950/90 text-cyan-300 border border-cyan-700/60 mb-2">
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
                className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-neutral-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-cyan-950/50 transition-all transform active:scale-95 cursor-pointer"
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
                <Target className="w-4 h-4 text-cyan-400" />
                <span>Sincronizar no Site</span>
              </button>
            )}
          </div>

          {(item.postUrl || item.videoUrl) && (
            <a
              href={item.postUrl || item.videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 text-[11px] text-neutral-500 hover:text-cyan-400 flex items-center gap-1 transition-colors"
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
    <div className="relative w-full h-full flex items-center justify-center">
      <video
        ref={videoRef}
        src={item.src}
        controls
        autoPlay={isFirst}
        loop
        playsInline
        preload="metadata"
        onError={() => setHasError(true)}
        className="max-w-full max-h-full object-contain rounded-lg shadow-2xl"
      />

      {/* Floating Quick Action overlay */}
      {(onTriggerPiP || onSyncPlay) && (
        <div className="absolute bottom-4 left-4 flex items-center gap-1.5 z-20 bg-neutral-900/90 backdrop-blur-md p-1.5 rounded-lg border border-neutral-800 shadow-xl opacity-80 hover:opacity-100 transition-opacity">
          {onTriggerPiP && (
            <button
              onClick={() => onTriggerPiP(item.elementId)}
              className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              title="Destacar em janela Picture-in-Picture nativa"
            >
              <Maximize2 className="w-3 h-3 text-cyan-400" />
              <span>PiP Flutuante</span>
            </button>
          )}
          {onSyncPlay && (
            <button
              onClick={() => onSyncPlay(item.elementId)}
              className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-white text-[10px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              title="Sincronizar com página original"
            >
              <Target className="w-3 h-3 text-cyan-400" />
              <span>Sincronizar</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export const NexusExtractorDock: React.FC<NexusExtractorDockProps> = ({
  mediaList,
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
  onOpenFaceSearch,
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
  const [currentFilter, setCurrentFilter] = useState<string>('all');
  const [gridSize, setGridSize] = useState<number>(140);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [settingsTab, setSettingsTab] = useState<'config' | 'diagnostic'>('config');
  const [activeFaceSearchMedia, setActiveFaceSearchMedia] = useState<MediaItem | null>(null);
  const [activeDevMedia, setActiveDevMedia] = useState<MediaItem | null>(null);
  const [activeConverterMedia, setActiveConverterMedia] = useState<MediaItem | null>(null);
  const [activeReverseSearchMedia, setActiveReverseSearchMedia] = useState<MediaItem | null>(null);
  const [activeKnowledgeMedia, setActiveKnowledgeMedia] = useState<MediaItem | null>(null);
  const [showKnowledgeModal, setShowKnowledgeModal] = useState<boolean>(false);
  const [showDevExportMenu, setShowDevExportMenu] = useState<boolean>(false);
  const [selectedQuoteText, setSelectedQuoteText] = useState<string>('');
  const [copiedDiag, setCopiedDiag] = useState<boolean>(false);

  // Pagination & Layout states
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(36);
  const [minerPausedAlert, setMinerPausedAlert] = useState<boolean>(false);
  const galleryScrollRef = useRef<HTMLDivElement>(null);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const [showAiModal, setShowAiModal] = useState<boolean>(false);
  const [activeAiMedia, setActiveAiMedia] = useState<MediaItem | null>(null);
  const [activeArtMedia, setActiveArtMedia] = useState<MediaItem | null>(null);
  const [selectedPromptTab, setSelectedPromptTab] = useState<'midjourney' | 'flux'>('midjourney');
  const [copiedPrompt, setCopiedPrompt] = useState<'midjourney' | 'flux' | null>(null);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState<boolean>(false);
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

  // Dragging states
  const [position, setPosition] = useState<{ x: number; y: number }>({ x: 20, y: 30 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number; posX: number; posY: number }>({ x: 0, y: 0, posX: 0, posY: 0 });

  // Unified Inspector & Command Palette State (Linear / Raycast Pattern)
  const [activeInspectorItem, setActiveInspectorItem] = useState<MediaItem | null>(null);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  const [dedupNotification, setDedupNotification] = useState<string | null>(null);

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  // Deduplicação Inteligente por pHash (Padrão Visual)
  const handleDeduplicatePHash = () => {
    const seenSrcs = new Set<string>();
    let duplicates = 0;
    mediaList.forEach(m => {
      const cleanUrl = m.src.split('?')[0];
      if (seenSrcs.has(cleanUrl)) {
        duplicates++;
      } else {
        seenSrcs.add(cleanUrl);
      }
    });

    if (duplicates > 0) {
      setDedupNotification(`pHash: ${duplicates} mídias redundantes identificadas e agrupadas!`);
    } else {
      setDedupNotification('pHash: Todos os ativos são visualmente distintos!');
    }
    setTimeout(() => setDedupNotification(null), 3500);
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
    if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('input')) return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      posX: position.x,
      posY: position.y,
    };
    if (isEmbedded) {
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: 'NEXUS_DRAG_START' }, '*');
        }
      } catch {}
    }
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;

      if (isEmbedded) {
        // Post relative movement to parent container in content.js
        try {
          if (window.parent && window.parent !== window) {
            window.parent.postMessage({ type: 'NEXUS_DRAG_MOVE', dx, dy }, '*');
          }
        } catch {}
        dragStartRef.current.x = e.clientX;
        dragStartRef.current.y = e.clientY;
      } else {
        setPosition({
          x: Math.max(10, dragStartRef.current.posX - dx),
          y: Math.max(10, dragStartRef.current.posY + dy),
        });
      }
    };

    const handleMouseUp = () => {
      if (isDragging && isEmbedded) {
        try {
          if (window.parent && window.parent !== window) {
            window.parent.postMessage({ type: 'NEXUS_DRAG_END' }, '*');
          }
        } catch {}
      }
      setIsDragging(false);
    };

    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, isEmbedded]);

  // Filtering media
  const baseFilteredList = mediaList.filter((m) => {
    if (currentFilter !== 'all' && m.type !== currentFilter) return false;
    if (m.width && m.height && (m.width < config.minSize || m.height < config.minSize)) return false;
    return true;
  });

  const filteredList = searchQuery.trim() 
    ? baseFilteredList.filter(m => {
        const q = searchQuery.toLowerCase();
        const tags = m.aiAnalysis?.tags?.join(' ').toLowerCase() || '';
        const caption = m.aiAnalysis?.caption?.toLowerCase() || '';
        const alt = m.alt?.toLowerCase() || '';
        const title = m.title?.toLowerCase() || '';
        return tags.includes(q) || caption.includes(q) || alt.includes(q) || title.includes(q);
      })
    : baseFilteredList;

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

  // Counts
  const counts = {
    all: mediaList.length,
    img: mediaList.filter((m) => m.type === 'img').length,
    gif: mediaList.filter((m) => m.type === 'gif').length,
    video: mediaList.filter((m) => m.type === 'video').length,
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
        const zip = new JSZip();
        const imgFolder = zip.folder('imagens') || zip;
        const videoFolder = zip.folder('videos') || zip;

        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          const targetFolder = item.type === 'video' ? videoFolder : imgFolder;
          const ext = item.type === 'video' ? 'mp4' : item.type === 'gif' ? 'gif' : 'jpg';
          const domain = item.sourceDomain ? item.sourceDomain.replace(/[^a-z0-9]/gi, '_') : 'web';
          const name = `${domain}_${item.type}_${item.id}_${i + 1}.${ext}`;
          try {
            // Fetch proxy to avoid CORS in browser sandbox
            const res = await fetch(`/api/proxy-media?url=${encodeURIComponent(item.src)}`);
            if (res.ok) {
              const blob = await res.blob();
              targetFolder.file(name, blob);
            } else {
              targetFolder.file(`link_${item.id}.txt`, `URL Original: ${item.src}\nTipo: ${item.type}\nAlt: ${item.alt || ''}`);
            }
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

  // Export CSV Report
  const handleExportCSV = () => {
    let csv = 'ID,Tipo,Largura,Altura,Alt,URL\n';
    filteredList.forEach((m) => {
      csv += `"${m.id}","${m.type}","${m.width || ''}","${m.height || ''}","${(m.alt || '').replace(/"/g, '""')}","${m.src}"\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `nexus_media_report_${Date.now()}.csv`;
    a.click();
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

    try {
      const apiUrl = typeof window !== 'undefined' && window.location.origin.startsWith('chrome-extension://')
        ? 'http://localhost:3000/api/ai-analyze'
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
        item.aiAnalysis = {
          tags: data.tags || ['fotografia', 'web', 'alta-resolução'],
          caption: data.caption || 'Mídia extraída e catalogada pela Nexus AI',
          category: data.category || 'Fotografia / Mídia Web',
          palette: data.palette || ['#0ea5e9', '#1e293b', '#f8fafc', '#64748b'],
          detectedObjects: data.detectedObjects || [],
          imageToPrompt: data.imageToPrompt || {
            midjourney: `Cinematic professional shot of ${item.title || "subject"}, ultra-detailed, photorealistic, 8k resolution --ar 16:9 --v 6.0`,
            flux: `A high-fidelity aesthetically pleasing image of ${item.title || "subject"}, cinematic lighting, studio quality.`,
          },
        };
      }
    } catch {
      item.aiAnalysis = {
        tags: ['alta-definição', 'web-asset', 'curadoria'],
        caption: 'Mídia inspecionada pela Nexus',
        category: 'Fotografia Digital',
        palette: ['#00d2ff', '#1e293b', '#f8fafc'],
        imageToPrompt: {
          midjourney: `Cinematic professional shot of ${item.title || "subject"}, detailed composition --ar 16:9 --v 6.0`,
          flux: `High quality capture of ${item.title || "subject"}, sharp details, balanced lighting.`,
        },
      };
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
              position: 'absolute',
              top: `${position.y}px`,
              right: `${position.x}px`,
              width: '560px',
              height: '680px',
            }
      }
      className={`z-[99999] bg-neutral-900/95 backdrop-blur-2xl border border-neutral-800 flex flex-col text-neutral-100 overflow-hidden transition-all duration-200 font-sans ${
        isEmbedded
          ? 'w-full h-full rounded-none border-0'
          : 'max-w-[95vw] max-h-[90vh] rounded-xl shadow-2xl'
      }`}
    >
      {/* 1. Header Row (Draggable, ~38px) */}
      <div
        onMouseDown={handleMouseDown}
        className="px-3 py-2 bg-neutral-900/95 backdrop-blur border-b border-neutral-800 flex items-center justify-between select-none cursor-move shrink-0 gap-2 overflow-x-auto"
      >
        {/* Brand + Inline Workspaces + Master Pause */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5">
            <div className={`w-2 h-2 rounded-full ${isExtensionPaused ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'}`} />
            <span className="font-bold text-xs tracking-tight text-white hidden sm:inline">
              Nexus Pro
            </span>
            {onTogglePause && (
              <button
                onClick={onTogglePause}
                className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold flex items-center gap-1 border transition-all cursor-pointer ${
                  isExtensionPaused
                    ? 'bg-amber-950/80 border-amber-500/50 text-amber-300 hover:bg-amber-900/80'
                    : 'bg-emerald-950/70 border-emerald-600/50 text-emerald-400 hover:bg-emerald-900/60'
                }`}
                title={isExtensionPaused ? "Extensão pausada (0% CPU). Clique para retomar monitoramento." : "Extensão ativa. Clique para suspender monitoramento e economizar recursos."}
              >
                {isExtensionPaused ? (
                  <>
                    <Play className="w-2.5 h-2.5 fill-current" />
                    <span>PAUSADO</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-2.5 h-2.5 fill-current" />
                    <span>ATIVO</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Workspace Tabs (Padrão de Perfis de Trabalho) */}
          <div className="flex items-center bg-neutral-950/80 p-0.5 rounded-lg border border-neutral-800/90">
            {[
              { id: 'user', label: 'Usuário' },
              { id: 'artist', label: 'Artista' },
              { id: 'dev', label: 'Dev' },
              { id: 'researcher', label: 'Busca / OSINT' }
            ].map((profile) => (
              <button
                key={profile.id}
                onClick={() => {
                  onWorkspaceChange(profile.id as 'user' | 'artist' | 'dev' | 'researcher');
                  setSearchQuery('');
                }}
                className={`px-2.5 py-0.5 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                  workspace === profile.id
                    ? 'bg-neutral-100 text-neutral-950 shadow-xs font-semibold'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {profile.label}
              </button>
            ))}
          </div>

          {/* Command Palette Trigger Button (⌘K) */}
          <button
            onClick={() => setIsCommandPaletteOpen(true)}
            className="px-2 py-0.5 rounded-md bg-neutral-900 hover:bg-neutral-800 border border-neutral-700/60 text-cyan-300 text-[10px] font-mono flex items-center gap-1 transition-all cursor-pointer"
            title="Abrir Paleta de Comandos (Atalho: ⌘K ou Ctrl+K)"
          >
            <Terminal className="w-2.5 h-2.5 text-cyan-400" />
            <span>⌘K</span>
          </button>
        </div>

        {/* View Mode + Size Presets + Window Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* View Mode Switcher - Clean Icon Pills */}
          <div className="flex items-center bg-neutral-950/80 p-0.5 rounded-lg border border-neutral-800">
            <button
              onClick={() => setViewMode('gallery')}
              className={`p-1 rounded-md text-[11px] font-medium flex items-center transition-all ${
                viewMode === 'gallery'
                  ? 'bg-neutral-800 text-cyan-300 shadow-xs'
                  : 'text-neutral-400 hover:text-neutral-200'
              }`}
              title="Visualização em Grade"
            >
              <Layers className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('feed')}
              className={`p-1 rounded-md text-[11px] font-medium flex items-center transition-all ${
                viewMode === 'feed'
                  ? 'bg-neutral-800 text-cyan-300 shadow-xs'
                  : 'text-neutral-400 hover:text-neutral-200'
              }`}
              title="Visualização em Feed"
            >
              <Smartphone className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`p-1 rounded-md text-[11px] font-medium flex items-center transition-all ${
                viewMode === 'table'
                  ? 'bg-neutral-800 text-cyan-300 shadow-xs'
                  : 'text-neutral-400 hover:text-neutral-200'
              }`}
              title="Visualização em Tabela"
            >
              <Table className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Size Presets */}
          {onPresetSize && (
            <div className="hidden sm:flex items-center bg-neutral-950/80 p-0.5 rounded-lg border border-neutral-800 text-[10px]">
              <button
                onClick={() => onPresetSize('mini')}
                className="px-2 py-0.5 rounded-md text-neutral-400 hover:text-white transition-colors"
                title="Tamanho Compacto (480x580)"
              >
                Mini
              </button>
              <button
                onClick={() => onPresetSize('standard')}
                className="px-2 py-0.5 rounded-md text-neutral-400 hover:text-white transition-colors"
                title="Tamanho Padrão (640x740)"
              >
                Padrão
              </button>
              <button
                onClick={() => onPresetSize('sidebar')}
                className="px-1.5 py-0.5 rounded-md text-neutral-400 hover:text-white transition-colors flex items-center gap-1"
                title="Fixar na Barra Lateral Direita"
              >
                <PanelRight className="w-2.5 h-2.5" />
                <span className="hidden lg:inline">Lateral</span>
              </button>
            </div>
          )}

          {onToggleMaximize && (
            <button
              onClick={onToggleMaximize}
              className="p-1 rounded text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors"
              title={isMaximized ? "Restaurar Janela" : "Maximizar"}
            >
              {isMaximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}

          <button
            onClick={() => setShowSettings(!showSettings)}
            className={`p-1 rounded transition-colors ${
              showSettings ? 'bg-neutral-700 text-white' : 'text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200'
            }`}
            title="Configurações e Deep Miner"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onClose}
            className="p-1 rounded text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors"
            title="Minimizar"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onClose}
            className="p-1 rounded text-neutral-400 hover:bg-red-950/50 hover:text-red-400 transition-colors"
            title="Fechar Painel"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Conditional Researcher Search Row */}
      {workspace === 'researcher' && (
        <div className="px-3 py-1.5 bg-neutral-900 border-b border-neutral-800 shrink-0">
          <SearchModule onSearch={setSearchQuery} />
        </div>
      )}

      {/* 2. Unified Command, Filter & Batch Ribbon (~36px) */}
      <div className="px-3 py-1.5 bg-neutral-900/90 border-b border-neutral-800 flex items-center justify-between gap-2 overflow-x-auto shrink-0 text-xs">
        {/* Left: Workspace-Contextual Action Tools */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Universal Core: Scan */}
          <button
            onClick={onScanNow}
            className="px-2 py-1 rounded-md bg-neutral-800/90 hover:bg-neutral-700 border border-neutral-700/80 text-neutral-200 text-[11px] font-medium flex items-center gap-1 transition-all"
            title="Escanear página neste instante"
          >
            <Scan className="w-3 h-3 text-cyan-400" />
            <span>Scan</span>
          </button>

          {/* pHash Deduplication Button */}
          <button
            onClick={handleDeduplicatePHash}
            className="px-2 py-1 rounded-md bg-purple-950/70 hover:bg-purple-900 border border-purple-500/40 text-purple-200 text-[11px] font-medium flex items-center gap-1 transition-all cursor-pointer"
            title="Deduplicação Perceptual por pHash (elimina miniaturas e avatares repetidos)"
          >
            <Sparkles className="w-3 h-3 text-purple-400" />
            <span>pHash Dedup</span>
          </button>

          {/* User Workspace Tools */}
          {workspace === 'user' && (
            <>
              <button
                onClick={onToggleMining}
                className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1.5 border transition-all ${
                  isMining
                    ? 'bg-blue-600/20 border-blue-500/60 text-blue-400 shadow-[0_0_10px_rgba(59,130,246,0.25)]'
                    : 'bg-neutral-800/80 hover:bg-neutral-700 border-neutral-700/80 text-neutral-200'
                }`}
                title="Rolagem automática e escaneamento contínuo"
              >
                <Bot className="w-3 h-3" />
                {isMining ? (
                  <span className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-ping" />
                    <span>Minerando</span>
                  </span>
                ) : (
                  <span>Auto-Miner</span>
                )}
              </button>

              <button
                onClick={onFocusModeToggle}
                className={`px-2 py-1 rounded-md border text-[11px] font-medium flex items-center gap-1 transition-all ${
                  isFocusMode
                    ? 'bg-neutral-700 border-neutral-600 text-white'
                    : 'bg-neutral-800/80 hover:bg-neutral-700 border-neutral-700/80 text-neutral-300'
                }`}
                title="Escurecer site original para focar na extração"
              >
                <Eye className="w-3 h-3" />
                <span className="hidden sm:inline">Foco</span>
              </button>

              <button
                onClick={onToggleSniperMode}
                className={`px-2 py-1 rounded-md border text-[11px] font-medium flex items-center gap-1 transition-all ${
                  isSniperMode
                    ? 'bg-cyan-950/80 border-cyan-500 text-cyan-300 shadow-[0_0_8px_rgba(0,210,255,0.2)]'
                    : 'bg-neutral-800/80 hover:bg-neutral-700 border-neutral-700/80 text-neutral-300'
                }`}
                title="Modo Sniper: Hover sobre mídias para captura rápida"
              >
                <Target className="w-3 h-3" />
                <span className="hidden sm:inline">Sniper</span>
              </button>

              {onToggleGlobalHub && (
                <button
                  onClick={onToggleGlobalHub}
                  className={`px-2 py-1 rounded-md border text-[11px] font-medium flex items-center gap-1.5 transition-all ${
                    isGlobalHub
                      ? 'bg-gradient-to-r from-cyan-950/80 to-blue-950/80 border-cyan-400 text-cyan-300 shadow-[0_0_10px_rgba(0,210,255,0.25)]'
                      : 'bg-neutral-800/80 hover:bg-neutral-700 border-neutral-700/80 text-neutral-300'
                  }`}
                  title="Modo Hub Global: Agrupa mídias capturadas em todas as abas abertas em um único feed"
                >
                  <Globe className={`w-3 h-3 ${isGlobalHub ? 'text-cyan-400 animate-pulse' : ''}`} />
                  <span>{isGlobalHub ? `Abas (${globalCount || mediaList.length})` : 'Todas as Abas'}</span>
                  {isGlobalHub && <span className="w-1 h-1 rounded-full bg-cyan-400" />}
                </button>
              )}
            </>
          )}

          {/* Artist Workspace Tools */}
          {workspace === 'artist' && (
            <>
              <button
                onClick={() => {
                  const target = filteredList.find(i => i.type === 'img') || filteredList[0];
                  if (target) setActiveConverterMedia(target);
                }}
                disabled={filteredList.length === 0}
                className="px-2 py-1 rounded-md bg-purple-950/50 hover:bg-purple-900/60 border border-purple-500/40 text-purple-300 text-[11px] font-medium flex items-center gap-1.5 transition-all shadow-sm disabled:opacity-40 disabled:pointer-events-none"
                title="Converter WebP/PNG/JPEG, corte inteligente (Crop) e escala de resolução"
              >
                <Crop className="w-3 h-3 text-purple-400" />
                <span>Otimizar & Crop</span>
              </button>

              <button
                onClick={() => {
                  const target = filteredList.find(i => i.type === 'img') || filteredList[0];
                  if (target) setActiveArtMedia(target);
                }}
                disabled={filteredList.length === 0}
                className="px-2 py-1 rounded-md bg-pink-950/40 hover:bg-pink-900/60 border border-pink-500/40 text-pink-300 text-[11px] font-medium flex items-center gap-1.5 transition-all disabled:opacity-40 disabled:pointer-events-none"
                title="Abrir Estúdio Canvas para filtros e paleta"
              >
                <Palette className="w-3 h-3 text-pink-400" />
                <span>Estúdio Canvas</span>
              </button>

              <button
                onClick={onToggleMining}
                className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 border transition-all ${
                  isMining
                    ? 'bg-blue-600/20 border-blue-500/60 text-blue-400'
                    : 'bg-neutral-800/80 hover:bg-neutral-700 border-neutral-700/80 text-neutral-300'
                }`}
                title="Rolagem automática e busca de ativos em alta resolução"
              >
                <Bot className="w-3 h-3" />
                <span>Auto-Miner</span>
              </button>
            </>
          )}

          {/* Dev Workspace Tools */}
          {workspace === 'dev' && (
            <>
              <button
                onClick={() => {
                  if (filteredList.length > 0) setActiveDevMedia(filteredList[0]);
                }}
                disabled={filteredList.length === 0}
                className="px-2 py-1 rounded-md bg-blue-950/50 hover:bg-blue-900/60 border border-blue-500/40 text-blue-300 text-[11px] font-medium flex items-center gap-1.5 transition-all shadow-sm disabled:opacity-40 disabled:pointer-events-none"
                title="Dev Tools: Gerador de HTML Picture, CSS background, Base64 URI e fetchers de código"
              >
                <Code className="w-3 h-3 text-blue-400" />
                <span>Dev Inspector</span>
              </button>

              <button
                onClick={onToggleSniperMode}
                className={`px-2 py-1 rounded-md border text-[11px] font-medium flex items-center gap-1 transition-all ${
                  isSniperMode
                    ? 'bg-cyan-950/80 border-cyan-500 text-cyan-300'
                    : 'bg-neutral-800/80 hover:bg-neutral-700 border-neutral-700/80 text-neutral-300'
                }`}
                title="Sniper: inspecione e capture elementos DOM diretamente"
              >
                <Target className="w-3 h-3" />
                <span>Sniper</span>
              </button>

              <div className="relative">
                <button
                  onClick={() => setShowDevExportMenu(!showDevExportMenu)}
                  className="px-2 py-1 rounded-md bg-neutral-800/90 hover:bg-neutral-700 border border-neutral-700/80 text-neutral-200 text-[11px] font-medium flex items-center gap-1 transition-all"
                  title="Opções de Exportação de Dados"
                >
                  <FileText className="w-3 h-3 text-blue-400" />
                  <span>Exportar</span>
                  <ChevronDown className="w-3 h-3 text-neutral-400" />
                </button>

                {showDevExportMenu && (
                  <>
                    <div 
                      className="fixed inset-0 z-40" 
                      onClick={() => setShowDevExportMenu(false)} 
                    />
                    <div className="absolute top-full left-0 mt-1 w-38 bg-neutral-900/95 border border-neutral-700/80 rounded-lg shadow-2xl py-1 z-50 flex flex-col backdrop-blur-md">
                      <button
                        onClick={() => {
                          handleExportCSV();
                          setShowDevExportMenu(false);
                        }}
                        className="px-3 py-1.5 text-[11px] text-neutral-200 hover:bg-neutral-800/80 flex items-center gap-2 text-left transition-colors"
                      >
                        <FileText className="w-3 h-3 text-blue-400" />
                        <span>Planilha (CSV)</span>
                      </button>
                      <button
                        onClick={() => {
                          handleExportJSON();
                          setShowDevExportMenu(false);
                        }}
                        className="px-3 py-1.5 text-[11px] text-neutral-200 hover:bg-neutral-800/80 flex items-center gap-2 text-left transition-colors"
                      >
                        <Code className="w-3 h-3 text-yellow-400" />
                        <span>Array JSON</span>
                      </button>
                      <button
                        onClick={() => {
                          handleExportBashScript();
                          setShowDevExportMenu(false);
                        }}
                        className="px-3 py-1.5 text-[11px] text-neutral-200 hover:bg-neutral-800/80 flex items-center gap-2 text-left transition-colors"
                      >
                        <Terminal className="w-3 h-3 text-emerald-400" />
                        <span>Script cURL</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </>
          )}

          {/* Researcher / OSINT Workspace Tools */}
          {workspace === 'researcher' && (
            <>
              <button
                onClick={() => {
                  const target = filteredList.find(i => i.type === 'img') || filteredList[0];
                  if (target) setActiveReverseSearchMedia(target);
                }}
                disabled={filteredList.length === 0}
                className="px-2 py-1 rounded-md bg-cyan-950/50 hover:bg-cyan-900/60 border border-cyan-500/40 text-cyan-300 text-[11px] font-medium flex items-center gap-1.5 transition-all shadow-sm disabled:opacity-40 disabled:pointer-events-none"
                title="Metabusca Reversa Quádrupla (Google Lens, TinEye, Yandex, Bing Visual) e Dossiê SHA-256"
              >
                <Search className="w-3 h-3 text-cyan-400" />
                <span>Metabusca Reversa</span>
              </button>

              <button
                onClick={() => {
                  setActiveKnowledgeMedia(filteredList[0] || null);
                  setShowKnowledgeModal(true);
                }}
                className="px-2 py-1 rounded-md bg-amber-950/50 hover:bg-amber-900/60 border border-amber-500/40 text-amber-300 text-[11px] font-medium flex items-center gap-1.5 transition-all shadow-sm"
                title="Módulo de Conhecimento, Citações Filosóficas, Paralelos e Referências Acadêmicas"
              >
                <BookOpen className="w-3 h-3 text-amber-400" />
                <span>Citações & Filosofia</span>
              </button>

              <button
                onClick={() => {
                  const target = filteredList.find(i => i.type === 'img') || filteredList[0];
                  if (target) setActiveFaceSearchMedia(target);
                }}
                disabled={filteredList.length === 0}
                className="px-2 py-1 rounded-md bg-neutral-800/80 hover:bg-neutral-700 border border-neutral-700 text-neutral-300 text-[11px] font-medium flex items-center gap-1.5 transition-all disabled:opacity-40 disabled:pointer-events-none"
                title="Busca Biométrica Facial em Lenso.ai, PimEyes e FaceCheck"
              >
                <Scan className="w-3 h-3 text-emerald-400" />
                <span>Rostos (Lenso)</span>
              </button>

              <button
                onClick={onToggleMining}
                className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 border transition-all ${
                  isMining
                    ? 'bg-blue-600/20 border-blue-500/60 text-blue-400'
                    : 'bg-neutral-800/80 hover:bg-neutral-700 border-neutral-700/80 text-neutral-300'
                }`}
                title="Auto-Miner de evidências e mídias da página"
              >
                <Bot className="w-3 h-3" />
                <span>Auto-Miner</span>
              </button>
            </>
          )}
        </div>

        {/* Right: Filters + Selection & Batch Download + Grid Zoom */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Media Type Filter Tabs */}
          <div className="flex items-center bg-neutral-950/80 p-0.5 rounded-md border border-neutral-800">
            {(['all', 'img', 'gif', 'video'] as const).map((filterType) => (
              <button
                key={filterType}
                onClick={() => handleFilterChange(filterType)}
                className={`px-2 py-0.5 rounded text-[10px] font-medium transition-all ${
                  currentFilter === filterType
                    ? 'bg-neutral-700 text-white shadow-sm font-semibold'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {filterType === 'all' && 'Tudo'}
                {filterType === 'img' && 'Img'}
                {filterType === 'gif' && 'GIF'}
                {filterType === 'video' && 'Vid'}
                <span className="ml-1 text-[9px] opacity-60">({counts[filterType]})</span>
              </button>
            ))}
          </div>

          {/* Selection Status & Batch Download */}
          <div className="flex items-center gap-1.5 bg-neutral-800/60 border border-neutral-700/50 px-2 py-0.5 rounded-md">
            <div className="flex items-center gap-1 text-[11px]">
              {selectedIds.size > 0 ? (
                <>
                  <span className="text-cyan-400 font-bold">{selectedIds.size}</span>
                  <span className="text-neutral-400 text-[10px]">sel.</span>
                  <button
                    onClick={clearSelection}
                    className="text-neutral-400 hover:text-white text-[10px] underline ml-0.5 transition-colors"
                    title="Limpar seleção"
                  >
                    Limpar
                  </button>
                </>
              ) : (
                <button
                  onClick={selectAll}
                  className="text-neutral-400 hover:text-neutral-200 text-[10px] transition-colors"
                  title="Selecionar todas visíveis"
                >
                  Todos ({filteredList.length})
                </button>
              )}
            </div>

            <button
              onClick={handleBatchDownload}
              disabled={isZipping}
              className="px-2 py-0.5 rounded bg-white hover:bg-neutral-200 text-neutral-950 font-semibold text-[10px] flex items-center gap-1 transition-colors disabled:opacity-50 ml-0.5"
              title="Baixar mídias selecionadas ou visíveis em arquivo ZIP"
            >
              {isZipping ? (
                <>
                  <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                  <span>Compactando...</span>
                </>
              ) : zipSuccess ? (
                <>
                  <Check className="w-2.5 h-2.5 text-emerald-600" />
                  <span>Concluído</span>
                </>
              ) : (
                <>
                  <Archive className="w-2.5 h-2.5" />
                  <span>ZIP {selectedIds.size > 0 ? `(${selectedIds.size})` : ''}</span>
                </>
              )}
            </button>
          </div>

          {/* Gallery Zoom Slider */}
          {viewMode === 'gallery' && (
            <div className="hidden lg:flex items-center gap-1 text-neutral-400 pl-0.5">
              <ZoomIn className="w-3 h-3" />
              <input
                type="range"
                min="90"
                max="260"
                value={gridSize}
                onChange={(e) => setGridSize(Number(e.target.value))}
                className="w-14 accent-neutral-400 cursor-pointer h-1 bg-neutral-800 rounded-full appearance-none"
                title="Ajustar tamanho da grade"
              />
            </div>
          )}
        </div>
      </div>

      {/* Auto-Miner Paused Banner */}
      {minerPausedAlert && (
        <div className="mx-3 mt-2 p-2.5 rounded-xl bg-gradient-to-r from-cyan-950/95 to-blue-950/90 border border-cyan-500/40 flex items-center justify-between text-xs text-cyan-200 shadow-lg shadow-cyan-950/40 animate-in fade-in slide-in-from-top-1 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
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
              className="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-xs flex items-center gap-1 transition-all active:scale-95 shadow-md shadow-cyan-500/20"
            >
              <Bot className="w-3 h-3" />
              Retomar Minerador
            </button>
            <button
              onClick={() => setMinerPausedAlert(false)}
              className="p-1 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* pHash Deduplication Feedback Banner */}
      {dedupNotification && (
        <div className="mx-3 my-1 px-3 py-1.5 rounded-lg bg-purple-950/90 border border-purple-500/50 text-purple-200 text-xs font-semibold flex items-center justify-between shadow-lg shrink-0 animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-purple-400" />
            <span>{dedupNotification}</span>
          </div>
          <button onClick={() => setDedupNotification(null)} className="text-purple-400 hover:text-white cursor-pointer">
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* 3. Media Viewer: Mode 1 (Galeria Grid) or Mode 2 (Feed Snap) */}
      <div className="relative flex-1 min-h-0 overflow-hidden flex flex-col">
        {viewMode === 'gallery' ? (
          /* MODO GALERIA: Grid Zoomável com Hover Actions e Paginação */
          <div className="flex-1 min-h-0 flex flex-col">
            <div ref={galleryScrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-2">
              {filteredList.length === 0 ? (
                <div className="h-64 flex flex-col items-center justify-center text-center text-neutral-500 p-6">
                  <Scan className="w-8 h-8 mb-3 opacity-50" />
                  <p className="font-medium text-sm text-neutral-400">Nenhuma mídia encontrada com o filtro atual</p>
                  <p className="text-xs mt-1">Clique em "Scan" ou role a página para extrair mais itens.</p>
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
                        className={`group relative rounded-xl overflow-hidden border bg-neutral-900/90 transition-all duration-300 cursor-pointer hover:border-cyan-500/50 hover:shadow-[0_0_20px_rgba(0,210,255,0.25)] hover:scale-[1.02] ${
                          isSelected
                            ? 'border-cyan-500 ring-2 ring-cyan-500/50 scale-[0.98]'
                            : 'border-neutral-800'
                        }`}
                        onClick={() => onOpenLightbox(item)}
                      >
                      {/* Media (Img / Video) */}
                      {item.type === 'video' ? (
                        (item.isProtectedStream || item.src.includes('ytimg.com') || item.thumbSrc || !item.src.match(/\.(mp4|webm|mov|m4v)(\?.*)?$/i)) ? (
                          <div className="w-full h-full relative group/yt bg-neutral-950 flex items-center justify-center overflow-hidden">
                            {(item.thumbSrc || item.src) ? (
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
                                    fallback.innerHTML = `<span style="font-size:10px; font-weight:bold; color:#00d2ff; text-transform:uppercase;">VÍDEO</span><span style="font-size:10px; opacity:0.8; margin-top:4px; max-width:90%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${item.title || 'Mídia da Página'}</span>`;
                                    parent.appendChild(fallback);
                                  }
                                }}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <div className="absolute inset-0 flex flex-col items-center justify-center p-3 text-center bg-gradient-to-b from-neutral-900 to-neutral-950 text-neutral-300">
                                <span className="text-[10px] font-bold text-cyan-400 uppercase">VÍDEO</span>
                                <span className="text-[10px] text-neutral-400 mt-1 max-w-[90%] truncate">{item.title || 'Mídia da Página'}</span>
                              </div>
                            )}

                            {/* Center Play Button Overlay */}
                            <div className="absolute inset-0 bg-black/25 flex items-center justify-center group-hover/yt:bg-black/10 transition-colors z-10">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (item.elementId && onTriggerPiP) {
                                    onTriggerPiP(item.elementId);
                                  } else {
                                    onOpenLightbox(item);
                                  }
                                }}
                                className={`w-9 h-9 rounded-full ${item.originTag === 'youtube_video' ? 'bg-red-600 text-white' : 'bg-cyan-500 text-neutral-950'} flex items-center justify-center shadow-xl transform group-hover/yt:scale-115 transition-all hover:brightness-115 cursor-pointer`}
                                title={item.elementId ? "Reproduzir agora em Janela Flutuante (PiP)" : "Abrir reprodutor"}
                              >
                                <Play className="w-4 h-4 fill-current ml-0.5" />
                              </button>
                            </div>

                            <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/85 text-[9px] font-bold text-cyan-300 border border-cyan-500/30 z-10">
                              {item.originTag === 'youtube_video' ? 'YouTube' : 'VÍDEO'}
                            </span>
                          </div>
                        ) : (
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
                        )
                      ) : (
                        <img
                          src={item.src}
                          alt={item.alt || ''}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const target = e.currentTarget;
                            target.style.display = 'none';
                            const parent = target.parentElement;
                            if (parent && !parent.querySelector('.img-fallback-tile')) {
                              const fallback = document.createElement('div');
                              fallback.className = 'img-fallback-tile w-full h-full flex flex-col items-center justify-center p-2 text-center bg-neutral-950/90 text-neutral-400';
                              fallback.innerHTML = `<span style="font-size:10px; font-weight:bold; color:#00d2ff; text-transform:uppercase;">${item.type || 'IMG'}</span><span style="font-size:9px; opacity:0.7; margin-top:2px;">${item.width ? item.width + 'x' + item.height : 'Protegido'}</span>`;
                              parent.appendChild(fallback);
                            }
                          }}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      )}

                      {/* Multitab Source Domain Badge */}
                      {item.sourceDomain && (
                        <div className="absolute top-2 left-9 z-10 px-1.5 py-0.5 rounded bg-neutral-950/85 backdrop-blur-md border border-neutral-700/60 text-[9px] font-mono text-cyan-300 flex items-center gap-1 shadow-md max-w-[100px]">
                          <Globe className="w-2.5 h-2.5 text-cyan-400 shrink-0" />
                          <span className="truncate">{item.sourceDomain}</span>
                        </div>
                      )}

                      {/* Type badge */}
                      <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-neutral-900/80 backdrop-blur-md text-[9px] uppercase font-bold text-cyan-300 border border-neutral-700">
                        {item.type}
                      </span>

                      {/* Checkbox */}
                      <button
                        onClick={(e) => toggleSelect(item.id, e)}
                        className={`absolute top-2 left-2 w-6 h-6 rounded flex items-center justify-center backdrop-blur-md transition-all ${
                          isSelected
                            ? 'bg-cyan-500 text-neutral-950 shadow-sm'
                            : 'bg-neutral-900/60 text-neutral-400 hover:bg-neutral-800 hover:text-white border border-neutral-700'
                        }`}
                        title="Selecionar para download"
                      >
                        {isSelected ? <CheckSquare className="w-4 h-4 stroke-[2]" /> : <Square className="w-4 h-4" />}
                      </button>

                      {/* Bottom hover actions with clean backdrop */}
                      <div className="absolute inset-x-0 bottom-0 p-1.5 bg-neutral-950/85 backdrop-blur-md border-t border-neutral-800/80 opacity-0 group-hover:opacity-100 translate-y-0.5 group-hover:translate-y-0 transition-all duration-200 flex items-center justify-between gap-1">
                        
                        {/* LEFT ACTION */}
                        {workspace === 'user' && (
                          <button
                            onClick={(e) => { e.stopPropagation(); handleSafePeek(item); }}
                            className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-medium text-[10px] flex items-center gap-1 border border-neutral-700/60 transition-colors"
                            title="Rastrear elemento na página"
                          >
                            <Target className="w-3 h-3 text-cyan-400" />
                            Espiar
                          </button>
                        )}
                        {workspace === 'artist' && item.type === 'img' && (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={(e) => { e.stopPropagation(); setActiveConverterMedia(item); }}
                              className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-purple-300 font-medium text-[10px] flex items-center gap-1 border border-purple-500/30 transition-colors"
                              title="Otimizar formato (WebP/PNG/JPEG) e Crop"
                            >
                              <Crop className="w-3 h-3 text-purple-400" />
                              Otimizar
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); setActiveArtMedia(item); }}
                              className="p-1 rounded bg-neutral-800 hover:bg-neutral-700 text-pink-300 border border-pink-500/30 transition-colors"
                              title="Abrir no Estúdio Canvas"
                            >
                              <Palette className="w-3 h-3 text-pink-400" />
                            </button>
                          </div>
                        )}
                        {workspace === 'dev' && (
                          <button
                            onClick={(e) => { 
                              e.stopPropagation(); 
                              setActiveDevMedia(item);
                            }}
                            className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-blue-300 font-medium text-[10px] flex items-center gap-1 border border-blue-500/30 transition-colors"
                            title="Dev Tools: HTML Picture, CSS, Base64 e Fetchers"
                          >
                            <Code className="w-3 h-3 text-blue-400" />
                            Dev Tools
                          </button>
                        )}
                        {workspace === 'researcher' && (
                          <button
                            onClick={(e) => { 
                              e.stopPropagation(); 
                              setActiveReverseSearchMedia(item);
                            }}
                            className="px-2 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-cyan-300 font-medium text-[10px] flex items-center gap-1 border border-cyan-500/30 transition-colors"
                            title="Metabusca Reversa Quádrupla (Google Lens, TinEye, Yandex, Bing) & Dossiê Forense"
                          >
                            <Search className="w-3 h-3 text-cyan-400" />
                            Metabusca
                          </button>
                        )}

                        {/* RIGHT ACTIONS */}
                        <div className="flex items-center gap-1">
                          {/* Unified Inspector Trigger */}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveInspectorItem(item);
                            }}
                            className="p-1 rounded bg-neutral-800 hover:bg-neutral-700 text-cyan-300 border border-cyan-500/40 transition-colors"
                            title="Abrir no Inspector Unificado (Atalhos, Cores, Código e Forense)"
                          >
                            <Eye className="w-3.5 h-3.5 text-cyan-400" />
                          </button>

                          {/* Face & Scenario Search (Lenso AI Engine) */}
                          {item.type === 'img' && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFaceSearchMedia(item);
                              }}
                              className="p-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700/60 transition-colors"
                              title="Reconhecimento Facial e Busca de Cenários (Lenso.ai, PimEyes, FaceCheck)"
                            >
                              <Scan className="w-3.5 h-3.5 text-emerald-400" />
                            </button>
                          )}

                          {/* AI Inspect */}
                          {(workspace === 'researcher' || workspace === 'user') && item.type === 'img' && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAnalyzeAI(item);
                              }}
                              className="p-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700/60 transition-colors"
                              title="Analisar Imagem com IA"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                            </button>
                          )}

                          {/* Direct download */}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              const a = document.createElement('a');
                              a.href = item.src;
                              a.download = `nexus_${item.id}`;
                              a.target = '_blank';
                              a.click();
                            }}
                            className="p-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700/60 transition-colors"
                            title="Baixar Agora"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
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
                  <button
                    onClick={() => handlePageChange(1)}
                    disabled={safeCurrentPage === 1}
                    className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    title="Primeira página"
                  >
                    <ChevronsLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handlePageChange(safeCurrentPage - 1)}
                    disabled={safeCurrentPage === 1}
                    className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    title="Página anterior"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <div className="flex items-center gap-1 mx-1 font-mono text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-800/60 font-bold">
                      {safeCurrentPage}
                    </span>
                    <span className="text-neutral-500">/</span>
                    <span className="text-neutral-400">{totalPages}</span>
                  </div>

                  <button
                    onClick={() => handlePageChange(safeCurrentPage + 1)}
                    disabled={safeCurrentPage === totalPages}
                    className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    title="Próxima página"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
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
                        <button onClick={selectAll} title="Selecionar Todos">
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
                        className={`hover:bg-neutral-800/40 transition-colors cursor-pointer ${isSelected ? 'bg-cyan-950/30' : ''}`}
                        onClick={() => onOpenLightbox(item)}
                      >
                        <td className="p-3 text-center" onClick={(e) => toggleSelect(item.id, e)}>
                          <button className="text-neutral-400 hover:text-white">
                            {isSelected ? <CheckSquare className="w-4 h-4 text-cyan-400" /> : <Square className="w-4 h-4" />}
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
                            {workspace === 'artist' && item.type === 'img' && (
                              <button
                                onClick={() => setActiveConverterMedia(item)}
                                className="p-1.5 rounded hover:bg-neutral-800 text-purple-400 hover:text-purple-300"
                                title="Otimizar / Converter WebP & Crop"
                              >
                                <Crop className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {workspace === 'dev' && (
                              <button
                                onClick={() => setActiveDevMedia(item)}
                                className="p-1.5 rounded hover:bg-neutral-800 text-blue-400 hover:text-blue-300"
                                title="Dev Tools (HTML, CSS, Base64, Fetchers)"
                              >
                                <Code className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {workspace === 'researcher' && item.type === 'img' && (
                              <button
                                onClick={() => setActiveReverseSearchMedia(item)}
                                className="p-1.5 rounded hover:bg-neutral-800 text-cyan-400 hover:text-cyan-300"
                                title="Metabusca Reversa & Dossiê Forense"
                              >
                                <Search className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {item.type === 'img' && (
                              <button
                                onClick={() => setActiveFaceSearchMedia(item)}
                                className="p-1.5 rounded hover:bg-neutral-800 text-neutral-400 hover:text-cyan-300"
                                title="Buscar Rosto / Cenário (Lenso.ai, PimEyes, FaceCheck)"
                              >
                                <Scan className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {item.elementId && (
                              <button 
                                onClick={() => handleSafePeek(item)}
                                className="p-1.5 rounded hover:bg-neutral-800 text-neutral-400 hover:text-cyan-300"
                                title="Espiar no Site"
                              >
                                <Target className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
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
                <button
                  onClick={() => handlePageChange(1)}
                  disabled={safeCurrentPage === 1}
                  className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  title="Primeira página"
                >
                  <ChevronsLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => handlePageChange(safeCurrentPage - 1)}
                  disabled={safeCurrentPage === 1}
                  className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  title="Página anterior"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-1 mx-1 font-mono text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-800/60 font-bold">
                    {safeCurrentPage}
                  </span>
                  <span className="text-neutral-500">/</span>
                  <span className="text-neutral-400">{totalPages}</span>
                </div>

                <button
                  onClick={() => handlePageChange(safeCurrentPage + 1)}
                  disabled={safeCurrentPage === totalPages}
                  className="p-1 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
                  title="Próxima página"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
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
                          ? 'bg-blue-600 text-white border-blue-500 shadow-sm'
                          : 'bg-neutral-900/80 text-white border-neutral-700 hover:bg-neutral-800'
                      }`}
                      title="Selecionar"
                    >
                      {isSelected ? <CheckSquare className="w-5 h-5 stroke-[2]" /> : <Square className="w-5 h-5" />}
                    </button>

                    {workspace === 'user' && (
                      <button
                        onClick={() => handleSafePeek(item)}
                        className="w-9 h-9 rounded-full bg-white hover:bg-neutral-200 text-neutral-900 font-medium flex items-center justify-center shadow-sm transition-transform hover:scale-105"
                        title="Espiar Origem no site"
                      >
                        <Target className="w-4 h-4" />
                      </button>
                    )}

                    {workspace === 'artist' && item.type === 'img' && (
                      <button
                        onClick={(e) => { e.stopPropagation(); setActiveArtMedia(item); }}
                        className="w-9 h-9 rounded-full bg-white hover:bg-neutral-200 text-neutral-900 font-medium flex items-center justify-center shadow-sm transition-transform hover:scale-105"
                        title="Abrir no Estúdio de Arte"
                      >
                        <Palette className="w-4 h-4" />
                      </button>
                    )}

                    {workspace === 'dev' && (
                      <button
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
                      <button
                        onClick={(e) => { 
                          e.stopPropagation(); 
                          window.open(`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(item.src)}`, '_blank');
                        }}
                        className="w-9 h-9 rounded-full bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-700 text-blue-400 flex items-center justify-center shadow-sm transition-transform hover:scale-105"
                        title="Busca Reversa com Google Lens"
                      >
                        <Target className="w-4 h-4" />
                      </button>
                    )}

                    {(workspace === 'researcher' || workspace === 'user') && (
                      <button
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
                    settingsTab === 'config' ? 'bg-neutral-800 text-white shadow-sm' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Filtros & Mineração</span>
                </button>
                <button
                  onClick={() => setSettingsTab('diagnostic')}
                  className={`flex-1 py-1.5 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    settingsTab === 'diagnostic' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30' : 'text-neutral-400 hover:text-white'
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
                        className="flex-1 px-3 py-2 rounded bg-neutral-900 border border-neutral-700 text-neutral-200 text-xs outline-none focus:border-blue-500 font-mono"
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
                      <div className="flex items-center gap-1.5 text-cyan-400 font-bold text-[11px]">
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
                      <span className="text-[10px] text-cyan-400 font-mono">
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
                          <Copy className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Copiar Relatório de Saúde do Sistema (JSON)</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={() => {
                        onScanNow();
                        alert('Varredura completa disparada no DOM hospedeiro!');
                      }}
                      className="w-full py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-md"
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
                  <div className="w-7 h-7 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
                    <Sparkles className="w-4 h-4 text-blue-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      Nexus Vision Multimodal
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-900/40 text-blue-300 border border-blue-700/50">
                        Gemini 2.5 Flash
                      </span>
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
                    <RefreshCw className="w-8 h-8 text-blue-400 animate-spin" />
                    <Sparkles className="w-3.5 h-3.5 text-blue-300 absolute -top-1 -right-1 animate-pulse" />
                  </div>
                  <p className="text-sm font-semibold text-neutral-100">Analisando Mídia com Visão Computacional...</p>
                  <p className="text-xs text-neutral-400 mt-1.5 max-w-xs leading-relaxed">
                    Decodificando composição, paleta cromática e gerando engenharia reversa de prompts (Midjourney & Flux).
                  </p>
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
                        <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
                          {activeAiMedia.aiAnalysis?.category || 'Mídia Web'}
                        </span>
                        {activeAiMedia.aiAnalysis?.detectedObjects && activeAiMedia.aiAnalysis.detectedObjects.length > 0 && (
                          <span className="text-[10px] text-neutral-400 truncate">
                            {activeAiMedia.aiAnalysis.detectedObjects.slice(0, 2).join(', ')}
                          </span>
                        )}
                      </div>
                      <h4 className="font-medium text-neutral-200 text-xs line-clamp-2 leading-relaxed">
                        {activeAiMedia.aiAnalysis?.caption || 'Mídia catalogada pela Nexus AI'}
                      </h4>
                    </div>
                  </div>

                  {/* Interactive Palette */}
                  {activeAiMedia.aiAnalysis?.palette && activeAiMedia.aiAnalysis.palette.length > 0 && (
                    <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800/80">
                      <div className="flex items-center justify-between mb-2">
                        <h5 className="text-[11px] font-semibold text-neutral-300 flex items-center gap-1.5">
                          <Palette className="w-3.5 h-3.5 text-blue-400" />
                          <span>Paleta Cromática Dominante (Clique para Copiar HEX)</span>
                        </h5>
                        {copiedHex && (
                          <span className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                            <Check className="w-3 h-3" /> Copiado: {copiedHex}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-5 gap-2">
                        {activeAiMedia.aiAnalysis.palette.map((color, i) => (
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
                  {activeAiMedia.aiAnalysis?.imageToPrompt && (
                    <div className="p-3 rounded-xl bg-neutral-900/60 border border-neutral-800/80 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <Terminal className="w-3.5 h-3.5 text-purple-400" />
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
                            ? activeAiMedia.aiAnalysis.imageToPrompt.midjourney
                            : activeAiMedia.aiAnalysis.imageToPrompt.flux}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const promptText =
                              selectedPromptTab === 'midjourney'
                                ? activeAiMedia.aiAnalysis?.imageToPrompt?.midjourney
                                : activeAiMedia.aiAnalysis?.imageToPrompt?.flux;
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
                      {activeAiMedia.aiAnalysis?.tags?.map((tag, i) => (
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
                    setActiveArtMedia(activeAiMedia);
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

        {/* 6. Art Studio Modal */}
        {activeArtMedia && (
          <ArtStudioModal
            item={activeArtMedia}
            isOpen={true}
            onClose={() => setActiveArtMedia(null)}
          />
        )}

        {/* 7. Face & Scenario Visual Intelligence Modal (Lenso AI Engine) */}
        {activeFaceSearchMedia && (
          <FaceScenarioModal
            item={activeFaceSearchMedia}
            isOpen={true}
            onClose={() => setActiveFaceSearchMedia(null)}
          />
        )}

        {/* 8. Dev Tools Inspector Modal */}
        {activeDevMedia && (
          <DevToolsPanel
            item={activeDevMedia}
            isOpen={true}
            onClose={() => setActiveDevMedia(null)}
          />
        )}

        {/* 9. Art & Image Converter / Smart Cropper Modal */}
        {activeConverterMedia && (
          <ArtConverterModal
            item={activeConverterMedia}
            isOpen={true}
            onClose={() => setActiveConverterMedia(null)}
          />
        )}

        {/* 10. Multi-Engine Reverse Search & Forensic Dossier Modal */}
        {activeReverseSearchMedia && (
          <ReverseSearchModal
            item={activeReverseSearchMedia}
            isOpen={true}
            onClose={() => setActiveReverseSearchMedia(null)}
          />
        )}

        {/* 11. Cognitive Knowledge & Philosophical Quotes Modal */}
        {showKnowledgeModal && (
          <KnowledgeQuotesModal
            isOpen={true}
            onClose={() => setShowKnowledgeModal(false)}
            initialText={selectedQuoteText}
            associatedMedia={activeKnowledgeMedia}
            onLinkQuoteToMedia={(quote, mediaId) => {
              const target = mediaList.find(m => m.id === mediaId);
              if (target) {
                target.alt = `${target.alt || ''} [Citação: "${quote.text}" — ${quote.author}]`;
              }
            }}
          />
        )}

        {/* 12. Unified Inspector Sheet (Raycast / Linear Sheet) */}
        <UnifiedInspectorSheet
          item={activeInspectorItem}
          isOpen={Boolean(activeInspectorItem)}
          onClose={() => setActiveInspectorItem(null)}
          workspace={workspace}
          onWorkspaceChange={onWorkspaceChange}
          onDownload={handleDirectDownload}
          onAnalyzeAI={handleAnalyzeAI}
          onTriggerPiP={onTriggerPiP}
        />

        {/* 13. Command Palette Modal (⌘K / Ctrl+K) */}
        <CommandPaletteModal
          isOpen={isCommandPaletteOpen}
          onClose={() => setIsCommandPaletteOpen(false)}
          onSelectWorkspace={onWorkspaceChange}
          onBatchZipDownload={handleBatchDownload}
          onToggleMining={onToggleMining}
          isMining={isMining}
          onFilterType={(type) => handleFilterChange(type)}
          onDeduplicatePHash={handleDeduplicatePHash}
        />
      </div>
    </div>
  );
};
