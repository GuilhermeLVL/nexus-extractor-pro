import React, { useState, useEffect, useCallback } from 'react';
import { MediaItem } from '../types';
import { NexusExtractorDock } from '../components/NexusExtractorDock';
import { LightboxModal } from '../components/LightboxModal';
import { ArtStudioModal } from '../components/ArtStudioModal';
import { FaceScenarioModal } from '../components/FaceScenarioModal';

export const ExtensionDockApp: React.FC = () => {
  const [mediaList, setMediaList] = useState<MediaItem[]>([]);
  const [isOpen, setIsOpen] = useState<boolean>(true);
  const [isMining, setIsMining] = useState<boolean>(false);
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);
  const [isSniperMode, setIsSniperMode] = useState<boolean>(false);
  const [workspace, setWorkspace] = useState<'user' | 'artist' | 'dev' | 'researcher'>('user');
  const [isMaximized, setIsMaximized] = useState<boolean>(false);

  // Lightbox State
  const [lightboxOpen, setLightboxOpen] = useState<boolean>(false);
  const [activeLightboxItem, setActiveLightboxItem] = useState<MediaItem | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number>(0);

  // Art Studio State
  const [activeArtMedia, setActiveArtMedia] = useState<MediaItem | null>(null);

  // Face & Scenario Search State (Lenso AI Engine)
  const [activeFaceSearchMedia, setActiveFaceSearchMedia] = useState<MediaItem | null>(null);

  // Host Page Info
  const [pageInfo, setPageInfo] = useState<{ url: string; title: string }>({ url: '', title: '' });

  // PostMessage helper to host content.js
  const postToHost = useCallback((msg: any) => {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(msg, '*');
      }
    } catch {
      // Ignored if not inside iframe
    }
  }, []);

  // Listen to messages from host content.js
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;

      switch (data.type) {
        case 'NEXUS_SYNC_MEDIA':
          if (Array.isArray(data.mediaList)) {
            setMediaList(data.mediaList);
          }
          if (data.pageUrl || data.pageTitle) {
            setPageInfo({ url: data.pageUrl || '', title: data.pageTitle || '' });
          }
          break;

        case 'NEXUS_APPEND_MEDIA':
          if (Array.isArray(data.newItems) && data.newItems.length > 0) {
            setMediaList((prev) => {
              const existingUrls = new Set(prev.map((m) => m.src));
              const uniqueNew = data.newItems.filter((m: MediaItem) => !existingUrls.has(m.src));
              return [...prev, ...uniqueNew];
            });
          }
          break;

        case 'NEXUS_SNIPER_CAPTURED':
          if (data.item) {
            setMediaList((prev) => [data.item, ...prev.filter((m) => m.src !== data.item.src)]);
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

  const handleFocusModeToggle = () => {
    const next = !isFocusMode;
    setIsFocusMode(next);
    postToHost({ type: 'NEXUS_TOGGLE_FOCUS', isFocusMode: next });
  };

  const handlePeek = (elementId?: string) => {
    const item = mediaList.find((m) => m.elementId === elementId);
    postToHost({
      type: 'NEXUS_PEEK_ELEMENT',
      elementId,
      src: item?.src,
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

  return (
    <div className="w-full h-full relative overflow-hidden bg-neutral-950 text-neutral-50 flex flex-col font-sans select-none antialiased">
      {/* Real Nexus Extractor Dock (Identical to React Web App) */}
      <NexusExtractorDock
        mediaList={mediaList}
        isOpen={isOpen}
        onClose={handleClose}
        onPeek={handlePeek}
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
        onOpenFaceSearch={setActiveFaceSearchMedia}
      />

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
        onOpenFaceSearch={setActiveFaceSearchMedia}
        onPeek={handlePeek}
      />

      {/* Art Studio Modal */}
      {activeArtMedia && (
        <ArtStudioModal
          item={activeArtMedia}
          isOpen={true}
          onClose={() => setActiveArtMedia(null)}
        />
      )}

      {/* Face & Scenario Intelligence Modal (Lenso.ai engine) */}
      {activeFaceSearchMedia && (
        <FaceScenarioModal
          item={activeFaceSearchMedia}
          isOpen={true}
          onClose={() => setActiveFaceSearchMedia(null)}
        />
      )}
    </div>
  );
};
