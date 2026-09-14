// Nexus Extractor Pro — Background Service Worker (Manifest V3)

// 1. Global Multitab Media Pool (Stores & synchronizes media extracted across all open tabs)
const globalMediaPool = new Map(); // src -> MediaItem with source metadata

// Broadcast global media updates to all active tabs running the dock
function broadcastGlobalFeed() {
  const globalList = Array.from(globalMediaPool.values());
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach((tab) => {
      if (tab.id && tab.id >= 0) {
        chrome.tabs.sendMessage(tab.id, {
          action: "GLOBAL_FEED_UPDATED",
          globalList,
          totalGlobalCount: globalList.length,
        }).catch(() => {});
      }
    });
  });
}

// 2. Clear any legacy DeclarativeNetRequest rules that could interfere with video streaming
function clearLegacyNetRules() {
  if (chrome.declarativeNetRequest) {
    try {
      if (chrome.declarativeNetRequest.updateDynamicRules) {
        chrome.declarativeNetRequest.updateDynamicRules({
          removeRuleIds: [1001, 1002, 1003, 1, 2, 3],
        }).catch(() => {});
      }
      if (chrome.declarativeNetRequest.getDynamicRules) {
        chrome.declarativeNetRequest.getDynamicRules((rules) => {
          if (chrome.runtime.lastError) return;
          if (Array.isArray(rules) && rules.length > 0) {
            chrome.declarativeNetRequest.updateDynamicRules({
              removeRuleIds: rules.map((r) => r.id),
            });
          }
        });
      }
    } catch (err) {
      console.warn("Legacy rule cleanup ignored:", err);
    }
  }
}

clearLegacyNetRules();

// 2a. Menus de Contexto Nativos (Chromium ContextMenus API)
function setupContextMenus() {
  if (!chrome.contextMenus) return;
  try {
    chrome.contextMenus.removeAll(() => {
      chrome.contextMenus.create({
        id: "nexus-inspect-image",
        title: "Nexus: Inspecionar Dossiê & Metabusca",
        contexts: ["image"],
      });
      chrome.contextMenus.create({
        id: "nexus-inspect-video",
        title: "Nexus: Destacar Vídeo em Janela PiP",
        contexts: ["video"],
      });
      chrome.contextMenus.create({
        id: "nexus-quote-search",
        title: "Nexus: Identificar Citação & Autor",
        contexts: ["selection"],
      });
      chrome.contextMenus.create({
        id: "nexus-scan-page",
        title: "Nexus: Minerar Todas as Mídias desta Página",
        contexts: ["page"],
      });
      chrome.contextMenus.create({
        id: "nexus-open-sidepanel",
        title: "Nexus: Abrir na Barra Lateral (Side Panel)",
        contexts: ["action", "page"],
      });
      // Criado aqui (dentro do removeAll) para sobreviver ao onStartup.
      chrome.contextMenus.create({
        id: "nexus_lens_snip",
        title: "Inspecionar com Nexus Lens (Alt+S)",
        contexts: ["all"],
      });
    });
  } catch (err) {
    console.warn("[Nexus Extractor] Falha ao registrar menus de contexto:", err);
  }
}

// Ouvinte de cliques nos menus de contexto nativos
if (chrome.contextMenus?.onClicked) {
  chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (!tab?.id || tab.id < 0) return;

    if (info.menuItemId === "nexus_lens_snip") {
      chrome.tabs.sendMessage(tab.id, {
        action: "ACTIVATE_NEXUS_LENS",
        mediaUrl: info.srcUrl || info.linkUrl || null,
      }).catch(() => {});
      return;
    }

    if (info.menuItemId === "nexus-open-sidepanel") {
      if (chrome.sidePanel?.open) {
        chrome.sidePanel.open({ tabId: tab.id }).catch((err) => {
          console.warn("[Nexus SidePanel] Falha ao abrir:", err);
        });
      }
      return;
    }

    if (info.menuItemId === "nexus-inspect-image") {
      chrome.tabs.sendMessage(tab.id, {
        action: "NEXUS_CONTEXT_INSPECT_IMAGE",
        src: info.srcUrl,
      }).catch(() => {});
      return;
    }

    if (info.menuItemId === "nexus-inspect-video") {
      chrome.tabs.sendMessage(tab.id, {
        action: "NEXUS_CONTEXT_INSPECT_VIDEO",
        src: info.srcUrl,
      }).catch(() => {});
      return;
    }

    if (info.menuItemId === "nexus-quote-search") {
      chrome.tabs.sendMessage(tab.id, {
        action: "NEXUS_SELECTED_TEXT",
        text: info.selectionText,
      }).catch(() => {});
      return;
    }

    if (info.menuItemId === "nexus-scan-page") {
      chrome.tabs.sendMessage(tab.id, {
        action: "NEXUS_SCAN_REQUEST",
      }).catch(() => {});
      return;
    }
  });
}

chrome.runtime.onInstalled.addListener(() => {
  console.log("Nexus Extractor Pro inicializado.");
  clearLegacyNetRules();
  setupContextMenus();
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
  }
});

chrome.runtime.onStartup.addListener(() => {
  clearLegacyNetRules();
  setupContextMenus();
});

// 2b. Global Pause State (Zero CPU/Network Overhead when paused)
let isGlobalExtensionPaused = false;

if (typeof chrome !== 'undefined' && chrome.storage?.local) {
  chrome.storage.local.get(['nexus_disabled'], (res) => {
    isGlobalExtensionPaused = Boolean(res?.nexus_disabled);
  });
}

if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.nexus_disabled) {
      isGlobalExtensionPaused = Boolean(changes.nexus_disabled.newValue);
      if (isGlobalExtensionPaused) {
        chrome.action.setBadgeText({ text: "" });
      }
    }
  });
}

// 3. Network Sniffer for Video & HLS Streams (.m3u8, .mp4, .webm, social media CDNs)
chrome.webRequest.onCompleted.addListener((details) => {
  if (isGlobalExtensionPaused || !details.url) return;
  // Ignore YouTube/Google video requests to prevent player interference
  if (details.url.includes('googlevideo.com') || details.url.includes('youtube.com') || details.url.includes('ytimg.com')) {
    return;
  }

  const url = details.url.toLowerCase();

  // Strictly ignore video chunks, fragmented transport streams (.ts, .m4s) and audio-only parts
  if (
    url.includes('.ts') || 
    url.includes('.m4s') || 
    url.includes('.m4a') || 
    url.includes('.aac') || 
    url.includes('frag=') || 
    url.includes('chunk=') || 
    url.includes('range=') ||
    url.includes('bytes=')
  ) {
    return;
  }

  const isHls = url.includes('.m3u8');
  const isDirectVideo = url.match(/\.(mp4|webm|mov|m4v)(\?.*)?$/i);
  const isSocialVideoCdn = 
    (url.includes('cdninstagram.com') || url.includes('fbcdn.net') || url.includes('tiktokcdn.com') || url.includes('byteoversea.com') || url.includes('video.twimg.com')) &&
    (url.includes('video') || url.includes('.mp4'));

  if (isHls || isDirectVideo || isSocialVideoCdn) {
    if (typeof details.tabId === 'number' && details.tabId >= 0) {
      chrome.tabs.sendMessage(details.tabId, {
        action: "video_stream_detected",
        url: details.url,
        type: isHls ? "hls" : "video",
      }).catch(() => {});
    }
  }
}, { urls: ["<all_urls>"] });

// 4. Message Dispatcher (Downloads, Proxy, Multitab Feed & UI Controls)
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "SET_GLOBAL_PAUSE") {
    isGlobalExtensionPaused = Boolean(message.isPaused);
    if (isGlobalExtensionPaused) {
      chrome.action.setBadgeText({ text: "" });
    }
    // Broadcast immediately to all tabs to purge or disable dock
    chrome.tabs.query({}, (tabs) => {
      if (Array.isArray(tabs)) {
        tabs.forEach((t) => {
          if (t.id && t.id >= 0) {
            chrome.tabs.sendMessage(t.id, {
              action: "SET_GLOBAL_DISABLED",
              disabled: isGlobalExtensionPaused,
            }).catch(() => {});
          }
        });
      }
    });
    sendResponse({ success: true, isPaused: isGlobalExtensionPaused });
    return false;
  }

  // A. Multitab Global Media Synchronization
  if (message.action === "REPORT_MEDIA_ITEMS") {
    if (Array.isArray(message.items) && message.items.length > 0) {
      const originUrl = message.pageUrl || sender.tab?.url || '';
      let domain = 'web';
      try {
        if (originUrl) domain = new URL(originUrl).hostname.replace('www.', '');
      } catch {}

      let addedCount = 0;
      message.items.forEach((item) => {
        if (!item || !item.src) return;
        if (!globalMediaPool.has(item.src)) {
          globalMediaPool.set(item.src, {
            ...item,
            sourceTabId: sender.tab?.id,
            sourceDomain: domain,
            sourceUrl: originUrl,
            sourceTitle: message.pageTitle || sender.tab?.title || domain,
            discoveredAt: Date.now(),
          });
          addedCount++;
        }
      });

      if (addedCount > 0) {
        broadcastGlobalFeed();
      }
    }
    sendResponse({ success: true, totalGlobalCount: globalMediaPool.size });
    return false;
  }

  if (message.action === "GET_GLOBAL_FEED") {
    sendResponse({
      success: true,
      globalList: Array.from(globalMediaPool.values()),
      totalGlobalCount: globalMediaPool.size,
    });
    return false;
  }

  if (message.action === "CLEAR_GLOBAL_FEED") {
    globalMediaPool.clear();
    broadcastGlobalFeed();
    sendResponse({ success: true });
    return false;
  }

  // B. Native Chrome Downloads
  if (message.action === "downloadMedia") {
    chrome.downloads.download({
      url: message.url,
      filename: message.filename || "nexus_media_" + Date.now(),
      saveAs: false,
      conflictAction: "uniquify"
    }, (downloadId) => {
      if (chrome.runtime.lastError) {
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
      } else {
        sendResponse({ success: true, downloadId });
      }
    });
    return true; // async response
  }

  // C. Proxy Fetch for Cross-Origin Media
  if (message.action === "proxyFetchMedia" && message.url) {
    fetch(message.url, { mode: 'cors' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          sendResponse({ success: true, dataUrl: reader.result });
        };
        reader.readAsDataURL(blob);
      })
      .catch((err) => {
        sendResponse({ success: false, error: err.message });
      });
    return true; // async response
  }

  // D. Badge & Dock Toggle
  if (message.action === "updateBadge") {
    if (isGlobalExtensionPaused) {
      chrome.action.setBadgeText({ text: "", tabId: sender.tab?.id });
      sendResponse({ success: true });
      return;
    }
    const text = message.count > 0 ? String(message.count) : "";
    chrome.action.setBadgeText({ text, tabId: sender.tab?.id });
    chrome.action.setBadgeBackgroundColor({ color: "#00d2ff", tabId: sender.tab?.id });
    sendResponse({ success: true });
  }

  if (message.action === "toggleExtractor") {
    if (isGlobalExtensionPaused) {
      sendResponse({ success: false, reason: 'Extension is disabled' });
      return false;
    }
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.id) {
        chrome.tabs.sendMessage(tabs[0].id, { action: "toggleDock" });
      }
    });
  }

  // E. Open Multiple OSINT Search Tabs (Immune to browser popup blocker)
  if (message.action === "OPEN_SEARCH_TABS" && Array.isArray(message.urls)) {
    message.urls.forEach((url) => {
      if (url && typeof url === 'string') {
        chrome.tabs.create({ url, active: false });
      }
    });
    sendResponse({ success: true, count: message.urls.length });
    return false;
  }

  // E2. Capture Visible Tab for Screen Crop (immune to CORS)
  if (message.action === "CAPTURE_VISIBLE_TAB") {
    const windowId = sender.tab?.windowId || null;
    chrome.tabs.captureVisibleTab(windowId, { format: "png" }, (dataUrl) => {
      if (chrome.runtime.lastError || !dataUrl) {
        sendResponse({ success: false, error: chrome.runtime.lastError?.message || "Capture failed" });
      } else {
        sendResponse({ success: true, dataUrl });
      }
    });
    return true; // async response
  }

  // E3. Lens OSINT Investigation Proxy (bypasses CSP and Mixed-Content on HTTPS sites)
  if (message.action === "INVESTIGATE_LENS") {
    // Aceita tanto { payload: {...} } quanto campos no nivel superior da mensagem.
    let payload;
    if (message.payload && typeof message.payload === "object") {
      payload = message.payload;
    } else {
      const { action: _action, ...rest } = message;
      payload = rest;
    }
    if (!payload.sourceUrl && sender.tab?.url) {
      payload = { ...payload, sourceUrl: sender.tab.url };
    }

    fetch("http://localhost:3008/api/lens-investigate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
      .then(async (res) => {
        let body = null;
        try {
          body = await res.json();
        } catch {
          body = null;
        }
        if (!res.ok) {
          sendResponse({
            success: false,
            status: res.status,
            code: body?.code || `HTTP_${res.status}`,
            error: body?.reason || body?.error || `Servidor respondeu HTTP ${res.status}`,
          });
          return;
        }
        if (!body || typeof body !== "object") {
          sendResponse({
            success: false,
            status: res.status,
            code: "INVALID_RESPONSE",
            error: "Resposta do servidor Nexus não é JSON válido",
          });
          return;
        }
        sendResponse({ success: true, data: body });
      })
      .catch((err) => {
        console.warn("[Nexus Lens] /api/lens-investigate inacessível:", err);
        sendResponse({
          success: false,
          code: "SERVER_OFFLINE",
          error: "Servidor Nexus (localhost:3008) inacessível",
        });
      });
    return true; // async response
  }
});

// F. Keyboard Commands & Context Menus for Nexus Lens (Alt + S)
if (chrome.commands && chrome.commands.onCommand) {
  chrome.commands.onCommand.addListener((command) => {
    if (command === "trigger_nexus_lens") {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]?.id) {
          chrome.tabs.sendMessage(tabs[0].id, { action: "TOGGLE_NEXUS_LENS" }).catch(() => {});
        }
      });
    }
  });
}

// 6. Offscreen Document Manager para compactação assíncrona JSZip (RNF-01 / RF-USR-02)
async function ensureOffscreenDocument() {
  if (!chrome.offscreen) return false;
  try {
    if (chrome.runtime.getContexts) {
      const existingContexts = await chrome.runtime.getContexts({
        contextTypes: ['OFFSCREEN_DOCUMENT'],
      });
      if (existingContexts.length > 0) return true;
    }

    await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['BLOBS'],
      justification: 'Compactação de lotes de mídias sem interferir na renderização de tela (RNF-01)',
    });
    return true;
  } catch (err) {
    console.warn('[Offscreen] Documento já ativo ou não suportado:', err);
    return true;
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'OFFSCREEN_ZIP_REQUEST') {
    ensureOffscreenDocument().then((ready) => {
      if (!ready) {
        sendResponse({ success: false, error: 'Offscreen não inicializado.' });
        return;
      }
      chrome.runtime.sendMessage({
        target: 'offscreen',
        action: 'CREATE_BATCH_ZIP',
        items: message.items,
        zipName: message.zipName
      }, (res) => {
        sendResponse(res);
      });
    });
    return true; // async
  }
});

