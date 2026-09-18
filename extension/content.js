/**
 * Nexus Extractor Pro — Content Script v7.5 (Enhanced Extraction, Resizing & Dragging)
 * Full support for Canvas, Videos, HLS Streams, SPAs, Lazy Images, and Host-level Free Resizing
 */
(function () {
  // Evita rodar duas vezes na mesma pagina. Se a instancia anterior ficou orfa (extensao recarregada), a nova
  // assume: o popup injeta o script sob demanda nessas abas (openspec/changes/ux-phase1-honest-main-path).
  const previousInstance = window.__NEXUS_EXTRACTOR_CONTENT_LOADED__;
  if (previousInstance) {
    let previousAlive = true;
    try {
      previousAlive = typeof previousInstance.isAlive === 'function' ? previousInstance.isAlive() : true;
    } catch {
      previousAlive = false;
    }
    if (previousAlive) return;
  }
  window.__NEXUS_EXTRACTOR_CONTENT_LOADED__ = {
    isAlive: () => {
      try {
        return Boolean(chrome.runtime && chrome.runtime.id);
      } catch {
        return false;
      }
    },
  };

  // Frame principal x subframe (openspec/changes/capture-frames-and-extension-ux): em iframes o script
  // so varre midias quando o topo pede e envia os itens ao frame principal pelo background. Dock,
  // sniper, Lens, badges, atalhos e respostas ao popup existem apenas no frame principal.
  const IS_TOP = window.top === window;
  let frameObserverStarted = false;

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
  let isDockModeEnabled = true;
  let isInlineModeEnabled = true;
  let isInitialized = false;
  let minerTimer = null;
  let mediaCache = new Map(); // url -> MediaItem
  let idCounter = 0;
  let sniperHoverEl = null;

  // Raizes de varredura: documento, shadow roots (abertos e fechados, via chrome.dom) e iframes da
  // mesma origem. Antes so o light DOM do documento era varrido: midias do Reddit e do Mercado Livre
  // em shadow DOM e embeds em iframes about:blank ficavam de fora (audit/reports/17 §5).
  const MAX_SCAN_ROOTS = 400;

  function shadowRootOf(el) {
    if (el.shadowRoot) return el.shadowRoot;
    if (el.localName && el.localName.includes('-')) {
      try {
        return (chrome.dom && chrome.dom.openOrClosedShadowRoot && chrome.dom.openOrClosedShadowRoot(el)) || null;
      } catch {
        return null;
      }
    }
    return null;
  }

  function collectScanRoots() {
    const roots = [document];
    for (let i = 0; i < roots.length && roots.length < MAX_SCAN_ROOTS; i++) {
      const rootNode = roots[i];
      const doc = rootNode.ownerDocument || rootNode;
      let walker;
      try {
        walker = doc.createTreeWalker(rootNode, NodeFilter.SHOW_ELEMENT);
      } catch {
        continue;
      }
      let node = walker.nextNode();
      while (node && roots.length < MAX_SCAN_ROOTS) {
        // Interface propria da extensao (dock, Lens, HUD) nao entra na varredura
        if (!(node.id && node.id.startsWith('nexus'))) {
          const sr = shadowRootOf(node);
          if (sr) roots.push(sr);
          if (node.localName === 'iframe') {
            try {
              const frameDoc = node.contentDocument;
              if (frameDoc && frameDoc.documentElement) roots.push(frameDoc);
            } catch {
              // iframe de outra origem: limitacao declarada
            }
          }
        }
        node = walker.nextNode();
      }
    }
    return roots;
  }

  function queryAllDeep(selector, roots) {
    const out = [];
    for (const rootNode of roots) {
      try {
        rootNode.querySelectorAll(selector).forEach((el) => out.push(el));
      } catch {}
    }
    return out;
  }

  function findByNexusId(elementId) {
    if (!elementId) return null;
    const selector = `[data-nexus-id="${CSS.escape(elementId)}"]`;
    for (const rootNode of collectScanRoots()) {
      const el = rootNode.querySelector(selector);
      if (el) return el;
    }
    return null;
  }

  // 1. Focus Mode Backdrop Overlay (Created lazily)
  const focusOverlay = document.createElement('div');
  focusOverlay.id = 'nexus-focus-overlay';
  focusOverlay.style.cssText = `
    position: fixed !important;
    top: 0 !important;
    left: 0 !important;
    width: 100vw !important;
    height: 100vh !important;
    background: rgba(0, 0, 0, 0.8) !important;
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
    min-width: 320px !important;
    min-height: 400px !important;
    max-width: calc(100vw - 20px) !important;
    max-height: calc(100vh - 20px) !important;
    z-index: 2147483647 !important;
    border-radius: 16px !important;
    box-shadow: 0 25px 60px -15px rgba(0, 0, 0, 0.88), 0 0 0 1px rgba(255, 255, 255, 0.14) !important;
    background: #09090b !important;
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
    background: linear-gradient(135deg, transparent 50%, rgba(250, 250, 250, 0.8) 50%) !important;
    border-bottom-right-radius: 14px !important;
  `;
  resizeGrip.title = 'Arraste para redimensionar o painel';
  resizeGrip.setAttribute('aria-label', 'Arraste para redimensionar o painel');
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
    background: linear-gradient(225deg, transparent 50%, rgba(250, 250, 250, 0.8) 50%) !important;
    border-bottom-left-radius: 14px !important;
  `;
  resizeGripLeft.title = 'Arraste para redimensionar o painel';
  resizeGripLeft.setAttribute('aria-label', 'Arraste para redimensionar o painel');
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
          const newWidth = Math.max(320, startRect.width + (moveEvent.clientX - startX));
          const newHeight = Math.max(400, startRect.height + (moveEvent.clientY - startY));
          setContainerStyles({
            width: `${newWidth}px`,
            height: `${newHeight}px`,
          });
        } else if (direction === 'sw') {
          const newWidth = Math.max(320, startRect.width - (moveEvent.clientX - startX));
          const newHeight = Math.max(400, startRect.height + (moveEvent.clientY - startY));
          const newLeft = Math.min(startRect.right - 320, startRect.left + (moveEvent.clientX - startX));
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
    background: var(--nx-inj-bg) !important;
    border: 1px solid var(--nx-inj-border) !important;
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.6) !important;
    border-radius: 8px !important;
    padding: 6px 10px !important;
    color: var(--nx-inj-text) !important;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
    font-size: 12px !important;
    align-items: center !important;
    gap: 8px !important;
    user-select: none !important;
  `;
  sniperCard.innerHTML = `
    <span id="nexus-sniper-res" style="font-family:monospace; color:var(--nx-inj-text); font-weight:700;"></span>
    <button id="nexus-sniper-capture-btn" style="background:var(--nx-inj-text); color:var(--nx-inj-bg); border:none; min-height:24px; padding:4px 8px; border-radius:4px; font-size:12px; font-weight:700; cursor:pointer; display:flex; align-items:center; gap:4px;" title="Adicionar ao painel Nexus">
      Adicionar
    </button>
  `;

  // Lazy Initializer: Only prepares elements; NEVER injects container unless user opens dock
  function ensureInitialized() {
    if (isExtensionDisabled) return;
    if (isInitialized) return;
    isInitialized = true;

    if (!iframe.src) {
      resetDockReady();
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

  // Correspondencia exata de dominio (evita que 'x.com' case com dropbox.com, netflix.com, xbox.com).
  // Equivalente TS: matchesHost em src/services/capture/socialAndMediaPlatformAdapters.ts
  function matchesHost(hostname, domain) {
    const h = String(hostname || '').toLowerCase().replace(/\.$/, '');
    const d = String(domain || '').toLowerCase();
    if (!h || !d) return false;
    return h === d || h.endsWith('.' + d);
  }

  // Escapa texto antes de interpolar em innerHTML / template strings.
  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Origem exata da extensao para postMessage (nunca '*')
  let dockTargetOrigin = '';
  try {
    dockTargetOrigin = new URL(chrome.runtime.getURL('')).origin;
  } catch {
    dockTargetOrigin = '';
  }

  // Fila de mensagens enquanto o app React do dock ainda nao montou seu listener
  const DOCK_QUEUE_LIMIT = 50;
  let dockReady = false;
  let dockMessageQueue = [];

  function resetDockReady() {
    dockReady = false;
    dockMessageQueue = [];
  }

  function sendToDockNow(message) {
    try {
      if (iframe && iframe.contentWindow && dockTargetOrigin) {
        iframe.contentWindow.postMessage(message, dockTargetOrigin);
      }
    } catch {}
  }

  function flushDockQueue() {
    const pending = dockMessageQueue;
    dockMessageQueue = [];
    pending.forEach((message) => sendToDockNow(message));
  }

  // Send message helper to React iframe
  function postToDock(type, payload = {}) {
    // Subframes nao tem dock: sem isso a fila de mensagens cresceria sem destinatario
    if (!IS_TOP) return;
    const message = { type, ...payload };
    if (dockReady) {
      sendToDockNow(message);
      return;
    }
    if (type === 'NEXUS_SYNC_MEDIA') {
      // Apenas o snapshot mais recente importa
      dockMessageQueue = dockMessageQueue.filter((m) => m.type !== 'NEXUS_SYNC_MEDIA');
    }
    dockMessageQueue.push(message);
    if (dockMessageQueue.length > DOCK_QUEUE_LIMIT) {
      dockMessageQueue.splice(0, dockMessageQueue.length - DOCK_QUEUE_LIMIT);
    }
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

    // --- Links associados a cada midia --------------------------------------------------
    // Ate 2026-09 a ancora que envolve a imagem era descartada: uma <img> dentro de
    // <a href="youtube.com/watch?v=..."> perdia esse link por completo. Estes helpers
    // preservam os links sem deixar o payload crescer sem limite.
    const MAX_LINKS_PER_ITEM = 5;
    const MAX_CARD_LINKS = 3;
    const JUNK_LINK_RE = /^(javascript:|mailto:|tel:|data:|blob:|about:|#|\s*$)/i;
    const IMAGE_FILE_LINK_RE = /\.(jpe?g|png|webp|gif|avif|svg)(\?|#|$)/i;
    const PAGE_URL_KEY = window.location.href.replace(/#.*$/, '').replace(/\/$/, '');

    /** URL absoluta http(s), sem fragmento; '' quando o link nao leva a lugar nenhum. */
    function normalizeLinkUrl(raw) {
      if (!raw || JUNK_LINK_RE.test(String(raw).trim())) return '';
      let abs;
      try {
        abs = new URL(toAbsolute(raw), window.location.href);
      } catch {
        return '';
      }
      if (abs.protocol !== 'http:' && abs.protocol !== 'https:') return '';
      abs.hash = '';
      const out = abs.href.replace(/\/$/, '');
      if (!out || out === PAGE_URL_KEY) return '';
      return out.length > 300 ? out.slice(0, 300) : out;
    }

    function linkLabelOf(anchor, url) {
      const text = (anchor?.innerText || anchor?.getAttribute?.('aria-label') || anchor?.title || '')
        .replace(/\s+/g, ' ')
        .trim();
      if (text) return text.slice(0, 60);
      try {
        return new URL(url).hostname.replace(/^www\./, '');
      } catch {
        return url.slice(0, 60);
      }
    }

    /** Insere sem repetir. A ORDEM DE CHAMADA define a prioridade: self > post > profile > card. */
    function pushLink(list, seen, url, label, kind) {
      if (!url || seen.has(url) || list.length >= MAX_LINKS_PER_ITEM) return;
      seen.add(url);
      list.push({ url, label, kind });
    }

    // A parte cara do contexto (autor, comentarios, links e texto do cartao) e a mesma para todas
    // as imagens do mesmo post: sem esta cache, uma pagina com 15 fotos de um autor recalcularia
    // tudo 15 vezes.
    const cardContextCache = new WeakMap();
    const COMMENT_NODE_SEL = 'div[data-testid*="comment"], div[class*="comment"], li[class*="comment"]';
    // querySelectorAll no documento inteiro por item e O(n^2) quando a midia nao esta num cartao.
    let docCommentNodesCache = null;
    function docCommentNodes() {
      if (!docCommentNodesCache) docCommentNodesCache = document.querySelectorAll(COMMENT_NODE_SEL);
      return docCommentNodesCache;
    }

    // Esquema JSON-LD da pagina: um unico parse por varredura, nunca por item.
    let pageSchemaCache;
    function readPageSchema() {
      if (pageSchemaCache !== undefined) return pageSchemaCache;
      pageSchemaCache = null;
      try {
        for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
          let data;
          try {
            data = JSON.parse(script.textContent || 'null');
          } catch {
            continue;
          }
          const nodes = [].concat(data?.['@graph'] || data || []);
          for (const node of nodes) {
            if (!node || typeof node !== 'object') continue;
            const types = [].concat(node['@type'] || []).join(' ');
            if (!/Article|NewsArticle|BlogPosting|VideoObject|SocialMediaPosting/i.test(types)) continue;
            const keywords = []
              .concat(node.keywords || [])
              .join(',')
              .split(',')
              .map((k) => String(k).trim())
              .filter(Boolean)
              .slice(0, 10);
            pageSchemaCache = {
              headline: String(node.headline || node.name || '').slice(0, 200) || undefined,
              datePublished: node.datePublished || undefined,
              publisher: node.publisher?.name || (typeof node.publisher === 'string' ? node.publisher : undefined),
              keywords: keywords.length ? keywords : undefined,
            };
            return pageSchemaCache;
          }
        }
      } catch {
        pageSchemaCache = null;
      }
      return pageSchemaCache;
    }

    // Helper to resolve the highest resolution source
    // URL parece imagem? Rejeita paginas, scripts, streams e hosts de rastreamento.
    // Antes: qualquer data-url/data-full virava "imagem" (muitas vezes o link do post) e quebrava no dock.
    const NON_IMAGE_PATH_RE = /\.(html?|php|aspx?|jsp|m3u8|mpd|mp4|webm|mov|json|js|css|xml|txt)(\?|#|$)/i;
    const TRACKING_HOST_RE = /(^|\.)(bat\.bing\.com|doubleclick\.net|google-analytics\.com|googletagmanager\.com|googlesyndication\.com|analytics\.yahoo\.com|rlcdn\.com|360yield\.com|adkernel\.com|adnxs\.com|scorecardresearch\.com|quantserve\.com|criteo\.(com|net)|taboola\.com|outbrain\.com|pubmatic\.com|rubiconproject\.com|casalemedia\.com|demdex\.net|everesttech\.net|t\.co|px\.ads\.linkedin\.com)$/i;
    function looksLikeImageUrl(url) {
      if (!url || /^javascript:/i.test(url)) return false;
      if (url.startsWith('data:image/') || url.startsWith('blob:')) return true;
      try {
        const u = new URL(url);
        if (!/^https?:$/.test(u.protocol)) return false;
        if (TRACKING_HOST_RE.test(u.hostname)) return false;
        if (u.hostname === 'www.facebook.com' && u.pathname === '/tr') return false;
        if (NON_IMAGE_PATH_RE.test(u.pathname)) return false;
        if (u.href.split('#')[0] === window.location.href.split('#')[0]) return false;
        return true; // CDNs de imagem frequentemente servem sem extensao
      } catch {
        return false;
      }
    }

    // srcset com descritores: URLs podem conter virgulas (ex.: Cloudinary "c_fill,w_700,h_540").
    // Antes: split(',') cortava essas URLs em pedacos invalidos.
    function bestFromSrcset(srcset) {
      if (!srcset) return '';
      const entries = [];
      const re = /(\S+)\s+(\d+(?:\.\d+)?)([wx])\s*(?:,|$)/g;
      let m;
      while ((m = re.exec(srcset)) !== null) {
        const url = m[1].replace(/^,+/, '');
        entries.push({ url, score: m[3] === 'x' ? parseFloat(m[2]) * 1000 : parseFloat(m[2]) });
      }
      if (entries.length === 0) {
        const single = srcset.split(/,\s+/).map((s) => s.trim().split(/\s+/)[0]).filter(Boolean);
        return single[single.length - 1] || '';
      }
      entries.sort((a, b) => b.score - a.score);
      return entries[0].url;
    }

    /**
     * Retorna { src, thumbSrc }:
     * - thumbSrc: a imagem que a pagina REALMENTE carregou (garante miniatura no dock);
     * - src: melhor versao inferida (atributos de alta resolucao, srcset, link direto, upgrades).
     * Antes so havia src, e quando a versao inferida nao existia a miniatura quebrava.
     */
    function resolveImageSources(el) {
      const isSpacer = (u) => !u || u.startsWith('data:image/gif;base64,R0lGODlhAQABA') || /spacer\.gif|blank\.gif|pixel\.gif|1x1\./i.test(u);
      const loadedRaw = el.currentSrc || el.src || '';
      const loaded = !isSpacer(loadedRaw) && el.complete && el.naturalWidth > 0 ? toAbsolute(loadedRaw) : '';

      const candidates = [
        el.getAttribute('data-original'),
        el.getAttribute('data-highres'),
        el.getAttribute('data-full'),
        el.getAttribute('data-zoom-src'),
        el.getAttribute('data-orig'),
        bestFromSrcset(el.getAttribute('srcset') || el.getAttribute('data-srcset') || ''),
        el.getAttribute('data-src'),
        el.getAttribute('data-lazy-src'),
        el.getAttribute('data-lazy'),
        el.getAttribute('data-echo'),
        el.getAttribute('data-url'),
        el.getAttribute('data-thumb_url'),
      ]
        .filter((c) => c && !isSpacer(c))
        .map((c) => toAbsolute(c))
        .filter((c) => looksLikeImageUrl(c));

      const parentLink = el.closest('a');
      if (parentLink?.href && /\.(jpe?g|png|webp|gif|avif)(\?.*)?$/i.test(parentLink.href)) {
        candidates.push(toAbsolute(parentLink.href));
      }

      let src = candidates[0] || loaded || (!isSpacer(loadedRaw) ? toAbsolute(loadedRaw) : '');
      if (!src || !looksLikeImageUrl(src)) {
        return { src: loaded && looksLikeImageUrl(loaded) ? loaded : '', thumbSrc: '' };
      }

      // Upgrades de alta resolucao (extension/mediaUrlRules.js) aplicados so a src. A miniatura e a
      // imagem que a pagina carregou; se ainda nao carregou (lazy), usa a URL original como reserva.
      const upgraded = self.NexusMediaUrlRules ? self.NexusMediaUrlRules.upgradeImageUrl(src) : { src, original: '' };
      src = upgraded.src;
      if (loaded && loaded !== src) return { src, thumbSrc: loaded, thumbIsFallback: false };
      if (upgraded.original) return { src, thumbSrc: upgraded.original, thumbIsFallback: true };
      return { src, thumbSrc: '', thumbIsFallback: false };
    }

    function resolveBestImageSrc(el) {
      return resolveImageSources(el).src;
    }

    // Ancoras do autor, em dois niveis. "Papel": a pagina marca o elemento COMO autor (confiavel,
    // mesmo com mencoes a outras pessoas no texto). "Caminho": so o formato do link sugere perfil
    // (/user/, /@...), o que tambem pega mencoes — por isso so vale quando nao ha marcacao de papel.
    const AUTHOR_ROLE_SEL = [
      'a[data-testid="User-Name"]',
      '[data-testid="User-Name"] a[href]',
      'a[rel="author"]',
      'a[class*="author"]',
      'a[class*="username"]',
      'a[class*="userName"]',
      'a[class*="user-name"]',
    ].join(', ');
    const AUTHOR_PATH_SEL = [
      'a[href*="/user/"]',
      'a[href*="/users/"]',
      'a[href^="/u/"]',
      'a[href*="/@"]',
      'a[href^="/in/"]',
      'a[href*="/channel/"]',
      'a[href*="/profile.php"]',
    ].join(', ');
    // Sem `[class*="user"]` puro: casava por substring com qualquer classe contendo "user". No
    // YouTube pegava o tooltip de velocidade do player (`ytp-speedmaster-user-edu`, texto "2x") e
    // o agrupamento afirmava que 13 miniaturas eram "da mesma pessoa" (verificado em 2026-09-17).
    const AUTHOR_TEXT_SEL = '[data-testid="User-Name"], [rel="author"], span[class*="author"], [class*="username"], [class*="userName"], [class*="user-name"], [class*="user_name"]';

    /**
     * Texto de interface nao e nome de pessoa: velocidade ("2x"), duracao ("10:32"), contadores.
     * Um autor falso e pior que nenhum: vira grupo de rastreabilidade inventado.
     */
    function isPlausibleAuthorName(name) {
      const t = (name || '').trim();
      if (t.length < 2 || t.length > 80) return false;
      if (/^\d+(\.\d+)?\s*[x×]$/i.test(t)) return false;
      if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(t)) return false;
      if (/^[\d\s.,:%+\-]+$/.test(t)) return false;
      return true;
    }
    const POST_LINK_SEL = 'a[href*="/status/"], a[href*="/p/"], a[href*="/reel/"], a[href*="/comments/"], a[href*="/posts/"], a[href*="/photo/"], a[href*="/video/"], a[href*="watch?v="], a[href*="/shorts/"]';
    const CARD_SEL = 'article, [role="article"], div[data-testid*="tweet"], div[data-testid*="post"], div[class*="Post"], div[class*="entry"], div[class*="card"]';

    /**
     * Autores distintos dentro de um no (ate 2: so importa se e 0, 1 ou "varios"). Usa o nivel
     * mais forte disponivel: papel, depois caminho, depois texto.
     */
    const authorIdentityCache = new WeakMap();
    function authorIdentities(node) {
      const cached = authorIdentityCache.get(node);
      if (cached) return cached;
      const ids = new Set();
      const collectAnchors = (sel) => {
        for (const a of node.querySelectorAll(sel)) {
          const u = normalizeLinkUrl(a.getAttribute('href') || a.href);
          if (u) ids.add(`u:${u}`);
          if (ids.size > 1) return;
        }
      };
      collectAnchors(AUTHOR_ROLE_SEL);
      if (ids.size === 0) collectAnchors(AUTHOR_PATH_SEL);
      if (ids.size === 0) {
        for (const t of node.querySelectorAll(AUTHOR_TEXT_SEL)) {
          const txt = (t.innerText || '').split('\n')[0].trim();
          if (isPlausibleAuthorName(txt)) ids.add(`t:${txt.toLowerCase()}`);
          if (ids.size > 1) break;
        }
      }
      authorIdentityCache.set(node, ids);
      return ids;
    }

    /**
     * O cartao de UMA publicacao. `closest(CARD_SEL)` casa por substring de classe e as vezes
     * devolve um conteiner com varias publicacoes: no YouTube, o player inteiro (classes ytp-cards-*)
     * com as 13 sugestoes do fim do video, de canais diferentes. Tratar isso como um post dava a todas
     * o primeiro autor achado — e o agrupamento dizia que eram "da mesma pessoa" (verificado ao vivo
     * em 2026-09-17). Regra: post tem um autor. Com varios, procura entre a midia e o conteiner o
     * menor ancestral com exatamente um; sem ele, a midia fica sem cartao (sem autor), nunca com o
     * autor de outra.
     */
    function resolvePostCard(el) {
      const card = el.closest(CARD_SEL);
      if (!card) return null;
      if (authorIdentities(card).size <= 1) return card;
      let node = el.parentElement;
      while (node && node !== card) {
        const n = authorIdentities(node).size;
        if (n === 1) return node;
        if (n > 1) return null;
        node = node.parentElement;
      }
      return null;
    }

    /** Parte cara e compartilhada do contexto: vale por cartao, nao por midia. */
    function resolveCardContext(card) {
      const cached = cardContextCache.get(card);
      if (cached) return cached;

      let author = null;
      let publishedAt = null;
      let postUrl = '';
      let caption = '';

      // Papel antes de caminho: querySelector com os dois juntos devolveria o primeiro em ordem de
      // documento, e uma mencao a outra pessoa no texto poderia vencer o autor real.
      const authorAnchor = card.querySelector(AUTHOR_ROLE_SEL) || card.querySelector(AUTHOR_PATH_SEL);
      const authorEl = authorAnchor
        || Array.from(card.querySelectorAll(AUTHOR_TEXT_SEL)).find((t) => isPlausibleAuthorName((t.innerText || '').split('\n')[0]));
      if (authorEl) {
        const lines = (authorEl.innerText || '').split('\n').map((s) => s.trim()).filter(Boolean);
        const rawName = lines[0] || '';
        const name = isPlausibleAuthorName(rawName) ? rawName : '';
        const handle = lines.find((l) => l.startsWith('@') && isPlausibleAuthorName(l)) || '';
        // A ancora pode ser o proprio elemento, uma ancestral, ou uma interna (o nome costuma
        // estar num <span> dentro do <a>).
        const anchor = authorAnchor || authorEl.closest('a[href]') || authorEl.querySelector('a[href]');
        const profileUrl = anchor ? normalizeLinkUrl(anchor.getAttribute('href') || anchor.href) : '';
        const avatarImg = (anchor && anchor.querySelector('img'))
          || card.querySelector('img[alt*="avatar"], img[class*="avatar"], img[src*="profile_images"]');
        // Sem nome, handle nem perfil nao ha autor: o antigo fallback literal "Autor" criava uma
        // pessoa fantasma que juntaria midias de gente diferente no mesmo grupo.
        if (name || handle || profileUrl) {
          author = { name: name || handle || '', handle, avatar: avatarImg ? avatarImg.src : '', profileUrl };
        }
      }

      const timeEl = card.querySelector('time[datetime], [class*="time"], [class*="date"]');
      if (timeEl) {
        publishedAt = {
          raw: timeEl.innerText?.trim() || '',
          isoDate: timeEl.getAttribute('datetime') || '',
        };
      }

      // Em X, Mastodon e Facebook o permalink e a ancora que envolve o horario da publicacao.
      const timeAnchor = timeEl ? timeEl.closest('a[href]') : null;
      const postLink = card.querySelector(POST_LINK_SEL);
      postUrl = normalizeLinkUrl(timeAnchor?.getAttribute('href') || timeAnchor?.href || postLink?.getAttribute('href') || postLink?.href || '');

      const textEl = card.querySelector('[data-testid="tweetText"], [class*="caption"], [class*="content"], [class*="post-body"], p');
      if (textEl) caption = textEl.innerText?.trim() || '';

      const cardText = (card.innerText || '').replace(/\s+/g, ' ').trim();
      let surroundingText = '';
      if (cardText) {
        const flatCaption = caption ? caption.replace(/\s+/g, ' ').trim() : '';
        const rest = flatCaption ? cardText.replace(flatCaption, ' ').replace(/\s+/g, ' ').trim() : cardText;
        surroundingText = rest.slice(0, 300);
      }

      const cardLinks = [];
      for (const anchor of card.querySelectorAll('a[href]')) {
        if (cardLinks.length >= MAX_CARD_LINKS) break;
        const url = normalizeLinkUrl(anchor.getAttribute('href') || anchor.href);
        if (!url || url === postUrl || url === author?.profileUrl) continue;
        const label = linkLabelOf(anchor, url);
        if (label.length < 2) continue; // ancora so de icone
        if (cardLinks.some((l) => l.url === url)) continue;
        cardLinks.push({ url, label, kind: 'card' });
      }

      const commentNodes = card.querySelectorAll(COMMENT_NODE_SEL);
      const commentsSample = collectCommentsSample(commentNodes);

      const context = { author, publishedAt, postUrl, caption, surroundingText, cardLinks, commentsCount: commentNodes.length, commentsSample };
      cardContextCache.set(card, context);
      return context;
    }

    function collectCommentsSample(commentNodes) {
      const commentsSample = [];
      for (let i = 0; i < Math.min(commentNodes.length, 3); i++) {
        const cNode = commentNodes[i];
        const cAuthor = cNode.querySelector('[class*="author"], [class*="user"]')?.innerText?.trim() || 'Usuário';
        const cText = cNode.querySelector('p, [class*="text"], [class*="body"]')?.innerText?.trim() || '';
        if (cText && cText.length > 3) {
          commentsSample.push({ id: `comment-${i}`, author: cAuthor, text: cText.slice(0, 140) });
        }
      }
      return commentsSample;
    }

    // Helper to extract rich contextual metadata surrounding any media element in the DOM
    function resolveElementContext(el, opts = {}) {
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

        // 3. A ancora que envolve a propria midia: e o link que o usuario clicaria na pagina
        // (o caso "esta imagem e, na verdade, um link para o YouTube").
        const links = [];
        const seenLinks = new Set();
        const selfAnchor = el.closest('a[href]');
        if (selfAnchor) {
          const selfUrl = normalizeLinkUrl(selfAnchor.getAttribute('href') || selfAnchor.href);
          // Link para o arquivo de imagem em si e ampliacao de galeria, nao informacao nova:
          // resolveImageSources ja o aproveita como src de maior resolucao.
          if (selfUrl && !IMAGE_FILE_LINK_RE.test(selfUrl) && selfUrl !== opts.selfUrl) {
            pushLink(links, seenLinks, selfUrl, linkLabelOf(selfAnchor, selfUrl), 'self');
          }
        }

        // 4. O cartao da publicacao desta midia (nunca um conteiner com varios autores).
        const card = resolvePostCard(el);
        const cardCtx = card ? resolveCardContext(card) : null;
        const author = cardCtx?.author || null;
        let caption = figcaption || cardCtx?.caption || '';
        const publishedAt = cardCtx?.publishedAt || null;
        const postUrl = cardCtx?.postUrl || '';
        let surroundingText = cardCtx?.surroundingText || '';

        if (cardCtx) {
          pushLink(links, seenLinks, postUrl, 'Publicação original', 'post');
          if (author?.profileUrl) {
            pushLink(links, seenLinks, author.profileUrl, author.name || author.handle || 'Perfil do autor', 'profile');
          }
          for (const cardLink of cardCtx.cardLinks) {
            pushLink(links, seenLinks, cardLink.url, cardLink.label, 'card');
          }
        } else {
          // Blog, noticia e galeria nao tem cartao: ate 2026-09 essas paginas ficavam sem contexto.
          const block = el.closest('figure, section, article, main, li, div');
          const blockText = (block?.innerText || '').replace(/\s+/g, ' ').trim();
          if (blockText.length > 10) surroundingText = blockText.slice(0, 300);
        }

        // 5. Check if image is an attachment inside a comment/reply
        const commentContainer = el.closest('div[data-testid*="comment"], div[class*="comment"], li[class*="comment"], div[class*="reply"]');
        const isCommentAttachment = Boolean(commentContainer);
        let parentCommentText = '';
        if (isCommentAttachment) {
          const commentP = commentContainer.querySelector('p, [class*="text"], [class*="body"]');
          parentCommentText = commentP?.innerText?.trim() || '';
        }

        // 6. Sample comments on the page/post
        const commentsCount = cardCtx ? cardCtx.commentsCount : docCommentNodes().length;
        const commentsSample = cardCtx ? cardCtx.commentsSample : collectCommentsSample(docCommentNodes());

        return {
          author,
          caption: caption || headingText || alt || title,
          publishedAt,
          nearbyHeadings: headingText ? [headingText] : [],
          surroundingText: surroundingText || undefined,
          structuredSchema: readPageSchema() || undefined,
          links: links.length ? links : undefined,
          commentsCount,
          commentsSample,
          isCommentAttachment,
          parentCommentText,
          parentPostUrl: postUrl,
        };
      } catch {
        return null;
      }
    }

    const scanRoots = collectScanRoots();

    // A. Scan <img> elements (documento, shadow DOM e iframes da mesma origem)
    queryAllDeep('img', scanRoots).forEach((img) => {
      const { src, thumbSrc, thumbIsFallback } = resolveImageSources(img);
      if (!src || src.startsWith('data:image/svg+xml;base64,PHN2Zy')) return;
      if (mediaCache.has(src)) {
        // Imagem escaneada antes de carregar (lazy): quando a pagina a carrega, a miniatura passa a
        // ser a imagem carregada. Antes o cache nunca era atualizado e o tile ficava quebrado.
        const existing = mediaCache.get(src);
        const loadedNow = img.complete && img.naturalWidth > 0;
        if (loadedNow && thumbSrc && !thumbIsFallback && (!existing.thumbSrc || existing.thumbIsFallback) && existing.thumbSrc !== thumbSrc) {
          existing.thumbSrc = thumbSrc;
          existing.thumbIsFallback = false;
          if (!existing.width || !existing.height) {
            existing.width = img.naturalWidth;
            existing.height = img.naturalHeight;
          }
          postToDock('NEXUS_UPDATE_MEDIA_THUMB', { id: existing.id, thumbSrc, width: existing.width, height: existing.height });
        }
        return;
      }

      // Dimensoes reais. Antes: largura 0 virava 300 e pixels de rastreamento nao carregados entravam na grade.
      const w = img.naturalWidth || img.width || img.clientWidth || 0;
      const h = img.naturalHeight || img.height || img.clientHeight || 0;
      const lazyPending = img.naturalWidth === 0 && Boolean(
        img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || img.getAttribute('srcset') || img.getAttribute('data-srcset') || img.loading === 'lazy'
      );
      if (w === 0 && h === 0 && !lazyPending) return;
      if (w > 0 && h > 0 && w < 25 && h < 25) return; // Skip tiny icons/spacers

      if (!img.getAttribute('data-nexus-id')) {
        img.setAttribute('data-nexus-id', `nexus-media-${idCounter++}`);
      }
      const elementId = img.getAttribute('data-nexus-id');

      const context = resolveElementContext(img, { selfUrl: src });
      const isGif = src.includes('.gif') || src.toLowerCase().endsWith('.gif');
      const item = {
        id: idCounter++,
        src,
        // Imagem carregada pela pagina (ou URL original enquanto nao carrega): miniatura no dock
        thumbSrc: thumbSrc || undefined,
        thumbIsFallback,
        type: isGif ? 'gif' : 'img',
        // Sem legenda/alt/title o titulo fica vazio: herdar o titulo da pagina fazia a busca, os
        // dorks e o dossie casarem com a pagina, nao com a imagem (B2). A pagina segue em sourceTitle.
        title: context?.caption || img.alt || img.title || '',
        titleFromPage: !(context?.caption || img.alt || img.title),
        alt: img.alt || '',
        width: w || undefined,
        height: h || undefined,
        elementId,
        originTag: 'img',
        // Sem cartao (blog, galeria), a ancora que envolve a imagem e o permalink mais honesto.
        postUrl: context?.parentPostUrl || context?.links?.find((l) => l.kind === 'self')?.url || '',
        sourceDomain: window.location.hostname,
        sourceUrl: window.location.href,
        sourceTitle: document.title,
        contextualData: context,
      };
      // Limitacao conhecida: a cache e chaveada por src, entao a MESMA imagem em dois posts guarda
      // so o contexto do primeiro. Irrelevante para o caso comum (posts com imagens diferentes) e
      // ate desejavel para avatar repetido; registrar um array de ocorrencias seria inventar dado.
      mediaCache.set(src, item);
      newItems.push(item);
    });

    // B. Scan <canvas> elements (HTML5 games, WebGL 3D, charts, portfolios)
    function collectAllCanvases(rootNode = document) {
      // Do NOT scan internal canvas on YouTube/streaming players to prevent security errors and freeze
      if (matchesHost(window.location.hostname, 'youtube.com')) {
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
            id: idCounter++,
            src: dataUrl,
            type: 'img',
            title: cv.title || cv.id || `Canvas Capture (${w}×${h})`,
            alt: 'HTML5 Canvas Render',
            width: w,
            height: h,
            elementId,
            originTag: 'canvas',
            contextualData: resolveElementContext(cv, { selfUrl: '' }),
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

    /**
     * Contexto do YouTube: o canal esta na pagina (player) ou no cartao do feed, mas ate 2026-09
     * nome e link do canal eram ignorados nos dois casos.
     * @param {ParentNode} root player (document) ou o cartao do video
     * @param {string} watchUrl URL do video, que e o link da propria midia
     */
    function youTubeOwnerContext(root, watchUrl) {
      try {
        // Nome e link em buscas separadas: o primeiro <a> do dono costuma ser o do avatar, que nao
        // tem texto (verificado ao vivo: o perfil vinha, mas o nome do canal saia vazio).
        const nameEl = root.querySelector('#owner #channel-name a, ytd-channel-name a, #channel-name #text a, #channel-name a, ytd-channel-name #text');
        const channelName = (nameEl?.innerText || nameEl?.textContent || '').trim();
        const linkEl = (nameEl && nameEl.getAttribute && nameEl.getAttribute('href'))
          ? nameEl
          : root.querySelector('ytd-video-owner-renderer a[href], ytd-channel-name a[href], a[href^="/@"], a[href*="/channel/"]');
        const profileUrl = linkEl ? normalizeLinkUrl(linkEl.getAttribute('href') || linkEl.href) : '';
        const avatarImg = root.querySelector('#owner img, ytd-video-owner-renderer img, yt-img-shadow img');
        const descEl = root.querySelector('#description-inline-expander, #description');
        const caption = descEl?.innerText?.replace(/\s+/g, ' ').trim().slice(0, 300) || '';

        const links = [];
        const seen = new Set();
        pushLink(links, seen, normalizeLinkUrl(watchUrl), 'Assistir no YouTube', 'self');
        if (profileUrl) pushLink(links, seen, profileUrl, channelName || 'Canal', 'profile');

        if (!channelName && !profileUrl && !caption) return null;
        return {
          author: channelName || profileUrl
            ? { name: channelName, handle: '', avatar: avatarImg?.src || '', profileUrl }
            : null,
          caption,
          nearbyHeadings: [],
          links: links.length ? links : undefined,
          structuredSchema: readPageSchema() || undefined,
          commentsCount: 0,
          commentsSample: [],
          isCommentAttachment: false,
          parentCommentText: '',
          parentPostUrl: normalizeLinkUrl(watchUrl),
        };
      } catch {
        return null;
      }
    }

    // C. Scan <video> elements & YouTube Cards
    const isYouTube = matchesHost(window.location.hostname, 'youtube.com');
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
              contextualData: youTubeOwnerContext(document, ytWatchUrl),
            };
            mediaCache.set(ytThumb, ytItem);
            newItems.push(ytItem);
          } else {
            // O YouTube renderiza o bloco do canal depois do player: se a primeira varredura veio
            // cedo, o item ficava para sempre sem autor (visto ao vivo: "jawed" numa rodada, nada
            // na outra). Completa o item em cache assim que o canal aparece, como a miniatura lazy.
            const existing = mediaCache.get(ytThumb);
            if (existing && !existing.contextualData?.author) {
              const ctx = youTubeOwnerContext(document, ytWatchUrl);
              if (ctx?.author) {
                existing.contextualData = ctx;
                postToDock('NEXUS_UPDATE_MEDIA_CONTEXT', { id: existing.id, contextualData: ctx, postUrl: existing.postUrl });
              }
            }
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

          const cardWatchUrl = `https://www.youtube.com/watch?v=${vId}`;
          const cardItem = {
            // Era `id: idCounter` sem incrementar: o proximo item recebia o mesmo id, e o dock
            // usa o id como chave de React e de selecao (dois cards marcavam juntos).
            id: idCounter++,
            src: thumb,
            thumbSrc: thumb,
            videoUrl: cardWatchUrl,
            postUrl: cardWatchUrl,
            type: 'video',
            title: titleText,
            alt: titleText,
            width: 480,
            height: 360,
            elementId,
            scrollOffset: currentScrollY,
            originTag: 'youtube_video',
            isProtectedStream: true,
            contextualData: youTubeOwnerContext(card, cardWatchUrl),
          };
          mediaCache.set(thumb, cardItem);
          newItems.push(cardItem);
        }
      });
    } else {
      // Non-YouTube video scanning (Twitter/X, Instagram, TikTok, Facebook, general web)
      queryAllDeep('video', scanRoots).forEach((vid) => {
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
          // Arquivo de video nao serve de miniatura em <img> (antes .mp4 virava tile quebrado)
          thumbSrc: thumbUrl || (/\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(finalSrc) ? '' : finalSrc),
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
          contextualData: resolveElementContext(vid, { selfUrl: finalSrc }),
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
        if (IS_TOP) attachUniversalVideoHUD(vid);
      });
    }

    // D. Scan Background Images & Picture tags
    // Le o proprio elemento e os pseudo-elementos ::before/::after (ex.: fotos de manchete do g1) e
    // todas as camadas url(...), inclusive depois de gradientes e dentro de image-set(...)
    // (antes so o elemento e so valores iniciados por "url(").
    queryAllDeep('div, section, a, figure, span, li, header, article', scanRoots).forEach((el) => {
      const view = el.ownerDocument.defaultView || window;
      const w = el.clientWidth || 400;
      const h = el.clientHeight || 300;
      if (w < 30 || h < 30) return;

      for (const pseudo of [null, '::before', '::after']) {
        const bg = view.getComputedStyle(el, pseudo).backgroundImage;
        if (!bg || bg === 'none' || !bg.includes('url(')) continue;
        // O estilo computado vem entre aspas; URL entre aspas pode conter parenteses (ex.: g1 "max_age(3600)")
        for (const match of bg.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/g)) {
          const rawSrc = match[1] || match[2] || match[3];
          if (!rawSrc || rawSrc.startsWith('data:') || rawSrc.includes('spacer.gif')) continue;
          const src = toAbsolute(rawSrc);
          if (mediaCache.has(src)) continue;

          if (!el.getAttribute('data-nexus-id')) {
            el.setAttribute('data-nexus-id', `nexus-media-${idCounter++}`);
          }
          const elementId = el.getAttribute('data-nexus-id');

          const item = {
            id: idCounter++,
            src,
            type: src.includes('.gif') ? 'gif' : 'img',
            title: el.title || el.innerText?.slice(0, 30) || 'Background Media',
            alt: el.title || '',
            width: w,
            height: h,
            elementId,
            originTag: 'background',
            contextualData: resolveElementContext(el, { selfUrl: src }),
          };
          mediaCache.set(src, item);
          newItems.push(item);
        }
      }
    });

    // D2. <image> dentro de SVG (ex.: midias e avatares do X)
    queryAllDeep('svg image', scanRoots).forEach((el) => {
      const href = el.getAttribute('href') || el.getAttribute('xlink:href') || '';
      if (!href || href.startsWith('data:')) return;
      const src = toAbsolute(href);
      if (!looksLikeImageUrl(src) || mediaCache.has(src)) return;
      const box = el.getBoundingClientRect();
      const w = Math.round(box.width);
      const h = Math.round(box.height);
      if (w < 25 || h < 25) return;
      if (!el.getAttribute('data-nexus-id')) {
        el.setAttribute('data-nexus-id', `nexus-media-${idCounter++}`);
      }
      const item = {
        id: idCounter++,
        src,
        type: 'img',
        title: el.closest('svg')?.getAttribute('aria-label') || '',
        titleFromPage: false,
        alt: '',
        width: w,
        height: h,
        elementId: el.getAttribute('data-nexus-id'),
        originTag: 'svg-image',
        contextualData: resolveElementContext(el, { selfUrl: src }),
        sourceDomain: window.location.hostname,
        sourceUrl: window.location.href,
        sourceTitle: document.title,
      };
      mediaCache.set(src, item);
      newItems.push(item);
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
            id: idCounter++,
            src: abs,
            type: 'video',
            title: link.title || link.innerText?.slice(0, 40) || 'Vídeo Link',
            alt: link.title || '',
            width: 1280,
            height: 720,
            elementId: link.getAttribute('data-nexus-id'),
            originTag: 'a',
            // selfUrl = abs: o proprio arquivo de video nao deve virar "link associado".
            contextualData: resolveElementContext(link, { selfUrl: abs }),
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

    // Origem em todos os itens: so <img> e SVG a preenchiam. Sem ela, "Destino" tratava os videos do
    // YouTube na propria pagina do YouTube como link externo (visto ao vivo: 17 de 28), e a chave de
    // autor por handle/nome perdia o site que a escopa.
    for (const item of newItems) {
      if (!item.sourceUrl) item.sourceUrl = window.location.href;
      if (!item.sourceDomain) item.sourceDomain = window.location.hostname;
      if (!item.sourceTitle) item.sourceTitle = document.title;
    }

    // Subframe: envia itens novos ao frame principal (o background repassa ao frame 0)
    if (!IS_TOP) {
      if (newItems.length > 0) {
        try {
          chrome.runtime.sendMessage({
            action: 'FRAME_MEDIA_ITEMS',
            items: newItems.slice(0, 200).map((item) => ({ ...item, crossOriginFrame: true, frameUrl: window.location.href })),
            frameUrl: window.location.href,
          }).catch(() => {});
        } catch {}
      }
      return newItems;
    }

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
  // Pede aos iframes da aba uma varredura completa (full) ou incremental
  function requestFrameScan(full) {
    if (!IS_TOP) return;
    try {
      chrome.runtime.sendMessage({ action: 'REQUEST_FRAME_SCAN', full: Boolean(full) }).catch(() => {});
    } catch {}
  }

  function fullScanAndSync() {
    if (isExtensionPaused || isExtensionDisabled) return;
    scanPageDOM();
    requestFrameScan(true);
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

  // Descarta do mediaCache as entradas cujo elemento saiu do DOM (rolagem infinita: Instagram,
  // Pinterest, feeds de noticias). Sem isso o Map cresce sem limite pela duracao da aba, ja que so era
  // limpo por completo num re-scan manual (audit: investigacao de congelamento do navegador, 2026-09-15).
  // Uma unica varredura (collectScanRoots + queryAllDeep) para todo o cache, nunca uma por item: cada
  // chamada de findByNexusId refaz a varredura inteira do DOM, o que tornaria a "limpeza" mais cara que
  // o vazamento que ela evita. So roda quando o cache ja passou de um tamanho que justifique o custo.
  const MEDIA_CACHE_PRUNE_THRESHOLD = 300;
  function pruneMediaCache() {
    if (mediaCache.size < MEDIA_CACHE_PRUNE_THRESHOLD) return;
    const roots = collectScanRoots();
    const presentIds = new Set(queryAllDeep('[data-nexus-id]', roots).map((el) => el.getAttribute('data-nexus-id')));
    let removed = 0;
    for (const [key, item] of mediaCache) {
      if (!item || !item.elementId) continue; // sem elementId: mantem (ex.: video de stream detectado por URL)
      if (!presentIds.has(item.elementId)) {
        mediaCache.delete(key);
        removed++;
      }
    }
    if (removed > 0) console.log(`[Nexus Extractor] Cache de mídias: ${removed} entrada(s) sem elemento na página removida(s).`);
  }

  // MutationObserver for infinite scroll feeds (Scrolller, Instagram, Erome,   // 5. MutationObserver with intelligent debounce for SPAs
  let mutationTimeout = null;
  const observer = new MutationObserver(() => {
    if (isExtensionPaused || isExtensionDisabled) return;
    if (mutationTimeout) clearTimeout(mutationTimeout);
    mutationTimeout = setTimeout(() => {
      pruneMediaCache();
      const newItems = scanPageDOM();
      if (newItems.length > 0) {
        postToDock('NEXUS_APPEND_MEDIA', { newItems });
      }
      if (IS_TOP && isInlineModeEnabled && !isExtensionDisabled) {
        injectInlineMediaBadges();
      }
      // Iframes inseridos depois (anuncios, embeds) com o dock aberto
      if (IS_TOP && isDockOpen) requestFrameScan(false);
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
      removeInlineMediaBadges();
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
      let target = elementId ? findByNexusId(elementId) : null;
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

    target.style.outline = '4px solid #fafafa';
    target.style.outlineOffset = '4px';
    // Anel escuro junto do contorno claro: visivel em paginas claras e escuras, sem brilho
    target.style.boxShadow = '0 0 0 8px rgba(0, 0, 0, 0.6)';
    target.style.transition = 'outline 0.3s ease, box-shadow 0.3s ease';

    // 3. Dynamic Frame-by-Frame Tracking Beacon HUD
    let existingBeacon = document.getElementById('nexus-peek-beacon');
    if (existingBeacon) existingBeacon.remove();

    const beacon = document.createElement('div');
    beacon.id = 'nexus-peek-beacon';
    beacon.innerHTML = `
      <div style="position:absolute; top:-38px; left:50%; transform:translateX(-50%); background:var(--nx-inj-bg); color:var(--nx-inj-text); font-weight:700; font-size:12px; font-family:sans-serif; padding:4px 10px; border-radius:6px; border:1px solid var(--nx-inj-border); box-shadow:0 4px 20px rgba(0,0,0,0.8); white-space:nowrap; display:flex; align-items:center; gap:6px; letter-spacing:0.5px;">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
        <span>Mídia encontrada</span>
      </div>
    `;
    beacon.style.cssText = `
      position: fixed !important;
      z-index: 2147483646 !important;
      pointer-events: none !important;
      border: 2px solid var(--nx-inj-text) !important;
      border-radius: 12px !important;
      box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.7) !important;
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
    let target = elementId ? findByNexusId(elementId) : null;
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
    let target = elementId ? findByNexusId(elementId) : null;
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
        // So dimensoes reais (sem os valores de reserva 300x200 nem rotulos 4K/HD)
        const realW = target.naturalWidth || target.videoWidth || (target.tagName === 'CANVAS' ? target.width : 0);
        const realH = target.naturalHeight || target.videoHeight || (target.tagName === 'CANVAS' ? target.height : 0);
        resBadge.innerText = realW && realH ? `${realW} × ${realH}` : '';
      }

      sniperCard.style.top = `${Math.max(10, rect.top + 8)}px`;
      sniperCard.style.left = `${Math.min(window.innerWidth - 180, rect.right - 140)}px`;
      sniperCard.style.display = 'flex';
    }
  });

  // O cartao ainda nao esta no documento neste ponto: buscar dentro dele (antes getElementById
  // devolvia null e o botao CAPTURAR nunca recebia o handler)
  const captureBtn = sniperCard.querySelector('#nexus-sniper-capture-btn');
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
        title: sniperHoverEl.alt || document.title || 'Mídia escolhida na página',
        titleFromPage: !sniperHoverEl.alt,
        alt: sniperHoverEl.alt || '',
        width: sniperHoverEl.naturalWidth || sniperHoverEl.clientWidth || 400,
        height: sniperHoverEl.naturalHeight || sniperHoverEl.clientHeight || 300,
        elementId: sniperHoverEl.getAttribute('data-nexus-id') || '',
        originTag: sniperHoverEl.tagName.toLowerCase(),
      };

      mediaCache.set(src, item);
      postToDock('NEXUS_SNIPER_CAPTURED', { item });

      captureBtn.style.background = 'var(--nx-inj-ok)';
      captureBtn.innerText = 'Adicionado';
      setTimeout(() => {
        captureBtn.style.background = 'var(--nx-inj-text)';
        captureBtn.innerText = 'Adicionar';
      }, 1500);
    });
  }

  // 9. Knowledge & Quote Text Selection Listener
  document.addEventListener('mouseup', () => {
    if (!IS_TOP || isExtensionPaused || isExtensionDisabled) return;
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
  // fps medido por requestVideoFrameCallback (extension/videoControls.js); sem medicao usa 30 declarados
  const videoFpsMap = new WeakMap();
  const VideoRules = self.NexusVideoControls;

  function trackVideoFps(vid) {
    if (videoFpsMap.has(vid) || typeof vid.requestVideoFrameCallback !== 'function' || !VideoRules) return;
    videoFpsMap.set(vid, null);
    let first = null;
    const onFrame = (_now, meta) => {
      if (!first) {
        first = meta;
      } else if (meta.presentedFrames - first.presentedFrames >= 10) {
        const fps = VideoRules.fpsFromSamples(first, meta);
        if (fps) {
          videoFpsMap.set(vid, fps);
          return;
        }
        first = meta;
      }
      vid.requestVideoFrameCallback(onFrame);
    };
    vid.requestVideoFrameCallback(onFrame);
  }

  // Quadro na resolucao nativa. Antes: limitado a 540 px, rotulado "4K" e em falha nao fazia nada.
  function captureNativeFrame(vid) {
    if (!vid.videoWidth || !vid.videoHeight || vid.readyState < 2) {
      return Promise.resolve({ error: 'O vídeo ainda não tem quadro carregado.' });
    }
    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Promise.resolve({ error: 'Não foi possível criar a imagem do quadro neste navegador.' });
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => {
      try {
        canvas.toBlob((blob) => {
          resolve(blob ? { blob, width: canvas.width, height: canvas.height } : { error: 'Não foi possível gerar a imagem do quadro.' });
        }, 'image/png');
      } catch {
        resolve({ error: 'O site não permite salvar este quadro (o vídeo vem de outro site).' });
      }
    });
  }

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
      background: var(--nx-inj-bg) !important;
      border: 1px solid var(--nx-inj-border) !important;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.8) !important;
      border-radius: 10px !important;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
      font-size: 12px !important;
      color: var(--nx-inj-text) !important;
      pointer-events: auto !important;
      user-select: none !important;
      opacity: 0.96 !important;
      transition: opacity 0.2s ease !important;
    `;

    trackVideoFps(vid);
    const boostCheck = VideoRules
      ? VideoRules.canBoostAudio(vid.currentSrc || vid.src || '', window.location.origin, vid.getAttribute('crossorigin'))
      : { ok: false, reason: 'Controles de vídeo indisponíveis nesta página' };
    const btnStyle = 'background:var(--nx-inj-surface); color:var(--nx-inj-text); border:1px solid var(--nx-inj-border); border-radius:4px; min-height:24px; min-width:24px; padding:2px 6px; cursor:pointer; font-size:12px; line-height:1.2; font-weight:600;';

    hud.innerHTML = `
      <span style="font-weight:700; color:var(--nx-inj-text); font-size:12px; margin-right:4px;">Vídeo</span>
      <button id="nx-step-back" style="${btnStyle}" title="Quadro anterior" aria-label="Quadro anterior">&lsaquo;</button>
      <button id="nx-step-fwd" style="${btnStyle}" title="Próximo quadro" aria-label="Próximo quadro">&rsaquo;</button>
      <button id="nx-speed" style="${btnStyle}" title="Mudar velocidade" aria-label="Mudar velocidade">${vid.playbackRate || 1}x</button>
      <button id="nx-boost" style="${btnStyle}${boostCheck.ok ? '' : ' opacity:0.45; cursor:not-allowed;'}" ${boostCheck.ok ? '' : 'disabled'} title="${escapeHtml(boostCheck.ok ? 'Aumentar volume (até 300%)' : boostCheck.reason)}" aria-label="${escapeHtml(boostCheck.ok ? 'Aumentar volume' : `Aumentar volume indisponível: ${boostCheck.reason}`)}">Volume 100%</button>
      <button id="nx-snap" style="background:var(--nx-inj-text); color:var(--nx-inj-bg); border:none; border-radius:4px; min-height:24px; padding:2px 8px; cursor:pointer; font-size:12px; line-height:1.2; font-weight:700;" title="Baixar quadro no tamanho original" aria-label="Baixar quadro no tamanho original">Quadro</button>
      <button id="nx-pip" style="${btnStyle}" title="Abrir em janela flutuante" aria-label="Abrir em janela flutuante">Janela flutuante</button>
      <button id="nx-close" style="background:transparent; color:var(--nx-inj-muted); border:none; min-height:24px; min-width:24px; padding:2px 5px; cursor:pointer; font-size:16px; line-height:1;" title="Fechar controles do vídeo" aria-label="Fechar controles do vídeo">×</button>
      <span id="nx-status" role="status" aria-live="polite" style="font-size:12px; color:var(--nx-inj-muted); margin-left:4px;"></span>
    `;

    document.body.appendChild(hud);
    activeVideoHud = hud;
    const statusEl = hud.querySelector('#nx-status');
    const setStatus = (text) => {
      if (statusEl) statusEl.textContent = text;
    };

    const stepFrames = (frames) => {
      vid.pause();
      const fps = videoFpsMap.get(vid) || (VideoRules ? VideoRules.DEFAULT_FPS : 30);
      vid.currentTime = VideoRules
        ? VideoRules.stepTime(vid.currentTime, frames, fps, vid.duration)
        : Math.max(0, vid.currentTime + frames / fps);
      setStatus(`${videoFpsMap.get(vid) ? `${fps} fps medidos` : '30 fps (estimado)'}`);
    };
    hud.querySelector('#nx-step-back').onclick = (e) => {
      e.stopPropagation();
      stepFrames(-1);
    };
    hud.querySelector('#nx-step-fwd').onclick = (e) => {
      e.stopPropagation();
      stepFrames(1);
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
      if (!boostCheck.ok) {
        setStatus(boostCheck.reason);
        return;
      }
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
        boostBtn.innerText = `Volume ${Math.round(currBoost * 100)}%`;
        boostBtn.style.color = currBoost > 1.0 ? 'var(--nx-inj-text)' : 'var(--nx-inj-muted)';
      } catch (err) {
        console.warn('Audio booster aviso:', err);
      }
    };
    hud.querySelector('#nx-snap').onclick = (e) => {
      e.stopPropagation();
      captureNativeFrame(vid).then((result) => {
        if (result.error) {
          setStatus(result.error);
          return;
        }
        const url = URL.createObjectURL(result.blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `nexus_frame_${result.width}x${result.height}_${Math.floor((vid.currentTime || 0) * 1000)}ms.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setStatus(`Quadro ${result.width}x${result.height} salvo`);
      });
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
      // O iframe foi descarregado junto com o container: o proximo mount reenvia NEXUS_DOCK_MOUNTED.
      resetDockReady();
      setMiningState(false);
      setSniperState(false);
      setFocusState(false);
      // Mensagens de estado geradas acima nao tem destinatario (iframe descarregado).
      dockMessageQueue = [];
      return;
    }

    const wantsOpen = forceOpen !== null ? forceOpen : !isDockOpen;
    if (wantsOpen && !isDockModeEnabled) {
      // Toggle "Dock" desligado no popup: nenhuma abertura (atalho, comando ou popup)
      console.info('[Nexus] Dock desativado nas preferencias do popup.');
      return;
    }
    isDockOpen = wantsOpen;
    if (isDockOpen) {
      ensureInitialized();
      if (!document.getElementById('nexus-extractor-container')) {
        // Inserir o container (re)carrega o iframe: aguardar novo NEXUS_DOCK_MOUNTED.
        resetDockReady();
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
      resetDockReady();
      setMiningState(false);
      setSniperState(false);
      setFocusState(false);
      dockMessageQueue = [];
      return;
    }
    postToDock('NEXUS_TOGGLE_DOCK', { isOpen: isDockOpen });
  }

  // 12b. Extrator de Alta Precisao para Dossie Investigativo no Contexto da Pagina Host
  async function extractHostPageForDossier(method = 'main-content', customSelectionText = '') {
    try {
      const currentUrl = window.location.href;
      const hostname = window.location.hostname.toLowerCase();
      let title = document.title || 'Pagina sem titulo';
      let author = '';
      let authorProfileUrl = '';
      let publishedAt = '';
      let cleanParagraphs = [];
      let headings = [];
      let mediaUrls = [];
      let links = [];

      // 1. Metodo de selecao direta de texto
      if (method === 'selection') {
        const selText = (customSelectionText || window.getSelection()?.toString() || '').trim();
        if (selText) {
          cleanParagraphs = selText.split('\n\n').map(p => p.trim()).filter(p => p.length > 10);
        }
      } else {
        // 2. Extracao especializada por plataforma real: tenta primeiro o modulo compartilhado
        // (src/services/capture/socialAndMediaPlatformAdapters.ts, mesmo usado pelo modo
        // simulador web) via import() dinamico do chunk gerado pelo Vite — assim os dois modos
        // param de precisar manter duas copias manuais da mesma logica em sincronia (relatorio
        // 02 §2). Se o import falhar (ex.: chunk ausente numa extensao instalada de outra forma)
        // ou o site nao for reconhecido pelo modulo, cai para a logica local abaixo, inalterada:
        // zero risco de regressao mesmo se o modulo compartilhado tiver algum problema.
        let sharedAdapterMatched = false;
        try {
          const sharedModuleUrl = chrome.runtime.getURL('assets/socialAndMediaPlatformAdapters.js');
          const sharedAdapters = await import(sharedModuleUrl);
          const shared = sharedAdapters.extractFromSpecializedPlatform(document, currentUrl);
          if (shared && shared.isPlatformMatched) {
            title = shared.title || title;
            author = shared.author || author;
            authorProfileUrl = shared.authorProfileUrl || authorProfileUrl;
            publishedAt = shared.publishedAt || publishedAt;
            cleanParagraphs = shared.cleanParagraphs || [];
            headings = shared.headings || [];
            // Mantem a autoria por midia (o Facebook a fornece por post); antes so src/alt passavam.
            mediaUrls = (shared.mediaUrls || []).map((m) => ({
              src: m.src,
              alt: m.alt,
              author: m.author,
              authorProfileUrl: m.authorProfileUrl,
              postUrl: m.postUrl,
            }));
            sharedAdapterMatched = true;
          }
        } catch (err) {
          console.warn('[Nexus Content] Adapter compartilhado indisponivel, usando logica local:', err);
        }

        // SINCRONIA (fallback local, so roda se o modulo compartilhado nao pegou o site acima):
        // estes ramos espelham src/services/capture/socialAndMediaPlatformAdapters.ts
        // (extractFromSpecializedPlatform / extractGenericStreamingData). Qualquer mudanca de
        // seletor, dominio ou regra de fallback deve ser aplicada nos dois arquivos.
        if (sharedAdapterMatched) {
          // já preenchido acima pelo módulo compartilhado
        } else if (matchesHost(hostname, 'twitter.com') || matchesHost(hostname, 'x.com')) {
          const tweets = Array.from(document.querySelectorAll('article[data-testid="tweet"]'));
          tweets.forEach((tweet, idx) => {
            const userEl = tweet.querySelector('[data-testid="User-Name"]');
            const userText = (userEl?.innerText || '').replace(/\s+/g, ' ').trim();
            const textEl = tweet.querySelector('[data-testid="tweetText"]');
            const tweetText = textEl?.innerText?.trim() || '';
            const timeEl = tweet.querySelector('time[datetime]');
            const timeStr = timeEl?.getAttribute('datetime') || timeEl?.innerText?.trim() || '';

            if (idx === 0) {
              author = userText;
              authorProfileUrl = tweet.querySelector('[data-testid="User-Name"] a[href]')?.href || '';
              publishedAt = timeStr;
              if (tweetText) title = `Publicacao no X: "${tweetText.slice(0, 80)}..."`;
            }

            if (tweetText) {
              cleanParagraphs.push(`[Post de ${userText || 'Usuario'}]: ${tweetText}`);
            }

            tweet.querySelectorAll('img[src*="pbs.twimg.com/media"]').forEach(img => {
              let src = img.src || img.getAttribute('src') || '';
              if (src) {
                src = src.includes('?') ? src.replace(/name=[a-zA-Z0-9]+/, 'name=orig') : `${src}?name=orig`;
                mediaUrls.push({ src, alt: img.alt || 'Foto do Twitter' });
              }
            });
          });
          headings = ['Publicacao Principal', 'Respostas e Threads'];
        } else if (matchesHost(hostname, 'youtube.com') || matchesHost(hostname, 'youtu.be')) {
          const titleEl = document.querySelector('h1.ytd-watch-metadata yt-formatted-string, #title h1, h1.title');
          if (titleEl) title = titleEl.innerText?.trim() || title;
          const channelEl = document.querySelector('#channel-name a, #owner #text a, ytd-channel-name a');
          author = channelEl?.innerText?.trim() || '';
          authorProfileUrl = channelEl?.href || '';
          const descEl = document.querySelector('#description-inline-expander, #description');
          const descText = descEl?.innerText?.trim() || '';
          const infoEl = document.querySelector('#info-strings yt-formatted-string, #metadata-line');
          publishedAt = infoEl?.innerText?.trim() || '';

          cleanParagraphs.push(`Titulo do Video: ${title}`);
          if (author) cleanParagraphs.push(`Canal: ${author}`);
          if (publishedAt) cleanParagraphs.push(`Transmissao / Data: ${publishedAt}`);
          if (descText) {
            const descLines = descText.split('\n').map(l => l.trim()).filter(l => l.length > 20);
            cleanParagraphs.push(...descLines);
          }

          let vId = '';
          try {
            const u = new URL(currentUrl);
            vId = u.searchParams.get('v') || '';
            if (!vId && currentUrl.includes('/shorts/')) {
              vId = currentUrl.split('/shorts/')[1]?.split('/')[0]?.split('?')[0];
            }
          } catch {}
          if (vId) {
            mediaUrls.push({ src: `https://i.ytimg.com/vi/${vId}/maxresdefault.jpg`, alt: `Miniatura do Video ${title}` });
          }
          headings = [title, 'Descricao do Video'];
        } else if (matchesHost(hostname, 'reddit.com')) {
          const postTitleEl = document.querySelector('h1[slot="title"], shreddit-post h1, [data-testid="post-title"], h1');
          const postTitle = postTitleEl?.innerText?.trim() || '';
          if (postTitle) title = postTitle;
          const authorEl = document.querySelector('a[href*="/user/"], [author]');
          author = authorEl?.innerText?.trim() || '';
          authorProfileUrl = authorEl?.href || '';
          const postBodyEl = document.querySelector('div[slot="text-body"], .post-body');
          const bodyText = postBodyEl?.innerText?.trim() || '';

          // Sem titulo real nao ha paragrafo placeholder (pagina de verificacao/login cai no minerador generico).
          if (postTitle) cleanParagraphs.push(`Titulo do Topico: ${postTitle}`);
          if (bodyText) cleanParagraphs.push(`Conteudo do Post: ${bodyText}`);

          document.querySelectorAll('shreddit-comment, div[data-testid="comment"]').forEach((c, idx) => {
            if (idx < 6) {
              const cAuthor = c.querySelector('a[href*="/user/"]')?.innerText?.trim() || `Usuario ${idx + 1}`;
              const cText = c.querySelector('p, div[slot="comment"]')?.innerText?.trim();
              if (cText && cText.length > 15) {
                cleanParagraphs.push(`[Comentario de ${cAuthor}]: ${cText}`);
              }
            }
          });
          headings = [title, 'Debate no Reddit'];
        } else if (matchesHost(hostname, 'facebook.com') || matchesHost(hostname, 'fb.watch') || matchesHost(hostname, 'fb.com')) {
          const posts = Array.from(document.querySelectorAll('[role="feed"] [role="article"], div[role="article"]')).slice(0, 8);
          posts.forEach((post, idx) => {
            const authorEl = post.querySelector('h2 strong, h3 strong, h4 strong, a[role="link"] strong');
            const authorText = authorEl?.innerText?.trim() || '';
            if (idx === 0 && authorText) {
              author = authorText;
              authorProfileUrl = (authorEl?.closest('a[href]') || post.querySelector('h2 a[href], h3 a[href], h4 a[href]'))?.href || '';
            }

            const postTexts = [];
            post.querySelectorAll('div[dir="auto"]').forEach(el => {
              const t = el.innerText?.trim() || '';
              if (t.length > 20 && !postTexts.includes(t)) postTexts.push(t);
            });
            if (postTexts.length > 0) {
              cleanParagraphs.push(`[Post Facebook de ${authorText || 'Usuario'}]: ${postTexts.join('\n')}`);
            }
          });
          headings = ['Publicacoes do Facebook'];
        } else if (matchesHost(hostname, 'instagram.com')) {
          const captionEl = document.querySelector('h1, span._aacl, [role="dialog"] ul li span');
          const caption = captionEl?.innerText?.trim() || '';
          const authorEl = document.querySelector('header h2, header a, a[class*="username"]');
          author = authorEl?.innerText?.trim() || '';
          authorProfileUrl = (authorEl?.href || authorEl?.closest('a[href]')?.href || authorEl?.querySelector('a[href]')?.href) || '';
          if (caption || author) {
            if (author) {
              title = `Publicacao Instagram por ${author}`;
              cleanParagraphs.push(`Autor: ${author}`);
            }
            if (caption) cleanParagraphs.push(`Legenda: ${caption}`);
            headings = [title];
          }
        } else if (matchesHost(hostname, 'pinterest.com') || /(^|\.)pinterest\.[a-z.]+$/.test(hostname)) {
          document.querySelectorAll('img[src*="pinimg.com"]').forEach(img => {
            const src = (img.src || img.getAttribute('src') || '').replace(/\/(236x|474x|736x)\//, '/originals/');
            if (src) mediaUrls.push({ src, alt: img.alt || 'Pin' });
          });
          const pinTitleEl = document.querySelector('h1, [data-test-id="pin-title"]');
          const pinTitle = pinTitleEl?.innerText?.trim() || '';
          const pinDescEl = document.querySelector('[data-test-id="pin-description"], [data-test-id="rich-pin-description"]');
          const pinDesc = pinDescEl?.innerText?.trim() || '';
          if (pinTitle) {
            title = pinTitle;
            cleanParagraphs.push(pinTitle);
          }
          if (pinDesc) cleanParagraphs.push(pinDesc);
          if (cleanParagraphs.length > 0) headings = [title];
        } else if (matchesHost(hostname, 'onlyfans.com')) {
          const nameEl = document.querySelector('.b-profile__name, .b-username, h1, .g-user-name');
          const name = nameEl?.innerText?.trim() || '';
          const bioEl = document.querySelector('.b-profile__text, .b-user-info__text, .profile-description');
          const bio = bioEl?.innerText?.trim() || '';
          const postTexts = Array.from(document.querySelectorAll('.b-post__text, .post_text'))
            .map(p => (p.innerText || '').trim())
            .filter(t => t.length > 10)
            .slice(0, 5);
          if (name || bio || postTexts.length > 0) {
            if (name) {
              author = name;
              title = `Perfil OnlyFans: ${name}`;
              cleanParagraphs.push(`Perfil: ${name}`);
            }
            if (bio) cleanParagraphs.push(`Biografia: ${bio}`);
            postTexts.forEach(t => cleanParagraphs.push(`Post: ${t}`));
            headings = [name || title, 'Publicacoes'];
          }
          document.querySelectorAll('img[src*="onlyfans.com"]').forEach(img => {
            const src = img.src || '';
            if (src && !src.includes('avatar') && !src.includes('header')) {
              mediaUrls.push({ src, alt: 'Midia OnlyFans' });
            }
          });
        } else if (matchesHost(hostname, 'pornhub.com')) {
          const titleEl = document.querySelector('h1.inlineFree, h1.title, .title-container h1');
          if (titleEl) title = titleEl.innerText?.trim() || title;
          const authorEl = document.querySelector('.usernameWrap a, a.bolded, .userInfo a');
          author = authorEl?.innerText?.trim() || '';
          authorProfileUrl = authorEl?.href || '';
          const viewsEl = document.querySelector('.views .count');
          const views = viewsEl?.innerText?.trim() || '';
          cleanParagraphs.push(`Titulo: ${title}`);
          if (author) cleanParagraphs.push(`Criador: ${author}`);
          if (views) cleanParagraphs.push(`Visualizacoes: ${views}`);
          const cats = Array.from(document.querySelectorAll('.categoriesWrapper a, .tagsWrapper a'))
            .map(a => a.innerText?.trim()).filter(Boolean);
          if (cats.length > 0) cleanParagraphs.push(`Categorias: ${cats.join(', ')}`);
          headings = [title, 'Tags e Categorias'];
        }

        // Se nao identificou via adaptadores ou tiver poucos paragrafos, usar o minerador do DOM
        if (cleanParagraphs.length === 0) {
          const mainEl = document.querySelector('article, [role="main"], main, #content, .post-content') || document.body;
          mainEl.querySelectorAll('p, li, blockquote').forEach(el => {
            const t = (el.innerText || '').replace(/\s+/g, ' ').trim();
            if (t.length >= 35 && !cleanParagraphs.includes(t)) {
              cleanParagraphs.push(t);
            }
          });
        }

        // Fallback de reprodutor de video: somente como complemento quando o texto principal e escasso
        // (espelha extractGenericStreamingData no TS; nunca substitui paragrafos reais do artigo)
        const genericTextLength = cleanParagraphs.join('\n\n').length;
        const playerVideos = Array.from(document.querySelectorAll('video'));
        if (genericTextLength < 200 && (playerVideos.length > 0 || document.querySelector('[data-video-player]'))) {
          playerVideos.forEach((vid, idx) => {
            const poster = vid.poster || '';
            const vSrc = vid.currentSrc || vid.src || '';
            if (poster && !poster.startsWith('data:') && !poster.startsWith('blob:')) {
              mediaUrls.push({ src: poster, alt: `Poster do Video ${idx + 1}` });
            }
            if (vSrc && !vSrc.startsWith('blob:')) {
              mediaUrls.push({ src: vSrc, alt: `Stream do Video ${idx + 1}` });
            }
            if (vid.videoWidth && vid.videoHeight) {
              cleanParagraphs.push(`Reprodutor ${idx + 1}: Resolucao ${vid.videoWidth}x${vid.videoHeight}`);
            }
          });
          const descMeta = document.querySelector('meta[name="description"]')?.getAttribute('content')?.trim();
          if (descMeta && !cleanParagraphs.includes(`Descricao: ${descMeta}`)) {
            cleanParagraphs.push(`Descricao: ${descMeta}`);
          }
        }
      }

      // Headings
      if (headings.length === 0) {
        document.querySelectorAll('h1, h2, h3').forEach(h => {
          const t = (h.innerText || '').trim();
          if (t && t.length > 3 && !headings.includes(t)) headings.push(t);
        });
      }

      // Coletar midias recentes do cache ou da pagina
      if (mediaUrls.length === 0 && mediaCache.size > 0) {
        const topMedia = Array.from(mediaCache.values()).slice(0, 10);
        topMedia.forEach(m => {
          mediaUrls.push({ src: m.src, alt: m.title || m.alt });
        });
      }

      const content = cleanParagraphs.join('\n\n');
      const sourceQuality = cleanParagraphs.length >= 5 ? 'high' : cleanParagraphs.length >= 2 ? 'medium' : 'low';

      // Motivo explicito quando nao ha texto (em vez de usar o titulo como "conteudo")
      let emptyReason;
      if (content.length <= 10) {
        const bodyTextLength = (document.body?.innerText || '').trim().length;
        const looksBlocked =
          /captcha|challenge|cf_chl|verify|login|signin|entrar/i.test(`${currentUrl} ${document.title}`) || bodyTextLength < 120;
        emptyReason = method === 'selection'
          ? 'Nenhum texto selecionado na página'
          : looksBlocked
            ? 'A página parece ser uma verificação anti-robô ou exige login: nenhum texto legível foi encontrado'
            : 'Nenhum parágrafo legível encontrado na página';
      }

      return {
        emptyReason,
        title: title || document.title || '',
        author: author || undefined,
        authorProfileUrl: authorProfileUrl || undefined,
        publishedAt: publishedAt || undefined,
        domain: hostname,
        url: currentUrl,
        language: (document.documentElement.lang || '').split('-')[0].toLowerCase() || undefined,
        content,
        cleanParagraphs,
        headings: headings.slice(0, 15),
        links: links.slice(0, 20),
        tables: [],
        images: mediaUrls.slice(0, 15),
        sourceQuality,
        captureMethod: method,
        capturedAt: new Date().toISOString(),
      };
    } catch (err) {
      console.warn('[Nexus Content] Erro ao extrair pagina host:', err);
      return null;
    }
  }

  // 13. Listen to postMessage from React Iframe
  const EXTENSION_ORIGIN = new URL(chrome.runtime.getURL('')).origin;
  window.addEventListener('message', (event) => {
    // Aceitar somente mensagens do proprio iframe do dock (a pagina host nao pode forjar comandos)
    if (event.origin !== EXTENSION_ORIGIN) return;
    if (!iframe || !iframe.contentWindow || event.source !== iframe.contentWindow) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    if (isExtensionDisabled && data.type !== 'NEXUS_TOGGLE_EXTENSION_PAUSE') return;

    switch (data.type) {
      case 'NEXUS_REQUEST_PAGE_CAPTURE': {
        extractHostPageForDossier(data.method || 'main-content', data.customSelectionText).then((payload) => {
          postToDock('NEXUS_PAGE_CAPTURED_DATA', {
            payload,
            requestId: data.requestId,
            reason: payload?.emptyReason,
            success: Boolean(payload && payload.content && payload.content.length > 10),
          });
        });
        break;
      }

      case 'NEXUS_TOGGLE_LENS':
        toggleNexusLens();
        break;

      case 'NEXUS_ACTIVATE_LENS_ON_MEDIA':
        if (data.mediaUrl) {
          const match = Array.from(document.querySelectorAll('img, video')).find(
            (m) => m.src === data.mediaUrl || m.currentSrc === data.mediaUrl
          );
          if (match) {
            activateNexusLensOnElement(match);
            break;
          }
        }
        toggleNexusLens(true);
        break;

      case 'NEXUS_DOCK_MOUNTED':
        dockReady = true;
        flushDockQueue();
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
              width: `${Math.max(320, rect.width + data.dx)}px`,
              height: `${Math.max(400, rect.height + data.dy)}px`,
            });
          } else if (data.direction === 'sw') {
            setContainerStyles({
              width: `${Math.max(320, rect.width - data.dx)}px`,
              height: `${Math.max(400, rect.height + data.dy)}px`,
              left: `${rect.left + data.dx}px`,
              right: 'auto',
            });
          } else if (data.direction === 's') {
            setContainerStyles({
              height: `${Math.max(400, rect.height + data.dy)}px`,
            });
          } else if (data.direction === 'e') {
            setContainerStyles({
              width: `${Math.max(320, rect.width + data.dx)}px`,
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

      // Estilos computados reais do elemento para o CSS->Tailwind do Inspector (RF-DEV-02)
      case 'NEXUS_GET_COMPUTED_STYLES': {
        const target = data.elementId ? findByNexusId(data.elementId) : null;
        if (!target) {
          postToDock('NEXUS_COMPUTED_STYLES', {
            requestId: data.requestId,
            error: 'A mídia não está mais na página (o site a removeu ou recarregou).',
          });
          break;
        }
        const cs = (target.ownerDocument.defaultView || window).getComputedStyle(target);
        const styles = {};
        [
          'display', 'position', 'width', 'height', 'maxWidth', 'aspectRatio', 'objectFit', 'objectPosition',
          'borderRadius', 'boxShadow', 'opacity', 'filter', 'mixBlendMode', 'transform', 'margin', 'padding',
          'alignItems', 'justifyContent', 'backgroundColor', 'borderWidth', 'borderColor', 'borderStyle',
        ].forEach((prop) => {
          const value = cs[prop];
          if (value && value !== 'none' && value !== 'normal' && value !== 'auto') styles[prop] = String(value);
        });
        postToDock('NEXUS_COMPUTED_STYLES', { requestId: data.requestId, styles, tagName: target.tagName.toLowerCase() });
        break;
      }
    }
  });

  // 14. Keyboard shortcut: Alt + X to toggle dock
  // Fase de captura: sem isso, um <select>/<input> nativo focado na pagina (ex.: uma busca do site)
  // consome Alt+X internamente antes do evento chegar aqui, e o atalho parece "quebrado" so as vezes
  // (mesmo padrao ja usado no Alt+S abaixo; investigacao do atalho Alt+X quebrado, 2026-09-15).
  window.addEventListener('keydown', (e) => {
    if (!IS_TOP) return;
    if (e.altKey && (e.key === 'x' || e.key === 'X')) {
      if (isExtensionDisabled) return;
      e.preventDefault();
      ensureInitialized();
      toggleDock();
    }
    // Ctrl/Cmd+K com o dock aberto abre a paleta mesmo com o foco na pagina (antes so funcionava
    // com o foco dentro do iframe do dock)
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K') && isDockOpen && !isExtensionDisabled) {
      e.preventDefault();
      postToDock('NEXUS_OPEN_COMMAND_PALETTE', {});
    }
  }, true);

  // 14.1 Botao Nexus sobre midias (openspec/changes/ux-phase1-honest-main-path).
  // Antes: um botao injetado dentro de cada imagem/video, com position:relative forcado no elemento do site.
  // Agora: um unico elemento fixo que aparece so com o mouse sobre uma midia e nao altera o layout da pagina.
  let hoverToolbar = null;
  let hoverTarget = null;
  let hoverHideTimer = null;
  let hoverListenersAttached = false;

  function removeInlineMediaBadges() {
    if (hoverToolbar) hoverToolbar.remove();
    hoverToolbar = null;
    hoverTarget = null;
    document.querySelectorAll('.nexus-inline-badge-container').forEach((el) => el.remove());
  }

  function showInlineToast(container, message) {
    const toast = document.createElement('div');
    toast.className = 'nexus-inline-toast';
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 2200);
  }

  function isEligibleHoverMedia(el) {
    if (!el || (el.tagName !== 'IMG' && el.tagName !== 'VIDEO')) return false;
    if (el.closest('#nexus-extractor-container, #nexus-sniper-card, #nexus-lens-host, .nexus-inline-badge-container')) return false;
    const rect = el.getBoundingClientRect();
    const minSide = el.tagName === 'VIDEO' ? 90 : 64;
    if (rect.width < minSide || rect.height < minSide) return false;
    return Boolean(el.currentSrc || el.src || el.getAttribute('src'));
  }

  // Item de midia para "Descobrir origem" a partir de um <img> ou <video> da pagina.
  // Imagem: item ja varrido (mediaCache) ou um item minimo da pagina. Video: capa ou quadro atual como
  // imagem investigada; null quando nenhum dos dois esta disponivel.
  function buildOriginItemForElement(el) {
    if (!el) return null;
    const pageFields = {
      title: document.title || 'Mídia da página',
      titleFromPage: true,
      sourceUrl: window.location.href,
      sourceDomain: window.location.hostname,
    };
    if (el.tagName === 'VIDEO') {
      const videoSrc = el.currentSrc || el.src || '';
      let still = '';
      try {
        if (el.poster) still = new URL(el.poster, window.location.href).href;
      } catch {}
      if (!still && el.videoWidth > 0 && el.videoHeight > 0) {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = el.videoWidth;
          canvas.height = el.videoHeight;
          canvas.getContext('2d').drawImage(el, 0, 0, canvas.width, canvas.height);
          // Lanca SecurityError em video de outra origem sem CORS
          still = canvas.toDataURL('image/jpeg', 0.9);
        } catch {
          still = '';
        }
      }
      if (!still) return null;
      const cached = (videoSrc && mediaCache.get(videoSrc)) || null;
      return {
        ...(cached || { id: 'origin_' + Date.now(), ...pageFields }),
        src: still,
        thumbSrc: still,
        videoUrl: (cached && cached.videoUrl) || (/^https?:\/\//i.test(videoSrc) ? videoSrc : undefined),
        type: 'video',
      };
    }
    const src = el.currentSrc || el.src || el.getAttribute('src') || '';
    if (!src) return null;
    const cached = mediaCache.get(src) || (el.src && mediaCache.get(el.src)) || null;
    return cached || { id: 'origin_' + Date.now(), src, type: 'img', ...pageFields };
  }

  function makeHoverAction(label, svgPath, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nexus-inline-act-btn';
    btn.setAttribute('aria-label', label);
    btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${svgPath}</svg><span>${label}</span>`;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (hoverTarget) onClick(hoverTarget, btn);
    });
    return btn;
  }

  function positionHoverToolbar() {
    if (!hoverToolbar || !hoverTarget || !document.documentElement.contains(hoverTarget)) {
      hideHoverToolbar(true);
      return;
    }
    const rect = hoverTarget.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) {
      hideHoverToolbar(true);
      return;
    }
    const width = hoverToolbar.offsetWidth || 36;
    hoverToolbar.style.setProperty('top', `${Math.max(6, rect.top + 8)}px`, 'important');
    hoverToolbar.style.setProperty('left', `${Math.max(6, Math.min(window.innerWidth - width - 6, rect.right - width - 8))}px`, 'important');
  }

  function hideHoverToolbar(immediate) {
    clearTimeout(hoverHideTimer);
    const doHide = () => {
      if (!hoverToolbar) return;
      hoverToolbar.style.setProperty('display', 'none', 'important');
      hoverToolbar.querySelector('.nexus-inline-accordion-bar')?.classList.remove('is-open');
      const trigger = hoverToolbar.querySelector('.nexus-inline-trigger-btn');
      if (trigger) trigger.style.display = 'flex';
      hoverTarget = null;
    };
    if (immediate) doHide();
    else hoverHideTimer = setTimeout(doHide, 350);
  }

  function ensureHoverToolbar() {
    if (hoverToolbar && document.documentElement.contains(hoverToolbar)) return hoverToolbar;
    const box = document.createElement('div');
    box.className = 'nexus-inline-badge-container';
    box.style.setProperty('display', 'none', 'important');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'nexus-inline-trigger-btn';
    trigger.setAttribute('aria-label', 'Ações do Nexus para esta mídia');
    trigger.title = 'Ações do Nexus para esta mídia (Alt+clique para recortar)';
    trigger.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9 12 2"></polygon></svg>';

    const bar = document.createElement('div');
    bar.className = 'nexus-inline-accordion-bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Ações do Nexus');

    bar.appendChild(makeHoverAction('Baixar', '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>', (el) => {
      const src = el.currentSrc || el.src;
      if (!src) return;
      if (el.tagName === 'VIDEO' && (!src.startsWith('http') || src.startsWith('blob:'))) {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = el.videoWidth || 1280;
          canvas.height = el.videoHeight || 720;
          canvas.getContext('2d').drawImage(el, 0, 0, canvas.width, canvas.height);
          canvas.toBlob((blob) => {
            if (!blob) return showInlineToast(box, 'Este vídeo não permite baixar o quadro.');
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'nexus-quadro-' + Date.now() + '.png';
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 10000);
            showInlineToast(box, 'Quadro do vídeo baixado');
          }, 'image/png');
        } catch {
          showInlineToast(box, 'Este vídeo não permite baixar o quadro.');
        }
        return;
      }
      const a = document.createElement('a');
      a.href = src;
      a.download = (el.tagName === 'VIDEO' ? 'nexus-video-' : 'nexus-imagem-') + Date.now();
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      a.remove();
      showInlineToast(box, 'Download iniciado');
    }));

    // Descobrir origem: abre o modal de investigacao do Painel Nexus na aba "Buscar na web" com esta midia
    // (openspec/changes/ux-phase3-task-navigation, tarefa 2.1). Nenhuma busca comeca sem o clique do usuario.
    bar.appendChild(makeHoverAction('Descobrir origem', '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>', (el) => {
      const item = buildOriginItemForElement(el);
      if (!item) {
        // Video sem capa e sem quadro legivel: mantem o recorte sobre o elemento
        activateNexusLensOnElement(el);
        hideHoverToolbar(true);
        return;
      }
      ensureInitialized();
      toggleDock(true);
      if (!isDockOpen) {
        showInlineToast(box, 'O Painel Nexus está desligado nas preferências da extensão.');
        return;
      }
      // postToDock enfileira ate NEXUS_DOCK_MOUNTED quando o painel acabou de ser montado
      postToDock('NEXUS_OPEN_DOSSIER_DIRECT', { item, initialTab: 'reverse-search' });
      hideHoverToolbar(true);
    }));

    bar.appendChild(makeHoverAction('Copiar link', '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>', (el) => {
      const src = el.currentSrc || el.src;
      if (!src) return;
      navigator.clipboard.writeText(src).then(
        () => showInlineToast(box, 'Link copiado'),
        () => showInlineToast(box, 'Não foi possível copiar')
      );
    }));

    const pipBtn = makeHoverAction('Janela flutuante', '<rect x="2" y="3" width="20" height="14" rx="2"/><rect x="12" y="9" width="8" height="6" rx="1"/>', async (el) => {
      try {
        if (document.pictureInPictureElement) await document.exitPictureInPicture();
        else await el.requestPictureInPicture();
      } catch {
        showInlineToast(box, 'Este vídeo não permite janela flutuante');
      }
    });
    pipBtn.dataset.videoOnly = 'true';
    bar.appendChild(pipBtn);

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'nexus-inline-close-btn';
    close.setAttribute('aria-label', 'Fechar ações');
    close.title = 'Fechar ações';
    close.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
    close.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      bar.classList.remove('is-open');
      trigger.style.display = 'flex';
      positionHoverToolbar();
    });
    bar.appendChild(close);

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (!hoverTarget) return;
      if (e.altKey) {
        activateNexusLensOnElement(hoverTarget);
        hideHoverToolbar(true);
        return;
      }
      pipBtn.style.display = hoverTarget.tagName === 'VIDEO' ? 'flex' : 'none';
      trigger.style.display = 'none';
      bar.classList.add('is-open');
      positionHoverToolbar();
    });

    box.addEventListener('mouseenter', () => clearTimeout(hoverHideTimer));
    box.addEventListener('mouseleave', () => hideHoverToolbar(false));
    box.appendChild(trigger);
    box.appendChild(bar);
    document.body.appendChild(box);
    hoverToolbar = box;
    return box;
  }

  function injectInlineMediaBadges() {
    if (!IS_TOP) return;
    if (isExtensionDisabled || !isInlineModeEnabled) return;
    if (hoverListenersAttached) return;
    hoverListenersAttached = true;

    document.addEventListener('mouseover', (e) => {
      if (!isInlineModeEnabled || isExtensionDisabled || isExtensionPaused || isSniperMode) return;
      const target = e.target && e.target.closest ? e.target.closest('img, video') : null;
      if (!isEligibleHoverMedia(target)) return;
      clearTimeout(hoverHideTimer);
      const box = ensureHoverToolbar();
      if (hoverTarget !== target) {
        box.querySelector('.nexus-inline-accordion-bar')?.classList.remove('is-open');
        const trigger = box.querySelector('.nexus-inline-trigger-btn');
        if (trigger) trigger.style.display = 'flex';
      }
      hoverTarget = target;
      box.style.setProperty('display', 'flex', 'important');
      positionHoverToolbar();
    }, true);

    document.addEventListener('mouseout', (e) => {
      if (!hoverTarget) return;
      const to = e.relatedTarget;
      if (to && hoverToolbar && hoverToolbar.contains(to)) return;
      if (e.target === hoverTarget || (e.target && e.target.contains && e.target.contains(hoverTarget))) hideHoverToolbar(false);
    }, true);

    window.addEventListener('scroll', () => { if (hoverTarget) positionHoverToolbar(); }, { passive: true, capture: true });
    window.addEventListener('resize', () => { if (hoverTarget) positionHoverToolbar(); }, { passive: true });
  }
  // ----------------------------------------------------
  // 14b. NEXUS LENS: Isolated Global Shadow DOM Screen Snip & Origin Dossier
  // ----------------------------------------------------
  let nexusLensHost = null;
  let nexusLensShadow = null;
  // Shadow fechado: a pagina nao alcanca a UI do Lens. So os testes E2E (chrome.storage.local.nexus_e2e) usam modo aberto.
  let nexusE2EMode = false;
  let isLensActive = false;
  let currentSelectionBox = null;
  let currentCroppedDataUrl = null;

  function ensureNexusLensHost() {
    if (nexusLensHost && document.documentElement.contains(nexusLensHost)) {
      return nexusLensShadow;
    }

    const existing = document.getElementById('nexus-lens-host');
    if (existing) existing.remove();

    nexusLensHost = document.createElement('div');
    nexusLensHost.id = 'nexus-lens-host';
    nexusLensHost.style.cssText = 'all: initial !important; position: fixed !important; top: 0 !important; left: 0 !important; width: 0 !important; height: 0 !important; z-index: 2147483647 !important; pointer-events: none !important;';

    nexusLensShadow = nexusLensHost.attachShadow({ mode: nexusE2EMode ? 'open' : 'closed' });

    const style = document.createElement('style');
    style.textContent = `
      /* Paleta unica da interface injetada (mesmos valores de extension/styles.css) */
      :host {
        --nx-inj-bg: #09090b;
        --nx-inj-surface: #18181b;
        --nx-inj-surface-hover: #27272a;
        --nx-inj-border: #3f3f46;
        --nx-inj-text: #fafafa;
        --nx-inj-muted: #a1a1aa;
        --nx-inj-focus: #fafafa;
        --nx-inj-warn: #fbbf24;
        --nx-inj-danger: #f87171;
        --nx-inj-ok: #34d399;
      }
      * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 0; }
      button:focus-visible, a:focus-visible {
        outline: 2px solid var(--nx-inj-focus); outline-offset: 2px;
      }
      .nexus-lens-overlay {
        position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
        z-index: 2147483647; cursor: crosshair; user-select: none;
        background: rgba(0, 0, 0, 0.5); pointer-events: auto;
      }
      .nexus-lens-hint {
        position: fixed; top: 16px; left: 50%; transform: translateX(-50%);
        background: var(--nx-inj-surface); border: 1px solid var(--nx-inj-border);
        color: var(--nx-inj-text); padding: 8px 18px; border-radius: 9999px;
        font-size: 13px; font-weight: 600; display: flex; align-items: center; gap: 10px;
        box-shadow: 0 10px 30px rgba(0,0,0,0.6);
        z-index: 2147483647; pointer-events: auto; user-select: none;
      }
      .nexus-lens-hint-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--nx-inj-text); animation: pulse 1.5s infinite; }
      @keyframes pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.5; transform: scale(0.85); } }
      .nexus-lens-box {
        position: absolute; border: 1.5px solid rgba(255, 255, 255, 0.85);
        border-radius: 12px; pointer-events: auto;
        box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.55);
        transition: border-color 0.15s ease;
      }
      .nexus-lens-box.is-resizing {
        border-color: var(--nx-inj-text);
      }
      .nexus-lens-move-surface {
        position: absolute; inset: 12px; cursor: move; z-index: 10; background: transparent;
      }
      .nexus-handle {
        position: absolute; background: transparent; user-select: none;
      }
      .corner-handle {
        width: 22px; height: 22px; z-index: 25;
      }
      .corner-handle.corner-tl { top: -6px; left: -6px; cursor: nwse-resize; }
      .corner-handle.corner-tr { top: -6px; right: -6px; cursor: nesw-resize; }
      .corner-handle.corner-bl { bottom: -6px; left: -6px; cursor: nesw-resize; }
      .corner-handle.corner-br { bottom: -6px; right: -6px; cursor: nwse-resize; }

      .edge-handle {
        z-index: 20;
      }
      .edge-handle.edge-t { top: -6px; left: 18px; right: 18px; height: 12px; cursor: ns-resize; }
      .edge-handle.edge-b { bottom: -6px; left: 18px; right: 18px; height: 12px; cursor: ns-resize; }
      .edge-handle.edge-l { left: -6px; top: 18px; bottom: 18px; width: 12px; cursor: ew-resize; }
      .edge-handle.edge-r { right: -6px; top: 18px; bottom: 18px; width: 12px; cursor: ew-resize; }

      /* Corner Visual Brackets */
      .corner { position: absolute; width: 22px; height: 22px; pointer-events: none; z-index: 5; }
      .corner-tl { top: -2px; left: -2px; border-top: 3.5px solid var(--nx-inj-text); border-left: 3.5px solid var(--nx-inj-text); border-top-left-radius: 12px; }
      .corner-tr { top: -2px; right: -2px; border-top: 3.5px solid var(--nx-inj-text); border-right: 3.5px solid var(--nx-inj-text); border-top-right-radius: 12px; }
      .corner-bl { bottom: -2px; left: -2px; border-bottom: 3.5px solid var(--nx-inj-text); border-left: 3.5px solid var(--nx-inj-text); border-bottom-left-radius: 12px; }
      .corner-br { bottom: -2px; right: -2px; border-bottom: 3.5px solid var(--nx-inj-text); border-right: 3.5px solid var(--nx-inj-text); border-bottom-right-radius: 12px; }

      .nexus-lens-actions {
        position: absolute; left: 50%; transform: translateX(-50%); bottom: -58px;
        background: var(--nx-inj-bg); border: 1px solid var(--nx-inj-border);
        padding: 5px 8px; border-radius: 9999px; display: flex; align-items: center; gap: 6px;
        box-shadow: 0 14px 40px rgba(0,0,0,0.8);
        white-space: nowrap;
        z-index: 2147483647; pointer-events: auto !important; user-select: none;
        animation: nexusPillFade 0.18s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .nexus-lens-actions.placement-top {
        bottom: auto; top: -58px;
      }
      @keyframes nexusPillFade {
        from { opacity: 0; transform: translateX(-50%) scale(0.92); }
        to { opacity: 1; transform: translateX(-50%) scale(1); }
      }
      .nexus-btn {
        background: var(--nx-inj-surface); border: 1px solid var(--nx-inj-border);
        color: var(--nx-inj-text); padding: 5px 12px; border-radius: 9999px; font-size: 12px;
        font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 6px;
        transition: background-color 0.15s ease, border-color 0.15s ease; pointer-events: auto !important;
      }
      .nexus-btn:hover {
        background: var(--nx-inj-surface-hover); border-color: var(--nx-inj-muted);
      }
      .nexus-btn svg { width: 13.5px; height: 13.5px; flex-shrink: 0; }
      .nexus-btn-primary {
        background: var(--nx-inj-text); border: 1px solid var(--nx-inj-text); color: var(--nx-inj-bg);
        font-weight: 700;
      }
      .nexus-btn-primary:hover {
        background: #e4e4e7; border-color: #e4e4e7; color: var(--nx-inj-bg);
      }
      .nexus-btn-icon {
        width: 28px; height: 28px; padding: 0; display: flex; align-items: center; justify-content: center;
        border-radius: 50%;
      }
      .nexus-side-panel {
        position: fixed; top: 0; right: 0; width: 440px; max-width: 95vw; height: 100vh;
        background: var(--nx-inj-bg); border-left: 1px solid var(--nx-inj-border);
        box-shadow: -20px 0 60px rgba(0,0,0,0.85);
        display: flex; flex-direction: column; z-index: 2147483647; pointer-events: auto;
        color: var(--nx-inj-text); animation: nexusSlideIn 0.28s cubic-bezier(0.16, 1, 0.3, 1);
      }
      @keyframes nexusSlideIn { from { transform: translateX(100%); } to { transform: translateX(0); } }
      .nexus-toast {
        position: fixed; top: 68px; left: 50%; transform: translateX(-50%);
        background: var(--nx-inj-text); color: var(--nx-inj-bg); padding: 7px 18px; border-radius: 8px;
        font-size: 13px; font-weight: 700; z-index: 2147483647; box-shadow: 0 8px 25px rgba(0,0,0,0.5);
        display: flex; align-items: center; gap: 8px;
      }
      .nexus-spinner {
        animation: nexusSpin 0.9s linear infinite;
      }
      @keyframes nexusSpin { 100% { transform: rotate(360deg); } }
    `;
    nexusLensShadow.appendChild(style);

    const rootWrapper = document.createElement('div');
    rootWrapper.id = 'nexus-lens-root-wrapper';
    nexusLensShadow.appendChild(rootWrapper);

    document.documentElement.appendChild(nexusLensHost);
    return nexusLensShadow;
  }

  function showLensToast(text) {
    const shadow = ensureNexusLensHost();
    const existing = shadow.querySelector('.nexus-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'nexus-toast';
    toast.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
      <span>${text}</span>
    `;
    shadow.appendChild(toast);
    setTimeout(() => toast.remove(), 2600);
  }

  function toggleNexusLens(forceState) {
    const nextState = forceState !== undefined ? forceState : !isLensActive;
    isLensActive = nextState;

    const shadow = ensureNexusLensHost();
    const wrapper = shadow.getElementById('nexus-lens-root-wrapper');
    wrapper.innerHTML = '';

    if (!isLensActive) {
      currentSelectionBox = null;
      currentCroppedDataUrl = null;
      return;
    }

    // Build Screen Snip Overlay
    const overlay = document.createElement('div');
    overlay.className = 'nexus-lens-overlay';

    const hint = document.createElement('div');
    hint.className = 'nexus-lens-hint';
    hint.innerHTML = `
      <span class="nexus-lens-hint-dot"></span>
      <span>Arraste para recortar uma área</span>
      <span style="font-size: 12px; margin-left: 6px; color: var(--nx-inj-muted);">(<kbd style="background:var(--nx-inj-surface-hover);border:1px solid var(--nx-inj-border);padding:1px 5px;border-radius:4px;color:var(--nx-inj-text);">Esc</kbd> ou <strong>botão direito</strong> para sair)</span>
      <button id="nexus-lens-exit-btn" style="background: var(--nx-inj-surface-hover); border: 1px solid var(--nx-inj-border); color: var(--nx-inj-text); cursor: pointer; font-size: 12px; margin-left: 8px; min-height: 24px; padding: 3px 10px; border-radius: 6px;" title="Sair do recorte" aria-label="Sair do recorte">Sair</button>
    `;
    overlay.appendChild(hint);

    hint.querySelector('#nexus-lens-exit-btn').onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      toggleNexusLens(false);
    };

    let isDrawing = false;
    let startX = 0;
    let startY = 0;
    let selectionBoxEl = null;

    // Right click cancels immediately
    overlay.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleNexusLens(false);
    });

    overlay.addEventListener('mousedown', (e) => {
      // If right-click or middle-click, exit
      if (e.button !== 0) {
        e.preventDefault();
        e.stopPropagation();
        toggleNexusLens(false);
        return;
      }

      // If clicked on actions bar or handles or buttons, do not start fresh drag
      if (
        e.target.closest('.nexus-lens-actions') || 
        e.target.closest('.nexus-btn') || 
        e.target.closest('.nexus-lens-hint') ||
        e.target.closest('.nexus-handle') ||
        e.target.closest('.nexus-lens-move-surface')
      ) {
        return;
      }

      // If clicked outside existing box, clear it and start fresh drag
      if (selectionBoxEl) {
        selectionBoxEl.remove();
        selectionBoxEl = null;
        currentSelectionBox = null;
        currentCroppedDataUrl = null;
      }

      isDrawing = true;
      startX = e.clientX;
      startY = e.clientY;
    });

    overlay.addEventListener('mousemove', (e) => {
      if (!isDrawing) return;
      const currentX = e.clientX;
      const currentY = e.clientY;

      const left = Math.min(startX, currentX);
      const top = Math.min(startY, currentY);
      const width = Math.abs(currentX - startX);
      const height = Math.abs(currentY - startY);

      if ((width > 5 || height > 5) && !selectionBoxEl) {
        selectionBoxEl = document.createElement('div');
        selectionBoxEl.className = 'nexus-lens-box';
        selectionBoxEl.innerHTML = `
          <div class="corner corner-tl"></div>
          <div class="corner corner-tr"></div>
          <div class="corner corner-bl"></div>
          <div class="corner corner-br"></div>
        `;
        overlay.appendChild(selectionBoxEl);
      }

      if (selectionBoxEl) {
        currentSelectionBox = { left, top, width, height };
        selectionBoxEl.style.left = left + 'px';
        selectionBoxEl.style.top = top + 'px';
        selectionBoxEl.style.width = width + 'px';
        selectionBoxEl.style.height = height + 'px';
      }
    });

    overlay.addEventListener('mouseup', async () => {
      if (!isDrawing) return;
      isDrawing = false;

      if (!currentSelectionBox || currentSelectionBox.width < 25 || currentSelectionBox.height < 25) {
        if (selectionBoxEl) {
          selectionBoxEl.remove();
          selectionBoxEl = null;
        }
        return;
      }

      finishSelection(overlay, selectionBoxEl, currentSelectionBox);
    });

    wrapper.appendChild(overlay);
  }

  // Finish Selection Box, attach 8 resize handles + move surface, and Render Action Bar
  async function finishSelection(overlay, boxEl, box, customMediaSrc = null) {
    if (!boxEl) return;

    currentSelectionBox = box;

    // Inject 8 Interactive Resize Handles + Move Surface
    boxEl.innerHTML = `
      <div class="nexus-lens-move-surface" title="Arraste para mover o recorte"></div>
      
      <!-- 4 Corner Handles -->
      <div class="nexus-handle corner-handle corner-tl" data-handle="tl" title="Redimensionar"></div>
      <div class="nexus-handle corner-handle corner-tr" data-handle="tr" title="Redimensionar"></div>
      <div class="nexus-handle corner-handle corner-bl" data-handle="bl" title="Redimensionar"></div>
      <div class="nexus-handle corner-handle corner-br" data-handle="br" title="Redimensionar"></div>

      <!-- 4 Edge Handles -->
      <div class="nexus-handle edge-handle edge-t" data-handle="t" title="Redimensionar"></div>
      <div class="nexus-handle edge-handle edge-b" data-handle="b" title="Redimensionar"></div>
      <div class="nexus-handle edge-handle edge-l" data-handle="l" title="Redimensionar"></div>
      <div class="nexus-handle edge-handle edge-r" data-handle="r" title="Redimensionar"></div>

      <!-- Visual Google Lens Brackets -->
      <div class="corner corner-tl"></div>
      <div class="corner corner-tr"></div>
      <div class="corner corner-bl"></div>
      <div class="corner corner-br"></div>
    `;

    // Extract initial canvas pixels
    currentCroppedDataUrl = customMediaSrc || await captureRegionPixels(box);

    // Setup Actions Toolbar
    const actions = document.createElement('div');
    actions.className = 'nexus-lens-actions';

    // Position actions toolbar cleanly (below or above box if close to bottom)
    const updateActionsPosition = () => {
      if (box.top + box.height + 70 > window.innerHeight) {
        actions.classList.add('placement-top');
      } else {
        actions.classList.remove('placement-top');
      }
    };
    updateActionsPosition();

    // 1. Copiar Imagem (com ícone SVG)
    const copyBtn = document.createElement('button');
    copyBtn.className = 'nexus-btn';
    copyBtn.title = 'Copiar recorte';
    copyBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
      <span>Copiar</span>
    `;
    copyBtn.onclick = async (e) => {
      e.stopPropagation();
      e.preventDefault();
      const targetUrl = currentCroppedDataUrl || customMediaSrc;
      if (targetUrl) {
        try {
          if (targetUrl.startsWith('data:image')) {
            const res = await fetch(targetUrl);
            const blob = await res.blob();
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
            showLensToast('Recorte copiado.');
          } else {
            await navigator.clipboard.writeText(targetUrl);
            showLensToast('Link da mídia copiado.');
          }
        } catch {
          await navigator.clipboard.writeText(targetUrl);
          showLensToast('Link copiado.');
        }
      } else {
        showLensToast('Nenhuma imagem detectada no recorte.');
      }
    };

    // 2. Salvar Recorte (com ícone SVG)
    const saveBtn = document.createElement('button');
    saveBtn.className = 'nexus-btn';
    saveBtn.title = 'Baixar recorte em PNG';
    saveBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
      <span>Baixar</span>
    `;
    saveBtn.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      const targetUrl = currentCroppedDataUrl || customMediaSrc;
      if (targetUrl) {
        const a = document.createElement('a');
        a.href = targetUrl;
        a.download = 'nexus-lens-crop-' + Date.now() + '.png';
        a.target = '_blank';
        document.body.appendChild(a);
        a.click();
        a.remove();
        showLensToast('Download do recorte iniciado.');
      } else {
        showLensToast('Nenhuma imagem para baixar.');
      }
    };

    // 3. Investigar Origem (Dossiê OSINT - Botão Primário com ícone SVG Sparkles)
    const dossierBtn = document.createElement('button');
    dossierBtn.className = 'nexus-btn nexus-btn-primary';
    dossierBtn.title = 'Descobrir onde esta imagem aparece e desde quando';
    dossierBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>
      <span>Descobrir origem</span>
    `;
    dossierBtn.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      overlay.remove();
      openNexusDossier(currentCroppedDataUrl || customMediaSrc, currentSelectionBox);
    };

    // 4. Google Lens Web Automatizado (copia o recorte e redireciona direto)
    const lensBtn = document.createElement('button');
    lensBtn.className = 'nexus-btn';
    lensBtn.title = 'Buscar este recorte no Google Lens';
    lensBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><line x1="21.17" y1="8" x2="12" y2="8"/><line x1="3.95" y1="6.06" x2="8.54" y2="14"/><line x1="10.88" y1="21.94" x2="15.46" y2="14"/></svg>
      <span>Buscar no Google Lens</span>
    `;
    lensBtn.onclick = async (e) => {
      e.stopPropagation();
      e.preventDefault();
      const targetUrl = customMediaSrc || currentCroppedDataUrl;

      // Se for URL pública, abre via uploadbyurl
      if (targetUrl && targetUrl.startsWith('http') && !targetUrl.includes('blob:')) {
        window.open('https://lens.google.com/uploadbyurl?url=' + encodeURIComponent(targetUrl), '_blank');
        showLensToast('Abrindo o Google Lens...');
      } else {
        // Se for recorte local Canvas, copia imagem para clipboard e abre Lens
        try {
          if (targetUrl) {
            const res = await fetch(targetUrl);
            const blob = await res.blob();
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          }
        } catch {}
        window.open('https://lens.google.com/', '_blank');
        showLensToast('Recorte copiado. No Google Lens, cole com Ctrl+V.');
      }
    };

    // 5. Fechar Recorte (ícone SVG X)
    const closeBtn = document.createElement('button');
    closeBtn.className = 'nexus-btn nexus-btn-icon';
    closeBtn.title = 'Fechar recorte';
    closeBtn.setAttribute('aria-label', 'Fechar recorte');
    closeBtn.innerHTML = `
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
    `;
    closeBtn.onclick = (e) => {
      e.stopPropagation();
      e.preventDefault();
      toggleNexusLens(false);
    };

    actions.appendChild(copyBtn);
    actions.appendChild(saveBtn);
    actions.appendChild(dossierBtn);
    actions.appendChild(lensBtn);
    actions.appendChild(closeBtn);
    boxEl.appendChild(actions);

    // Interactive 8-Way Resizing and Drag Panning
    let activeAction = null; // 'move' or handle type ('tl', 'tr', 'bl', 'br', 't', 'b', 'l', 'r')
    let startPointerX = 0;
    let startPointerY = 0;
    let origBox = { ...box };

    boxEl.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest('.nexus-lens-actions') || e.target.closest('.nexus-btn')) return;

      const handleEl = e.target.closest('.nexus-handle');
      const moveEl = e.target.closest('.nexus-lens-move-surface');

      if (!handleEl && !moveEl) return;

      e.stopPropagation();
      e.preventDefault();

      activeAction = handleEl ? handleEl.dataset.handle : 'move';
      startPointerX = e.clientX;
      startPointerY = e.clientY;
      origBox = { ...currentSelectionBox };
      boxEl.classList.add('is-resizing');

      const onWindowMove = (moveEv) => {
        if (!activeAction) return;
        const dx = moveEv.clientX - startPointerX;
        const dy = moveEv.clientY - startPointerY;

        let { left, top, width, height } = origBox;

        if (activeAction === 'move') {
          left = Math.max(0, Math.min(window.innerWidth - width, left + dx));
          top = Math.max(0, Math.min(window.innerHeight - height, top + dy));
        } else if (activeAction === 'tl') {
          const newLeft = Math.min(origBox.left + dx, origBox.left + origBox.width - 30);
          const newTop = Math.min(origBox.top + dy, origBox.top + origBox.height - 30);
          width = origBox.width - (newLeft - origBox.left);
          height = origBox.height - (newTop - origBox.top);
          left = newLeft;
          top = newTop;
        } else if (activeAction === 'tr') {
          const newTop = Math.min(origBox.top + dy, origBox.top + origBox.height - 30);
          width = Math.max(30, origBox.width + dx);
          height = origBox.height - (newTop - origBox.top);
          top = newTop;
        } else if (activeAction === 'bl') {
          const newLeft = Math.min(origBox.left + dx, origBox.left + origBox.width - 30);
          width = origBox.width - (newLeft - origBox.left);
          height = Math.max(30, origBox.height + dy);
          left = newLeft;
        } else if (activeAction === 'br') {
          width = Math.max(30, origBox.width + dx);
          height = Math.max(30, origBox.height + dy);
        } else if (activeAction === 't') {
          const newTop = Math.min(origBox.top + dy, origBox.top + origBox.height - 30);
          height = origBox.height - (newTop - origBox.top);
          top = newTop;
        } else if (activeAction === 'b') {
          height = Math.max(30, origBox.height + dy);
        } else if (activeAction === 'l') {
          const newLeft = Math.min(origBox.left + dx, origBox.left + origBox.width - 30);
          width = origBox.width - (newLeft - origBox.left);
          left = newLeft;
        } else if (activeAction === 'r') {
          width = Math.max(30, origBox.width + dx);
        }

        currentSelectionBox = { left, top, width, height };
        boxEl.style.left = left + 'px';
        boxEl.style.top = top + 'px';
        boxEl.style.width = width + 'px';
        boxEl.style.height = height + 'px';
        updateActionsPosition();
      };

      const onWindowUp = async () => {
        window.removeEventListener('mousemove', onWindowMove);
        window.removeEventListener('mouseup', onWindowUp);
        boxEl.classList.remove('is-resizing');

        if (activeAction) {
          activeAction = null;
          // Re-crop pixels dynamically
          currentCroppedDataUrl = await captureRegionPixels(currentSelectionBox);
        }
      };

      window.addEventListener('mousemove', onWindowMove);
      window.addEventListener('mouseup', onWindowUp);
    });
  }

  // Auto-activate Nexus Lens on a specific DOM element (snap corners directly to image)
  function activateNexusLensOnElement(el) {
    if (!el) return;
    toggleNexusLens(true);

    const shadow = ensureNexusLensHost();
    const overlay = shadow.querySelector('.nexus-lens-overlay');
    if (!overlay) return;

    const rect = el.getBoundingClientRect();
    const box = {
      left: Math.max(10, rect.left),
      top: Math.max(10, rect.top),
      width: Math.max(40, rect.width),
      height: Math.max(40, rect.height),
    };
    currentSelectionBox = box;

    const selectionBoxEl = document.createElement('div');
    selectionBoxEl.className = 'nexus-lens-box';
    selectionBoxEl.style.left = box.left + 'px';
    selectionBoxEl.style.top = box.top + 'px';
    selectionBoxEl.style.width = box.width + 'px';
    selectionBoxEl.style.height = box.height + 'px';
    overlay.appendChild(selectionBoxEl);

    finishSelection(overlay, selectionBoxEl, box, el.currentSrc || el.src);
  }

  // Open Nexus Origin Dossier Side Panel (Professional, Zero Emojis, Resilient OSINT)
  async function openNexusDossier(dataUrl, box) {
    const shadow = ensureNexusLensHost();
    const wrapper = shadow.getElementById('nexus-lens-root-wrapper');
    wrapper.innerHTML = '';

    const dims = box ? `${Math.round(box.width)}x${Math.round(box.height)}px` : 'Tamanho original';

    const panel = document.createElement('div');
    panel.className = 'nexus-side-panel';
    panel.innerHTML = `
      <!-- Panel Header -->
      <div style="padding: 16px; border-bottom: 1px solid var(--nx-inj-border); display: flex; align-items: center; justify-content: space-between; background: var(--nx-inj-bg);">
        <div style="display: flex; align-items: center; gap: 10px;">
          <div style="width: 34px; height: 34px; border-radius: 9px; background: var(--nx-inj-surface); border: 1px solid var(--nx-inj-border); display: flex; align-items: center; justify-content: center; color: var(--nx-inj-text);">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>
          </div>
          <div>
            <div style="font-size: 14px; font-weight: 700; color: var(--nx-inj-text); letter-spacing: -0.01em;">Origem da imagem</div>
            <div style="font-size: 12px; color: var(--nx-inj-muted);">Onde a imagem aparece e desde quando</div>
          </div>
        </div>
        <button id="nexus-panel-close" style="background: transparent; border: none; color: var(--nx-inj-muted); font-size: 18px; cursor: pointer; padding: 4px 8px; border-radius: 6px; display: flex; align-items: center; justify-content: center;" title="Fechar painel" aria-label="Fechar painel">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>

      <!-- Panel Body -->
      <div style="flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 14px;" id="nexus-panel-content">
        <!-- Media Snapshot Preview Card -->
        <div style="padding: 12px; border-radius: 12px; background: var(--nx-inj-surface); border: 1px solid var(--nx-inj-border); display: flex; gap: 12px; align-items: center;">
          <img src="${escapeHtml(dataUrl || '')}" style="width: 72px; height: 72px; object-fit: cover; border-radius: 8px; border: 1px solid var(--nx-inj-border);" />
          <div>
            <div style="font-size: 12px; font-family: monospace; background: var(--nx-inj-surface-hover); color: var(--nx-inj-text); display: inline-block; padding: 2px 7px; border-radius: 4px; margin-bottom: 4px; border: 1px solid var(--nx-inj-border); font-weight: 600;">${escapeHtml(dims)}</div>
            <div style="font-size: 13px; font-weight: 700; color: var(--nx-inj-text);">Recorte da tela</div>
            <div style="font-size: 12px; color: var(--nx-inj-muted);">Área selecionada nesta página</div>
          </div>
        </div>

        <!-- Investigation Results Container -->
        <div id="nexus-dossier-body" style="padding: 30px 0; text-align: center; color: var(--nx-inj-muted); font-size: 12px;">
          <div style="display: flex; justify-content: center; margin-bottom: 12px;">
            <svg class="nexus-spinner" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" style="color: var(--nx-inj-text);"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
          </div>
          <div style="font-weight: 600; color: var(--nx-inj-text); font-size: 13px;">Procurando a origem da imagem...</div>
          <div style="font-size: 12px; color: var(--nx-inj-muted); margin-top: 4px;">Consultando o serviço do Nexus...</div>
        </div>
      </div>

      <!-- Panel Footer -->
      <div style="padding: 12px 16px; border-top: 1px solid var(--nx-inj-border); background: var(--nx-inj-bg); display: flex; gap: 8px;">
        <button id="nexus-copy-markdown" style="flex: 1; padding: 9px; border-radius: 8px; background: var(--nx-inj-surface); border: 1px solid var(--nx-inj-border); color: var(--nx-inj-text); font-size: 12px; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px; transition: background-color 0.15s ease;">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
          <span id="nexus-copy-text">Copiar resultado</span>
        </button>
        <button id="nexus-done-btn" style="padding: 9px 20px; border-radius: 8px; background: var(--nx-inj-surface-hover); color: var(--nx-inj-text); font-size: 12px; font-weight: 600; border: 1px solid var(--nx-inj-border); cursor: pointer;">Fechar</button>
      </div>
    `;

    panel.querySelector('#nexus-panel-close').onclick = () => panel.remove();
    panel.querySelector('#nexus-done-btn').onclick = () => panel.remove();

    // Busca reversa por upload a partir do recorte (data:) ou da URL da imagem
    panel.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-nexus-upload-search]') : null;
      if (!btn) return;
      btn.disabled = true;
      btn.textContent = 'Preparando o envio...';
      const isData = typeof dataUrl === 'string' && dataUrl.startsWith('data:');
      chrome.runtime.sendMessage(
        { action: 'START_UPLOAD_REVERSE_SEARCH', ...(isData ? { dataUrl } : { imageUrl: dataUrl }) },
        (res) => {
          const err = chrome.runtime.lastError?.message || (!res?.success ? res?.error || 'erro desconhecido' : '');
          btn.textContent = err
            ? `Não foi possível enviar a imagem: ${err}`
            : `${res.engines.length} abas de busca abertas. A imagem será colocada no campo de envio de cada site; alguns (como o Lenso) pedem para aceitar os termos antes de buscar.`;
          btn.disabled = false;
        }
      );
    });

    wrapper.appendChild(panel);

    // Request investigation via background worker (avoids page CSP & Mixed Content)
    let response = null;
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        response = await new Promise((resolve) => {
          chrome.runtime.sendMessage({
            action: 'INVESTIGATE_LENS',
            imageUrl: dataUrl,
            title: document.title,
            // Recorte do Lens nao tem legenda propria: o termo de busca e o titulo da pagina
            titleIsPageTitle: true,
            dimensions: dims,
            sourceUrl: window.location.href,
          }, (res) => {
            if (chrome.runtime.lastError) {
              resolve({ success: false, code: 'EXTENSION_ERROR', error: chrome.runtime.lastError.message });
              return;
            }
            resolve(res);
          });
        });
      }
    } catch (err) {
      response = { success: false, code: 'EXTENSION_ERROR', error: String(err && err.message ? err.message : err) };
    }

    const bodyEl = panel.querySelector('#nexus-dossier-body');
    if (!bodyEl) return;
    bodyEl.style.textAlign = 'left';
    bodyEl.style.padding = '0';

    const reverseLinks = buildReverseSearchLinks(dataUrl);
    const copyBtn = panel.querySelector('#nexus-copy-markdown');
    const copyTxt = panel.querySelector('#nexus-copy-text');

    if (!response || !response.success || !response.data || typeof response.data !== 'object') {
      const code = response?.code || 'NO_RESPONSE';
      const reason = response?.error || 'O serviço do Nexus não respondeu.';
      bodyEl.innerHTML = `
        <div style="padding: 14px; border-radius: 12px; background: var(--nx-inj-surface); border: 1px solid var(--nx-inj-danger); margin-bottom: 12px;">
          <div style="font-size: 13px; font-weight: 700; color: var(--nx-inj-danger); margin-bottom: 6px;">Não foi possível descobrir a origem</div>
          <div style="font-size: 13px; color: var(--nx-inj-text); line-height: 1.45; margin-bottom: 6px;">${escapeHtml(reason)}</div>
          <div style="font-size: 12px; font-family: monospace; color: var(--nx-inj-danger);">Detalhes técnicos: ${escapeHtml(code)}${response?.status ? ` · HTTP ${escapeHtml(response.status)}` : ''}</div>
          <div style="font-size: 12px; color: var(--nx-inj-muted); margin-top: 8px; line-height: 1.4;">Nenhum dado foi gerado localmente. Somente as dimensões do recorte (${escapeHtml(dims)}) são conhecidas.</div>
        </div>
        ${renderReverseSearchSection(reverseLinks)}
      `;
      if (copyBtn) {
        copyBtn.disabled = true;
        copyBtn.style.opacity = '0.45';
        copyBtn.style.cursor = 'not-allowed';
      }
      return;
    }

    const dossierData = response.data;
    const timeline = Array.isArray(dossierData.provenanceTimeline) ? dossierData.provenanceTimeline : [];
    const footprint = Array.isArray(dossierData.crossPlatformFootprint) ? dossierData.crossPlatformFootprint : [];
    const comments = Array.isArray(dossierData.curatedComments) ? dossierData.curatedComments : [];
    // O servidor envia { field, reason }; antes so strings eram aceitas e a lista nunca aparecia
    const unavailable = Array.isArray(dossierData.unavailable)
      ? dossierData.unavailable
          .map((u) => (typeof u === 'string' ? u : u && typeof u === 'object' && u.reason ? (u.field ? `${u.field}: ${u.reason}` : String(u.reason)) : ''))
          .filter((u) => u && u.trim())
      : [];
    const forensic = dossierData.forensicMetadata && typeof dossierData.forensicMetadata === 'object' ? dossierData.forensicMetadata : null;

    // Links diretos do servidor (somente http/https) com fallback para links derivados da URL da imagem
    const serverLinks = dossierData.directSearchLinks && typeof dossierData.directSearchLinks === 'object' ? dossierData.directSearchLinks : {};
    const mergedLinks = reverseLinks
      ? reverseLinks.map((l) => ({ ...l, url: safeHttpUrl(serverLinks[l.key]) || l.url }))
      : ['googleLens', 'tineye', 'yandex', 'bingVisual']
        .map((key) => ({ key, label: REVERSE_SEARCH_LABELS[key], url: safeHttpUrl(serverLinks[key]) }))
        .filter((l) => l.url);

    const entitySection = (dossierData.entityName || dossierData.contextSummary || dossierData.category) ? `
      <div style="padding: 14px; border-radius: 12px; background: var(--nx-inj-surface); border: 1px solid var(--nx-inj-border); margin-bottom: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; gap: 8px;">
          <span style="font-size: 13px; font-weight: 700; color: var(--nx-inj-text);">Entidade</span>
          ${dossierData.category ? `<span style="font-size: 12px; padding: 2px 7px; border-radius: 4px; background: var(--nx-inj-surface-hover); color: var(--nx-inj-text);">${escapeHtml(dossierData.category)}</span>` : ''}
        </div>
        ${dossierData.entityName ? `<div style="font-size: 14px; font-weight: 700; color: var(--nx-inj-text); margin-bottom: 6px; line-height: 1.3;">${escapeHtml(dossierData.entityName)}</div>` : ''}
        ${dossierData.contextSummary ? `<div style="font-size: 12px; color: #d4d4d8; line-height: 1.45;">${escapeHtml(dossierData.contextSummary)}</div>` : ''}
        ${dossierData.primarySourceEstimate ? `<div style="font-size: 12px; color: var(--nx-inj-muted); margin-top: 6px;">Fonte: ${escapeHtml(dossierData.primarySourceEstimate)}</div>` : ''}
      </div>` : '';

    const timelineSection = timeline.length > 0 ? `
      <div style="padding: 14px; border-radius: 12px; background: var(--nx-inj-surface); border: 1px solid var(--nx-inj-border); margin-bottom: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; gap: 8px;">
          <span style="font-size: 13px; font-weight: 700; color: var(--nx-inj-text);">Linha do tempo</span>
          ${dossierData.earliestDateEstimate ? `<span style="font-size: 12px; padding: 2px 6px; border-radius: 4px; background: var(--nx-inj-surface-hover); color: var(--nx-inj-text); font-weight: 600;">${escapeHtml(dossierData.earliestDateEstimate)}</span>` : ''}
        </div>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${timeline.map((t) => {
            const item = t && typeof t === 'object' ? t : {};
            // Tipo de fonte e categoria, nao estado: marcador neutro (cheio para original, vazado para os demais)
            const dot = item.sourceType === 'original' ? 'var(--nx-inj-text)' : 'transparent';
            const link = safeHttpUrl(item.url || item.sourceUrl);
            return `
            <div style="display: flex; gap: 8px; font-size: 12px; line-height: 1.4;">
              <div style="width: 7px; height: 7px; border-radius: 50%; background: ${dot}; border: 1px solid var(--nx-inj-muted); margin-top: 5px; flex-shrink: 0;"></div>
              <div>
                ${item.period ? `<strong style="color: var(--nx-inj-text);">${escapeHtml(item.period)}:</strong> ` : ''}
                ${item.event ? `<span style="color: #e4e4e7;">${escapeHtml(item.event)}</span>` : ''}
                ${item.description ? ` — <span style="color: var(--nx-inj-muted);">${escapeHtml(item.description)}</span>` : ''}
                ${link ? ` <a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer" style="color: var(--nx-inj-text);">fonte</a>` : ''}
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>` : '';

    const footprintSection = footprint.length > 0 ? `
      <div style="padding: 14px; border-radius: 12px; background: var(--nx-inj-surface); border: 1px solid var(--nx-inj-border); margin-bottom: 12px;">
        <div style="font-size: 13px; font-weight: 700; color: var(--nx-inj-text); margin-bottom: 8px;">Presença em plataformas</div>
        <div style="display: flex; flex-direction: column; gap: 6px;">
          ${footprint.map((f) => {
            const item = f && typeof f === 'object' ? f : {};
            const link = safeHttpUrl(item.queryUrl || item.url);
            const label = escapeHtml(item.platform || 'Plataforma');
            return `
            <div style="font-size: 12px; color: #e4e4e7; line-height: 1.4;">
              ${link ? `<a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer" style="color: var(--nx-inj-text); font-weight: 600;">${label}</a>` : `<strong>${label}</strong>`}
              ${item.notes ? ` — <span style="color: var(--nx-inj-muted);">${escapeHtml(item.notes)}</span>` : ''}
            </div>`;
          }).join('')}
        </div>
      </div>` : '';

    const commentsSection = comments.length > 0 ? `
      <div style="padding: 14px; border-radius: 12px; background: var(--nx-inj-surface); border: 1px solid var(--nx-inj-border); margin-bottom: 12px;">
        <div style="font-size: 13px; font-weight: 700; color: var(--nx-inj-text); margin-bottom: 8px;">Comentários coletados</div>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${comments.map((c) => {
            const item = c && typeof c === 'object' ? c : { text: c };
            const text = item.text || item.comment || item.content || '';
            if (!text) return '';
            const link = safeHttpUrl(item.url || item.sourceUrl);
            const who = [item.author, item.platform].filter(Boolean).map(escapeHtml).join(' · ');
            return `
            <div style="font-size: 12px; color: #e4e4e7; line-height: 1.4; border-left: 2px solid var(--nx-inj-border); padding-left: 8px;">
              <div>${escapeHtml(text)}</div>
              ${who || link ? `<div style="font-size: 12px; color: var(--nx-inj-muted); margin-top: 2px;">${who}${link ? ` <a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer" style="color: var(--nx-inj-text);">origem</a>` : ''}</div>` : ''}
            </div>`;
          }).join('')}
        </div>
      </div>` : '';

    const forensicRows = forensic
      ? Object.entries(forensic)
        .filter(([, v]) => v !== null && v !== undefined && v !== '' && (typeof v !== 'object' || (Array.isArray(v) && v.length > 0)))
        .map(([k, v]) => `<div style="display: flex; justify-content: space-between; gap: 8px; font-size: 12px;"><span style="color: var(--nx-inj-muted);">${escapeHtml(k)}</span><span style="color: #e4e4e7; font-family: monospace; text-align: right; word-break: break-all;">${escapeHtml(Array.isArray(v) ? v.join(', ') : v)}</span></div>`)
      : [];
    const forensicSection = forensicRows.length > 0 ? `
      <div style="padding: 14px; border-radius: 12px; background: var(--nx-inj-surface); border: 1px solid var(--nx-inj-border); margin-bottom: 12px;">
        <div style="font-size: 13px; font-weight: 700; color: var(--nx-inj-text); margin-bottom: 8px;">Detalhes técnicos</div>
        <div style="display: flex; flex-direction: column; gap: 4px;">${forensicRows.join('')}</div>
      </div>` : '';

    const unavailableSection = unavailable.length > 0 ? `
      <div style="padding: 12px 14px; border-radius: 12px; background: var(--nx-inj-surface); border: 1px solid var(--nx-inj-warn); margin-bottom: 12px;">
        <div style="font-size: 13px; font-weight: 700; color: var(--nx-inj-warn); margin-bottom: 6px;">Informações não disponíveis</div>
        <ul style="margin: 0; padding-left: 16px; font-size: 12px; color: var(--nx-inj-text); line-height: 1.45;">
          ${unavailable.map((u) => `<li>${escapeHtml(u)}</li>`).join('')}
        </ul>
      </div>` : '';

    const hasAnyContent = entitySection || timelineSection || footprintSection || commentsSection || forensicSection;
    const aiBadge = `
      <div style="font-size: 12px; color: var(--nx-inj-muted); margin-bottom: 10px;">
        ${dossierData.aiUsed === true ? 'Este resultado usou IA no serviço do Nexus.' : dossierData.aiUsed === false ? 'Nenhuma IA foi usada neste resultado.' : ''}
      </div>`;

    bodyEl.innerHTML = `
      ${aiBadge}
      ${hasAnyContent ? '' : `<div style="padding: 12px 14px; border-radius: 12px; background: var(--nx-inj-surface); border: 1px solid var(--nx-inj-border); margin-bottom: 12px; font-size: 12px; color: #d4d4d8;">O serviço do Nexus não encontrou dados sobre esta imagem.</div>`}
      ${entitySection}
      ${timelineSection}
      ${footprintSection}
      ${commentsSection}
      ${forensicSection}
      ${unavailableSection}
      ${renderReverseSearchSection(mergedLinks)}
    `;

    if (copyBtn) {
      copyBtn.onclick = () => {
        const markdown = typeof dossierData.markdownDossier === 'string' && dossierData.markdownDossier.trim()
          ? dossierData.markdownDossier
          : buildLensMarkdown(dossierData, dims, dataUrl, unavailable);
        try {
          navigator.clipboard.writeText(markdown);
        } catch {}
        if (copyTxt) copyTxt.textContent = 'Copiado';
        showLensToast('Resultado copiado.');
        setTimeout(() => {
          if (copyTxt) copyTxt.textContent = 'Copiar resultado';
        }, 2000);
      };
    }
  }

  const REVERSE_SEARCH_LABELS = {
    googleLens: 'Google Lens',
    tineye: 'TinEye',
    yandex: 'Yandex Visual',
    bingVisual: 'Bing Visual',
  };

  function safeHttpUrl(value) {
    if (typeof value !== 'string' || !value) return '';
    try {
      const u = new URL(value);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
    } catch {
      return '';
    }
  }

  // Links de busca reversa somente para imagens com URL publica http(s); recortes data: nao sao enviaveis por URL.
  function buildReverseSearchLinks(imageUrl) {
    const url = safeHttpUrl(imageUrl);
    if (!url) return null;
    const enc = encodeURIComponent(url);
    return [
      { key: 'googleLens', label: REVERSE_SEARCH_LABELS.googleLens, url: `https://lens.google.com/uploadbyurl?url=${enc}` },
      { key: 'tineye', label: REVERSE_SEARCH_LABELS.tineye, url: `https://tineye.com/search?url=${enc}&sort=crawl_date&order=asc` },
      { key: 'yandex', label: REVERSE_SEARCH_LABELS.yandex, url: `https://yandex.com/images/search?rpt=imageview&url=${enc}` },
      { key: 'bingVisual', label: REVERSE_SEARCH_LABELS.bingVisual, url: `https://www.bing.com/images/searchbyimage?cbir=sbi&imgurl=${enc}` },
    ];
  }

  // Envio do arquivo (funciona tambem para recortes data:, que nao tem URL publica)
  const UPLOAD_SEARCH_BUTTON = `
      <button data-nexus-upload-search style="margin-top: 8px; width: 100%; padding: 8px 10px; border-radius: 8px; background: var(--nx-inj-surface-hover); border: 1px solid var(--nx-inj-border); color: var(--nx-inj-text); font-size: 12px; font-weight: 600; cursor: pointer;">
        Enviar arquivo para TinEye, Baidu e Lenso
      </button>`;

  function renderReverseSearchSection(links) {
    if (!Array.isArray(links) || links.length === 0) {
      return `
      <div style="padding: 12px 14px; border-radius: 12px; background: var(--nx-inj-surface); border: 1px solid var(--nx-inj-border); font-size: 12px; color: var(--nx-inj-muted); line-height: 1.4;">
        Não dá para buscar na web pelo link: o recorte não tem endereço público. Envie o arquivo pelo botão abaixo.
        ${UPLOAD_SEARCH_BUTTON}
      </div>`;
    }
    return `
      <div style="padding: 14px; border-radius: 12px; background: var(--nx-inj-surface); border: 1px solid var(--nx-inj-border);">
        <div style="font-size: 13px; font-weight: 700; color: var(--nx-inj-text); margin-bottom: 8px;">Buscar na web</div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
          ${links.map((l) => `
          <a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer" style="padding: 7px 10px; border-radius: 7px; background: var(--nx-inj-surface-hover); border: 1px solid var(--nx-inj-border); color: var(--nx-inj-text); font-size: 12px; font-weight: 600; text-decoration: none;">${escapeHtml(l.label)}</a>`).join('')}
        </div>
        ${UPLOAD_SEARCH_BUTTON}
      </div>`;
  }

  function buildLensMarkdown(data, dims, imageUrl, unavailable) {
    const lines = ['### Origem da imagem (Nexus)'];
    if (data.entityName) lines.push(`- **Entidade**: ${data.entityName}`);
    if (data.category) lines.push(`- **Categoria**: ${data.category}`);
    if (data.contextSummary) lines.push(`- **Contexto**: ${data.contextSummary}`);
    if (data.earliestDateEstimate) lines.push(`- **Primeira aparição**: ${data.earliestDateEstimate}`);
    if (data.primarySourceEstimate) lines.push(`- **Fonte**: ${data.primarySourceEstimate}`);
    lines.push(`- **Dimensões do recorte**: ${dims}`);
    const publicUrl = safeHttpUrl(imageUrl);
    if (publicUrl) lines.push(`- **URL da imagem**: ${publicUrl}`);
    if (unavailable.length > 0) lines.push(`- **Não disponível**: ${unavailable.join('; ')}`);
    return lines.join('\n');
  }

  // Keyboard shortcut Alt + S and Escape with capture phase
  window.addEventListener('keydown', (e) => {
    if (!IS_TOP) return;
    if (e.key === 'Escape' && isLensActive) {
      e.preventDefault();
      e.stopPropagation();
      toggleNexusLens(false);
      return;
    }
    if (e.altKey && (e.code === 'KeyS' || e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      e.stopPropagation();
      toggleNexusLens();
    }
  }, true);


  // 15. Listen to Chrome runtime messages (from Popup, Background, Multitab Feed, Video/HLS sniffer)
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    // Subframe: so atende pedidos de varredura; nao responde ao popup nem abre interface
    if (!IS_TOP) {
      if (msg.action === 'NEXUS_FRAME_SCAN' && !isExtensionDisabled && !isExtensionPaused) {
        if (msg.full) mediaCache.clear();
        scanPageDOM();
        if (!frameObserverStarted && document.documentElement) {
          frameObserverStarted = true;
          try {
            observer.observe(document.documentElement, { childList: true, subtree: true });
          } catch {}
        }
      }
      return;
    }

    // Itens vindos de iframes (repassados pelo background): entram no cache e no dock com IDs do topo
    if (msg.action === 'NEXUS_FRAME_MEDIA_ITEMS') {
      const added = [];
      for (const raw of Array.isArray(msg.items) ? msg.items : []) {
        if (!raw || !raw.src || mediaCache.has(raw.src)) continue;
        const item = { ...raw, id: idCounter++, elementId: '', crossOriginFrame: true, frameUrl: msg.frameUrl || raw.frameUrl || '' };
        mediaCache.set(item.src, item);
        added.push(item);
      }
      if (added.length > 0) {
        postToDock('NEXUS_APPEND_MEDIA', { newItems: added });
        try {
          chrome.runtime.sendMessage({ action: 'updateBadge', count: mediaCache.size }).catch(() => {});
        } catch {}
      }
      sendResponse({ success: true, added: added.length });
      return;
    }

    if (msg.action === 'NEXUS_REQUEST_PAGE_CAPTURE') {
      extractHostPageForDossier(msg.method || 'main-content', msg.customSelectionText).then((payload) => {
        sendResponse({
          success: Boolean(payload && payload.content && payload.content.length > 10),
          reason: payload?.emptyReason,
          payload,
        });
      });
      return true; // mantem o canal aberto: sendResponse chega de forma assincrona acima
    }
    if (msg.action === 'GET_QUICK_MEDIA_STATS') {
      // Mesma varredura do dock (antes contava todo <img>/<svg>, inclusive icones e pixels)
      if (!isExtensionDisabled && !isExtensionPaused) scanPageDOM();
      const all = Array.from(mediaCache.values());
      const isSvg = (m) => /\.svg(\?|#|$)/i.test(m.src || '') || String(m.src || '').startsWith('data:image/svg');
      const vids = all.filter((m) => m.type === 'video').length;
      const svgs = all.filter((m) => m.type !== 'video' && isSvg(m)).length;
      const imgs = all.length - vids - svgs;
      sendResponse({ success: true, imgs, vids, svgs, total: all.length, disabled: isExtensionDisabled, paused: isExtensionPaused, dockMode: isDockModeEnabled });
      return;
    }
    if (msg.action === 'SET_GLOBAL_DISABLED') {
      isExtensionDisabled = Boolean(msg.disabled);
      setExtensionPauseState(isExtensionDisabled);
      toggleDock(false);
      sendResponse({ success: true, isExtensionDisabled });
      return;
    }
    if (msg.action === 'TOGGLE_NEXUS_LENS') {
      toggleNexusLens();
      sendResponse({ success: true, isLensActive });
      return;
    }
    if (msg.action === 'ACTIVATE_NEXUS_LENS') {
      if (msg.mediaUrl) {
        const match = Array.from(document.querySelectorAll('img, video')).find(
          (m) => m.src === msg.mediaUrl || m.currentSrc === msg.mediaUrl
        );
        if (match) {
          activateNexusLensOnElement(match);
          sendResponse({ success: true, targeted: true });
          return;
        }
      }
      toggleNexusLens(true);
      sendResponse({ success: true });
      return;
    }
    if (msg.action === 'SET_MODE_DOCK') {
      isDockModeEnabled = Boolean(msg.enabled);
      if (!isDockModeEnabled) {
        toggleDock(false);
      }
      sendResponse({ success: true, isDockModeEnabled });
      return;
    }
    if (msg.action === 'SET_MODE_INLINE') {
      isInlineModeEnabled = Boolean(msg.enabled);
      if (isInlineModeEnabled) {
        injectInlineMediaBadges();
      } else {
        removeInlineMediaBadges();
      }
      sendResponse({ success: true, isInlineModeEnabled });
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
    if (msg.action === 'quickScan' || msg.action === 'scanNow' || msg.action === 'NEXUS_SCAN_REQUEST') {
      ensureInitialized();
      fullScanAndSync();
      sendResponse({ success: true, count: mediaCache.size });
      return;
    }
    if (msg.action === 'NEXUS_CONTEXT_INSPECT_IMAGE' && msg.src) {
      ensureInitialized();
      fullScanAndSync();
      toggleDock(true);
      const targetItem = mediaCache.get(msg.src) || {
        id: 'ctx_' + Date.now(),
        src: msg.src,
        type: 'img',
        title: document.title || 'Imagem Capturada',
        titleFromPage: true,
        sourceUrl: window.location.href,
        sourceDomain: window.location.hostname
      };
      postToDock('NEXUS_OPEN_DOSSIER_DIRECT', { item: targetItem, initialTab: 'reverse-search' });
      sendResponse({ success: true });
      return;
    }
    if (msg.action === 'NEXUS_CONTEXT_INSPECT_VIDEO' && msg.src) {
      ensureInitialized();
      const vids = Array.from(document.querySelectorAll('video'));
      const targetVid = vids.find(v => v.src === msg.src || v.currentSrc === msg.src) || vids[0];
      if (targetVid) {
        showVideoHUD(targetVid);
        triggerNativePiP(targetVid);
      } else {
        toggleDock(true);
      }
      sendResponse({ success: true });
      return;
    }
    if (msg.action === 'NEXUS_SELECTED_TEXT' && msg.text) {
      ensureInitialized();
      toggleDock(true);
      postToDock('NEXUS_SELECTED_TEXT', { text: msg.text });
      sendResponse({ success: true });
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

      const isHlsStream = msg.type === 'hls' || msg.url.includes('.m3u8');
      // Variantes do mesmo video (mobile.m3u8, sd.m3u8, hd.m3u8, hlsv4_*.m3u8) viram UM item por diretorio.
      // Antes: cada variante virava um tile separado (Estadao: dezenas de tiles quebrados).
      let streamKey = `stream:${msg.url}`;
      if (isHlsStream) {
        try {
          const uo = new URL(msg.url);
          streamKey = `stream-dir:${uo.origin}${uo.pathname.replace(/[^/]*$/, '')}`;
        } catch {}
      }
      if (!associated && !mediaCache.has(streamKey)) {
        const isHls = isHlsStream;
        const item = {
          id: idCounter++,
          src: msg.url,
          thumbSrc: '',
          videoUrl: msg.url,
          postUrl: window.location.href,
          type: 'video',
          title: isHls
            ? `Stream HLS (${new URL(msg.url).pathname.split('/').slice(-2, -1)[0] || new URL(msg.url).pathname.split('/').pop() || 'live'})`
            : `Vídeo da Rede (${new URL(msg.url).pathname.split('/').pop() || 'stream'})`,
          alt: 'Fluxo de Vídeo Detectado na Rede',
          // Dimensoes desconhecidas ate reproduzir (antes: 1280x720 inventado)
          width: undefined,
          height: undefined,
          elementId: '',
          originTag: isHls ? 'hls_stream' : 'network_video',
          isProtectedStream: false,
          sourceUrl: window.location.href,
          sourceDomain: window.location.hostname,
          sourceTitle: document.title,
        };
        mediaCache.set(streamKey, item);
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
    chrome.storage.local.get(['nexus_disabled', 'nexus_auto_load', 'nexus_mode_dock', 'nexus_mode_inline', 'nexus_e2e'], (res) => {
      nexusE2EMode = res?.nexus_e2e === true;
      isExtensionDisabled = Boolean(res?.nexus_disabled);
      isAutoLoadEnabled = Boolean(res?.nexus_auto_load);
      if (res?.nexus_mode_dock !== undefined) isDockModeEnabled = Boolean(res.nexus_mode_dock);
      if (res?.nexus_mode_inline !== undefined) isInlineModeEnabled = Boolean(res.nexus_mode_inline);

      if (isExtensionDisabled) {
        setExtensionPauseState(true);
        toggleDock(false);
        return;
      }

      // Subframes ficam dormentes ate o frame principal pedir varredura (NEXUS_FRAME_SCAN)
      if (!IS_TOP) return;

      if (isInlineModeEnabled) {
        setTimeout(injectInlineMediaBadges, 800);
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
            removeInlineMediaBadges();
            ['gal-pro-panel', 'gal-pro-lightbox', 'gal-pro-focus', 'nexus-extractor-container', 'nexus-floating-badge', 'nexus-sniper-card', 'nexus-focus-overlay', 'nexus-universal-video-hud'].forEach((id) => {
              const el = document.getElementById(id);
              if (el) el.remove();
            });
            document.querySelectorAll('.nexus-universal-video-hud, #nexus-floating-badge').forEach((el) => el.remove());
          } else {
            setExtensionPauseState(false);
          }
        }
        if (changes.nexus_mode_dock) {
          isDockModeEnabled = Boolean(changes.nexus_mode_dock.newValue);
          if (!isDockModeEnabled) toggleDock(false);
        }
        if (changes.nexus_mode_inline) {
          isInlineModeEnabled = Boolean(changes.nexus_mode_inline.newValue);
          if (isInlineModeEnabled) injectInlineMediaBadges();
          else removeInlineMediaBadges();
        }
        if (changes.nexus_auto_load) {
          isAutoLoadEnabled = Boolean(changes.nexus_auto_load.newValue);
        }
      }
    });
  }

  // Citar trecho selecionado (Spec: quote-semantic-discovery). Botao so aparece com o mouse sobre o texto
  // selecionado (openspec/changes/ux-phase1-honest-main-path); antes surgia em toda selecao de qualquer site.
  (function setupQuoteSelectionCapture() {
    if (!IS_TOP) return;
    let quoteBtn = null;
    let selectionRects = [];
    let selectionText = '';
    let quoteHideTimer = null;

    function removeQuoteBtn() {
      clearTimeout(quoteHideTimer);
      if (quoteBtn) {
        quoteBtn.remove();
        quoteBtn = null;
      }
    }

    function pointerOverSelection(x, y) {
      return selectionRects.some((r) => x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= r.bottom + 6);
    }

    function showQuoteBtn() {
      if (quoteBtn || !selectionRects.length) return;
      const first = selectionRects[0];
      quoteBtn = document.createElement('button');
      quoteBtn.id = 'nexus-quote-capture-badge';
      quoteBtn.type = 'button';
      quoteBtn.setAttribute('aria-label', 'Citar o trecho selecionado no Nexus');
      quoteBtn.style.cssText = `
        position: fixed !important;
        top: ${Math.max(10, first.top - 36)}px !important;
        left: ${Math.max(10, Math.min(window.innerWidth - 150, first.left))}px !important;
        background: var(--nx-inj-surface) !important;
        color: var(--nx-inj-text) !important;
        border: 1px solid var(--nx-inj-border) !important;
        padding: 6px 12px !important;
        border-radius: 8px !important;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
        font-size: 12px !important;
        font-weight: 600 !important;
        z-index: 2147483646 !important;
        cursor: pointer !important;
        box-shadow: 0 8px 24px rgba(0,0,0,0.45) !important;
        display: flex !important;
        align-items: center !important;
        gap: 6px !important;
      `;
      quoteBtn.innerHTML = `
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
        <span>Citar</span>
      `;
      quoteBtn.addEventListener('mouseenter', () => clearTimeout(quoteHideTimer));
      quoteBtn.addEventListener('mousedown', (evt) => {
        evt.stopPropagation();
        evt.preventDefault();
        const text = selectionText;
        toggleDock(true);
        postToDock('NEXUS_CAPTURE_QUOTE', { text });
        removeQuoteBtn();
      });
      document.body.appendChild(quoteBtn);
    }

    document.addEventListener('mouseup', (e) => {
      if (isExtensionPaused || isExtensionDisabled) return;
      if (container && container.contains(e.target)) return;
      if (quoteBtn && quoteBtn.contains(e.target)) return;
      const selection = window.getSelection();
      const text = selection ? selection.toString().trim() : '';
      if (text.length > 20 && selection.rangeCount > 0) {
        selectionText = text;
        selectionRects = Array.from(selection.getRangeAt(0).getClientRects());
      } else {
        selectionText = '';
        selectionRects = [];
        removeQuoteBtn();
      }
    });

    document.addEventListener('mousemove', (e) => {
      if (!selectionRects.length || isExtensionPaused || isExtensionDisabled) return;
      if (quoteBtn && quoteBtn.contains(e.target)) return;
      if (pointerOverSelection(e.clientX, e.clientY)) {
        clearTimeout(quoteHideTimer);
        showQuoteBtn();
      } else if (quoteBtn) {
        clearTimeout(quoteHideTimer);
        quoteHideTimer = setTimeout(removeQuoteBtn, 400);
      }
    }, { passive: true });

    window.addEventListener('scroll', () => {
      selectionRects = [];
      removeQuoteBtn();
    }, { passive: true, capture: true });

    document.addEventListener('selectionchange', () => {
      const selection = window.getSelection();
      if (!selection || !selection.toString().trim()) {
        selectionRects = [];
        removeQuoteBtn();
      }
    });
  })();
  // Busca reversa por upload (TinEye, Baidu, Lenso).
  // Antes: lia "nexus_pending_search" que nenhum codigo gravava e baixava a imagem com CORS da pagina,
  // entao nenhum buscador recebia a imagem. Agora o background (START_UPLOAD_REVERSE_SEARCH) grava a
  // imagem como data URL. PimEyes/FaceCheck (reconhecimento facial) nao sao automatizados de proposito.
  // Importacao assistida de resultados (openspec/changes/assisted-result-import): em paginas de RESULTADO
  // de buscadores reversos abertas pelo usuario, um botao coleta os links externos visiveis SO no clique.
  (function setupResultImportButton() {
    if (!IS_TOP || typeof chrome === 'undefined' || !chrome.storage?.local) return;
    const Rules = self.NexusSearchResults;
    if (!Rules) return;
    const BUTTON_ID = 'nexus-import-results-btn';
    const IMPORT_KEY = 'nexus_imported_results';

    // Coleta dentro do contêiner de paginas que contem a imagem, quando o buscador tem um (ex.: Yandex "Sites")
    const collectVisibleHrefs = (engine) => {
      const selector = Rules.containerSelectorFor(engine);
      const scope = (selector && document.querySelector(selector)) || document;
      return Array.from(scope.querySelectorAll('a[href]'))
        .filter((a) => !a.closest(`#${BUTTON_ID}, #nexus-extractor-container`) && a.getClientRects().length > 0)
        .map((a) => a.href);
    };
    const IMPORT_WAIT_MS = 25000;
    let importing = false;

    const flash = (btn, text, isError) => {
      btn.textContent = text;
      btn.style.setProperty('background', isError ? 'var(--nx-inj-danger-bg)' : 'var(--nx-inj-ok-bg)', 'important');
      setTimeout(() => {
        btn.textContent = 'Importar para o Nexus';
        btn.style.setProperty('background', 'var(--nx-inj-bg)', 'important');
      }, 3500);
    };

    const ensureButton = () => {
      const detected = Rules.detectResultPage(location.href);
      const existing = document.getElementById(BUTTON_ID);
      if (!detected) {
        existing?.remove();
        return;
      }
      if (existing) return;
      const btn = document.createElement('button');
      btn.id = BUTTON_ID;
      btn.type = 'button';
      btn.textContent = 'Importar para o Nexus';
      btn.setAttribute('aria-label', `Importar para o Nexus os links de outros sites desta página do ${detected.label}`);
      btn.style.cssText =
        'position:fixed!important;bottom:20px!important;right:20px!important;z-index:2147483646!important;background:var(--nx-inj-bg)!important;color:var(--nx-inj-text)!important;' +
        'border:1px solid var(--nx-inj-border)!important;border-radius:8px!important;padding:10px 14px!important;font:600 12px -apple-system,Segoe UI,sans-serif!important;cursor:pointer!important;box-shadow:0 8px 24px rgba(0,0,0,.45)!important;';
      btn.addEventListener('click', async () => {
        const current = Rules.detectResultPage(location.href);
        if (!current || importing) return;
        importing = true;
        // Buscadores carregam os resultados depois da pagina (TinEye leva ~18 s): espera ate 25 s apos o clique
        let links = Rules.filterResultLinks(collectVisibleHrefs(current.engine));
        const startedAt = Date.now();
        while (links.length === 0 && Date.now() - startedAt < IMPORT_WAIT_MS) {
          btn.textContent = 'Aguardando os resultados carregarem...';
          await new Promise((r) => setTimeout(r, 1500));
          links = Rules.filterResultLinks(collectVisibleHrefs(current.engine));
        }
        importing = false;
        if (links.length === 0) {
          flash(btn, 'Nenhum link de outro site nesta página', true);
          return;
        }
        chrome.storage.local.get(IMPORT_KEY, (data) => {
          const history = Array.isArray(data?.[IMPORT_KEY]) ? data[IMPORT_KEY] : [];
          const entry = { engine: current.engine, label: current.label, pageUrl: location.href, links, at: Date.now() };
          chrome.storage.local.set({ [IMPORT_KEY]: [entry, ...history].slice(0, 10) }, () => {
            document.documentElement.setAttribute('data-nexus-imported', String(links.length));
            flash(btn, `${links.length} ${links.length === 1 ? 'link enviado' : 'links enviados'} para Descobrir origem`, false);
          });
        });
      });
      document.body.appendChild(btn);
    };

    ensureButton();
    // Buscadores sao SPAs: a URL de resultados pode mudar sem recarregar a pagina
    let lastHref = location.href;
    setInterval(() => {
      if (location.href !== lastHref) {
        lastHref = location.href;
        ensureButton();
      }
    }, 1500);
  })();

  (function setupAutoSearchInjector() {
    if (!IS_TOP) return;
    const hostname = window.location.hostname;
    const UPLOAD_TARGETS = { 'tineye.com': 'tineye', 'baidu.com': 'baidu', 'lenso.ai': 'lenso' };
    const targetDomain = Object.keys(UPLOAD_TARGETS).find((domain) => matchesHost(hostname, domain));

    if (!targetDomain || typeof chrome === 'undefined' || !chrome.storage?.local) {
      return;
    }
    const engine = UPLOAD_TARGETS[targetDomain];

    const showFailure = (reason) => {
      document.documentElement.setAttribute('data-nexus-upload-error', reason);
      const box = document.createElement('div');
      box.className = 'nexus-inj-alert';
      box.setAttribute('role', 'alert');
      box.style.cssText = 'position:fixed!important;top:24px!important;left:50%!important;transform:translateX(-50%)!important;background:var(--nx-inj-danger-bg)!important;color:var(--nx-inj-text)!important;padding:10px 16px!important;border-radius:8px!important;font:600 12px -apple-system,Segoe UI,sans-serif!important;z-index:2147483647!important;border:1px solid var(--nx-inj-danger)!important;max-width:90vw!important;';
      box.textContent = `Nexus: ${reason}`;
      document.body.appendChild(box);
    };

    chrome.storage.local.get('nexus_pending_search', async (data) => {
      const pending = data?.nexus_pending_search;
      if (!pending || !pending.dataUrl) return;

      // Pedido valido por 2 minutos
      if (Date.now() - pending.timestamp > 120000) {
        chrome.storage.local.remove('nexus_pending_search');
        return;
      }
      if (Array.isArray(pending.engines) && !pending.engines.includes(engine)) return;

      // Resultado por buscador fica no storage (sobrevive a navegacao do site apos o upload).
      // So e gravado em caso de SUCESSO: se a pagina for uma verificacao anti-robo, o script roda de
      // novo quando o site recarregar apos a verificacao.
      const resultKey = `nexus_upload_result_${engine}_${pending.timestamp}`;
      const already = await new Promise((resolve) => chrome.storage.local.get(resultKey, (d) => resolve(d?.[resultKey])));
      if (already?.status === 'injected') return;
      const recordResult = (value) =>
        new Promise((resolve) => chrome.storage.local.set({ [resultKey]: { ...value, url: location.href, at: Date.now() } }, resolve));

      const isChallengePage = () =>
        /just a moment|um momento|checking your browser|verificando|attention required/i.test(document.title) ||
        Boolean(document.querySelector('#challenge-form, #cf-challenge-running, [name="cf-turnstile-response"], iframe[src*="challenges.cloudflare.com"]'));

      try {
        let input = null;
        let sawChallenge = false;
        for (let attempt = 0; attempt < 40; attempt++) {
          input = document.querySelector('input[type=file]');
          if (input) break;
          if (isChallengePage()) sawChallenge = true;
          await new Promise((r) => setTimeout(r, 400));
        }

        if (!input) {
          if (sawChallenge || isChallengePage()) {
            // Aguarda: apos a verificacao o site recarrega e este script tenta de novo
            document.documentElement.setAttribute('data-nexus-upload-waiting', 'challenge');
            await recordResult({ status: 'blocked-by-challenge' });
            return;
          }
          await recordResult({ status: 'input-not-found' });
          showFailure(`Não foi possível enviar a imagem: o campo de envio não foi encontrado em ${targetDomain} (o site pode ter mudado ou pedir uma verificação). Envie a imagem manualmente.`);
          return;
        }

        const blob = await (await fetch(pending.dataUrl)).blob();
        const ext = ((blob.type || 'image/png').split('/')[1] || 'png').replace('jpeg', 'jpg');
        const file = new File([blob], `nexus_busca_reversa.${ext}`, { type: blob.type || 'image/png' });
        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        document.documentElement.setAttribute('data-nexus-upload-injected', engine);
        await recordResult({ status: 'injected', fileName: file.name, fileBytes: file.size });

        // Show friendly on-page floating feedback banner (monochrome, zero emojis)
        const banner = document.createElement('div');
        banner.className = 'nexus-inj-banner';
        banner.style.cssText = `
          position: fixed !important;
          top: 24px !important;
          left: 50% !important;
          transform: translateX(-50%) !important;
          background: var(--nx-inj-bg) !important;
          color: var(--nx-inj-text) !important;
          padding: 10px 20px !important;
          border-radius: 8px !important;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
          font-weight: 600 !important;
          font-size: 12px !important;
          z-index: 2147483647 !important;
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.7) !important;
          border: 1px solid var(--nx-inj-border) !important;
          display: flex !important;
          align-items: center !important;
          gap: 8px !important;
        `;
        banner.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="20 6 9 17 4 12"/></svg>
          <span>Imagem enviada. Confira os resultados nesta página.</span>
        `;
        document.body.appendChild(banner);
        setTimeout(() => {
          banner.style.opacity = '0';
          banner.style.transition = 'opacity 0.5s ease';
          setTimeout(() => banner.remove(), 500);
        }, 4500);
      } catch (err) {
        await recordResult({ status: 'error', error: String(err?.message || err) });
        showFailure(`Não foi possível colocar a imagem no campo de envio (${err?.message || err}). Envie a imagem manualmente.`);
      }
    });
  })();
})();

