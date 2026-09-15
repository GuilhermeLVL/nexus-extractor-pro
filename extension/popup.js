// Nexus Extractor Pro — Popup Script v8.2
// Minimalist, high-performance controller for Chrome Manifest V3

function broadcastMessage(message, callback) {
  if (typeof chrome === 'undefined' || !chrome.tabs) return;
  chrome.tabs.query({}, (tabs) => {
    if (Array.isArray(tabs)) {
      tabs.forEach((tab) => {
        if (tab.id && tab.id >= 0) {
          chrome.tabs.sendMessage(tab.id, message, () => {
            if (chrome.runtime.lastError) {
              // Silently ignore inactive/system tabs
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
          // Handled silently
        }
        if (callback) callback(response);
      });
    }
  });
}

// Paginas onde nenhuma extensao pode rodar (o Chrome bloqueia a injecao)
const BLOCKED_PAGE = /^(chrome|edge|about|brave|opera|vivaldi|devtools|chrome-extension):|^https:\/\/chrome(webstore)?\.google\.com\/(webstore|detail)/i;

/**
 * Envia a mensagem para a aba ativa. Se a aba foi aberta antes da instalacao (sem o script da extensao),
 * pede ao background para injetar e tenta de novo (openspec/changes/ux-phase1-honest-main-path).
 * callback(erro, resposta): erro e uma frase para o usuario, ou null.
 */
function sendToActiveTab(message, callback) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    if (!tab?.id) return callback('Nenhuma aba ativa encontrada.');
    if (BLOCKED_PAGE.test(tab.url || '')) {
      return callback('O Nexus não funciona em páginas internas do navegador nem na loja de extensões. Abra um site comum.');
    }
    chrome.tabs.sendMessage(tab.id, message, (response) => {
      if (!chrome.runtime.lastError) return callback(null, response);
      chrome.runtime.sendMessage({ action: 'ENSURE_CONTENT_SCRIPT', tabId: tab.id }, (injected) => {
        if (chrome.runtime.lastError || !injected?.success) {
          return callback('Não foi possível ativar o Nexus nesta aba. Recarregue a página e tente de novo.');
        }
        chrome.tabs.sendMessage(tab.id, message, (retry) => {
          if (chrome.runtime.lastError) return callback('Não foi possível ativar o Nexus nesta aba. Recarregue a página e tente de novo.');
          callback(null, retry);
        });
      });
    });
  });
}

// Tema: Sistema / Escuro / Claro (openspec/changes/ux-phase4-visual-a11y, 1.3).
// Mesma logica de src/hooks/useNexusTheme.ts: chave nexus_theme em chrome.storage.local, copia em
// localStorage (nexus_theme_ext) para aplicar antes da resposta assincrona do storage e evitar piscar.
const NEXUS_THEME_KEY = 'nexus_theme';
const NEXUS_THEME_LOCAL_KEY = 'nexus_theme_ext';
const NEXUS_THEME_CHOICES = ['system', 'dark', 'light'];
const lightQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: light)') : null;
let nexusThemeChoice = 'system';

function readCachedThemeChoice() {
  try {
    const saved = localStorage.getItem(NEXUS_THEME_LOCAL_KEY);
    return NEXUS_THEME_CHOICES.includes(saved) ? saved : 'system';
  } catch {
    return 'system';
  }
}

function applyThemeChoice(choice) {
  nexusThemeChoice = NEXUS_THEME_CHOICES.includes(choice) ? choice : 'system';
  const resolved = nexusThemeChoice === 'system' ? (lightQuery && lightQuery.matches ? 'light' : 'dark') : nexusThemeChoice;
  document.documentElement.setAttribute('data-nx-theme', resolved);
  document.documentElement.style.colorScheme = resolved;
  document.querySelectorAll('input[name="nexusTheme"]').forEach((input) => {
    input.checked = input.value === nexusThemeChoice;
  });
  try {
    localStorage.setItem(NEXUS_THEME_LOCAL_KEY, nexusThemeChoice);
  } catch {
    // localStorage indisponivel: o tema vale so nesta abertura
  }
}

applyThemeChoice(readCachedThemeChoice());

if (lightQuery) {
  const onSystemThemeChange = () => {
    if (nexusThemeChoice === 'system') applyThemeChoice('system');
  };
  if (lightQuery.addEventListener) lightQuery.addEventListener('change', onSystemThemeChange);
}

if (typeof chrome !== 'undefined' && chrome.storage?.local) {
  chrome.storage.local.get([NEXUS_THEME_KEY], (res) => {
    if (!chrome.runtime.lastError && NEXUS_THEME_CHOICES.includes(res?.[NEXUS_THEME_KEY])) {
      applyThemeChoice(res[NEXUS_THEME_KEY]);
    }
  });
  chrome.storage.onChanged?.addListener((changes, area) => {
    if (area === 'local' && changes[NEXUS_THEME_KEY] && NEXUS_THEME_CHOICES.includes(changes[NEXUS_THEME_KEY].newValue)) {
      applyThemeChoice(changes[NEXUS_THEME_KEY].newValue);
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('input[name="nexusTheme"]').forEach((input) => {
    input.checked = input.value === nexusThemeChoice;
    input.addEventListener('change', () => {
      if (!input.checked) return;
      applyThemeChoice(input.value);
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        chrome.storage.local.set({ [NEXUS_THEME_KEY]: input.value });
      }
    });
  });
});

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
  const liveMediaCounts = document.getElementById('liveMediaCounts');
  const liveStatusTag = document.getElementById('liveStatusTag');
  const btnOpenDock = document.getElementById('btnOpenDock');

  // Botao principal reflete o toggle "Dock" (antes o dock abria mesmo com o modo desligado)
  function updateDockButton(modeDock) {
    if (!btnOpenDock) return;
    btnOpenDock.disabled = !modeDock;
    btnOpenDock.title = modeDock ? 'Abrir painel Nexus (Alt+X)' : 'Painel Nexus desligado: ligue "Painel Nexus" em Preferências';
    btnOpenDock.style.opacity = modeDock ? '' : '0.5';
  }

  function updateStatusUI(isEnabled) {
    if (liveStatusTag) liveStatusTag.textContent = isEnabled ? 'Ligado' : 'Desligado';
    if (isEnabled) {
      masterCard.classList.remove('disabled');
      statusDot.classList.remove('paused');
      statusTitle.textContent = 'Nexus ligado';
      statusDesc.textContent = 'Pronto para usar nesta página';
      controlsGroup.classList.remove('is-disabled');
    } else {
      masterCard.classList.add('disabled');
      statusDot.classList.add('paused');
      statusTitle.textContent = 'Nexus desligado';
      statusDesc.textContent = 'Nexus desligado em todas as páginas';
      controlsGroup.classList.add('is-disabled');
    }
  }

  // Query active tab for instant live media detection
  sendTabMessage({ action: 'GET_QUICK_MEDIA_STATS' }, (res) => {
    if (res && res.success && res.paused && liveStatusTag) liveStatusTag.textContent = 'Pausado';
    if (res && res.success) {
      const parts = [];
      if (res.imgs > 0) parts.push(`${res.imgs} ${res.imgs === 1 ? 'imagem' : 'imagens'}`);
      if (res.vids > 0) parts.push(`${res.vids} ${res.vids === 1 ? 'vídeo' : 'vídeos'}`);
      if (res.svgs > 0) parts.push(`${res.svgs} SVG`);
      liveMediaCounts.textContent = parts.length > 0 ? parts.join(' • ') : 'Nenhuma mídia encontrada';
    } else {
      // Sem resposta: aba aberta antes da instalacao ou pagina interna (antes afirmava que estava pronto)
      liveMediaCounts.textContent = 'Clique em Abrir painel Nexus para ativar nesta aba';
    }
  });

  // Load preferences from chrome.storage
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
      updateDockButton(modeDock);
      // Estado desativado ja chega as abas pelo storage.onChanged; abrir o popup nao reenvia a todas
    });
  }

  // Master Toggle listener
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

  // Mode toggles
  if (modeDockToggle) {
    modeDockToggle.addEventListener('change', () => {
      const isChecked = modeDockToggle.checked;
      updateDockButton(isChecked);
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

  autoLoadToggle.addEventListener('change', () => {
    const autoLoad = autoLoadToggle.checked;
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.set({ nexus_auto_load: autoLoad }, () => {
        broadcastMessage({ action: 'SET_AUTO_LOAD', autoLoad });
      });
    }
  });

  // Action Buttons
  // Fecha o popup so quando a acao chegou a pagina; em falha mostra o motivo e continua aberto
  function triggerAction(actionName) {
    if (!masterToggle.checked) return;
    sendToActiveTab({ action: actionName }, (error) => {
      if (!error) {
        window.close();
        return;
      }
      liveMediaCounts.textContent = error;
      liveMediaCounts.setAttribute('role', 'alert');
    });
  }

  document.getElementById('btnOpenDock').addEventListener('click', () => triggerAction('openDock'));
  document.getElementById('btnSniper').addEventListener('click', () => triggerAction('toggleSniper'));
  document.getElementById('btnDeepMiner').addEventListener('click', () => triggerAction('toggleMining'));
  document.getElementById('btnQuickScan').addEventListener('click', () => triggerAction('scanNow'));

  const btnQuickLens = document.getElementById('btnQuickLens');
  if (btnQuickLens) {
    btnQuickLens.addEventListener('click', () => triggerAction('TOGGLE_NEXUS_LENS'));
  }
});
