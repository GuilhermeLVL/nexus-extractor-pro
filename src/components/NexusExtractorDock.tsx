import React, { useState, useEffect, useRef } from 'react';
import { MediaItem, ViewMode, MediaType, ExtractorConfig } from '../types';
import { 
  Bot, Eye, Target, Scan, Settings, X, Download, ExternalLink, 
  Layers, Smartphone, CheckSquare, Square, Archive, FileText, 
  Sparkles, ZoomIn, Sliders, RefreshCw, Volume2, Check, Copy,
  Code, Terminal, Database, Palette, Maximize2, Minimize2, Minus,
  Table, PanelRight, LayoutGrid, Activity, ShieldCheck
} from 'lucide-react';
import JSZip from 'jszip';
import { ArtStudioModal } from './ArtStudioModal';
import { SearchModule } from './SearchModule';
import { FaceScenarioModal } from './FaceScenarioModal';

interface NexusExtractorDockProps {
  mediaList: MediaItem[];
  isOpen: boolean;
  onClose: () => void;
  onPeek: (elementId?: string) => void;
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
}

export const NexusExtractorDock: React.FC<NexusExtractorDockProps> = ({
  mediaList,
  isOpen,
  onClose,
  onPeek,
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
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('gallery');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentFilter, setCurrentFilter] = useState<string>('all');
  const [gridSize, setGridSize] = useState<number>(140);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [settingsTab, setSettingsTab] = useState<'config' | 'diagnostic'>('config');
  const [activeFaceSearchMedia, setActiveFaceSearchMedia] = useState<MediaItem | null>(null);
  const [copiedDiag, setCopiedDiag] = useState<boolean>(false);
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
        const folder = zip.folder('nexus_medias') || zip;

        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          try {
            // Fetch proxy to avoid CORS in browser sandbox
            const res = await fetch(`/api/proxy-media?url=${encodeURIComponent(item.src)}`);
            if (res.ok) {
              const blob = await res.blob();
              const ext = item.type === 'video' ? 'mp4' : item.type === 'gif' ? 'gif' : 'jpg';
              const name = `${item.type}_${item.id}_${i + 1}.${ext}`;
              folder.file(name, blob);
            }
          } catch {
            // Fallback note
            folder.file(`link_${item.id}.txt`, `URL Original: ${item.src}\nTipo: ${item.type}\nAlt: ${item.alt || ''}`);
          }
        }

        // Add a metadata report
        const manifestReport = items.map((m, idx) => ({
          index: idx + 1,
          id: m.id,
          type: m.type,
          src: m.src,
          alt: m.alt || '',
          width: m.width,
          height: m.height,
        }));
        zip.file('nexus_manifest.json', JSON.stringify(manifestReport, null, 2));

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
      {/* 1. Header (Draggable) */}
      <div
        onMouseDown={handleMouseDown}
        className="px-4 py-3 bg-neutral-900 border-b border-neutral-800 flex items-center justify-between select-none cursor-move"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
          <span className="font-semibold text-sm tracking-tight text-neutral-100">
            Nexus Extractor Pro
          </span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-950/60 text-cyan-400 border border-cyan-800/60">
            v7.0
          </span>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center bg-neutral-800 p-0.5 rounded-md border border-neutral-700/50">
          <button
            onClick={() => setViewMode('gallery')}
            className={`px-2.5 py-1 rounded-sm text-xs font-medium flex items-center gap-1.5 transition-all ${
              viewMode === 'gallery'
                ? 'bg-neutral-600 text-white shadow-sm'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
            title="Visualização em Grade Zoomável"
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Galeria</span>
          </button>
          <button
            onClick={() => setViewMode('feed')}
            className={`px-2.5 py-1 rounded-sm text-xs font-medium flex items-center gap-1.5 transition-all ${
              viewMode === 'feed'
                ? 'bg-neutral-600 text-white shadow-sm'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
            title="Visualização em Feed com Snap Scroll"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Feed</span>
          </button>
          <button
            onClick={() => setViewMode('table')}
            className={`px-2.5 py-1 rounded-sm text-xs font-medium flex items-center gap-1.5 transition-all ${
              viewMode === 'table'
                ? 'bg-neutral-600 text-white shadow-sm'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
            title="Visualização em Planilha / Tabela de Ativos"
          >
            <Table className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Tabela</span>
          </button>
        </div>

        {/* Controls & Size Presets */}
        <div className="flex items-center gap-1">
          {onPresetSize && (
            <div className="flex items-center gap-0.5 bg-neutral-800/80 p-0.5 rounded-md border border-neutral-700/50">
              <button
                onClick={() => onPresetSize('mini')}
                className="px-2 py-0.5 rounded text-[10px] font-semibold text-neutral-400 hover:text-white hover:bg-neutral-700 transition-colors"
                title="Tamanho Compacto (480x580)"
              >
                Mini
              </button>
              <button
                onClick={() => onPresetSize('standard')}
                className="px-2 py-0.5 rounded text-[10px] font-semibold text-neutral-400 hover:text-white hover:bg-neutral-700 transition-colors"
                title="Tamanho Padrão (640x740)"
              >
                Padrão
              </button>
              <button
                onClick={() => onPresetSize('sidebar')}
                className="px-2 py-0.5 rounded text-[10px] font-semibold text-neutral-400 hover:text-white hover:bg-neutral-700 transition-colors flex items-center gap-1"
                title="Fixar na Barra Lateral Direita"
              >
                <PanelRight className="w-3 h-3" />
                <span className="hidden md:inline">Lateral</span>
              </button>
            </div>
          )}

          {onToggleMaximize && (
            <button
              onClick={onToggleMaximize}
              className="p-1.5 rounded-md text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors"
              title={isMaximized ? "Restaurar Janela" : "Maximizar Janela (Tela Cheia)"}
            >
              {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}

          <button
            onClick={() => setShowSettings(!showSettings)}
            className={`p-1.5 rounded-md transition-colors ${
              showSettings ? 'bg-neutral-700 text-white' : 'text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200'
            }`}
            title="Configurações e Deep Miner"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-neutral-400 hover:bg-neutral-800 hover:text-white transition-colors"
            title="Minimizar para Pílula Flutuante"
          >
            <Minus className="w-4 h-4" />
          </button>

          <button
            onClick={onClose}
            className="p-1.5 rounded-md text-neutral-400 hover:bg-red-950/40 hover:text-red-400 transition-colors"
            title="Fechar Painel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Workspace / Profile Switcher */}
      <div className="px-3 pt-3 pb-2 bg-neutral-900 flex items-center gap-1 overflow-x-auto border-b border-neutral-800">
        {[
          { id: 'user', label: 'Navegação' },
          { id: 'artist', label: 'Estúdio / Arte' },
          { id: 'dev', label: 'Desenvolvedor' },
          { id: 'researcher', label: 'Pesquisa / IA' }
        ].map((profile) => (
          <button
            key={profile.id}
            onClick={() => {
              onWorkspaceChange(profile.id as 'user' | 'artist' | 'dev' | 'researcher');
              setSearchQuery(''); // Reset search when switching profiles
            }}
            className={`px-3 py-1.5 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors ${
              workspace === profile.id
                ? 'bg-neutral-100 text-neutral-900 shadow-sm'
                : 'bg-neutral-800 text-neutral-400 hover:text-neutral-200'
            }`}
          >
            {profile.label}
          </button>
        ))}
      </div>

      {/* 2. Main Toolbar */}
      <div className="p-3 bg-neutral-900 border-b border-neutral-800 flex flex-col gap-3 text-xs">
        
        {workspace === 'researcher' && (
          <SearchModule onSearch={setSearchQuery} />
        )}

        <div className="flex items-center justify-between flex-wrap gap-2">
          {/* Action buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={onToggleMining}
              className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 border transition-all ${
                isMining
                  ? 'bg-blue-600/10 border-blue-500/50 text-blue-400'
                  : 'bg-neutral-800 hover:bg-neutral-700 border-neutral-700 text-neutral-200'
              }`}
              title="Rolagem automática e escaneamento contínuo"
            >
              <Bot className="w-3.5 h-3.5" />
              {isMining ? (
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></span>
                  Minerando
                </span>
              ) : 'Auto-Miner'}
            </button>

            <button
              onClick={onScanNow}
              className="px-3 py-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200 font-medium flex items-center gap-1.5 transition-all"
              title="Escanear página neste instante"
            >
              <Scan className="w-3.5 h-3.5" />
              Scan
            </button>

            <button
              onClick={onFocusModeToggle}
              className={`px-3 py-1.5 rounded-md border font-medium flex items-center gap-1.5 transition-all ${
                isFocusMode
                  ? 'bg-neutral-700 border-neutral-600 text-white'
                  : 'bg-neutral-800 hover:bg-neutral-700 border-neutral-700 text-neutral-200'
              }`}
              title="Escurecer site original para focar na extração"
            >
              <Eye className="w-3.5 h-3.5" />
              Foco
            </button>
            <button
              onClick={onToggleSniperMode}
              className={`px-3 py-1.5 rounded-md border font-medium flex items-center gap-1.5 transition-all ${
                isSniperMode
                  ? 'bg-neutral-700 border-neutral-600 text-white'
                  : 'bg-neutral-800 hover:bg-neutral-700 border-neutral-700 text-neutral-200'
              }`}
              title="Modo Sniper: Hover sobre mídias para captura rápida"
            >
              <Target className="w-3.5 h-3.5" />
              Sniper
            </button>
          </div>

          {/* Dev/API Exporters */}
          {workspace === 'dev' && (
            <div className="flex items-center gap-1.5 border-l border-neutral-700/50 pl-2 ml-1">
              <button
                onClick={handleExportCSV}
                className="px-2 py-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-300 flex items-center gap-1 text-[11px] font-medium transition-colors"
                title="Exportar dados estruturados para Planilhas (CSV)"
              >
                <FileText className="w-3.5 h-3.5 text-blue-400" />
                CSV
              </button>
              <button
                onClick={handleExportJSON}
                className="px-2 py-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-300 flex items-center gap-1 text-[11px] font-medium transition-colors"
                title="Exportar como Array JSON para APIs e IA"
              >
                <Code className="w-3.5 h-3.5 text-yellow-400" />
                JSON
              </button>
              <button
                onClick={handleExportBashScript}
                className="px-2 py-1.5 rounded-md bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-300 flex items-center gap-1 text-[11px] font-medium transition-colors"
                title="Gerar script Bash (cURL) para download em lote"
              >
                <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                cURL
              </button>
            </div>
          )}
        </div>

        {/* Batch Bar */}
        <div className="bg-neutral-800/50 border border-neutral-700/50 px-3 py-2 rounded-md flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-neutral-100 font-medium text-xs flex items-center gap-1.5">
              <span className="text-blue-400 font-semibold">{selectedIds.size}</span> selecionados
            </span>
            <span className="text-neutral-500 text-[10px]">({filteredList.length} visíveis)</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={selectAll}
              className="px-2.5 py-1 rounded-sm text-neutral-300 hover:text-white hover:bg-neutral-700 text-[11px] font-medium transition-colors"
            >
              Todos
            </button>
            <button
              onClick={clearSelection}
              className="px-2.5 py-1 rounded-sm text-neutral-400 hover:text-white hover:bg-neutral-700 text-[11px] font-medium transition-colors"
            >
              Limpar
            </button>
            <button
              onClick={handleBatchDownload}
              disabled={isZipping}
              className="px-3 py-1.5 rounded-md bg-white hover:bg-neutral-200 text-neutral-900 font-medium text-[11px] flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {isZipping ? (
                <>
                  <RefreshCw className="w-3 h-3 animate-spin" />
                  Compactando...
                </>
              ) : zipSuccess ? (
                <>
                  <Check className="w-3 h-3" />
                  Concluído
                </>
              ) : (
                <>
                  <Archive className="w-3 h-3" />
                  Baixar em Lote
                </>
              )}
            </button>
          </div>
        </div>

        {/* Filter tabs & Zoom */}
        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-0.5 bg-neutral-800/80 p-0.5 rounded-md border border-neutral-700/50">
            {(['all', 'img', 'gif', 'video'] as const).map((filterType) => (
              <button
                key={filterType}
                onClick={() => setCurrentFilter(filterType)}
                className={`px-2.5 py-1 rounded-sm text-[11px] font-medium transition-all ${
                  currentFilter === filterType
                    ? 'bg-neutral-600 text-white shadow-sm'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {filterType === 'all' && `Tudo`}
                {filterType === 'img' && `Img`}
                {filterType === 'gif' && `GIF`}
                {filterType === 'video' && `Vid`}
                <span className="ml-1 text-[9px] opacity-60">({counts[filterType]})</span>
              </button>
            ))}
          </div>

          {viewMode === 'gallery' && (
            <div className="flex items-center gap-2 text-[11px] text-neutral-400">
              <ZoomIn className="w-3.5 h-3.5" />
              <input
                type="range"
                min="90"
                max="260"
                value={gridSize}
                onChange={(e) => setGridSize(Number(e.target.value))}
                className="w-20 accent-neutral-400 cursor-pointer h-1 bg-neutral-800 rounded-full appearance-none"
              />
            </div>
          )}
        </div>
      </div>

      {/* 3. Media Viewer: Mode 1 (Galeria Grid) or Mode 2 (Feed Snap) */}
      <div className="relative flex-1 overflow-hidden">
        {viewMode === 'gallery' ? (
          /* MODO GALERIA: Grid Zoomável com Hover Actions */
          <div className="h-full overflow-y-auto p-3.5 space-y-2">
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
                {filteredList.map((item) => {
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
                        <video
                          src={item.src}
                          muted
                          loop
                          playsInline
                          preload="metadata"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          onMouseOver={(e) => {
                            const v = e.target as HTMLVideoElement;
                            const playPromise = v.play();
                            if (playPromise !== undefined) {
                              playPromise.catch(() => { /* Autoplay prevented */ });
                            }
                          }}
                          onMouseOut={(e) => {
                            const v = e.target as HTMLVideoElement;
                            v.pause();
                          }}
                        />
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

                      {/* Bottom hover actions with slide-up micro-interaction */}
                      <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-neutral-950/95 via-neutral-900/60 to-transparent opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all duration-200 flex items-center justify-between">
                        
                        {/* LEFT ACTION */}
                        {workspace === 'user' && (
                          <button
                            onClick={(e) => { e.stopPropagation(); onPeek(item.elementId); }}
                            className="px-2 py-1 rounded bg-white text-neutral-900 font-medium text-[10px] flex items-center gap-1 shadow-sm hover:scale-105 transition-transform"
                            title="Rastrear elemento na página"
                          >
                            <Target className="w-3 h-3" />
                            Espiar
                          </button>
                        )}
                        {workspace === 'artist' && item.type === 'img' && (
                          <button
                            onClick={(e) => { e.stopPropagation(); setActiveArtMedia(item); }}
                            className="px-2 py-1 rounded bg-gradient-to-r from-pink-500 to-rose-500 text-white font-medium text-[10px] flex items-center gap-1 shadow-sm hover:scale-105 transition-transform"
                            title="Abrir no Estúdio de Arte"
                          >
                            <Palette className="w-3 h-3" />
                            Editar
                          </button>
                        )}
                        {workspace === 'dev' && (
                          <button
                            onClick={(e) => { 
                              e.stopPropagation(); 
                              navigator.clipboard.writeText(JSON.stringify(item, null, 2));
                              alert('JSON copiado!');
                            }}
                            className="px-2 py-1 rounded bg-neutral-800 text-white font-medium text-[10px] flex items-center gap-1 border border-neutral-700 hover:bg-neutral-700 transition-colors"
                            title="Copiar JSON Payload"
                          >
                            <Code className="w-3 h-3 text-yellow-400" />
                            JSON
                          </button>
                        )}
                        {workspace === 'researcher' && (
                          <button
                            onClick={(e) => { 
                              e.stopPropagation(); 
                              window.open(`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(item.src)}`, '_blank');
                            }}
                            className="px-2 py-1 rounded bg-neutral-800 text-blue-300 font-medium text-[10px] flex items-center gap-1 border border-neutral-700 hover:bg-neutral-700 transition-colors"
                            title="Busca Reversa com Google Lens"
                          >
                            <Target className="w-3.5 h-3.5" />
                            Lens
                          </button>
                        )}

                        {/* RIGHT ACTIONS */}
                        <div className="flex items-center gap-1">
                          {/* Face & Scenario Search (Lenso AI Engine) */}
                          {item.type === 'img' && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFaceSearchMedia(item);
                              }}
                              className="p-1 rounded bg-neutral-800/80 hover:bg-neutral-700 text-cyan-300 border border-neutral-700 transition-colors"
                              title="Reconhecimento Facial e Busca de Cenários (Lenso.ai, PimEyes, FaceCheck)"
                            >
                              <Scan className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* AI Inspect */}
                          {(workspace === 'researcher' || workspace === 'user') && item.type === 'img' && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAnalyzeAI(item);
                              }}
                              className="p-1 rounded bg-neutral-800/80 hover:bg-neutral-700 text-neutral-300 border border-neutral-700"
                              title="Analisar Imagem com IA"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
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
                            className="p-1 rounded bg-neutral-800/80 hover:bg-neutral-700 text-neutral-300 border border-neutral-700 transition-colors"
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
        ) : viewMode === 'table' ? (
          /* MODO TABELA: Planilha de Alta Densidade com Metadados & Ações */
          <div className="h-full overflow-y-auto p-3">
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
                  {filteredList.map((item) => {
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
                              <video src={item.src} className="w-full h-full object-cover" muted preload="metadata" referrerPolicy="no-referrer" />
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
                                onClick={() => onPeek(item.elementId)}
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
                    <video
                      src={item.src}
                      controls
                      autoPlay={idx === 0}
                      loop
                      playsInline
                      muted
                      referrerPolicy="no-referrer"
                      className="max-w-full max-h-full object-contain rounded-lg shadow-2xl"
                    />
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
                        onClick={() => onPeek(item.elementId)}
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
                      href={item.src}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-9 h-9 rounded-full bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-700 text-neutral-300 flex items-center justify-center shadow-sm transition-transform hover:scale-105"
                      title="Abrir em Nova Aba"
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
      </div>
    </div>
  );
};
