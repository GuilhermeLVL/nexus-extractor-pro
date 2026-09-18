import React, { useState, useEffect, useLayoutEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { MediaItem } from '../types';
import { NexusExtractorDock } from '../components/NexusExtractorDock';
import { hostTargetOrigin } from './hostMessaging';
import {
  applyNexusTheme,
  readCachedNexusThemeChoice,
  resolveNexusTheme,
  useNexusTheme,
  type NexusResolvedTheme,
} from '../hooks/useNexusTheme';

// Code-splitting: modais e paineis que nao aparecem no primeiro render viram chunks
// separados, carregados sob demanda na primeira abertura.
const LightboxModal = lazy(() =>
  import('../components/LightboxModal').then((m) => ({ default: m.LightboxModal }))
);
// ArtStudioModal foi absorvido pelo UnifiedEditorModal (mesma consolidacao de
// LightboxModal.tsx) — mantinha uma segunda implementacao de "pintura" viva em paralelo.
const UnifiedEditorModal = lazy(() =>
  import('../components/editor/UnifiedEditorModal').then((m) => ({ default: m.UnifiedEditorModal }))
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
    className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[9999] px-3 py-1.5 rounded-md bg-nx-bg/90 border border-nx-surface-2 text-xs text-nx-ink-muted pointer-events-none"
    role="status"
    aria-live="polite"
  >
    Carregando...
  </div>
);

// No Side Panel do Chrome o dock nao esta dentro de um iframe da pagina,
// entao nao ha content.js para sincronizar midias: abrimos direto no Dossie.
const isStandaloneSidePanel = typeof window !== 'undefined' && window.parent === window;

/**
 * Tema no documento do painel (iframe dock.html ou painel lateral); vale tambem para os modais,
 * que estao no mesmo documento. No iframe, `color-scheme` vai no body: o <iframe> da pagina tem
 * `color-scheme: dark` e uma raiz com esquema diferente faria o Chrome pintar fundo opaco atras dele.
 */
function applyDockTheme(resolved: NexusResolvedTheme): void {
  if (typeof document === 'undefined') return;
  applyNexusTheme(resolved, document.documentElement, {
    colorSchemeTarget: isStandaloneSidePanel ? document.documentElement : document.body,
  });
}

// Antes do primeiro render, com a ultima escolha conhecida (a CSP do MV3 nao permite script inline no dock.html)
applyDockTheme(resolveNexusTheme(readCachedNexusThemeChoice()));

export const ExtensionDockApp: React.FC = () => {
  const { resolved: resolvedTheme } = useNexusTheme();
  useLayoutEffect(() => {
    applyDockTheme(resolvedTheme);
  }, [resolvedTheme]);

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
  const [isSniperMode, setIsSniperMode] = useState<boolean>(false);
  // Perfil usado apenas para abrir os Detalhes da midia na aba certa (Basico/Criacao/Codigo/Pesquisa)
  const [workspace, setWorkspace] = useState<'user' | 'artist' | 'dev' | 'researcher'>('user');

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
    // Fase de captura: sem isso, um <select> nativo focado (ex.: o filtro do cabecalho) consome
    // Alt+X internamente antes do evento borbulhar ate aqui, e o atalho "para de funcionar" so
    // depois que o usuario clica em algo dentro do painel (achado ao investigar o atalho quebrado).
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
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
          break;

        case 'NEXUS_APPEND_MEDIA':
          if (Array.isArray(data.newItems) && data.newItems.length > 0) {
            setMediaList((prev) => deduplicateMediaList([...prev, ...data.newItems]));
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
          }
          break;

        case 'NEXUS_UPDATE_MEDIA_CONTEXT':
          // O autor/links carregaram depois da primeira varredura (paginas que renderizam o dono do
          // conteudo com atraso, como o YouTube): completa o item que ja estava no painel.
          if (data.id !== undefined && data.contextualData) {
            setMediaList((prev) =>
              prev.map((m) =>
                m.id === data.id
                  ? { ...m, contextualData: data.contextualData, postUrl: m.postUrl || data.postUrl }
                  : m
              )
            );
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
            // "Descobrir origem" (botao sobre a midia e menu de contexto) abre direto na busca da imagem
            const initialTab = data.initialTab === 'dossier' ? 'dossier' : 'reverse-search';
            overlaysRef.current.openDossier({ item: data.item as MediaItem, initialTab });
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

    // Announce ready to host page to request initial media scan
    postToHost({ type: 'NEXUS_DOCK_MOUNTED' });

    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, [postToHost]);

  // Handlers communicating with host page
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
    setActiveLightboxItem(mediaList[newIdx]);
  };

  const handleDownloadSingle = (item: MediaItem) => {
    const a = document.createElement('a');
    a.href = item.src;
    a.download = `nexus_${item.id}_${item.type}`;
    a.target = '_blank';
    a.click();
  };

  // Abas do painel: renderizadas dentro do cabecalho unico de cada tela (Midias ou Investigar)
  const viewSwitcher: React.ReactNode = (
    <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Telas do painel">
      <button
        type="button"
        onClick={() => setActiveView('extractor')}
        aria-pressed={activeView === 'extractor'}
        className={`px-2.5 py-1 rounded-md transition text-xs font-medium cursor-pointer ${
          activeView === 'extractor'
            ? 'bg-nx-surface-2 text-nx-ink font-semibold'
            : 'text-nx-ink-muted hover:text-nx-ink'
        }`}
      >
        Mídias
      </button>
      <button
        type="button"
        onClick={() => setActiveView('dossier')}
        aria-pressed={activeView === 'dossier'}
        className={`px-2.5 py-1 rounded-md transition text-xs font-medium cursor-pointer ${
          activeView === 'dossier'
            ? 'bg-nx-surface-2 text-nx-ink font-semibold'
            : 'text-nx-ink-muted hover:text-nx-ink'
        }`}
      >
        Investigar
      </button>
    </div>
  );

  return (
    <div className="w-full h-full bg-nx-bg overflow-hidden select-none font-sans flex flex-col">
      {/* Conteudo conforme a tela selecionada; cada tela tem um cabecalho so, com as abas */}
      <div className="flex-1 min-h-0 overflow-hidden relative flex flex-col">
        {activeView === 'dossier' ? (
          <Suspense fallback={<PanelLoading />}>
            <DossierSidePanel
              onClose={handleClose}
              isStandalone={true}
              initialText={selectedText?.text}
              initialTextNonce={selectedText?.nonce}
              viewSwitcher={viewSwitcher}
            />
          </Suspense>
        ) : isStandaloneSidePanel ? (
          <>
            <div className="h-9 bg-nx-bg border-b border-nx-surface-2 px-3 flex items-center shrink-0">
              {viewSwitcher}
            </div>
            <div className="p-6 text-xs text-nx-ink-muted leading-relaxed">
              No painel lateral do Chrome, a aba Mídias não tem acesso à página. Use o painel na própria página
              (atalho Alt+X). A aba Investigar funciona aqui normalmente.
            </div>
          </>
        ) : (
          <NexusExtractorDock
            mediaList={mediaList}
            isOpen={isOpen}
            onClose={handleClose}
            onPeek={handlePeek}
            onTriggerPiP={handleTriggerPiP}
            onSyncPlay={handleSyncPlay}
            onScanNow={handleScanNow}
            isMining={isMining}
            onToggleMining={handleToggleMining}
            onOpenLightbox={openLightbox}
            isSniperMode={isSniperMode}
            onToggleSniperMode={handleToggleSniper}
            workspace={workspace}
            onWorkspaceChange={setWorkspace}
            onOpenArtStudio={setActiveArtMedia}
            isEmbedded={true}
            viewSwitcher={viewSwitcher}
          />
        )}
      </div>

      {/* Lightbox Cinema Modal */}
      {lightboxEverOpenedRef.current && (
        <Suspense fallback={lightboxOpen ? <OverlayLoading /> : null}>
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
            onPeek={handlePeek}
            onTriggerPiP={handleTriggerPiP}
            onSyncPlay={handleSyncPlay}
          />
        </Suspense>
      )}

      {/* Editor de imagem unificado (ex-Art Studio Modal) */}
      {activeArtMedia && (
        <Suspense fallback={<OverlayLoading />}>
          <UnifiedEditorModal
            item={activeArtMedia}
            isOpen={true}
            onClose={() => setActiveArtMedia(null)}
          />
        </Suspense>
      )}

    </div>
  );
};
