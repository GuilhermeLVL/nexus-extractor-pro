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

chrome.runtime.onInstalled.addListener(() => {
  console.log("Nexus Extractor Pro inicializado.");
  clearLegacyNetRules();
});

chrome.runtime.onStartup.addListener(() => {
  clearLegacyNetRules();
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
});

