// Nexus Extractor Pro — Background Service Worker (Manifest V3)

// Configure DeclarativeNetRequest to strip Referer & enforce CORS headers on media requests
function setupNetRules() {
  if (chrome.declarativeNetRequest && chrome.declarativeNetRequest.updateDynamicRules) {
    chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: [1001],
      addRules: [
        {
          id: 1001,
          priority: 1,
          action: {
            type: "modifyHeaders",
            requestHeaders: [
              { header: "Referer", operation: "remove" }
            ],
            responseHeaders: [
              { header: "Access-Control-Allow-Origin", operation: "set", value: "*" },
              { header: "Access-Control-Allow-Methods", operation: "set", value: "GET, HEAD, OPTIONS" }
            ]
          },
          condition: {
            urlFilter: "*",
            resourceTypes: ["image", "media", "xmlhttprequest", "sub_frame", "other"]
          }
        }
      ]
    }).catch((err) => console.warn("Erro ao configurar dynamic rules:", err));
  }
}

chrome.runtime.onInstalled.addListener(() => {
  console.log("Nexus Extractor Pro 7.0 instalado com sucesso!");
  setupNetRules();
});

chrome.runtime.onStartup.addListener(() => {
  setupNetRules();
});

// Interceptador de Streams HLS & m3u8 (Network Sniffing)
chrome.webRequest.onCompleted.addListener((details) => {
  if (details.url.includes('.m3u8') || details.url.includes('.ts')) {
    chrome.tabs.sendMessage(details.tabId, {
      action: "hls_stream_detected",
      url: details.url,
      type: "hls"
    }).catch(() => {});
  }
}, { urls: ["<all_urls>"] });

// Listener para mensagens de download, proxy fetch e controle do content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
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

  // Proxy Fetch for protected media (bypasses CORS completely using host_permissions)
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
});
