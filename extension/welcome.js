// Pagina de boas-vindas (openspec/changes/ux-phase5-landing-first-use, 2.1): aberta uma unica vez em
// chrome.runtime.onInstalled com reason === 'install' (ver background.js).

// Tema: mesma logica de popup.js / src/hooks/useNexusTheme.ts (chave nexus_theme em
// chrome.storage.local, copia em localStorage para aplicar antes da resposta assincrona).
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
}

// "Recarregar abas abertas": as abas que ja estavam abertas antes da instalacao nao tem o content
// script injetado ainda. Recarrega todas, exceto esta propria pagina de boas-vindas.
const reloadBtn = document.getElementById('btnReload');
const statusEl = document.getElementById('reloadStatus');
reloadBtn.addEventListener('click', () => {
  reloadBtn.disabled = true;
  chrome.tabs.query({}, (tabs) => {
    if (chrome.runtime.lastError) {
      statusEl.textContent = `Não foi possível recarregar as abas: ${chrome.runtime.lastError.message}.`;
      statusEl.hidden = false;
      reloadBtn.disabled = false;
      return;
    }
    const others = (tabs || []).filter((t) => t.id !== undefined && !(t.url || '').startsWith('chrome-extension://'));
    others.forEach((t) => chrome.tabs.reload(t.id, () => { void chrome.runtime.lastError; }));
    statusEl.textContent = `${others.length} aba(s) recarregada(s).`;
    statusEl.hidden = false;
    reloadBtn.disabled = false;
  });
});

document.getElementById('btnClose').addEventListener('click', () => {
  chrome.tabs.getCurrent((tab) => {
    if (!chrome.runtime.lastError && tab?.id !== undefined) chrome.tabs.remove(tab.id);
    else window.close();
  });
});
