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
        title: "Descobrir origem desta imagem",
        contexts: ["image"],
      });
      chrome.contextMenus.create({
        id: "nexus-inspect-video",
        title: "Abrir vídeo em janela flutuante",
        contexts: ["video"],
      });
      chrome.contextMenus.create({
        id: "nexus-quote-search",
        title: "Procurar autor desta citação",
        contexts: ["selection"],
      });
      chrome.contextMenus.create({
        id: "nexus-scan-page",
        title: "Procurar mídias nesta página",
        contexts: ["page"],
      });
      chrome.contextMenus.create({
        id: "nexus-record-tab-audio",
        title: "Gravar áudio desta aba",
        contexts: ["page"],
      });
      chrome.contextMenus.create({
        id: "nexus-open-sidepanel",
        title: "Abrir no painel lateral do Chrome",
        contexts: ["action", "page"],
      });
      // Criado aqui (dentro do removeAll) para sobreviver ao onStartup.
      chrome.contextMenus.create({
        id: "nexus_lens_snip",
        title: "Recortar tela (Alt+S)",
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

    if (info.menuItemId === "nexus-record-tab-audio") {
      if (activeAudioCaptureTabs.has(tab.id)) {
        stopTabAudioCapture(tab.id)
          .then((result) => {
            chrome.contextMenus.update("nexus-record-tab-audio", { title: "Gravar áudio desta aba" });
            chrome.tabs.sendMessage(tab.id, { action: "NEXUS_AUDIO_CAPTURE_DONE", ...result }).catch(() => {});
          })
          .catch((err) => {
            console.warn("[Nexus Audio] Falha ao finalizar gravação:", err);
            chrome.tabs.sendMessage(tab.id, { action: "NEXUS_AUDIO_CAPTURE_ERROR", error: String(err?.message || err) }).catch(() => {});
          });
      } else {
        startTabAudioCapture(tab.id)
          .then(() => {
            chrome.contextMenus.update("nexus-record-tab-audio", { title: "Parar gravação de áudio (clique de novo)" });
            chrome.tabs.sendMessage(tab.id, { action: "NEXUS_AUDIO_CAPTURE_STARTED" }).catch(() => {});
          })
          .catch((err) => {
            console.warn("[Nexus Audio] Falha ao iniciar gravação:", err);
            chrome.tabs.sendMessage(tab.id, { action: "NEXUS_AUDIO_CAPTURE_ERROR", error: String(err?.message || err) }).catch(() => {});
          });
      }
      return;
    }
  });
}

chrome.runtime.onInstalled.addListener((details) => {
  console.log("Nexus Extractor Pro inicializado.");
  clearLegacyNetRules();
  setupContextMenus();
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
  }
  // Boas-vindas so na primeira instalacao, nunca em atualizacao/recarregamento
  // (openspec/changes/ux-phase5-landing-first-use, 2.2).
  if (details.reason === "install") {
    chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") });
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
  // Midias encontradas em iframes (content.js em subframe): repassa ao frame principal da aba
  if (message.action === "FRAME_MEDIA_ITEMS") {
    const tabId = sender.tab?.id;
    if (typeof tabId === "number" && tabId >= 0 && sender.frameId !== 0 && Array.isArray(message.items)) {
      chrome.tabs
        .sendMessage(
          tabId,
          { action: "NEXUS_FRAME_MEDIA_ITEMS", items: message.items.slice(0, 200), frameUrl: message.frameUrl || sender.url || "" },
          { frameId: 0 }
        )
        .catch(() => {});
    }
    sendResponse({ success: true });
    return false;
  }

  // Frame principal pede varredura aos iframes da mesma aba (sem frameId = todos os frames)
  if (message.action === "REQUEST_FRAME_SCAN") {
    const tabId = sender.tab?.id;
    if (typeof tabId === "number" && tabId >= 0 && sender.frameId === 0) {
      chrome.tabs.sendMessage(tabId, { action: "NEXUS_FRAME_SCAN", full: Boolean(message.full) }).catch(() => {});
    }
    sendResponse({ success: true });
    return false;
  }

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
      sendResponse({ success: false, reason: 'O Nexus está desligado.' });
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

  // Aba aberta antes da instalacao: injeta os scripts da extensao sob demanda (openspec/changes/ux-phase1-honest-main-path)
  if (message.action === "ENSURE_CONTENT_SCRIPT") {
    const tabId = Number(message.tabId);
    (async () => {
      try {
        await chrome.scripting.insertCSS({ target: { tabId, allFrames: true }, files: ["styles.css"] }).catch(() => {});
        await chrome.scripting.executeScript({
          target: { tabId, allFrames: true },
          files: ["mediaUrlRules.js", "videoControls.js", "searchResultLinks.js", "content.js"],
        });
        sendResponse({ success: true });
      } catch (err) {
        sendResponse({ success: false, error: err?.message || String(err) });
      }
    })();
    return true; // async
  }

  // E0. Busca assistida por URL (openspec/changes/assisted-result-import): abre os buscadores em abas
  // do navegador do usuario; quem busca e o usuario, e a importacao de links so acontece no clique dele.
  if (message.action === "OPEN_ASSISTED_SEARCH") {
    const imageUrl = typeof message.imageUrl === "string" ? message.imageUrl : "";
    if (!/^https?:\/\//i.test(imageUrl)) {
      sendResponse({ success: false, error: "Para buscar na web, a imagem precisa ter um link público (http ou https)." });
      return false;
    }
    const enc = encodeURIComponent(imageUrl);
    const targets = [
      { engine: "google_lens", url: `https://lens.google.com/uploadbyurl?url=${enc}` },
      { engine: "tineye", url: `https://tineye.com/search?url=${enc}&sort=crawl_date&order=asc` },
      { engine: "yandex", url: `https://yandex.com/images/search?rpt=imageview&url=${enc}` },
      { engine: "bing", url: `https://www.bing.com/images/searchbyimage?cbir=sbi&imgurl=${enc}` },
      { engine: "saucenao", url: `https://saucenao.com/search.php?url=${enc}` },
      { engine: "iqdb", url: `https://iqdb.org/?url=${enc}` },
    ];
    // Promise.allSettled (nao Promise.all): antes, uma unica aba lenta a abrir fazia a resposta inteira
    // atrasar ou o canal de mensagem fechar antes dela chegar ("The message port closed before a
    // response was received"), e o usuario via "Nao foi possivel abrir as buscas" mesmo quando as
    // abas tinham aberto. Agora respondemos com sucesso se ao menos uma abriu, e informamos as que falharam.
    Promise.allSettled(targets.map((t) => chrome.tabs.create({ url: t.url, active: false }).then((tab) => ({ engine: t.engine, tabId: tab.id }))))
      .then((results) => {
        const tabs = results.filter((r) => r.status === "fulfilled").map((r) => r.value);
        const failed = results
          .map((r, i) => (r.status === "rejected" ? targets[i].engine : null))
          .filter(Boolean);
        if (tabs.length === 0) {
          sendResponse({ success: false, error: results[0]?.reason?.message || "Não foi possível abrir nenhuma aba de busca." });
        } else {
          sendResponse({ success: true, tabs, failed });
        }
      })
      .catch((err) => sendResponse({ success: false, error: err?.message || String(err) }));
    return true; // async
  }

  // E1. Busca reversa por UPLOAD (TinEye, Baidu, Lenso): baixa a imagem aqui (sem CORS da pagina),
  // grava como data URL e abre os buscadores; o content script insere o arquivo no campo de upload.
  if (message.action === "START_UPLOAD_REVERSE_SEARCH") {
    startUploadReverseSearch(message)
      .then(sendResponse)
      .catch((err) => sendResponse({ success: false, error: err?.message || String(err) }));
    return true; // async
  }

  // E2. Capture Visible Tab for Screen Crop (immune to CORS)
  if (message.action === "CAPTURE_VISIBLE_TAB") {
    const windowId = sender.tab?.windowId || null;
    chrome.tabs.captureVisibleTab(windowId, { format: "png" }, (dataUrl) => {
      if (chrome.runtime.lastError || !dataUrl) {
        sendResponse({ success: false, error: chrome.runtime.lastError?.message || "Não foi possível capturar a tela." });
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
            error: body?.reason || body?.error || `O serviço do Nexus respondeu com erro (HTTP ${res.status}).`,
          });
          return;
        }
        if (!body || typeof body !== "object") {
          sendResponse({
            success: false,
            status: res.status,
            code: "INVALID_RESPONSE",
            error: "O serviço do Nexus respondeu num formato inesperado. Tente de novo.",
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
          error: "O serviço do Nexus não está disponível neste computador.",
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

// 6. Busca reversa por upload.
// Buscadores de imagem gerais que exigem upload de arquivo.
// PimEyes e FaceCheck (reconhecimento facial de pessoas) NAO sao automatizados de proposito.
const UPLOAD_SEARCH_ENGINES = {
  tineye: { label: "TinEye", url: "https://tineye.com/" },
  baidu: { label: "Baidu", url: "https://graph.baidu.com/pcpage/index?tpl_from=pc" },
  lenso: { label: "Lenso", url: "https://lenso.ai/" },
};
const MAX_UPLOAD_SEARCH_BYTES = 5 * 1024 * 1024;

function bytesToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

async function startUploadReverseSearch({ imageUrl, dataUrl, engines } = {}) {
  const keys = (Array.isArray(engines) && engines.length ? engines : Object.keys(UPLOAD_SEARCH_ENGINES))
    .filter((k) => UPLOAD_SEARCH_ENGINES[k]);
  if (keys.length === 0) throw new Error("Nenhum buscador válido foi informado.");

  let image;
  if (typeof dataUrl === "string" && dataUrl.startsWith("data:image/")) {
    const bytes = Math.round((dataUrl.length - dataUrl.indexOf(",") - 1) * 0.75);
    image = { dataUrl, bytes, mime: dataUrl.slice(5, dataUrl.indexOf(";")) };
  } else if (typeof imageUrl === "string" && /^https?:\/\//i.test(imageUrl)) {
    const res = await fetch(imageUrl);
    if (!res.ok) throw new Error(`Não foi possível baixar a imagem (HTTP ${res.status}).`);
    const mime = (res.headers.get("content-type") || "").split(";")[0];
    if (!mime.startsWith("image/")) throw new Error(`O link não aponta para uma imagem (${mime || "sem tipo"}).`);
    const buffer = await res.arrayBuffer();
    image = { dataUrl: `data:${mime};base64,${bytesToBase64(buffer)}`, bytes: buffer.byteLength, mime };
  } else {
    throw new Error("A imagem não tem link público nem dados locais para enviar.");
  }
  if (image.bytes > MAX_UPLOAD_SEARCH_BYTES) {
    throw new Error(`Imagem grande demais para envio automático (${Math.round(image.bytes / 1024)} KB; o limite é 5 MB).`);
  }

  const timestamp = Date.now();
  await chrome.storage.local.set({
    nexus_pending_search: { dataUrl: image.dataUrl, mime: image.mime, timestamp, engines: keys },
  });

  const tabs = [];
  for (const key of keys) {
    const tab = await chrome.tabs.create({ url: UPLOAD_SEARCH_ENGINES[key].url, active: false });
    tabs.push({ engine: key, tabId: tab.id });
  }
  return { success: true, engines: keys, bytes: image.bytes, mime: image.mime, timestamp, tabs };
}
// Exposto para testes E2E (service worker)
self.startUploadReverseSearch = startUploadReverseSearch;

// O ZIP em lote roda no iframe do dock (extensao), fora da thread da pagina. O caminho via
// offscreen document nao tinha nenhum remetente e foi removido (openspec/changes/creator-and-dev-tools).

// 7. Gravacao do audio da aba (chrome.tabCapture + Offscreen Document + WebAudio).
// Diferente do "ZIP em lote" acima, este offscreen document tem um remetente de verdade: e o
// unico jeito de obter o MediaStream real a partir do streamId de chrome.tabCapture, que so
// existe na service worker mas nao tem navigator.mediaDevices (relatorio 02, item estrategico 3
// — hoje audio so existe como subproduto da captura de video).
const activeAudioCaptureTabs = new Set();

async function ensureOffscreenDocumentForAudio() {
  if (!chrome.offscreen) throw new Error('API "offscreen" indisponível neste navegador.');
  const hasDoc = await chrome.offscreen.hasDocument();
  if (hasDoc) return;
  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['USER_MEDIA'],
    justification: 'Gravar o áudio da aba ativa para extração (chrome.tabCapture exige um documento; a service worker não tem navigator.mediaDevices).',
  });
}

async function startTabAudioCapture(tabId) {
  if (!chrome.tabCapture) throw new Error('API "tabCapture" indisponível neste navegador.');
  await ensureOffscreenDocumentForAudio();
  const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
  const response = await chrome.runtime.sendMessage({ action: 'NEXUS_OFFSCREEN_START_CAPTURE', streamId });
  if (!response?.success) throw new Error(response?.error || 'Falha ao iniciar a gravação de áudio.');
  activeAudioCaptureTabs.add(tabId);
}

async function stopTabAudioCapture(tabId) {
  const response = await chrome.runtime.sendMessage({ action: 'NEXUS_OFFSCREEN_STOP_CAPTURE' });
  activeAudioCaptureTabs.delete(tabId);
  await chrome.offscreen.closeDocument().catch(() => {});
  if (!response?.success) throw new Error(response?.error || 'Falha ao finalizar a gravação de áudio.');
  return { bytes: response.bytes, filename: response.filename };
}

// Exposto para testes E2E (service worker), mesmo padrao de startUploadReverseSearch acima.
self.startTabAudioCapture = startTabAudioCapture;
self.stopTabAudioCapture = stopTabAudioCapture;

