// Nexus Extractor Pro — Popup Script v7.5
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
