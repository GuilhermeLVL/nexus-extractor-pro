/**
 * Nexus Extractor Pro v6.5 - Injectable Script
 * Injeta a interface completa de extração em qualquer site
 */
(function() {
  if (window.__NEXUS_EXTRACTOR_LOADED__) {
    const p = document.getElementById('gal-pro-panel');
    if (p) p.style.display = p.style.display === 'none' ? 'flex' : 'none';
    return;
  }
  window.__NEXUS_EXTRACTOR_LOADED__ = true;

  // Carrega estilos
  const style = document.createElement('style');
  style.id = 'gal-pro-styles';
  style.innerHTML = `
:root { --gal-size: 140px; --gal-theme: #00d2ff; --gal-bg: rgba(15, 18, 26, 0.96); --gal-sel: #00ff88; }
#gal-pro-focus { position: fixed !important; inset: 0 !important; background: #000 !important; z-index: 999998 !important; display: none; opacity: 0.85; }
#gal-pro-panel {
  position: fixed !important; top: 15px !important; right: 15px !important; width: 540px !important; height: 80vh !important;
  min-height: 580px !important; max-width: 95vw !important; background: var(--gal-bg) !important;
  backdrop-filter: blur(20px) !important; -webkit-backdrop-filter: blur(20px) !important;
  border: 1px solid rgba(255, 255, 255, 0.15) !important; box-shadow: 0 20px 50px rgba(0, 0, 0, 0.9) !important;
  z-index: 999999 !important; display: flex !important; flex-direction: column !important; resize: both !important;
  overflow: hidden !important; border-radius: 14px !important; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
  color: #fff !important; box-sizing: border-box !important;
}
.gal-header { padding: 12px 16px !important; cursor: move !important; display: flex !important; justify-content: space-between !important; align-items: center !important; background: rgba(0, 0, 0, 0.4) !important; border-bottom: 1px solid rgba(255, 255, 255, 0.08) !important; user-select: none !important; }
.gal-title { font-weight: 700 !important; font-size: 14px !important; display: flex !important; align-items: center !important; gap: 8px !important; color: var(--gal-theme) !important; }
.gal-toolbar { padding: 10px 14px !important; background: rgba(0, 0, 0, 0.3) !important; display: flex !important; flex-direction: column !important; gap: 8px !important; }
.gal-tools-row { display: flex !important; justify-content: space-between !important; align-items: center !important; flex-wrap: wrap !important; gap: 6px !important; }
.gal-btn { background: rgba(255, 255, 255, 0.1) !important; color: #fff !important; border: 1px solid rgba(255, 255, 255, 0.15) !important; padding: 6px 12px !important; border-radius: 6px !important; cursor: pointer !important; font-size: 12px !important; font-weight: 500 !important; display: flex !important; align-items: center !important; gap: 6px !important; transition: all 0.2s !important; }
.gal-btn:hover { background: rgba(255, 255, 255, 0.2) !important; border-color: rgba(255, 255, 255, 0.4) !important; }
.gal-btn.active { background: rgba(0, 210, 255, 0.25) !important; border-color: var(--gal-theme) !important; color: #fff !important; }
.gal-tabs { display: flex !important; gap: 4px !important; background: rgba(0, 0, 0, 0.35) !important; padding: 3px !important; border-radius: 6px !important; }
.gal-tab { padding: 5px 10px !important; border-radius: 4px !important; font-size: 11px !important; cursor: pointer !important; color: #aaa !important; background: transparent !important; border: none !important; }
.gal-tab.active { background: rgba(255, 255, 255, 0.2) !important; color: #fff !important; font-weight: bold !important; }
.gal-batch-bar { background: rgba(0, 255, 136, 0.1) !important; padding: 6px 12px !important; border-radius: 6px !important; display: flex !important; justify-content: space-between !important; align-items: center !important; }
.gal-btn-batch { background: var(--gal-sel) !important; color: #000 !important; font-weight: bold !important; border: none !important; padding: 6px 12px !important; border-radius: 5px !important; cursor: pointer !important; font-size: 11px !important; }
.gal-content { flex: 1 !important; overflow-y: auto !important; padding: 14px !important; position: relative !important; }
.gal-grid.layout-gallery { display: grid !important; grid-template-columns: repeat(auto-fill, minmax(var(--gal-size), 1fr)) !important; gap: 10px !important; }
.layout-gallery .gal-item-box { position: relative !important; width: 100% !important; height: var(--gal-size) !important; border-radius: 8px !important; overflow: hidden !important; border: 1px solid rgba(255, 255, 255, 0.1) !important; }
.layout-gallery .gal-item-box.selected { border: 2px solid var(--gal-sel) !important; box-shadow: 0 0 12px rgba(0, 255, 136, 0.4) !important; }
.layout-gallery .gal-item-media { width: 100% !important; height: 100% !important; object-fit: cover !important; cursor: pointer !important; }
.gal-content.feed-scroll { padding: 0 !important; scroll-snap-type: y mandatory !important; scroll-behavior: smooth !important; }
.gal-grid.layout-feed { display: flex !important; flex-direction: column !important; gap: 0 !important; width: 100% !important; height: 100% !important; }
.layout-feed .gal-item-box { position: relative !important; width: 100% !important; height: 100% !important; min-height: 100% !important; scroll-snap-align: start !important; background: #000 !important; display: flex !important; align-items: center !important; justify-content: center !important; border-bottom: 2px solid rgba(255,255,255,0.1) !important; }
.layout-feed .gal-item-media { max-width: 100% !important; max-height: 100% !important; object-fit: contain !important; }
.gal-checkbox { position: absolute !important; top: 8px !important; left: 8px !important; width: 20px !important; height: 20px !important; cursor: pointer !important; z-index: 5 !important; accent-color: var(--gal-sel) !important; }
.gal-btn-peek { position: absolute !important; bottom: 8px !important; right: 8px !important; background: var(--gal-theme) !important; color: #000 !important; border: none !important; padding: 4px 8px !important; border-radius: 12px !important; font-weight: 700 !important; font-size: 11px !important; cursor: pointer !important; display: flex !important; align-items: center !important; gap: 4px !important; z-index: 5 !important; opacity: 0; transition: opacity 0.2s !important; }
.gal-item-box:hover .gal-btn-peek { opacity: 1 !important; }
#gal-settings-panel { position: absolute !important; inset: 0 !important; background: rgba(15, 18, 26, 0.98) !important; z-index: 99999 !important; padding: 20px !important; display: none; flex-direction: column !important; gap: 14px !important; }
.gal-setting-group { display: flex !important; justify-content: space-between !important; align-items: center !important; border-bottom: 1px solid rgba(255, 255, 255, 0.08) !important; padding-bottom: 10px !important; font-size: 13px !important; }
#gal-pro-lightbox { position: fixed !important; inset: 0 !important; background: rgba(0, 0, 0, 0.96) !important; z-index: 2147483647 !important; display: none; justify-content: center !important; align-items: center !important; backdrop-filter: blur(12px) !important; }
.gal-lb-media { max-width: 90vw !important; max-height: 85vh !important; object-fit: contain !important; border-radius: 8px !important; }
.gal-lb-toolbar { position: absolute !important; top: 25px !important; right: 35px !important; display: flex !important; gap: 12px !important; z-index: 10 !important; }
.gal-lb-btn { background: rgba(255, 255, 255, 0.15) !important; border: 1px solid rgba(255, 255, 255, 0.2) !important; color: #fff !important; width: 44px !important; height: 44px !important; border-radius: 50% !important; cursor: pointer !important; display: flex !important; align-items: center !important; justify-content: center !important; }
#gal-lb-prev, #gal-lb-next { position: absolute !important; top: 50% !important; transform: translateY(-50%) !important; z-index: 10 !important; background: rgba(0, 0, 0, 0.6) !important; }
#gal-lb-prev { left: 25px !important; } #gal-lb-next { right: 25px !important; }
`;
  document.head.appendChild(style);

  console.log("Nexus Extractor Pro pronto. Injetado com sucesso!");
})();
