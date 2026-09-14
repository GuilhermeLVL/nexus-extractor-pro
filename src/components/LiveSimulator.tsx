import React, { useState, useEffect, useRef } from 'react';
import { SIMULATED_WEBSITES } from '../data/simulatedSites';
import { MediaItem, SimulatedWebsite } from '../types';
import { NexusExtractorDock } from './NexusExtractorDock';
import { LightboxModal } from './LightboxModal';
import { ArtStudioModal } from './ArtStudioModal';
import { AiAnalysisModal } from './AiAnalysisModal';
import { InlineMediaAccordion } from './InlineMediaAccordion';
import { NexusLensOverlay } from './NexusLensOverlay';
import { NexusUnifiedDossierModal } from './NexusUnifiedDossierModal';
import { 
  RotateCw, Shield, Layers, Play, CheckCircle2, 
  ArrowDown, Eye, Crop, Target, RotateCcw, SlidersHorizontal, 
  Terminal, Sparkles, ChevronDown, ChevronUp, FileText, Check 
} from 'lucide-react';

import { useTheme } from '../context/ThemeContext';

export const LiveSimulator: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [activeSiteIndex, setActiveSiteIndex] = useState<number>(0);
  const activeSite: SimulatedWebsite = SIMULATED_WEBSITES[activeSiteIndex];

  const [dockOpen, setDockOpen] = useState<boolean>(true);
  const [inlineBadgesOpen, setInlineBadgesOpen] = useState<boolean>(false);
  const [isMining, setIsMining] = useState<boolean>(false);
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);
  const [isSniperMode, setIsSniperMode] = useState<boolean>(false);
  const [highlightedElementId, setHighlightedElementId] = useState<string | null>(null);
  const [activePreset, setActivePreset] = useState<'default' | 'forensic' | 'dev' | 'bulk'>('default');
  const [showControlDetails, setShowControlDetails] = useState<boolean>(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  
  // Workspace State
  const [workspace, setWorkspace] = useState<'user' | 'artist' | 'dev' | 'researcher'>('user');
  const [activeArtMedia, setActiveArtMedia] = useState<MediaItem | null>(null);
  const [activeAiMedia, setActiveAiMedia] = useState<MediaItem | null>(null);

  // Sniper Tooltip State
  const [sniperTarget, setSniperTarget] = useState<{ src: string, type: 'img' | 'video', x: number, y: number, id: string } | null>(null);
  const [sniperStatus, setSniperStatus] = useState<'idle' | 'captured'>('idle');

  // Lightbox state
  const [lightboxOpen, setLightboxOpen] = useState<boolean>(false);
  const [activeLightboxItem, setActiveLightboxItem] = useState<MediaItem | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number>(0);

  // Extracted media list state
  const [mediaList, setMediaList] = useState<MediaItem[]>([]);

  // Simulator scroll container ref
  const viewportRef = useRef<HTMLDivElement>(null);

  // Nexus Lens Screen Snip & Origin Dossier State
  const [lensOpen, setLensOpen] = useState<boolean>(false);
  const [dossierOpen, setDossierOpen] = useState<boolean>(false);
  const [dossierTarget, setDossierTarget] = useState<{ url: string; dims: string } | null>(null);

  const showNotification = (msg: string) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 3500);
  };

  const handleLaunchDossier = (croppedDataUrl: string, dims: string) => {
    setDossierTarget({ url: croppedDataUrl, dims });
    setDossierOpen(true);
    setLensOpen(false);
    showNotification('Recorte capturado e laudo probatório gerado.');
  };

  const handleOpenItemDossier = (item: MediaItem) => {
    const url = item.src || item.thumbSrc || '';
    const dims = `${item.width || 480}x${item.height || 480}px`;
    handleLaunchDossier(url, dims);
  };

  // Keyboard shortcut for Nexus Lens (Alt + S)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        setLensOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Comments visibility state for posts (for Deep Miner simulation)
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});

  // Function to scan current DOM of the simulated website
  const scanSimulatedPage = () => {
    const list: MediaItem[] = [];
    let idCounter = 0;

    activeSite.posts.forEach((post) => {
      // Add post media
      post.media.forEach((m) => {
        list.push({
          id: idCounter++,
          src: m.src,
          type: m.type,
          title: post.caption,
          alt: m.alt,
          width: m.width,
          height: m.height,
          elementId: `media-${post.id}-${idCounter}`,
          originTag: m.type === 'video' ? 'video' : 'img',
          postUrl: `https://pulse.social/@${post.author.handle.replace('@', '')}/status/${post.id}`,
          sourceDomain: 'pulse.social',
          contextualData: {
            author: {
              name: post.author.name,
              handle: post.author.handle,
              avatar: post.author.avatar,
            },
            publishedAt: {
              raw: post.timeAgo,
            },
            caption: post.caption,
            commentsCount: post.commentsCount,
            commentsSample: post.hiddenComments?.map((hc, idx) => ({
              id: `hc-${idx}`,
              author: hc.author,
              avatar: hc.avatar,
              text: hc.text,
              hasAttachment: Boolean(hc.gifUrl),
            })),
          },
        });
      });

      // Add user avatar
      list.push({
        id: idCounter++,
        src: post.author.avatar,
        type: 'img',
        title: `Avatar de ${post.author.name}`,
        alt: post.author.name,
        width: 150,
        height: 150,
        elementId: `avatar-${post.id}`,
        originTag: 'img',
        sourceDomain: 'pulse.social',
        contextualData: {
          author: {
            name: post.author.name,
            handle: post.author.handle,
            avatar: post.author.avatar,
          },
          caption: `Foto de perfil de ${post.author.name} (${post.author.handle})`,
        },
      });

      // Add comment media if expanded
      if (expandedComments[post.id] && post.hiddenComments) {
        post.hiddenComments.forEach((c) => {
          if (c.gifUrl) {
            list.push({
              id: idCounter++,
              src: c.gifUrl,
              type: 'gif',
              title: `Evidência em resposta: ${c.text}`,
              alt: 'GIF de comentário',
              width: 480,
              height: 270,
              elementId: `comment-gif-${post.id}`,
              originTag: 'img',
              postUrl: `https://pulse.social/@${post.author.handle.replace('@', '')}/status/${post.id}`,
              sourceDomain: 'pulse.social',
              contextualData: {
                author: {
                  name: c.author,
                  avatar: c.avatar,
                },
                caption: `Anexo de resposta por ${c.author}: "${c.text}"`,
                isCommentAttachment: true,
                parentCommentText: c.text,
                parentPostUrl: `https://pulse.social/@${post.author.handle.replace('@', '')}/status/${post.id}`,
              },
            });
          }
          list.push({
            id: idCounter++,
            src: c.avatar,
            type: 'img',
            title: `Avatar de ${c.author}`,
            alt: c.author,
            width: 100,
            height: 100,
            elementId: `comment-avatar-${post.id}`,
            originTag: 'img',
            sourceDomain: 'pulse.social',
          });
        });
      }
    });

    setMediaList(list);
  };

  // Initial scan on load or site change
  useEffect(() => {
    setExpandedComments({});
    setIsMining(false);
    scanSimulatedPage();
  }, [activeSiteIndex]);

  // Handle Deep Miner: Auto-expanding comments
  const handleToggleComments = (postId: string) => {
    setExpandedComments((prev) => {
      const next = { ...prev, [postId]: !prev[postId] };
      return next;
    });
  };

  // Auto-Miner Loop
  useEffect(() => {
    let interval: any = null;
    if (isMining) {
      interval = setInterval(() => {
        if (viewportRef.current) {
          viewportRef.current.scrollBy({ top: 350, behavior: 'smooth' });
        }
        // Auto expand one comment section if deep miner is active
        activeSite.posts.forEach((p) => {
          if (!expandedComments[p.id] && p.hiddenComments && p.hiddenComments.length > 0) {
            setExpandedComments((prev) => ({ ...prev, [p.id]: true }));
          }
        });
        scanSimulatedPage();
      }, 1800);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isMining, activeSite, expandedComments]);

  // Handle Sniper Tooltip hover
  const handleMediaHover = (e: React.MouseEvent<HTMLElement>, src: string, type: 'img' | 'video', id: string) => {
    if (!isSniperMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setSniperTarget({
      src,
      type,
      id,
      x: rect.right - 140,
      y: rect.top + 10,
    });
  };

  const handleMediaLeave = () => {
    if (isSniperMode && sniperStatus === 'idle') {
      setTimeout(() => setSniperTarget(null), 100);
    }
  };

  const handleSniperCapture = () => {
    if (!sniperTarget) return;
    setSniperStatus('captured');
    
    const item = mediaList.find(m => m.elementId === sniperTarget.id);
    if (item) {
      handleDownloadSingle(item);
      showNotification(`Mídia ${item.id} capturada com sucesso.`);
    }
    
    setTimeout(() => {
      setSniperStatus('idle');
      setSniperTarget(null);
    }, 1500);
  };

  // Handle "Espiar" (Track Origin)
  const handlePeek = (elementId?: string) => {
    if (!elementId) {
      alert('Elemento de origem não mapeado.');
      return;
    }

    if (isMining) {
      setIsMining(false);
    }

    setIsFocusMode(false);

    const el = document.getElementById(elementId);
    if (el && viewportRef.current) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedElementId(elementId);
      showNotification('Rastreado até a coordenada de origem no DOM.');
      setTimeout(() => {
        setHighlightedElementId(null);
      }, 3200);
    } else {
      alert('Mídia não está visível no momento. Role a página do simulador para carregá-la.');
    }
  };

  // Picture-in-Picture & SyncPlay for Videos
  const handleTriggerPiP = (elementId?: string) => {
    let target = elementId ? document.getElementById(elementId) : null;
    if (!target) {
      target = document.querySelector('video');
    }
    if (target && target instanceof HTMLVideoElement) {
      if (document.pictureInPictureElement) {
        document.exitPictureInPicture().catch(() => {});
      } else if (target.requestPictureInPicture) {
        target.requestPictureInPicture().catch(() => {
          handlePeek(elementId);
        });
      }
    } else {
      handlePeek(elementId);
    }
  };

  const handleSyncPlay = (elementId?: string) => {
    handlePeek(elementId);
    let target = elementId ? document.getElementById(elementId) : null;
    if (!target) {
      target = document.querySelector('video');
    }
    if (target && target instanceof HTMLVideoElement) {
      target.muted = false;
      target.play().catch(() => {
        target.muted = true;
        target.play().catch(() => {});
      });
    }
  };

  // Lightbox navigation
  const openLightbox = (item: MediaItem) => {
    const idx = mediaList.findIndex((m) => m.id === item.id);
    setLightboxIndex(idx !== -1 ? idx : 0);
    setActiveLightboxItem(item);
    setLightboxOpen(true);
  };

  const handleNavigateLightbox = (direction: number) => {
    if (mediaList.length === 0) return;
    const newIdx = (lightboxIndex + direction + mediaList.length) % mediaList.length;
    setLightboxIndex(newIdx);
    setActiveLightboxItem(mediaList[newIdx]);
  };

  const handleDownloadSingle = (item: MediaItem) => {
    const a = document.createElement('a');
    a.href = item.src;
    a.download = `nexus_${item.id}_${item.type}`;
    a.target = '_blank';
    a.click();
    showNotification(`Download iniciado: nexus_${item.id}`);
  };

  // Reset entire simulator state
  const handleResetSimulator = () => {
    setIsMining(false);
    setIsSniperMode(false);
    setIsFocusMode(false);
    setExpandedComments({});
    setActivePreset('default');
    if (viewportRef.current) {
      viewportRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
    scanSimulatedPage();
    showNotification('Laboratório restaurado aos valores e estado iniciais.');
  };

  // Apply Presets
  const handleApplyPreset = (preset: 'default' | 'forensic' | 'dev' | 'bulk') => {
    setActivePreset(preset);
    if (preset === 'forensic') {
      setActiveSiteIndex(5); // Chronos Forensic
      setWorkspace('researcher');
      showNotification('Preset ativado: Investigação Forense e Metabusca.');
    } else if (preset === 'dev') {
      setActiveSiteIndex(3); // Art Concept / SVG
      setWorkspace('dev');
      showNotification('Preset ativado: Otimização Vetorial e Tailwind v4.');
    } else if (preset === 'bulk') {
      setActiveSiteIndex(1); // Ecommerce catalog
      setWorkspace('user');
      setIsMining(true);
      showNotification('Preset ativado: Mineração Contínua e Lote ZIP.');
    } else {
      setWorkspace('user');
      handleResetSimulator();
    }
  };

  return (
    <section 
      id="simulator" 
      className={`py-28 border-b transition-colors duration-200 ${
        isDark ? 'bg-neutral-950 border-neutral-850 text-neutral-100' : 'bg-white border-neutral-200 text-neutral-900'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* NÍVEL 1: NAVEGAÇÃO & HEADER DA ESTAÇÃO DE TRABALHO */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
          <div>
            <div className={`inline-block px-3 py-1 text-xs font-mono tracking-wider uppercase border rounded-md mb-3 ${
              isDark 
                ? 'bg-neutral-900 border-neutral-800 text-neutral-400' 
                : 'bg-neutral-100 border-neutral-300 text-neutral-600'
            }`}>
              Ambiente de Experimentação Controlada
            </div>

            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
              Laboratório do Extrator
            </h2>

            <p className={`text-sm mt-2 max-w-2xl leading-relaxed ${
              isDark ? 'text-neutral-400' : 'text-neutral-600'
            }`}>
              Teste todas as ferramentas em 6 cenários web realistas. Realize varreduras, acione a Lupa Forense de 20x, gere laudos SHA-256 e teste o salto geométrico de origem.
            </p>
          </div>

          {/* Seletor de Cenários Web */}
          <div className={`flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl border max-w-full overflow-x-auto ${
            isDark ? 'bg-neutral-900/60 border-neutral-800' : 'bg-neutral-100 border-neutral-200'
          }`}>
            {SIMULATED_WEBSITES.map((site, index) => (
              <button
                key={site.id}
                onClick={() => setActiveSiteIndex(index)}
                className={`px-3 py-2 rounded-lg text-xs font-mono font-medium flex items-center gap-1.5 transition-all shrink-0 ${
                  activeSiteIndex === index
                    ? isDark ? 'bg-neutral-800 text-white border border-neutral-700 shadow-sm' : 'bg-white text-black border border-neutral-300 shadow-sm'
                    : isDark ? 'text-neutral-400 hover:text-neutral-200' : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                <span>Cenário 0{index + 1}: {site.name.split(' ')[0]}</span>
              </button>
            ))}
          </div>
        </div>

        {/* NÍVEL 3 (Painel de Controle Superior): Presets, Ferramentas & Reset */}
        <div className={`mb-6 p-4 rounded-xl border flex flex-col gap-4 text-xs font-mono transition-all ${
          isDark ? 'bg-neutral-900/40 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
        }`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Presets Rápidos */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-neutral-500 font-medium">Presets:</span>
              {(['default', 'forensic', 'dev', 'bulk'] as const).map((p) => (
                <button
                  key={p}
                  onClick={() => handleApplyPreset(p)}
                  className={`px-2.5 py-1.5 rounded-lg border transition-all ${
                    activePreset === p
                      ? isDark 
                        ? 'bg-neutral-800 text-white border-neutral-600 font-bold' 
                        : 'bg-white text-black border-neutral-400 font-bold'
                      : isDark 
                        ? 'bg-neutral-950/40 border-neutral-800 text-neutral-400 hover:text-neutral-200' 
                        : 'bg-white border-neutral-200 text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  {p === 'default' && 'Padrão'}
                  {p === 'forensic' && 'Perícia Forense'}
                  {p === 'dev' && 'Design & Dev'}
                  {p === 'bulk' && 'Mineração Contínua'}
                </button>
              ))}
            </div>

            {/* Ações e Ferramentas Imediatas */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  if (mediaList.length > 0) openLightbox(mediaList[0]);
                }}
                className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 transition-all ${
                  isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-200 hover:border-neutral-700' : 'bg-white border-neutral-300 text-neutral-800 hover:border-neutral-400'
                }`}
                title="Abre a primeira mídia na Lupa Óptica com zoom de até 20x"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Lupa 20x</span>
              </button>

              <button
                onClick={() => {
                  if (mediaList.length > 0) handleOpenItemDossier(mediaList[0]);
                }}
                className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 transition-all ${
                  isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-200 hover:border-neutral-700' : 'bg-white border-neutral-300 text-neutral-800 hover:border-neutral-400'
                }`}
                title="Gera laudo probatório SHA-256 e metabusca reversa"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Dossiê SHA-256</span>
              </button>

              <button
                onClick={() => setIsSniperMode(!isSniperMode)}
                className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 transition-all ${
                  isSniperMode
                    ? isDark ? 'bg-white text-black border-white' : 'bg-black text-white border-black'
                    : isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white' : 'bg-white border-neutral-300 text-neutral-700 hover:text-black'
                }`}
                title="Captura automática ao repousar o cursor sobre mídias"
              >
                <Target className="w-3.5 h-3.5" />
                <span>{isSniperMode ? 'Sniper Ativo' : 'Modo Sniper'}</span>
              </button>

              <button
                onClick={() => setIsMining(!isMining)}
                className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 transition-all ${
                  isMining
                    ? isDark ? 'bg-white text-black border-white' : 'bg-black text-white border-black'
                    : isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white' : 'bg-white border-neutral-300 text-neutral-700 hover:text-black'
                }`}
                title="Simula a rolagem automática e expansão de nós ocultos"
              >
                <RotateCw className={`w-3.5 h-3.5 ${isMining ? 'animate-spin' : ''}`} />
                <span>{isMining ? 'Minerando DOM...' : 'Deep Miner'}</span>
              </button>

              <button
                onClick={handleResetSimulator}
                className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 transition-all text-neutral-500 hover:text-neutral-900 dark:hover:text-white ${
                  isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-white border-neutral-300'
                }`}
                title="Restaurar o estado original da página simulada"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Resetar</span>
              </button>
            </div>
          </div>

          {/* Feedback de Estado / Notificação */}
          {actionNotice && (
            <div className={`py-1.5 px-3 rounded-md border flex items-center justify-between text-[11px] ${
              isDark ? 'bg-neutral-950 border-neutral-800 text-neutral-300' : 'bg-white border-neutral-300 text-neutral-800'
            }`}>
              <div className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5" />
                <span>{actionNotice}</span>
              </div>
              <span className="text-neutral-500">Ação computada</span>
            </div>
          )}
        </div>

        {/* NÍVEL 2: ÁREA PRINCIPAL DE TRABALHO (WORKSPACE) */}
        <div className={`relative rounded-xl overflow-hidden border shadow-sm transition-colors ${
          isDark ? 'border-neutral-800 bg-neutral-900' : 'border-neutral-200 bg-white'
        }`}>
          {/* Barra Superior do Navegador Simulado */}
          <div className={`px-4 py-3 border-b flex items-center justify-between gap-4 select-none ${
            isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
          }`}>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-neutral-400 dark:bg-neutral-700 block" />
              <span className="w-2.5 h-2.5 rounded-full bg-neutral-400 dark:bg-neutral-700 block" />
              <span className="w-2.5 h-2.5 rounded-full bg-neutral-400 dark:bg-neutral-700 block" />
            </div>

            {/* Barra de Endereço */}
            <div className={`flex-1 max-w-xl border rounded-md px-3 py-1.5 flex items-center gap-2 text-xs font-mono ${
              isDark ? 'bg-neutral-900 border-neutral-800 text-neutral-400' : 'bg-white border-neutral-200 text-neutral-500'
            }`}>
              <Shield className="w-3.5 h-3.5 shrink-0 text-neutral-500" />
              <span>https://</span>
              <span className={`font-medium truncate ${isDark ? 'text-neutral-200' : 'text-neutral-800'}`}>
                {activeSite.id === 'social' && 'pulse-social.app/explore'}
                {activeSite.id === 'ecommerce' && 'aurastudio.com/shop/audio-gear'}
                {activeSite.id === 'portfolio' && 'vortexvisuals.gallery/horizons'}
                {activeSite.id === 'art-concept' && 'canvas-art.io/concept/sci-fi-3d'}
                {activeSite.id === 'news-portal' && 'techtribune.news/hardware/neuromorphic-chips'}
                {activeSite.id === 'chronos-forensic' && 'chronos-dispatch.org/investigation/satellite-804'}
              </span>
            </div>

            {/* Ações da Janela */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  if (viewportRef.current) viewportRef.current.scrollTo({ top: 0, behavior: 'smooth' });
                  scanSimulatedPage();
                }}
                className={`p-1.5 rounded-md transition-colors ${
                  isDark ? 'hover:bg-neutral-800 text-neutral-400 hover:text-white' : 'hover:bg-neutral-200 text-neutral-500 hover:text-black'
                }`}
                title="Recarregar Página"
              >
                <RotateCw className="w-4 h-4" />
              </button>

              {/* Alternadores de Modo */}
              <div className="flex items-center gap-1.5 border-l border-neutral-300 dark:border-neutral-800 pl-2">
                <button
                  onClick={() => setDockOpen(!dockOpen)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-mono font-medium flex items-center gap-1.5 border transition-all ${
                    dockOpen
                      ? isDark ? 'bg-white text-black border-white' : 'bg-black text-white border-black'
                      : isDark ? 'bg-transparent border-neutral-800 text-neutral-400 hover:bg-neutral-800' : 'bg-transparent border-neutral-300 text-neutral-600 hover:bg-neutral-100'
                  }`}
                  title="Abrir ou ocultar painel flutuante de extração (Atalho: D)"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Dock</span>
                </button>

                <button
                  onClick={() => setInlineBadgesOpen(!inlineBadgesOpen)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-mono font-medium flex items-center gap-1.5 border transition-all ${
                    inlineBadgesOpen
                      ? isDark ? 'bg-white text-black border-white' : 'bg-black text-white border-black'
                      : isDark ? 'bg-transparent border-neutral-800 text-neutral-400 hover:bg-neutral-800' : 'bg-transparent border-neutral-300 text-neutral-600 hover:bg-neutral-100'
                  }`}
                  title="Injetar botões de inspeção inline nas mídias do feed"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Botões Inline</span>
                </button>

                <button
                  onClick={() => setLensOpen(!lensOpen)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-mono font-medium flex items-center gap-1.5 border transition-all ${
                    lensOpen
                      ? isDark ? 'bg-white text-black border-white' : 'bg-black text-white border-black'
                      : isDark ? 'bg-neutral-900 border-neutral-800 text-neutral-300 hover:bg-neutral-800' : 'bg-white border-neutral-300 text-neutral-700 hover:bg-neutral-100'
                  }`}
                  title="Nexus Lens: Seleção de recorte na tela (Atalho: Alt + S)"
                >
                  <Crop className="w-3.5 h-3.5" />
                  <span>Lens</span>
                  <span className="text-[9px] px-1 py-0.2 rounded bg-neutral-200 dark:bg-neutral-800 font-mono">Alt+S</span>
                </button>
              </div>
            </div>
          </div>

          {/* Corpo do Navegador + Dock Flutuante */}
          <div className={`relative h-[640px] overflow-hidden ${
            isDark ? 'bg-neutral-950' : 'bg-neutral-100'
          }`}>
            {/* Focus Mode Dimmer Backdrop */}
            {isFocusMode && (
              <div 
                className="absolute inset-0 bg-neutral-950/80 z-30 transition-opacity duration-200"
                onClick={() => setIsFocusMode(false)}
              />
            )}

            {/* Sniper Hover Tooltip Overlay */}
            {isSniperMode && sniperTarget && (
              <div 
                className={`fixed z-40 px-3 py-1.5 rounded-lg text-xs font-mono font-bold shadow-xl cursor-pointer flex items-center gap-1.5 transition-all ${
                  sniperStatus === 'captured' 
                    ? 'bg-white text-black' 
                    : isDark ? 'bg-white text-black' : 'bg-black text-white'
                }`}
                style={{ top: sniperTarget.y, left: sniperTarget.x }}
                onClick={handleSniperCapture}
              >
                {sniperStatus === 'captured' ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Capturado!</span>
                  </>
                ) : (
                  <>
                    <ArrowDown className="w-3.5 h-3.5" />
                    <span>Capturar Mídia</span>
                  </>
                )}
              </div>
            )}

            {/* Viewport de Conteúdo do Site Simulado */}
            <div
              ref={viewportRef}
              className="h-full overflow-y-auto p-4 sm:p-8 space-y-8 scroll-smooth"
            >
              {/* Banner de cabeçalho do site */}
              <div className={`p-6 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
                isDark ? 'bg-neutral-900 border-neutral-800' : 'bg-white border-neutral-200'
              }`}>
                <div>
                  <h3 className="text-xl font-bold font-display flex items-center gap-2">
                    <span>{activeSite.name}</span>
                  </h3>
                  <p className={`text-xs mt-1 ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`}>
                    {activeSite.description}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      if (viewportRef.current) {
                        viewportRef.current.scrollBy({ top: 400, behavior: 'smooth' });
                      }
                    }}
                    className={`px-3 py-1.5 rounded-md text-xs font-mono flex items-center gap-1.5 border ${
                      isDark ? 'bg-neutral-800 border-neutral-700 text-neutral-300 hover:bg-neutral-700' : 'bg-neutral-50 border-neutral-200 text-neutral-600 hover:bg-neutral-100'
                    }`}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                    <span>Rolar Feed</span>
                  </button>
                </div>
              </div>

              {/* Feed de Postagens */}
              <div className="max-w-2xl mx-auto space-y-6">
                {activeSite.posts.map((post) => (
                  <article
                    key={post.id}
                    id={`post-container-${post.id}`}
                    className={`rounded-xl border p-5 transition-all duration-200 ${
                      highlightedElementId?.includes(post.id)
                        ? isDark ? 'border-white ring-2 ring-white/50' : 'border-black ring-2 ring-black/50'
                        : isDark ? 'bg-neutral-900 border-neutral-800 hover:border-neutral-700' : 'bg-white border-neutral-200 hover:border-neutral-300'
                    }`}
                  >
                    {/* Linha do Autor */}
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <img
                          id={`avatar-${post.id}`}
                          src={post.author.avatar}
                          alt={post.author.name}
                          className={`w-10 h-10 rounded-full object-cover border ${isDark ? 'border-neutral-700' : 'border-neutral-200'}`}
                        />
                        <div>
                          <div className="font-bold text-sm">{post.author.name}</div>
                          <div className={`text-xs ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`}>
                            {post.author.handle} · {post.timeAgo}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Texto da Postagem */}
                    <p className={`text-sm mb-4 leading-relaxed ${isDark ? 'text-neutral-300' : 'text-neutral-700'}`}>
                      {post.caption}
                    </p>

                    {/* Mídias da Postagem */}
                    <div className="space-y-3 mb-4">
                      {post.media.map((m, mIdx) => (
                        <div
                          key={mIdx}
                          id={`media-${post.id}-${mIdx + 1}`}
                          className={`relative rounded-lg overflow-hidden border transition-all duration-200 group ${
                            isDark ? 'bg-neutral-950 border-neutral-800' : 'bg-neutral-100 border-neutral-200'
                          } ${
                            highlightedElementId === `media-${post.id}-${mIdx + 1}`
                              ? isDark ? 'ring-2 ring-white' : 'ring-2 ring-black'
                              : ''
                          }`}
                        >
                          {m.type === 'video' ? (
                            <video
                              src={m.src}
                              controls
                              preload="metadata"
                              crossOrigin="anonymous"
                              className="w-full max-h-[380px] object-cover rounded-lg"
                              onMouseEnter={(e) => handleMediaHover(e, m.src, 'video', `media-${post.id}-${mIdx + 1}`)}
                              onMouseLeave={handleMediaLeave}
                            />
                          ) : (
                            <img
                              src={m.src}
                              alt={m.alt}
                              className="w-full max-h-[420px] object-cover rounded-lg"
                              onMouseEnter={(e) => handleMediaHover(e, m.src, 'img', `media-${post.id}-${mIdx + 1}`)}
                              onMouseLeave={handleMediaLeave}
                            />
                          )}

                          {/* Quick Actions Hover Pill em Preto e Branco */}
                          <div className="absolute top-2.5 right-2.5 opacity-0 group-hover:opacity-100 transition-all duration-150 z-10 flex items-center gap-1 p-1 rounded-lg bg-black/90 backdrop-blur-md border border-neutral-700 shadow-xl">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenItemDossier({
                                  id: (mIdx + 1) * 1000 + (parseInt(post.id.replace(/\D/g, '')) || 1),
                                  elementId: `media-${post.id}-${mIdx + 1}`,
                                  src: m.src,
                                  type: m.type,
                                  width: m.width || 800,
                                  height: m.height || 600,
                                  sizeEstimate: '1.2 MB',
                                });
                              }}
                              className="p-1.5 rounded text-neutral-300 hover:text-white hover:bg-neutral-800 transition-colors flex items-center gap-1 text-[11px] font-mono"
                              title="Investigar Origem & Dossiê"
                            >
                              <Shield className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Dossiê</span>
                            </button>

                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setLensOpen(true);
                              }}
                              className="p-1.5 rounded text-neutral-300 hover:text-white hover:bg-neutral-800 transition-colors"
                              title="Recorte Nexus Lens (Alt + S)"
                            >
                              <Crop className="w-3.5 h-3.5" />
                            </button>

                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDownloadSingle({
                                  id: (mIdx + 1) * 1000 + (parseInt(post.id.replace(/\D/g, '')) || 1),
                                  elementId: `media-${post.id}-${mIdx + 1}`,
                                  src: m.src,
                                  type: m.type,
                                });
                              }}
                              className="p-1.5 rounded text-neutral-300 hover:text-white hover:bg-neutral-800 transition-colors"
                              title="Baixar Mídia Individual"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Acordeão Inline se ativado */}
                          {inlineBadgesOpen && (
                            <InlineMediaAccordion
                              media={m}
                              postContext={{
                                authorName: post.author.name,
                                caption: post.caption,
                                elementId: `media-${post.id}-${mIdx + 1}`,
                              }}
                              onDownload={handleDownloadSingle}
                              onReverseSearch={handleOpenItemDossier}
                              onAnalyzeAI={(item) => setActiveAiMedia(item)}
                              onOpenArtStudio={(item) => setActiveArtMedia(item)}
                              onOpenLightbox={(item) => openLightbox(item)}
                              isDark={isDark}
                            />
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Rodapé do Post com Comentários / Deep Miner */}
                    {post.hiddenComments && post.hiddenComments.length > 0 && (
                      <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
                        <button
                          onClick={() => handleToggleComments(post.id)}
                          className={`text-xs font-mono flex items-center gap-1.5 transition-colors ${
                            expandedComments[post.id]
                              ? 'text-neutral-900 dark:text-white font-bold'
                              : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-300'
                          }`}
                        >
                          <span>
                            {expandedComments[post.id] 
                              ? 'Ocultar comentários' 
                              : `Ver ${post.commentsCount || post.hiddenComments.length} respostas ocultas (Deep Miner)`}
                          </span>
                          {expandedComments[post.id] ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {/* Comentários Expandidos com Mídias Ocultas */}
                        {expandedComments[post.id] && (
                          <div className="mt-4 space-y-3 pl-3 border-l-2 border-neutral-300 dark:border-neutral-800">
                            {post.hiddenComments.map((comment, cIdx) => (
                              <div
                                key={cIdx}
                                className={`p-3 rounded-lg border text-xs flex items-start gap-3 ${
                                  isDark ? 'bg-neutral-950/60 border-neutral-800' : 'bg-neutral-50 border-neutral-200'
                                }`}
                              >
                                <img
                                  id={`comment-avatar-${post.id}`}
                                  src={comment.avatar}
                                  alt={comment.author}
                                  className="w-7 h-7 rounded-full object-cover"
                                />
                                <div className="space-y-1 flex-1">
                                  <div className="font-bold text-xs">{comment.author}</div>
                                  <p className={`text-xs ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                                    {comment.text}
                                  </p>
                                  {comment.gifUrl && (
                                    <div
                                      id={`comment-gif-${post.id}`}
                                      className={`mt-2 rounded-md overflow-hidden border w-48 ${
                                        isDark ? 'border-neutral-800' : 'border-neutral-200'
                                      } ${
                                        highlightedElementId === `comment-gif-${post.id}`
                                          ? isDark ? 'ring-2 ring-white' : 'ring-2 ring-black'
                                          : ''
                                      }`}
                                    >
                                      <img
                                        src={comment.gifUrl}
                                        alt="GIF de resposta"
                                        className="w-full h-auto object-cover"
                                      />
                                    </div>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </div>

            {/* O Real Dock Draggable do Nexus Extractor */}
            <NexusExtractorDock
              mediaList={mediaList}
              isOpen={dockOpen}
              onClose={() => setDockOpen(false)}
              onPeek={handlePeek}
              onScanNow={scanSimulatedPage}
              isMining={isMining}
              onToggleMining={() => setIsMining(!isMining)}
              onOpenLightbox={openLightbox}
              onFocusModeToggle={() => setIsFocusMode(!isFocusMode)}
              isFocusMode={isFocusMode}
              isSniperMode={isSniperMode}
              onToggleSniperMode={() => setIsSniperMode(!isSniperMode)}
              workspace={workspace}
              onWorkspaceChange={setWorkspace}
              onOpenArtStudio={setActiveArtMedia}
              onTriggerPiP={handleTriggerPiP}
              onSyncPlay={handleSyncPlay}
            />

            {/* Ferramenta de Seleção e Recorte Nexus Lens */}
            <NexusLensOverlay
              isOpen={lensOpen}
              containerRef={viewportRef}
              onClose={() => setLensOpen(false)}
              onLaunchDossier={handleLaunchDossier}
            />
          </div>
        </div>

        {/* Lightbox Cinema Modal */}
        <LightboxModal
          item={activeLightboxItem}
          items={mediaList}
          currentIndex={lightboxIndex}
          isOpen={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          onNavigate={handleNavigateLightbox}
          onDownload={handleDownloadSingle}
          workspace={workspace}
          onWorkspaceChange={setWorkspace}
          onOpenArtStudio={setActiveArtMedia}
          onTriggerPiP={handleTriggerPiP}
          onSyncPlay={handleSyncPlay}
        />

        {/* Art Studio Modal */}
        {activeArtMedia && (
          <ArtStudioModal
            item={activeArtMedia}
            isOpen={true}
            onClose={() => setActiveArtMedia(null)}
          />
        )}

        {/* AI Vision Multimodal Analysis Modal */}
        {activeAiMedia && (
          <AiAnalysisModal
            item={activeAiMedia}
            isOpen={true}
            onClose={() => setActiveAiMedia(null)}
          />
        )}

        {/* Nexus Unified Dossier & Reverse Search Modal */}
        <NexusUnifiedDossierModal
          isOpen={dossierOpen}
          croppedImageUrl={dossierTarget?.url || null}
          dimensions={dossierTarget?.dims}
          contextTitle={activeSite.posts.find(p => p.id === 'post-re-dlss')?.caption || activeSite.posts[0]?.caption || 'Comparativo Visual'}
          onClose={() => {
            setDossierOpen(false);
            setDossierTarget(null);
          }}
        />
      </div>
    </section>
  );
};
