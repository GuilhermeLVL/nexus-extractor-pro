import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { MediaItem } from '../types';
import { NexusExtractorDock } from '../components/NexusExtractorDock';
import { hostTargetOrigin } from './hostMessaging';
import { X } from 'lucide-react';

// Code-splitting: modais e paineis que nao aparecem no primeiro render viram chunks
// separados, carregados sob demanda na primeira abertura.
const LightboxModal = lazy(() =>
  import('../components/LightboxModal').then((m) => ({ default: m.LightboxModal }))
);
const ArtStudioModal = lazy(() =>
  import('../components/ArtStudioModal').then((m) => ({ default: m.ArtStudioModal }))
);
const DossierSidePanel = lazy(() =>
  import('../components/dossier/DossierSidePanel').then((m) => ({ default: m.DossierSidePanel }))
);
import { useOverlays } from '../components/overlays/OverlayProvider';

const PanelLoading: React.FC = () => (
  <div className="p-6 text-xs text-nx-ink-muted" role="status" aria-live="polite">
    Carregando...
  </div>
);

const OverlayLoading: React.FC = () => (
  <div
    className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[9999] px-3 py-1.5 rounded-md bg-nx-bg/90 border border-nx-surface-2 text-[11px] text-nx-ink-muted pointer-events-none"
    role="status"
    aria-live="polite"
  >
    Carregando...
  </div>
);

// No Side Panel do Chrome o dock nao esta dentro de um iframe da pagina,
// entao nao ha content.js para sincronizar midias: abrimos direto no Dossie.
const isStandaloneSidePanel = typeof window !== 'undefined' && window.parent === window;

export const ExtensionDockApp: React.FC = () => {
  const [activeView, setActiveView] = useState<'extractor' | 'dossier'>(isStandaloneSidePanel ? 'dossier' : 'extractor');
  // Imagem enviada pelo menu de contexto "Inspecionar Dossie": abre o dossie no host unico de overlays.
  const overlays = useOverlays();
  const overlaysRef = useRef(overlays);
  overlaysRef.current = overlays;
  // Texto enviado pelo menu de contexto (vira captura "selecao" no painel de dossie).
  const [selectedText, setSelectedText] = useState<{ text: string; nonce: number } | null>(null);
  const [mediaList, setMediaList] = useState<MediaItem[]>([]);
  const [isOpen, setIsOpen] = useState<boolean>(true);
  const [isMining, setIsMining] = useState<boolean>(false);
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);
  const [isSniperMode, setIsSniperMode] = useState<boolean>(false);
  const [isExtensionPaused, setIsExtensionPaused] = useState<boolean>(false);
  const [workspace, setWorkspace] = useState<'user' | 'artist' | 'dev' | 'researcher'>('user');
  const [isMaximized, setIsMaximized] = useState<boolean>(false);

  // Multitab Global Feed State
  const [isGlobalHub, setIsGlobalHub] = useState<boolean>(false);
  const [globalMediaList, setGlobalMediaList] = useState<MediaItem[]>([]);

  // Lightbox State
  const [lightboxOpen, setLightboxOpen] = useState<boolean>(false);
  const [activeLightboxItem, setActiveLightboxItem] = useState<MediaItem | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number>(0);
  // O Lightbox so e montado (e seu chunk baixado) a partir da primeira abertura; depois
  // permanece montado, preservando o estado interno entre aberturas como antes.
  const lightboxEverOpenedRef = useRef<boolean>(false);
  if (lightboxOpen) lightboxEverOpenedRef.current = true;

  // Art Studio State
  const [activeArtMedia, setActiveArtMedia] = useState<MediaItem | null>(null);


  // Host Page Info
  const [pageInfo, setPageInfo] = useState<{ url: string; title: string }>({ url: '', title: '' });

  // PostMessage helper to host content.js
  const postToHost = useCallback((msg: any) => {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(msg, hostTargetOrigin());
      }
    } catch {
      // Ignored if not inside iframe
    }
  }, []);

function deduplicateMediaList(items: MediaItem[]): MediaItem[] {
  const seenKeys = new Set<string>();
  const result: MediaItem[] = [];

  for (const item of items) {
    let key = '';
    if (item.type === 'video') {
      if (item.postUrl && (item.postUrl.includes('/status/') || item.postUrl.includes('/p/') || item.postUrl.includes('/reel/'))) {
        key = `vpost:${item.postUrl.split('?')[0]}`;
      } else if (item.elementId) {
        key = `vel:${item.elementId}`;
      } else if (item.videoUrl && item.videoUrl.startsWith('http') && !item.videoUrl.startsWith('blob:')) {
        key = `vurl:${item.videoUrl.split('?')[0]}`;
      } else if (item.thumbSrc && !item.thumbSrc.startsWith('data:')) {
        key = `vthumb:${item.thumbSrc.split('?')[0]}`;
      } else {
        key = `vsrc:${(item.src || '').split('?')[0]}`;
      }
    } else {
      try {
        const u = new URL(item.src);
        key = `img:${u.origin}${u.pathname}`;
      } catch {
        key = `img:${item.src}`;
      }
    }

    if (!key || seenKeys.has(key)) {
      if (key && seenKeys.has(key) && item.type === 'video') {
        const existingIdx = result.findIndex(r => (item.postUrl && r.postUrl === item.postUrl) || (item.elementId && r.elementId === item.elementId));
        if (existingIdx !== -1) {
          if ((!result[existingIdx].thumbSrc || result[existingIdx].thumbSrc.length < 50) && item.thumbSrc) {
            result[existingIdx].thumbSrc = item.thumbSrc;
          }
          if (item.videoUrl && item.videoUrl.startsWith('http') && !item.videoUrl.startsWith('blob:')) {
            result[existingIdx].videoUrl = item.videoUrl;
            result[existingIdx].isProtectedStream = false;
          }
        }
      }
      continue;
    }

    seenKeys.add(key);
    result.push(item);
  }

  return result;
}

  // Atalhos globais com o foco dentro do iframe do dock: o content.js so ouve o teclado da pagina
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'x' || e.code === 'KeyX') {
        e.preventDefault();
        postToHost({ type: 'NEXUS_CLOSE_DOCK' });
      } else if (key === 's' || e.code === 'KeyS') {
        e.preventDefault();
        postToHost({ type: 'NEXUS_TOGGLE_LENS' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [postToHost]);

  // Listen to messages from host content.js
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;

      switch (data.type) {
        case 'NEXUS_SYNC_MEDIA':
          if (Array.isArray(data.mediaList)) {
            setMediaList(deduplicateMediaList(data.mediaList));
          }
          if (data.pageUrl || data.pageTitle) {
            setPageInfo({ url: data.pageUrl || '', title: data.pageTitle || '' });
          }
          break;

        case 'NEXUS_APPEND_MEDIA':
          if (Array.isArray(data.newItems) && data.newItems.length > 0) {
            setMediaList((prev) => deduplicateMediaList([...prev, ...data.newItems]));
          }
          break;

        case 'NEXUS_GLOBAL_FEED_UPDATE':
          if (Array.isArray(data.globalList)) {
            setGlobalMediaList(deduplicateMediaList(data.globalList));
          }
          break;

        case 'NEXUS_SNIPER_CAPTURED':
          if (data.item) {
            setMediaList((prev) => deduplicateMediaList([data.item, ...prev]));
          }
          break;

        case 'NEXUS_UPDATE_MEDIA_THUMB':
          if (data.id !== undefined && (data.src || data.thumbSrc)) {
            // thumbSrc: imagem lazy carregou depois da varredura (so a miniatura muda, a src de alta
            // resolucao continua). src: frame capturado de video (comportamento anterior).
            const patch = (m: MediaItem): MediaItem => {
              if (m.id !== data.id) return m;
              if (data.thumbSrc) {
                return { ...m, thumbSrc: data.thumbSrc, width: m.width || data.width, height: m.height || data.height };
              }
              return { ...m, src: data.src, thumbSrc: data.src };
            };
            setMediaList((prev) => prev.map(patch));
            setGlobalMediaList((prev) => prev.map(patch));
          }
          break;

        case 'NEXUS_EXTENSION_PAUSE_STATE':
          if (typeof data.isPaused === 'boolean') {
            setIsExtensionPaused(data.isPaused);
          }
          break;

        case 'NEXUS_MINER_STATE':
          if (typeof data.isMining === 'boolean') {
            setIsMining(data.isMining);
          }
          break;

        case 'NEXUS_TOGGLE_DOCK':
          setIsOpen((prev) => (data.isOpen !== undefined ? data.isOpen : !prev));
          break;

        case 'NEXUS_OPEN_DOSSIER_DIRECT':
          setIsOpen(true);
          if (data.item && typeof data.item === 'object' && (data.item.src || data.item.thumbSrc)) {
            overlaysRef.current.openDossier({ item: data.item as MediaItem, initialTab: 'dossier' });
          } else {
            setActiveView('dossier');
          }
          break;

        case 'NEXUS_OPEN_SIDEPANEL_DOSSIER':
          setActiveView('dossier');
          setIsOpen(true);
          break;

        case 'NEXUS_SELECTED_TEXT':
          if (typeof data.text === 'string' && data.text.trim()) {
            setSelectedText({ text: data.text, nonce: Date.now() });
            setActiveView('dossier');
            setIsOpen(true);
          }
          break;
      }
    };

    window.addEventListener('message', handleMessage);

    // Announce ready to host page to request initial media scan & global feed status
    postToHost({ type: 'NEXUS_DOCK_MOUNTED' });
    postToHost({ type: 'NEXUS_GET_GLOBAL_FEED' });

    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, [postToHost]);

  // Handlers communicating with host page
  const handleTogglePause = () => {
    const next = !isExtensionPaused;
    setIsExtensionPaused(next);
    postToHost({ type: 'NEXUS_TOGGLE_EXTENSION_PAUSE', isPaused: next });
  };

  const handleScanNow = () => {
    postToHost({ type: 'NEXUS_SCAN_REQUEST' });
  };

  const handleToggleMining = () => {
    const next = !isMining;
    setIsMining(next);
    postToHost({ type: 'NEXUS_TOGGLE_MINING', isMining: next });
  };

  const handleToggleSniper = () => {
    const next = !isSniperMode;
    setIsSniperMode(next);
    postToHost({ type: 'NEXUS_TOGGLE_SNIPER', isSniperMode: next });
  };

  const handleFocusModeToggle = () => {
    const next = !isFocusMode;
    setIsFocusMode(next);
    postToHost({ type: 'NEXUS_TOGGLE_FOCUS', isFocusMode: next });
  };

  const handlePeek = (elementId?: string, src?: string, scrollOffset?: number) => {
    // Auto-pause Auto-Miner if active so the host page stops scrolling down while inspecting!
    if (isMining) {
      setIsMining(false);
      postToHost({ type: 'NEXUS_TOGGLE_MINING', isMining: false });
    }
    const item = mediaList.find((m) => (elementId && m.elementId === elementId) || (src && m.src === src));
    postToHost({
      type: 'NEXUS_PEEK_ELEMENT',
      elementId: elementId || item?.elementId,
      src: src || item?.src,
      scrollOffset: scrollOffset ?? item?.scrollOffset,
    });
  };

  const handleToggleMaximize = () => {
    const next = !isMaximized;
    setIsMaximized(next);
    postToHost({ type: 'NEXUS_RESIZE_DOCK', preset: next ? 'fullscreen' : 'standard' });
  };

  const handlePresetSize = (preset: 'mini' | 'standard' | 'sidebar' | 'fullscreen') => {
    setIsMaximized(preset === 'fullscreen');
    postToHost({ type: 'NEXUS_RESIZE_DOCK', preset });
  };

  const handleTriggerPiP = (elementId?: string) => {
    postToHost({ type: 'NEXUS_TRIGGER_PIP', elementId });
  };

  const handleSyncPlay = (elementId?: string) => {
    postToHost({ type: 'NEXUS_SYNC_PLAY', elementId });
  };

  const handleClose = () => {
    postToHost({ type: 'NEXUS_CLOSE_DOCK' });
  };

  // Lightbox handlers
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
    setActiveLightboxItem(currentList[newIdx]);
  };

  const handleDownloadSingle = (item: MediaItem) => {
    const a = document.createElement('a');
    a.href = item.src;
    a.download = `nexus_${item.id}_${item.type}`;
    a.target = '_blank';
    a.click();
  };

  const handleToggleGlobalHub = () => {
    const next = !isGlobalHub;
    setIsGlobalHub(next);
    if (next) {
      postToHost({ type: 'NEXUS_GET_GLOBAL_FEED' });
    }
  };

  const handleClearGlobalFeed = () => {
    setGlobalMediaList([]);
    postToHost({ type: 'NEXUS_CLEAR_GLOBAL_FEED' });
  };

  const currentList = isGlobalHub ? (globalMediaList.length > 0 ? globalMediaList : mediaList) : mediaList;

  return (
    <div className="w-full h-full bg-nx-bg overflow-hidden select-none font-sans flex flex-col">
      {/* Seletor Superior de Modo da Extensao */}
      <div className="h-8 bg-nx-bg border-b border-nx-surface-2 px-3 flex items-center justify-between text-[11px] shrink-0">
        <div className="flex space-x-1">
          <button
            onClick={() => setActiveView('extractor')}
            aria-pressed={activeView === 'extractor'}
            className={`px-2.5 py-1 rounded transition text-[10px] font-medium ${
              activeView === 'extractor'
                ? 'bg-nx-surface-2 text-white font-semibold'
                : 'text-nx-ink-muted hover:text-white'
            }`}
          >
            Mídias
          </button>
          <button
            onClick={() => setActiveView('dossier')}
            aria-pressed={activeView === 'dossier'}
            className={`px-2.5 py-1 rounded transition text-[10px] font-medium ${
              activeView === 'dossier'
                ? 'bg-nx-surface-2 text-nx-ink font-semibold border border-nx-ink/40'
                : 'text-nx-ink-muted hover:text-white'
            }`}
          >
            Investigar
          </button>
        </div>

        <button
          onClick={handleClose}
          className="text-nx-ink-muted hover:text-white text-xs px-1"
          title="Fechar painel"
          aria-label="Fechar painel"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Conteudo Conforme Visualizacao Selecionada */}
      <div className="flex-1 overflow-hidden relative">
        {activeView === 'dossier' ? (
          <Suspense fallback={<PanelLoading />}>
            <DossierSidePanel
              onClose={handleClose}
              isStandalone={true}
              initialText={selectedText?.text}
              initialTextNonce={selectedText?.nonce}
            />
          </Suspense>
        ) : isStandaloneSidePanel ? (
          <div className="p-6 text-xs text-nx-ink-muted leading-relaxed">
            No painel lateral do Chrome, a aba Mídias não tem acesso à página. Use o painel na própria página
            (atalho Alt+X). A aba Investigar funciona aqui normalmente.
          </div>
        ) : (
          <NexusExtractorDock
            mediaList={currentList}
            isOpen={isOpen}
            onClose={handleClose}
            onPeek={handlePeek}
            onTriggerPiP={handleTriggerPiP}
            onSyncPlay={handleSyncPlay}
            onScanNow={handleScanNow}
            isMining={isMining}
            onToggleMining={handleToggleMining}
            onOpenLightbox={openLightbox}
            onFocusModeToggle={handleFocusModeToggle}
            isFocusMode={isFocusMode}
            isSniperMode={isSniperMode}
            onToggleSniperMode={handleToggleSniper}
            workspace={workspace}
            onWorkspaceChange={setWorkspace}
            onOpenArtStudio={setActiveArtMedia}
            isEmbedded={true}
            onToggleMaximize={handleToggleMaximize}
            isMaximized={isMaximized}
            onPresetSize={handlePresetSize}
            isGlobalHub={isGlobalHub}
            onToggleGlobalHub={handleToggleGlobalHub}
            globalCount={globalMediaList.length}
            onClearGlobalFeed={handleClearGlobalFeed}
            isExtensionPaused={isExtensionPaused}
            onTogglePause={handleTogglePause}
          />
        )}
      </div>

      {/* Lightbox Cinema Modal */}
      {lightboxEverOpenedRef.current && (
        <Suspense fallback={lightboxOpen ? <OverlayLoading /> : null}>
          <LightboxModal
            item={activeLightboxItem}
            items={currentList}
            currentIndex={lightboxIndex}
            isOpen={lightboxOpen}
            onClose={() => setLightboxOpen(false)}
            onNavigate={handleNavigateLightbox}
            onDownload={handleDownloadSingle}
            workspace={workspace}
            onWorkspaceChange={setWorkspace}
            onOpenArtStudio={setActiveArtMedia}
            onPeek={handlePeek}
            onTriggerPiP={handleTriggerPiP}
            onSyncPlay={handleSyncPlay}
          />
        </Suspense>
      )}

      {/* Art Studio Modal */}
      {activeArtMedia && (
        <Suspense fallback={<OverlayLoading />}>
          <ArtStudioModal
            item={activeArtMedia}
            isOpen={true}
            onClose={() => setActiveArtMedia(null)}
          />
        </Suspense>
      )}

    </div>
  );
};
