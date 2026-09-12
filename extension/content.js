/**
 * Nexus Extractor Pro — Content Script v7.5 (Enhanced Extraction, Resizing & Dragging)
 * Full support for Canvas, Videos, HLS Streams, SPAs, Lazy Images, and Host-level Free Resizing
 */
(function () {
  if (window.__NEXUS_EXTRACTOR_CONTENT_LOADED__) {
    return;
  }
  window.__NEXUS_EXTRACTOR_CONTENT_LOADED__ = true;

  // Clean up any legacy panels or floating badges from earlier versions
  ['gal-pro-panel', 'gal-pro-lightbox', 'gal-pro-focus', 'nexus-extractor-container', 'nexus-floating-badge', 'nexus-sniper-card', 'nexus-focus-overlay', 'nexus-universal-video-hud'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.remove();
  });
  document.querySelectorAll('.nexus-universal-video-hud, #nexus-floating-badge').forEach((el) => el.remove());

  let isDockOpen = false;
  let isMining = false;
  let isSniperMode = false;
  let isFocusMode = false;
  let isExtensionPaused = false;
  let isExtensionDisabled = false;
  let isAutoLoadEnabled = false;
  let isInitialized = false;
  let minerTimer = null;
  let mediaCache = new Map(); // url -> MediaItem
  let idCounter = 0;
  let sniperHoverEl = null;

  // 1. Focus Mode Backdrop Overlay (Created lazily)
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

  // 2. Floating Container for React Dock (Hidden by default, opened on demand)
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
    display: none !important;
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

  // Manual Drag-to-Resize on Corner Grips (Smooth 60FPS)
  function initResize(e, direction) {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const startRect = container.getBoundingClientRect();

    setContainerStyles({
      transition: 'none',
      'will-change': 'width, height, top, left',
    });

    // Disable iframe pointer-events so mouse doesn't get trapped
    iframe.style.pointerEvents = 'none';

    let animId = null;

    function onMouseMove(moveEvent) {
      if (animId) cancelAnimationFrame(animId);
      animId = requestAnimationFrame(() => {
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
      });
    }

    function onMouseUp() {
      if (animId) cancelAnimationFrame(animId);
      iframe.style.pointerEvents = 'auto';
      container.style.removeProperty('will-change');
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    }

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }

  resizeGrip.addEventListener('mousedown', (e) => initResize(e, 'se'));
  resizeGripLeft.addEventListener('mousedown', (e) => initResize(e, 'sw'));

  // 3. Sniper Mode Hover Target & Reticle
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

  // Lazy Initializer: Only prepares elements; NEVER injects container unless user opens dock
  function ensureInitialized() {
    if (isExtensionDisabled) return;
    if (isInitialized) return;
    isInitialized = true;

    if (!iframe.src) {
      iframe.src = chrome.runtime.getURL('dock.html');
    }
    if (!document.getElementById('nexus-focus-overlay')) {
      document.body.appendChild(focusOverlay);
    }
    if (!document.getElementById('nexus-sniper-card')) {
      document.body.appendChild(sniperCard);
    }
    if (!isExtensionPaused && !isExtensionDisabled) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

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
    if (isExtensionPaused || isExtensionDisabled) return [];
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

    // Helper to extract rich contextual metadata surrounding any media element in the DOM
    function resolveElementContext(el) {
      if (!el) return null;
      try {
        const alt = el.alt || el.getAttribute('alt') || '';
        const title = el.title || el.getAttribute('title') || '';

        // 1. Check if inside a <figure>
        const figure = el.closest('figure');
        const figcaption = figure ? figure.querySelector('figcaption')?.innerText?.trim() : '';

        // 2. Check for surrounding headings
        let headingText = '';
        let sibling = el.previousElementSibling || el.parentElement?.previousElementSibling;
        let depth = 0;
        while (sibling && depth < 4) {
          if (/^H[1-4]$/i.test(sibling.tagName)) {
            headingText = sibling.innerText?.trim();
            break;
          }
          sibling = sibling.previousElementSibling;
          depth++;
        }

        // 3. Social / Card container
        const card = el.closest('article, [role="article"], div[data-testid*="tweet"], div[data-testid*="post"], div[class*="Post"], div[class*="entry"], div[class*="card"]');
        let author = null;
        let caption = figcaption || '';
        let publishedAt = null;
        let postUrl = '';

        if (card) {
          // Author
          const authorEl = card.querySelector('[data-testid="User-Name"], [rel="author"], a[class*="author"], span[class*="author"], [class*="user"], [class*="username"]');
          if (authorEl) {
            const lines = (authorEl.innerText || '').split('\n').map((s) => s.trim()).filter(Boolean);
            const name = lines[0] || 'Autor';
            const handle = lines.find((l) => l.startsWith('@')) || '';
            const avatarImg = card.querySelector('img[alt*="avatar"], img[class*="avatar"], img[src*="profile_images"]');
            author = {
              name,
              handle,
              avatar: avatarImg ? avatarImg.src : '',
            };
          }

          // Timestamp
          const timeEl = card.querySelector('time[datetime], [class*="time"], [class*="date"]');
          if (timeEl) {
            publishedAt = {
              raw: timeEl.innerText?.trim() || '',
              isoDate: timeEl.getAttribute('datetime') || '',
            };
          }

          // Caption / Post Body
          if (!caption) {
            const textEl = card.querySelector('[data-testid="tweetText"], [class*="caption"], [class*="content"], [class*="post-body"], p');
            if (textEl) {
              caption = textEl.innerText?.trim() || '';
            }
          }

          // Post Permalink
          const postLink = card.querySelector('a[href*="/status/"], a[href*="/p/"], a[href*="/reel/"], a[href*="/comments/"]');
          if (postLink && postLink.href) {
            postUrl = toAbsolute(postLink.href);
          }
        }

        // 4. Check if image is an attachment inside a comment/reply
        const commentContainer = el.closest('div[data-testid*="comment"], div[class*="comment"], li[class*="comment"], div[class*="reply"]');
        const isCommentAttachment = Boolean(commentContainer);
        let parentCommentText = '';
        if (isCommentAttachment) {
          const commentP = commentContainer.querySelector('p, [class*="text"], [class*="body"]');
          parentCommentText = commentP?.innerText?.trim() || '';
        }

        // 5. Sample comments on the page/post
        const commentsSample = [];
        const commentNodes = (card || document).querySelectorAll('div[data-testid*="comment"], div[class*="comment"], li[class*="comment"]');
        for (let i = 0; i < Math.min(commentNodes.length, 3); i++) {
          const cNode = commentNodes[i];
          const cAuthor = cNode.querySelector('[class*="author"], [class*="user"]')?.innerText?.trim() || 'Usuário';
          const cText = cNode.querySelector('p, [class*="text"], [class*="body"]')?.innerText?.trim() || '';
          if (cText && cText.length > 3) {
            commentsSample.push({
              id: `comment-${i}`,
              author: cAuthor,
              text: cText.slice(0, 140),
            });
          }
        }

        return {
          author,
          caption: caption || headingText || alt || title,
          publishedAt,
          nearbyHeadings: headingText ? [headingText] : [],
          commentsCount: commentNodes.length,
          commentsSample,
          isCommentAttachment,
          parentCommentText,
          parentPostUrl: postUrl,
        };
      } catch {
        return null;
      }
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

      const context = resolveElementContext(img);
      const isGif = src.includes('.gif') || src.toLowerCase().endsWith('.gif');
      const item = {
        id: idCounter,
        src,
        type: isGif ? 'gif' : 'img',
        title: context?.caption || img.alt || img.title || document.title || 'Imagem da Página',
        alt: img.alt || '',
        width: w,
        height: h,
        elementId,
        originTag: 'img',
        postUrl: context?.parentPostUrl || '',
        sourceDomain: window.location.hostname,
        sourceUrl: window.location.href,
        sourceTitle: document.title,
        contextualData: context,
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
        attachUniversalVideoHUD(vid);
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

    // Report badge count if extension is active
    const totalCount = mediaCache.size;
    if (!isExtensionDisabled && !isExtensionPaused) {
      try {
        chrome.runtime.sendMessage({ action: 'updateBadge', count: totalCount }).catch(() => {});
      } catch {}
    }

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
    if (isExtensionPaused || isExtensionDisabled) return;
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

  // MutationObserver for infinite scroll feeds (Scrolller, Instagram, Erome,   // 5. MutationObserver with intelligent debounce for SPAs
  let mutationTimeout = null;
  const observer = new MutationObserver(() => {
    if (isExtensionPaused || isExtensionDisabled) return;
    if (mutationTimeout) clearTimeout(mutationTimeout);
    mutationTimeout = setTimeout(() => {
      const newItems = scanPageDOM();
      if (newItems.length > 0) {
        postToDock('NEXUS_APPEND_MEDIA', { newItems });
      }
    }, 400);
  });

  // Master Pause / Sleep Mode for 0% CPU/RAM consumption
  function setExtensionPauseState(paused) {
    isExtensionPaused = Boolean(paused);
    if (isExtensionPaused || isExtensionDisabled) {
      if (mutationTimeout) clearTimeout(mutationTimeout);
      observer.disconnect();
      if (isMining) setMiningState(false);
      if (isSniperMode) setSniperState(false);
      if (isFocusMode) setFocusState(false);
      isDockOpen = false;
      if (container) {
        setContainerStyles({ display: 'none' });
        if (container.parentNode) {
          container.parentNode.removeChild(container);
        }
      }
      if (activeVideoHud) {
        activeVideoHud.remove();
        activeVideoHud = null;
      }
      ['nexus-extractor-container', 'nexus-focus-overlay', 'nexus-sniper-card', 'nexus-floating-badge', 'gal-pro-panel', 'nexus-universal-video-hud'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.remove();
      });
      document.querySelectorAll('.nexus-universal-video-hud, #nexus-floating-badge').forEach((el) => el.remove());
      console.log('[Nexus Extractor] Extensão pausada/desativada: dock purgada do DOM (0% CPU/RAM).');
    } else {
      if (isInitialized) {
        observer.observe(document.body, { childList: true, subtree: true });
        fullScanAndSync();
      }
      console.log('[Nexus Extractor] Extensão ativa.');
    }
    try {
      chrome.runtime.sendMessage({ action: 'SET_GLOBAL_PAUSE', isPaused: isExtensionPaused || isExtensionDisabled }).catch(() => {});
    } catch {}
    postToDock('NEXUS_EXTENSION_PAUSE_STATE', { isExtensionPaused: isExtensionPaused || isExtensionDisabled });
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
    if (isExtensionDisabled || isExtensionPaused || !isSniperMode) return;
    const target = e.target.closest('img, video, canvas');
    if (target && !container.contains(target)) {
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
    if (isExtensionPaused || isExtensionDisabled) return;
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

  // 9. Universal Video HUD Controller (Language Reactor Tech for YouTube, Reddit, Social & Web Videos)
  let activeVideoHud = null;
  const videoAudioContextMap = new WeakMap();

  function attachUniversalVideoHUD(vid) {
    if (isExtensionDisabled || isExtensionPaused) return;
    if (vid.getAttribute('data-nexus-hud-attached')) return;
    vid.setAttribute('data-nexus-hud-attached', 'true');

    vid.addEventListener('mouseenter', () => {
      if (isExtensionDisabled || isExtensionPaused) return;
      if (activeVideoHud && activeVideoHud.dataset.targetId === vid.getAttribute('data-nexus-id')) return;
      showVideoHUD(vid);
    });
  }

  function showVideoHUD(vid) {
    if (isExtensionDisabled || isExtensionPaused) return;
    if (activeVideoHud) {
      activeVideoHud.remove();
      activeVideoHud = null;
    }

    const rect = vid.getBoundingClientRect();
    if (rect.width < 180 || rect.height < 120) return;

    const hud = document.createElement('div');
    hud.className = 'nexus-universal-video-hud';
    hud.dataset.targetId = vid.getAttribute('data-nexus-id') || '';
    hud.style.cssText = `
      position: fixed !important;
      top: ${Math.max(10, rect.top + 10)}px !important;
      left: ${Math.max(10, rect.left + 10)}px !important;
      z-index: 2147483640 !important;
      display: flex !important;
      align-items: center !important;
      gap: 5px !important;
      padding: 4px 8px !important;
      background: rgba(10, 12, 16, 0.92) !important;
      border: 1px solid rgba(0, 210, 255, 0.4) !important;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.8), 0 0 15px rgba(0, 210, 255, 0.2) !important;
      border-radius: 10px !important;
      backdrop-filter: blur(12px) !important;
      -webkit-backdrop-filter: blur(12px) !important;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
      font-size: 11px !important;
      color: #fff !important;
      pointer-events: auto !important;
      user-select: none !important;
      opacity: 0.96 !important;
      transition: opacity 0.2s ease !important;
    `;

    hud.innerHTML = `
      <span style="font-weight:800; color:#00d2ff; font-size:10px; margin-right:2px; font-family:monospace;">✦ VIDEO</span>
      <button id="nx-step-back" style="background:#1e2330; color:#cbd5e1; border:1px solid #334155; border-radius:6px; padding:2px 6px; cursor:pointer; font-size:10px; font-weight:700;" title="Recuar 1 Frame Exato">◀ 1f</button>
      <button id="nx-step-fwd" style="background:#1e2330; color:#cbd5e1; border:1px solid #334155; border-radius:6px; padding:2px 6px; cursor:pointer; font-size:10px; font-weight:700;" title="Avançar 1 Frame Exato">1f ▶</button>
      <button id="nx-speed" style="background:#1e2330; color:#38bdf8; border:1px solid #334155; border-radius:6px; padding:2px 6px; cursor:pointer; font-size:10px; font-weight:700;" title="Alternar Velocidade">${vid.playbackRate || 1}x</button>
      <button id="nx-boost" style="background:#1e2330; color:#fbbf24; border:1px solid #334155; border-radius:6px; padding:2px 6px; cursor:pointer; font-size:10px; font-weight:700;" title="Audio Booster via Web Audio API (Até 300%)">🔊 100%</button>
      <button id="nx-snap" style="background:#1e2330; color:#facc15; border:1px solid #334155; border-radius:6px; padding:2px 6px; cursor:pointer; font-size:10px; font-weight:700;" title="Capturar Frame 4K sem UI">📸 Frame</button>
      <button id="nx-pip" style="background:#1e2330; color:#34d399; border:1px solid #334155; border-radius:6px; padding:2px 6px; cursor:pointer; font-size:10px; font-weight:700;" title="Janela PiP Flutuante">⛶ PiP</button>
      <button id="nx-close" style="background:transparent; color:#94a3b8; border:none; padding:2px 4px; cursor:pointer; font-size:11px;" title="Ocultar">✕</button>
    `;

    document.body.appendChild(hud);
    activeVideoHud = hud;

    hud.querySelector('#nx-step-back').onclick = (e) => {
      e.stopPropagation();
      vid.pause();
      vid.currentTime = Math.max(0, vid.currentTime - (1 / 30));
    };
    hud.querySelector('#nx-step-fwd').onclick = (e) => {
      e.stopPropagation();
      vid.pause();
      vid.currentTime = Math.min(vid.duration || 0, vid.currentTime + (1 / 30));
    };
    const speedBtn = hud.querySelector('#nx-speed');
    const speeds = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0];
    speedBtn.onclick = (e) => {
      e.stopPropagation();
      const curr = vid.playbackRate || 1.0;
      const next = speeds[(speeds.indexOf(curr) + 1) % speeds.length];
      vid.playbackRate = next;
      speedBtn.innerText = `${next}x`;
    };
    const boostBtn = hud.querySelector('#nx-boost');
    let currBoost = 1.0;
    boostBtn.onclick = (e) => {
      e.stopPropagation();
      try {
        let nodeData = videoAudioContextMap.get(vid);
        if (!nodeData) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          const ctx = new AudioCtx();
          const gain = ctx.createGain();
          const src = ctx.createMediaElementSource(vid);
          src.connect(gain);
          gain.connect(ctx.destination);
          nodeData = { ctx, gain };
          videoAudioContextMap.set(vid, nodeData);
        }
        if (currBoost === 1.0) currBoost = 1.5;
        else if (currBoost === 1.5) currBoost = 2.0;
        else if (currBoost === 2.0) currBoost = 3.0;
        else currBoost = 1.0;
        nodeData.gain.gain.value = currBoost;
        boostBtn.innerText = `🔊 ${Math.round(currBoost * 100)}%`;
        boostBtn.style.color = currBoost > 1.0 ? '#f43f5e' : '#fbbf24';
      } catch (err) {
        console.warn('Audio booster aviso:', err);
      }
    };
    hud.querySelector('#nx-snap').onclick = (e) => {
      e.stopPropagation();
      const frameData = captureVideoFrame(vid);
      if (frameData) {
        const a = document.createElement('a');
        a.href = frameData;
        a.download = `nexus_frame_${Date.now()}.png`;
        a.click();
      }
    };
    hud.querySelector('#nx-pip').onclick = (e) => {
      e.stopPropagation();
      if (document.pictureInPictureElement === vid) {
        document.exitPictureInPicture().catch(() => {});
      } else {
        vid.requestPictureInPicture().catch(() => {});
      }
    };
    hud.querySelector('#nx-close').onclick = (e) => {
      e.stopPropagation();
      hud.remove();
      activeVideoHud = null;
    };

    let hideTimeout = null;
    const scheduleHide = () => {
      hideTimeout = setTimeout(() => {
        if (activeVideoHud === hud) {
          hud.remove();
          activeVideoHud = null;
        }
      }, 3000);
    };
    vid.addEventListener('mouseleave', scheduleHide);
    hud.addEventListener('mouseenter', () => {
      if (hideTimeout) clearTimeout(hideTimeout);
    });
    hud.addEventListener('mouseleave', scheduleHide);
  }

  // 10. Focus Mode (Dimmer)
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
    setContainerStyles({
      transition: 'none',
      'will-change': 'top, left',
    });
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
      let animId = null;

      function onMouseMove(e) {
        if (lastX !== null && lastY !== null) {
          const dx = e.clientX - lastX;
          const dy = e.clientY - lastY;
          if (animId) cancelAnimationFrame(animId);
          animId = requestAnimationFrame(() => handleDragMove(dx, dy));
        }
        lastX = e.clientX;
        lastY = e.clientY;
      }

      function onMouseUp() {
        if (animId) cancelAnimationFrame(animId);
        endDragMode();
      }

      dragOverlay.addEventListener('mousemove', onMouseMove);
      dragOverlay.addEventListener('mouseup', onMouseUp);
      window.addEventListener('mouseup', onMouseUp, { once: true });
    }
  }

  function endDragMode() {
    iframe.style.pointerEvents = 'auto';
    container.style.removeProperty('will-change');
    if (dragOverlay && dragOverlay.parentNode) {
      dragOverlay.parentNode.removeChild(dragOverlay);
    }
    dragOverlay = null;
  }

  // 12. Toggle Dock Visibility
  function toggleDock(forceOpen = null) {
    if (forceOpen === false || isExtensionDisabled) {
      isDockOpen = false;
      if (container) {
        setContainerStyles({ display: 'none' });
        if (container.parentNode) {
          container.parentNode.removeChild(container);
        }
      }
      const el = document.getElementById('nexus-extractor-container');
      if (el) el.remove();
      setMiningState(false);
      setSniperState(false);
      setFocusState(false);
      postToDock('NEXUS_TOGGLE_DOCK', { isOpen: false });
      return;
    }

    isDockOpen = forceOpen !== null ? forceOpen : !isDockOpen;
    if (isDockOpen) {
      ensureInitialized();
      if (!document.getElementById('nexus-extractor-container')) {
        document.body.appendChild(container);
      }
      setContainerStyles({
        display: 'flex',
        opacity: '1',
        'pointer-events': 'auto',
      });
      fullScanAndSync();
    } else {
      setContainerStyles({ display: 'none' });
      if (container && container.parentNode) {
        container.parentNode.removeChild(container);
      }
      const el = document.getElementById('nexus-extractor-container');
      if (el) el.remove();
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
    if (isExtensionDisabled && data.type !== 'NEXUS_TOGGLE_EXTENSION_PAUSE') return;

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

      case 'NEXUS_RESIZE_START':
        setContainerStyles({
          transition: 'none',
          'will-change': 'width, height, left, top',
        });
        break;

      case 'NEXUS_RESIZE_MOVE':
        if (typeof data.dx === 'number' && typeof data.dy === 'number') {
          const rect = container.getBoundingClientRect();
          if (data.direction === 'se') {
            setContainerStyles({
              width: `${Math.max(380, rect.width + data.dx)}px`,
              height: `${Math.max(420, rect.height + data.dy)}px`,
            });
          } else if (data.direction === 'sw') {
            setContainerStyles({
              width: `${Math.max(380, rect.width - data.dx)}px`,
              height: `${Math.max(420, rect.height + data.dy)}px`,
              left: `${rect.left + data.dx}px`,
              right: 'auto',
            });
          } else if (data.direction === 's') {
            setContainerStyles({
              height: `${Math.max(420, rect.height + data.dy)}px`,
            });
          } else if (data.direction === 'e') {
            setContainerStyles({
              width: `${Math.max(380, rect.width + data.dx)}px`,
            });
          }
        }
        break;

      case 'NEXUS_RESIZE_END':
        container.style.removeProperty('will-change');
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
      if (isExtensionDisabled) return;
      e.preventDefault();
      ensureInitialized();
      toggleDock();
    }
  });

  // 15. Listen to Chrome runtime messages (from Popup, Background, Multitab Feed, Video/HLS sniffer)
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === 'SET_GLOBAL_DISABLED') {
      isExtensionDisabled = Boolean(msg.disabled);
      setExtensionPauseState(isExtensionDisabled);
      toggleDock(false);
      sendResponse({ success: true, isExtensionDisabled });
      return;
    }
    if (msg.action === 'SET_AUTO_LOAD') {
      isAutoLoadEnabled = Boolean(msg.autoLoad);
      if (isAutoLoadEnabled && !isInitialized && !isExtensionDisabled) {
        ensureInitialized();
        fullScanAndSync();
      }
      sendResponse({ success: true, isAutoLoadEnabled });
      return;
    }
    if (isExtensionDisabled) {
      sendResponse({ success: false, reason: 'Extension is disabled' });
      return;
    }

    if (msg.action === 'toggleDock' || msg.action === 'openDock') {
      ensureInitialized();
      toggleDock(true);
      sendResponse({ success: true, isOpen: isDockOpen });
      return;
    }
    if (msg.action === 'toggleSniper') {
      ensureInitialized();
      setSniperState(!isSniperMode);
      sendResponse({ success: true, isSniperMode });
      return;
    }
    if (msg.action === 'toggleMining') {
      ensureInitialized();
      setMiningState(!isMining);
      sendResponse({ success: true, isMining });
      return;
    }
    if (msg.action === 'toggleFocus') {
      ensureInitialized();
      setFocusState(!isFocusMode);
      sendResponse({ success: true, isFocusMode });
      return;
    }
    if (msg.action === 'triggerVideoHUD') {
      ensureInitialized();
      const vids = Array.from(document.querySelectorAll('video'));
      if (vids.length > 0) {
        showVideoHUD(vids[0]);
      }
      sendResponse({ success: true });
      return;
    }
    if (msg.action === 'quickScan' || msg.action === 'scanNow') {
      ensureInitialized();
      fullScanAndSync();
      sendResponse({ success: true, count: mediaCache.size });
      return;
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
    if (isInitialized && !isExtensionDisabled && !isExtensionPaused) {
      setTimeout(fullScanAndSync, 500);
    }
  });
  window.addEventListener('popstate', () => {
    if (isInitialized && !isExtensionDisabled && !isExtensionPaused) {
      setTimeout(fullScanAndSync, 500);
    }
  });

  // Initial preference check: stay completely dormant unless auto-load is specifically enabled
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.get(['nexus_disabled', 'nexus_auto_load'], (res) => {
      isExtensionDisabled = Boolean(res?.nexus_disabled);
      isAutoLoadEnabled = Boolean(res?.nexus_auto_load);

      if (isExtensionDisabled) {
        setExtensionPauseState(true);
        toggleDock(false);
        return;
      }

      // Default: do NOT auto-scan or auto-open dock! Only scan DOM if user explicitly enabled auto-load.
      if (isAutoLoadEnabled) {
        fullScanAndSync();
      }
    });
  }

  // Real-time Storage Observer: Reacts instantly when popup toggles master switch
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local') {
        if (changes.nexus_disabled) {
          isExtensionDisabled = Boolean(changes.nexus_disabled.newValue);
          if (isExtensionDisabled) {
            setExtensionPauseState(true);
            toggleDock(false);
            ['gal-pro-panel', 'gal-pro-lightbox', 'gal-pro-focus', 'nexus-extractor-container', 'nexus-floating-badge', 'nexus-sniper-card', 'nexus-focus-overlay', 'nexus-universal-video-hud'].forEach((id) => {
              const el = document.getElementById(id);
              if (el) el.remove();
            });
            document.querySelectorAll('.nexus-universal-video-hud, #nexus-floating-badge').forEach((el) => el.remove());
          } else {
            setExtensionPauseState(false);
          }
        }
        if (changes.nexus_auto_load) {
          isAutoLoadEnabled = Boolean(changes.nexus_auto_load.newValue);
        }
      }
    });
  }

  // Automated OSINT Search Input Injector for services requiring direct file upload (PimEyes, FaceCheck, TinEye, Lenso, Baidu)
  (function setupAutoSearchInjector() {
    const hostname = window.location.hostname;
    const isSearchTarget = [
      'facecheck.id',
      'pimeyes.com',
      'lenso.ai',
      'tineye.com',
      'baidu.com'
    ].some((domain) => hostname.includes(domain));

    if (!isSearchTarget || typeof chrome === 'undefined' || !chrome.storage?.local) {
      return;
    }

    chrome.storage.local.get('nexus_pending_search', async (data) => {
      const pending = data?.nexus_pending_search;
      if (!pending || !pending.imageUrl) return;

      // Only process if within the last 70 seconds
      if (Date.now() - pending.timestamp > 70000) {
        chrome.storage.local.remove('nexus_pending_search');
        return;
      }

      try {
        let selector = 'input[type=file]';
        if (hostname.includes('facecheck.id')) selector = '#fileElem, input[type=file]';
        else if (hostname.includes('pimeyes.com')) selector = '#file-input, input[type=file]';
        else if (hostname.includes('tineye.com')) selector = 'input#upload-box, input[type=file]';
        else if (hostname.includes('lenso.ai')) selector = 'input[type=file]';
        else if (hostname.includes('baidu.com')) selector = 'input[type=file]';

        let input = null;
        for (let attempt = 0; attempt < 20; attempt++) {
          input = document.querySelector(selector);
          if (input) break;
          await new Promise((r) => setTimeout(r, 350));
        }

        if (!input) return;

        // Fetch image blob via cross-origin fetch
        const res = await fetch(pending.imageUrl);
        const blob = await res.blob();
        const file = new File([blob], 'nexus_osint_target.png', { type: blob.type || 'image/png' });
        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));

        // Show friendly on-page floating feedback banner
        const banner = document.createElement('div');
        banner.style.cssText = `
          position: fixed !important;
          top: 24px !important;
          left: 50% !important;
          transform: translateX(-50%) !important;
          background: linear-gradient(135deg, #0284c7, #0369a1) !important;
          color: #ffffff !important;
          padding: 12px 24px !important;
          border-radius: 12px !important;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
          font-weight: 700 !important;
          font-size: 13px !important;
          z-index: 2147483647 !important;
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45) !important;
          border: 1.5px solid #38bdf8 !important;
          display: flex !important;
          align-items: center !important;
          gap: 8px !important;
        `;
        banner.innerHTML = '<span>⚡</span><span>Nexus Extractor Pro: Imagem inserida com sucesso para busca reversa!</span>';
        document.body.appendChild(banner);
        setTimeout(() => {
          banner.style.opacity = '0';
          banner.style.transition = 'opacity 0.5s ease';
          setTimeout(() => banner.remove(), 500);
        }, 4500);
      } catch (err) {
        console.warn('[Nexus Extractor] Auto-search injection error:', err);
      }
    });
  })();
})();

