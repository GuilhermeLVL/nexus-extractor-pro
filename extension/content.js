/**
 * Nexus Extractor Pro — Content Script v7.5 (Enhanced Extraction, Resizing & Dragging)
 * Full support for Canvas, Videos, HLS Streams, SPAs, Lazy Images, and Host-level Free Resizing
 */
(function () {
  if (window.__NEXUS_EXTRACTOR_CONTENT_LOADED__) {
    toggleDock();
    return;
  }
  window.__NEXUS_EXTRACTOR_CONTENT_LOADED__ = true;

  // Clean up any legacy panels from earlier versions
  ['gal-pro-panel', 'gal-pro-lightbox', 'gal-pro-focus', 'nexus-extractor-container'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.remove();
  });

  let isDockOpen = true;
  let isMining = false;
  let isSniperMode = false;
  let isFocusMode = false;
  let minerTimer = null;
  let mediaCache = new Map(); // url -> MediaItem
  let idCounter = 0;
  let sniperHoverEl = null;

  // 1. Focus Mode Backdrop Overlay
  const focusOverlay = document.createElement('div');
  focusOverlay.id = 'nexus-focus-overlay';
  focusOverlay.style.cssText = `
    position: fixed !important;
    top: 0 !important;
    left: 0 !important;
    width: 100vw !important;
    height: 100vh !important;
    background: rgba(5, 7, 12, 0.85) !important;
    backdrop-filter: blur(8px) !important;
    -webkit-backdrop-filter: blur(8px) !important;
    z-index: 2147483640 !important;
    pointer-events: none !important;
    opacity: 0 !important;
    transition: opacity 0.3s ease !important;
  `;
  document.body.appendChild(focusOverlay);

  // 2. Floating Container for React Dock
  const container = document.createElement('div');
  container.id = 'nexus-extractor-container';
  container.style.cssText = `
    position: fixed !important;
    top: 20px !important;
    right: 20px !important;
    width: 640px !important;
    height: 740px !important;
    min-width: 380px !important;
    min-height: 420px !important;
    max-width: calc(100vw - 20px) !important;
    max-height: calc(100vh - 20px) !important;
    z-index: 2147483647 !important;
    border-radius: 16px !important;
    box-shadow: 0 25px 60px -15px rgba(0, 0, 0, 0.88), 0 0 0 1px rgba(255, 255, 255, 0.14) !important;
    background: #0a0c10 !important;
    display: flex !important;
    flex-direction: column !important;
    overflow: hidden !important;
    transition: box-shadow 0.2s ease, opacity 0.2s ease !important;
  `;

  // Helper to reliably update container styles overriding !important
  function setContainerStyles(styles) {
    for (const [prop, val] of Object.entries(styles)) {
      if (val === null || val === undefined || val === '') {
        container.style.removeProperty(prop);
      } else {
        container.style.setProperty(prop, String(val), 'important');
      }
    }
  }

  // Iframe loading the React Dock
  const iframe = document.createElement('iframe');
  iframe.id = 'nexus-dock-iframe';
  iframe.src = chrome.runtime.getURL('dock.html');
  iframe.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
  iframe.style.cssText = `
    width: 100% !important;
    height: 100% !important;
    border: none !important;
    background: transparent !important;
    color-scheme: dark !important;
    flex: 1 !important;
  `;
  container.appendChild(iframe);

  // Bottom-right Resize Handle Grip
  const resizeGrip = document.createElement('div');
  resizeGrip.style.cssText = `
    position: absolute !important;
    bottom: 0 !important;
    right: 0 !important;
    width: 18px !important;
    height: 18px !important;
    cursor: se-resize !important;
    z-index: 2147483648 !important;
    background: linear-gradient(135deg, transparent 50%, rgba(0, 210, 255, 0.8) 50%) !important;
    border-bottom-right-radius: 14px !important;
  `;
  container.appendChild(resizeGrip);

  // Bottom-left Resize Handle
  const resizeGripLeft = document.createElement('div');
  resizeGripLeft.style.cssText = `
    position: absolute !important;
    bottom: 0 !important;
    left: 0 !important;
    width: 18px !important;
    height: 18px !important;
    cursor: sw-resize !important;
    z-index: 2147483648 !important;
    background: linear-gradient(225deg, transparent 50%, rgba(0, 210, 255, 0.8) 50%) !important;
    border-bottom-left-radius: 14px !important;
  `;
  container.appendChild(resizeGripLeft);

  document.body.appendChild(container);

  // Manual Drag-to-Resize on Corner Grips
  function initResize(e, direction) {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const startRect = container.getBoundingClientRect();

    // Disable iframe pointer-events so mouse doesn't get trapped
    iframe.style.pointerEvents = 'none';

    function onMouseMove(moveEvent) {
      if (direction === 'se') {
        const newWidth = Math.max(380, startRect.width + (moveEvent.clientX - startX));
        const newHeight = Math.max(420, startRect.height + (moveEvent.clientY - startY));
        setContainerStyles({
          width: `${newWidth}px`,
          height: `${newHeight}px`,
        });
      } else if (direction === 'sw') {
        const newWidth = Math.max(380, startRect.width - (moveEvent.clientX - startX));
        const newHeight = Math.max(420, startRect.height + (moveEvent.clientY - startY));
        const newLeft = Math.min(startRect.right - 380, startRect.left + (moveEvent.clientX - startX));
        setContainerStyles({
          width: `${newWidth}px`,
          height: `${newHeight}px`,
          left: `${newLeft}px`,
          right: 'auto',
        });
      }
    }

    function onMouseUp() {
      iframe.style.pointerEvents = 'auto';
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    }

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }

  resizeGrip.addEventListener('mousedown', (e) => initResize(e, 'se'));
  resizeGripLeft.addEventListener('mousedown', (e) => initResize(e, 'sw'));

  // 3. Floating Launcher Badge (Shows count when dock is hidden)
  const launcher = document.createElement('div');
  launcher.id = 'nexus-floating-badge';
  launcher.innerHTML = `
    <div style="display:flex; align-items:center; gap:8px;">
      <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:#00d2ff; box-shadow:0 0 10px #00d2ff;"></span>
      <span style="font-weight:700; letter-spacing:0.02em;">✦ Nexus</span>
      <span id="nexus-badge-counter" style="background:rgba(0,210,255,0.18); color:#00d2ff; padding:2px 7px; border-radius:10px; font-size:11px; font-family:monospace;">0</span>
    </div>
  `;
  launcher.style.cssText = `
    position: fixed !important;
    bottom: 24px !important;
    right: 24px !important;
    padding: 10px 16px !important;
    border-radius: 9999px !important;
    background: rgba(13, 17, 23, 0.92) !important;
    backdrop-filter: blur(16px) !important;
    -webkit-backdrop-filter: blur(16px) !important;
    border: 1px solid rgba(0, 210, 255, 0.4) !important;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.6), 0 0 20px rgba(0, 210, 255, 0.25) !important;
    color: #ffffff !important;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
    font-size: 13px !important;
    z-index: 2147483646 !important;
    cursor: pointer !important;
    user-select: none !important;
    transition: transform 0.2s ease, box-shadow 0.2s ease !important;
    display: none !important;
  `;
  launcher.addEventListener('click', () => toggleDock(true));
  document.body.appendChild(launcher);

  // 4. Sniper Mode Hover Target & Reticle
  const sniperCard = document.createElement('div');
  sniperCard.id = 'nexus-sniper-card';
  sniperCard.style.cssText = `
    position: fixed !important;
    display: none !important;
    pointer-events: auto !important;
    z-index: 2147483645 !important;
    background: rgba(10, 12, 16, 0.95) !important;
    border: 1px solid #00d2ff !important;
    box-shadow: 0 8px 30px rgba(0, 210, 255, 0.35), 0 4px 12px rgba(0,0,0,0.8) !important;
    border-radius: 8px !important;
    padding: 6px 10px !important;
    color: #fff !important;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
    font-size: 11px !important;
    align-items: center !important;
    gap: 8px !important;
    user-select: none !important;
  `;
  sniperCard.innerHTML = `
    <span id="nexus-sniper-res" style="font-family:monospace; color:#00d2ff; font-weight:700;">4K</span>
    <button id="nexus-sniper-capture-btn" style="background:#00d2ff; color:#000; border:none; padding:4px 8px; border-radius:4px; font-size:10px; font-weight:800; cursor:pointer; display:flex; align-items:center; gap:4px;">
      🎯 CAPTURAR
    </button>
  `;
  document.body.appendChild(sniperCard);

  // Send message helper to React iframe
  function postToDock(type, payload = {}) {
    try {
      if (iframe && iframe.contentWindow) {
        iframe.contentWindow.postMessage({ type, ...payload }, '*');
      }
    } catch {}
  }

  // 5. High-Fidelity DOM Scanner (Images, Videos, Canvas, Backgrounds, SVGs)
  function scanPageDOM() {
    const newItems = [];

    function toAbsolute(url) {
      if (!url) return '';
      try {
        return new URL(url, window.location.href).href;
      } catch {
        return url;
      }
    }

    // Helper to resolve the highest resolution source
    function resolveBestImageSrc(el) {
      // 1. High-res attributes
      const highResAttr = 
        el.getAttribute('data-original') ||
        el.getAttribute('data-highres') ||
        el.getAttribute('data-src') ||
        el.getAttribute('data-full') ||
        el.getAttribute('data-lazy-src') ||
        el.getAttribute('data-lazy') ||
        el.getAttribute('data-echo') ||
        el.getAttribute('data-url') ||
        el.getAttribute('data-orig') ||
        el.getAttribute('data-zoom-src');

      if (highResAttr) return toAbsolute(highResAttr);

      // 2. Srcset
      const srcset = el.getAttribute('srcset') || el.srcset;
      if (srcset) {
        const parts = srcset.split(',').map((s) => s.trim().split(' '));
        if (parts.length > 0) {
          const candidate = parts[parts.length - 1][0];
          if (candidate) return toAbsolute(candidate);
        }
      }

      // 3. Parent <a> tag with direct image link
      const parentLink = el.closest('a');
      if (parentLink && parentLink.href) {
        const href = parentLink.href.toLowerCase();
        if (href.match(/\.(jpg|jpeg|png|webp|gif|avif)(\?.*)?$/)) {
          return toAbsolute(parentLink.href);
        }
      }

      // 4. Standard src / currentSrc
      const current = el.currentSrc || el.src;
      if (current && !current.startsWith('data:image/gif;base64,R0lGODlhAQABA') && !current.includes('spacer.gif') && !current.includes('blank.gif')) {
        return toAbsolute(current);
      }

      return '';
    }

    // A. Scan <img> elements
    document.querySelectorAll('img').forEach((img) => {
      const src = resolveBestImageSrc(img);
      if (!src || src.startsWith('data:image/svg+xml;base64,PHN2Zy') || mediaCache.has(src)) return;

      const w = img.naturalWidth || img.clientWidth || 300;
      const h = img.naturalHeight || img.clientHeight || 200;
      if (w < 25 && h < 25) return; // Skip tiny icons/spacers

      if (!img.getAttribute('data-nexus-id')) {
        img.setAttribute('data-nexus-id', `nexus-media-${idCounter++}`);
      }
      const elementId = img.getAttribute('data-nexus-id');

      const isGif = src.includes('.gif') || src.toLowerCase().endsWith('.gif');
      const item = {
        id: idCounter,
        src,
        type: isGif ? 'gif' : 'img',
        title: img.alt || img.title || document.title || 'Imagem da Página',
        alt: img.alt || '',
        width: w,
        height: h,
        elementId,
        originTag: 'img',
      };
      mediaCache.set(src, item);
      newItems.push(item);
    });

    // B. Scan <canvas> elements (HTML5 games, WebGL 3D, charts, portfolios, Shadow DOM)
    function collectAllCanvases(rootNode = document) {
      let canvases = Array.from(rootNode.querySelectorAll('canvas'));
      // Pierce Shadow Roots
      rootNode.querySelectorAll('*').forEach((el) => {
        if (el.shadowRoot) {
          try {
            canvases = canvases.concat(collectAllCanvases(el.shadowRoot));
          } catch {}
        }
      });
      // Pierce accessible iframes
      rootNode.querySelectorAll('iframe').forEach((ifr) => {
        try {
          if (ifr.contentDocument) {
            canvases = canvases.concat(collectAllCanvases(ifr.contentDocument));
          }
        } catch {}
      });
      return canvases;
    }

    const allCanvases = collectAllCanvases();
    allCanvases.forEach((cv) => {
      const w = cv.width || cv.clientWidth || 300;
      const h = cv.height || cv.clientHeight || 200;
      if (w < 30 || h < 30) return;

      const captureAttempt = () => {
        try {
          const dataUrl = cv.toDataURL('image/png');
          if (dataUrl && dataUrl.length > 250 && !dataUrl.includes('data:,')) {
            if (mediaCache.has(dataUrl)) return;

            if (!cv.getAttribute('data-nexus-id')) {
              cv.setAttribute('data-nexus-id', `nexus-media-${idCounter++}`);
            }
            const elementId = cv.getAttribute('data-nexus-id');

            const item = {
              id: idCounter,
              src: dataUrl,
              type: 'img',
              title: cv.title || cv.id || `Canvas Capture (${w}×${h})`,
              alt: 'HTML5 Canvas Render',
              width: w,
              height: h,
              elementId,
              originTag: 'canvas',
            };
            mediaCache.set(dataUrl, item);
            newItems.push(item);
            return true;
          }
        } catch {
          // May be WebGL or tainted
        }
        return false;
      };

      if (!captureAttempt()) {
        // Schedule next animation frame capture for WebGL buffers
        requestAnimationFrame(() => {
          try {
            const dataUrl = cv.toDataURL('image/png');
            if (dataUrl && dataUrl.length > 250 && !mediaCache.has(dataUrl)) {
              if (!cv.getAttribute('data-nexus-id')) {
                cv.setAttribute('data-nexus-id', `nexus-media-${idCounter++}`);
              }
              const item = {
                id: idCounter,
                src: dataUrl,
                type: 'img',
                title: cv.title || cv.id || `Canvas Render (${w}×${h})`,
                alt: 'HTML5 WebGL Snapshot',
                width: w,
                height: h,
                elementId: cv.getAttribute('data-nexus-id'),
                originTag: 'canvas',
              };
              mediaCache.set(dataUrl, item);
              postToDock('NEXUS_APPEND_MEDIA', { newItems: [item] });
            }
          } catch {}
        });
      }
    });

    // C. Scan <video> elements & Sources
    document.querySelectorAll('video').forEach((vid) => {
      let src = vid.currentSrc || vid.src || vid.getAttribute('src');
      if (!src) {
        const source = vid.querySelector('source');
        if (source) src = source.src || source.getAttribute('src');
      }
      if (!src) {
        src = vid.getAttribute('data-src') || vid.getAttribute('data-video-src') || vid.getAttribute('data-mp4') || vid.getAttribute('data-url');
      }
      if (!src) src = vid.poster;
      if (!src) return;

      src = toAbsolute(src);
      if (mediaCache.has(src)) return;

      if (!vid.getAttribute('data-nexus-id')) {
        vid.setAttribute('data-nexus-id', `nexus-media-${idCounter++}`);
      }
      const elementId = vid.getAttribute('data-nexus-id');

      const item = {
        id: idCounter,
        src,
        type: 'video',
        title: vid.title || document.title || 'Vídeo Extraído',
        alt: vid.title || '',
        width: vid.videoWidth || vid.clientWidth || 640,
        height: vid.videoHeight || vid.clientHeight || 360,
        elementId,
        originTag: 'video',
      };
      mediaCache.set(src, item);
      newItems.push(item);
    });

    // D. Scan Background Images & Picture tags
    document.querySelectorAll('div, section, a, figure, span').forEach((el) => {
      const bg = window.getComputedStyle(el).backgroundImage;
      if (bg && bg.startsWith('url(') && !bg.includes('none')) {
        const match = bg.match(/url\(["']?([^"']+)["']?\)/);
        if (match && match[1]) {
          const rawSrc = match[1];
          if (!rawSrc || rawSrc.startsWith('data:') || rawSrc.includes('spacer.gif')) return;
          const src = toAbsolute(rawSrc);
          if (mediaCache.has(src)) return;

          const w = el.clientWidth || 400;
          const h = el.clientHeight || 300;
          if (w < 30 || h < 30) return;

          if (!el.getAttribute('data-nexus-id')) {
            el.setAttribute('data-nexus-id', `nexus-media-${idCounter++}`);
          }
          const elementId = el.getAttribute('data-nexus-id');

          const item = {
            id: idCounter,
            src,
            type: src.includes('.gif') ? 'gif' : 'img',
            title: el.title || el.innerText?.slice(0, 30) || 'Background Media',
            alt: el.title || '',
            width: w,
            height: h,
            elementId,
            originTag: 'background',
          };
          mediaCache.set(src, item);
          newItems.push(item);
        }
      }
    });

    // E. Scan Parent <a> tags linking directly to videos
    document.querySelectorAll('a[href]').forEach((link) => {
      const href = link.href.toLowerCase();
      if (href.match(/\.(mp4|webm|mov|m4v)(\?.*)?$/)) {
        const abs = toAbsolute(link.href);
        if (!mediaCache.has(abs)) {
          if (!link.getAttribute('data-nexus-id')) {
            link.setAttribute('data-nexus-id', `nexus-media-${idCounter++}`);
          }
          const item = {
            id: idCounter,
            src: abs,
            type: 'video',
            title: link.title || link.innerText?.slice(0, 40) || 'Vídeo Link',
            alt: link.title || '',
            width: 1280,
            height: 720,
            elementId: link.getAttribute('data-nexus-id'),
            originTag: 'a',
          };
          mediaCache.set(abs, item);
          newItems.push(item);
        }
      }
    });

    // F. Scan Script Tags for Video URLs (.mp4 & .m3u8 configs in players)
    document.querySelectorAll('script:not([src])').forEach((s) => {
      const text = s.textContent;
      if (!text || (!text.includes('.mp4') && !text.includes('.m3u8'))) return;
      const matches = text.match(/https?:\/\/[^"'\s\\]+\.(mp4|webm|m3u8)[^"'\s\\]*/gi);
      if (matches) {
        matches.forEach((videoUrl) => {
          const cleanUrl = toAbsolute(videoUrl.replace(/\\/g, ''));
          if (!mediaCache.has(cleanUrl)) {
            const isHls = cleanUrl.includes('.m3u8');
            const item = {
              id: idCounter++,
              src: cleanUrl,
              type: 'video',
              title: `${isHls ? 'HLS Stream' : 'Vídeo HD'} (${document.title.slice(0, 30) || 'Player Config'})`,
              alt: 'Vídeo Extraído de Script',
              width: 1920,
              height: 1080,
              elementId: '',
              originTag: isHls ? 'hls_stream' : 'script_video',
            };
            mediaCache.set(cleanUrl, item);
            newItems.push(item);
          }
        });
      }
    });

    // Update floating launcher badge count
    const totalCount = mediaCache.size;
    const badgeCounter = document.getElementById('nexus-badge-counter');
    if (badgeCounter) {
      badgeCounter.innerText = String(totalCount);
    }

    try {
      chrome.runtime.sendMessage({ action: 'updateBadge', count: totalCount }).catch(() => {});
    } catch {}

    return newItems;
  }

  // Full scan and sync to React dock
  function fullScanAndSync() {
    scanPageDOM();
    const mediaList = Array.from(mediaCache.values());
    postToDock('NEXUS_SYNC_MEDIA', {
      mediaList,
      pageUrl: window.location.href,
      pageTitle: document.title,
    });
  }

  // MutationObserver for infinite scroll feeds (Scrolller, Instagram, Erome, Pinterest, etc.)
  let mutationTimeout = null;
  const observer = new MutationObserver(() => {
    if (mutationTimeout) clearTimeout(mutationTimeout);
    mutationTimeout = setTimeout(() => {
      const newItems = scanPageDOM();
      if (newItems.length > 0) {
        postToDock('NEXUS_APPEND_MEDIA', { newItems });
      }
    }, 400);
  });
  observer.observe(document.body, { childList: true, subtree: true });

  // 6. Peek / Espiar (Smooth scroll & Neon pulsing radar ring)
  function handlePeek(elementId, src) {
    let target = null;
    if (elementId) {
      target = document.querySelector(`[data-nexus-id="${elementId}"]`);
    }
    if (!target && src) {
      target = document.querySelector(`img[src*="${src}"], video[src*="${src}"]`);
    }

    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });

      const existingRing = document.getElementById('nexus-peek-ring');
      if (existingRing) existingRing.remove();

      const rect = target.getBoundingClientRect();
      const ring = document.createElement('div');
      ring.id = 'nexus-peek-ring';
      ring.style.cssText = `
        position: absolute !important;
        top: ${rect.top + window.scrollY - 6}px !important;
        left: ${rect.left + window.scrollX - 6}px !important;
        width: ${rect.width + 12}px !important;
        height: ${rect.height + 12}px !important;
        border: 3px solid #00d2ff !important;
        border-radius: 12px !important;
        box-shadow: 0 0 35px #00d2ff, inset 0 0 25px rgba(0, 210, 255, 0.4) !important;
        z-index: 2147483642 !important;
        pointer-events: none !important;
        animation: nexusPulse 0.8s infinite alternate ease-in-out !important;
        transition: opacity 0.5s ease !important;
      `;

      if (!document.getElementById('nexus-keyframes')) {
        const style = document.createElement('style');
        style.id = 'nexus-keyframes';
        style.textContent = `
          @keyframes nexusPulse {
            0% { transform: scale(0.98); opacity: 0.85; box-shadow: 0 0 20px #00d2ff; }
            100% { transform: scale(1.02); opacity: 1; box-shadow: 0 0 45px #00d2ff, 0 0 60px rgba(0,210,255,0.6); }
          }
        `;
        document.head.appendChild(style);
      }

      document.body.appendChild(ring);

      setTimeout(() => {
        ring.style.opacity = '0';
        setTimeout(() => ring.remove(), 500);
      }, 3500);
    }
  }

  // 7. Auto-Miner Loop (Continuous smooth scrolling)
  function setMiningState(mining) {
    isMining = mining;
    if (minerTimer) {
      clearInterval(minerTimer);
      minerTimer = null;
    }

    if (isMining) {
      minerTimer = setInterval(() => {
        window.scrollBy({ top: 400, behavior: 'smooth' });
        const newItems = scanPageDOM();
        if (newItems.length > 0) {
          postToDock('NEXUS_APPEND_MEDIA', { newItems });
        }
      }, 1400);
    }

    postToDock('NEXUS_MINER_STATE', { isMining });
  }

  // 8. Sniper Mode Target Overlay
  function setSniperState(active) {
    isSniperMode = active;
    if (!isSniperMode) {
      sniperCard.style.display = 'none';
      document.body.style.cursor = '';
    } else {
      document.body.style.cursor = 'crosshair';
    }
  }

  document.addEventListener('mouseover', (e) => {
    if (!isSniperMode) return;
    const target = e.target.closest('img, video, canvas');
    if (target && !container.contains(target) && !launcher.contains(target)) {
      sniperHoverEl = target;
      const rect = target.getBoundingClientRect();
      const w = target.naturalWidth || target.videoWidth || target.width || target.clientWidth || 300;
      const h = target.naturalHeight || target.videoHeight || target.height || target.clientHeight || 200;

      const resBadge = document.getElementById('nexus-sniper-res');
      if (resBadge) {
        resBadge.innerText = `${w} × ${h} ${w >= 1920 ? '• 4K' : w >= 1280 ? '• HD' : ''}`;
      }

      sniperCard.style.top = `${Math.max(10, rect.top + 8)}px`;
      sniperCard.style.left = `${Math.min(window.innerWidth - 180, rect.right - 140)}px`;
      sniperCard.style.display = 'flex';
    }
  });

  const captureBtn = document.getElementById('nexus-sniper-capture-btn');
  if (captureBtn) {
    captureBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!sniperHoverEl) return;
      const src = sniperHoverEl.currentSrc || sniperHoverEl.src || (sniperHoverEl.toDataURL ? sniperHoverEl.toDataURL() : '');
      if (!src) return;

      const item = {
        id: idCounter++,
        src,
        type: sniperHoverEl.tagName.toLowerCase() === 'video' ? 'video' : 'img',
        title: sniperHoverEl.alt || document.title || 'Sniper Captura',
        alt: sniperHoverEl.alt || '',
        width: sniperHoverEl.naturalWidth || sniperHoverEl.clientWidth || 400,
        height: sniperHoverEl.naturalHeight || sniperHoverEl.clientHeight || 300,
        elementId: sniperHoverEl.getAttribute('data-nexus-id') || '',
        originTag: sniperHoverEl.tagName.toLowerCase(),
      };

      mediaCache.set(src, item);
      postToDock('NEXUS_SNIPER_CAPTURED', { item });

      captureBtn.style.background = '#00ff88';
      captureBtn.innerText = '✓ SALVO!';
      setTimeout(() => {
        captureBtn.style.background = '#00d2ff';
        captureBtn.innerText = '🎯 CAPTURAR';
      }, 1500);
    });
  }

  // 9. Focus Mode (Dimmer)
  function setFocusState(active) {
    isFocusMode = active;
    focusOverlay.style.opacity = isFocusMode ? '1' : '0';
    focusOverlay.style.pointerEvents = isFocusMode ? 'auto' : 'none';
  }

  // 10. Dock Size Presets & Moving
  function applyPresetSize(preset) {
    console.log('[Nexus Logger] Aplicando preset de tamanho:', preset);
    switch (preset) {
      case 'mini':
        setContainerStyles({
          width: '480px',
          height: '580px',
          top: '20px',
          right: '20px',
          left: 'auto',
          bottom: 'auto',
          'border-radius': '16px',
        });
        break;

      case 'standard':
        setContainerStyles({
          width: '640px',
          height: '740px',
          top: '20px',
          right: '20px',
          left: 'auto',
          bottom: 'auto',
          'border-radius': '16px',
        });
        break;

      case 'sidebar':
        setContainerStyles({
          width: '440px',
          height: '100vh',
          top: '0px',
          right: '0px',
          left: 'auto',
          bottom: '0px',
          'border-radius': '0px',
        });
        break;

      case 'fullscreen':
        setContainerStyles({
          width: 'calc(100vw - 40px)',
          height: 'calc(100vh - 40px)',
          top: '20px',
          left: '20px',
          right: 'auto',
          bottom: 'auto',
          'border-radius': '16px',
        });
        break;
    }
  }

  // 11. Move Dock by Header Drag with Smooth Full-Screen Overlay
  let dragOverlay = null;

  function handleDragMove(dx, dy) {
    const rect = container.getBoundingClientRect();
    const newTop = Math.max(0, Math.min(window.innerHeight - 80, rect.top + dy));
    const newLeft = Math.max(0, Math.min(window.innerWidth - 120, rect.left + dx));
    setContainerStyles({
      top: `${newTop}px`,
      left: `${newLeft}px`,
      right: 'auto',
      bottom: 'auto',
    });
  }

  function startDragMode() {
    if (!dragOverlay) {
      dragOverlay = document.createElement('div');
      dragOverlay.id = 'nexus-drag-overlay';
      dragOverlay.style.cssText = `
        position: fixed !important;
        inset: 0 !important;
        z-index: 2147483647 !important;
        cursor: move !important;
        background: transparent !important;
        user-select: none !important;
      `;
      document.body.appendChild(dragOverlay);

      iframe.style.pointerEvents = 'none';

      let lastX = null;
      let lastY = null;

      function onMouseMove(e) {
        if (lastX !== null && lastY !== null) {
          const dx = e.clientX - lastX;
          const dy = e.clientY - lastY;
          handleDragMove(dx, dy);
        }
        lastX = e.clientX;
        lastY = e.clientY;
      }

      function onMouseUp() {
        endDragMode();
      }

      dragOverlay.addEventListener('mousemove', onMouseMove);
      dragOverlay.addEventListener('mouseup', onMouseUp);
      window.addEventListener('mouseup', onMouseUp, { once: true });
    }
  }

  function endDragMode() {
    iframe.style.pointerEvents = 'auto';
    if (dragOverlay && dragOverlay.parentNode) {
      dragOverlay.parentNode.removeChild(dragOverlay);
    }
    dragOverlay = null;
  }

  // 12. Toggle Dock Visibility
  function toggleDock(forceOpen = null) {
    isDockOpen = forceOpen !== null ? forceOpen : !isDockOpen;
    if (isDockOpen) {
      container.style.display = 'flex';
      container.style.opacity = '1';
      container.style.pointerEvents = 'auto';
      launcher.style.display = 'none';
      fullScanAndSync();
    } else {
      container.style.display = 'none';
      launcher.style.display = 'flex';
      setMiningState(false);
      setSniperState(false);
      setFocusState(false);
    }
    postToDock('NEXUS_TOGGLE_DOCK', { isOpen: isDockOpen });
  }

  // 13. Listen to postMessage from React Iframe
  window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || typeof data !== 'object') return;

    switch (data.type) {
      case 'NEXUS_DOCK_MOUNTED':
        fullScanAndSync();
        break;

      case 'NEXUS_SCAN_REQUEST':
        fullScanAndSync();
        break;

      case 'NEXUS_TOGGLE_MINING':
        setMiningState(Boolean(data.isMining));
        break;

      case 'NEXUS_TOGGLE_SNIPER':
        setSniperState(Boolean(data.isSniperMode));
        break;

      case 'NEXUS_TOGGLE_FOCUS':
        setFocusState(Boolean(data.isFocusMode));
        break;

      case 'NEXUS_PEEK_ELEMENT':
        handlePeek(data.elementId, data.src);
        break;

      case 'NEXUS_RESIZE_DOCK':
        if (data.preset) {
          applyPresetSize(data.preset);
        } else if (data.isMaximized !== undefined) {
          applyPresetSize(data.isMaximized ? 'fullscreen' : 'standard');
        }
        break;

      case 'NEXUS_DRAG_START':
        startDragMode();
        break;

      case 'NEXUS_DRAG_END':
        endDragMode();
        break;

      case 'NEXUS_DRAG_MOVE':
        if (typeof data.dx === 'number' && typeof data.dy === 'number') {
          handleDragMove(data.dx, data.dy);
        }
        break;

      case 'NEXUS_CLOSE_DOCK':
        toggleDock(false);
        break;
    }
  });

  // 14. Keyboard shortcut: Alt + X to toggle dock
  window.addEventListener('keydown', (e) => {
    if (e.altKey && (e.key === 'x' || e.key === 'X')) {
      e.preventDefault();
      toggleDock();
    }
  });

  // 15. Listen to Chrome runtime messages (from Popup, Background, HLS sniffer)
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === 'toggleDock') {
      toggleDock();
      sendResponse({ success: true, isOpen: isDockOpen });
    }
    if (msg.action === 'quickScan' || msg.action === 'scanNow') {
      fullScanAndSync();
      sendResponse({ success: true, count: mediaCache.size });
    }
    if (msg.action === 'hls_stream_detected' && msg.url) {
      if (!mediaCache.has(msg.url)) {
        const item = {
          id: idCounter++,
          src: msg.url,
          type: 'video',
          title: `Stream HLS (${new URL(msg.url).pathname.split('/').pop() || 'live'})`,
          alt: 'HLS Live Stream',
          width: 1920,
          height: 1080,
          elementId: '',
          originTag: 'hls_stream',
        };
        mediaCache.set(msg.url, item);
        postToDock('NEXUS_APPEND_MEDIA', { newItems: [item] });
      }
    }
  });

  // Initial scan on injection
  fullScanAndSync();
})();
