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
  let isExtensionPaused = false;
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
      CAPTURAR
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
    if (isExtensionPaused) return [];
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

    // B. Scan <canvas> elements (HTML5 games, WebGL 3D, charts, portfolios)
    function collectAllCanvases(rootNode = document) {
      // Do NOT scan internal canvas on YouTube/streaming players to prevent security errors and freeze
      if (window.location.hostname.includes('youtube.com')) {
        return [];
      }
      let canvases = Array.from(rootNode.querySelectorAll('canvas'));
      return canvases.filter((cv) => {
        const className = (cv.className || '').toString().toLowerCase();
        return !className.includes('ytp') && !className.includes('player') && !className.includes('video');
      });
    }

    const allCanvases = collectAllCanvases();
    allCanvases.forEach((cv) => {
      const w = cv.width || cv.clientWidth || 300;
      const h = cv.height || cv.clientHeight || 200;
      if (w < 30 || h < 30) return;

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
        }
      } catch {
        // Ignored if canvas is tainted by cross-origin content
      }
    });

    // C. Scan <video> elements & Sources (Shielded against MediaSource/MSE collisions)

    // Helper to capture a clean, real video frame snapshot via canvas with black-frame prevention
    function captureVideoFrame(vid) {
      try {
        if (!vid || !vid.videoWidth || !vid.videoHeight || vid.readyState < 2) return '';
        const canvas = document.createElement('canvas');
        const maxW = 540;
        canvas.width = Math.min(vid.videoWidth, maxW);
        canvas.height = Math.round(canvas.width * (vid.videoHeight / vid.videoWidth));
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return '';
        ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);

        // Black frame detection: check pixel luminance across 4 sample points
        try {
          const checkPoints = [
            [Math.floor(canvas.width / 2), Math.floor(canvas.height / 2)],
            [Math.floor(canvas.width / 3), Math.floor(canvas.height / 3)],
            [Math.floor((canvas.width * 2) / 3), Math.floor((canvas.height * 2) / 3)],
            [Math.floor(canvas.width / 4), Math.floor((canvas.height * 3) / 4)],
          ];
          let totalBrightness = 0;
          for (const [x, y] of checkPoints) {
            const pixel = ctx.getImageData(x, y, 1, 1).data;
            totalBrightness += pixel[0] + pixel[1] + pixel[2];
          }
          // If all sample points are pitch black (brightness sum < 20), video hasn't rendered a frame yet
          if (totalBrightness < 20) {
            return '';
          }
        } catch {}

        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        return (dataUrl && dataUrl.length > 250 && !dataUrl.includes('data:,')) ? dataUrl : '';
      } catch {
        return '';
      }
    }

    // Helper to extract post permalink and sibling poster from social media cards (Twitter/X, Instagram, TikTok, etc.)
    function resolveVideoCardInfo(vid) {
      const card = vid.closest('article, [role="article"], div[data-testid="tweet"], div[data-testid="videoComponent"], div[data-e2e], div[class*="Post"], div[class*="reel"], ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-reel-item-renderer');
      let postUrl = '';
      let posterImg = '';

      if (card) {
        // Direct permalink to post/reel/video
        const postLink = card.querySelector('a[href*="/status/"], a[href*="/p/"], a[href*="/reel/"], a[href*="/video/"], a[href*="watch?v="], a[href*="/shorts/"]');
        if (postLink && postLink.href) {
          postUrl = toAbsolute(postLink.href);
        }

        // High-res preview image in the card (Twitter pbs.twimg, Instagram/TikTok preloaded posters)
        const candidateImg = card.querySelector('img[src*="pbs.twimg.com"], img[src*="twimg.com"], img[src*="cdninstagram"], img[src*="fbcdn"], img[src*="tiktok"], img[src*="ytimg"]');
        if (candidateImg && candidateImg.src && !candidateImg.src.startsWith('data:')) {
          posterImg = toAbsolute(candidateImg.src);
        }
      }

      // Also check video element's native poster attribute directly
      if (!posterImg) {
        const directPoster = vid.getAttribute('poster') || vid.poster;
        if (directPoster && !directPoster.startsWith('blob:') && !directPoster.startsWith('data:')) {
          posterImg = toAbsolute(directPoster);
        }
      }

      return { postUrl, posterImg };
    }

    // C. Scan <video> elements & YouTube Cards
    const isYouTube = window.location.hostname.includes('youtube.com');
    const currentScrollY = Math.round(window.scrollY || document.documentElement.scrollTop || 0);

    if (isYouTube) {
      // 1. YouTube Active Player Video
      try {
        const urlObj = new URL(window.location.href);
        let videoId = urlObj.searchParams.get('v');
        if (!videoId && urlObj.pathname.startsWith('/shorts/')) {
          videoId = urlObj.pathname.split('/shorts/')[1]?.split('/')[0]?.split('?')[0];
        }

        if (videoId) {
          // Standard high-quality YouTube thumbnail (hqdefault is 100% guaranteed to exist)
          const ytThumb = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
          const ytWatchUrl = `https://www.youtube.com/watch?v=${videoId}`;
          const cleanTitle = document.title.replace(/ - YouTube$/, '').trim() || 'Vídeo YouTube HD';

          if (!mediaCache.has(ytThumb)) {
            const ytItem = {
              id: idCounter++,
              src: ytThumb,
              thumbSrc: ytThumb,
              videoUrl: ytWatchUrl,
              postUrl: ytWatchUrl,
              type: 'video',
              title: cleanTitle,
              alt: cleanTitle,
              width: 1280,
              height: 720,
              elementId: 'ytd-player',
              scrollOffset: currentScrollY,
              originTag: 'youtube_video',
              isProtectedStream: true,
            };
            mediaCache.set(ytThumb, ytItem);
            newItems.push(ytItem);
          }
        }
      } catch {}

      // 2. YouTube Feed & Recommended Cards
      document.querySelectorAll('ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-reel-item-renderer').forEach((card) => {
        const link = card.querySelector('a#thumbnail, a[href*="/watch"], a[href*="/shorts/"]');
        if (!link || !link.href) return;

        let vId = null;
        try {
          const u = new URL(link.href, window.location.href);
          vId = u.searchParams.get('v');
          if (!vId && u.pathname.startsWith('/shorts/')) {
            vId = u.pathname.split('/shorts/')[1]?.split('/')[0]?.split('?')[0];
          }
        } catch {}

        if (vId) {
          const thumb = `https://i.ytimg.com/vi/${vId}/hqdefault.jpg`;
          if (mediaCache.has(thumb)) return;

          const titleEl = card.querySelector('#video-title, #title, .ytd-video-meta-block');
          const titleText = titleEl?.innerText?.trim() || titleEl?.title || 'Vídeo YouTube';

          if (!card.getAttribute('data-nexus-id')) {
            card.setAttribute('data-nexus-id', `nexus-media-${idCounter++}`);
          }
          const elementId = card.getAttribute('data-nexus-id');

          const cardItem = {
            id: idCounter,
            src: thumb,
            thumbSrc: thumb,
            videoUrl: `https://www.youtube.com/watch?v=${vId}`,
            postUrl: `https://www.youtube.com/watch?v=${vId}`,
            type: 'video',
            title: titleText,
            alt: titleText,
            width: 480,
            height: 360,
            elementId,
            scrollOffset: currentScrollY,
            originTag: 'youtube_video',
            isProtectedStream: true,
          };
          mediaCache.set(thumb, cardItem);
          newItems.push(cardItem);
        }
      });
    } else {
      // Non-YouTube video scanning (Twitter/X, Instagram, TikTok, Facebook, general web)
      document.querySelectorAll('video').forEach((vid) => {
        let rawSrc = vid.currentSrc || vid.src || vid.getAttribute('src');
        if (!rawSrc) {
          const source = vid.querySelector('source');
          if (source) rawSrc = source.src || source.getAttribute('src');
        }
        if (!rawSrc) {
          rawSrc = vid.getAttribute('data-src') || vid.getAttribute('data-video-src') || vid.getAttribute('data-mp4') || vid.getAttribute('data-url');
        }

        const isBlob = Boolean(rawSrc && rawSrc.startsWith('blob:'));
        const cardInfo = resolveVideoCardInfo(vid);

        // Assign stable DOM ID if not present
        if (!vid.getAttribute('data-nexus-id')) {
          vid.setAttribute('data-nexus-id', `nexus-video-${idCounter++}`);
        }
        const elementId = vid.getAttribute('data-nexus-id');

        // Canonical, stable deduplication key (NEVER use mutable base64 frame string!)
        const dedupKey = 
          (cardInfo.postUrl ? `post:${cardInfo.postUrl}` : '') ||
          (rawSrc && !isBlob ? `src:${rawSrc}` : '') ||
          (vid.poster && !vid.poster.startsWith('blob:') ? `poster:${vid.poster}` : '') ||
          `el:${elementId}`;

        // Resolve best thumbnail
        let thumbUrl = '';
        if (vid.poster && !vid.poster.startsWith('blob:') && !vid.poster.startsWith('data:')) {
          thumbUrl = toAbsolute(vid.poster);
        }
        if (!thumbUrl && cardInfo.posterImg) {
          thumbUrl = cardInfo.posterImg;
        }
        if (!thumbUrl) {
          thumbUrl = captureVideoFrame(vid);
        }

        // If this video was already scanned, update its thumbnail if it was previously black/empty, but NEVER duplicate
        if (mediaCache.has(dedupKey)) {
          const existing = mediaCache.get(dedupKey);
          if (thumbUrl && (!existing.thumbSrc || existing.thumbSrc.length < 50)) {
            existing.thumbSrc = thumbUrl;
            if (!existing.src || existing.src.startsWith('data:')) {
              existing.src = thumbUrl;
            }
            postToDock('NEXUS_UPDATE_MEDIA_THUMB', { id: existing.id, src: thumbUrl });
          }
          return; // Skip duplicate video!
        }

        // Determine playback source: use direct HTTP link if valid video file, else fallback to poster
        const hasDirectHttp = Boolean(rawSrc && !isBlob && rawSrc.startsWith('http'));
        const finalSrc = hasDirectHttp ? toAbsolute(rawSrc) : (thumbUrl || '');
        if (!finalSrc && !thumbUrl) return;

        const isProtected = isBlob || !hasDirectHttp || !rawSrc.match(/\.(mp4|webm|mov|m4v)(\?.*)?$/i);
        const postPermalink = cardInfo.postUrl || (hasDirectHttp ? finalSrc : window.location.href);

        const item = {
          id: idCounter++,
          src: finalSrc,
          thumbSrc: thumbUrl || finalSrc,
          videoUrl: hasDirectHttp ? finalSrc : postPermalink,
          postUrl: postPermalink,
          type: 'video',
          title: vid.title || (cardInfo.postUrl ? `Vídeo de ${new URL(cardInfo.postUrl).hostname}` : document.title) || 'Vídeo Extraído',
          alt: vid.title || 'Vídeo',
          width: vid.videoWidth || vid.clientWidth || 640,
          height: vid.videoHeight || vid.clientHeight || 360,
          elementId,
          scrollOffset: currentScrollY,
          originTag: isProtected ? 'social_protected_video' : 'video',
          isProtectedStream: isProtected,
        };

        // If thumbnail is still buffering, attach a one-time hook to update the existing item's thumb
        if (!thumbUrl && (vid.readyState < 2 || vid.paused)) {
          const onReadyCapture = () => {
            const captured = captureVideoFrame(vid);
            if (captured) {
              item.src = hasDirectHttp ? item.src : captured;
              item.thumbSrc = captured;
              postToDock('NEXUS_UPDATE_MEDIA_THUMB', { id: item.id, src: captured });
            }
          };
          vid.addEventListener('loadeddata', onReadyCapture, { once: true });
          vid.addEventListener('play', onReadyCapture, { once: true });
        }

        mediaCache.set(dedupKey, item);
        newItems.push(item);
      });
    }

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

    // Report newly discovered items to background for Multitab Global Feed
    if (newItems.length > 0) {
      try {
        chrome.runtime.sendMessage({
          action: 'REPORT_MEDIA_ITEMS',
          items: newItems,
          pageUrl: window.location.href,
          pageTitle: document.title,
        }).catch(() => {});
      } catch {}
    }

    return newItems;
  }

  // Full scan and sync to React dock
  function fullScanAndSync() {
    if (isExtensionPaused) return;
    scanPageDOM();
    const mediaList = Array.from(mediaCache.values());
    postToDock('NEXUS_SYNC_MEDIA', {
      mediaList,
      pageUrl: window.location.href,
      pageTitle: document.title,
    });

    if (mediaList.length > 0) {
      try {
        chrome.runtime.sendMessage({
          action: 'REPORT_MEDIA_ITEMS',
          items: mediaList,
          pageUrl: window.location.href,
          pageTitle: document.title,
        }).catch(() => {});
      } catch {}
    }
  }

  // MutationObserver for infinite scroll feeds (Scrolller, Instagram, Erome, Pinterest, etc.)
  let mutationTimeout = null;
  const observer = new MutationObserver(() => {
    if (isExtensionPaused) return;
    if (mutationTimeout) clearTimeout(mutationTimeout);
    mutationTimeout = setTimeout(() => {
      const newItems = scanPageDOM();
      if (newItems.length > 0) {
        postToDock('NEXUS_APPEND_MEDIA', { newItems });
      }
    }, 400);
  });
  observer.observe(document.body, { childList: true, subtree: true });

  // Master Pause / Sleep Mode for 0% CPU/RAM consumption
  function setExtensionPauseState(paused) {
    isExtensionPaused = Boolean(paused);
    if (isExtensionPaused) {
      if (mutationTimeout) clearTimeout(mutationTimeout);
      observer.disconnect();
      if (isMining) setMiningState(false);
      if (isSniperMode) setSniperState(false);
      console.log('[Nexus Extractor] Extensão pausada: monitoramento e observers suspensos (0% CPU).');
    } else {
      observer.observe(document.body, { childList: true, subtree: true });
      fullScanAndSync();
      console.log('[Nexus Extractor] Extensão retomada: monitoramento ativo.');
    }
    try {
      chrome.runtime.sendMessage({ action: 'SET_GLOBAL_PAUSE', isPaused: isExtensionPaused }).catch(() => {});
    } catch {}
    postToDock('NEXUS_EXTENSION_PAUSE_STATE', { isExtensionPaused });
  }

  // 6. Robust Peek / Espiar with Deep Scroll Virtualization Recovery & Frame-by-Frame Tracking Beacon
  function handlePeek(elementId, src, scrollOffset) {
    // Auto-pause Auto-Miner if running so the page stops scrolling down while inspecting!
    if (isMining) {
      setMiningState(false);
      postToDock('NEXUS_MINER_STATE', { isMining: false, isPausedForPeek: true });
    }

    function locateTarget() {
      let target = elementId ? document.querySelector(`[data-nexus-id="${elementId}"]`) : null;
      if (!target && src) {
        target = document.querySelector(`img[src*="${src}"], video[src*="${src}"]`);
      }
      return target;
    }

    let target = locateTarget();

    // If target was unmounted from DOM due to deep virtual scrolling, scroll to recorded position first!
    if (!target && typeof scrollOffset === 'number' && scrollOffset > 0) {
      window.scrollTo({ top: scrollOffset, behavior: 'smooth' });
      // Also scroll major internal containers if present
      document.querySelectorAll('ytd-app, #content, main, [role="main"]').forEach((el) => {
        if (el.scrollHeight > el.clientHeight) {
          el.scrollTo({ top: scrollOffset, behavior: 'smooth' });
        }
      });

      // Wait 350ms for virtual scroll engine to remount items at that position
      setTimeout(() => {
        target = locateTarget();
        if (target) {
          highlightAndTrackTarget(target);
        }
      }, 380);
      return;
    }

    if (target) {
      highlightAndTrackTarget(target);
    }
  }

  function highlightAndTrackTarget(target) {
    // 1. Smooth scroll to center of viewport
    target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });

    // 2. Direct outline on the element itself so it never loses reference
    const origOutline = target.style.outline;
    const origShadow = target.style.boxShadow;
    const origZIndex = target.style.zIndex;

    target.style.outline = '4px solid #00d2ff';
    target.style.outlineOffset = '4px';
    target.style.boxShadow = '0 0 35px #00d2ff, 0 0 70px rgba(0, 210, 255, 0.7)';
    target.style.transition = 'outline 0.3s ease, box-shadow 0.3s ease';

    // 3. Dynamic Frame-by-Frame Tracking Beacon HUD
    let existingBeacon = document.getElementById('nexus-peek-beacon');
    if (existingBeacon) existingBeacon.remove();

    const beacon = document.createElement('div');
    beacon.id = 'nexus-peek-beacon';
    beacon.innerHTML = `
      <div style="position:absolute; top:-36px; left:50%; transform:translateX(-50%); background:linear-gradient(135deg,#00d2ff,#0077ff); color:#000; font-weight:800; font-size:11px; font-family:sans-serif; padding:5px 12px; border-radius:8px; box-shadow:0 4px 20px rgba(0,210,255,0.7); white-space:nowrap; display:flex; align-items:center; gap:6px; letter-spacing:0.5px;">
        <span style="font-size:13px;">📍</span>
        <span>MÍDIA LOCALIZADA</span>
      </div>
    `;
    beacon.style.cssText = `
      position: fixed !important;
      z-index: 2147483646 !important;
      pointer-events: none !important;
      border: 3px solid #00d2ff !important;
      border-radius: 14px !important;
      box-shadow: 0 0 45px #00d2ff, inset 0 0 30px rgba(0, 210, 255, 0.4) !important;
      transition: none !important;
    `;
    document.body.appendChild(beacon);

    let frameCount = 0;
    const totalFrames = 180; // ~3 seconds at 60fps

    function trackLoop() {
      if (!beacon || !document.body.contains(beacon) || frameCount++ > totalFrames) {
        if (beacon) {
          beacon.style.transition = 'opacity 0.4s ease';
          beacon.style.opacity = '0';
          setTimeout(() => beacon.remove(), 400);
        }
        target.style.outline = origOutline;
        target.style.boxShadow = origShadow;
        target.style.zIndex = origZIndex;
        return;
      }

      // getBoundingClientRect gives exact viewport coordinates on every single frame as scroll animates!
      const r = target.getBoundingClientRect();
      beacon.style.top = (r.top - 6) + 'px';
      beacon.style.left = (r.left - 6) + 'px';
      beacon.style.width = (r.width + 12) + 'px';
      beacon.style.height = (r.height + 12) + 'px';

      requestAnimationFrame(trackLoop);
    }

    requestAnimationFrame(trackLoop);
  }

  // 6b. Picture-in-Picture & Synchronized Video Player
  function triggerPiP(elementId) {
    let target = elementId ? document.querySelector(`[data-nexus-id="${elementId}"]`) : null;
    if (!target) {
      target = document.querySelector('video');
    }
    if (target && target.tagName.toLowerCase() === 'video') {
      if (document.pictureInPictureElement) {
        document.exitPictureInPicture().catch(() => {});
      } else if (target.requestPictureInPicture) {
        target.requestPictureInPicture().catch((err) => {
          console.warn('[Nexus Extractor] PiP request warning:', err);
          handlePeek(elementId);
        });
      }
    } else if (target) {
      handlePeek(elementId);
    }
  }

  function syncPlayVideo(elementId) {
    let target = elementId ? document.querySelector(`[data-nexus-id="${elementId}"]`) : null;
    if (!target) {
      target = document.querySelector('video');
    }
    if (target) {
      handlePeek(elementId);
      if (target.tagName.toLowerCase() === 'video') {
        target.muted = false;
        const playPromise = target.play();
        if (playPromise !== undefined) {
          playPromise.catch(() => {
            target.muted = true;
            target.play().catch(() => {});
          });
        }
      }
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
      captureBtn.innerText = 'SALVO';
      setTimeout(() => {
        captureBtn.style.background = '#00d2ff';
        captureBtn.innerText = 'CAPTURAR';
      }, 1500);
    });
  }

  // 9. Knowledge & Quote Text Selection Listener
  document.addEventListener('mouseup', () => {
    if (isExtensionPaused) return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) return;
    const selectedText = selection.toString().trim();
    if (selectedText.length >= 10 && selectedText.length <= 1000) {
      postToDock('NEXUS_SELECTED_TEXT', {
        text: selectedText,
        pageUrl: window.location.href,
        pageTitle: document.title,
      });
    }
  });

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

      case 'NEXUS_TOGGLE_EXTENSION_PAUSE':
        setExtensionPauseState(data.isPaused);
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
        handlePeek(data.elementId, data.src, data.scrollOffset);
        break;

      case 'NEXUS_TRIGGER_PIP':
        triggerPiP(data.elementId);
        break;

      case 'NEXUS_SYNC_PLAY':
        syncPlayVideo(data.elementId);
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

      case 'NEXUS_GET_GLOBAL_FEED':
        try {
          chrome.runtime.sendMessage({ action: 'GET_GLOBAL_FEED' }, (res) => {
            if (res && Array.isArray(res.globalList)) {
              postToDock('NEXUS_GLOBAL_FEED_UPDATE', {
                globalList: res.globalList,
                totalGlobalCount: res.totalGlobalCount,
              });
            }
          });
        } catch {}
        break;

      case 'NEXUS_CLEAR_GLOBAL_FEED':
        try {
          chrome.runtime.sendMessage({ action: 'CLEAR_GLOBAL_FEED' });
        } catch {}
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

  // 15. Listen to Chrome runtime messages (from Popup, Background, Multitab Feed, Video/HLS sniffer)
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === 'toggleDock') {
      toggleDock();
      sendResponse({ success: true, isOpen: isDockOpen });
    }
    if (msg.action === 'quickScan' || msg.action === 'scanNow') {
      fullScanAndSync();
      sendResponse({ success: true, count: mediaCache.size });
    }
    if (msg.action === 'GLOBAL_FEED_UPDATED' && Array.isArray(msg.globalList)) {
      postToDock('NEXUS_GLOBAL_FEED_UPDATE', {
        globalList: msg.globalList,
        totalGlobalCount: msg.totalGlobalCount,
      });
    }
    if ((msg.action === 'hls_stream_detected' || msg.action === 'video_stream_detected') && msg.url) {
      const u = msg.url.toLowerCase();
      // Strictly ignore fragmented segments and audio chunks
      if (
        u.includes('.ts') || 
        u.includes('.m4s') || 
        u.includes('.m4a') || 
        u.includes('.aac') || 
        u.includes('chunk=') || 
        u.includes('frag=') || 
        u.includes('range=') ||
        u.includes('bytes=')
      ) {
        return;
      }

      // Check if we can associate this stream to an existing video that lacked a direct source
      let associated = false;
      for (const existingItem of mediaCache.values()) {
        if (existingItem.type === 'video' && existingItem.isProtectedStream && (!existingItem.videoUrl || !existingItem.videoUrl.startsWith('http') || existingItem.videoUrl === existingItem.postUrl)) {
          existingItem.videoUrl = msg.url;
          existingItem.src = msg.url;
          existingItem.isProtectedStream = false;
          postToDock('NEXUS_UPDATE_MEDIA_THUMB', { id: existingItem.id, src: existingItem.thumbSrc || msg.url });
          associated = true;
          break;
        }
      }

      if (!associated && !mediaCache.has(`stream:${msg.url}`)) {
        const isHls = msg.type === 'hls' || msg.url.includes('.m3u8');
        const item = {
          id: idCounter++,
          src: msg.url,
          thumbSrc: '',
          videoUrl: msg.url,
          postUrl: window.location.href,
          type: 'video',
          title: isHls
            ? `Stream HLS (${new URL(msg.url).pathname.split('/').pop() || 'live'})`
            : `Vídeo da Rede (${new URL(msg.url).pathname.split('/').pop() || 'stream'})`,
          alt: 'Fluxo de Vídeo Detectado na Rede',
          width: 1280,
          height: 720,
          elementId: '',
          originTag: isHls ? 'hls_stream' : 'network_video',
          isProtectedStream: false,
        };
        mediaCache.set(`stream:${msg.url}`, item);
        postToDock('NEXUS_APPEND_MEDIA', { newItems: [item] });
      }
    }
  });

  // 16. SPA Navigation Listeners (YouTube, Instagram, TikTok transitions)
  window.addEventListener('yt-navigate-finish', () => {
    setTimeout(fullScanAndSync, 500);
  });
  window.addEventListener('popstate', () => {
    setTimeout(fullScanAndSync, 500);
  });

  // Initial scan on injection
  fullScanAndSync();
})();
