# Fluxo de Mensagens e Comunicacao da Extensao

## 1. Topologia de Mensagens Atual

A extensao utiliza tres canais de comunicacao assincrona:
1. `chrome.runtime.sendMessage` / `chrome.runtime.onMessage`: Entre Popup, Background Service Worker e Content Script.
2. `window.postMessage` / `window.addEventListener('message')`: Entre o Content Script hospedeiro e o Iframe do Dock (`dock.html`).
3. `chrome.tabs.sendMessage`: Do Background para abas ativas.

```text
[Popup / Menu Contextual]
          │
          │ chrome.tabs.sendMessage({ action: '...' })
          ▼
    [Content Script]
          │
          │ window.postMessage({ type: '...' })
          ▼
   [Iframe / Dock App]
```

## 2. Lacunas e Riscos de Seguranca no Fluxo Atual

1. **Uso de `window.postMessage(..., '*')`:** O envio de mensagens entre a pagina hospedeira e o iframe do Dock utiliza wildcard (`*`) como `targetOrigin`. Em paginas com scripts maliciosos de terceiros, dados podem ser interceptados se nao houver restricao de origem ou autenticacao por token interno.
2. **Ausencia de Canal Direto com o Side Panel:** Quando o `dock.html` e aberto nativamente via `chrome.sidePanel.open`, ele nao precisa de iframe na pagina hospedeira. Ele tem acesso direto as APIs de extensao (`chrome.tabs`, `chrome.scripting`, `chrome.storage`). O fluxo atual ainda forca o modelo de iframe injetado no DOM, causando colisao de z-index, conflito de estilos CSS (`!important`) e vazamento de eventos de teclado.
3. **Falta de Despachante Tipado de Investigacao:** As acoes de captura de texto (`NEXUS_CAPTURE_MAIN_CONTENT`, `NEXUS_CAPTURE_SELECTION`, `NEXUS_HIGHLIGHT_EVIDENCE`) nao possuem handlers implementados no `content.js` nem no `background.js`.
