export interface ExtensionFileItem {
  filename: string;
  language: string;
  description: string;
  content: string;
}

export const EXTENSION_MANIFEST: string = JSON.stringify({
  "manifest_version": 3,
  "name": "Nexus Extractor Pro — Extrator de Mídias & Feed",
  "version": "7.5.1",
  "description": "Extraia imagens, vídeos e HLS Streams com visualização em Galeria, Feed, Deep Miner, Modo Sniper e exportação CSV.",
  "permissions": [
    "activeTab",
    "tabs",
    "scripting",
    "downloads",
    "storage",
    "webRequest",
    "contextMenus"
  ],
  "commands": {
    "trigger_nexus_lens": {
      "suggested_key": {
        "default": "Alt+S",
        "mac": "Alt+S"
      },
      "description": "Ativar Nexus Lens (Recorte e Dossiê Visual)"
    }
  },
  "host_permissions": [
    "<all_urls>"
  ],
  "action": {
    "default_popup": "popup.html",
    "default_title": "Abrir Nexus Extractor Pro",
    "default_icon": {
      "16": "icons/icon16.png",
      "48": "icons/icon48.png",
      "128": "icons/icon128.png"
    }
  },
  "background": {
    "service_worker": "background.js"
  },
  "content_scripts": [
    {
      "matches": [
        "<all_urls>"
      ],
      "js": [
        "jszip.min.js",
        "content.js"
      ],
      "css": [
        "styles.css"
      ],
      "run_at": "document_idle"
    }
  ],
  "web_accessible_resources": [
    {
      "resources": [
        "styles.css",
        "icons/*"
      ],
      "matches": [
        "<all_urls>"
      ]
    }
  ]
}, null, 2);

export const EXTENSION_BACKGROUND_JS: string = `// Nexus Extractor Pro — Background Service Worker (Manifest V3)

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

chrome.runtime.onInstalled.addListener(() => {
  console.log("Nexus Extractor Pro inicializado.");
  clearLegacyNetRules();
});

chrome.runtime.onStartup.addListener(() => {
  clearLegacyNetRules();
});

// 3. Network Sniffer for Video & HLS Streams (.m3u8, .mp4, .webm, social media CDNs)
chrome.webRequest.onCompleted.addListener((details) => {
  if (!details.url) return;
  // Ignore YouTube/Google video requests to prevent player interference
  if (details.url.includes('googlevideo.com') || details.url.includes('youtube.com') || details.url.includes('ytimg.com')) {
    return;
  }

  const url = details.url.toLowerCase();
  const isHls = url.includes('.m3u8');
  const isDirectVideo = url.match(/\\.(mp4|webm|mov|m4v)(\\?.*)?$/i);
  const isSocialVideoCdn = 
    (url.includes('cdninstagram.com') || url.includes('fbcdn.net') || url.includes('tiktokcdn.com') || url.includes('byteoversea.com') || url.includes('twimg.com')) &&
    (url.includes('video') || url.includes('bytestart') || url.includes('.mp4'));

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
        if (!res.ok) throw new Error(\`HTTP \${res.status}\`);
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
    const text = message.count > 0 ? String(message.count) : "";
    chrome.action.setBadgeText({ text, tabId: sender.tab?.id });
    chrome.action.setBadgeBackgroundColor({ color: "#00d2ff", tabId: sender.tab?.id });
    sendResponse({ success: true });
  }

  if (message.action === "toggleExtractor") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.id) {
        chrome.tabs.sendMessage(tabs[0].id, { action: "toggleDock" });
      }
    });
  }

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

if (chrome.contextMenus) {
  chrome.runtime.onInstalled.addListener(() => {
    try {
      chrome.contextMenus.create({
        id: "nexus_lens_snip",
        title: "Inspecionar com Nexus Lens (Alt+S)",
        contexts: ["all"],
      });
    } catch {}
  });

  chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === "nexus_lens_snip" && tab?.id) {
      chrome.tabs.sendMessage(tab.id, { 
        action: "ACTIVATE_NEXUS_LENS",
        mediaUrl: info.srcUrl || info.linkUrl || null
      }).catch(() => {});
    }
  });
}
`;

export const EXTENSION_POPUP_HTML: string = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Nexus Extractor Pro</title>
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      width: 320px;
      padding: 14px;
      background: #090d16;
      color: #f1f5f9;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 12px;
      line-height: 1.45;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }

    /* Header Bar */
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .logo-box {
      width: 26px;
      height: 26px;
      border-radius: 8px;
      background: linear-gradient(135deg, #0ea5e9, #6366f1);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 13px;
      font-weight: 800;
      color: #ffffff;
      box-shadow: 0 0 14px rgba(14, 165, 233, 0.45);
    }
    .brand-title {
      font-size: 13px;
      font-weight: 700;
      color: #f8fafc;
      letter-spacing: -0.01em;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .brand-tag {
      font-size: 9px;
      font-weight: 700;
      background: rgba(14, 165, 233, 0.15);
      color: #38bdf8;
      border: 1px solid rgba(14, 165, 233, 0.3);
      padding: 1px 5px;
      border-radius: 6px;
    }

    /* Master Toggle Card (Enable/Disable completely) */
    .master-card {
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 12px;
      padding: 10px 12px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;
      transition: border-color 0.2s, background 0.2s;
    }
    .master-card:hover {
      border-color: rgba(255, 255, 255, 0.14);
    }
    .master-card.disabled {
      background: rgba(239, 68, 68, 0.04);
      border-color: rgba(239, 68, 68, 0.2);
    }
    .status-meta {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .status-title-row {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #10b981;
      box-shadow: 0 0 8px #10b981;
      transition: all 0.2s;
    }
    .status-dot.paused {
      background: #ef4444;
      box-shadow: 0 0 8px #ef4444;
    }
    .status-title {
      font-size: 12px;
      font-weight: 700;
      color: #f8fafc;
    }
    .status-desc {
      font-size: 10px;
      color: #94a3b8;
    }

    /* Modern Switch */
    .switch {
      position: relative;
      display: inline-block;
      width: 38px;
      height: 22px;
      flex-shrink: 0;
    }
    .switch input {
      opacity: 0;
      width: 0;
      height: 0;
    }
    .slider {
      position: absolute;
      cursor: pointer;
      inset: 0;
      background-color: #334155;
      border-radius: 22px;
      transition: 0.25s ease;
      border: 1px solid rgba(255, 255, 255, 0.1);
    }
    .slider:before {
      position: absolute;
      content: "";
      height: 16px;
      width: 16px;
      left: 2px;
      bottom: 2px;
      background-color: #ffffff;
      border-radius: 50%;
      transition: 0.25s cubic-bezier(0.4, 0, 0.2, 1);
      box-shadow: 0 2px 4px rgba(0,0,0,0.3);
    }
    input:checked + .slider {
      background: linear-gradient(135deg, #0ea5e9, #3b82f6);
      border-color: rgba(56, 189, 248, 0.4);
      box-shadow: 0 0 10px rgba(14, 165, 233, 0.4);
    }
    input:checked + .slider:before {
      transform: translateX(16px);
    }

    /* Main CTA Button */
    .btn-main {
      width: 100%;
      background: linear-gradient(135deg, #0284c7 0%, #2563eb 50%, #4f46e5 100%);
      color: #ffffff;
      font-weight: 700;
      font-size: 12px;
      border: 1px solid rgba(255, 255, 255, 0.2);
      padding: 10px 14px;
      border-radius: 10px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;
      box-shadow: 0 6px 18px -4px rgba(14, 165, 233, 0.5);
      transition: all 0.2s ease;
    }
    .btn-main:hover {
      transform: translateY(-1px);
      box-shadow: 0 8px 22px -3px rgba(14, 165, 233, 0.65);
      filter: brightness(1.08);
    }
    .btn-main:active {
      transform: translateY(1px);
    }
    .btn-main-label {
      display: flex;
      align-items: center;
      gap: 7px;
    }
    .kbd-pill {
      background: rgba(0, 0, 0, 0.35);
      padding: 2px 6px;
      border-radius: 5px;
      font-size: 10px;
      font-family: monospace;
      font-weight: 700;
      color: #e0f2fe;
      border: 1px solid rgba(255, 255, 255, 0.15);
    }

    /* 2x2 Quick Action Grid */
    .action-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin-bottom: 12px;
    }
    .grid-btn {
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 10px;
      padding: 9px 10px;
      color: #f1f5f9;
      font-size: 11px;
      font-weight: 600;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 3px;
      cursor: pointer;
      transition: all 0.18s ease;
      text-align: left;
    }
    .grid-btn:hover {
      background: rgba(255, 255, 255, 0.07);
      border-color: rgba(56, 189, 248, 0.35);
      transform: translateY(-1px);
    }
    .grid-btn:active {
      transform: scale(0.98);
    }
    .grid-btn-head {
      display: flex;
      align-items: center;
      gap: 6px;
      font-weight: 700;
      color: #ffffff;
    }
    .grid-btn-sub {
      font-size: 10px;
      color: #94a3b8;
      font-weight: 400;
    }

    /* Auto-Load Setting Row */
    .setting-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 10px;
      background: rgba(255, 255, 255, 0.02);
      border: 1px solid rgba(255, 255, 255, 0.06);
      border-radius: 8px;
      margin-bottom: 10px;
    }
    .setting-label {
      font-size: 11px;
      color: #cbd5e1;
      display: flex;
      align-items: center;
      gap: 5px;
    }

    /* Mini Switch for Settings */
    .mini-switch {
      position: relative;
      display: inline-block;
      width: 30px;
      height: 17px;
      flex-shrink: 0;
    }
    .mini-switch input {
      opacity: 0;
      width: 0;
      height: 0;
    }
    .mini-slider {
      position: absolute;
      cursor: pointer;
      inset: 0;
      background-color: #334155;
      border-radius: 17px;
      transition: 0.2s;
    }
    .mini-slider:before {
      position: absolute;
      content: "";
      height: 13px;
      width: 13px;
      left: 2px;
      bottom: 2px;
      background-color: white;
      border-radius: 50%;
      transition: 0.2s;
    }
    .mini-switch input:checked + .mini-slider {
      background: #0ea5e9;
    }
    .mini-switch input:checked + .mini-slider:before {
      transform: translateX(13px);
    }

    /* Footer */
    .footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 8px;
      border-top: 1px solid rgba(255, 255, 255, 0.07);
      font-size: 10px;
      color: #64748b;
    }
    .footer-tip {
      color: #94a3b8;
    }
    .footer-tip b {
      color: #38bdf8;
    }

    /* Global Disabled Mask (when extension is turned off) */
    .controls-group {
      transition: opacity 0.2s, filter 0.2s;
    }
    .controls-group.is-disabled {
      opacity: 0.45;
      pointer-events: none;
      filter: grayscale(0.6);
    }

    /* Rich Glass Tooltips */
    [data-tooltip] {
      position: relative;
    }
    [data-tooltip]:hover::before {
      content: attr(data-tooltip);
      position: absolute;
      bottom: calc(100% + 7px);
      left: 50%;
      transform: translateX(-50%);
      background: #0f172a;
      color: #e2e8f0;
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 7px;
      padding: 6px 9px;
      font-size: 10.5px;
      font-weight: 500;
      line-height: 1.35;
      width: max-content;
      max-width: 210px;
      text-align: center;
      box-shadow: 0 10px 25px rgba(0, 0, 0, 0.75);
      pointer-events: none;
      z-index: 100;
      white-space: normal;
      animation: tooltipIn 0.15s ease-out;
    }
    [data-tooltip]:hover::after {
      content: '';
      position: absolute;
      bottom: calc(100% + 1px);
      left: 50%;
      transform: translateX(-50%);
      border-width: 6px 6px 0 6px;
      border-style: solid;
      border-color: #0f172a transparent transparent transparent;
      pointer-events: none;
      z-index: 100;
      animation: tooltipIn 0.15s ease-out;
    }

    [data-tooltip-pos="bottom"]:hover::before {
      bottom: auto;
      top: calc(100% + 7px);
    }
    [data-tooltip-pos="bottom"]:hover::after {
      bottom: auto;
      top: calc(100% + 1px);
      border-width: 0 6px 6px 6px;
      border-color: transparent transparent #0f172a transparent;
    }

    [data-tooltip-align="right"]:hover::before {
      left: auto;
      right: 0;
      transform: none;
    }
    [data-tooltip-align="right"]:hover::after {
      left: auto;
      right: 18px;
      transform: none;
    }
    [data-tooltip-align="left"]:hover::before {
      left: 0;
      transform: none;
    }
    [data-tooltip-align="left"]:hover::after {
      left: 18px;
      transform: none;
    }

    @keyframes tooltipIn {
      from { opacity: 0; transform: translateY(3px) translateX(-50%); }
      to { opacity: 1; transform: translateY(0) translateX(-50%); }
    }
    [data-tooltip-align="right"]::before, [data-tooltip-align="left"]::before {
      animation: tooltipInSide 0.15s ease-out !important;
    }
    @keyframes tooltipInSide {
      from { opacity: 0; transform: translateY(3px); }
      to { opacity: 1; transform: translateY(0); }
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <div class="logo-box"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9 12 2"/></svg></div>
      <div class="brand-title">
        Nexus Extractor Pro
        <span class="brand-tag">v7.5</span>
      </div>
    </div>
  </div>

  <div id="masterCard" class="master-card" data-tooltip="Ative ou pause a extensão por completo. Quando pausada, nenhum script opera nas abas." data-tooltip-pos="bottom">
    <div class="status-meta">
      <div class="status-title-row">
        <span id="statusDot" class="status-dot"></span>
        <span id="statusTitle" class="status-title">Extensão Ativada</span>
      </div>
      <span id="statusDesc" class="status-desc">Pronta sob demanda na página</span>
    </div>
    <label class="switch">
      <input type="checkbox" id="masterToggle" checked>
      <span class="slider"></span>
    </label>
  </div>

  <div id="controlsGroup" class="controls-group">
    <!-- Modalidades de Interface / Exibição -->
    <div class="modes-card" style="margin-bottom: 12px; background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 12px; padding: 10px 12px;">
      <div style="font-size: 10px; font-weight: 700; text-transform: uppercase; color: #38bdf8; letter-spacing: 0.05em; margin-bottom: 8px; display: flex; align-items: center; justify-content: space-between;">
        <span>Modalidades de Exibição</span>
        <span style="background: rgba(14, 165, 233, 0.15); color: #38bdf8; padding: 1px 6px; border-radius: 4px; font-size: 9px;">Configurável</span>
      </div>

      <!-- Mode 1: Dock Flutuante -->
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 5px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.06);">
        <div style="display: flex; align-items: center; gap: 8px;">
          <div style="width: 22px; height: 22px; border-radius: 6px; background: rgba(14, 165, 233, 0.15); color: #38bdf8; display: flex; align-items: center; justify-content: center;">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
          </div>
          <div>
            <div style="font-size: 11px; font-weight: 700; color: #f8fafc;">Dock Flutuante</div>
            <div style="font-size: 9px; color: #94a3b8;">Painel lateral com galeria agregada</div>
          </div>
        </div>
        <label class="mini-switch" data-tooltip="Ativa ou desativa a exibição da Dock lateral">
          <input type="checkbox" id="modeDockToggle" checked>
          <span class="mini-slider"></span>
        </label>
      </div>

      <!-- Mode 2: Botões Inline no Feed (Acordeão) -->
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 5px 0 2px 0;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <div style="width: 22px; height: 22px; border-radius: 6px; background: rgba(168, 85, 247, 0.18); color: #c084fc; display: flex; align-items: center; justify-content: center;">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9 12 2"/></svg>
          </div>
          <div>
            <div style="font-size: 11px; font-weight: 700; color: #f8fafc;">Botões Inline (Acordeão)</div>
            <div style="font-size: 9px; color: #94a3b8;">Injeta botões sobre mídias nas páginas</div>
          </div>
        </div>
        <label class="mini-switch" data-tooltip="Injeta botões minimalistas nas imagens e vídeos do Twitter, Facebook, Reddit e web">
          <input type="checkbox" id="modeInlineToggle" checked>
          <span class="mini-slider"></span>
        </label>
      </div>

      <!-- Mode 3: Nexus Lens (Recorte & Dossiê) -->
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 5px 0 2px 0; border-top: 1px solid rgba(255, 255, 255, 0.06); margin-top: 4px;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <div style="width: 22px; height: 22px; border-radius: 6px; background: rgba(6, 182, 212, 0.18); color: #22d3ee; display: flex; align-items: center; justify-content: center;">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg>
          </div>
          <div>
            <div style="font-size: 11px; font-weight: 700; color: #f8fafc;">Nexus Lens (Recorte)</div>
            <div style="font-size: 9px; color: #94a3b8;">Seleção em tela & dossiê OSINT</div>
          </div>
        </div>
        <button id="btnQuickLens" style="background: rgba(6, 182, 212, 0.15); border: 1px solid rgba(6, 182, 212, 0.4); color: #22d3ee; padding: 3px 8px; border-radius: 6px; font-size: 10px; font-weight: 700; cursor: pointer; display: flex; align-items: center; gap: 4px;" data-tooltip="Ativa a ferramenta de recorte na aba ativa (Atalho: Alt+S)">
          <span>Ativar</span>
          <kbd style="font-size: 8px; background: rgba(0,0,0,0.3); padding: 1px 3px; border-radius: 3px; font-family: monospace;">Alt+S</kbd>
        </button>
      </div>
    </div>

    <button id="btnOpenDock" class="btn-main" data-tooltip="Abre o painel completo da dock para visualizar, filtrar, converter e baixar imagens e vídeos desta página." data-tooltip-pos="bottom">
      <div class="btn-main-label">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
        <span>Extrair Mídias da Página</span>
      </div>
      <kbd class="kbd-pill">Alt+X</kbd>
    </button>

    <div class="action-grid">
      <button id="btnSniper" class="grid-btn" data-tooltip="Passe o cursor sobre qualquer foto ou vídeo segurando Alt para inspecionar e baixar na resolução máxima instantaneamente." data-tooltip-align="left">
        <div class="grid-btn-head">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>
          <span>Modo Sniper</span>
        </div>
        <span class="grid-btn-sub">Mira rápida ao passar mouse</span>
      </button>

      <button id="btnDeepMiner" class="grid-btn" data-tooltip="Rola a página de forma contínua para minerar carrosséis, mídias e metadados dinâmicos em feeds infinitos." data-tooltip-align="right">
        <div class="grid-btn-head">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
          <span>Deep Miner</span>
        </div>
        <span class="grid-btn-sub">Auto-scroll de feed</span>
      </button>

      <button id="btnFocusMode" class="grid-btn" data-tooltip="Aplica uma cortina escura de alto contraste ao redor dos elementos para visualização focada sem distrações." data-tooltip-align="left">
        <div class="grid-btn-head">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          <span>Modo Foco</span>
        </div>
        <span class="grid-btn-sub">Dimmer cinematográfico</span>
      </button>

      <button id="btnQuickScan" class="grid-btn" data-tooltip="Analisa o DOM da aba ativa imediatamente para encontrar novas mídias sem precisar abrir a dock inteira." data-tooltip-align="right">
        <div class="grid-btn-head">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/></svg>
          <span>Scan Rápido</span>
        </div>
        <span class="grid-btn-sub">Varredura do DOM</span>
      </button>
    </div>

    <div class="setting-row" data-tooltip="Por padrão desativado para garantir que a extensão não interfira na sua navegação. Ative apenas se quiser escanear tudo automaticamente." data-tooltip-pos="top">
      <span class="setting-label">
        <span>Auto-analisar ao abrir páginas</span>
      </span>
      <label class="mini-switch">
        <input type="checkbox" id="autoLoadToggle">
        <span class="mini-slider"></span>
      </label>
    </div>
  </div>

  <div class="footer">
    <span class="footer-tip">Atalho universal: <b>Alt + X</b></span>
    <span style="color:#64748b;">Modo Seguro & Privado</span>
  </div>

  <script src="popup.js"></script>
</body>
</html>
`;

export const EXTENSION_POPUP_JS: string = `// Nexus Extractor Pro — Popup Script v7.5
// Manages Master Enable/Disable, On-Demand Activation, and Action Dispatching

function broadcastMessage(message, callback) {
  if (typeof chrome === 'undefined' || !chrome.tabs) return;
  chrome.tabs.query({}, (tabs) => {
    if (Array.isArray(tabs)) {
      tabs.forEach((tab) => {
        if (tab.id && tab.id >= 0) {
          chrome.tabs.sendMessage(tab.id, message, () => {
            if (chrome.runtime.lastError) {
              // Silently ignore inactive/internal tabs
            }
          });
        }
      });
    }
    if (callback) callback();
  });
}

function sendTabMessage(message, callback) {
  if (typeof chrome === 'undefined' || !chrome.tabs) return;
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs && tabs[0]?.id) {
      chrome.tabs.sendMessage(tabs[0].id, message, (response) => {
        if (chrome.runtime.lastError) {
          // Ignored
        }
        if (callback) callback(response);
      });
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const masterToggle = document.getElementById('masterToggle');
  const masterCard = document.getElementById('masterCard');
  const statusDot = document.getElementById('statusDot');
  const statusTitle = document.getElementById('statusTitle');
  const statusDesc = document.getElementById('statusDesc');
  const controlsGroup = document.getElementById('controlsGroup');
  const autoLoadToggle = document.getElementById('autoLoadToggle');
  const modeDockToggle = document.getElementById('modeDockToggle');
  const modeInlineToggle = document.getElementById('modeInlineToggle');

  function updateStatusUI(isEnabled) {
    if (isEnabled) {
      masterCard.classList.remove('disabled');
      statusDot.classList.remove('paused');
      statusTitle.textContent = 'Extensão Ativada';
      statusDesc.textContent = 'Pronta sob demanda na página';
      controlsGroup.classList.remove('is-disabled');
    } else {
      masterCard.classList.add('disabled');
      statusDot.classList.add('paused');
      statusTitle.textContent = 'Extensão Desativada';
      statusDesc.textContent = 'Pausada por completo (0% CPU/RAM)';
      controlsGroup.classList.add('is-disabled');
    }
  }

  // Load saved preferences from chrome.storage
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.get(['nexus_disabled', 'nexus_auto_load', 'nexus_mode_dock', 'nexus_mode_inline'], (res) => {
      const isDisabled = Boolean(res.nexus_disabled);
      masterToggle.checked = !isDisabled;
      updateStatusUI(!isDisabled);

      const autoLoad = Boolean(res.nexus_auto_load);
      autoLoadToggle.checked = autoLoad;

      const modeDock = res.nexus_mode_dock !== undefined ? Boolean(res.nexus_mode_dock) : true;
      const modeInline = res.nexus_mode_inline !== undefined ? Boolean(res.nexus_mode_inline) : true;
      if (modeDockToggle) modeDockToggle.checked = modeDock;
      if (modeInlineToggle) modeInlineToggle.checked = modeInline;

      // If disabled, immediately ensure the active tab and all tabs purge and close the dock
      if (isDisabled) {
        sendTabMessage({ action: 'SET_GLOBAL_DISABLED', disabled: true });
        broadcastMessage({ action: 'SET_GLOBAL_DISABLED', disabled: true });
      }
    });
  }

  // Master Toggle change listener
  masterToggle.addEventListener('change', () => {
    const isEnabled = masterToggle.checked;
    const isDisabled = !isEnabled;
    updateStatusUI(isEnabled);

    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.set({ nexus_disabled: isDisabled }, () => {
        chrome.runtime.sendMessage({ action: 'SET_GLOBAL_PAUSE', isPaused: isDisabled }).catch(() => {});
        sendTabMessage({ action: 'SET_GLOBAL_DISABLED', disabled: isDisabled });
        broadcastMessage({ action: 'SET_GLOBAL_DISABLED', disabled: isDisabled });
      });
    }
  });

  // Display Modes Listeners
  if (modeDockToggle) {
    modeDockToggle.addEventListener('change', () => {
      const isChecked = modeDockToggle.checked;
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        chrome.storage.local.set({ nexus_mode_dock: isChecked }, () => {
          sendTabMessage({ action: 'SET_MODE_DOCK', enabled: isChecked });
          broadcastMessage({ action: 'SET_MODE_DOCK', enabled: isChecked });
        });
      }
    });
  }

  if (modeInlineToggle) {
    modeInlineToggle.addEventListener('change', () => {
      const isChecked = modeInlineToggle.checked;
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        chrome.storage.local.set({ nexus_mode_inline: isChecked }, () => {
          sendTabMessage({ action: 'SET_MODE_INLINE', enabled: isChecked });
          broadcastMessage({ action: 'SET_MODE_INLINE', enabled: isChecked });
        });
      }
    });
  }

  // Auto-Load preference toggle
  autoLoadToggle.addEventListener('change', () => {
    const autoLoad = autoLoadToggle.checked;
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.set({ nexus_auto_load: autoLoad }, () => {
        broadcastMessage({ action: 'SET_AUTO_LOAD', autoLoad });
      });
    }
  });

  // Action Buttons
  function triggerAction(actionName) {
    if (!masterToggle.checked) return;
    sendTabMessage({ action: actionName }, () => window.close());
  }

  document.getElementById('btnOpenDock').addEventListener('click', () => triggerAction('openDock'));
  document.getElementById('btnSniper').addEventListener('click', () => triggerAction('toggleSniper'));
  document.getElementById('btnDeepMiner').addEventListener('click', () => triggerAction('toggleMining'));
  document.getElementById('btnFocusMode').addEventListener('click', () => triggerAction('toggleFocus'));
  document.getElementById('btnQuickScan').addEventListener('click', () => triggerAction('scanNow'));

  const btnQuickLens = document.getElementById('btnQuickLens');
  if (btnQuickLens) {
    btnQuickLens.addEventListener('click', () => triggerAction('TOGGLE_NEXUS_LENS'));
  }
});
`;

export const EXTENSION_CONTENT_JS: string = `/**
 * Nexus Extractor Pro — Content Script v7.0 (Manifest V3)
 * Blindado contra vazamento de CSS, conflitos com DOM e Virtual Scroll
 * + Módulos de IA, pHash, Sniper Mode e CSV
 */
(function() {
  if (window.__NEXUS_EXTRACTOR_INITIALIZED__) {
    // Se já foi injetado, apenas alterna a visibilidade
    const panel = document.getElementById('gal-pro-panel');
    if (panel) {
      panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';
    }
    return;
  }
  window.__NEXUS_EXTRACTOR_INITIALIZED__ = true;

  // Limpeza de instâncias antigas
  ['gal-pro-panel', 'gal-pro-lightbox', 'gal-pro-focus'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.remove();
  });

  const state = {
    urls: new Set(),
    media: [],
    filteredMedia: [],
    selected: new Set(),
    isMining: false,
    sniperMode: false,
    minerInterval: null,
    currentIndex: 0,
    currentFilter: 'all',
    viewMode: 'gallery', // 'gallery' ou 'feed'
    config: {
      maxMedia: 1500,
      deepMining: false,
      scrollSpeed: 800,
      minSize: 80
    }
  };

  const icons = {
    robot: \`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4"/><line x1="8" y1="16" x2="8" y2="16"/><line x1="16" y1="16" x2="16" y2="16"/></svg>\`,
    eye: \`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>\`,
    target: \`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>\`,
    scan: \`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/></svg>\`,
    sniper: \`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>\`,
    csv: \`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="16" y2="17"/><line x1="10" y1="9" x2="9" y2="9"/></svg>\`,
    gear: \`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>\`,
    close: \`<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>\`,
    download: \`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>\`,
    link: \`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>\`,
    left: \`<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>\`,
    right: \`<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>\`
  };

  // ESTRUTURA DOM
  const focusBg = document.createElement('div');
  focusBg.id = 'gal-pro-focus';
  document.body.appendChild(focusBg);

  const panel = document.createElement('div');
  panel.id = 'gal-pro-panel';
  panel.innerHTML = \`
    <div class="gal-header" id="gal-header">
      <div class="gal-title">Nexus Extractor Pro v7.0</div>
      <div class="gal-tabs" style="margin: 0 10px;">
        <button class="gal-tab active" id="btn-view-gallery">Galeria</button>
        <button class="gal-tab" id="btn-view-feed">Feed</button>
      </div>
      <div style="display:flex; gap:6px;">
        <button class="gal-btn" id="btn-settings" title="Configurações">\${icons.gear}</button>
        <button class="gal-btn" id="gal-btn-close" style="background:rgba(220,53,69,0.4);border:none;">\${icons.close}</button>
      </div>
    </div>
    <div class="gal-toolbar">
      <div class="gal-tools-row">
        <div style="display:flex; gap:6px;">
          <button class="gal-btn" id="btn-miner">\${icons.robot} Auto-Miner</button>
          <button class="gal-btn" id="btn-scan">\${icons.scan} Scan</button>
          <button class="gal-btn" id="btn-focus">\${icons.eye} Foco</button>
          <button class="gal-btn" id="btn-sniper">\${icons.sniper} Sniper Mode</button>
          <button class="gal-btn" id="btn-csv">\${icons.csv} Export CSV</button>
        </div>
      </div>
      <div class="gal-batch-bar">
        <span style="color:var(--gal-sel); font-weight:bold; font-size:12px;">
          <span id="sel-count">0</span> Selecionadas
        </span>
        <div style="display:flex; gap:6px;">
          <button class="gal-btn" id="btn-sel-all" style="padding:4px 8px;font-size:11px;">Tudo</button>
          <button class="gal-btn" id="btn-sel-none" style="padding:4px 8px;font-size:11px;">Nenhum</button>
          <button class="gal-btn-batch" id="btn-batch-download">Baixar Seleção</button>
        </div>
      </div>
      <div class="gal-tools-row" style="margin-top:4px;">
        <div class="gal-tabs">
          <div class="gal-tab active" data-filter="all">Tudo (<span id="c-all">0</span>)</div>
          <div class="gal-tab" data-filter="img">Img (<span id="c-img">0</span>)</div>
          <div class="gal-tab" data-filter="video">Vid (<span id="c-video">0</span>)</div>
        </div>
        <div id="gal-zoom-container" style="display:flex; align-items:center; gap:6px; font-size:11px;">
          <label>Zoom:</label>
          <input type="range" id="gal-zoom" min="90" max="280" value="140" style="width:90px;">
        </div>
      </div>
    </div>
    <div class="gal-content" id="gal-content">
      <div class="gal-grid layout-gallery" id="gal-grid"></div>
    </div>
    <div id="gal-settings-panel">
      <h3 style="margin:0 0 10px 0; color:var(--gal-theme); font-size:16px;">Configurações do Robô</h3>
      <div class="gal-setting-group">
        <label>Deep Miner (Clica em "Ver Mais")</label>
        <input type="checkbox" id="cfg-deep" style="transform:scale(1.2);">
      </div>
      <div class="gal-setting-group">
        <label>Tamanho Mínimo (px)</label>
        <input type="number" id="cfg-min-size" value="80" style="width:70px;padding:4px;border-radius:4px;">
      </div>
      <div class="gal-setting-group">
        <label>Limite de Mídias</label>
        <input type="number" id="cfg-max" value="1500" style="width:70px;padding:4px;border-radius:4px;">
      </div>
      <div class="gal-setting-group">
        <label>Distância do Scroll (px)</label>
        <input type="range" id="cfg-speed" min="300" max="1500" value="800">
      </div>
      <button class="gal-btn" id="btn-save-cfg" style="justify-content:center;margin-top:auto;background:#00d2ff;color:#000;font-weight:bold;">Salvar Configurações</button>
    </div>
  \`;
  document.body.appendChild(panel);

  const lightbox = document.createElement('div');
  lightbox.id = 'gal-pro-lightbox';
  lightbox.innerHTML = \`
    <div class="gal-lb-toolbar">
      <button class="gal-lb-btn" id="gal-lb-download" title="Baixar Mídia">\${icons.download}</button>
      <button class="gal-lb-btn" id="gal-lb-link" title="Abrir Original">\${icons.link}</button>
      <button class="gal-lb-btn" id="gal-lb-close" title="Fechar (ESC)">\${icons.close}</button>
    </div>
    <button class="gal-lb-btn" id="gal-lb-prev">\${icons.left}</button>
    <div id="gal-lb-container" style="display:flex;justify-content:center;align-items:center;width:100%;"></div>
    <button class="gal-lb-btn" id="gal-lb-next">\${icons.right}</button>
  \`;
  document.body.appendChild(lightbox);

  // INTERSECTION OBSERVER PARA FEED
  const feedObserver = new IntersectionObserver((entries) => {
    if (state.viewMode !== 'feed') return;
    entries.forEach(entry => {
      const vid = entry.target.querySelector('video');
      if (vid) {
        if (entry.isIntersecting) {
          try { vid.play(); } catch(e) {}
        } else {
          try { vid.pause(); } catch(e) {}
        }
      }
    });
  }, {
    root: document.getElementById('gal-content'),
    threshold: 0.6
  });

  const grid = document.getElementById('gal-grid');

  function updateCounts() {
    const counts = { all: state.media.length, img: 0, video: 0 };
    state.media.forEach(m => counts[m.type]++);
    ['all', 'img', 'video'].forEach(t => {
      const el = document.getElementById(\`c-\${t}\`);
      if (el) el.innerText = counts[t];
    });
    const selCountEl = document.getElementById('sel-count');
    if (selCountEl) selCountEl.innerText = state.selected.size;

    // Atualiza badge da extensão se estiver em contexto chrome extension
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({ action: "updateBadge", count: state.media.length });
    }
  }

  function toggleSelection(id, boxElement, checkboxElement) {
    if (state.selected.has(id)) {
      state.selected.delete(id);
      boxElement.classList.remove('selected');
      checkboxElement.checked = false;
    } else {
      state.selected.add(id);
      boxElement.classList.add('selected');
      checkboxElement.checked = true;
    }
    updateCounts();
  }

  function renderItem(item) {
    if (state.currentFilter !== 'all' && state.currentFilter !== item.type) return;

    const box = document.createElement('div');
    box.className = \`gal-item-box \${state.selected.has(item.id) ? 'selected' : ''}\`;

    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.className = 'gal-checkbox';
    chk.checked = state.selected.has(item.id);
    chk.onclick = (e) => {
      e.stopPropagation();
      toggleSelection(item.id, box, chk);
    };

    let el;
    if (item.type === 'video') {
      el = document.createElement('video');
      el.muted = true;
      el.loop = true;
      el.playsInline = true;
      el.preload = "metadata";
      el.src = item.src;
      el.controls = true;
      el.onmouseover = () => { if (state.viewMode === 'gallery') try { el.play(); } catch(e){} };
      el.onmouseout = () => { if (state.viewMode === 'gallery') try { el.pause(); } catch(e){} };

      const soundBtn = document.createElement('button');
      soundBtn.className = 'gal-btn-sound';
      soundBtn.innerHTML = 'Mudo';
      soundBtn.title = 'Ativar Som';
      soundBtn.style.cssText = 'position:absolute;top:6px;left:6px;background:rgba(15,18,26,0.85);color:#00d2ff;border:1px solid rgba(0,210,255,0.4);border-radius:6px;padding:2px 6px;font-size:11px;font-weight:600;cursor:pointer;z-index:10;';
      soundBtn.onclick = (e) => {
        e.stopPropagation();
        el.muted = !el.muted;
        soundBtn.innerHTML = el.muted ? 'Mudo' : 'Som';
        soundBtn.title = el.muted ? 'Ativar Som' : 'Silenciar Som';
        if (!el.muted) {
          el.volume = 1.0;
          el.play().catch(() => {});
        }
      };
      box.appendChild(soundBtn);
    } else {
      el = document.createElement('img');
      el.src = item.src;
      el.loading = "lazy";
    }

    el.className = 'gal-item-media';
    el.onclick = (e) => {
      if (state.viewMode === 'feed' && item.type === 'video') return;
      abrirLightbox(item.id);
    };

    const peekBtn = document.createElement('button');
    peekBtn.className = 'gal-btn-peek';
    peekBtn.innerHTML = \`\${icons.target} Espiar\`;
    peekBtn.onclick = (e) => {
      e.stopPropagation();
      let targetEl = item.element;
      if (!targetEl || !document.body.contains(targetEl)) {
        const selector = item.type === 'video'
          ? \`video source[src="\${item.src}"], video[src="\${item.src}"]\`
          : \`img[src="\${item.src}"]\`;
        const found = document.querySelector(selector);
        if (found) targetEl = found.tagName === 'SOURCE' ? found.parentElement : found;
      }

      if (targetEl && document.body.contains(targetEl)) {
        focusBg.style.display = 'none';
        document.getElementById('btn-focus').classList.remove('active');
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        targetEl.style.boxShadow = "0 0 30px #00d2ff";
        setTimeout(() => { targetEl.style.boxShadow = ""; }, 3000);
      } else {
        alert("Elemento ocultado pelo scroll infinito. Role a página para recarregá-lo.");
      }
    };

    box.appendChild(chk);
    box.appendChild(el);
    box.appendChild(peekBtn);
    grid.appendChild(box);

    feedObserver.observe(box);
  }

  function addMedia(src, type, domElement) {
    if (!src || state.urls.has(src) || state.media.length >= state.config.maxMedia) return;
    if (src.startsWith('data:') || src.includes('pixel') || src.includes('tracking')) return;

    if (type === 'img' && domElement && domElement.naturalWidth) {
      if (domElement.naturalWidth < state.config.minSize || domElement.naturalHeight < state.config.minSize) return;
    }

    // Deduplicação Inteligente (pHash pseudo-simulado)
    // Remove query params para evitar duplicação de mesma imagem em CDNs
    const cleanUrl = src.split('?')[0];
    if (state.urls.has(cleanUrl)) return;
    
    state.urls.add(src);
    state.urls.add(cleanUrl); // Registra a hash base
    
    const item = { id: state.media.length, src, type, element: domElement, alt: domElement?.alt || '' };
    state.media.push(item);
    renderItem(item);
  }

  function executeDeepMining() {
    if (!state.config.deepMining) return;
    const keywords = ['ver mais', 'mostrar mais', 'load more', 'mostrar comentários', 'show more'];
    document.querySelectorAll('button, [role="button"], a').forEach(el => {
      if (el.offsetWidth === 0 || el.offsetHeight === 0) return;
      const text = (el.innerText || el.getAttribute('aria-label') || '').toLowerCase().trim();
      if (text && text.length < 30 && keywords.some(kw => text.includes(kw))) {
        if (el.tagName === 'A' && el.href && !el.href.includes('javascript:') && !el.href.startsWith('#')) {
          if (!el.href.startsWith(window.location.origin + window.location.pathname)) return;
        }
        try { el.click(); } catch(e) {}
      }
    });
  }

  function scanMedia() {
    if (state.config.deepMining) executeDeepMining();
    try {
      // Imagens e Lazy load
      document.querySelectorAll('img, picture source').forEach(el => {
        let src = el.src || el.getAttribute('data-src') || el.getAttribute('srcset');
        if (src) addMedia(src.split(' ')[0], src.includes('.gif') ? 'video' : 'img', el);
      });
      // Vídeos e source
      document.querySelectorAll('video').forEach(el => {
        let src = el.src || el.getAttribute('data-src');
        if (!src) {
          const sourceTag = el.querySelector('source');
          if (sourceTag) src = sourceTag.src || sourceTag.getAttribute('data-src');
        }
        if (src && !src.includes('youtube') && !src.startsWith('blob:')) {
          addMedia(src, 'video', el);
        }
      });
      // Background-images no CSS
      document.querySelectorAll('[style*="background-image"]').forEach(el => {
        const bg = el.style.backgroundImage;
        if (bg && bg.startsWith('url')) {
          addMedia(bg.slice(4, -1).replace(/["']/g, ""), 'img', el);
        }
      });
      updateCounts();
    } catch(e) {}
  }

  // LIGHTBOX
  const lbContainer = document.getElementById('gal-lb-container');
  function abrirLightbox(id) {
    state.filteredMedia = state.currentFilter === 'all'
      ? state.media
      : state.media.filter(m => m.type === state.currentFilter);
    state.currentIndex = state.filteredMedia.findIndex(m => m.id === id);
    if (state.currentIndex === -1) return;
    atualizarLightbox();
    lightbox.style.display = 'flex';
    document.body.style.overflow = 'hidden';
  }

  function atualizarLightbox() {
    if (state.filteredMedia.length === 0) return;
    const item = state.filteredMedia[state.currentIndex];
    lbContainer.innerHTML = '';
    const el = document.createElement(item.type === 'video' ? 'video' : 'img');
    el.src = item.src;
    el.className = 'gal-lb-media';
    if (item.type === 'video') {
      el.controls = true;
      el.playsInline = true;
      el.volume = 1.0;
      el.muted = false;
      const playPromise = el.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          el.muted = true;
          el.play().catch(() => {});
          const soundNotice = document.createElement('button');
          soundNotice.innerHTML = 'Clique para Ativar o Som';
          soundNotice.style.cssText = 'position:absolute;top:70px;left:50%;transform:translateX(-50%);background:#00d2ff;color:#000;font-weight:bold;font-size:12px;padding:8px 16px;border-radius:20px;border:none;box-shadow:0 10px 25px rgba(0,0,0,0.5);cursor:pointer;z-index:10000005;';
          soundNotice.onclick = () => {
            el.muted = false;
            el.volume = 1.0;
            el.play().catch(() => {});
            soundNotice.remove();
          };
          lbContainer.appendChild(soundNotice);
        });
      }
    }
    lbContainer.appendChild(el);
    document.getElementById('gal-lb-link').onclick = () => window.open(item.src, '_blank');
    document.getElementById('gal-lb-download').onclick = () => downloadMediaFile(item.src);
  }

  function downloadMediaFile(url) {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({ action: "downloadMedia", url });
    } else {
      const a = document.createElement('a');
      a.href = url;
      a.download = "nexus_media_" + Date.now();
      a.target = "_blank";
      a.click();
    }
  }

  function navegar(dir) {
    if (state.filteredMedia.length === 0) return;
    state.currentIndex = (state.currentIndex + dir + state.filteredMedia.length) % state.filteredMedia.length;
    atualizarLightbox();
  }

  document.getElementById('gal-lb-next').onclick = () => navegar(1);
  document.getElementById('gal-lb-prev').onclick = () => navegar(-1);
  const fecharLb = (e) => {
    if (e && e.target !== lightbox && !e.target.closest('.gal-lb-toolbar') && e.target.id !== 'gal-lb-close') return;
    lightbox.style.display = 'none';
    lbContainer.innerHTML = '';
    document.body.style.overflow = 'auto';
  };
  document.getElementById('gal-lb-close').onclick = fecharLb;
  lightbox.addEventListener('click', fecharLb);

  document.addEventListener('keydown', (e) => {
    if (lightbox.style.display === 'flex') {
      if (e.key === 'ArrowRight') navegar(1);
      if (e.key === 'ArrowLeft') navegar(-1);
      if (e.key === 'Escape') fecharLb();
    }
  });

  // MODOS DE VISÃO: GALERIA VS FEED
  function setViewMode(mode) {
    state.viewMode = mode;
    const btnGal = document.getElementById('btn-view-gallery');
    const btnFeed = document.getElementById('btn-view-feed');
    const content = document.getElementById('gal-content');
    const zoomContainer = document.getElementById('gal-zoom-container');

    if (mode === 'feed') {
      btnGal.classList.remove('active');
      btnFeed.classList.add('active');
      grid.classList.remove('layout-gallery');
      grid.classList.add('layout-feed');
      content.classList.add('feed-scroll');
      zoomContainer.style.opacity = '0.3';
      zoomContainer.style.pointerEvents = 'none';
      content.scrollBy(0, 1);
    } else {
      btnFeed.classList.remove('active');
      btnGal.classList.add('active');
      grid.classList.remove('layout-feed');
      grid.classList.add('layout-gallery');
      content.classList.remove('feed-scroll');
      zoomContainer.style.opacity = '1';
      zoomContainer.style.pointerEvents = 'auto';
      document.querySelectorAll('video.gal-item-media').forEach(v => { try { v.pause(); } catch(e){} });
    }
  }

  document.getElementById('btn-view-gallery').addEventListener('click', () => setViewMode('gallery'));
  document.getElementById('btn-view-feed').addEventListener('click', () => setViewMode('feed'));

  // CONTROLES E CONFIGS
  const settingsPanel = document.getElementById('gal-settings-panel');
  document.getElementById('btn-settings').addEventListener('click', (e) => {
    e.stopPropagation();
    document.getElementById('cfg-deep').checked = state.config.deepMining;
    document.getElementById('cfg-max').value = state.config.maxMedia;
    document.getElementById('cfg-speed').value = state.config.scrollSpeed;
    document.getElementById('cfg-min-size').value = state.config.minSize;
    settingsPanel.style.display = 'flex';
  });

  document.getElementById('btn-save-cfg').addEventListener('click', () => {
    state.config.deepMining = document.getElementById('cfg-deep').checked;
    state.config.maxMedia = parseInt(document.getElementById('cfg-max').value);
    state.config.scrollSpeed = parseInt(document.getElementById('cfg-speed').value);
    state.config.minSize = parseInt(document.getElementById('cfg-min-size').value);
    settingsPanel.style.display = 'none';
  });

  document.getElementById('btn-sel-all').addEventListener('click', () => {
    state.media.forEach(m => state.selected.add(m.id));
    grid.innerHTML = ''; state.media.forEach(renderItem); updateCounts();
  });

  document.getElementById('btn-sel-none').addEventListener('click', () => {
    state.selected.clear();
    grid.innerHTML = ''; state.media.forEach(renderItem); updateCounts();
  });

  document.getElementById('btn-batch-download').addEventListener('click', () => {
    if (state.selected.size === 0) return alert("Selecione mídias primeiro nas caixinhas!");
    for (let id of state.selected) {
      const item = state.media.find(m => m.id === id);
      if (item) downloadMediaFile(item.src);
    }
  });

  // AUTO MINER
  const btnMiner = document.getElementById('btn-miner');
  btnMiner.addEventListener('click', () => {
    state.isMining = !state.isMining;
    if (state.isMining) {
      btnMiner.classList.add('active');
      btnMiner.innerHTML = \`\${icons.robot} Minerando...\`;
      state.minerInterval = setInterval(() => {
        window.scrollBy({ top: state.config.scrollSpeed, behavior: 'smooth' });
        scanMedia();
      }, 1500);
    } else {
      btnMiner.classList.remove('active');
      btnMiner.innerHTML = \`\${icons.robot} Auto-Miner\`;
      clearInterval(state.minerInterval);
    }
  });

  // SNIPER MODE E EXPORT CSV
  const btnSniper = document.getElementById('btn-sniper');
  btnSniper.addEventListener('click', () => {
    state.sniperMode = !state.sniperMode;
    if (state.sniperMode) {
      btnSniper.classList.add('active');
      document.body.style.cursor = 'crosshair';
    } else {
      btnSniper.classList.remove('active');
      document.body.style.cursor = 'default';
      const tooltip = document.getElementById('gal-sniper-tooltip');
      if (tooltip) tooltip.style.display = 'none';
    }
  });

  const btnCsv = document.getElementById('btn-csv');
  btnCsv.addEventListener('click', () => {
    let csv = "ID,Tipo,URL,Texto Alternativo\\n";
    state.media.forEach(m => {
      csv += \`\${m.id},\${m.type},"\${m.src}","\${(m.alt || '').replace(/"/g, '""')}"\\n\`;
    });
    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nexus_extractor_relatorio.csv';
    a.click();
  });

  // UI SNIPER HOVER LOGIC
  const sniperTooltip = document.createElement('div');
  sniperTooltip.id = 'gal-sniper-tooltip';
  sniperTooltip.innerHTML = '⬇️ Capturar Mídia';
  sniperTooltip.style.cssText = 'position:fixed; background:#7c3aed; color:#fff; font-weight:bold; font-size:12px; padding:6px 12px; border-radius:8px; z-index:9999999; cursor:pointer; display:none; box-shadow:0 10px 25px rgba(124,58,237,0.5); border:1px solid rgba(255,255,255,0.2); transition: transform 0.1s;';
  document.body.appendChild(sniperTooltip);

  let currentSniperTarget = null;

  document.addEventListener('mouseover', (e) => {
    if (!state.sniperMode) return;
    if (e.target.tagName === 'IMG' || e.target.tagName === 'VIDEO') {
      currentSniperTarget = e.target;
      const rect = e.target.getBoundingClientRect();
      sniperTooltip.style.left = \`\${rect.right - 140}px\`;
      sniperTooltip.style.top = \`\${rect.top + 10}px\`;
      sniperTooltip.style.display = 'block';
    }
  });

  sniperTooltip.addEventListener('click', () => {
    if (currentSniperTarget) {
      let src = currentSniperTarget.src || currentSniperTarget.currentSrc;
      if (src) {
        addMedia(src, currentSniperTarget.tagName.toLowerCase() === 'video' ? 'video' : 'img', currentSniperTarget);
        downloadMediaFile(src);
        
        // Efeito visual de captura
        sniperTooltip.innerHTML = 'Capturado!';
        sniperTooltip.style.background = '#059669';
        setTimeout(() => {
          sniperTooltip.innerHTML = 'Capturar Mídia';
          sniperTooltip.style.background = '#00d2ff';
          sniperTooltip.style.color = '#000000';
          sniperTooltip.style.display = 'none';
        }, 1500);
      }
    }
  });

  document.querySelectorAll('.gal-tab[data-filter]').forEach(tab => {
    tab.addEventListener('click', (e) => {
      document.querySelectorAll('.gal-tab[data-filter]').forEach(t => t.classList.remove('active'));
      e.target.classList.add('active');
      state.currentFilter = e.target.dataset.filter;
      grid.innerHTML = '';
      state.media.forEach(renderItem);
    });
  });

  document.getElementById('btn-focus').addEventListener('click', function() {
    const isFoco = focusBg.style.display === 'block';
    focusBg.style.display = isFoco ? 'none' : 'block';
    isFoco ? this.classList.remove('active') : this.classList.add('active');
  });

  document.getElementById('btn-scan').addEventListener('click', scanMedia);
  document.getElementById('gal-zoom').addEventListener('input', (e) => {
    document.documentElement.style.setProperty('--gal-size', e.target.value + 'px');
  });

  document.getElementById('gal-btn-close').addEventListener('click', () => {
    if (state.minerInterval) clearInterval(state.minerInterval);
    panel.style.display = 'none';
  });

  // ARRASTAR PAINEL (DRAG & DROP)
  const header = document.getElementById('gal-header');
  let drag = { ativo: false, x: 0, y: 0 };
  header.addEventListener('mousedown', (e) => {
    if (!e.target.closest('button') && !e.target.closest('.gal-tabs')) {
      drag.ativo = true;
      drag.x = e.clientX - panel.offsetLeft;
      drag.y = e.clientY - panel.offsetTop;
    }
  });
  document.addEventListener('mousemove', (e) => {
    if (drag.ativo) {
      panel.style.left = (e.clientX - drag.x) + 'px';
      panel.style.top = (e.clientY - drag.y) + 'px';
    }
  });
  document.addEventListener('mouseup', () => drag.ativo = false);

  // Escuta de mensagens do popup da extensão
  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((req) => {
      if (req.action === "toggleDock") {
        panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';
      }
      if (req.action === "scanNow") {
        scanMedia();
      }
      if (req.action === "hls_stream_detected") {
        addMedia(req.url, 'video', null);
      }
    });
  }

  // Scan Inicial
  scanMedia();
  console.log("Nexus Extractor Pro v7.0 pronto na página!");
})();
`;

export const EXTENSION_STYLES_CSS: string = "/* Nexus Extractor Pro v7.5 — CSS Blindado Anti-Vazamento */\n:root {\n  --nexus-primary: #00d2ff;\n  --nexus-secondary: #3b82f6;\n  --nexus-cyan: #00d2ff;\n  --nexus-emerald: #10b981;\n  --nexus-amber: #f59e0b;\n  --nexus-bg: rgba(13, 17, 23, 0.98);\n  --nexus-card: rgba(22, 27, 34, 0.85);\n  --nexus-border: rgba(255, 255, 255, 0.12);\n  --nexus-text: #f0f6fc;\n  --nexus-subtext: #8b949e;\n  --nexus-sel: #00ff88;\n}\n\n#gal-pro-focus {\n  position: fixed !important;\n  inset: 0 !important;\n  background: #000000 !important;\n  z-index: 999998 !important;\n  display: none;\n  opacity: 0.88;\n  pointer-events: none;\n}\n\n#gal-pro-panel {\n  position: fixed !important;\n  top: 20px !important;\n  right: 20px !important;\n  width: 580px !important;\n  height: 82vh !important;\n  min-height: 600px !important;\n  max-height: 94vh !important;\n  max-width: 95vw !important;\n  background: var(--nexus-bg) !important;\n  backdrop-filter: blur(24px) !important;\n  -webkit-backdrop-filter: blur(24px) !important;\n  border: 1px solid var(--nexus-border) !important;\n  box-shadow: 0 25px 60px rgba(0, 0, 0, 0.95), 0 0 0 1px rgba(255, 255, 255, 0.05) !important;\n  z-index: 999999 !important;\n  display: flex !important;\n  flex-direction: column !important;\n  resize: both !important;\n  overflow: hidden !important;\n  border-radius: 16px !important;\n  font-family: -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif !important;\n  color: var(--nexus-text) !important;\n  box-sizing: border-box !important;\n  transition: box-shadow 0.2s ease !important;\n}\n\n/* Custom Scrollbars */\n#gal-pro-panel *::-webkit-scrollbar {\n  width: 6px !important;\n  height: 6px !important;\n}\n#gal-pro-panel *::-webkit-scrollbar-track {\n  background: rgba(0, 0, 0, 0.2) !important;\n}\n#gal-pro-panel *::-webkit-scrollbar-thumb {\n  background: rgba(255, 255, 255, 0.2) !important;\n  border-radius: 4px !important;\n}\n#gal-pro-panel *::-webkit-scrollbar-thumb:hover {\n  background: rgba(255, 255, 255, 0.35) !important;\n}\n\n/* Header */\n.gal-header {\n  padding: 12px 16px !important;\n  cursor: move !important;\n  display: flex !important;\n  justify-content: space-between !important;\n  align-items: center !important;\n  background: rgba(0, 0, 0, 0.5) !important;\n  border-bottom: 1px solid var(--nexus-border) !important;\n  user-select: none !important;\n}\n\n.gal-title {\n  font-weight: 700 !important;\n  font-size: 13px !important;\n  display: flex !important;\n  align-items: center !important;\n  gap: 8px !important;\n  color: var(--nexus-primary) !important;\n}\n\n.gal-title span.badge {\n  font-size: 10px !important;\n  font-weight: 700 !important;\n  padding: 2px 6px !important;\n  border-radius: 6px !important;\n  background: rgba(0, 210, 255, 0.15) !important;\n  color: var(--nexus-primary) !important;\n  border: 1px solid rgba(0, 210, 255, 0.3) !important;\n}\n\n/* Workspaces Bar */\n.nexus-workspaces-bar {\n  display: flex !important;\n  background: rgba(0, 0, 0, 0.6) !important;\n  border-bottom: 1px solid var(--nexus-border) !important;\n  padding: 6px 12px !important;\n  gap: 4px !important;\n  overflow-x: auto !important;\n}\n\n.nexus-ws-tab {\n  display: flex !important;\n  align-items: center !important;\n  gap: 6px !important;\n  padding: 5px 10px !important;\n  border-radius: 8px !important;\n  font-size: 11px !important;\n  font-weight: 600 !important;\n  cursor: pointer !important;\n  border: 1px solid transparent !important;\n  background: transparent !important;\n  color: var(--nexus-subtext) !important;\n  transition: all 0.2s !important;\n  white-space: nowrap !important;\n}\n\n.nexus-ws-tab:hover {\n  background: rgba(255, 255, 255, 0.06) !important;\n  color: #fff !important;\n}\n\n.nexus-ws-tab.active {\n  background: rgba(255, 255, 255, 0.12) !important;\n  color: #fff !important;\n  border-color: rgba(255, 255, 255, 0.2) !important;\n}\n\n.nexus-ws-tab.active.artist {\n  background: rgba(0, 210, 255, 0.18) !important;\n  border-color: rgba(0, 210, 255, 0.4) !important;\n  color: #a5f3fc !important;\n}\n\n.nexus-ws-tab.active.dev {\n  background: rgba(16, 185, 129, 0.18) !important;\n  border-color: rgba(16, 185, 129, 0.4) !important;\n  color: #6ee7b7 !important;\n}\n\n.nexus-ws-tab.active.researcher {\n  background: rgba(245, 158, 11, 0.18) !important;\n  border-color: rgba(245, 158, 11, 0.4) !important;\n  color: #fde68a !important;\n}\n\n/* Toolbar */\n.gal-toolbar {\n  padding: 10px 14px !important;\n  background: rgba(0, 0, 0, 0.35) !important;\n  display: flex !important;\n  flex-direction: column !important;\n  gap: 8px !important;\n  border-bottom: 1px solid var(--nexus-border) !important;\n}\n\n.gal-tools-row {\n  display: flex !important;\n  justify-content: space-between !important;\n  align-items: center !important;\n  flex-wrap: wrap !important;\n  gap: 6px !important;\n}\n\n.gal-btn {\n  background: rgba(255, 255, 255, 0.08) !important;\n  color: #fff !important;\n  border: 1px solid rgba(255, 255, 255, 0.12) !important;\n  padding: 5px 10px !important;\n  border-radius: 6px !important;\n  cursor: pointer !important;\n  font-size: 11px !important;\n  font-weight: 500 !important;\n  display: flex !important;\n  align-items: center !important;\n  gap: 5px !important;\n  transition: all 0.2s !important;\n  user-select: none !important;\n}\n\n.gal-btn:hover {\n  background: rgba(255, 255, 255, 0.18) !important;\n  border-color: rgba(255, 255, 255, 0.3) !important;\n}\n\n.gal-btn.active {\n  background: rgba(0, 210, 255, 0.2) !important;\n  border-color: var(--nexus-primary) !important;\n  color: var(--nexus-primary) !important;\n}\n\n.gal-btn.cyan {\n  background: rgba(0, 210, 255, 0.15) !important;\n  border-color: rgba(0, 210, 255, 0.3) !important;\n  color: #67e8f9 !important;\n}\n.gal-btn.cyan:hover {\n  background: rgba(0, 210, 255, 0.28) !important;\n}\n\n.gal-btn.emerald {\n  background: rgba(16, 185, 129, 0.15) !important;\n  border-color: rgba(16, 185, 129, 0.3) !important;\n  color: #34d399 !important;\n}\n.gal-btn.emerald:hover {\n  background: rgba(16, 185, 129, 0.28) !important;\n}\n\n.gal-btn.amber {\n  background: rgba(245, 158, 11, 0.15) !important;\n  border-color: rgba(245, 158, 11, 0.3) !important;\n  color: #fbbf24 !important;\n}\n.gal-btn.amber:hover {\n  background: rgba(245, 158, 11, 0.28) !important;\n}\n\n/* Search Input */\n.nexus-search-input {\n  width: 100% !important;\n  background: rgba(0, 0, 0, 0.4) !important;\n  border: 1px solid var(--nexus-border) !important;\n  border-radius: 8px !important;\n  padding: 6px 12px !important;\n  color: #fff !important;\n  font-size: 11px !important;\n  outline: none !important;\n  box-sizing: border-box !important;\n  transition: border-color 0.2s !important;\n}\n.nexus-search-input:focus {\n  border-color: var(--nexus-primary) !important;\n}\n\n/* Filter Chips Bar */\n.nexus-filter-chips {\n  display: flex !important;\n  gap: 4px !important;\n  overflow-x: auto !important;\n  padding-bottom: 2px !important;\n}\n\n.nexus-chip {\n  padding: 3px 8px !important;\n  border-radius: 6px !important;\n  font-size: 10px !important;\n  cursor: pointer !important;\n  border: 1px solid rgba(255, 255, 255, 0.1) !important;\n  background: rgba(255, 255, 255, 0.05) !important;\n  color: var(--nexus-subtext) !important;\n  white-space: nowrap !important;\n}\n.nexus-chip:hover, .nexus-chip.active {\n  background: rgba(255, 255, 255, 0.15) !important;\n  color: #fff !important;\n  border-color: rgba(255, 255, 255, 0.3) !important;\n}\n\n/* Batch Action Bar */\n.gal-batch-bar {\n  display: flex !important;\n  justify-content: space-between !important;\n  align-items: center !important;\n  background: rgba(0, 0, 0, 0.4) !important;\n  padding: 6px 10px !important;\n  border-radius: 8px !important;\n  border: 1px solid rgba(255, 255, 255, 0.08) !important;\n}\n\n.gal-btn-batch {\n  background: linear-gradient(135deg, #00d2ff, #0077ff) !important;\n  color: #000 !important;\n  font-weight: 700 !important;\n  border: none !important;\n  padding: 6px 14px !important;\n  border-radius: 6px !important;\n  cursor: pointer !important;\n  font-size: 11px !important;\n  display: flex !important;\n  align-items: center !important;\n  gap: 6px !important;\n  transition: transform 0.1s, opacity 0.2s !important;\n}\n.gal-btn-batch:hover {\n  opacity: 0.9 !important;\n  transform: translateY(-1px) !important;\n}\n\n/* Grid Container */\n.gal-grid-wrapper {\n  flex: 1 !important;\n  overflow-y: auto !important;\n  padding: 12px !important;\n  box-sizing: border-box !important;\n}\n\n.gal-grid {\n  display: grid !important;\n  grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)) !important;\n  gap: 10px !important;\n}\n\n/* Media Cards */\n.gal-card {\n  position: relative !important;\n  border-radius: 10px !important;\n  overflow: hidden !important;\n  border: 1px solid rgba(255, 255, 255, 0.1) !important;\n  background: var(--nexus-card) !important;\n  aspect-ratio: 1 / 1 !important;\n  cursor: pointer !important;\n  transition: transform 0.15s ease, border-color 0.15s ease !important;\n  display: flex !important;\n  align-items: center !important;\n  justify-content: center !important;\n}\n.gal-card:hover {\n  transform: translateY(-2px) !important;\n  border-color: rgba(255, 255, 255, 0.35) !important;\n}\n.gal-card.selected {\n  border-color: var(--nexus-sel) !important;\n  box-shadow: 0 0 0 2px var(--nexus-sel) !important;\n}\n\n.gal-card img, .gal-card video {\n  width: 100% !important;\n  height: 100% !important;\n  object-fit: cover !important;\n  display: block !important;\n}\n\n.gal-card .checkbox {\n  position: absolute !important;\n  top: 6px !important;\n  left: 6px !important;\n  width: 18px !important;\n  height: 18px !important;\n  border-radius: 4px !important;\n  background: rgba(0, 0, 0, 0.6) !important;\n  border: 1px solid rgba(255, 255, 255, 0.5) !important;\n  display: flex !important;\n  align-items: center !important;\n  justify-content: center !important;\n  font-size: 11px !important;\n  color: #fff !important;\n  z-index: 2 !important;\n}\n.gal-card.selected .checkbox {\n  background: var(--nexus-sel) !important;\n  color: #000 !important;\n  border-color: var(--nexus-sel) !important;\n}\n\n.gal-card .res-tag {\n  position: absolute !important;\n  bottom: 6px !important;\n  left: 6px !important;\n  background: rgba(0, 0, 0, 0.75) !important;\n  padding: 2px 5px !important;\n  border-radius: 4px !important;\n  font-size: 9px !important;\n  font-family: monospace !important;\n  color: #cbd5e1 !important;\n  z-index: 2 !important;\n}\n\n/* Card Hover Action Bar */\n.gal-card-actions {\n  position: absolute !important;\n  inset: 0 !important;\n  background: rgba(0, 0, 0, 0.65) !important;\n  opacity: 0 !important;\n  display: flex !important;\n  flex-direction: column !important;\n  justify-content: center !important;\n  align-items: center !important;\n  gap: 6px !important;\n  transition: opacity 0.2s !important;\n  z-index: 3 !important;\n  padding: 8px !important;\n}\n.gal-card:hover .gal-card-actions {\n  opacity: 1 !important;\n}\n\n.gal-card-btn {\n  width: 100% !important;\n  background: rgba(255, 255, 255, 0.15) !important;\n  border: 1px solid rgba(255, 255, 255, 0.3) !important;\n  color: #fff !important;\n  padding: 4px 6px !important;\n  border-radius: 6px !important;\n  font-size: 10px !important;\n  font-weight: 600 !important;\n  cursor: pointer !important;\n  display: flex !important;\n  align-items: center !important;\n  justify-content: center !important;\n  gap: 4px !important;\n  transition: background 0.15s !important;\n}\n.gal-card-btn:hover {\n  background: rgba(255, 255, 255, 0.3) !important;\n}\n\n/* Modais Internos (IA e Art Studio) */\n.nexus-modal-overlay {\n  position: absolute !important;\n  inset: 0 !important;\n  background: rgba(10, 14, 20, 0.98) !important;\n  backdrop-filter: blur(16px) !important;\n  z-index: 10 !important;\n  display: flex !important;\n  flex-direction: column !important;\n  padding: 16px !important;\n  box-sizing: border-box !important;\n  overflow-y: auto !important;\n}\n\n.nexus-modal-header {\n  display: flex !important;\n  justify-content: space-between !important;\n  align-items: center !important;\n  padding-bottom: 10px !important;\n  border-bottom: 1px solid var(--nexus-border) !important;\n  margin-bottom: 12px !important;\n}\n\n.nexus-modal-title {\n  font-size: 13px !important;\n  font-weight: 700 !important;\n  color: #fff !important;\n  display: flex !important;\n  align-items: center !important;\n  gap: 6px !important;\n}\n\n/* Palette Swatches */\n.nexus-swatch-grid {\n  display: grid !important;\n  grid-template-columns: repeat(5, 1fr) !important;\n  gap: 8px !important;\n  margin: 10px 0 !important;\n}\n\n.nexus-swatch-btn {\n  display: flex !important;\n  flex-direction: column !important;\n  align-items: center !important;\n  gap: 4px !important;\n  background: rgba(255, 255, 255, 0.05) !important;\n  border: 1px solid rgba(255, 255, 255, 0.1) !important;\n  padding: 6px !important;\n  border-radius: 8px !important;\n  cursor: pointer !important;\n  transition: all 0.15s !important;\n}\n.nexus-swatch-btn:hover {\n  border-color: rgba(255, 255, 255, 0.4) !important;\n  transform: translateY(-2px) !important;\n}\n\n.nexus-swatch-color {\n  width: 100% !important;\n  height: 28px !important;\n  border-radius: 4px !important;\n  border: 1px solid rgba(0, 0, 0, 0.3) !important;\n}\n\n.nexus-swatch-code {\n  font-family: monospace !important;\n  font-size: 9px !important;\n  color: var(--nexus-subtext) !important;\n}\n\n/* Prompt Box */\n.nexus-prompt-box {\n  background: #090d13 !important;\n  border: 1px solid rgba(255, 255, 255, 0.15) !important;\n  border-radius: 8px !important;\n  padding: 10px !important;\n  font-family: monospace !important;\n  font-size: 11px !important;\n  color: #e2e8f0 !important;\n  line-height: 1.5 !important;\n  position: relative !important;\n  max-height: 120px !important;\n  overflow-y: auto !important;\n  margin-top: 8px !important;\n}\n\n/* Sniper Mode Badge on Hover */\n.nexus-sniper-badge {\n  position: absolute !important;\n  z-index: 999990 !important;\n  background: rgba(13, 17, 23, 0.95) !important;\n  border: 1px solid var(--nexus-primary) !important;\n  border-radius: 8px !important;\n  padding: 4px 8px !important;\n  display: flex !important;\n  align-items: center !important;\n  gap: 6px !important;\n  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.8) !important;\n  pointer-events: auto !important;\n  transition: opacity 0.15s ease !important;\n  font-family: -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif !important;\n}\n\n.nexus-sniper-btn {\n  background: rgba(255, 255, 255, 0.15) !important;\n  border: none !important;\n  color: #fff !important;\n  padding: 4px 8px !important;\n  border-radius: 4px !important;\n  font-size: 10px !important;\n  font-weight: 700 !important;\n  cursor: pointer !important;\n  display: flex !important;\n  align-items: center !important;\n  gap: 4px !important;\n}\n.nexus-sniper-btn:hover {\n  background: var(--nexus-primary) !important;\n  color: #000 !important;\n}\n\n/* Espiar Halo Ring */\n.nexus-halo-highlight {\n  outline: 4px solid var(--nexus-primary) !important;\n  outline-offset: 4px !important;\n  box-shadow: 0 0 35px var(--nexus-primary) !important;\n  transition: all 0.3s ease !important;\n  animation: nexus-pulse 2s infinite !important;\n}\n\n@keyframes nexus-pulse {\n  0% { box-shadow: 0 0 20px rgba(0, 210, 255, 0.5); }\n  50% { box-shadow: 0 0 45px rgba(0, 210, 255, 0.9); }\n  100% { box-shadow: 0 0 20px rgba(0, 210, 255, 0.5); }\n}\n\n/* In-DOM Inline Media Badges & Accordion */\n.nexus-inline-badge-container {\n  position: absolute !important;\n  top: 8px !important;\n  right: 8px !important;\n  z-index: 2147483640 !important;\n  display: flex !important;\n  align-items: center !important;\n  justify-content: flex-end !important;\n  font-family: -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif !important;\n  user-select: none !important;\n  pointer-events: auto !important;\n  transition: opacity 0.2s ease !important;\n}\n.nexus-inline-trigger-btn {\n  width: 32px !important;\n  height: 32px !important;\n  border-radius: 50% !important;\n  background: rgba(10, 14, 23, 0.72) !important;\n  border: 1.5px solid rgba(0, 210, 255, 0.45) !important;\n  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.5) !important;\n  cursor: pointer !important;\n  display: flex !important;\n  align-items: center !important;\n  justify-content: center !important;\n  opacity: 0.65 !important;\n  backdrop-filter: blur(8px) !important;\n  -webkit-backdrop-filter: blur(8px) !important;\n  transition: opacity 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease !important;\n}\n.nexus-inline-trigger-btn:hover {\n  opacity: 1 !important;\n  transform: scale(1.08) !important;\n  border-color: #00d2ff !important;\n  box-shadow: 0 0 16px rgba(0, 210, 255, 0.6), 0 4px 20px rgba(0, 0, 0, 0.7) !important;\n}\n.nexus-inline-trigger-btn svg {\n  width: 15px !important;\n  height: 15px !important;\n  color: #00d2ff !important;\n  transition: transform 0.25s ease !important;\n}\n.nexus-inline-trigger-btn:hover svg {\n  transform: rotate(20deg) scale(1.1) !important;\n}\n.nexus-inline-accordion-bar {\n  display: none;\n  align-items: center !important;\n  gap: 3px !important;\n  background: rgba(8, 11, 18, 0.95) !important;\n  border: 1px solid rgba(0, 210, 255, 0.45) !important;\n  border-radius: 24px !important;\n  padding: 3px 6px !important;\n  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.8), 0 0 15px rgba(0, 210, 255, 0.2) !important;\n  backdrop-filter: blur(16px) !important;\n  -webkit-backdrop-filter: blur(16px) !important;\n  animation: nexusAccordionSlide 0.22s cubic-bezier(0.16, 1, 0.3, 1) !important;\n  max-width: 90vw !important;\n  overflow-x: auto !important;\n}\n@keyframes nexusAccordionSlide {\n  from { opacity: 0; transform: scale(0.92) translateY(-4px); }\n  to { opacity: 1; transform: scale(1) translateY(0); }\n}\n.nexus-inline-accordion-bar.is-open {\n  display: flex !important;\n}\n.nexus-inline-act-btn {\n  display: flex !important;\n  align-items: center !important;\n  gap: 5px !important;\n  background: transparent !important;\n  border: none !important;\n  color: #e2e8f0 !important;\n  padding: 5px 9px !important;\n  border-radius: 18px !important;\n  font-size: 11px !important;\n  font-weight: 500 !important;\n  cursor: pointer !important;\n  transition: all 0.15s ease !important;\n  white-space: nowrap !important;\n}\n.nexus-inline-act-btn:hover {\n  background: rgba(0, 210, 255, 0.15) !important;\n  color: #38bdf8 !important;\n}\n.nexus-inline-act-btn.primary {\n  color: #00d2ff !important;\n  font-weight: 600 !important;\n}\n.nexus-inline-act-btn.primary:hover {\n  background: rgba(0, 210, 255, 0.25) !important;\n}\n.nexus-inline-act-btn svg {\n  width: 13px !important;\n  height: 13px !important;\n  flex-shrink: 0 !important;\n}\n.nexus-inline-close-btn {\n  width: 22px !important;\n  height: 22px !important;\n  border-radius: 50% !important;\n  background: transparent !important;\n  border: none !important;\n  color: #94a3b8 !important;\n  cursor: pointer !important;\n  display: flex !important;\n  align-items: center !important;\n  justify-content: center !important;\n  transition: all 0.15s ease !important;\n}\n.nexus-inline-close-btn:hover {\n  background: rgba(255, 255, 255, 0.1) !important;\n  color: #fff !important;\n}\n.nexus-inline-toast {\n  position: absolute !important;\n  top: -36px !important;\n  right: 0 !important;\n  background: linear-gradient(135deg, #0284c7, #0369a1) !important;\n  color: #ffffff !important;\n  font-size: 11px !important;\n  font-weight: 700 !important;\n  padding: 5px 10px !important;\n  border-radius: 6px !important;\n  box-shadow: 0 4px 12px rgba(0,0,0,0.5) !important;\n  pointer-events: none !important;\n  white-space: nowrap !important;\n  z-index: 2147483645 !important;\n}\n";

export const BOOKMARKLET_CODE: string = `javascript:(function(){const s=document.createElement('script');s.src='https://ais-dev-xzm7xracqrz4p6gaiq6zse-218714894675.us-west1.run.app/nexus-extractor-injector.js';s.id='nexus-pro-loader';document.body.appendChild(s);})();`;

export const EXTENSION_FILES: ExtensionFileItem[] = [
  {
    filename: "manifest.json",
    language: "json",
    description: "Configuração do Manifest V3 do Google Chrome e navegadores baseados em Chromium",
    content: EXTENSION_MANIFEST
  },
  {
    filename: "content.js",
    language: "javascript",
    description: "Script injetado que vasculha o DOM, detecta mídias e cria a dock flutuante",
    content: EXTENSION_CONTENT_JS
  },
  {
    filename: "background.js",
    language: "javascript",
    description: "Service Worker invisível que executa downloads em segundo plano e controla os badges",
    content: EXTENSION_BACKGROUND_JS
  },
  {
    filename: "popup.html",
    language: "html",
    description: "Interface do popup rápido acionado pelo ícone da extensão no navegador",
    content: EXTENSION_POPUP_HTML
  },
  {
    filename: "popup.js",
    language: "javascript",
    description: "Lógica de comunicação entre o popup e as abas ativas",
    content: EXTENSION_POPUP_JS
  },
  {
    filename: "styles.css",
    language: "css",
    description: "Estilos CSS blindados com glassmorphism e isolamento contra conflitos",
    content: EXTENSION_STYLES_CSS
  }
];
